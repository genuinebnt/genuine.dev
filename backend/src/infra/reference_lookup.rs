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

use crate::infra::linkcheck::{LinkChecker, LinkOutcome, read_capped};

const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);
/// Registry answers are small; npm's `latest` document and Crossref's work record fit well inside this.
const REGISTRY_MAX_BYTES: usize = 512 * 1024;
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
}

#[derive(Debug, Clone, Deserialize)]
pub struct LookupItem {
    /// Returned unchanged, so the editor can match an answer to the row that asked.
    pub key: String,
    pub source: SourceKind,
    /// The address for a page, otherwise the identifier: arXiv number, DOI, package name.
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
    /// A package's one-line description.
    pub note: String,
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
}

enum Asked {
    Details(Option<Details>),
    Blocked,
    Unavailable,
}

pub struct ReferenceLookup {
    checker: Arc<LinkChecker>,
    http: reqwest::Client,
}

impl ReferenceLookup {
    pub fn new(checker: Arc<LinkChecker>, site_url: &str) -> Result<Self, reqwest::Error> {
        let http = reqwest::Client::builder()
            .timeout(REQUEST_TIMEOUT)
            // The registries answer in place; a redirect off their host is never followed.
            .redirect(reqwest::redirect::Policy::none())
            .user_agent(format!(
                "genuine-dev-references (+{site_url}; owner's own lookup)"
            ))
            .build()?;
        Ok(Self { checker, http })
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
            },
            Asked::Details(None) => LookupAnswer::without_details(key, LookupStatus::NotFound),
            Asked::Blocked => LookupAnswer::without_details(key, LookupStatus::Blocked),
            Asked::Unavailable => LookupAnswer::without_details(key, LookupStatus::Unavailable),
        }
    }

    async fn page(&self, address: &str) -> Asked {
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

    async fn arxiv(&self, id: &str) -> Asked {
        let url = format!("https://export.arxiv.org/api/query?id_list={id}");
        match self.get_text(&url).await {
            Ok(Some(feed)) => Asked::Details(arxiv_details(&feed, id)),
            Ok(None) => Asked::Details(None),
            Err(()) => Asked::Unavailable,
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
        match self.get_text(url).await {
            Ok(Some(body)) => match serde_json::from_str::<Value>(&body) {
                Ok(json) => Asked::Details(read(&json)),
                Err(_) => Asked::Unavailable,
            },
            Ok(None) => Asked::Details(None),
            Err(()) => Asked::Unavailable,
        }
    }

    /// `Ok(None)` is a clean 404; `Err` is anything that means "ask again later".
    async fn get_text(&self, url: &str) -> Result<Option<String>, ()> {
        let response = self.http.get(url).send().await.map_err(|_| ())?;
        let status = response.status();
        if status == reqwest::StatusCode::NOT_FOUND {
            return Ok(None);
        }
        if !status.is_success() {
            return Err(());
        }
        Ok(Some(read_capped(response, REGISTRY_MAX_BYTES).await))
    }
}

fn valid_arxiv_id(id: &str) -> bool {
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

fn valid_doi(doi: &str) -> bool {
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

fn valid_crate_name(name: &str) -> bool {
    (1..=64).contains(&name.len())
        && name.starts_with(|c: char| c.is_ascii_alphabetic())
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

/// npm's rule: lowercase, optionally scoped, only URL-safe characters.
fn valid_npm_name(name: &str) -> bool {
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

fn tidy(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// "Michael, Scott" and "Michael, Scott, Vyas et al.": the family names, as the board shows them.
fn authors_line(surnames: Vec<String>) -> String {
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

fn surname_of(full_name: &str) -> String {
    tidy(full_name).rsplit(' ').next().unwrap_or("").to_owned()
}

fn arxiv_details(feed: &str, id: &str) -> Option<Details> {
    let document = Html::parse_document(feed);
    let entry = document.select(&Selector::parse("entry").ok()?).next()?;
    let title = tidy(
        &entry
            .select(&Selector::parse("title").ok()?)
            .next()?
            .text()
            .collect::<String>(),
    );
    // An unknown id still answers 200, with one entry titled "Error".
    if title.is_empty() || title == "Error" {
        return None;
    }
    let names = Selector::parse("author name").ok()?;
    let author = authors_line(
        entry
            .select(&names)
            .map(|name| surname_of(&name.text().collect::<String>()))
            .collect(),
    );
    Some(Details {
        title,
        author,
        url: Some(format!("https://arxiv.org/abs/{id}")),
        note: String::new(),
    })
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
    })
}

/// A page's title and author as its own `<head>` states them; the social title wins over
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
        note: String::new(),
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
}
