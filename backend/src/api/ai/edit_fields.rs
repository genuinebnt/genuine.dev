//! "Edit with AI" on an admin form (docs/AGENT-PLAN.md §65.3): the form sends its current fields and one instruction, and
//! gets back a proposed value for each field the instruction changes.
//!
//! It is a proposal and nothing more: this writes nothing, and the form saves through its own Save. Which fields exist is
//! decided by [`EditKind`], not by the request, so a secret cannot be sent or returned. The answer is structured (a JSON
//! object of field values); each value is checked against the field's shape, and a value that fails is sent back to the
//! model with the reason, up to [`MAX_ATTEMPTS`] times. What still fails is returned as `rejected`, never as a proposal.
//! Admission, the privacy setting and the usage log are the ones `compose` uses.

use std::collections::BTreeMap;
use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::State;
use axum::http::HeaderMap;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::PgPool;

use super::{MAX_CONTEXT_LEN, MAX_INSTRUCTION_LEN, check_ai_rate_limit, check_max_len, load};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{AiMessage, AiRequest, AiUsage, Role};
use crate::domain::field_edit::{EditKind, FieldSpec, check_current_values, normalise_proposal};
use crate::domain::{AiFeature, AiSettings};
use crate::infra::ai::{self, Completed};
use crate::infra::ai_usage::{self, CallKind};
use crate::infra::ratelimit::RateLimiter;

/// One answer and up to two repairs.
const MAX_ATTEMPTS: usize = 3;
const MAX_TOKENS: u32 = 2048;
const USAGE_LABEL_CHARS: usize = 80;

const SYSTEM_PROMPT: &str = "You edit the text fields of one form in a technical blog's admin. The owner gives an \
    instruction; change only the fields it needs and leave every other field out of your answer. Keep the owner's voice \
    and every fact they stated; never invent facts, names, numbers or links. Respect each field's limits exactly. \
    Answer with ONLY a JSON object of the form {\"fields\": {\"<name>\": \"<new value>\"}} where every value is a string \
    (one entry per line for a list of lines, tags separated by commas). No text before or after it, no code fence.";

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct EditFieldsReq {
    kind: EditKind,
    instruction: String,
    /// The form's fields as they are now. Only fields [`EditKind`] lists are accepted.
    fields: BTreeMap<String, String>,
    /// Background the instruction may need (the draft's opening, for a summary). Never edited.
    #[serde(default)]
    context: String,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Proposal {
    field: &'static str,
    label: &'static str,
    before: String,
    after: String,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Rejected {
    field: String,
    reason: String,
}

#[derive(Serialize)]
pub struct EditFieldsOut {
    kind: EditKind,
    /// Fields whose value changes, in the form's order.
    proposals: Vec<Proposal>,
    /// Fields the answer left as they are.
    unchanged: Vec<&'static str>,
    /// Fields whose answer broke the field's rules even after repair, and answers about fields that were not asked for.
    rejected: Vec<Rejected>,
    attempts: usize,
    /// The model that answered, for the "3 calls · model" line on a list.
    model: String,
}

/// The settings with the model swapped for the fast one, when there is one. Same provider and key.
fn fast_route(settings: AiSettings) -> AiSettings {
    match settings.fast_model_name().map(str::to_owned) {
        Some(fast) => AiSettings {
            model: fast,
            ..settings
        },
        None => settings,
    }
}

pub async fn edit_fields(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<EditFieldsReq>,
) -> Result<Json<EditFieldsOut>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "edit-fields",
        60,
        Duration::from_secs(60),
    )?;
    check_max_len("instruction", &req.instruction, MAX_INSTRUCTION_LEN)?;
    check_max_len("context", &req.context, MAX_CONTEXT_LEN)?;
    if req.instruction.trim().is_empty() {
        return Err(ApiError::BadRequest("say what to change".to_owned()));
    }
    let current = check_current_values(req.kind, &req.fields)?;
    let settings = load(&pool).await?;
    let features = ai_usage::admit(&pool, AiFeature::Rewrite).await?;
    // The owner's privacy setting keeps the draft out of every request; the form's own fields still go.
    let context = if features.selection_only {
        ""
    } else {
        req.context.as_str()
    };
    let first = opening_messages(req.kind, &current, req.instruction.trim(), context);

    // A field rewrite is the cheap kind of task: the fast model when the owner set one (Settings → AI), else the main model.
    let settings = Arc::new(fast_route(settings));
    let outcome = super::within_budget(super::REQUEST_BUDGET, async {
        propose_rounds(req.kind, &current, first, MAX_ATTEMPTS, |messages| {
            let settings = Arc::clone(&settings);
            Box::pin(async move {
                let request = AiRequest {
                    messages,
                    max_tokens: MAX_TOKENS,
                };
                Ok(ai::complete(&settings, request).await?)
            })
        })
        .await
    })
    .await?;

    let label = format!(
        "{} · edit {}",
        super::leading_chars(req.instruction.trim(), USAGE_LABEL_CHARS),
        req.kind.noun()
    );
    for usage in &outcome.usage {
        ai_usage::record(&pool, CallKind::Feature(AiFeature::Rewrite), &label, usage).await;
    }
    Ok(Json(EditFieldsOut {
        kind: req.kind,
        proposals: outcome.proposals,
        unchanged: outcome.unchanged,
        rejected: outcome.rejected,
        attempts: outcome.attempts,
        model: settings.model.clone(),
    }))
}

