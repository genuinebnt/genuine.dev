//! The owner's web-search provider (Settings → AI), for what no keyless index lists: official documentation,
//! talks on YouTube, well-known articles. The provider's host is fixed per provider and the key travels only
//! to it; nothing it returns is trusted until the page has been opened and its title matches.

use scraper::Html;
use serde_json::{Value, json};
use url::Url;

use crate::app::ports::{ReferenceSource, SourceUnavailable};
use crate::domain::{ReferenceKind, SearchProviderKind, Suggested};
use crate::infra::reference_lookup::{encode_query, tidy};

use super::RegistryClient;
use super::text::summary_of;

const KEPT: usize = 8;
const BRAVE_URL: &str = "https://api.search.brave.com/res/v1/web/search";
const TAVILY_URL: &str = "https://api.tavily.com/search";

pub struct WebSearch {
    client: RegistryClient,
    provider: SearchProviderKind,
    key: String,
}

impl WebSearch {
    pub fn new(client: RegistryClient, provider: SearchProviderKind, key: String) -> Self {
        Self {
            client,
            provider,
            key,
        }
    }
}

impl ReferenceSource for WebSearch {
    fn name(&self) -> &'static str {
        match self.provider {
            SearchProviderKind::Tavily => "Tavily",
            SearchProviderKind::Brave | SearchProviderKind::Off => "Brave Search",
        }
    }

    async fn search(&self, phrase: &str) -> Result<Vec<Suggested>, SourceUnavailable> {
        let name = self.name();
        let answer = match self.provider {
            SearchProviderKind::Off => return Ok(Vec::new()),
            SearchProviderKind::Brave => {
                let url = format!("{BRAVE_URL}?q={}&count={KEPT}", encode_query(phrase));
                self.client
                    .get_text_with(
                        &url,
                        &[
                            ("X-Subscription-Token", &self.key),
                            ("Accept", "application/json"),
                        ],
                    )
                    .await
            }
            SearchProviderKind::Tavily => {
                let bearer = format!("Bearer {}", self.key);
                let body = json!({"query": phrase, "max_results": KEPT, "search_depth": "basic"});
                self.client
                    .post_json(TAVILY_URL, &[("Authorization", &bearer)], &body)
                    .await
            }
        };
        let Some(text) = answer.map_err(|()| SourceUnavailable)? else {
            return Ok(Vec::new());
        };
        let json: Value = serde_json::from_str(&text).map_err(|_| SourceUnavailable)?;
        Ok(match self.provider {
            SearchProviderKind::Tavily => hits(&json, "/results", "title", "url", "content", name),
            _ => hits(&json, "/web/results", "title", "url", "description", name),
        })
    }
}

/// The results a provider listed, as candidates. Providers wrap matches in markup, which is removed; an address
/// that is not a plain http(s) one is dropped.
fn hits(
    json: &Value,
    list: &str,
    title_field: &str,
    url_field: &str,
    summary_field: &str,
    source: &'static str,
) -> Vec<Suggested> {
    let Some(results) = json.pointer(list).and_then(Value::as_array) else {
        return Vec::new();
    };
    results
        .iter()
        .filter_map(|result| {
            let title = plain_text(result.get(title_field)?.as_str()?);
            let address = result.get(url_field)?.as_str()?;
            let url = Url::parse(address).ok()?;
            if title.is_empty() || !matches!(url.scheme(), "http" | "https") || !url.has_host() {
                return None;
            }
            let host = url.host_str()?.trim_start_matches("www.").to_owned();
            Some(Suggested {
                title,
                author: host.clone(),
                kind: kind_for_host(&host),
                url: url.to_string(),
                year: None,
                source,
                summary: summary_of(&plain_text(
                    result
                        .get(summary_field)
                        .and_then(Value::as_str)
                        .unwrap_or(""),
                )),
                verification: None,
            })
        })
        .take(KEPT)
        .collect()
}

fn plain_text(markup: &str) -> String {
    tidy(
        &Html::parse_fragment(markup)
            .root_element()
            .text()
            .collect::<String>(),
    )
}

fn kind_for_host(host: &str) -> ReferenceKind {
    let is = |domain: &str| host == domain || host.ends_with(&format!(".{domain}"));
    if is("youtube.com") || is("youtu.be") || is("vimeo.com") || is("media.ccc.de") {
        ReferenceKind::Video
    } else if is("arxiv.org") || is("doi.org") || is("acm.org") || is("ieee.org") {
        ReferenceKind::Paper
    } else {
        ReferenceKind::Article
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn brave_results_lose_their_markup_and_keep_only_web_addresses() {
        let answer = json!({"web": {"results": [
            {"title": "Pin<strong>ning</strong> in Rust", "url": "https://doc.rust-lang.org/std/pin/", "description": "<strong>Pin</strong> keeps a value in place."},
            {"title": "A talk", "url": "https://www.youtube.com/watch?v=abc", "description": ""},
            {"title": "Local file", "url": "file:///etc/passwd", "description": ""},
            {"title": "", "url": "https://example.org/", "description": ""},
        ]}});
        let found = hits(
            &answer,
            "/web/results",
            "title",
            "url",
            "description",
            "Brave Search",
        );
        assert_eq!(found.len(), 2);
        assert_eq!(found[0].title, "Pinning in Rust");
        assert_eq!(
            found[0].summary.as_deref(),
            Some("Pin keeps a value in place.")
        );
        assert_eq!(found[0].author, "doc.rust-lang.org");
        assert_eq!(found[1].kind, ReferenceKind::Video);
    }

    #[test]
    fn tavily_results_are_read_from_their_own_shape() {
        let answer = json!({"results": [
            {"title": "RFC 9110", "url": "https://www.rfc-editor.org/rfc/rfc9110", "content": "HTTP semantics."},
        ]});
        let found = hits(&answer, "/results", "title", "url", "content", "Tavily");
        assert_eq!(found[0].source, "Tavily");
        assert_eq!(found[0].summary.as_deref(), Some("HTTP semantics."));
    }

    #[test]
    fn hosts_decide_the_kind_and_a_lookalike_domain_does_not() {
        assert_eq!(kind_for_host("music.youtube.com"), ReferenceKind::Video);
        assert_eq!(kind_for_host("notyoutube.com"), ReferenceKind::Article);
        assert_eq!(kind_for_host("arxiv.org"), ReferenceKind::Paper);
    }
}
