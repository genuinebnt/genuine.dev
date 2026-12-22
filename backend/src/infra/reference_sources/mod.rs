//! The indexes "Suggest more" searches (AGENT-PLAN §65.1, R2), each behind the [`ReferenceSource`] port.
//!
//! Every source here is keyless and read-only, at a fixed host: arXiv and OpenAlex (papers), the IETF
//! datatracker (RFCs), MDN and docs.rs (official documentation), media.ccc.de (conference talks). A web-search
//! provider is added only when the owner switched one on in Settings → AI. A source names candidates and
//! nothing more: the caller opens each page and keeps it only if the title matches.
//!
//! What cannot be searched without a key: YouTube and Vimeo have no keyless search (their oEmbed endpoints
//! only describe a URL already known), so a talk on either is found only through a web-search provider or
//! added by pasting its link, which the lookup then reads.

mod docs;
mod open_web;
mod papers;
mod standards;
mod talks;
mod text;
mod web;

use std::time::Duration;

use serde::Serialize;
use serde_json::Value;

use crate::app::ports::{ReferenceSource, SourceUnavailable};
use crate::domain::{ReferenceSearchSettings, Suggested};
use crate::infra::linkcheck::read_capped;

pub use docs::{DocsRs, Mdn};
pub use open_web::{HackerNews, Wikipedia};
pub use papers::{Arxiv, OpenAlex};
pub use standards::Ietf;
pub use talks::MediaCcc;
pub use text::{shares_enough_terms, significant_terms, summary_of};
pub use web::WebSearch;

const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);
/// Registry answers are small; npm's `latest` document, Crossref's work record and a search page fit well inside this.
const REGISTRY_MAX_BYTES: usize = 512 * 1024;

/// Reads from the registries and indexes, which answer in place: the client never follows a redirect off their
/// host and says whose lookup it is.
#[derive(Clone)]
pub struct RegistryClient {
    http: reqwest::Client,
}

impl RegistryClient {
    pub fn new(site_url: &str) -> Result<Self, reqwest::Error> {
        let http = reqwest::Client::builder()
            .timeout(REQUEST_TIMEOUT)
            .redirect(reqwest::redirect::Policy::none())
            .user_agent(format!(
                "genuine-dev-references (+{site_url}; owner's own lookup)"
            ))
            .build()?;
        Ok(Self { http })
    }

    /// `Ok(None)` is a clean 404; `Err` is anything that means "ask again later".
    pub async fn get_text(&self, url: &str) -> Result<Option<String>, SourceUnavailable> {
        self.get_text_with(url, &[]).await
    }

    pub async fn get_text_with(
        &self,
        url: &str,
        headers: &[(&str, &str)],
    ) -> Result<Option<String>, SourceUnavailable> {
        let mut request = self.http.get(url);
        for (name, value) in headers {
            request = request.header(*name, *value);
        }
        Self::read(request).await
    }

    pub async fn post_json(
        &self,
        url: &str,
        headers: &[(&str, &str)],
        body: &Value,
    ) -> Result<Option<String>, SourceUnavailable> {
        let mut request = self.http.post(url).json(body);
        for (name, value) in headers {
            request = request.header(*name, *value);
        }
        Self::read(request).await
    }

    /// A documentation page, which is far larger than a registry's answer (rustdoc's page for `str` is over 600 KB);
    /// the start of the page is what the caller reads, so it is cut at `max_bytes`.
    pub async fn get_page(
        &self,
        url: &str,
        max_bytes: usize,
    ) -> Result<Option<String>, SourceUnavailable> {
        Self::read_up_to(self.http.get(url), max_bytes).await
    }

    async fn read(request: reqwest::RequestBuilder) -> Result<Option<String>, SourceUnavailable> {
        Self::read_up_to(request, REGISTRY_MAX_BYTES).await
    }

    async fn read_up_to(
        request: reqwest::RequestBuilder,
        max_bytes: usize,
    ) -> Result<Option<String>, SourceUnavailable> {
        let response = request.send().await.map_err(|_| SourceUnavailable)?;
        let status = response.status();
        if status == reqwest::StatusCode::NOT_FOUND {
            return Ok(None);
        }
        if !status.is_success() {
            return Err(SourceUnavailable);
        }
        Ok(Some(read_capped(response, max_bytes).await))
    }

    /// A JSON answer, or why there is none: `Err` when the index could not be asked or answered something that is
    /// not JSON, `Ok(None)` for a clean 404.
    async fn get_json(&self, url: &str) -> Result<Option<Value>, SourceUnavailable> {
        match self.get_text(url).await? {
            Some(body) => serde_json::from_str(&body)
                .map(Some)
                .map_err(|_| SourceUnavailable),
            None => Ok(None),
        }
    }
}

/// What a search found, and which indexes could not be asked.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Suggestions {
    pub results: Vec<Suggested>,
    pub searched: Vec<&'static str>,
    pub failed: Vec<&'static str>,
}

/// Every source, as one value so the list can hold them side by side (the port uses static dispatch).
pub enum IndexSource {
    Arxiv(Arxiv),
    OpenAlex(OpenAlex),
    Ietf(Ietf),
    Mdn(Mdn),
    DocsRs(DocsRs),
    MediaCcc(MediaCcc),
    HackerNews(HackerNews),
    Wikipedia(Wikipedia),
    Web(WebSearch),
}

