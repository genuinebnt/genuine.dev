//! A finished run exported for readers (docs/AGENT-PLAN.md §63 H7): the steps it took, with the words of its answer, the tools
//! it called and what each cost, and nothing private. The copy is named by the hash of its content, so the post that shows it
//! never points at something that can change.
//!
//! What is left out is deliberate: the run's working notes and anything it asked of memory (they are the owner's, not the
//! post's), the arguments and results of every tool (a reader sees that a tool ran and whether it worked, not what it read
//! from the admin pages), and any secret the host holds.

use agent_core::{Event, Message, Part, Provenance, Role, ToolOutcome};
use agent_ports::StepRecord;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use sqlx::PgPool;

use crate::error::AppError;

/// The most steps a snapshot keeps, so a runaway run cannot be published whole.
const MAX_STEPS: usize = 200;
/// The most words of one step's text, in bytes.
const MAX_TEXT_BYTES: usize = 4_000;

/// Tools whose calls are the owner's private working: they are dropped from the copy, calls and results alike.
fn is_private(tool: &str) -> bool {
    tool.starts_with("run.notes.") || tool.starts_with("memory.")
}

/// Where a step's text came from, for the reader's provenance view.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Source {
    Owner,
    Model,
    /// A tool returned text people outside the site wrote.
    Outside,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Step {
    /// What the owner asked.
    Asked { text: String },
    /// One model step: the words it wrote, the tools it asked for, and what it cost.
    Model {
        text: String,
        calls: Vec<String>,
        tokens: u64,
        cost_micros: u64,
        at_ms: u64,
    },
    /// One tool call ending.
    Tool {
        tool: String,
        ok: bool,
        source: Source,
        at_ms: u64,
    },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Snapshot {
    /// The shape of this document, so a reader built later can read an old copy.
    pub version: u32,
    pub steps: Vec<Step>,
    /// Whether steps were dropped because there were more than a copy keeps.
    pub cut: bool,
}

/// The exported copy of a run's log. `mask` hides every secret the host holds in a piece of text.
pub fn snapshot_of(
    records: &[StepRecord],
    mask: &dyn Fn(&str) -> String,
) -> Result<Snapshot, serde_json::Error> {
    let clip = |text: &str| {
        let mut text = mask(text.trim());
        if text.len() > MAX_TEXT_BYTES {
            let mut end = MAX_TEXT_BYTES;
            while !text.is_char_boundary(end) {
                end -= 1;
            }
            text.truncate(end);
            text.push('…');
        }
        text
    };
    let mut steps = Vec::new();
    let mut names = std::collections::HashMap::new();
    for record in records {
        let (event, messages) = record.decode()?;
        match event {
            Event::ModelFinished {
                now_ms,
                usage,
                calls,
                ..
            } => {
                for call in &calls {
                    names.insert(call.id.clone(), call.tool.to_string());
                }
                steps.push(Step::Model {
                    text: clip(&text_of(&messages, Role::Assistant, None)),
                    calls: calls
                        .iter()
                        .map(|call| call.tool.to_string())
                        .filter(|tool| !is_private(tool))
                        .collect(),
                    tokens: usage.total_tokens(),
                    cost_micros: usage.cost_micros,
                    at_ms: now_ms,
                });
            }
            Event::ToolResult {
                now_ms,
                call,
                outcome,
            } => {
                let Some(tool) = names.get(&call).filter(|tool| !is_private(tool)) else {
                    continue;
                };
                let (ok, source) = match outcome {
                    ToolOutcome::Ok { outside_text, .. } => (
                        true,
                        if outside_text {
                            Source::Outside
                        } else {
                            Source::Model
                        },
                    ),
                    ToolOutcome::Err { .. } => (false, Source::Model),
                };
                steps.push(Step::Tool {
                    tool: tool.clone(),
                    ok,
                    source,
                    at_ms: now_ms,
                });
            }
            Event::Start { .. } => {
                let asked = text_of(&messages, Role::User, Some(Provenance::Owner));
                if !asked.is_empty() {
                    steps.push(Step::Asked { text: clip(&asked) });
                }
            }
            _ => {}
        }
    }
    let cut = steps.len() > MAX_STEPS;
    steps.truncate(MAX_STEPS);
    Ok(Snapshot {
        version: 1,
        steps,
        cut,
    })
}

/// The text parts of the messages of `role` (those marked `only` when given, or not marked at all), joined.
fn text_of(messages: &[Message], role: Role, only: Option<Provenance>) -> String {
    messages
        .iter()
        .filter(|message| message.role == role)
        .flat_map(|message| &message.parts)
        .filter_map(|part| match part {
            Part::Text { text, provenance }
                if only.is_none() || provenance.is_none() || *provenance == only =>
            {
                Some(text.as_str())
            }
            _ => None,
        })
        .collect::<Vec<_>>()
        .join("\n")
}

/// The name of a snapshot: the hash of its canonical JSON.
pub fn hash_of(snapshot: &Snapshot) -> Result<String, serde_json::Error> {
    let bytes = serde_json::to_vec(snapshot)?;
    Ok(Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect())
}

/// Keeps a snapshot under its hash. The same content keeps one copy; the hash is returned either way.
pub async fn store(pool: &PgPool, snapshot: &Snapshot) -> Result<String, AppError> {
    let hash = hash_of(snapshot).map_err(|error| AppError::Validation(error.to_string()))?;
    sqlx::query("insert into agent_run_snapshots (hash, snapshot) values ($1, $2) on conflict (hash) do nothing")
        .bind(&hash)
        .bind(serde_json::json!(snapshot))
        .execute(pool)
        .await?;
    Ok(hash)
}

/// The copy named `hash`, if there is one.
pub async fn get(pool: &PgPool, hash: &str) -> Result<Option<Snapshot>, AppError> {
    let stored: Option<serde_json::Value> =
        sqlx::query_scalar("select snapshot from agent_run_snapshots where hash = $1")
            .bind(hash)
            .fetch_optional(pool)
            .await?;
    Ok(stored.and_then(|value| serde_json::from_value(value).ok()))
}

/// An exported copy as the editor's picker lists it.
#[derive(Debug, serde::Serialize, sqlx::FromRow)]
pub struct Exported {
    pub hash: String,
    /// What the run was asked, when its first step says.
    pub asked: Option<String>,
    pub steps: i32,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: time::OffsetDateTime,
}

/// The newest `limit` copies, newest first.
pub async fn recent(pool: &PgPool, limit: i64) -> Result<Vec<Exported>, AppError> {
    Ok(sqlx::query_as(
        "select hash,
                case when snapshot #>> '{steps,0,kind}' = 'asked' then left(snapshot #>> '{steps,0,text}', 200) end as asked,
                jsonb_array_length(snapshot -> 'steps')::int4 as steps,
                created_at
         from agent_run_snapshots order by created_at desc limit $1",
    )
    .bind(limit)
    .fetch_all(pool)
    .await?)
}

#[cfg(test)]
mod tests {
    use agent_core::{CallId, ToolCall, ToolName, Usage};
    use serde_json::json;

    use super::*;

    fn call(id: &str, tool: &str) -> ToolCall {
        ToolCall {
            id: CallId::new(id).expect("call id"),
            tool: ToolName::new(tool).expect("tool name"),
            args: json!({ "secret-looking": "arguments are never exported" }),
        }
    }

    fn ok(id: &str, outside_text: bool) -> Event {
        Event::ToolResult {
            now_ms: 5,
            call: CallId::new(id).expect("call id"),
            outcome: ToolOutcome::Ok {
                result_hash: 0,
                new_artifact: false,
                proposal_range: None,
                outside_text,
                spent: Usage::default(),
            },
        }
    }

    fn records() -> Vec<StepRecord> {
        let asked = vec![Message::text(
            Role::User,
            "Which posts mention hazard pointers?",
        )];
        let said = vec![Message::text(
            Role::Assistant,
            "Two do. The key was sk-live-abcdefgh12345678, which I should not show.",
        )];
        let model = Event::ModelFinished {
            now_ms: 3,
            usage: Usage {
                input_tokens: 100,
                output_tokens: 20,
                cost_micros: 900,
                ..Usage::default()
            },
            calls: vec![
                call("a", "run.notes.set"),
                call("b", "site.search"),
                call("c", "memory.search_conversations"),
            ],
            attempts: 0,
            unmade_change: false,
        };
        vec![
            StepRecord::with_messages(
                0,
                &Event::Start {
                    now_ms: 0,
                    outside_text: false,
                },
                &asked,
            )
            .expect("record"),
            StepRecord::with_messages(1, &model, &said).expect("record"),
            StepRecord::from_event(2, &ok("a", false)).expect("record"),
            StepRecord::from_event(3, &ok("b", true)).expect("record"),
            StepRecord::from_event(4, &ok("c", false)).expect("record"),
        ]
    }

    fn mask(text: &str) -> String {
        text.replace("sk-live-abcdefgh12345678", "[secret]")
    }

    #[test]
    fn a_copy_shows_what_was_asked_said_and_called_but_not_the_working_notes_memory_or_a_secret() {
        let snapshot = snapshot_of(&records(), &mask).expect("snapshot");

        assert_eq!(
            snapshot.steps.len(),
            3,
            "asked, one model step, one public tool result"
        );
        assert_eq!(
            snapshot.steps[0],
            Step::Asked {
                text: "Which posts mention hazard pointers?".to_owned()
            }
        );
        let Step::Model {
            text,
            calls,
            tokens,
            cost_micros,
            ..
        } = &snapshot.steps[1]
        else {
            panic!("a model step")
        };
        assert!(text.contains("[secret]") && !text.contains("sk-live"));
        assert_eq!(calls, &["site.search".to_owned()]);
        assert_eq!((*tokens, *cost_micros), (120, 900));
        assert_eq!(
            snapshot.steps[2],
            Step::Tool {
                tool: "site.search".to_owned(),
                ok: true,
                source: Source::Outside,
                at_ms: 5
            }
        );
        assert!(
            !serde_json::to_string(&snapshot)
                .expect("json")
                .contains("arguments are never exported")
        );
    }

    #[test]
    fn a_copys_name_is_its_content_so_the_same_run_has_one_name_and_a_changed_one_has_another() {
        let first = snapshot_of(&records(), &mask).expect("snapshot");
        let again = snapshot_of(&records(), &mask).expect("snapshot");
        let mut other = first.clone();
        other.cut = true;

        assert_eq!(
            hash_of(&first).expect("hash"),
            hash_of(&again).expect("hash")
        );
        assert_ne!(
            hash_of(&first).expect("hash"),
            hash_of(&other).expect("hash")
        );
    }
}
