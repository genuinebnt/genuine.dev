//! RFCs, from the IETF datatracker's public API (no key).

use std::collections::HashMap;

use serde_json::Value;

use crate::app::ports::{ReferenceSource, SourceUnavailable};
use crate::domain::{ReferenceKind, Suggested};
use crate::infra::reference_lookup::tidy;

use super::RegistryClient;
use super::text::{shares_enough_terms, significant_terms, summary_of};

/// The datatracker can only match a title by one contiguous piece, so the topic's longest words are asked
/// one at a time and the answers are scored against all of the topic's words.
const WORDS_ASKED: usize = 3;
const PER_WORD: usize = 40;
const KEPT: usize = 4;

pub struct Ietf {
    client: RegistryClient,
}

impl Ietf {
    pub fn new(client: RegistryClient) -> Self {
        Self { client }
    }
}

impl ReferenceSource for Ietf {
    fn name(&self) -> &'static str {
        "IETF RFCs"
    }

    async fn search(&self, phrase: &str) -> Result<Vec<Suggested>, SourceUnavailable> {
        let terms = significant_terms(phrase);
        let mut asked = terms.clone();
        asked.sort_by_key(|term| std::cmp::Reverse(term.chars().count()));
        asked.truncate(WORDS_ASKED);
        let answers = futures_util::future::join_all(asked.iter().map(|word| {
            let url = format!(
                "https://datatracker.ietf.org/api/v1/doc/document/?format=json&type__slug=rfc&title__icontains={word}&limit={PER_WORD}"
            );
            async move { self.client.get_json(&url).await }
        }))
        .await;
        if !answers.is_empty() && answers.iter().all(Result::is_err) {
            return Err(SourceUnavailable);
        }
        let mut by_number: HashMap<u64, Suggested> = HashMap::new();
        for json in answers.into_iter().flatten().flatten() {
            for (number, work) in rfc_works(&json, &terms) {
                by_number.entry(number).or_insert(work);
            }
        }
        let mut works: Vec<(u64, Suggested)> = by_number.into_iter().collect();
        // Newer first: an older RFC is more often obsoleted by one of the others.
        works.sort_by_key(|(number, _)| std::cmp::Reverse(*number));
        Ok(works.into_iter().map(|(_, work)| work).take(KEPT).collect())
    }
}

/// The RFCs of a datatracker answer that talk about the topic, with their number.
fn rfc_works(json: &Value, terms: &[String]) -> Vec<(u64, Suggested)> {
    let Some(documents) = json.get("objects").and_then(Value::as_array) else {
        return Vec::new();
    };
    documents
        .iter()
        .filter_map(|document| {
            let number = document.get("rfc_number")?.as_u64()?;
            let title = tidy(document.get("title")?.as_str()?);
            let summary = tidy(
                document
                    .get("abstract")
                    .and_then(Value::as_str)
                    .unwrap_or(""),
            );
            if title.is_empty() || !shares_enough_terms(terms, &format!("{title} {summary}")) {
                return None;
            }
            Some((
                number,
                Suggested {
                    title: format!("RFC {number}: {title}"),
                    author: "IETF".to_owned(),
                    url: format!("https://www.rfc-editor.org/rfc/rfc{number}"),
                    year: None,
                    source: "IETF RFCs",
                    kind: ReferenceKind::Paper,
                    summary: summary_of(&summary),
                    verification: None,
                },
            ))
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn an_rfc_is_offered_when_its_title_or_abstract_covers_the_topic() {
        let terms = significant_terms("websocket framing");
        let answer = json!({"objects": [
            {"rfc_number": 6455, "title": "The WebSocket Protocol", "abstract": "Defines framing and the opening handshake."},
            {"rfc_number": 7118, "title": "The WebSocket subprotocol for SIP", "abstract": "A transport for SIP."},
            {"rfc_number": null, "title": "No number"},
        ]});
        let works = rfc_works(&answer, &terms);
        assert_eq!(works.len(), 1);
        assert_eq!(works[0].1.title, "RFC 6455: The WebSocket Protocol");
        assert_eq!(works[0].1.url, "https://www.rfc-editor.org/rfc/rfc6455");
        assert_eq!(works[0].1.kind, ReferenceKind::Paper);
    }
}
