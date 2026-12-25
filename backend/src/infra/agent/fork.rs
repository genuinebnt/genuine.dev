//! Going on from a step of a run that is over (docs/AGENT-PLAN.md §15, §56). A run is its log, so a new run that begins with a
//! copy of the log up to a step stands exactly where the old one stood: nothing before that step is asked, paid for or done
//! again. The old run and its turn stay as they were; the new one is another version of the same turn.

use std::collections::BTreeMap;

use agent_core::{CallId, Event, RunId, ToolCall, ToolOutcome};
use agent_ports::StepRecord;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::{FromRow, PgPool};
use uuid::Uuid;

use super::chat_mode::ChatMode;
use super::dials::Standing;
use super::run_index;
use crate::error::AppError;

/// Where the new run takes over.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(tag = "from", rename_all = "snake_case")]
pub enum From {
    /// Once this call, and whatever was asked for beside it, was answered: the model is asked again from there.
    After { call: CallId },
    /// At this call, which is made again with the same arguments.
    Again { call: CallId },
    /// Where the run ended badly: the step that failed is taken again.
    Stop,
}

/// Why a run cannot be gone on from there, as a sentence for the owner.
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum Refused {
    #[error("The steps of this answer are no longer kept. Ask the question again instead.")]
    NoLog,
    #[error("That step is not in this answer.")]
    NoSuchStep,
}

/// One call a run made, as the conversation lists it.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Step {
    pub call: ToolCall,
    pub state: StepState,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum StepState {
    Ok,
    Failed,
}

/// The calls of `log` that were answered, in the order the model asked for them.
pub fn steps(log: &[StepRecord]) -> Result<Vec<Step>, Refused> {
    if log.is_empty() {
        return Err(Refused::NoLog);
    }
    let mut asked = Vec::new();
    let mut ended = BTreeMap::new();
    for record in log {
        match record.decode().map_err(|_| Refused::NoLog)?.0 {
            Event::ModelFinished { calls, .. } => asked.extend(calls),
            Event::ToolResult { call, outcome, .. } => {
                let state = match outcome {
                    ToolOutcome::Ok { .. } => StepState::Ok,
                    ToolOutcome::Err { .. } => StepState::Failed,
                };
                ended.insert(call, state);
            }
            _ => {}
        }
    }
    Ok(asked
        .into_iter()
        .filter_map(|call| {
            let state = *ended.get(&call.id)?;
            Some(Step { call, state })
        })
        .collect())
}

/// The part of `log` a run going on from `from` begins with, numbered from the start. `reads` says whether a tool only looks: a call that changes something and has no result may have been made or not, so the log is then cut
/// before the model asked for it.
pub fn cut(
    log: &[StepRecord],
    from: &From,
    reads: impl Fn(&ToolCall) -> bool,
) -> Result<Vec<StepRecord>, Refused> {
    let mut steps: Vec<(StepRecord, Event)> = Vec::with_capacity(log.len());
    for record in log {
        let (event, _) = record.decode().map_err(|_| Refused::NoLog)?;
        steps.push((record.clone(), event));
    }
    if steps.is_empty() {
        return Err(Refused::NoLog);
    }
    let asked = |event: &Event, call: &CallId| matches!(event, Event::ModelFinished { calls, .. } if calls.iter().any(|one| one.id == *call));
    if let From::After { call } | From::Again { call } = from {
        let at = steps
            .iter()
            .position(|(_, event)| asked(event, call))
            .ok_or(Refused::NoSuchStep)?;
        let next = steps[at + 1..]
            .iter()
            .position(|(_, event)| {
                matches!(
                    event,
                    Event::ModelFinished { .. } | Event::ModelFailed { .. }
                )
            })
            .map_or(steps.len(), |next| at + 1 + next);
        steps.truncate(next);
        if let From::Again { call } = from {
            steps.retain(
                |(_, event)| !matches!(event, Event::ToolResult { call: done, .. } if done == call),
            );
        }
    }
    let_go(&mut steps);
    if let Some(at) = steps
        .iter()
        .rposition(|(_, event)| matches!(event, Event::ModelFinished { .. }))
        && let Event::ModelFinished { calls, .. } = &steps[at].1
    {
        let unanswered = |call: &ToolCall| {
            !steps[at..].iter().any(
                |(_, event)| matches!(event, Event::ToolResult { call: done, .. } if *done == call.id),
            )
        };
        // An answer with no calls is an ending of its own: gone on from there, it would only end again.
        if calls.is_empty() || calls.iter().any(|call| unanswered(call) && !reads(call)) {
            steps.truncate(at);
            let_go(&mut steps);
        }
    }
    Ok(steps
        .into_iter()
        .zip(0..)
        .map(|((record, _), seq)| StepRecord { seq, ..record })
        .collect())
}

