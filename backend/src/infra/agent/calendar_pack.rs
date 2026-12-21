//! Moving a scheduled post to another slot on the Calendar (docs/AGENT-PLAN.md §60 batch 2, tier T2): `calendar.move_post`
//! changes only the time of a post that is already scheduled. Scheduling a draft for the first time, publishing and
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
use super::docs_pack::{failed, invalid};
use super::lifecycle_pack::{STATUS_SIDE, fetch, lifecycle_of, put_status, same_lifecycle, text};
use super::writes::{journal_change, send, within_daily_limit};

pub const MOVE: &str = "calendar.move_post";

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

/// The pack's tool, ready to register at tier T2.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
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
    Ok(vec![tool])
}
