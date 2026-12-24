//! The web as the assistant's research sees it (docs/AGENT-PLAN.md §54): a search that names pages, and a reader that opens one.
//! Both only read. Every page goes through the hardened link checker (public addresses only, checked again at each redirect,
//! robots.txt, a pace per site, a size and a time limit), and the owner's list of sites to leave alone holds for all of them.

use std::collections::HashMap;
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use agent_ports::BoxFuture;
use sqlx::PgPool;
use url::Url;

use super::ai_usage;
use super::claims_sources::{describe_outcome, describe_status};
use super::linkcheck::LinkChecker;
use super::page_text::{PageLink, read_page};
use super::reference_sources::{
    Arxiv, DocsRs, HackerNews, Ietf, IndexSource, Mdn, OpenAlex, RegistryClient, Wikipedia,
    search_all, web_search,
};
use super::repo::PgSiteSettingsRepository;
use crate::app::ports::SiteSettingsRepository;
use crate::domain::{ReferenceSearchSettings, Suggested};
use crate::error::AppError;

/// Research comes back to the same pages within one piece of work; later than this they are asked for again.
const KEPT_FOR: Duration = Duration::from_secs(30 * 60);
const MAX_KEPT: usize = 24;
/// The most of one page's text that is kept, in characters.
const MAX_TEXT_CHARS: usize = 120_000;
const MAX_HITS: usize = 10;

/// Where a search looks.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Default, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Field {
    #[default]
    Web,
    Papers,
    Docs,
}

/// What one search came to.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct Hits {
    pub pages: Vec<Suggested>,
    /// Said to whoever asked when the search was less than it should be.
    pub note: Option<&'static str>,
}

/// One page, read.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct WebPage {
    /// Where the redirects ended.
    pub url: String,
    pub title: String,
    pub author: String,
    pub published: Option<String>,
    pub text: String,
    pub links: Vec<PageLink>,
}

/// Search and reading. The real web in production; a stand-in in tests, which must not reach the network.
/// `Err` is why not, in words for the one who asked.
pub trait Web: Send + Sync + 'static {
    fn search<'a>(&'a self, phrase: &'a str, field: Field) -> BoxFuture<'a, Result<Hits, String>>;
    fn open<'a>(&'a self, url: &'a Url) -> BoxFuture<'a, Result<WebPage, String>>;
}

/// Answers kept for a short while, by what was asked.
struct Recent<T>(Mutex<HashMap<String, (Instant, T)>>);

impl<T: Clone> Recent<T> {
    fn new() -> Self {
        Self(Mutex::new(HashMap::new()))
    }

    fn get(&self, key: &str) -> Option<T> {
        let kept = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        kept.get(key)
            .filter(|(at, _)| at.elapsed() < KEPT_FOR)
            .map(|(_, answer)| answer.clone())
    }

    fn put(&self, key: String, answer: T) {
        let mut kept = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        if kept.len() >= MAX_KEPT
            && let Some(oldest) = kept
                .iter()
                .min_by_key(|(_, (at, _))| *at)
                .map(|(key, _)| key.clone())
        {
            kept.remove(&oldest);
        }
        kept.insert(key, (Instant::now(), answer));
    }
}

pub struct LiveWeb {
    pool: PgPool,
    /// Its own, so a research run that opens many pages does not hold up the owner's link checks.
    reader: LinkChecker,
    client: RegistryClient,
    searches: Recent<Hits>,
    pages: Recent<WebPage>,
}

impl LiveWeb {
    pub fn new(pool: PgPool, site_url: &str) -> Result<Self, reqwest::Error> {
        Ok(Self {
            pool,
            reader: LinkChecker::new(site_url.to_owned()),
            client: RegistryClient::new(site_url)?,
            searches: Recent::new(),
            pages: Recent::new(),
        })
    }

    async fn settings(&self) -> Result<ReferenceSearchSettings, String> {
        let stored = PgSiteSettingsRepository::new(self.pool.clone())
            .get(ReferenceSearchSettings::SETTINGS_KEY)
            .await
            .map_err(in_words)?;
        // A list of sites to leave alone that cannot be read must not become an empty one.
        stored.map_or_else(
            || Ok(ReferenceSearchSettings::default()),
            |value| {
                serde_json::from_value(value)
                    .map_err(|_| "the web search settings cannot be read".to_owned())
            },
        )
    }

    fn keyless(&self, field: Field) -> Vec<IndexSource> {
        let client = || self.client.clone();
        match field {
            Field::Web => vec![
                IndexSource::HackerNews(HackerNews::new(client())),
                IndexSource::Wikipedia(Wikipedia::new(client())),
                IndexSource::Mdn(Mdn::new(client())),
                IndexSource::DocsRs(DocsRs::new(client())),
            ],
            Field::Papers => vec![
                IndexSource::Arxiv(Arxiv::new(client())),
                IndexSource::OpenAlex(OpenAlex::new(client())),
                IndexSource::Ietf(Ietf::new(client())),
            ],
            Field::Docs => vec![
                IndexSource::Mdn(Mdn::new(client())),
                IndexSource::DocsRs(DocsRs::new(client())),
                IndexSource::Ietf(Ietf::new(client())),
            ],
        }
    }
}

