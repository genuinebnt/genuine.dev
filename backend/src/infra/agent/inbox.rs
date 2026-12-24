//! The proposal inbox (docs/AGENT-PLAN.md §21, board section "Inbox"): every change the assistant has asked the owner to allow
//! and nobody has answered yet, across all runs. A run that waits for the owner is already kept in the run log, so the
//! inbox is read from there; nothing is stored twice. Answering goes through the same decision route the chat uses.

use agent_core::{Event, ToolCall};
use agent_ports::{StepRecord, Tool};
use serde::Serialize;
use serde_json::{Value, json};
use sqlx::PgPool;
use std::sync::Arc;
use time::OffsetDateTime;
use uuid::Uuid;

use super::based_on::Source;
use super::proposals::{GLOSSARY_TERM, Proposal};
use super::stores::Stores;
use super::{blocks_pack, docs_pack, glossary_pack, metadata_pack};
use crate::error::AppError;

/// Runs older than this are not read: a run still unanswered after a fortnight is not one anybody is waiting on.
const LOOKBACK_DAYS: i32 = 14;
/// The most waiting runs one list reads, newest first.
const MAX_RUNS: i64 = 50;

/// A stored proposal that shows as a waiting change.
#[derive(Debug, Clone, Serialize)]
pub struct Proposed {
    pub id: Uuid,
    /// `chat`, `background` or `mcp`: where it was left from.
    pub source: String,
}

/// One change waiting for the owner's answer.
#[derive(Debug, Clone, Serialize)]
pub struct Waiting {
    pub run: Uuid,
    pub call: String,
    pub tool: String,
    pub args: Value,
    #[serde(with = "time::serde::rfc3339")]
    pub asked_at: OffsetDateTime,
    /// The saved routine whose run asked, when it was not a conversation the owner started.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub routine: Option<String>,
    /// The post is live or scheduled: accepting the change puts it into the pending changes, which the owner publishes.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub live: bool,
    /// Set when this is a stored proposal (§21): answered through `/admin/agent/proposals/{id}`, not through a run's card.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub proposal: Option<Proposed>,
    /// Why the change can no longer be made (the passage was edited since the assistant read it, the post is gone),
    /// when the inbox page asked for the check. The owner can then only discard it.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub out_of_date: Option<String>,
    /// What it was based on that the owner did not write, when the inbox page asked and a run of the assistant's made it. A card
    /// asks for its own run's.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub based_on: Option<Vec<Source>>,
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
                routine: None,
                live: false,
                proposal: None,
                out_of_date: None,
                based_on: None,
            });
        }
    }
    name_routines(pool, &mut found).await?;
    mark_live(pool, &mut found).await?;
    Ok(found)
}

/// The tool call a stored proposal stands for, so it is shown and checked the way that call would be.
fn change_of(proposal: &Proposal) -> (&'static str, Value) {
    let text = |field: &str| proposal.payload.get(field).cloned().unwrap_or(Value::Null);
    if proposal.kind != GLOSSARY_TERM {
        let mut args = json!({ "slug": proposal.slug, "quote": text("quote"), "replacement": text("replacement") });
        if let why @ Value::String(_) = text("why") {
            args["why"] = why;
        }
        return (docs_pack::TOOL_NAME, args);
    }
    match text("replaces") {
        Value::Null => (
            glossary_pack::ADD,
            json!({ "term": text("term"), "definition": text("definition") }),
        ),
        known => (
            glossary_pack::UPDATE,
            json!({ "term": known, "definition": text("definition") }),
        ),
    }
}

/// Adds the proposals nobody has answered, shown the way a change waiting on a card is: a proposal to replace a passage reads
/// as the `docs.replace_text` it would run, so the same check and the same words apply. The row's `call` is `proposal:<id>`.
pub async fn add_proposals(
    pool: &PgPool,
    stores: &Stores,
    found: &mut Vec<Waiting>,
) -> Result<(), AppError> {
    for proposal in super::proposals::pending(&*stores.proposals).await? {
        let (tool, args) = change_of(&proposal);
        found.push(Waiting {
            run: proposal.run_id.unwrap_or(proposal.id),
            call: super::proposals::call_of(&proposal),
            tool: tool.to_owned(),
            args,
            asked_at: proposal.created_at,
            routine: None,
            live: false,
            proposal: Some(Proposed {
                id: proposal.id,
                source: proposal.source,
            }),
            out_of_date: None,
            based_on: None,
        });
    }
    mark_live(pool, found).await
}

fn changes_text(tool: &str) -> bool {
    [
        docs_pack::TOOL_NAME,
        docs_pack::APPEND_TOOL_NAME,
        metadata_pack::SET,
    ]
    .contains(&tool)
        || blocks_pack::edits(tool)
}

/// The document whose text the change is to, when it is one.
fn changed_document(item: &Waiting) -> Option<&str> {
    changes_text(&item.tool)
        .then(|| item.args.get("slug").and_then(Value::as_str))
        .flatten()
}

