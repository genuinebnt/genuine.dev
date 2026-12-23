//! Two keyless indexes that reach past papers and manuals, for the assistant's research when no web-search provider is set
//! up: Hacker News (articles engineers shared, through Algolia's public search) and Wikipedia.

use scraper::Html;
use serde_json::Value;
use url::Url;

use crate::app::ports::{ReferenceSource, SourceUnavailable};
use crate::domain::{ReferenceKind, Suggested};
use crate::infra::reference_lookup::{encode_query, tidy};

use super::RegistryClient;
use super::text::{shares_enough_terms, significant_terms, summary_of};

/// How much of a search Hacker News is asked for.
const WORDS_ASKED: usize = 4;
const STORIES_ASKED: usize = 12;
const STORIES_KEPT: usize = 6;
const ARTICLES_KEPT: usize = 3;
const WIKIPEDIA: &str = "https://en.wikipedia.org";

pub struct HackerNews {
    client: RegistryClient,
}

impl HackerNews {
    pub fn new(client: RegistryClient) -> Self {
        Self { client }
    }
}

impl ReferenceSource for HackerNews {
    fn name(&self) -> &'static str {
        "Hacker News"
    }

    async fn search(&self, phrase: &str) -> Result<Vec<Suggested>, SourceUnavailable> {
        let url = format!(
            "https://hn.algolia.com/api/v1/search?query={}&tags=story&hitsPerPage={STORIES_ASKED}&removeWordsIfNoResults=lastWords",
            encode_query(&leading_words(phrase))
        );
        let json = self.client.get_json(&url).await?;
        Ok(json
            .map(|json| stories(&json, &significant_terms(phrase)))
            .unwrap_or_default())
    }
}

/// The start of `phrase`. The index wants every word of a query in a story's title, so a whole question finds nothing; from a
/// short query it drops words at the end until something matches.
fn leading_words(phrase: &str) -> String {
    phrase
        .split_whitespace()
        .take(WORDS_ASKED)
        .collect::<Vec<_>>()
        .join(" ")
}

/// The articles behind the stories, not their discussion pages.
fn stories(json: &Value, terms: &[String]) -> Vec<Suggested> {
    let Some(hits) = json.get("hits").and_then(Value::as_array) else {
        return Vec::new();
    };
    hits.iter()
        .filter_map(|hit| {
            let title = tidy(hit.get("title")?.as_str()?);
            let url = Url::parse(hit.get("url")?.as_str()?).ok()?;
            if title.is_empty()
                || !matches!(url.scheme(), "http" | "https")
                || !(shares_enough_terms(terms, &title) || names_the_subject(terms, &title))
            {
                return None;
            }
            Some(Suggested {
                title,
                author: url.host_str()?.trim_start_matches("www.").to_owned(),
                year: hit
                    .get("created_at")
                    .and_then(Value::as_str)
                    .and_then(|day| day.get(..4)?.parse().ok()),
                url: url.into(),
                source: "Hacker News",
                kind: ReferenceKind::Article,
                summary: None,
                verification: None,
            })
        })
        .take(STORIES_KEPT)
        .collect()
}

/// Whether `title` has the phrase's first telling word. The words the index dropped were the later ones, so a story about the
/// first alone is still an answer.
fn names_the_subject(terms: &[String], title: &str) -> bool {
    terms
        .first()
        .is_some_and(|term| significant_terms(title).contains(term))
}

pub struct Wikipedia {
    client: RegistryClient,
}

impl Wikipedia {
    pub fn new(client: RegistryClient) -> Self {
        Self { client }
    }
}

impl ReferenceSource for Wikipedia {
    fn name(&self) -> &'static str {
        "Wikipedia"
    }

    async fn search(&self, phrase: &str) -> Result<Vec<Suggested>, SourceUnavailable> {
        let url = format!(
            "{WIKIPEDIA}/w/rest.php/v1/search/page?q={}&limit={ARTICLES_KEPT}",
            encode_query(phrase)
        );
        let json = self.client.get_json(&url).await?;
        Ok(json.map(|json| articles(&json)).unwrap_or_default())
    }
}

fn articles(json: &Value) -> Vec<Suggested> {
    let Some(pages) = json.get("pages").and_then(Value::as_array) else {
        return Vec::new();
    };
    pages
        .iter()
        .filter_map(|page| {
            let title = tidy(page.get("title")?.as_str()?);
            let mut url = Url::parse(WIKIPEDIA).ok()?;
            url.path_segments_mut()
                .ok()?
                .extend(["wiki", page.get("key")?.as_str()?]);
            // The excerpt marks the matched words up.
            let excerpt = page.get("excerpt").and_then(Value::as_str).unwrap_or("");
            let excerpt = Html::parse_fragment(excerpt)
                .root_element()
                .text()
                .collect::<String>();
            (!title.is_empty()).then(|| Suggested {
                title,
                author: "Wikipedia".to_owned(),
                url: url.into(),
                year: None,
                source: "Wikipedia",
                kind: ReferenceKind::Article,
                summary: summary_of(&tidy(&excerpt)),
                verification: None,
            })
        })
        .take(ARTICLES_KEPT)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_story_is_the_article_it_links_to_and_one_with_no_article_or_off_topic_is_left_out() {
        let answer = json!({"hits": [
            {"title": "Why io_uring beats epoll", "url": "https://www.example.org/uring", "created_at": "2026-02-03T00:00:00Z"},
            {"title": "Ask HN: io_uring or epoll?", "url": null, "created_at": "2025-01-01T00:00:00Z"},
            {"title": "A cake recipe", "url": "https://example.org/cake", "created_at": "2025-01-01T00:00:00Z"},
        ]});
        let found = stories(&answer, &significant_terms("epoll beats threads"));
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].author, "example.org");
        assert_eq!(found[0].year, Some(2026));
    }

    #[test]
    fn a_long_question_is_asked_by_its_first_words_and_a_story_about_the_subject_alone_counts() {
        let question = "SwissTable load factor and linear probing in Rust";
        assert_eq!(leading_words(question), "SwissTable load factor and");
        let answer = json!({"hits": [
            {"title": "Swisstable, a Quick and Dirty Description", "url": "https://www.example.org/swiss", "created_at": "2019-02-03T00:00:00Z"},
            {"title": "A Swiss cake", "url": "https://example.org/cake", "created_at": "2025-01-01T00:00:00Z"},
        ]});

        assert_eq!(stories(&answer, &significant_terms(question)).len(), 1);
    }

    #[test]
    fn an_article_loses_the_markup_of_its_excerpt_and_keeps_an_address_of_wikipedias_own() {
        let answer = json!({"pages": [
            {"key": "B-tree", "title": "B-tree", "excerpt": "A <span class=\"searchmatch\">B-tree</span> is a tree"},
            {"key": "../../evil?x", "title": "Odd", "excerpt": ""},
        ]});
        let found = articles(&answer);
        assert_eq!(found[0].url, "https://en.wikipedia.org/wiki/B-tree");
        assert_eq!(found[0].summary.as_deref(), Some("A B-tree is a tree"));
        assert!(found[1].url.starts_with("https://en.wikipedia.org/wiki/"));
        assert!(!found[1].url.contains('?'));
    }
}