const ONLY_KEYLESS: &str = "no web search provider is set up, so this looked only through Hacker News, Wikipedia, MDN and docs.rs; \
say so if the answer needed more";
const PROVIDER_FAILED: &str = "the web search provider did not answer, so this looked only through Hacker News, Wikipedia, MDN and docs.rs";

impl Web for LiveWeb {
    fn search<'a>(&'a self, phrase: &'a str, field: Field) -> BoxFuture<'a, Result<Hits, String>> {
        Box::pin(async move {
            let settings = self.settings().await?;
            let provider = web_search(&self.client, &settings);
            let key = format!("{field:?} {} {phrase}", provider.is_some());
            let mut hits = match self.searches.get(&key) {
                Some(hits) => hits,
                None => {
                    ai_usage::take_web_search(&self.pool)
                        .await
                        .map_err(in_words)?;
                    let hits = self.ask(phrase, field, provider).await?;
                    self.searches.put(key, hits.clone());
                    hits
                }
            };
            hits.pages.retain(|page| {
                Url::parse(&page.url)
                    .ok()
                    .and_then(|url| url.host_str().map(|host| settings.may_open(host)))
                    .unwrap_or(false)
            });
            hits.pages.truncate(MAX_HITS);
            Ok(hits)
        })
    }

    fn open<'a>(&'a self, url: &'a Url) -> BoxFuture<'a, Result<WebPage, String>> {
        Box::pin(async move {
            let settings = self.settings().await?;
            let closed = |url: &Url| !url.host_str().is_some_and(|host| settings.may_open(host));
            const CLOSED: &str = "the owner's settings keep research away from this site";
            if closed(url) {
                return Err(CLOSED.to_owned());
            }
            if let Some(page) = self.pages.get(url.as_str()) {
                return Ok(page);
            }
            let address = readable_address(url);
            let fetched = self
                .reader
                .fetch_readable(address.as_str())
                .await
                .map_err(|outcome| describe_outcome(&outcome))?;
            if closed(&fetched.final_url) {
                return Err(CLOSED.to_owned());
            }
            if !(200..300).contains(&fetched.status) {
                return Err(describe_status(fetched.status));
            }
            let read = read_page(&fetched.body, &fetched.final_url);
            if read.text.is_empty() {
                return Err(
                    "it is not a page with text (a PDF or another file, or it needs JavaScript)"
                        .to_owned(),
                );
            }
            let page = WebPage {
                url: fetched.final_url.into(),
                title: read.title,
                author: read.author,
                published: read.published,
                text: read.text.chars().take(MAX_TEXT_CHARS).collect(),
                links: read.links,
            };
            self.pages.put(url.to_string(), page.clone());
            Ok(page)
        })
    }
}

impl LiveWeb {
    async fn ask(
        &self,
        phrase: &str,
        field: Field,
        provider: Option<IndexSource>,
    ) -> Result<Hits, String> {
        let mut note = None;
        match (field, provider) {
            (Field::Web, Some(provider)) => {
                let found = search_all(&[provider], phrase).await;
                if found.failed.is_empty() {
                    return Ok(Hits {
                        pages: found.results,
                        note,
                    });
                }
                note = Some(PROVIDER_FAILED);
            }
            (Field::Web, None) => note = Some(ONLY_KEYLESS),
            _ => {}
        }
        let sources = self.keyless(field);
        let found = search_all(&sources, phrase).await;
        if found.failed.len() == sources.len() {
            return Err("none of the search services answered; try again later".to_owned());
        }
        Ok(Hits {
            pages: found.results,
            note,
        })
    }
}

/// arXiv's PDFs cannot be read as text here; the paper's own page has the same title and abstract.
fn readable_address(url: &Url) -> Url {
    let paper = matches!(url.host_str(), Some("arxiv.org" | "www.arxiv.org"))
        .then(|| url.path().strip_prefix("/pdf/"))
        .flatten()
        .map(|id| id.trim_end_matches(".pdf").to_owned());
    match paper {
        Some(id) => {
            let mut page = url.clone();
            page.set_path(&format!("/abs/{id}"));
            page
        }
        None => url.clone(),
    }
}

/// The owner's own limits are worth repeating to them; what else went wrong here is for the log.
fn in_words(error: AppError) -> String {
    match error {
        AppError::AiPaused(why) => why,
        other => {
            tracing::error!(error = %other, "web research could not use the database");
            "the search could not be counted right now".to_owned()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_paper_is_read_from_its_page_and_other_addresses_are_left_as_they_are() {
        let read = |url: &str| readable_address(&Url::parse(url).expect("url")).to_string();
        assert_eq!(
            read("https://arxiv.org/pdf/1706.03762v7.pdf"),
            "https://arxiv.org/abs/1706.03762v7"
        );
        assert_eq!(
            read("https://example.org/pdf/x.pdf"),
            "https://example.org/pdf/x.pdf"
        );
    }

    #[test]
    fn the_oldest_answer_makes_room_for_a_new_one() {
        let recent = Recent::new();
        for number in 0..=MAX_KEPT {
            recent.put(number.to_string(), number);
        }
        assert_eq!(recent.get("0"), None);
        assert_eq!(recent.get("1"), Some(1));
        assert_eq!(recent.get(&MAX_KEPT.to_string()), Some(MAX_KEPT));
    }
}
