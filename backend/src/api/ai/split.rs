//! "Split into a series" (docs/AGENT-PLAN.md §65.4, C5): the part boundaries are the editor's, cut at headings by rule; the
//! model only names each part and writes the one-line recap that opens it. Its answer is judged before the editor sees it,
//! so a proposal can never carry a block, a repeated title or a recap that is not one plain line.

use std::sync::Arc;

use axum::Json;
use axum::extract::State;
use axum::http::HeaderMap;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::visual::{Asked, json_array};
use super::{MAX_DOCUMENT_LEN, check_ai_rate_limit, load, within_budget};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{AiMessage, AiRequest, AiUsage, Role};
use crate::domain::AiFeature;
use crate::domain::series_split::{MAX_PARTS, MAX_RECAP_CHARS, MAX_TITLE_CHARS, MIN_PARTS};
use crate::infra::ai::{self, Completed};
use crate::infra::ai_usage::{self, CallKind};
use crate::infra::ratelimit::RateLimiter;

const MAX_ATTEMPTS: usize = 2;
const MAX_TOKENS: u32 = 2_048;
/// How much of one part the model reads: enough to name it, not the whole post again.
const PART_EXCERPT_CHARS: usize = 3_000;

const RULES: &str = "You split a long technical blog post into a series. The editor has already cut the post into parts at its headings; \
you name each part and write the recap that opens it. Answer with only a JSON array with one object per part, in order, each \
{\"title\": ..., \"recap\": ...}. A title is short and specific (under 70 characters), does not start with \"Part\" and no two \
titles are alike. The recap is one plain sentence of at most 220 characters, with no Markdown: for the first part it says what \
the part covers; for each later part it says what the earlier parts established, so a reader who starts there is caught up. \
Use only what the post says.";

#[derive(Deserialize)]
pub struct SplitReq {
    #[serde(default)]
    title: String,
    parts: Vec<SplitReqPart>,
}

#[derive(Deserialize)]
struct SplitReqPart {
    #[serde(default)]
    heading: String,
    markdown: String,
}

#[derive(Serialize, Debug, PartialEq, Eq)]
pub struct NamedPart {
    title: String,
    recap: String,
}

#[derive(Serialize)]
pub struct SplitOut {
    parts: Vec<NamedPart>,
}

#[derive(Deserialize)]
struct RawPart {
    #[serde(default)]
    title: String,
    #[serde(default)]
    recap: String,
}

/// Names the parts of a post the editor has cut.
pub async fn names(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<SplitReq>,
) -> Result<Json<SplitOut>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "split",
        20,
        std::time::Duration::from_secs(60),
    )?;
    if !(MIN_PARTS..=MAX_PARTS).contains(&req.parts.len()) {
        return Err(ApiError::BadRequest(format!(
            "a series has {MIN_PARTS} to {MAX_PARTS} parts"
        )));
    }
    let total: usize = req.parts.iter().map(|part| part.markdown.len()).sum();
    if total > MAX_DOCUMENT_LEN {
        return Err(ApiError::BadRequest(
            "the post is too long to split in one go".to_owned(),
        ));
    }
    let settings = Arc::new(load(&pool).await?);
    ai_usage::admit(&pool, AiFeature::Rewrite).await?;
    let first = vec![
        AiMessage {
            role: Role::System,
            content: RULES.to_owned(),
        },
        AiMessage {
            role: Role::User,
            content: prompt(&req),
        },
    ];
    let count = req.parts.len();
    let outcome = within_budget(super::REQUEST_BUDGET, async {
        name_rounds(first, count, MAX_ATTEMPTS, |messages| {
            let settings = Arc::clone(&settings);
            Box::pin(async move {
                Ok(ai::complete(
                    &settings,
                    AiRequest {
                        messages,
                        max_tokens: MAX_TOKENS,
                    },
                )
                .await?)
            })
        })
        .await
    })
    .await?;
    for usage in &outcome.usage {
        ai_usage::record(
            &pool,
            CallKind::Feature(AiFeature::Rewrite),
            "split into a series",
            usage,
        )
        .await;
    }
    Ok(Json(SplitOut {
        parts: outcome.parts,
    }))
}

fn prompt(req: &SplitReq) -> String {
    let mut out = String::new();
    if !req.title.trim().is_empty() {
        out.push_str(&format!("Post title: {}\n\n", req.title.trim()));
    }
    for (index, part) in req.parts.iter().enumerate() {
        let excerpt: String = part
            .markdown
            .trim()
            .chars()
            .take(PART_EXCERPT_CHARS)
            .collect();
        let heading = if part.heading.trim().is_empty() {
            "the opening".to_owned()
        } else {
            format!("“{}”", part.heading.trim())
        };
        out.push_str(&format!(
            "Part {} starts at {heading}:\n---\n{excerpt}\n---\n\n",
            index + 1
        ));
    }
    out.push_str(&format!("Answer with {} objects.", req.parts.len()));
    out
}

struct NameOutcome {
    parts: Vec<NamedPart>,
    usage: Vec<AiUsage>,
}

