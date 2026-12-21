//! Conference talks from media.ccc.de's public API (the CCC congresses, FOSDEM and many other open conferences;
//! no key). YouTube and Vimeo cannot be searched without one, so talks that live only there are not found here.

use serde_json::Value;

use crate::app::ports::{ReferenceSource, SourceUnavailable};
use crate::domain::{ReferenceKind, Suggested};
use crate::infra::reference_lookup::{authors_line, encode_query, surname_of, tidy};

use super::RegistryClient;
use super::text::{shares_enough_terms, significant_terms, summary_of};

const KEPT: usize = 4;
const WATCH_ORIGIN: &str = "https://media.ccc.de/v/";

pub struct MediaCcc {
    client: RegistryClient,
}

impl MediaCcc {
    pub fn new(client: RegistryClient) -> Self {
        Self { client }
    }
}

impl ReferenceSource for MediaCcc {
    fn name(&self) -> &'static str {
        "media.ccc.de"
    }

    async fn search(&self, phrase: &str) -> Result<Vec<Suggested>, SourceUnavailable> {
        let url = format!(
            "https://media.ccc.de/public/events/search?q={}",
            encode_query(phrase)
        );
        let json = self.client.get_json(&url).await?;
        Ok(json
            .map(|json| talks(&json, &significant_terms(phrase)))
            .unwrap_or_default())
    }
}

/// The talks of a media.ccc.de answer that cover the topic, as the pages where they are watched.
fn talks(json: &Value, terms: &[String]) -> Vec<Suggested> {
    let Some(events) = json.get("events").and_then(Value::as_array) else {
        return Vec::new();
    };
    events
        .iter()
        .filter_map(|event| {
            let title = tidy(event.get("title")?.as_str()?);
            let address = event.get("frontend_link")?.as_str()?;
            let description = tidy(
                event
                    .get("description")
                    .and_then(Value::as_str)
                    .unwrap_or(""),
            );
            if title.is_empty()
                || !address.starts_with(WATCH_ORIGIN)
                || !address.chars().all(|c| c.is_ascii_graphic())
                || !shares_enough_terms(terms, &format!("{title} {description}"))
            {
                return None;
            }
            let speakers = event
                .get("persons")
                .and_then(Value::as_array)
                .map(|persons| {
                    persons
                        .iter()
                        .filter_map(Value::as_str)
                        .map(surname_of)
                        .collect()
                })
                .unwrap_or_default();
            Some(Suggested {
                title,
                author: authors_line(speakers),
                url: address.to_owned(),
                year: event
                    .get("release_date")
                    .and_then(Value::as_str)
                    .and_then(|date| date.get(..4)?.parse().ok()),
                source: "media.ccc.de",
                kind: ReferenceKind::Video,
                summary: summary_of(&description),
                verification: None,
            })
        })
        .take(KEPT)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn a_talk_is_offered_with_its_speakers_year_and_watch_page() {
        let terms = significant_terms("memory safety rust");
        let answer = json!({"events": [
            {"title": "Why Is There Rust in our Matrix?", "frontend_link": "https://media.ccc.de/v/matrix-rust",
             "persons": ["Bjoern Reiners", "Nico"], "release_date": "2026-10-22T00:00:00.000+02:00",
             "description": "memory safety is a given everywhere else"},
            {"title": "Knitting", "frontend_link": "https://media.ccc.de/v/knit", "description": "wool"},
            {"title": "Rust memory safety", "frontend_link": "https://evil.example/v/x", "description": ""},
        ]});
        let found = talks(&answer, &terms);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].author, "Reiners, Nico");
        assert_eq!(found[0].year, Some(2026));
        assert_eq!(found[0].kind, ReferenceKind::Video);
    }
}
