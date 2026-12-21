//! Official documentation: MDN's search API for the web platform, crates.io's search for Rust crates (their
//! documentation lives at docs.rs). Both are public and keyless.

use serde_json::Value;

use crate::app::ports::{ReferenceSource, SourceUnavailable};
use crate::domain::{ReferenceKind, Suggested};
use crate::infra::reference_lookup::{encode_query, tidy, valid_crate_name};

use super::RegistryClient;
use super::text::{shares_enough_terms, significant_terms, summary_of};

const MDN_KEPT: usize = 4;
const CRATES_ASKED: usize = 10;
const CRATES_KEPT: usize = 3;
const MDN_ORIGIN: &str = "https://developer.mozilla.org";

pub struct Mdn {
    client: RegistryClient,
}

impl Mdn {
    pub fn new(client: RegistryClient) -> Self {
        Self { client }
    }
}

impl ReferenceSource for Mdn {
    fn name(&self) -> &'static str {
        "MDN"
    }

    async fn search(&self, phrase: &str) -> Result<Vec<Suggested>, SourceUnavailable> {
        let url = format!(
            "{MDN_ORIGIN}/api/v1/search?q={}&locale=en-US",
            encode_query(phrase)
        );
        let json = self.client.get_json(&url).await?;
        Ok(json
            .map(|json| mdn_pages(&json, &significant_terms(phrase)))
            .unwrap_or_default())
    }
}

/// The documentation pages of an MDN answer that talk about the topic.
fn mdn_pages(json: &Value, terms: &[String]) -> Vec<Suggested> {
    let Some(documents) = json.get("documents").and_then(Value::as_array) else {
        return Vec::new();
    };
    documents
        .iter()
        .filter_map(|document| {
            let title = tidy(document.get("title")?.as_str()?);
            let path = document.get("mdn_url")?.as_str()?;
            let summary = document
                .get("summary")
                .and_then(Value::as_str)
                .unwrap_or("");
            // The path is joined onto MDN's own origin, so only a plain documentation path is accepted.
            if title.is_empty()
                || !path.starts_with("/en-US/docs/")
                || !path.chars().all(|c| c.is_ascii_graphic())
                || !shares_enough_terms(terms, &format!("{title} {summary}"))
            {
                return None;
            }
            Some(Suggested {
                title,
                author: "MDN Web Docs".to_owned(),
                url: format!("{MDN_ORIGIN}{path}"),
                year: None,
                source: "MDN",
                kind: ReferenceKind::Article,
                summary: summary_of(summary),
                verification: None,
            })
        })
        .take(MDN_KEPT)
        .collect()
}

pub struct DocsRs {
    client: RegistryClient,
}

impl DocsRs {
    pub fn new(client: RegistryClient) -> Self {
        Self { client }
    }
}

impl ReferenceSource for DocsRs {
    fn name(&self) -> &'static str {
        "docs.rs"
    }

    async fn search(&self, phrase: &str) -> Result<Vec<Suggested>, SourceUnavailable> {
        let url = format!(
            "https://crates.io/api/v1/crates?q={}&per_page={CRATES_ASKED}",
            encode_query(phrase)
        );
        let json = self.client.get_json(&url).await?;
        Ok(json
            .map(|json| crate_docs(&json, &significant_terms(phrase)))
            .unwrap_or_default())
    }
}

/// The crates of a crates.io search whose name or description talks about the topic, as their docs.rs pages.
fn crate_docs(json: &Value, terms: &[String]) -> Vec<Suggested> {
    let Some(crates) = json.get("crates").and_then(Value::as_array) else {
        return Vec::new();
    };
    crates
        .iter()
        .filter_map(|entry| {
            let name = entry.get("name")?.as_str()?;
            let description = entry
                .get("description")
                .and_then(Value::as_str)
                .unwrap_or("");
            // A crate the topic names outright ("tokio") counts even when its description uses other words.
            let named = terms.contains(&name.to_lowercase());
            if !valid_crate_name(name)
                || !(named || shares_enough_terms(terms, &format!("{name} {description}")))
            {
                return None;
            }
            Some(Suggested {
                title: name.to_owned(),
                author: "docs.rs".to_owned(),
                url: format!("https://docs.rs/{name}"),
                year: None,
                source: "docs.rs",
                kind: ReferenceKind::Article,
                summary: summary_of(description),
                verification: None,
            })
        })
        .take(CRATES_KEPT)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn an_mdn_page_is_kept_when_it_covers_the_topic_and_the_path_is_plain() {
        let terms = significant_terms("abort fetch signal");
        let answer = json!({"documents": [
            {"title": "AbortSignal", "mdn_url": "/en-US/docs/Web/API/AbortSignal",
             "summary": "A signal that can abort a fetch request."},
            {"title": "Unrelated", "mdn_url": "/en-US/docs/Web/CSS", "summary": "Styling."},
            {"title": "AbortSignal elsewhere", "mdn_url": "//evil.example/x", "summary": "abort fetch signal"},
        ]});
        let pages = mdn_pages(&answer, &terms);
        assert_eq!(pages.len(), 1);
        assert_eq!(
            pages[0].url,
            "https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal"
        );
        assert_eq!(pages[0].kind, ReferenceKind::Article);
    }

    #[test]
    fn a_crate_is_offered_as_its_docs_rs_page_and_an_odd_name_is_not() {
        let terms = significant_terms("tokio async runtime");
        let answer = json!({"crates": [
            {"name": "tokio", "description": "An event-driven, non-blocking I/O platform for asynchronous applications."},
            {"name": "pyo3-async-runtimes", "description": "Bridges from Rust runtimes to Python"},
            {"name": "bad/name", "description": "tokio async runtime"},
            {"name": "serde", "description": "Serialization"},
        ]});
        let docs = crate_docs(&answer, &terms);
        let urls: Vec<&str> = docs.iter().map(|work| work.url.as_str()).collect();
        assert_eq!(
            urls,
            [
                "https://docs.rs/tokio",
                "https://docs.rs/pyo3-async-runtimes"
            ]
        );
    }
}