/// Marks the changes to a post that is not a draft: readers do not get those by the owner's yes alone.
async fn mark_live(pool: &PgPool, found: &mut [Waiting]) -> Result<(), AppError> {
    let slugs: Vec<&str> = found.iter().filter_map(changed_document).collect();
    if slugs.is_empty() {
        return Ok(());
    }
    let live: Vec<String> =
        sqlx::query_scalar("select slug from documents where slug = any($1) and status <> 'draft'")
            .bind(&slugs)
            .fetch_all(pool)
            .await?;
    for item in found.iter_mut() {
        item.live =
            changed_document(item).is_some_and(|slug| live.iter().any(|known| known == slug));
    }
    Ok(())
}

/// Notes on each change the routine whose slot the run belongs to, so a suggestion nobody asked for in a conversation says
/// where it came from.
async fn name_routines(pool: &PgPool, found: &mut [Waiting]) -> Result<(), AppError> {
    if found.is_empty() {
        return Ok(());
    }
    let runs: Vec<Uuid> = found.iter().map(|item| item.run).collect();
    let named: Vec<(Uuid, String)> = sqlx::query_as(
        "select run, workflow.name from agent_workflow_slots slot
         join agent_workflows workflow on workflow.id = slot.workflow_id,
         lateral unnest(slot.run_ids) as run
         where run = any($1)",
    )
    .bind(&runs)
    .fetch_all(pool)
    .await?;
    for item in found {
        item.routine = named
            .iter()
            .find(|(run, _)| *run == item.run)
            .map(|(_, name)| name.clone());
    }
    Ok(())
}

/// Asks each waiting change's tool whether it can still be made and notes the reason on those that cannot, so the owner is
/// not offered an Accept that would only fail. Only a refusal as invalid input counts: any other failure surfaces when the
/// change is run.
pub async fn mark_out_of_date(waiting: &mut [Waiting], tools: &[Arc<dyn Tool>]) {
    for item in waiting {
        let Some(tool) = tools
            .iter()
            .find(|tool| tool.descriptor().name.as_str() == item.tool)
        else {
            continue;
        };
        if let Err(error) = tool.preflight(&item.args).await
            && error.class == agent_core::ToolErrorClass::InvalidInput
        {
            item.out_of_date = Some(error.message);
        }
    }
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
            attempts: 0,
            unmade_change: false,
        }
    }

    #[test]
    fn a_change_waits_until_the_owner_answers_it() {
        let events = vec![
            Event::Start {
                now_ms: 0,
                outside_text: false,
            },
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
            edited: None,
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
                    failure: 0,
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

    struct Checked {
        descriptor: agent_core::ToolDescriptor,
        refuse: Option<agent_core::ToolErrorClass>,
    }

    impl Tool for Checked {
        fn descriptor(&self) -> &agent_core::ToolDescriptor {
            &self.descriptor
        }

        fn call<'a>(
            &'a self,
            _context: agent_ports::ToolContext,
            _args: Value,
        ) -> agent_ports::BoxFuture<'a, Result<agent_ports::ToolOutput, agent_ports::ToolError>>
        {
            Box::pin(async { unreachable!("the inbox never runs a tool") })
        }

        fn preflight<'a>(
            &'a self,
            _args: &'a Value,
        ) -> agent_ports::BoxFuture<'a, Result<(), agent_ports::ToolError>> {
            Box::pin(async move {
                match self.refuse {
                    Some(class) => Err(agent_ports::ToolError {
                        class,
                        message: "the passage is no longer in the draft".to_owned(),
                    }),
                    None => Ok(()),
                }
            })
        }
    }

    fn checked(name: &str, refuse: Option<agent_core::ToolErrorClass>) -> Arc<dyn Tool> {
        Arc::new(Checked {
            descriptor: agent_core::ToolDescriptor {
                name: ToolName::new(name).expect("name"),
                description: String::new(),
                input_schema: json!({}),
                effect: agent_core::EffectClass::Propose,
                site: agent_core::Site::Server,
                timeout_ms: 1000,
                output_cap_bytes: 1000,
                idempotency: agent_core::Idempotency::Keyed,
                requires_owner: true,
                owner_when_tainted: false,
            },
            refuse,
        })
    }

    fn waiting_on(tool: &str) -> Waiting {
        Waiting {
            run: Uuid::nil(),
            call: tool.to_owned(),
            tool: tool.to_owned(),
            args: json!({}),
            asked_at: OffsetDateTime::now_utc(),
            routine: None,
            live: false,
            proposal: None,
            out_of_date: None,
            based_on: None,
        }
    }

    #[tokio::test]
    async fn a_change_that_can_no_longer_be_made_is_marked_out_of_date() {
        let tools = vec![
            checked(
                "docs.replace_text",
                Some(agent_core::ToolErrorClass::InvalidInput),
            ),
            checked("ideas.add", None),
            checked("series.update", Some(agent_core::ToolErrorClass::Failed)),
        ];
        let mut items = vec![
            waiting_on("docs.replace_text"),
            waiting_on("ideas.add"),
            waiting_on("series.update"),
            waiting_on("unknown.tool"),
        ];
        mark_out_of_date(&mut items, &tools).await;
        assert!(items[0].out_of_date.is_some());
        assert!(items[1].out_of_date.is_none());
        assert!(
            items[2].out_of_date.is_none(),
            "a failure that is not a refusal surfaces when the change runs"
        );
        assert!(items[3].out_of_date.is_none());
    }
}