/// Takes off the end of a log what ended or held the run there.
fn let_go(steps: &mut Vec<(StepRecord, Event)>) {
    while let Some((
        _,
        Event::ModelFailed { .. }
        | Event::Cancel { .. }
        | Event::Pause { .. }
        | Event::AdmitDenied { .. }
        | Event::Tick { .. },
    )) = steps.last()
    {
        steps.pop();
    }
}

/// The finished turn a new version is made of.
#[derive(Debug, FromRow)]
pub struct Source {
    pub thread_id: Uuid,
    /// The last turn of the way the conversation shows now, to go back to when the new run is not started.
    pub tip_run: Option<Uuid>,
    pub agent: Option<String>,
    pub mode: Option<String>,
    pub standing: Option<Value>,
    pub state: String,
    pub cause: Option<String>,
}

/// The owner's run `run` as a turn of `thread`, its own or one that came with it when it was copied; none when it is no turn of it.
pub async fn source(pool: &PgPool, thread: Uuid, run: Uuid) -> Result<Option<Source>, AppError> {
    Ok(sqlx::query_as(
        "select thread.id as thread_id, thread.tip_run, run.agent, run.mode, run.standing, run.state, run.cause
         from agent_threads thread, agent_runs run
         where thread.id = $1 and thread.deleted_at is null and run.id = $2 and run.audience = 'admin'
           and run.id in (select w.run_id from agent_turns_of($1) w)",
    )
    .bind(thread)
    .bind(run)
    .fetch_optional(pool)
    .await?)
}

/// Whether `run` answered a question of the owner's in some conversation.
pub async fn is_owners_turn(pool: &PgPool, run: Uuid) -> Result<bool, AppError> {
    Ok(sqlx::query_scalar(
        "select exists (select 1 from agent_runs run join agent_thread_turns turn on turn.run_id = run.id
                        where run.id = $1 and run.audience = 'admin')",
    )
    .bind(run)
    .fetch_one(pool)
    .await?)
}

/// Every step of `run`, in order.
pub async fn log_of(pool: &PgPool, run: Uuid) -> Result<Vec<StepRecord>, AppError> {
    let rows: Vec<(i64, i64, String, Value)> = sqlx::query_as(
        "select seq, at_ms, kind, payload from agent_run_steps where run_id = $1 order by seq",
    )
    .bind(run)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(seq, at_ms, kind, payload)| StepRecord {
            seq: u64::try_from(seq).unwrap_or_default(),
            at_ms: u64::try_from(at_ms).unwrap_or_default(),
            kind,
            payload,
        })
        .collect())
}

