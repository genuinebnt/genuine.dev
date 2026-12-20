//! The proposal inbox (docs/AGENT-PLAN.md §21, board section "Inbox"): every change the assistant has asked the owner to allow
//! and nobody has answered yet, across all runs. A run that waits for the owner is already kept in the run log, so the
//! inbox is read from there; nothing is stored twice. Answering goes through the same decision route the chat uses.

use agent_core::{Event, ToolCall};
use agent_ports::StepRecord;
use serde::Serialize;
use serde_json::Value;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::error::AppError;

/// Runs older than this are not read: a run still unanswered after a fortnight is not one anybody is waiting on.
const LOOKBACK_DAYS: i32 = 14;
/// The most waiting runs one list reads, newest first.
const MAX_RUNS: i64 = 50;

/// One change waiting for the owner's answer.
#[derive(Debug, Clone, Serialize)]
pub struct Waiting {
    pub run: Uuid,
    pub call: String,
    pub tool: String,
    pub args: Value,
    #[serde(with = "time::serde::rfc3339")]
    pub asked_at: OffsetDateTime,
}

/// The calls of the run's latest model step that nothing has answered, in the order the model made them, and that need the
/// owner's yes. `needs_owner` says which tools do.
pub fn unanswered(events: &[Event], needs_owner: impl Fn(&str) -> bool) -> Vec<ToolCall> {
    let mut open: Vec<ToolCall> = Vec::new();
    for event in events {
        match event {
            Event::ModelFinished { calls, .. } => open = calls.clone(),
            Event::ToolResult { call, .. } | Event::OwnerDecision { call, .. } => {
                open.retain(|pending| pending.id != *call);
            }
            _ => {}
        }
    }
    open.retain(|call| needs_owner(call.tool.as_str()));
    open
}

/// Everything the owner has been asked and not answered, newest run first.
pub async fn waiting(
    pool: &PgPool,
    needs_owner: impl Fn(&str) -> bool,
) -> Result<Vec<Waiting>, AppError> {
    let runs: Vec<(Uuid,)> = sqlx::query_as(
        "select id from agent_runs
         where audience = 'admin' and state = 'running' and created_at > now() - make_interval(days => $1)
         order by created_at desc limit $2",
    )
    .bind(LOOKBACK_DAYS)
    .bind(MAX_RUNS)
    .fetch_all(pool)
    .await?;
    let mut found = Vec::new();
    for (run,) in runs {
        let rows: Vec<(i64, i64, String, Value, OffsetDateTime)> = sqlx::query_as(
            "select seq, at_ms, kind, payload, recorded_at from agent_run_steps where run_id = $1 order by seq",
        )
        .bind(run)
        .fetch_all(pool)
        .await?;
        let mut events = Vec::with_capacity(rows.len());
        let mut asked = Vec::with_capacity(rows.len());
        for (seq, at_ms, kind, payload, recorded_at) in rows {
            let record = StepRecord {
                seq: u64::try_from(seq).unwrap_or_default(),
                at_ms: u64::try_from(at_ms).unwrap_or_default(),
                kind,
                payload,
            };
            // A row this build cannot read is skipped: the list is a convenience and must never fail the page.
            if let Ok((event, _)) = record.decode() {
                events.push(event);
                asked.push(recorded_at);
            }
        }
        let last_step = asked.last().copied();
        for call in unanswered(&events, &needs_owner) {
            found.push(Waiting {
                run,
                call: call.id.as_str().to_owned(),
                tool: call.tool.to_string(),
                args: call.args,
                asked_at: last_step.unwrap_or_else(OffsetDateTime::now_utc),
            });
        }
    }
    Ok(found)
}

#[cfg(test)]
mod tests {
    use super::*;
    use agent_core::{CallId, ToolName, ToolOutcome, Usage};
    use serde_json::json;

    fn call(id: &str, tool: &str) -> ToolCall {
        ToolCall {
            id: CallId::new(id).expect("id"),
            tool: ToolName::new(tool).expect("tool"),
            args: json!({}),
        }
    }

    fn step(calls: Vec<ToolCall>) -> Event {
        Event::ModelFinished {
            now_ms: 1,
            usage: Usage::default(),
            calls,
        }
    }

    #[test]
    fn a_change_waits_until_the_owner_answers_it() {
        let events = vec![
            Event::Start { now_ms: 0 },
            step(vec![
                call("a", "docs.replace_text"),
                call("b", "site.search"),
            ]),
        ];
        let open = unanswered(&events, |tool| tool == "docs.replace_text");
        assert_eq!(open.len(), 1);
        assert_eq!(open[0].id.as_str(), "a");

        let mut answered = events.clone();
        answered.push(Event::OwnerDecision {
            now_ms: 2,
            call: CallId::new("a").expect("id"),
            approve: false,
        });
        assert!(
            unanswered(&answered, |_| true)
                .iter()
                .all(|c| c.id.as_str() != "a")
        );
    }

    #[test]
    fn a_checked_refusal_is_an_answer_and_a_later_step_replaces_the_list() {
        let refused = vec![
            step(vec![call("a", "docs.replace_text")]),
            Event::ToolResult {
                now_ms: 2,
                call: CallId::new("a").expect("id"),
                outcome: ToolOutcome::Err {
                    class: agent_core::ToolErrorClass::InvalidInput,
                },
            },
        ];
        assert!(unanswered(&refused, |_| true).is_empty());
        let later = vec![
            step(vec![call("a", "docs.replace_text")]),
            step(vec![call("b", "ideas.add")]),
        ];
        let open = unanswered(&later, |_| true);
        assert_eq!(open.len(), 1);
        assert_eq!(open[0].id.as_str(), "b");
    }
}