/// Why the model's answer cannot be used, or the parts when it can.
fn judge(raw: Vec<RawPart>, count: usize) -> Result<Vec<NamedPart>, String> {
    if raw.len() != count {
        return Err(format!(
            "there are {count} parts and you gave {} objects",
            raw.len()
        ));
    }
    let mut parts: Vec<NamedPart> = Vec::with_capacity(count);
    for (index, part) in raw.into_iter().enumerate() {
        let number = index + 1;
        let title = part.title.trim().to_owned();
        let recap = part.recap.split_whitespace().collect::<Vec<_>>().join(" ");
        if title.is_empty() || title.chars().count() > MAX_TITLE_CHARS {
            return Err(format!(
                "part {number} needs a title under {MAX_TITLE_CHARS} characters"
            ));
        }
        if parts
            .iter()
            .any(|seen| seen.title.eq_ignore_ascii_case(&title))
        {
            return Err(format!("part {number} repeats the title \"{title}\""));
        }
        if recap.chars().count() > MAX_RECAP_CHARS || recap.contains(":::") || recap.contains('`') {
            return Err(format!(
                "part {number}'s recap must be one plain sentence with no Markdown"
            ));
        }
        parts.push(NamedPart { title, recap });
    }
    Ok(parts)
}

/// Asks, judges, and asks once more with the reason when the answer cannot be used. Separate from the handler so the loop
/// is tested with scripted answers.
async fn name_rounds(
    mut messages: Vec<AiMessage>,
    count: usize,
    max_attempts: usize,
    mut ask: impl FnMut(Vec<AiMessage>) -> Asked,
) -> Result<NameOutcome, ApiError> {
    let mut usage = Vec::new();
    let mut reason = "That was not a JSON array.".to_owned();
    for attempt in 1..=max_attempts {
        let completed: Completed = ask(messages.clone()).await?;
        usage.push(completed.usage);
        let verdict = json_array::<RawPart>(&completed.text)
            .ok_or_else(|| "That was not a JSON array of {title, recap} objects.".to_owned())
            .and_then(|raw| judge(raw, count));
        match verdict {
            Ok(parts) => return Ok(NameOutcome { parts, usage }),
            Err(why) => reason = why,
        }
        if attempt < max_attempts {
            messages.push(AiMessage {
                role: Role::Assistant,
                content: completed.text,
            });
            messages.push(AiMessage {
                role: Role::User,
                content: format!("{reason} Answer again with only the JSON array."),
            });
        }
    }
    Err(ApiError::AiProvider(format!(
        "The parts could not be named: {reason} Ask again."
    )))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    fn scripted(
        answers: Vec<&'static str>,
    ) -> (Arc<Mutex<usize>>, impl FnMut(Vec<AiMessage>) -> Asked) {
        let calls = Arc::new(Mutex::new(0));
        let counter = Arc::clone(&calls);
        let mut answers = answers.into_iter();
        let ask = move |_: Vec<AiMessage>| -> Asked {
            *counter.lock().unwrap() += 1;
            let text = answers.next().unwrap_or("[]").to_owned();
            Box::pin(async move {
                Ok(Completed {
                    text,
                    usage: AiUsage::default(),
                })
            })
        };
        (calls, ask)
    }

    const GOOD: &str = r#"[{"title":"Why locks exist","recap":"The problem of shared state."},{"title":"Mutex and RwLock","recap":"Part one set up the problem."}]"#;

    #[tokio::test]
    async fn a_good_answer_is_taken_as_it_is() {
        let (calls, ask) = scripted(vec![GOOD]);
        let outcome = name_rounds(vec![], 2, 2, ask).await.unwrap();
        assert_eq!(outcome.parts[1].title, "Mutex and RwLock");
        assert_eq!(*calls.lock().unwrap(), 1);
    }

    #[tokio::test]
    async fn the_wrong_number_of_parts_is_asked_again_once() {
        let one = r#"[{"title":"Only","recap":"x"}]"#;
        let (calls, ask) = scripted(vec![one, GOOD]);
        let outcome = name_rounds(vec![], 2, 2, ask).await.unwrap();
        assert_eq!(outcome.parts.len(), 2);
        assert_eq!(*calls.lock().unwrap(), 2);
    }

    #[tokio::test]
    async fn two_wrong_answers_in_a_row_are_an_error_naming_the_reason() {
        let same = r#"[{"title":"Locks","recap":"a"},{"title":"locks","recap":"b"}]"#;
        let (_, ask) = scripted(vec![same, same]);
        let Err(ApiError::AiProvider(message)) = name_rounds(vec![], 2, 2, ask).await.map(|_| ())
        else {
            panic!("expected an error");
        };
        assert!(message.contains("repeats the title"), "{message}");
    }

    #[test]
    fn a_recap_that_is_markdown_is_refused_and_whitespace_is_folded_into_one_line() {
        let block = vec![
            RawPart {
                title: "A".into(),
                recap: ":::callout note\nx\n:::".into(),
            },
            RawPart {
                title: "B".into(),
                recap: "ok".into(),
            },
        ];
        assert!(judge(block, 2).unwrap_err().contains("plain sentence"));
        let folded = judge(
            vec![
                RawPart {
                    title: " A ".into(),
                    recap: "one\n two".into(),
                },
                RawPart {
                    title: "B".into(),
                    recap: String::new(),
                },
            ],
            2,
        )
        .unwrap();
        assert_eq!(
            folded[0],
            NamedPart {
                title: "A".into(),
                recap: "one two".into()
            }
        );
    }
}