/// Lays down the run `new` as another version of `old`'s turn, with `log` as what has happened in it so far, and shows the
/// conversation going that way. The long results the log points at are copied for it, because a run reads only its own.
pub async fn lay_down(
    pool: &PgPool,
    owner: Uuid,
    old: Uuid,
    source: &Source,
    new: RunId,
    log: &[StepRecord],
) -> Result<(), AppError> {
    run_index::register_chat(
        pool,
        new.0,
        owner,
        source.agent.as_deref(),
        ChatMode::kept(source.mode.as_deref()),
        &Standing::kept(source.standing.clone()),
    )
    .await?;
    let mut tx = pool.begin().await?;
    let made: Vec<(Uuid,)> = sqlx::query_as("select id from agent_artifacts where run_id = $1")
        .bind(old)
        .fetch_all(&mut *tx)
        .await?;
    let copies: Vec<(Uuid, Uuid)> = made.into_iter().map(|(id,)| (id, Uuid::now_v7())).collect();
    for (id, copy) in &copies {
        sqlx::query(
            "insert into agent_artifacts (id, run_id, kind, content, size_bytes, content_sha256)
             select $2, $3, kind, content, size_bytes, content_sha256 from agent_artifacts where id = $1",
        )
        .bind(id)
        .bind(copy)
        .bind(new.0)
        .execute(&mut *tx)
        .await?;
    }
    for record in log {
        sqlx::query(
            "insert into agent_run_steps (run_id, seq, at_ms, kind, payload) values ($1, $2, $3, $4, $5)",
        )
        .bind(new.0)
        .bind(i64::try_from(record.seq).unwrap_or(i64::MAX))
        .bind(i64::try_from(record.at_ms).unwrap_or(i64::MAX))
        .bind(&record.kind)
        .bind(pointing_at(&record.payload, &copies))
        .execute(&mut *tx)
        .await?;
    }
    sqlx::query(
        "insert into agent_thread_turns (run_id, thread_id, after_run, prompt, reply_to, reply_quote, given, outside_text)
         select $2, $3, after_run, prompt, reply_to, reply_quote, given, outside_text from agent_thread_turns where run_id = $1",
    )
    .bind(old)
    .bind(new.0)
    .bind(source.thread_id)
    .execute(&mut *tx)
    .await?;
    sqlx::query(
        "insert into agent_turn_files (run_id, file_id, position)
         select $2, file_id, position from agent_turn_files where run_id = $1",
    )
    .bind(old)
    .bind(new.0)
    .execute(&mut *tx)
    .await?;
    sqlx::query("update agent_threads set updated_at = now(), tip_run = $2 where id = $1")
        .bind(source.thread_id)
        .bind(new.0)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(())
}

