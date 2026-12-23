//! Filling in a reference from what the draft names: the title and authors of an arXiv paper
//! or a DOI, the description of a crate or npm package, the title of a page (AGENT-PLAN §65.1, R1).
//!
//! Nothing here guesses. A paper or package is looked up in the registry that owns it, at a
//! fixed host, with the identifier checked against that registry's own grammar first. A page
//! is read through [`LinkChecker::fetch_page`], which vets every hop like a link check does.
//! An answer is either what the source says or "not found" / "could not ask": never a made-up title.

use std::sync::Arc;
use std::time::Duration;

use scraper::{Html, Selector};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use url::Url;

use crate::app::ports::SourceUnavailable;
use crate::domain::{
    ReferenceKind, ReferenceSearchSettings, Suggested, Verification, youtube_video_id,
};
use crate::infra::linkcheck::{LinkChecker, LinkOutcome};
pub use crate::infra::reference_sources::Suggestions;
use crate::infra::reference_sources::{
    IndexSource, RegistryClient, default_sources, search_all, web_search,
};

const MAX_AUTHORS_SHOWN: usize = 3;

/// What kind of thing a draft named, which decides who is asked.
#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum SourceKind {
    Page,
    Arxiv,
    Doi,
    Crate,
    Npm,
    /// A work the draft names by its title ("the paper “…”", "according to …").
    Title,
}

