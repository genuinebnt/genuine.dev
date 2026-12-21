//! The Calendar's slots (docs/AGENT-PLAN.md §60 batch 2, tier T2): `calendar.set_due` sets or clears the due date of a draft,
//! and `calendar.move_post` changes only the time of a post that is already scheduled. Scheduling a draft for the first time, publishing and
//! unscheduling stay `docs.set_status` at T3, because those start or stop something readers and subscribers see; a move
//! keeps the post scheduled and only picks a different time, which the owner can see on the Calendar and change back.
//!
//! It goes through the lifecycle route the Calendar's own drag uses and writes the same journal row as `docs.set_status`, so
//! Undo is the lifecycle undo: the old time is put back unless the post was changed since.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;

use super::admin_ops::safe_segment;
use super::admin_pack::AdminDispatch;
use super::admin_pack::WriteVerb;
use super::docs_pack::{failed, invalid};
use super::lifecycle_pack::{STATUS_SIDE, fetch, lifecycle_of, put_status, same_lifecycle, text};
use super::records::Request;
use super::undo::Reversal;
use super::writes::{journal_change, send, within_daily_limit};

pub const MOVE: &str = "calendar.move_post";
pub const SET_DUE: &str = "calendar.set_due";

const DUE_SIDE: &str = "due";

const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

#[derive(Deserialize)]
struct Args {
    slug: String,
    scheduled_at: String,
}

/// The slug, the lifecycle the post has and the one it would have, or why it cannot move.
async fn plan(
    dispatch: &dyn AdminDispatch,
    args: &Value,
) -> Result<(String, Value, Value), ToolError> {
    let args: Args =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    if !safe_segment(&args.slug) {
        return Err(invalid("`slug` is not a document address"));
    }
    let at = OffsetDateTime::parse(&args.scheduled_at, &Rfc3339)
        .map_err(|_| invalid("`scheduled_at` is not a time; write it like 2026-12-24T09:00:00Z"))?;
    if at <= OffsetDateTime::now_utc() {
        return Err(invalid("`scheduled_at` is in the past"));
    }
    let Some(doc) = fetch(dispatch, &args.slug).await? else {
        return Err(invalid(format!("there is no document `{}`", args.slug)));
    };
    if text(&doc, "status") != "scheduled" {
        return Err(invalid(format!(
            "`{}` is not scheduled. Scheduling or publishing is docs.set_status",
            args.slug
        )));
    }
    let before = lifecycle_of(&doc);
    let next = json!({
        "status": "scheduled",
        "scheduled_at": at.format(&Rfc3339).map_err(|error| failed(error.to_string()))?,
    });
    if same_lifecycle(&before, &next) {
        return Err(invalid(format!(
            "`{}` is already scheduled for that time",
            args.slug
        )));
    }
    Ok((args.slug, before, next))
}

struct Move {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

impl Tool for Move {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move {
            within_daily_limit(&self.pool).await?;
            plan(&*self.dispatch, args).await.map(|_| ())
        })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            within_daily_limit(&self.pool).await?;
            let (slug, before, next) = plan(&*self.dispatch, &args).await?;
            send(
                &*self.dispatch,
                &context,
                put_status(&slug, &next),
                "moving the post",
                "there is no such document",
            )
            .await?;
            let entry = journal_change(
                &self.pool,
                &context,
                MOVE,
                (STATUS_SIDE, &slug),
                &json!({ STATUS_SIDE: before }),
                &json!({ STATUS_SIDE: next }),
            )
            .await;
            Ok(ToolOutput::content(
                json!({ "moved": true, "slug": slug, "scheduled_at": next["scheduled_at"], "journal": entry }),
            ))
        })
    }
}

#[derive(Deserialize)]
struct DueArgs {
    slug: String,
    due: Option<String>,
}

fn due_request(slug: &str, due: &Value) -> Request {
    Request {
        verb: WriteVerb::Put,
        uri: format!("/api/admin/docs/{slug}/due"),
        body: Some(json!({ "due": due })),
    }
}

/// The due date a document holds now (`null` when it has none), or `None` when there is no such document.
async fn due_of(dispatch: &dyn AdminDispatch, slug: &str) -> Result<Option<Value>, ToolError> {
    Ok(fetch(dispatch, slug)
        .await?
        .map(|doc| doc["metadata"].get("due").cloned().unwrap_or(Value::Null)))
}