/// `payload` with the names of the old run's long results swapped for the copies'.
fn pointing_at(payload: &Value, copies: &[(Uuid, Uuid)]) -> Value {
    match payload {
        Value::String(text) => {
            let swapped = copies.iter().fold(text.clone(), |text, (old, new)| {
                text.replace(&old.to_string(), &new.to_string())
            });
            Value::String(swapped)
        }
        Value::Array(items) => {
            Value::Array(items.iter().map(|item| pointing_at(item, copies)).collect())
        }
        Value::Object(fields) => Value::Object(
            fields
                .iter()
                .map(|(key, value)| (key.clone(), pointing_at(value, copies)))
                .collect(),
        ),
        other => other.clone(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use agent_core::{ErrorClass, ToolName, Usage};
    use serde_json::json;

    fn id(text: &str) -> CallId {
        CallId::new(text).expect("a call id")
    }

    fn asks(at: u64, calls: &[(&str, &str)]) -> Event {
        Event::ModelFinished {
            now_ms: at,
            usage: Usage::default(),
            calls: calls
                .iter()
                .map(|(call, tool)| ToolCall {
                    id: id(call),
                    tool: ToolName::new(*tool).expect("a tool"),
                    args: json!({}),
                })
                .collect(),
            attempts: 0,
            unmade_change: false,
        }
    }

    fn answered(at: u64, call: &str) -> Event {
        Event::ToolResult {
            now_ms: at,
            call: id(call),
            outcome: ToolOutcome::Ok {
                result_hash: 1,
                new_artifact: true,
                proposal_range: None,
                outside_text: false,
                spent: Usage::default(),
            },
        }
    }

    fn log(events: Vec<Event>) -> Vec<StepRecord> {
        (0..)
            .zip(&events)
            .map(|(seq, event)| StepRecord::from_event(seq, event).expect("a record"))
            .collect()
    }

    fn begun() -> Event {
        Event::Start {
            now_ms: 100,
            outside_text: false,
        }
    }

    fn kinds(log: &[StepRecord]) -> Vec<&str> {
        log.iter().map(|record| record.kind.as_str()).collect()
    }

    fn reads(call: &ToolCall) -> bool {
        call.tool.as_str().ends_with("get")
    }

    #[test]
    fn going_on_after_a_step_keeps_everything_answered_with_it_and_nothing_later() {
        let whole = log(vec![
            begun(),
            asks(110, &[("a", "docs.get"), ("b", "docs.get")]),
            answered(120, "a"),
            answered(130, "b"),
            asks(140, &[("c", "docs.get")]),
            answered(150, "c"),
            asks(160, &[]),
        ]);

        let kept = cut(&whole, &From::After { call: id("a") }, reads).expect("cut");

        assert_eq!(
            kinds(&kept),
            ["start", "model_finished", "tool_result", "tool_result"]
        );
        assert!(kept.iter().zip(0..).all(|(record, seq)| record.seq == seq));
    }

    #[test]
    fn the_steps_of_a_log_are_the_calls_that_were_answered_and_how() {
        let mut events = vec![
            begun(),
            asks(
                110,
                &[("a", "docs.get"), ("b", "docs.get"), ("c", "docs.edit")],
            ),
            answered(120, "b"),
        ];
        events.push(Event::ToolResult {
            now_ms: 130,
            call: id("a"),
            outcome: ToolOutcome::Err {
                class: agent_core::ToolErrorClass::Timeout,
                failure: 0,
            },
        });

        let found = steps(&log(events)).expect("steps");

        let read: Vec<_> = found
            .iter()
            .map(|step| (step.call.id.as_str(), step.state))
            .collect();
        assert_eq!(read, [("a", StepState::Failed), ("b", StepState::Ok)]);
        assert_eq!(steps(&[]).unwrap_err(), Refused::NoLog);
    }

    #[test]
    fn a_step_taken_again_loses_its_own_result_and_keeps_its_neighbours() {
        let whole = log(vec![
            begun(),
            asks(110, &[("a", "docs.get"), ("b", "docs.get")]),
            answered(120, "a"),
            answered(130, "b"),
            asks(140, &[]),
        ]);

        let kept = cut(&whole, &From::Again { call: id("a") }, reads).expect("cut");

        assert_eq!(kinds(&kept), ["start", "model_finished", "tool_result"]);
    }

    #[test]
    fn a_failed_run_goes_on_where_the_model_failed() {
        let whole = log(vec![
            begun(),
            asks(110, &[("a", "docs.get")]),
            answered(120, "a"),
            Event::ModelFailed {
                now_ms: 130,
                class: ErrorClass::Transient,
                attempts: 3,
            },
        ]);

        let kept = cut(&whole, &From::Stop, reads).expect("cut");

        assert_eq!(kinds(&kept), ["start", "model_finished", "tool_result"]);
    }

    #[test]
    fn a_change_with_no_result_is_asked_for_again_and_never_made_twice() {
        let whole = log(vec![
            begun(),
            asks(110, &[("a", "ideas.add")]),
            Event::OwnerDecision {
                now_ms: 115,
                call: id("a"),
                approve: true,
                edited: None,
            },
            Event::Cancel { now_ms: 120 },
        ]);

        let kept = cut(&whole, &From::Stop, reads).expect("cut");

        assert_eq!(kinds(&kept), ["start"]);
        let again = cut(&whole, &From::Again { call: id("a") }, reads).expect("cut");
        assert_eq!(kinds(&again), ["start"]);
    }

    #[test]
    fn a_step_that_is_not_there_and_a_log_that_is_gone_are_refused() {
        let whole = log(vec![begun(), asks(110, &[])]);
        assert_eq!(
            cut(&whole, &From::After { call: id("z") }, reads),
            Err(Refused::NoSuchStep)
        );
        assert_eq!(cut(&[], &From::Stop, reads), Err(Refused::NoLog));
    }

    #[test]
    fn a_long_result_is_found_under_the_name_of_its_copy() {
        let (old, new) = (Uuid::now_v7(), Uuid::now_v7());
        let payload = json!({ "messages": [{ "text": format!("artifact {old}, 40 KB") }] });
        assert_eq!(
            pointing_at(&payload, &[(old, new)]),
            json!({ "messages": [{ "text": format!("artifact {new}, 40 KB") }] })
        );
    }
}
