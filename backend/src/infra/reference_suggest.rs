//! "Suggest more" (AGENT-PLAN §65.1, R2): papers from outside indexes that fit a post, each opened and
//! title-checked, then explained by the model in one line that quotes the passage it supports.
//!
//! The order is the rule. The indexes and the pages decide *what* may be suggested (a link is offered
//! only after it was fetched and its title matches, or it is marked paywalled); the model only writes
//! *why* it fits and may drop a candidate it finds irrelevant. It cannot add a source, and a quote it
//! gives is kept only if it appears verbatim in the paragraph it names. With no model, or one that fails,
//! the verified suggestions are still returned, without the line.

use std::collections::HashSet;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::app::ports::{AiMessage, AiRequest, AiUsage, Role, TextModel};
use crate::domain::{Suggested, canonical_address};
use crate::infra::ai_usage::SearchBudget;
use crate::infra::reference_lookup::ReferenceLookup;

/// Paragraphs of the post sent to the model, and how much of each: enough to say what a passage is about.
const MAX_PARAGRAPHS: usize = 60;
const PARAGRAPH_CHARS: usize = 600;
/// Opened and title-checked at once; the sources are interleaved, so each has some of these.
const MAX_CANDIDATES_CHECKED: usize = 20;
const SUMMARY_PROMPT_CHARS: usize = 200;
const WHY_CHARS: usize = 220;
const QUOTE_CHARS: usize = 200;
const EXPLAIN_MAX_TOKENS: u32 = 1200;

/// One block of the post, numbered as the editor's ¶ numbers are.
#[derive(Debug, Clone, Deserialize)]
pub struct Paragraph {
    pub n: u32,
    pub text: String,
}

#[derive(Debug, Clone, Deserialize)]
pub struct SuggestRequest {
    pub query: String,
    #[serde(default)]
    pub paragraphs: Vec<Paragraph>,
    /// Addresses the post already lists or the author called "not relevant"; they are not suggested again.
    #[serde(default)]
    pub skip: Vec<String>,
}

/// A suggestion as the card shows it.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Suggestion {
    #[serde(flatten)]
    pub work: Suggested,
    /// What the source gives the post, in one sentence; absent when no model wrote it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub why: Option<String>,
    /// The words of the post it supports, copied from the draft.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub quote: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub paragraph: Option<u32>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct SuggestionSet {
    pub results: Vec<Suggestion>,
    pub searched: Vec<&'static str>,
    pub failed: Vec<&'static str>,
    /// Distinct results the indexes returned, before anything was checked.
    pub found: usize,
    pub kept: usize,
    pub budget: SearchBudget,
    /// Whether the model wrote the "why it fits" lines; when not, `model_note` says why.
    pub model_line: bool,
    pub model_note: Option<String>,
}

/// What the model said about one candidate (by its number in the prompt, from 1).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Explanation {
    pub candidate: usize,
    pub paragraph: Option<u32>,
    pub quote: Option<String>,
    pub why: String,
}

