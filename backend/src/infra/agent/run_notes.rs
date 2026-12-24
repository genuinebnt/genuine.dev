//! `run.notes.set` and `run.notes.get`: a run's working memory (docs/AGENT-PLAN.md §63 H2).
//!
//! A long job (checking twenty posts, comparing three drafts) loses its findings when the model has to reread the
//! transcript, and the transcript is compacted when it grows. The notes sit outside the conversation. They are not stored
//! anywhere of their own: they are what the run's step log says, a fold over its `run.notes.set` calls that succeeded. So a
//! run that is paused, resumed or picked up after a restart has them again, with nothing to keep in step with the log.
//! They are not the assistant's long-term memory (`memory.remember`) and end with the run's log.

use std::collections::BTreeMap;
use std::sync::Arc;

use agent_core::{
    CallId, EffectClass, Event, IdError, Idempotency, RunId, Site, ToolDescriptor, ToolErrorClass,
    ToolName, ToolOutcome,
};
use agent_ports::{BoxFuture, RunStore, StepRecord, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;

pub const SET: &str = "run.notes.set";
pub const GET: &str = "run.notes.get";

const MAX_KEY_CHARS: usize = 60;
/// One note, serialized: enough for a list of findings, too little to paste a post into.
const MAX_VALUE_BYTES: usize = 2_000;
const MAX_NOTES: usize = 40;
/// What every note together may take, so reading them back stays a small cost of a step.
const MAX_TOTAL_BYTES: usize = 12_000;
const TIMEOUT_MS: u32 = 10_000;
const OUTPUT_CAP_BYTES: u32 = 16 * 1024;

/// The notes a run's log holds: each `run.notes.set` the model asked for whose result was recorded as a success, in the
/// order they ran. A note set to `null` is gone.
pub fn notes_in(records: &[StepRecord]) -> Result<BTreeMap<String, Value>, serde_json::Error> {
    let mut asked: BTreeMap<CallId, SetArgs> = BTreeMap::new();
    let mut notes = BTreeMap::new();
    for record in records {
        match record.decode()?.0 {
            Event::ModelFinished { calls, .. } => {
                for call in calls.into_iter().filter(|call| call.tool.as_str() == SET) {
                    if let Ok(args) = serde_json::from_value::<SetArgs>(call.args) {
                        asked.insert(call.id, args);
                    }
                }
            }
            Event::ToolResult {
                call,
                outcome: ToolOutcome::Ok { .. },
                ..
            } => {
                if let Some(args) = asked.remove(&call) {
                    apply(&mut notes, args);
                }
            }
            _ => {}
        }
    }
    Ok(notes)
}

fn apply(notes: &mut BTreeMap<String, Value>, args: SetArgs) {
    match args.value {
        Value::Null => notes.remove(args.key.trim()),
        value => notes.insert(args.key.trim().to_owned(), value),
    };
}

#[derive(Deserialize)]
struct SetArgs {
    key: String,
    #[serde(default)]
    value: Value,
}

#[derive(Deserialize)]
struct GetArgs {
    #[serde(default)]
    key: Option<String>,
}

fn invalid(message: impl Into<String>) -> ToolError {
    ToolError {
        class: ToolErrorClass::InvalidInput,
        message: message.into(),
    }
}

fn failed(error: impl std::fmt::Display) -> ToolError {
    ToolError {
        class: ToolErrorClass::Failed,
        message: error.to_string(),
    }
}

/// Whether `args` may be added to `notes`, with the words to give the model when it may not.
fn check(notes: &BTreeMap<String, Value>, args: &SetArgs) -> Result<(), ToolError> {
    let key = args.key.trim();
    if key.is_empty() || key.chars().count() > MAX_KEY_CHARS || key.chars().any(char::is_control) {
        return Err(invalid(format!(
            "a note's key is a short name of 1 to {MAX_KEY_CHARS} characters"
        )));
    }
    if args.value.is_null() {
        return Ok(());
    }
    let size = args.value.to_string().len();
    if size > MAX_VALUE_BYTES {
        return Err(invalid(format!(
            "a note holds at most {MAX_VALUE_BYTES} bytes; keep the finding, not the text it came from"
        )));
    }
    let others: usize = notes
        .iter()
        .filter(|(existing, _)| existing.as_str() != key)
        .map(|(existing, value)| existing.len() + value.to_string().len())
        .sum();
    if others + key.len() + size > MAX_TOTAL_BYTES {
        return Err(invalid(
            "the notes are full; clear one you no longer need (set it to null) first",
        ));
    }
    if !notes.contains_key(key) && notes.len() >= MAX_NOTES {
        return Err(invalid(format!(
            "at most {MAX_NOTES} notes; clear one you no longer need (set it to null) first"
        )));
    }
    Ok(())
}

struct NotesTool<S> {
    descriptor: ToolDescriptor,
    store: S,
    writes: bool,
}

impl<S: RunStore + 'static> NotesTool<S> {
    async fn current(&self, run: uuid::Uuid) -> Result<BTreeMap<String, Value>, ToolError> {
        let records = self.store.load(RunId(run)).await.map_err(failed)?;
        notes_in(&records).map_err(failed)
    }

    async fn set(&self, context: &ToolContext, args: Value) -> Result<ToolOutput, ToolError> {
        let args: SetArgs =
            serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
        let mut notes = self.current(context.run.0).await?;
        check(&notes, &args)?;
        apply(&mut notes, args);
        Ok(ToolOutput::content(json!({ "notes": notes })))
    }

    async fn get(&self, context: &ToolContext, args: Value) -> Result<ToolOutput, ToolError> {
        let args: GetArgs =
            serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
        let notes = self.current(context.run.0).await?;
        Ok(ToolOutput::content(match args.key {
            Some(key) => json!({ "key": key.trim(), "value": notes.get(key.trim()) }),
            None => json!({ "notes": notes }),
        }))
    }
}