#[derive(Debug, Clone, Deserialize)]
pub struct LookupItem {
    /// Returned unchanged, so the editor can match an answer to the row that asked.
    pub key: String,
    pub source: SourceKind,
    /// The address for a page, otherwise the identifier: arXiv number, DOI, package name, work title.
    pub value: String,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum LookupStatus {
    Found,
    /// The source answered and has no such thing (or the page has no title).
    NotFound,
    /// Not asked: a private address, or the site's robots.txt asks to be left alone.
    Blocked,
    /// The source did not answer in time or answered with an error; try again later.
    Unavailable,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct LookupAnswer {
    pub key: String,
    pub status: LookupStatus,
    pub title: String,
    pub author: String,
    /// The address worth keeping: where a page's redirects ended, or the registry page of a package.
    pub url: Option<String>,
    /// What the thing says about itself in a line: a package's or a page's description.
    pub note: String,
    /// The newest stable release of a crate or npm package; `None` for anything else.
    pub version: Option<String>,
}

impl LookupAnswer {
    fn without_details(key: String, status: LookupStatus) -> Self {
        Self {
            key,
            status,
            title: String::new(),
            author: String::new(),
            url: None,
            note: String::new(),
            version: None,
        }
    }
}

/// What a source said about one thing, before it is shaped into an answer.
#[derive(Debug, Default, PartialEq, Eq)]
struct Details {
    title: String,
    author: String,
    url: Option<String>,
    note: String,
    version: Option<String>,
}

enum Asked {
    Details(Option<Details>),
    Blocked,
    Unavailable,
}

/// Opening a result's page is slow when the site is; past this the result is left out rather than guessed at.
const VERIFY_TIMEOUT: Duration = Duration::from_secs(20);
/// How much of a suggestion's title a page's own title must contain: pages add their site's name and an id.
const TITLE_COVERAGE: f64 = 0.8;
const MAX_QUERY_CHARS: usize = 200;

pub struct ReferenceLookup {
    checker: Arc<LinkChecker>,
    registry: RegistryClient,
    sources: Vec<IndexSource>,
}

impl ReferenceLookup {
    pub fn new(checker: Arc<LinkChecker>, site_url: &str) -> Result<Self, reqwest::Error> {
        let registry = RegistryClient::new(site_url)?;
        let sources = default_sources(&registry);
        Ok(Self {
            checker,
            registry,
            sources,
        })
    }

    /// Adds the owner's web-search provider to "Suggest more" when one is switched on and has a key.
    pub fn with_web_search(mut self, settings: &ReferenceSearchSettings) -> Self {
        if let Some(source) = web_search(&self.registry, settings) {
            self.sources.push(source);
        }
        self
    }

    /// Asks about every item at once; the link checker's own limits keep the load polite.
    pub async fn lookup_all(&self, items: Vec<LookupItem>) -> Vec<LookupAnswer> {
        futures_util::future::join_all(items.into_iter().map(|item| self.lookup(item))).await
    }

    async fn lookup(&self, item: LookupItem) -> LookupAnswer {
        let LookupItem { key, source, value } = item;
        let asked = match source {
            SourceKind::Page => self.page(&value).await,
            SourceKind::Arxiv if valid_arxiv_id(&value) => self.arxiv(&value).await,
            SourceKind::Doi if valid_doi(&value) => self.doi(&value).await,
            SourceKind::Crate if valid_crate_name(&value) => self.crate_info(&value).await,
            SourceKind::Npm if valid_npm_name(&value) => self.npm(&value).await,
            SourceKind::Title if valid_title(&value) => self.titled(&value).await,
            // An identifier that cannot exist is an answer, not an error to retry.
            _ => Asked::Details(None),
        };
        match asked {
            Asked::Details(Some(details)) => LookupAnswer {
                key,
                status: LookupStatus::Found,
                title: details.title,
                author: details.author,
                url: details.url,
                note: details.note,
                version: details.version,
            },
            Asked::Details(None) => LookupAnswer::without_details(key, LookupStatus::NotFound),
            Asked::Blocked => LookupAnswer::without_details(key, LookupStatus::Blocked),
            Asked::Unavailable => LookupAnswer::without_details(key, LookupStatus::Unavailable),
        }
    }

    /// Related works for a topic from every index at once: arXiv, OpenAlex, RFCs, MDN, docs.rs, conference talks and,
    /// when the owner set one up, a web-search provider. Each result is a record an index returned; the page is
    /// opened and its title checked later by [`Self::verify`]. A query that is too short or long is refused.
    pub async fn suggest(&self, query: &str) -> Option<Suggestions> {
        let query = search_phrase(query)?;
        Some(search_all(&self.sources, &query).await)
    }

    /// The work whose title is `title`, from OpenAlex. Only an exact title (case and punctuation aside) counts, so
    /// a near miss is "not found" rather than a different paper offered as the one the draft named.
    async fn titled(&self, title: &str) -> Asked {
        let url = format!(
            "https://api.openalex.org/works?search={}&per-page={TITLE_CANDIDATES}&select=display_name,doi,publication_year,authorships",
            encode_query(&tidy(title))
        );
        self.registry_json(&url, |json| {
            let candidate = openalex_results(json)
                .into_iter()
                .find(|work| same_title(&work.title, title))?;
            Some(Details {
                title: candidate.title,
                author: candidate.author,
                url: Some(candidate.url),
                note: String::new(),
                version: None,
            })
        })
        .await
    }

    /// Opens each candidate's page and keeps only those whose own title matches the record's, or that are
    /// behind a paywall (marked as such). A page that cannot be opened, has no title or has a different one
    /// is dropped: a link is suggested only after it was fetched and checked.
    pub async fn verify(&self, candidates: Vec<Suggested>) -> Vec<Suggested> {
        let checked = futures_util::future::join_all(
            candidates
                .into_iter()
                .map(|candidate| self.verify_one(candidate)),
        )
        .await;
        checked.into_iter().flatten().collect()
    }

    async fn verify_one(&self, mut candidate: Suggested) -> Option<Suggested> {
        let page = tokio::time::timeout(VERIFY_TIMEOUT, self.checker.fetch_page(&candidate.url))
            .await
            .ok()?
            .ok()?;
        candidate.verification = Some(match page.status {
            401..=403 => Verification::Paywalled,
            status if status < 400 => {
                let title = page_details(&page.body)?.title;
                if !page_title_matches(&title, &candidate.title) {
                    return None;
                }
                Verification::Checked
            }
            _ => return None,
        });
        Some(candidate)
    }

    async fn page(&self, address: &str) -> Asked {
        if let Some(id) = Url::parse(address)
            .ok()
            .and_then(|url| youtube_video_id(&url))
        {
            return self.video(&id).await;
        }
        match self.checker.fetch_page(address).await {
            Ok(page) if page.status < 400 => {
                Asked::Details(page_details(&page.body).map(|mut details| {
                    details.url = Some(page.final_url.to_string());
                    details
                }))
            }
            Ok(page) if page.status == 404 || page.status == 410 => Asked::Details(None),
            Ok(_) => Asked::Unavailable,
            Err(LinkOutcome::Refused | LinkOutcome::Skipped) => Asked::Blocked,
            Err(_) => Asked::Unavailable,
        }
    }

    /// YouTube puts a video's title too far down its page to read, and answers this address for exactly that question.
    async fn video(&self, id: &str) -> Asked {
        let watch = format!("https://www.youtube.com/watch?v={id}");
        let url = format!(
            "https://www.youtube.com/oembed?format=json&url={}",
            encode_query(&watch)
        );
        self.registry_json(&url, |json| video_details(json, &watch))
            .await
    }

    /// The abstract of one arXiv paper, for "Read this source"; `None` when the id is unknown or arXiv cannot be reached.
    pub async fn arxiv_abstract(&self, id: &str) -> Option<ArxivPaper> {
        if !valid_arxiv_id(id) {
            return None;
        }
        let url = format!("https://export.arxiv.org/api/query?id_list={id}");
        let feed = self.registry.get_text(&url).await.ok().flatten()?;
        arxiv_paper(&feed, id)
    }

    async fn arxiv(&self, id: &str) -> Asked {
        let url = format!("https://export.arxiv.org/api/query?id_list={id}");
        match self.registry.get_text(&url).await {
            Ok(Some(feed)) => Asked::Details(arxiv_details(&feed, id)),
            Ok(None) => Asked::Details(None),
            Err(SourceUnavailable) => Asked::Unavailable,
        }
    }

    async fn doi(&self, doi: &str) -> Asked {
        let url = format!("https://api.crossref.org/works/{}", encode_path(doi));
        self.registry_json(&url, |json| crossref_details(json, doi))
            .await
    }

    async fn crate_info(&self, name: &str) -> Asked {
        let url = format!("https://crates.io/api/v1/crates/{name}");
        self.registry_json(&url, |json| crate_details(json, name))
            .await
    }

    async fn npm(&self, name: &str) -> Asked {
        let url = format!(
            "https://registry.npmjs.org/{}/latest",
            name.replace('/', "%2F")
        );
        self.registry_json(&url, |json| npm_details(json, name))
            .await
    }

    async fn registry_json(&self, url: &str, read: impl Fn(&Value) -> Option<Details>) -> Asked {
        match self.registry.get_text(url).await {
            Ok(Some(body)) => match serde_json::from_str::<Value>(&body) {
                Ok(json) => Asked::Details(read(&json)),
                Err(_) => Asked::Unavailable,
            },
            Ok(None) => Asked::Details(None),
            Err(SourceUnavailable) => Asked::Unavailable,
        }
    }
}

const TITLE_CANDIDATES: usize = 5;
const TITLE_CHARS: std::ops::RangeInclusive<usize> = 6..=250;

fn valid_title(title: &str) -> bool {
    TITLE_CHARS.contains(&tidy(title).chars().count())
}

/// A title as a reader compares two: lower case, accents and punctuation dropped, words kept.
fn title_words(title: &str) -> Vec<String> {
    title
        .to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|word| !word.is_empty())
        .map(str::to_owned)
        .collect()
}

/// Whether a page's own title is the title the index gave: nearly every word of the record's title is in
/// the page's, so "[1706.03762] Attention Is All You Need" and "Hazard pointers … | IEEE Xplore" pass and a
/// different paper at the same address does not.
fn page_title_matches(page_title: &str, wanted: &str) -> bool {
    let wanted_words = title_words(wanted);
    if wanted_words.is_empty() {
        return false;
    }
    let page_words = title_words(page_title);
    let covered = wanted_words
        .iter()
        .filter(|word| page_words.contains(word))
        .count();
    covered as f64 / wanted_words.len() as f64 >= TITLE_COVERAGE
}

/// Whether `found` is the work `wanted` names: the same words, or `wanted` is the part of
/// `found` before its subtitle ("Hazard pointers" for "Hazard pointers: safe memory reclamation").
fn same_title(found: &str, wanted: &str) -> bool {
    let wanted_words = title_words(wanted);
    if wanted_words.is_empty() {
        return false;
    }
    let found_words = title_words(found);
    if found_words == wanted_words {
        return true;
    }
    let main_title = found.split(':').next().map(title_words).unwrap_or_default();
    found.contains(':') && wanted_words.len() >= 2 && main_title == wanted_words
}

pub(crate) fn valid_arxiv_id(id: &str) -> bool {
    let Some((year_month, number)) = id.split_once('.') else {
        return false;
    };
    year_month.len() == 4
        && (4..=5).contains(&number.len())
        && year_month
            .chars()
            .chain(number.chars())
            .all(|c| c.is_ascii_digit())
}

pub(crate) fn valid_doi(doi: &str) -> bool {
    let Some((prefix, suffix)) = doi.split_once('/') else {
        return false;
    };
    let registrant = prefix.strip_prefix("10.").unwrap_or("");
    (4..=9).contains(&registrant.len())
        && registrant.chars().all(|c| c.is_ascii_digit())
        && !suffix.is_empty()
        && doi.len() <= 200
        && doi.chars().all(|c| c.is_ascii_graphic())
}

pub(crate) fn valid_crate_name(name: &str) -> bool {
    (1..=64).contains(&name.len())
        && name.starts_with(|c: char| c.is_ascii_alphabetic())
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

/// npm's rule: lowercase, optionally scoped, only URL-safe characters.
pub(crate) fn valid_npm_name(name: &str) -> bool {
    let (scope, package) = match name.strip_prefix('@') {
        Some(rest) => match rest.split_once('/') {
            Some((scope, package)) => (Some(scope), package),
            None => return false,
        },
        None => (None, name),
    };
    let part_ok = |part: &str| {
        !part.is_empty()
            && !part.starts_with(['.', '_'])
            && part
                .chars()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || "-._~".contains(c))
    };
    name.len() <= 214 && scope.is_none_or(part_ok) && part_ok(package)
}

/// Percent-encodes everything but the characters a DOI path can carry unchanged.
fn encode_path(raw: &str) -> String {
    raw.bytes()
        .map(|byte| match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' | b'/' => {
                (byte as char).to_string()
            }
            other => format!("%{other:02X}"),
        })
        .collect()
}

