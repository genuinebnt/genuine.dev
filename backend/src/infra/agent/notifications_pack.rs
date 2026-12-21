//! Marking the owner's notifications read (docs/AGENT-PLAN.md §60 batch 2, tier T2): `notifications.mark_read` marks some
//! unread notifications, or the newest unread ones, as read through the routes the bell's own "Mark read" uses. It needs the
//! owner's yes on the Allow card and is journaled with the exact notifications it changed, so Undo puts those back to unread
//! (a small owner-only route) and Redo marks them read again.
//!
//! Notification texts can quote what strangers wrote, so the tool returns ids and counts, never the words.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;

use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::{failed, invalid};
use super::journal;
use super::records::Request;
use super::undo::Reversal;
use super::writes::{journal_change, send, within_daily_limit};

pub const MARK_READ: &str = "notifications.mark_read";

const SIDE: &str = "notifications";
const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;
/// The most the list route returns, and so the most one call can change.
const LIST_LIMIT: usize = 50;

#[derive(Deserialize)]
struct Args {
    #[serde(default)]
    ids: Vec<String>,
}

fn request(path: &str, ids: &[String]) -> Request {
    Request {
        verb: WriteVerb::Post,
        uri: format!("/api/admin/notifications/{path}"),
        body: Some(json!({ "ids": ids })),
    }
}

/// The unread notifications this call would mark (every unread one among the newest 50 when no ids are given), and how many
/// are unread in all.
async fn plan(dispatch: &dyn AdminDispatch, args: &Value) -> Result<(Vec<String>, i64), ToolError> {
    let args: Args =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    let (status, list) = dispatch
        .get(format!("/api/admin/notifications?limit={LIST_LIMIT}"))
        .await
        .map_err(failed)?;
    if !(200..300).contains(&status) {
        return Err(failed(format!(
            "reading the notifications failed with status {status}"
        )));
    }
    let unread_in_all = list["unread"].as_i64().unwrap_or(0);
    let unread: Vec<String> = list["items"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|item| item["read_at"].is_null())
        .filter_map(|item| item["id"].as_str().map(str::to_owned))
        .collect();
    let chosen: Vec<String> = if args.ids.is_empty() {
        unread
    } else {
        if args.ids.len() > LIST_LIMIT {
            return Err(invalid(format!("at most {LIST_LIMIT} ids at once")));
        }
        let known: Vec<String> = args
            .ids
            .iter()
            .filter(|id| unread.contains(id))
            .cloned()
            .collect();
        if known.is_empty() {
            return Err(invalid(
                "none of those notifications is unread among the newest 50; read the list for ids",
            ));
        }
        known
    };
    if chosen.is_empty() {
        return Err(invalid("there is nothing unread to mark"));
    }
    Ok((chosen, unread_in_all))
}

/// Puts the notifications back to unread (undo), or marks them read again (redo); each only touches what is not already so.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
) -> Result<Reversal, ToolError> {
    let Some(now) = entry.after.get(SIDE) else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    let ids: Vec<String> = now["ids"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|id| id.as_str().map(str::to_owned))
        .collect();
    let path = if now["read"] == json!(true) {
        "unread"
    } else {
        "read"
    };
    let request = request(path, &ids);
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    let (status, _) = dispatch
        .write(request.verb, request.uri, request.body, run)
        .await
        .map_err(failed)?;
    Ok(if (200..300).contains(&status) {
        Reversal::Reversed { target: None }
    } else {
        Reversal::Refused(format!(
            "the notifications could not be set back ({status}). Nothing was changed"
        ))
    })
}

struct MarkRead {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

impl Tool for MarkRead {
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
            let (ids, unread_in_all) = plan(&*self.dispatch, &args).await?;
            send(
                &*self.dispatch,
                &context,
                request("read", &ids),
                "marking the notifications",
                "there is nowhere to mark them",
            )
            .await?;
            let entry = journal_change(
                &self.pool,
                &context,
                MARK_READ,
                (SIDE, "inbox"),
                &json!({ SIDE: { "ids": ids, "read": false } }),
                &json!({ SIDE: { "ids": ids, "read": true } }),
            )
            .await;
            let still_unread = (unread_in_all - i64::try_from(ids.len()).unwrap_or(0)).max(0);
            Ok(ToolOutput::content(
                json!({ "marked": ids.len(), "still_unread": still_unread, "journal": entry }),
            ))
        })
    }
}

/// The pack's tool, ready to register at tier T2.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    let tool: Arc<dyn Tool> = Arc::new(MarkRead {
        descriptor: ToolDescriptor {
            name: ToolName::new(MARK_READ)?,
            description: "Proposes marking notifications read: the ones named in `ids`, or every unread one among the newest 50 \
                          when no ids are given. The owner sees how many and must allow it; Undo puts exactly those back to unread. \
                          You get ids and counts, never the notification texts."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "ids": { "type": "array", "items": { "type": "string" }, "description": "Notification ids from admin.read notifications.list; leave out to mark every unread one among the newest 50" }
                }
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