impl<S: RunStore + 'static> Tool for NotesTool<S> {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            if self.writes {
                self.set(&context, args).await
            } else {
                self.get(&context, args).await
            }
        })
    }
}

fn descriptor(
    name: &str,
    description: &str,
    input_schema: Value,
) -> Result<ToolDescriptor, IdError> {
    Ok(ToolDescriptor {
        name: ToolName::new(name)?,
        description: description.to_owned(),
        input_schema,
        effect: EffectClass::Read,
        site: Site::Server,
        timeout_ms: TIMEOUT_MS,
        output_cap_bytes: OUTPUT_CAP_BYTES,
        idempotency: Idempotency::Natural,
        requires_owner: false,
        owner_when_tainted: false,
    })
}

/// The pack's tools over the run log in `store`, ready to register.
pub fn tools_over<S: RunStore + Clone + 'static>(store: S) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    let set = descriptor(
        SET,
        "Keeps a note for this run, outside the conversation: a finding, a list of what is done and what is left, a decision \
         to hold to. Use it on a long job so you do not have to reread what you did; read the notes back with run.notes.get. \
         `value` can be text, a number or a small structure. Setting a key again replaces it, and `null` removes it. Notes \
         belong to this run only and end with it; to keep something for later, propose it with memory.remember. A note \
         set in a step is read back from the next step on.",
        json!({
            "type": "object",
            "properties": {
                "key": { "type": "string", "description": "A short name for the finding, such as `posts_checked`." },
                "value": { "description": "The note: text, a number or a small object or list. `null` removes the note." }
            },
            "required": ["key", "value"]
        }),
    )?;
    let get = descriptor(
        GET,
        "Reads this run's notes: all of them, or one by its key.",
        json!({
            "type": "object",
            "properties": { "key": { "type": "string", "description": "Leave out to read every note." } }
        }),
    )?;
    Ok(vec![
        Arc::new(NotesTool {
            descriptor: set,
            store: store.clone(),
            writes: true,
        }),
        Arc::new(NotesTool {
            descriptor: get,
            store,
            writes: false,
        }),
    ])
}