/// The due date the draft has and the one it would have, checked the way the route will, or why it cannot change.
async fn plan_due(
    dispatch: &dyn AdminDispatch,
    args: &Value,
) -> Result<(String, Value, Value), ToolError> {
    let args: DueArgs =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    if !safe_segment(&args.slug) {
        return Err(invalid("`slug` is not a document address"));
    }
    let wanted = match args
        .due
        .as_deref()
        .map(str::trim)
        .filter(|due| !due.is_empty())
    {
        Some(due) => {
            time::Date::parse(due, &time::format_description::well_known::Iso8601::DATE).map_err(
                |_| invalid("`due` must be a date like 2026-12-24, or null to clear it"),
            )?;
            Value::String(due.to_owned())
        }
        None => Value::Null,
    };
    let Some(doc) = fetch(dispatch, &args.slug).await? else {
        return Err(invalid(format!("there is no document `{}`", args.slug)));
    };
    if text(&doc, "status") != "draft" {
        return Err(invalid(format!(
            "`{}` is not a draft; a due date is for drafts, and a scheduled post moves with calendar.move_post",
            args.slug
        )));
    }
    let was = doc["metadata"].get("due").cloned().unwrap_or(Value::Null);
    if was == wanted {
        return Err(invalid("that is already its due date"));
    }
    Ok((args.slug, was, wanted))
}

/// Puts the old due date back unless the draft's due date was changed since.
pub async fn reverse_due(
    dispatch: &dyn AdminDispatch,
    entry: &super::journal::Entry,
) -> Result<Reversal, ToolError> {
    let (Some(now), Some(then)) = (entry.after.get(DUE_SIDE), entry.before.get(DUE_SIDE)) else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    let Some(current) = due_of(dispatch, &entry.target_id).await? else {
        return Ok(Reversal::Refused(
            "the draft is gone. Nothing was changed".to_owned(),
        ));
    };
    if &current == then {
        return Ok(Reversal::Reversed { target: None });
    }
    if &current != now {
        return Ok(Reversal::Refused(
            "the due date was changed since, so it was left as it is. Nothing was changed"
                .to_owned(),
        ));
    }
    let request = due_request(&entry.target_id, then);
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    let (status, _) = dispatch
        .write(request.verb, request.uri, request.body, run)
        .await
        .map_err(failed)?;
    Ok(if (200..300).contains(&status) {
        Reversal::Reversed { target: None }
    } else {
        Reversal::Refused(format!(
            "the due date could not be put back ({status}). Nothing was changed"
        ))
    })
}

struct SetDue {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

impl Tool for SetDue {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move {
            within_daily_limit(&self.pool).await?;
            plan_due(&*self.dispatch, args).await.map(|_| ())
        })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            within_daily_limit(&self.pool).await?;
            let (slug, was, wanted) = plan_due(&*self.dispatch, &args).await?;
            send(
                &*self.dispatch,
                &context,
                due_request(&slug, &wanted),
                "setting the due date",
                "there is no such draft",
            )
            .await?;
            let entry = journal_change(
                &self.pool,
                &context,
                SET_DUE,
                (DUE_SIDE, &slug),
                &json!({ DUE_SIDE: was }),
                &json!({ DUE_SIDE: wanted }),
            )
            .await;
            Ok(ToolOutput::content(
                json!({ "slug": slug, "due": wanted, "journal": entry }),
            ))
        })
    }
}

/// The pack's tools, ready to register at tier T2.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    let due: Arc<dyn Tool> = Arc::new(SetDue {
        descriptor: ToolDescriptor {
            name: ToolName::new(SET_DUE)?,
            description: "Proposes setting a draft's due date on the Calendar (when it should be ready), or clearing it with null. \
                          The owner sees the date and must allow it; Undo puts the old date back. A scheduled post moves with \
                          calendar.move_post."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "slug": { "type": "string", "description": "The draft's slug" },
                    "due": { "type": ["string", "null"], "description": "YYYY-MM-DD, or null to clear the due date" }
                },
                "required": ["slug", "due"]
            }),
            effect: EffectClass::Propose,
            site: Site::Server,
            timeout_ms: TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Keyed,
            requires_owner: true,
            owner_when_tainted: false,
        },
        dispatch: dispatch.clone(),
        pool: pool.clone(),
    });
    let tool: Arc<dyn Tool> = Arc::new(Move {
        descriptor: ToolDescriptor {
            name: ToolName::new(MOVE)?,
            description: "Proposes moving a post that is already scheduled to another time slot; pick a time from admin.read calendar.slots. \
                          It stays scheduled. The owner sees the new time and must allow it; Undo puts the old time back. \
                          Scheduling a draft or publishing is docs.set_status."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "slug": { "type": "string", "description": "The scheduled post's slug" },
                    "scheduled_at": { "type": "string", "description": "The new time in the future, RFC 3339, e.g. 2026-12-24T09:00:00Z" }
                },
                "required": ["slug", "scheduled_at"]
            }),
            effect: EffectClass::Propose,
            site: Site::Server,
            timeout_ms: TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Keyed,
            requires_owner: true,
            owner_when_tainted: false,
        },
        dispatch,
        pool,
    });
    Ok(vec![tool, due])
}