fn fold(text: &str) -> String {
    text.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn clip(text: &str, limit: usize) -> String {
    let text = fold(text);
    if text.chars().count() <= limit {
        return text;
    }
    let cut: String = text.chars().take(limit - 1).collect();
    format!("{}…", cut.trim_end())
}

/// What the model is asked: the numbered paragraphs, the numbered candidates, and the shape of the answer.
pub fn explain_prompt(paragraphs: &[Paragraph], candidates: &[Suggested]) -> AiRequest {
    let post: String = paragraphs
        .iter()
        .take(MAX_PARAGRAPHS)
        .map(|paragraph| {
            format!(
                "¶ {}: {}\n",
                paragraph.n,
                clip(&paragraph.text, PARAGRAPH_CHARS)
            )
        })
        .collect();
    let sources: String = candidates
        .iter()
        .enumerate()
        .map(|(index, work)| {
            let year = work
                .year
                .map(|year| format!(", {year}"))
                .unwrap_or_default();
            let about = work
                .summary
                .as_deref()
                .map(|summary| format!("   About: {}\n", clip(summary, SUMMARY_PROMPT_CHARS)))
                .unwrap_or_default();
            format!(
                "{}. {} ({}{year}) [{}]\n{about}",
                index + 1,
                work.title,
                work.author,
                work.source
            )
        })
        .collect();
    AiRequest {
        messages: vec![
            AiMessage {
                role: Role::System,
                content: "You help the author of a technical blog post find sources for it. You are given the \
                    post's numbered paragraphs and numbered candidate sources (a title, authors, a year, the index it came from \
                    and sometimes the index's own one-line summary; nothing else is known about them). For each candidate that clearly supports or extends a \
                    specific passage, answer {\"candidate\": its number, \"paragraph\": the ¶ number, \"quote\": \
                    the words of that paragraph it supports, copied exactly (under 200 characters), or null, \
                    \"why\": one sentence under 160 characters on what the source gives that passage}. Leave out \
                    every candidate that does not fit; never add a source that was not listed and never \
                    describe a source's contents beyond what its title and summary say. Answer with ONLY a JSON array."
                    .to_owned(),
            },
            AiMessage {
                role: Role::User,
                content: format!("Post:\n{post}\nCandidates:\n{sources}"),
            },
        ],
        max_tokens: EXPLAIN_MAX_TOKENS,
    }
}

/// The model's answer as explanations, tolerating a fenced block or a sentence around the array. A
/// malformed answer is no explanations, never an error: the verified suggestions still stand.
pub fn parse_explanations(text: &str) -> Vec<Explanation> {
    let (Some(start), Some(end)) = (text.find('['), text.rfind(']')) else {
        return Vec::new();
    };
    let Ok(Value::Array(rows)) = serde_json::from_str::<Value>(&text[start..=end]) else {
        return Vec::new();
    };
    rows.iter()
        .filter_map(|row| {
            let candidate = usize::try_from(row.get("candidate")?.as_u64()?).ok()?;
            let why = clip(row.get("why")?.as_str()?, WHY_CHARS);
            (candidate >= 1 && !why.is_empty()).then(|| Explanation {
                candidate,
                paragraph: row
                    .get("paragraph")
                    .and_then(Value::as_u64)
                    .and_then(|n| u32::try_from(n).ok()),
                quote: row
                    .get("quote")
                    .and_then(Value::as_str)
                    .map(|quote| clip(quote, QUOTE_CHARS))
                    .filter(|quote| !quote.is_empty()),
                why,
            })
        })
        .collect()
}

/// Joins explanations to candidates. A candidate with no explanation was judged not to fit and is
/// dropped; a quote that is not in the paragraph it names (or a paragraph that does not exist) is
/// removed, so the card never quotes words the post does not contain.
pub fn apply_explanations(
    candidates: Vec<Suggested>,
    explanations: &[Explanation],
    paragraphs: &[Paragraph],
) -> Vec<Suggestion> {
    candidates
        .into_iter()
        .enumerate()
        .filter_map(|(index, work)| {
            let explanation = explanations.iter().find(|e| e.candidate == index + 1)?;
            let paragraph = explanation
                .paragraph
                .and_then(|n| paragraphs.iter().find(|p| p.n == n));
            let quote = paragraph.and_then(|paragraph| {
                let quote = explanation.quote.as_deref()?;
                fold(&paragraph.text)
                    .contains(quote)
                    .then(|| quote.to_owned())
            });
            Some(Suggestion {
                work,
                why: Some(explanation.why.clone()),
                paragraph: paragraph.map(|p| p.n),
                quote,
            })
        })
        .collect()
}

/// Asks the model for the lines. `Err` carries what to tell the author: no model, switched off, or failed.
async fn explain<M: TextModel>(
    model: &M,
    paragraphs: &[Paragraph],
    candidates: &[Suggested],
) -> Result<(Vec<Explanation>, AiUsage), String> {
    let answer = model
        .complete(explain_prompt(paragraphs, candidates))
        .await
        .map_err(|error| {
            tracing::warn!(%error, "the model could not write the reference lines");
            "The model did not answer, so there is no line on why each fits.".to_owned()
        })?;
    Ok((parse_explanations(&answer.text), answer.usage))
}

/// Runs a search that was already admitted by the daily budget.
pub async fn suggest_references<M: TextModel>(
    lookup: &ReferenceLookup,
    model: Result<&M, String>,
    request: SuggestRequest,
    budget: SearchBudget,
) -> Option<(SuggestionSet, AiUsage)> {
    let searched = lookup.suggest(&request.query).await?;
    let mut seen: HashSet<String> = HashSet::new();
    let distinct: Vec<Suggested> = searched
        .results
        .into_iter()
        .filter(|work| seen.insert(canonical_address(&work.url)))
        .collect();
    let found = distinct.len();
    let skipped: HashSet<String> = request
        .skip
        .iter()
        .map(|url| canonical_address(url))
        .collect();
    let fresh: Vec<Suggested> = distinct
        .into_iter()
        .filter(|work| !skipped.contains(&canonical_address(&work.url)))
        .take(MAX_CANDIDATES_CHECKED)
        .collect();
    let verified = lookup.verify(fresh).await;

    let (results, usage, model_line, model_note) =
        write_lines(model, &request.paragraphs, verified).await;
    let set = SuggestionSet {
        kept: results.len(),
        results,
        searched: searched.searched,
        failed: searched.failed,
        found,
        budget,
        model_line,
        model_note,
    };
    Some((set, usage))
}

/// Adds the model's lines to verified candidates, or returns them bare with the reason there are none.
async fn write_lines<M: TextModel>(
    model: Result<&M, String>,
    paragraphs: &[Paragraph],
    verified: Vec<Suggested>,
) -> (Vec<Suggestion>, AiUsage, bool, Option<String>) {
    let bare = |verified: Vec<Suggested>| -> Vec<Suggestion> {
        verified
            .into_iter()
            .map(|work| Suggestion {
                work,
                why: None,
                quote: None,
                paragraph: None,
            })
            .collect()
    };
    if verified.is_empty() {
        return (Vec::new(), AiUsage::default(), false, None);
    }
    if paragraphs.is_empty() {
        let note = "Write some text first and each suggestion can say which passage it supports.";
        return (
            bare(verified),
            AiUsage::default(),
            false,
            Some(note.to_owned()),
        );
    }
    let model = match model {
        Ok(model) => model,
        Err(note) => return (bare(verified), AiUsage::default(), false, Some(note)),
    };
    match explain(model, paragraphs, &verified).await {
        Ok((explanations, usage)) if !explanations.is_empty() => (
            apply_explanations(verified, &explanations, paragraphs),
            usage,
            true,
            None,
        ),
        Ok((_, usage)) => (
            bare(verified),
            usage,
            false,
            Some(
                "The model gave no usable lines, so each result is shown as it was found."
                    .to_owned(),
            ),
        ),
        Err(note) => (bare(verified), AiUsage::default(), false, Some(note)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::app::ports::ModelAnswer;
    use crate::domain::{ReferenceKind, Verification};
    use crate::error::AppError;

    fn work(title: &str, url: &str) -> Suggested {
        Suggested {
            title: title.to_owned(),
            author: "Michael".to_owned(),
            url: url.to_owned(),
            year: Some(2004),
            source: "OpenAlex",
            kind: ReferenceKind::Paper,
            summary: None,
            verification: Some(Verification::Checked),
        }
    }

    fn post() -> Vec<Paragraph> {
        vec![
            Paragraph {
                n: 1,
                text: "Lock-free queues are hard.".to_owned(),
            },
            Paragraph {
                n: 2,
                text: "A recycled address looks identical  to the old one. Tags help.".to_owned(),
            },
        ]
    }

    struct Scripted(Result<&'static str, ()>);

    impl TextModel for Scripted {
        async fn complete(&self, _request: AiRequest) -> Result<ModelAnswer, AppError> {
            match self.0 {
                Ok(text) => Ok(ModelAnswer {
                    text: text.to_owned(),
                    usage: AiUsage {
                        input_tokens: 10,
                        output_tokens: 5,
                        cost_usd: Some(0.001),
                        ..AiUsage::default()
                    },
                }),
                Err(()) => Err(AppError::Config("no key".to_owned())),
            }
        }
    }

    #[test]
    fn the_prompt_numbers_paragraphs_and_candidates_and_says_what_to_leave_out() {
        let request = explain_prompt(
            &post(),
            &[work("Hazard pointers", "https://doi.org/10.1/x")],
        );
        let user = &request.messages[1].content;
        assert!(user.contains("¶ 2: A recycled address looks identical to the old one."));
        assert!(user.contains("1. Hazard pointers (Michael, 2004)"));
        assert!(
            request.messages[0]
                .content
                .contains("Leave out every candidate that does not fit")
        );
    }

    #[test]
    fn an_answer_is_read_through_a_code_fence_and_a_malformed_one_is_nothing() {
        let fenced = "Here you go:\n```json\n[{\"candidate\": 1, \"paragraph\": 2, \"quote\": \"a recycled address\", \"why\": \"The standard alternative.\"},\n {\"candidate\": 0, \"why\": \"bad number\"}, {\"candidate\": 2, \"why\": \" \"}]\n```";
        let parsed = parse_explanations(fenced);
        assert_eq!(parsed.len(), 1);
        assert_eq!(parsed[0].paragraph, Some(2));
        assert!(parse_explanations("no array here").is_empty());
        assert!(parse_explanations("[{broken").is_empty());
    }

    #[test]
    fn a_candidate_the_model_left_out_is_dropped_and_a_quote_must_be_in_the_paragraph() {
        let candidates = vec![
            work("Hazard pointers", "https://doi.org/10.1/a"),
            work("Unrelated", "https://doi.org/10.1/b"),
            work("Tagging", "https://doi.org/10.1/c"),
        ];
        let explanations = parse_explanations(
            r#"[{"candidate":1,"paragraph":2,"quote":"looks identical to the old one","why":"Alternative to tagging."},
                {"candidate":3,"paragraph":2,"quote":"words the post never says","why":"Covers tagging."}]"#,
        );
        let kept = apply_explanations(candidates, &explanations, &post());
        assert_eq!(kept.len(), 2);
        assert_eq!(
            kept[0].quote.as_deref(),
            Some("looks identical to the old one")
        );
        assert_eq!(kept[0].paragraph, Some(2));
        assert_eq!(kept[1].quote, None, "an invented quote is not shown");
        assert_eq!(kept[1].paragraph, Some(2));
    }

    #[test]
    fn a_paragraph_that_does_not_exist_is_not_tied_to() {
        let explanations =
            parse_explanations(r#"[{"candidate":1,"paragraph":9,"quote":"x","why":"Fits."}]"#);
        let kept = apply_explanations(
            vec![work("A", "https://doi.org/10.1/a")],
            &explanations,
            &post(),
        );
        assert_eq!((kept[0].paragraph, kept[0].quote.clone()), (None, None));
    }

    #[tokio::test]
    async fn the_model_line_is_written_with_a_scripted_model_and_its_usage_is_returned() {
        let model = Scripted(Ok(
            r#"[{"candidate":1,"paragraph":2,"quote":"A recycled address","why":"Alternative."}]"#,
        ));
        let (lines, usage, written, note) = write_lines(
            Ok(&model),
            &post(),
            vec![work("A", "https://doi.org/10.1/a")],
        )
        .await;
        assert!(written && note.is_none());
        assert_eq!(lines[0].why.as_deref(), Some("Alternative."));
        assert_eq!(usage.output_tokens, 5);
    }

    #[tokio::test]
    async fn without_a_model_the_verified_results_stay_and_say_why_there_is_no_line() {
        let verified = vec![work("A", "https://doi.org/10.1/a")];
        let none: Result<&Scripted, String> = Err("Add a model key in Settings → AI.".to_owned());
        let (lines, _, written, note) = write_lines(none, &post(), verified.clone()).await;
        assert_eq!((lines.len(), written), (1, false));
        assert_eq!(note.as_deref(), Some("Add a model key in Settings → AI."));
        assert_eq!(lines[0].why, None);

        let failing = Scripted(Err(()));
        let (lines, _, written, note) = write_lines(Ok(&failing), &post(), verified.clone()).await;
        assert_eq!((lines.len(), written), (1, false));
        assert!(note.unwrap().contains("did not answer"));

        let rambling = Scripted(Ok("I cannot help"));
        let (lines, _, written, _) = write_lines(Ok(&rambling), &post(), verified.clone()).await;
        assert_eq!((lines.len(), written), (1, false));

        let (lines, _, _, note) = write_lines(Ok(&rambling), &[], verified).await;
        assert_eq!(lines.len(), 1);
        assert!(note.unwrap().starts_with("Write some text first"));
    }
}
