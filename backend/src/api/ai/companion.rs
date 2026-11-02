//! The reading companion: answers, summaries and explanations for a reader of one post.
//!
//! Open to everyone, unlike every other AI endpoint, so it is deliberately narrow: the
//! server reads the post itself (the client names it by slug), so the only text that
//! leaves for the provider is that post, the reader's question and the passage they
//! selected. The owner opts in under Settings → AI, and the monthly cap and a per-IP
//! rate limit bound what the public can spend.

use std::convert::Infallible;
use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::body::{Body, Bytes};
use axum::extract::State;
use axum::http::{HeaderMap, HeaderValue, header};
use axum::response::Response;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::{check_ai_rate_limit, check_max_len, load};
use crate::api::ApiError;
use crate::api::content::readable_doc;
use crate::app::ports::{AiMessage, AiRequest, Role};
use crate::domain::{AiAvailability, AiFeature};
use crate::infra::ai::{self, Streamed};
use crate::infra::ai_usage::{self, CallKind};
use crate::infra::cache::SharedContentRepo;
use crate::infra::ratelimit::RateLimiter;

const MAX_QUESTION_LEN: usize = 500;
const MAX_SELECTION_LEN: usize = 2_000;
const MAX_HEADING_LEN: usize = 200;
/// Enough for a long article; beyond it the tail is dropped rather than the request refused.
const MAX_POST_CHARS: usize = 24_000;
const ANSWER_MAX_TOKENS: u32 = 700;

#[derive(Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum Task {
    Ask,
    Tldr,
    Explain,
}

