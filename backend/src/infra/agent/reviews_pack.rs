//! The review-link tool (docs/AGENT-PLAN.md §60 batch 2, tier T1): `reviews.create_link` opens a private link to a draft
//! that a reviewer can read, or read and comment on, until it expires. It needs the owner's yes on the Allow card, goes
//! through the review-links route, and is journaled: undone, the link is revoked; redone, a new link is made with the same
//! access and expiry.
//!
//! The link's token is a secret that opens the draft, so it is never handed back to the model: the owner copies the link
//! from the editor's Review links list.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;

use super::admin_ops::safe_segment;
use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::{failed, invalid};
use super::journal;
use super::records::Request;
use super::undo::Reversal;
use super::writes::{journal_change, send};
use crate::domain::{ReviewAccess, ReviewExpiry};

pub const CREATE_LINK: &str = "reviews.create_link";

const SIDE: &str = "link";
const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

#[derive(Deserialize)]
struct Args {
    slug: String,
    #[serde(default = "comment")]
    access: ReviewAccess,
    #[serde(default = "week")]
    expires: ReviewExpiry,
}

fn comment() -> ReviewAccess {
    ReviewAccess::Comment
}

fn week() -> ReviewExpiry {
    ReviewExpiry::SevenDays
}

fn plan(args: &Value) -> Result<Args, ToolError> {
    let args: Args =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    if !safe_segment(&args.slug) {
        return Err(invalid("`slug` is not a document address"));
    }
    Ok(args)
}

fn create_request(slug: &str, access: &Value, expires: &Value) -> Request {
    Request {
        verb: WriteVerb::Post,
        uri: format!("/api/admin/docs/{slug}/review-links"),
        body: Some(json!({ "access": access, "expires": expires })),
    }
}

/// Revokes the link (undo) or opens a new one like it (redo).
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
) -> Result<Reversal, ToolError> {
    let (now, then) = (entry.after.get(SIDE), entry.before.get(SIDE));
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    match (now, then) {
        (Some(now), Some(Value::Null)) if !now.is_null() => {
            let slug = now.get("slug").and_then(Value::as_str).unwrap_or_default();
            let (status, listed) = dispatch
                .get(format!("/api/admin/docs/{slug}/review-links"))
                .await
                .map_err(failed)?;
            if !(200..300).contains(&status) {
                return Ok(Reversal::Refused(
                    "the review links could not be read. Nothing was changed".to_owned(),
                ));
            }
            let open = listed
                .as_array()
                .into_iter()
                .flatten()
                .find(|link| link.get("token").and_then(Value::as_str) == Some(&entry.target_id))
                .is_some_and(|link| link.get("state").and_then(Value::as_str) == Some("open"));
            if !open {
                // Revoked or expired already: the link does not open the draft any more, which is what was wanted.
                return Ok(Reversal::Reversed { target: None });
            }
            let (status, _) = dispatch
                .write(
                    WriteVerb::Delete,
                    format!("/api/admin/review-links/{}", entry.target_id),
                    None,
                    run,
                )
                .await
                .map_err(failed)?;
            Ok(if (200..300).contains(&status) {
                Reversal::Reversed { target: None }
            } else {
                Reversal::Refused(format!(
                    "the link could not be revoked ({status}). Nothing was changed"
                ))
            })
        }
        (Some(Value::Null), Some(then)) if !then.is_null() => {
            let slug = then.get("slug").and_then(Value::as_str).unwrap_or_default();
            let request = create_request(slug, &then["access"], &then["expires"]);
            let (status, answer) = dispatch
                .write(request.verb, request.uri, request.body, run)
                .await
                .map_err(failed)?;
            if !(200..300).contains(&status) {
                return Ok(Reversal::Refused(format!(
                    "the link could not be opened again ({status}). Nothing was changed"
                )));
            }
            Ok(Reversal::Reversed {
                target: answer
                    .get("token")
                    .and_then(Value::as_str)
                    .map(str::to_owned),
            })
        }
        _ => Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        )),
    }
}

struct CreateLink {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

impl Tool for CreateLink {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move {
            let args = plan(args)?;
            let (status, _) = self
                .dispatch
                .get(format!("/api/admin/docs/{}", args.slug))
                .await
                .map_err(failed)?;
            if status == 404 {
                return Err(invalid(format!("there is no document `{}`", args.slug)));
            }
            Ok(())
        })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args = plan(&args)?;
            let access = serde_json::to_value(args.access).unwrap_or(Value::Null);
            let expires = serde_json::to_value(args.expires).unwrap_or(Value::Null);
            let answer = send(
                &*self.dispatch,
                &context,
                create_request(&args.slug, &access, &expires),
                "opening the review link",
                "there is no such document",
            )
            .await?;
            let token = answer
                .get("token")
                .and_then(Value::as_str)
                .ok_or_else(|| failed("the review links answered without the link"))?;
            let entry = journal_change(
                &self.pool,
                &context,
                CREATE_LINK,
                (SIDE, token),
                &json!({ SIDE: null }),
                &json!({ SIDE: { "slug": args.slug, "access": access, "expires": expires } }),
            )
            .await;
            Ok(ToolOutput::content(json!({
                "opened": true,
                "access": access,
                "expires_at": answer.get("expires_at"),
                "where_to_copy_it": "the Review links list in the editor; the link itself is not shown here",
                "journal": entry,
            })))
        })
    }
}

/// The pack's tool, ready to register.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(CreateLink {
        descriptor: ToolDescriptor {
            name: ToolName::new(CREATE_LINK)?,
            description: "Proposes a private review link to a draft: a reviewer who has the link can read it, or read and comment, \
                          until it expires. The owner sees it and must allow it, then copies the link from the editor's Review \
                          links list (the link itself is never shown to you)."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "slug": { "type": "string", "description": "The document's slug" },
                    "access": { "type": "string", "enum": ["read", "comment"], "description": "Default comment" },
                    "expires": { "type": "string", "enum": ["1d", "7d", "30d"], "description": "Default 7d" }
                },
                "required": ["slug"]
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
    })])
}