/// A search phrase as a query-string value: words joined by `+`, everything else percent-encoded.
pub(crate) fn encode_query(phrase: &str) -> String {
    phrase
        .split(' ')
        .map(|word| {
            word.bytes()
                .map(|byte| match byte {
                    b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' => {
                        (byte as char).to_string()
                    }
                    other => format!("%{other:02X}"),
                })
                .collect::<String>()
        })
        .collect::<Vec<_>>()
        .join("+")
}

/// The query as it is searched for, or `None` when it is too short or too long to search; checked before a
/// search takes anything from the day's budget.
pub fn search_phrase(query: &str) -> Option<String> {
    let query = tidy(query);
    (3..=MAX_QUERY_CHARS)
        .contains(&query.chars().count())
        .then_some(query)
}

pub(crate) fn tidy(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// "Michael, Scott" and "Michael, Scott, Vyas et al.": the family names, as the board shows them.
pub(crate) fn authors_line(surnames: Vec<String>) -> String {
    let surnames: Vec<String> = surnames
        .into_iter()
        .filter(|name| !name.is_empty())
        .collect();
    match surnames.len() {
        0 => String::new(),
        total if total > MAX_AUTHORS_SHOWN => {
            format!("{} et al.", surnames[..MAX_AUTHORS_SHOWN].join(", "))
        }
        _ => surnames.join(", "),
    }
}

pub(crate) fn surname_of(full_name: &str) -> String {
    tidy(full_name).rsplit(' ').next().unwrap_or("").to_owned()
}

/// Every entry of an arXiv Atom feed, skipping the "Error" entry arXiv answers an unknown id with.
fn arxiv_entries(feed: &str) -> Vec<Details> {
    let document = Html::parse_document(feed);
    let (Ok(entries), Ok(titles), Ok(names), Ok(ids)) = (
        Selector::parse("entry"),
        Selector::parse("title"),
        Selector::parse("author name"),
        Selector::parse("id"),
    ) else {
        return Vec::new();
    };
    document
        .select(&entries)
        .filter_map(|entry| {
            let title = tidy(&entry.select(&titles).next()?.text().collect::<String>());
            if title.is_empty() || title == "Error" {
                return None;
            }
            let author = authors_line(
                entry
                    .select(&names)
                    .map(|name| surname_of(&name.text().collect::<String>()))
                    .collect(),
            );
            let address = entry.select(&ids).next()?.text().collect::<String>();
            Some(Details {
                title,
                author,
                url: arxiv_abstract_url(address.trim()),
                note: String::new(),
                version: None,
            })
        })
        .collect()
}

/// Every paper of an arXiv search feed as a suggestion (arXiv's abstract page is the address).
pub(crate) fn arxiv_works(feed: &str) -> Vec<Suggested> {
    arxiv_entries(feed)
        .into_iter()
        .filter_map(|details| {
            Some(Suggested {
                year: None,
                verification: None,
                summary: None,
                kind: ReferenceKind::Paper,
                url: details.url?,
                title: details.title,
                author: details.author,
                source: "arXiv",
            })
        })
        .collect()
}

/// `http://arxiv.org/abs/1706.03762v7` as the address people share: https, no version.
fn arxiv_abstract_url(address: &str) -> Option<String> {
    let id = address.rsplit_once("/abs/")?.1;
    let id = id
        .rsplit_once('v')
        .filter(|(_, version)| version.chars().all(|c| c.is_ascii_digit()))
        .map_or(id, |(base, _)| base);
    Some(format!("https://arxiv.org/abs/{id}"))
}

/// A paper's own abstract with the details a reference needs, read from an arXiv feed.
#[derive(Debug, PartialEq, Eq)]
pub struct ArxivPaper {
    pub title: String,
    pub author: String,
    pub url: String,
    pub abstract_text: String,
}

fn arxiv_paper(feed: &str, id: &str) -> Option<ArxivPaper> {
    let details = arxiv_details(feed, id)?;
    let url = details.url?;
    let document = Html::parse_document(feed);
    let (Ok(entries), Ok(summaries)) = (Selector::parse("entry"), Selector::parse("summary"))
    else {
        return None;
    };
    let abstract_text = tidy(
        &document
            .select(&entries)
            .next()?
            .select(&summaries)
            .next()?
            .text()
            .collect::<String>(),
    );
    (!abstract_text.is_empty()).then_some(ArxivPaper {
        title: details.title,
        author: details.author,
        url,
        abstract_text,
    })
}

fn arxiv_details(feed: &str, id: &str) -> Option<Details> {
    let mut details = arxiv_entries(feed).into_iter().next()?;
    details.url = Some(format!("https://arxiv.org/abs/{id}"));
    Some(details)
}

/// OpenAlex works that have a DOI (the one address that always resolves); the rest cannot be linked to.
pub(crate) fn openalex_results(json: &Value) -> Vec<Suggested> {
    let Some(works) = json.get("results").and_then(Value::as_array) else {
        return Vec::new();
    };
    works
        .iter()
        .filter_map(|work| {
            let title = tidy(work.get("display_name")?.as_str()?);
            let doi = work.get("doi")?.as_str()?;
            let doi = doi.strip_prefix("https://doi.org/")?;
            if title.is_empty() || !valid_doi(doi) {
                return None;
            }
            let surnames = work
                .get("authorships")
                .and_then(Value::as_array)
                .map(|authorships| {
                    authorships
                        .iter()
                        .filter_map(|entry| entry.pointer("/author/display_name")?.as_str())
                        .map(surname_of)
                        .collect()
                })
                .unwrap_or_default();
            Some(Suggested {
                title,
                author: authors_line(surnames),
                url: format!("https://doi.org/{doi}"),
                year: work.get("publication_year").and_then(Value::as_i64),
                source: "OpenAlex",
                kind: ReferenceKind::Paper,
                summary: None,
                verification: None,
            })
        })
        .collect()
}

fn crossref_details(json: &Value, doi: &str) -> Option<Details> {
    let work = json.get("message")?;
    let title = tidy(work.get("title")?.get(0)?.as_str()?);
    if title.is_empty() {
        return None;
    }
    let surnames = work
        .get("author")
        .and_then(Value::as_array)
        .map(|authors| {
            authors
                .iter()
                .filter_map(|author| author.get("family").and_then(Value::as_str))
                .map(tidy)
                .collect()
        })
        .unwrap_or_default();
    Some(Details {
        title,
        author: authors_line(surnames),
        url: Some(format!("https://doi.org/{doi}")),
        note: String::new(),
        version: None,
    })
}

fn crate_details(json: &Value, name: &str) -> Option<Details> {
    let info = json.get("crate")?;
    Some(Details {
        title: info
            .get("name")
            .and_then(Value::as_str)
            .unwrap_or(name)
            .to_owned(),
        author: String::new(),
        url: Some(format!("https://crates.io/crates/{name}")),
        note: tidy(
            info.get("description")
                .and_then(Value::as_str)
                .unwrap_or(""),
        ),
        // A crate with only pre-releases has no stable version; its newest one is the honest answer then.
        version: ["max_stable_version", "max_version"]
            .iter()
            .filter_map(|key| info.get(*key).and_then(Value::as_str))
            .find(|version| !version.is_empty())
            .map(str::to_owned),
    })
}

fn npm_details(json: &Value, name: &str) -> Option<Details> {
    json.get("name")?;
    Some(Details {
        title: name.to_owned(),
        author: String::new(),
        url: Some(format!("https://www.npmjs.com/package/{name}")),
        note: tidy(
            json.get("description")
                .and_then(Value::as_str)
                .unwrap_or(""),
        ),
        version: json
            .get("version")
            .and_then(Value::as_str)
            .map(str::to_owned),
    })
}

fn video_details(json: &Value, watch: &str) -> Option<Details> {
    let text = |key: &str| tidy(json.get(key).and_then(Value::as_str).unwrap_or(""));
    Some(Details {
        title: Some(text("title")).filter(|title| !title.is_empty())?,
        author: text("author_name"),
        url: Some(watch.to_owned()),
        ..Details::default()
    })
}

/// A page's title, author and one-line description as its own `<head>` states them; the social title wins over
/// `<title>` because it is the one the site wrote to be read on its own.
fn page_details(html: &str) -> Option<Details> {
    let document = Html::parse_document(html);
    let meta = |selector: &str| -> Option<String> {
        let selector = Selector::parse(selector).ok()?;
        let value = document.select(&selector).next()?.value().attr("content")?;
        Some(tidy(value)).filter(|text| !text.is_empty())
    };
    let title = meta(r#"meta[property="og:title"]"#).or_else(|| {
        let selector = Selector::parse("title").ok()?;
        let text = tidy(
            &document
                .select(&selector)
                .next()?
                .text()
                .collect::<String>(),
        );
        Some(text).filter(|text| !text.is_empty())
    })?;
    Some(Details {
        title,
        author: meta(r#"meta[name="author"]"#)
            .or_else(|| meta(r#"meta[property="article:author"]"#))
            .unwrap_or_default(),
        url: None,
        note: meta(r#"meta[name="description"]"#)
            .or_else(|| meta(r#"meta[property="og:description"]"#))
            // Documentation tools (PostgreSQL's among them) escape this one twice.
            .map(|text| tidy(&text.replace("&nbsp;", " ")))
            .unwrap_or_default(),
        version: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn arxiv_ids_follow_the_new_scheme_only() {
        assert!(valid_arxiv_id("1706.03762"));
        assert!(valid_arxiv_id("2301.12345"));
        assert!(!valid_arxiv_id("1706.037"));
        assert!(!valid_arxiv_id("1706.03762&x=1"));
        assert!(!valid_arxiv_id("../etc"));
    }

    #[test]
    fn a_title_matches_only_the_same_words_or_the_part_before_the_subtitle() {
        let cases = [
            (
                "Hazard Pointers: Safe Memory Reclamation",
                "hazard pointers — safe memory reclamation",
                true,
            ),
            (
                "Hazard Pointers: Safe Memory Reclamation",
                "Hazard pointers",
                true,
            ),
            (
                "Attention Is All You Need",
                "Attention is all you need.",
                true,
            ),
            (
                "Hazard Pointers",
                "Hazard Pointers: Safe Memory Reclamation",
                false,
            ),
            ("Lock-free queues", "Lock-free stacks", false),
            ("A Survey of Lock-Free Queues", "Lock-Free Queues", false),
            ("Queues: A Survey", "Queues", false),
            ("anything", "!!!", false),
        ];
        for (found, wanted, expected) in cases {
            assert_eq!(same_title(found, wanted), expected, "{found} / {wanted}");
        }
    }

    #[test]
    fn a_page_title_matches_when_it_holds_the_records_words_plus_its_own_furniture() {
        let cases = [
            (
                "[1706.03762] Attention Is All You Need",
                "Attention Is All You Need",
                true,
            ),
            (
                "Hazard pointers: safe memory reclamation for lock-free objects | IEEE Journals",
                "Hazard Pointers: Safe Memory Reclamation for Lock-Free Objects",
                true,
            ),
            (
                "Simple, fast, and practical non-blocking queues",
                "Simple, Fast, and Practical Non-Blocking Concurrent Queue Algorithms",
                false,
            ),
            ("404 Not Found", "Attention Is All You Need", false),
            ("Anything", "", false),
        ];
        for (page, wanted, expected) in cases {
            assert_eq!(
                page_title_matches(page, wanted),
                expected,
                "{page} / {wanted}"
            );
        }
    }

    #[test]
    fn a_title_to_search_for_must_be_a_phrase_not_a_word_or_an_essay() {
        assert!(valid_title("Attention Is All You Need"));
        assert!(!valid_title("Rust"));
        assert!(!valid_title(&"x ".repeat(200)));
    }

    #[test]
    fn dois_need_a_registrant_and_no_spaces_or_controls() {
        assert!(valid_doi("10.1145/2488608.2488625"));
        assert!(!valid_doi("11.1145/abc"));
        assert!(!valid_doi("10.1145/a b"));
        assert!(!valid_doi("10.1145/"));
    }

    #[test]
    fn package_names_reject_what_could_change_the_registry_path() {
        assert!(valid_crate_name("crossbeam-epoch"));
        assert!(!valid_crate_name("../x"));
        assert!(!valid_crate_name("a/b"));
        assert!(valid_npm_name("react"));
        assert!(valid_npm_name("@types/node"));
        assert!(!valid_npm_name("@types"));
        assert!(!valid_npm_name("Upper"));
        assert!(!valid_npm_name("a/b"));
    }

    #[test]
    fn a_doi_is_encoded_for_the_path_but_keeps_its_slashes() {
        assert_eq!(encode_path("10.1002/(SICI)1097"), "10.1002/%28SICI%291097");
    }

    #[test]
    fn arxiv_feed_gives_title_and_family_names() {
        let feed = r#"<?xml version="1.0"?><feed><title>ArXiv Query</title><entry><id>http://arxiv.org/abs/1706.03762v7</id>
            <title>Attention Is
            All You Need</title><author><name>Ashish Vaswani</name></author><author><name>Noam Shazeer</name></author>
            <author><name>Niki Parmar</name></author><author><name>Jakob Uszkoreit</name></author></entry></feed>"#;
        let details = arxiv_details(feed, "1706.03762").unwrap();
        assert_eq!(details.title, "Attention Is All You Need");
        assert_eq!(details.author, "Vaswani, Shazeer, Parmar et al.");
        assert_eq!(
            details.url.as_deref(),
            Some("https://arxiv.org/abs/1706.03762")
        );
    }

    #[test]
    fn an_arxiv_feed_gives_the_abstract_with_the_details() {
        let feed = r#"<?xml version="1.0"?><feed><entry><id>http://arxiv.org/abs/1706.03762v7</id>
            <title>Attention Is All You Need</title><summary>  The dominant models
            use recurrence.  </summary><author><name>Ashish Vaswani</name></author></entry></feed>"#;
        let paper = arxiv_paper(feed, "1706.03762").unwrap();
        assert_eq!(paper.title, "Attention Is All You Need");
        assert_eq!(paper.abstract_text, "The dominant models use recurrence.");
        assert_eq!(paper.url, "https://arxiv.org/abs/1706.03762");
    }

    #[test]
    fn an_arxiv_entry_without_an_abstract_is_not_a_source() {
        let feed = "<feed><entry><id>http://arxiv.org/abs/1706.03762</id><title>T</title><author><name>A B</name></author></entry></feed>";
        assert_eq!(arxiv_paper(feed, "1706.03762"), None);
    }

    #[test]
    fn an_arxiv_error_entry_is_not_found() {
        let feed = "<feed><entry><title>Error</title><summary>incorrect id format</summary></entry></feed>";
        assert_eq!(arxiv_details(feed, "1706.03762"), None);
        assert_eq!(arxiv_details("<feed></feed>", "1706.03762"), None);
    }

    #[test]
    fn crossref_work_gives_title_and_authors() {
        let json =
            json!({"message": {"title": ["Hazard pointers"], "author": [{"family": "Michael"}]}});
        let details = crossref_details(&json, "10.1109/TPDS.2004.8").unwrap();
        assert_eq!(details.title, "Hazard pointers");
        assert_eq!(details.author, "Michael");
        assert_eq!(
            details.url.as_deref(),
            Some("https://doi.org/10.1109/TPDS.2004.8")
        );
        assert_eq!(
            crossref_details(&json!({"message": {"title": []}}), "x"),
            None
        );
    }

    #[test]
    fn a_crate_carries_its_description_as_the_note() {
        let json = json!({"crate": {"name": "crossbeam-epoch", "description": "Epoch-based  garbage collector"}});
        let details = crate_details(&json, "crossbeam-epoch").unwrap();
        assert_eq!(details.note, "Epoch-based garbage collector");
        assert_eq!(
            details.url.as_deref(),
            Some("https://crates.io/crates/crossbeam-epoch")
        );
    }

    #[test]
    fn a_crate_reports_its_newest_stable_release_and_falls_back_to_the_newest() {
        let stable = json!({"crate": {"name": "tokio", "max_stable_version": "1.44.2", "max_version": "1.45.0-rc.1"}});
        assert_eq!(
            crate_details(&stable, "tokio").unwrap().version.as_deref(),
            Some("1.44.2")
        );
        let prerelease = json!({"crate": {"name": "x", "max_stable_version": null, "max_version": "0.1.0-alpha"}});
        assert_eq!(
            crate_details(&prerelease, "x").unwrap().version.as_deref(),
            Some("0.1.0-alpha")
        );
    }

    #[test]
    fn an_npm_package_reports_the_version_of_its_latest_release() {
        let json = json!({"name": "left-pad", "version": "1.3.0", "description": "pads"});
        assert_eq!(
            npm_details(&json, "left-pad").unwrap().version.as_deref(),
            Some("1.3.0")
        );
    }

    #[test]
    fn a_video_answers_with_its_title_and_its_channel() {
        let json = json!({"title": " B-tree splits ", "author_name": "A channel", "type": "video"});
        let details = video_details(&json, "https://www.youtube.com/watch?v=dQw4w9WgXcQ").unwrap();
        assert_eq!(
            (details.title.as_str(), details.author.as_str()),
            ("B-tree splits", "A channel")
        );
        assert_eq!(video_details(&json!({"title": ""}), "x"), None);
    }

    #[test]
    fn a_page_says_what_it_is_about() {
        let html = r#"<html><head><title>T</title><meta name="description" content=" How&amp;nbsp;pages  split. "></head></html>"#;
        assert_eq!(page_details(html).unwrap().note, "How pages split.");
    }

    #[test]
    fn a_page_title_prefers_the_social_title_and_reads_the_author() {
        let html = r#"<html><head><title>Foo | Site</title><meta property="og:title" content=" Foo, plainly "><meta name="author" content="Ada L"></head><body></body></html>"#;
        let details = page_details(html).unwrap();
        assert_eq!(details.title, "Foo, plainly");
        assert_eq!(details.author, "Ada L");
        assert_eq!(
            page_details("<html><head><title> Only title </title></head></html>")
                .unwrap()
                .title,
            "Only title"
        );
        assert_eq!(page_details("<html><body>no head</body></html>"), None);
    }

    #[test]
    fn a_search_feed_gives_every_entry_with_a_versionless_address() {
        let feed = r#"<feed><title>Query</title>
            <entry><id>http://arxiv.org/abs/1706.03762v7</id><title>Attention</title><author><name>Ashish Vaswani</name></author></entry>
            <entry><id>http://arxiv.org/abs/2101.00001v1</id><title>Other</title></entry></feed>"#;
        let entries = arxiv_entries(feed);
        assert_eq!(entries.len(), 2);
        assert_eq!(
            entries[0].url.as_deref(),
            Some("https://arxiv.org/abs/1706.03762")
        );
        assert_eq!(entries[1].author, "");
    }

    #[test]
    fn openalex_results_without_a_doi_are_dropped() {
        let json = json!({"results": [
            {"display_name": "Hazard pointers", "doi": "https://doi.org/10.1109/TPDS.2004.8", "publication_year": 2004,
             "authorships": [{"author": {"display_name": "Maged M. Michael"}}]},
            {"display_name": "No address", "doi": null}
        ]});
        let found = openalex_results(&json);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].author, "Michael");
        assert_eq!(found[0].year, Some(2004));
    }

    #[test]
    fn a_search_phrase_is_encoded_for_a_query_string() {
        assert_eq!(
            encode_query("lock-free queues & ABA"),
            "lock-free+queues+%26+ABA"
        );
    }

    #[tokio::test]
    async fn a_query_that_is_too_short_or_long_is_not_searched() {
        let checker = Arc::new(LinkChecker::new("https://example.test".into()));
        let lookup = ReferenceLookup::new(checker, "https://example.test").unwrap();
        assert!(lookup.suggest("ab").await.is_none());
        assert!(
            lookup
                .suggest(&"x".repeat(MAX_QUERY_CHARS + 1))
                .await
                .is_none()
        );
    }

    #[tokio::test]
    async fn a_page_on_a_private_address_is_blocked_not_fetched() {
        let checker = Arc::new(LinkChecker::new("https://example.test".into()));
        let lookup = ReferenceLookup::new(checker, "https://example.test").unwrap();
        let answers = lookup
            .lookup_all(vec![LookupItem {
                key: "a".into(),
                source: SourceKind::Page,
                value: "http://127.0.0.1:9/".into(),
            }])
            .await;
        assert_eq!(answers[0].status, LookupStatus::Blocked);
    }

    #[tokio::test]
    async fn an_identifier_that_cannot_exist_is_not_asked_about() {
        let checker = Arc::new(LinkChecker::new("https://example.test".into()));
        let lookup = ReferenceLookup::new(checker, "https://example.test").unwrap();
        let answers = lookup
            .lookup_all(vec![LookupItem {
                key: "a".into(),
                source: SourceKind::Arxiv,
                value: "../../etc".into(),
            }])
            .await;
        assert_eq!(answers[0].status, LookupStatus::NotFound);
    }

    /// Needs the network: `cargo test --ignore-rust-version -p genuine-dev --lib live_suggest -- --ignored --nocapture`.
    #[tokio::test]
    #[ignore = "asks the real indexes"]
    async fn live_suggest_asks_every_keyless_index_and_opens_the_pages() {
        let checker = Arc::new(LinkChecker::new("https://example.test".into()));
        let lookup = ReferenceLookup::new(checker, "https://example.test").unwrap();
        let found = lookup
            .suggest("tokio async runtime rust memory safety")
            .await
            .unwrap();
        println!("searched {:?}, failed {:?}", found.searched, found.failed);
        let verified = lookup.verify(found.results.clone()).await;
        for work in &found.results {
            let kept = verified.iter().any(|v| v.url == work.url);
            println!(
                "{} {:?} {} {}",
                if kept { "KEPT" } else { "drop" },
                work.kind,
                work.source,
                work.title
            );
        }
        assert!(found.failed.is_empty(), "failed: {:?}", found.failed);
    }
}