fn opening_messages(
    kind: EditKind,
    current: &BTreeMap<&'static str, String>,
    instruction: &str,
    context: &str,
) -> Vec<AiMessage> {
    let mut user = format!(
        "The owner is editing a {}.\n\nFields you may change:\n",
        kind.noun()
    );
    for spec in kind
        .fields()
        .iter()
        .filter(|spec| current.contains_key(spec.name))
    {
        user.push_str(&format!(
            "- {} ({}): {}\n  current: {}\n",
            spec.name,
            spec.label,
            spec.shape.describe(),
            serde_json::to_string(&current[spec.name]).unwrap_or_default()
        ));
    }
    if !context.trim().is_empty() {
        user.push_str(&format!(
            "\nBackground, for reference only; do not change it:\n---\n{}\n---\n",
            super::fit_context(context).trim()
        ));
    }
    user.push_str(&format!("\nInstruction: {instruction}\n"));
    vec![
        AiMessage {
            role: Role::System,
            content: SYSTEM_PROMPT.to_owned(),
        },
        AiMessage {
            role: Role::User,
            content: user,
        },
    ]
}

type Asked = Pin<Box<dyn Future<Output = Result<Completed, ApiError>> + Send>>;

struct Outcome {
    proposals: Vec<Proposal>,
    unchanged: Vec<&'static str>,
    rejected: Vec<Rejected>,
    attempts: usize,
    usage: Vec<AiUsage>,
}

/// What one answer contained once read against the form's fields.
#[derive(Default)]
struct Reading {
    /// Values that passed their field's rules, in their spelling.
    valid: BTreeMap<&'static str, String>,
    /// Fields that broke a rule, with what is wrong, so the model can mend them.
    broken: BTreeMap<&'static str, String>,
    /// Answers about fields the request did not offer.
    strays: Vec<String>,
}