/// The pack's tools over the Postgres run log.
pub fn tools(pool: &PgPool) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    tools_over(super::run_store(pool.clone()))
}

#[cfg(test)]
mod tests {
    use agent_core::{ToolCall, Usage};

    use super::*;

    fn call(id: &str, tool: &str, args: Value) -> ToolCall {
        ToolCall {
            id: CallId::new(id).expect("call id"),
            tool: ToolName::new(tool).expect("tool name"),
            args,
        }
    }

    fn log(events: Vec<Event>) -> Vec<StepRecord> {
        events
            .iter()
            .enumerate()
            .map(|(seq, event)| StepRecord::from_event(seq as u64, event).expect("record"))
            .collect()
    }

    fn asked(calls: Vec<ToolCall>) -> Event {
        Event::ModelFinished {
            now_ms: 0,
            usage: Usage::default(),
            calls,
            attempts: 0,
            unmade_change: false,
        }
    }

    fn answered(id: &str, ok: bool) -> Event {
        Event::ToolResult {
            now_ms: 0,
            call: CallId::new(id).expect("call id"),
            outcome: if ok {
                ToolOutcome::Ok {
                    result_hash: 0,
                    new_artifact: false,
                    proposal_range: None,
                    outside_text: false,
                    spent: Usage::default(),
                }
            } else {
                ToolOutcome::Err {
                    class: ToolErrorClass::Failed,
                    failure: 0,
                }
            },
        }
    }

    #[test]
    fn notes_are_what_the_log_says_in_the_order_it_says_it() {
        let records = log(vec![
            asked(vec![
                call("a", SET, json!({ "key": "done", "value": ["one"] })),
                call("b", SET, json!({ "key": "left", "value": 3 })),
            ]),
            answered("a", true),
            answered("b", true),
            asked(vec![
                call("c", SET, json!({ "key": "done", "value": ["one", "two"] })),
                call("d", SET, json!({ "key": "left", "value": null })),
            ]),
            answered("c", true),
            answered("d", true),
        ]);

        let notes = notes_in(&records).expect("notes");

        assert_eq!(
            notes,
            BTreeMap::from([("done".to_owned(), json!(["one", "two"]))])
        );
    }

    #[test]
    fn a_note_whose_call_failed_or_never_got_a_result_is_not_kept() {
        let records = log(vec![
            asked(vec![
                call("a", SET, json!({ "key": "refused", "value": "x" })),
                call("b", SET, json!({ "key": "lost", "value": "y" })),
                call(
                    "c",
                    "docs.replace_text",
                    json!({ "key": "other", "value": "z" }),
                ),
            ]),
            answered("a", false),
            answered("c", true),
        ]);

        assert!(notes_in(&records).expect("notes").is_empty());
    }

    #[test]
    fn a_note_that_is_too_big_or_one_too_many_is_refused_with_a_way_out() {
        let full: BTreeMap<String, Value> = (0..MAX_NOTES)
            .map(|n| (format!("k{n}"), json!(n)))
            .collect();
        let new_key = SetArgs {
            key: "one more".to_owned(),
            value: json!(1),
        };
        let big = SetArgs {
            key: "big".to_owned(),
            value: json!("x".repeat(MAX_VALUE_BYTES)),
        };
        let replace = SetArgs {
            key: "k3".to_owned(),
            value: json!("changed"),
        };
        let blank = SetArgs {
            key: "  ".to_owned(),
            value: json!(1),
        };

        assert!(
            check(&full, &new_key)
                .expect_err("too many")
                .message
                .contains("clear one")
        );
        assert!(
            check(&BTreeMap::new(), &big)
                .expect_err("too big")
                .message
                .contains("at most")
        );
        assert!(check(&full, &replace).is_ok());
        assert!(check(&BTreeMap::new(), &blank).is_err());
    }
}