impl ReferenceSource for IndexSource {
    fn name(&self) -> &'static str {
        match self {
            Self::Arxiv(source) => source.name(),
            Self::OpenAlex(source) => source.name(),
            Self::Ietf(source) => source.name(),
            Self::Mdn(source) => source.name(),
            Self::DocsRs(source) => source.name(),
            Self::MediaCcc(source) => source.name(),
            Self::HackerNews(source) => source.name(),
            Self::Wikipedia(source) => source.name(),
            Self::Web(source) => source.name(),
        }
    }

    async fn search(&self, phrase: &str) -> Result<Vec<Suggested>, SourceUnavailable> {
        match self {
            Self::Arxiv(source) => source.search(phrase).await,
            Self::OpenAlex(source) => source.search(phrase).await,
            Self::Ietf(source) => source.search(phrase).await,
            Self::Mdn(source) => source.search(phrase).await,
            Self::DocsRs(source) => source.search(phrase).await,
            Self::MediaCcc(source) => source.search(phrase).await,
            Self::HackerNews(source) => source.search(phrase).await,
            Self::Wikipedia(source) => source.search(phrase).await,
            Self::Web(source) => source.search(phrase).await,
        }
    }
}

/// The keyless sources, papers first.
pub fn default_sources(client: &RegistryClient) -> Vec<IndexSource> {
    vec![
        IndexSource::Arxiv(Arxiv::new(client.clone())),
        IndexSource::OpenAlex(OpenAlex::new(client.clone())),
        IndexSource::Ietf(Ietf::new(client.clone())),
        IndexSource::Mdn(Mdn::new(client.clone())),
        IndexSource::DocsRs(DocsRs::new(client.clone())),
        IndexSource::MediaCcc(MediaCcc::new(client.clone())),
    ]
}

/// The owner's web-search provider as a source, when one is switched on and has a key.
pub fn web_search(
    client: &RegistryClient,
    settings: &ReferenceSearchSettings,
) -> Option<IndexSource> {
    let (provider, key) = settings.active()?;
    Some(IndexSource::Web(WebSearch::new(
        client.clone(),
        provider,
        key.to_owned(),
    )))
}

/// Asks every source at once. Results are interleaved (one from each in turn) so a source with many hits cannot
/// push the others out of the few candidates that are opened and checked.
pub async fn search_all<S: ReferenceSource>(sources: &[S], phrase: &str) -> Suggestions {
    let answers =
        futures_util::future::join_all(sources.iter().map(|source| source.search(phrase))).await;
    let mut suggestions = Suggestions {
        results: Vec::new(),
        searched: sources.iter().map(ReferenceSource::name).collect(),
        failed: Vec::new(),
    };
    let mut lists = Vec::new();
    for (source, answer) in sources.iter().zip(answers) {
        match answer {
            Ok(found) => lists.push(found.into_iter()),
            Err(SourceUnavailable) => suggestions.failed.push(source.name()),
        }
    }
    loop {
        let before = suggestions.results.len();
        for list in &mut lists {
            suggestions.results.extend(list.next());
        }
        if suggestions.results.len() == before {
            break;
        }
    }
    suggestions
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::ReferenceKind;

    fn work(title: &str, source: &'static str) -> Suggested {
        Suggested {
            title: title.to_owned(),
            author: String::new(),
            url: format!("https://example.org/{title}"),
            year: None,
            source,
            kind: ReferenceKind::Paper,
            summary: None,
            verification: None,
        }
    }

    struct Fake(&'static str, Result<Vec<&'static str>, ()>);

    impl ReferenceSource for Fake {
        fn name(&self) -> &'static str {
            self.0
        }
        async fn search(&self, _phrase: &str) -> Result<Vec<Suggested>, SourceUnavailable> {
            match &self.1 {
                Ok(titles) => Ok(titles.iter().map(|title| work(title, self.0)).collect()),
                Err(()) => Err(SourceUnavailable),
            }
        }
    }

    #[tokio::test]
    async fn results_are_interleaved_so_one_chatty_source_cannot_crowd_out_the_rest() {
        let sources = [
            Fake("A", Ok(vec!["a1", "a2", "a3"])),
            Fake("B", Ok(vec!["b1"])),
            Fake("C", Ok(vec!["c1", "c2"])),
        ];
        let found = search_all(&sources, "anything").await;
        let titles: Vec<&str> = found.results.iter().map(|w| w.title.as_str()).collect();
        assert_eq!(titles, ["a1", "b1", "c1", "a2", "c2", "a3"]);
        assert_eq!(found.searched, ["A", "B", "C"]);
    }

    #[tokio::test]
    async fn a_source_that_cannot_be_asked_is_reported_and_the_others_still_answer() {
        let sources = [Fake("A", Err(())), Fake("B", Ok(vec!["b1"]))];
        let found = search_all(&sources, "anything").await;
        assert_eq!(found.failed, ["A"]);
        assert_eq!(found.results.len(), 1);
    }

    #[test]
    fn a_web_search_source_exists_only_with_a_provider_and_a_key() {
        use crate::domain::SearchProviderKind;
        let client = RegistryClient::new("https://example.org").unwrap();
        let settings = |provider, key: Option<&str>| ReferenceSearchSettings {
            provider,
            api_key: key.map(str::to_owned),
            ..ReferenceSearchSettings::default()
        };
        assert!(web_search(&client, &settings(SearchProviderKind::Off, Some("k"))).is_none());
        assert!(web_search(&client, &settings(SearchProviderKind::Brave, None)).is_none());
        assert!(web_search(&client, &settings(SearchProviderKind::Brave, Some("k"))).is_some());
        assert_eq!(default_sources(&client).len(), 6);
    }
}