/// Asks, reads the answer against the field rules, and asks again about the fields that broke one, until every field
/// passes or the attempts run out. Separate from the handler so the loop can be tested with scripted answers.
async fn propose_rounds(
    kind: EditKind,
    current: &BTreeMap<&'static str, String>,
    mut messages: Vec<AiMessage>,
    max_attempts: usize,
    mut ask: impl FnMut(Vec<AiMessage>) -> Asked,
) -> Result<Outcome, ApiError> {
    let mut usage = Vec::new();
    let mut valid: BTreeMap<&'static str, String> = BTreeMap::new();
    let mut strays: Vec<String> = Vec::new();
    let mut attempts = 0;
    let mut unreadable = None;
    let mut broken = BTreeMap::new();
    while attempts < max_attempts {
        attempts += 1;
        let completed = ask(messages.clone()).await?;
        usage.push(completed.usage);
        match read_answer(kind, current, &completed.text) {
            Ok(reading) => {
                valid.extend(reading.valid);
                for stray in reading.strays {
                    if !strays.contains(&stray) {
                        strays.push(stray);
                    }
                }
                broken = reading.broken;
                for name in broken.keys() {
                    valid.remove(name);
                }
                unreadable = None;
            }
            Err(problem) => unreadable = Some(problem),
        }
        let feedback = match (&unreadable, broken.is_empty()) {
            (None, true) => break,
            (Some(problem), _) => format!(
                "That answer could not be read: {problem}. Answer again with only the JSON object."
            ),
            (None, false) => {
                let list = broken
                    .iter()
                    .map(|(name, reason)| format!("- {name} {reason}"))
                    .collect::<Vec<_>>()
                    .join("\n");
                format!(
                    "These fields break their rules:\n{list}\n\nAnswer again with only those fields, corrected, as the same JSON object."
                )
            }
        };
        messages.push(AiMessage {
            role: Role::Assistant,
            content: completed.text,
        });
        messages.push(AiMessage {
            role: Role::User,
            content: feedback,
        });
    }

    let mut rejected: Vec<Rejected> = broken
        .into_iter()
        .map(|(field, reason)| Rejected {
            field: field.to_owned(),
            reason: reason.to_owned(),
        })
        .collect();
    if let Some(problem) = unreadable {
        rejected.push(Rejected {
            field: "answer".to_owned(),
            reason: problem,
        });
    }
    rejected.extend(strays.into_iter().map(|field| Rejected {
        field,
        reason: "was not part of this request".to_owned(),
    }));

    let mut proposals = Vec::new();
    let mut unchanged = Vec::new();
    for spec in kind
        .fields()
        .iter()
        .filter(|spec| current.contains_key(spec.name))
    {
        let Some(after) = valid.get(spec.name) else {
            continue;
        };
        let before = &current[spec.name];
        if after == &spelled(spec, before) {
            unchanged.push(spec.name);
        } else {
            proposals.push(Proposal {
                field: spec.name,
                label: spec.label,
                before: before.clone(),
                after: after.clone(),
            });
        }
    }
    Ok(Outcome {
        proposals,
        unchanged,
        rejected,
        attempts,
        usage,
    })
}

/// The current value in the spelling a proposal would have, so "the same words" is not reported as a change.
fn spelled(spec: &FieldSpec, current: &str) -> String {
    normalise_proposal(spec, current).unwrap_or_else(|_| current.trim().to_owned())
}

/// Reads the model's answer: the JSON object, then each field in it against its rules. `Err` when there is no object to
/// read at all.
fn read_answer(
    kind: EditKind,
    current: &BTreeMap<&'static str, String>,
    text: &str,
) -> Result<Reading, String> {
    let object = json_object(text).ok_or_else(|| "it holds no JSON object".to_owned())?;
    let answer: Value =
        serde_json::from_str(object).map_err(|err| format!("the JSON is invalid ({err})"))?;
    let fields = answer
        .get("fields")
        .and_then(Value::as_object)
        .ok_or_else(|| "it has no \"fields\" object".to_owned())?;
    let mut reading = Reading::default();
    for (name, value) in fields {
        let Some(spec) = kind
            .field(name)
            .filter(|spec| current.contains_key(spec.name))
        else {
            reading.strays.push(name.clone());
            continue;
        };
        let raw = match value_text(spec, value) {
            Ok(raw) => raw,
            Err(reason) => {
                reading.broken.insert(spec.name, reason);
                continue;
            }
        };
        match normalise_proposal(spec, &raw) {
            Ok(value) => {
                reading.valid.insert(spec.name, value);
            }
            Err(reason) => {
                reading.broken.insert(spec.name, reason);
            }
        }
    }
    Ok(reading)
}

/// A value as text: a string as it is, and for a list field an array of strings joined the way the form writes it.
fn value_text(spec: &FieldSpec, value: &Value) -> Result<String, String> {
    match value {
        Value::String(text) => Ok(text.clone()),
        Value::Array(items) if spec.shape.is_list() => {
            let separator = if matches!(
                spec.shape,
                crate::domain::field_edit::FieldShape::Tags { .. }
            ) {
                ", "
            } else {
                "\n"
            };
            items
                .iter()
                .map(|item| {
                    item.as_str()
                        .map(str::to_owned)
                        .ok_or_else(|| "must hold only text".to_owned())
                })
                .collect::<Result<Vec<_>, _>>()
                .map(|items| items.join(separator))
        }
        _ => Err("must be text".to_owned()),
    }
}