#[derive(Deserialize)]
pub struct CompanionReq {
    slug: String,
    task: Task,
    question: Option<String>,
    selection: Option<String>,
    /// Heading text of the section the reader is in; "so far" ends with that section.
    through: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum CompanionState {
    /// Switched off, or no model key: the reader's panel hides the AI parts.
    Off,
    Ready,
    /// This month's cap is spent: the panel says so instead of failing.
    Paused,
}

#[derive(Serialize)]
pub struct CompanionStatus {
    state: CompanionState,
}

/// Whether the companion can answer right now, so the panel knows what to show.
pub async fn status(State(pool): State<PgPool>) -> Result<Json<CompanionStatus>, ApiError> {
    let features = ai_usage::load_features(&pool).await;
    let key_present = ai::resolve_api_key(&load(&pool).await?).is_some();
    let spent = ai_usage::month_spend(&pool).await?;
    // The public panel learns only "off" or "paused", never whether a key is missing.
    let state = match features.availability(AiFeature::Companion, key_present, spent) {
        AiAvailability::Ready => CompanionState::Ready,
        AiAvailability::CapReached => CompanionState::Paused,
        AiAvailability::NoKey | AiAvailability::SwitchedOff => CompanionState::Off,
    };
    Ok(Json(CompanionStatus { state }))
}

const SYSTEM_PROMPT: &str = "You are the reading companion on genuine.dev, a technical blog. \
    Help the reader with the post below and nothing else: answer only from its text, and say \
    plainly when it doesn't cover something instead of guessing. When a claim comes from a \
    section, cite it as [§ Section heading] using the heading text exactly as it appears in the \
    post. Be brief: a short paragraph or a few bullets, plain text with no headings.";

fn task_prompt(req: &CompanionReq) -> Result<String, ApiError> {
    let question = req.question.as_deref().map(str::trim).unwrap_or("");
    let selection = req.selection.as_deref().map(str::trim).unwrap_or("");
    match req.task {
        Task::Ask if question.is_empty() => Err(ApiError::BadRequest("ask a question".to_owned())),
        Task::Ask => Ok(question.to_owned()),
        Task::Tldr => Ok(
            "Summarise the post up to the end of the text given, in three or four bullets, as a TL;DR."
                .to_owned(),
        ),
        Task::Explain if selection.is_empty() => {
            Err(ApiError::BadRequest("select a passage to explain".to_owned()))
        }
        Task::Explain => Ok(format!(
            "Explain this passage from the post in plain words, with the context it needs:\n\n\"{selection}\"{}",
            if question.is_empty() {
                String::new()
            } else {
                format!("\n\nThe reader also asks: {question}")
            }
        )),
    }
}

/// The post as the model reads it: the markdown, ended after the section named by `through`
/// (when it is found) and capped at [`MAX_POST_CHARS`].
fn post_context(markdown: &str, through: Option<&str>) -> String {
    let heading_text = |line: &str| -> Option<String> {
        line.starts_with('#')
            .then(|| line.trim_start_matches('#').trim().to_lowercase())
    };
    let wanted = through.map(|t| t.trim().to_lowercase());
    let mut found = false;
    let mut kept = Vec::new();
    for line in markdown.lines() {
        if let Some(text) = heading_text(line) {
            if found {
                break;
            }
            found = wanted.as_deref() == Some(text.as_str());
        }
        kept.push(line);
    }
    let scoped = if found {
        kept.join("\n")
    } else {
        markdown.to_owned()
    };
    scoped.chars().take(MAX_POST_CHARS).collect()
}

fn event_line(event: &serde_json::Value) -> Bytes {
    let mut line = event.to_string();
    line.push('\n');
    Bytes::from(line)
}

/// Streams the answer as lines of JSON: `{"t":"text","text":…}` pieces, then `{"t":"done"}`,
/// or `{"t":"error","message":…}` if the provider fails part-way. Refusals before the first
/// piece (off, cap spent, rate limit) are ordinary error responses.
pub async fn ask(
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<CompanionReq>,
) -> Result<Response, ApiError> {
    check_ai_rate_limit(&limiter, &headers, "companion", 8, Duration::from_secs(60))?;
    check_ai_rate_limit(
        &limiter,
        &headers,
        "companion-day",
        80,
        Duration::from_secs(24 * 60 * 60),
    )?;
    for (field, value, max) in [
        ("question", req.question.as_deref(), MAX_QUESTION_LEN),
        ("selection", req.selection.as_deref(), MAX_SELECTION_LEN),
        ("through", req.through.as_deref(), MAX_HEADING_LEN),
    ] {
        check_max_len(field, value.unwrap_or(""), max)?;
    }
    let prompt = task_prompt(&req)?;
    ai_usage::admit(&pool, AiFeature::Companion).await?;
    let doc = readable_doc(&content_repo, &req.slug).await?;
    let context = post_context(&doc.body_markdown, req.through.as_deref());
    let settings = load(&pool).await?;
    let answer = ai::stream(
        &settings,
        AiRequest {
            messages: vec![
                AiMessage {
                    role: Role::System,
                    content: format!("{SYSTEM_PROMPT}\n\nPost \"{}\":\n{context}", doc.title),
                },
                AiMessage {
                    role: Role::User,
                    content: prompt,
                },
            ],
            max_tokens: ANSWER_MAX_TOKENS,
        },
    )
    .await?;

    let label = format!("{} · {}", doc.slug, req.question.as_deref().unwrap_or(""));
    let lines = answer.then(move |step| {
        let pool = pool.clone();
        let label = label.clone();
        async move {
            let event = match step {
                Ok(Streamed::Text(text)) => serde_json::json!({ "t": "text", "text": text }),
                Ok(Streamed::Finished(usage)) => {
                    ai_usage::record(
                        &pool,
                        CallKind::Feature(AiFeature::Companion),
                        &label,
                        &usage,
                    )
                    .await;
                    serde_json::json!({ "t": "done" })
                }
                Err(err) => {
                    tracing::warn!(error = %err, "companion answer failed");
                    serde_json::json!({
                        "t": "error",
                        "message": "The model didn't answer. Try again in a moment."
                    })
                }
            };
            Ok::<_, Infallible>(event_line(&event))
        }
    });

    let mut response = Response::new(Body::from_stream(lines));
    let headers = response.headers_mut();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/x-ndjson"),
    );
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    headers.insert("x-accel-buffering", HeaderValue::from_static("no"));
    Ok(response)
}

#[cfg(test)]
mod tests {
    use super::*;

    const POST: &str = "Intro.\n\n## One\nfirst\n\n### One A\nnested\n\n## Two\nsecond\n";

    #[test]
    fn context_ends_after_the_named_section() {
        let context = post_context(POST, Some("One"));
        assert!(context.contains("first"));
        assert!(!context.contains("nested"));
        assert!(!context.contains("second"));
    }

    #[test]
    fn context_keeps_the_whole_post_when_the_section_is_unknown() {
        assert_eq!(post_context(POST, Some("Nowhere")), POST);
    }

    #[test]
    fn context_is_capped() {
        let long = "a".repeat(MAX_POST_CHARS + 50);
        assert_eq!(post_context(&long, None).chars().count(), MAX_POST_CHARS);
    }

    #[test]
    fn explaining_needs_a_selection_and_asking_needs_a_question() {
        let request = |task, question: Option<&str>, selection: Option<&str>| CompanionReq {
            slug: "p".to_owned(),
            task,
            question: question.map(str::to_owned),
            selection: selection.map(str::to_owned),
            through: None,
        };
        assert!(task_prompt(&request(Task::Explain, None, Some("  "))).is_err());
        assert!(task_prompt(&request(Task::Ask, Some(" "), None)).is_err());
        assert!(task_prompt(&request(Task::Tldr, None, None)).is_ok());
    }
}