/// The outermost `{ … }` of an answer, so a stray sentence or a code fence around it does not matter.
fn json_object(text: &str) -> Option<&str> {
    let start = text.find('{')?;
    let end = text.rfind('}')?;
    (end > start).then(|| &text[start..=end])
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    type SeenPrompts = Arc<Mutex<Vec<Vec<AiMessage>>>>;

    fn scripted(answers: Vec<&'static str>) -> (SeenPrompts, impl FnMut(Vec<AiMessage>) -> Asked) {
        let seen = Arc::new(Mutex::new(Vec::new()));
        let log = Arc::clone(&seen);
        let mut answers = answers.into_iter();
        let ask = move |messages: Vec<AiMessage>| -> Asked {
            log.lock().unwrap().push(messages);
            let text = answers.next().unwrap_or("").to_owned();
            Box::pin(async move {
                Ok(Completed {
                    text,
                    usage: AiUsage::default(),
                })
            })
        };
        (seen, ask)
    }

    fn series_form() -> BTreeMap<&'static str, String> {
        BTreeMap::from([
            ("name", "Lock-free".to_owned()),
            (
                "description",
                "A long series about building lock-free data structures from first principles."
                    .to_owned(),
            ),
            ("completion", "You can now build a queue.".to_owned()),
        ])
    }

    async fn run(answers: Vec<&'static str>) -> (SeenPrompts, Outcome) {
        let current = series_form();
        let first = opening_messages(EditKind::Series, &current, "shorten it", "");
        let (seen, ask) = scripted(answers);
        let outcome = propose_rounds(EditKind::Series, &current, first, MAX_ATTEMPTS, ask)
            .await
            .unwrap();
        (seen, outcome)
    }

    #[tokio::test]
    async fn a_valid_answer_becomes_proposals_for_the_fields_that_changed() {
        let (seen, outcome) = run(vec![
            r#"{"fields": {"description": "Lock-free data structures in Rust.", "name": "Lock-free"}}"#,
        ])
        .await;
        assert_eq!(outcome.attempts, 1);
        assert_eq!(seen.lock().unwrap().len(), 1);
        assert_eq!(outcome.proposals.len(), 1);
        assert_eq!(outcome.proposals[0].field, "description");
        assert_eq!(
            outcome.proposals[0].after,
            "Lock-free data structures in Rust."
        );
        assert_eq!(outcome.unchanged, vec!["name"]);
        assert!(outcome.rejected.is_empty());
    }

    #[tokio::test]
    async fn an_answer_wrapped_in_a_fence_and_a_sentence_is_still_read() {
        let (_, outcome) = run(vec![
            "Here you go:\n```json\n{\"fields\": {\"completion\": \"You can build a queue.\"}}\n```",
        ])
        .await;
        assert_eq!(outcome.proposals[0].after, "You can build a queue.");
    }

    #[tokio::test]
    async fn a_value_over_the_limit_is_sent_back_with_the_reason_and_mended() {
        let too_long = "x".repeat(300);
        let first = format!("{{\"fields\": {{\"completion\": \"{too_long}\"}}}}");
        let first: &'static str = Box::leak(first.into_boxed_str());
        let (seen, outcome) = run(vec![first, r#"{"fields": {"completion": "Short now."}}"#]).await;
        assert_eq!(outcome.attempts, 2);
        assert_eq!(outcome.proposals[0].after, "Short now.");
        assert!(outcome.rejected.is_empty());
        let second = seen.lock().unwrap()[1].clone();
        let feedback = &second.last().unwrap().content;
        assert!(
            feedback.contains("completion is 300 characters, at most 280"),
            "{feedback}"
        );
        assert_eq!(second[second.len() - 2].role, Role::Assistant);
    }

    #[tokio::test]
    async fn a_field_that_stays_broken_is_rejected_and_never_proposed() {
        let too_long = "x".repeat(300);
        let answer = format!("{{\"fields\": {{\"completion\": \"{too_long}\"}}}}");
        let answer: &'static str = Box::leak(answer.into_boxed_str());
        let (seen, outcome) = run(vec![
            answer,
            answer,
            answer,
            r#"{"fields": {"completion": "never asked"}}"#,
        ])
        .await;
        assert_eq!(outcome.attempts, MAX_ATTEMPTS);
        assert_eq!(seen.lock().unwrap().len(), MAX_ATTEMPTS);
        assert!(outcome.proposals.is_empty());
        assert_eq!(outcome.rejected.len(), 1);
        assert_eq!(outcome.rejected[0].field, "completion");
    }

    #[tokio::test]
    async fn a_field_that_passed_earlier_is_kept_when_another_is_repaired() {
        let too_long = "x".repeat(300);
        let first = format!(
            "{{\"fields\": {{\"description\": \"Lock-free in Rust.\", \"completion\": \"{too_long}\"}}}}"
        );
        let first: &'static str = Box::leak(first.into_boxed_str());
        let (_, outcome) = run(vec![
            first,
            r#"{"fields": {"completion": "Build a queue."}}"#,
        ])
        .await;
        let fields: Vec<_> = outcome.proposals.iter().map(|p| p.field).collect();
        assert_eq!(fields, vec!["description", "completion"]);
    }

    #[tokio::test]
    async fn text_that_is_not_json_is_asked_again() {
        let (seen, outcome) = run(vec![
            "I shortened the description.",
            r#"{"fields": {"description": "Lock-free in Rust."}}"#,
        ])
        .await;
        assert_eq!(outcome.attempts, 2);
        assert_eq!(outcome.proposals.len(), 1);
        let feedback = seen.lock().unwrap()[1].last().unwrap().content.clone();
        assert!(feedback.contains("could not be read"), "{feedback}");
    }

    #[tokio::test]
    async fn an_answer_about_a_field_the_form_did_not_send_is_rejected_not_proposed() {
        let (_, outcome) = run(vec![
            r#"{"fields": {"api_key": "sk-123", "planned_parts": "one", "description": "Lock-free in Rust."}}"#,
        ])
        .await;
        let proposed: Vec<_> = outcome.proposals.iter().map(|p| p.field).collect();
        assert_eq!(proposed, vec!["description"]);
        let rejected: Vec<_> = outcome.rejected.iter().map(|r| r.field.as_str()).collect();
        assert_eq!(rejected, vec!["api_key", "planned_parts"]);
        assert!(
            outcome
                .rejected
                .iter()
                .all(|r| r.reason == "was not part of this request")
        );
    }

    #[tokio::test]
    async fn a_list_answer_for_a_tags_field_is_joined_and_lowercased() {
        let current = BTreeMap::from([("tags", "rust".to_owned())]);
        let first = opening_messages(EditKind::Document, &current, "more tags", "");
        let (_, ask) = scripted(vec![r#"{"fields": {"tags": ["Rust", "Atomics"]}}"#]);
        let outcome = propose_rounds(EditKind::Document, &current, first, MAX_ATTEMPTS, ask)
            .await
            .unwrap();
        assert_eq!(outcome.proposals[0].after, "rust, atomics");
    }

    #[tokio::test]
    async fn the_same_words_in_other_spelling_are_not_a_change() {
        let current = BTreeMap::from([("tags", "Rust, atomics".to_owned())]);
        let first = opening_messages(EditKind::Document, &current, "tidy", "");
        let (_, ask) = scripted(vec![r#"{"fields": {"tags": "rust, atomics"}}"#]);
        let outcome = propose_rounds(EditKind::Document, &current, first, MAX_ATTEMPTS, ask)
            .await
            .unwrap();
        assert!(outcome.proposals.is_empty());
        assert_eq!(outcome.unchanged, vec!["tags"]);
    }

    #[test]
    fn the_prompt_lists_only_the_fields_sent_and_quotes_their_current_text() {
        let current = BTreeMap::from([("description", "A \"quoted\" line".to_owned())]);
        let messages = opening_messages(EditKind::Series, &current, "shorten", "the post body");
        let user = &messages[1].content;
        assert!(user.contains("- description (Description)"));
        assert!(!user.contains("- completion"));
        assert!(user.contains(r#"current: "A \"quoted\" line""#));
        assert!(user.contains("the post body"));
        assert!(user.contains("Instruction: shorten"));
    }

    #[test]
    fn the_fast_model_answers_when_one_is_set_and_the_main_model_otherwise() {
        let mut settings = AiSettings::default_unconfigured();
        let main = settings.model.clone();
        assert_eq!(fast_route(settings.clone()).model, main);
        settings.fast_model = Some("claude-haiku-5".to_owned());
        assert_eq!(fast_route(settings).model, "claude-haiku-5");
    }

    #[test]
    fn a_request_with_an_unknown_kind_or_extra_key_does_not_parse() {
        let unknown_kind =
            r#"{"kind": "ai_settings", "instruction": "x", "fields": {"api_key": "y"}}"#;
        assert!(serde_json::from_str::<EditFieldsReq>(unknown_kind).is_err());
        let extra =
            r#"{"kind": "series", "instruction": "x", "fields": {"name": "y"}, "secret": "z"}"#;
        assert!(serde_json::from_str::<EditFieldsReq>(extra).is_err());
    }
}
