//! The change notes tool (docs/AGENT-PLAN.md §60 batch 2, tier T1): `docs.add_change_note` adds a dated line under a
//! PUBLISHED post ("Added a section on checkpoints"), which readers see in its list of changes. It needs the owner's yes on
//! the Allow card, goes through the change-notes route, and is journaled: undone, the note is removed; redone, it is added
//! again (under a new id, and dated that day).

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
use crate::domain::ChangeNote;

pub const ADD: &str = "docs.add_change_note";

const SIDE: &str = "change_note";
const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

#[derive(Deserialize)]
struct Args {
    slug: String,
    note: String,
}

/// The note as the route will keep it, and the published post it goes under.
async fn plan(dispatch: &dyn AdminDispatch, args: &Value) -> Result<(String, String), ToolError> {
    let args: Args =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    if !safe_segment(&args.slug) {
        return Err(invalid("`slug` is not a document address"));
    }
    let note = ChangeNote::parse(&args.note).map_err(|error| invalid(error.to_string()))?;
    let (status, doc) = dispatch
        .get(format!("/api/admin/docs/{}", args.slug))
        .await
        .map_err(failed)?;
    if status == 404 {
        return Err(invalid(format!("there is no document `{}`", args.slug)));
    }
    if !(200..300).contains(&status) {
        return Err(failed(format!(
            "reading the document failed with status {status}"
        )));
    }
    if doc.get("status").and_then(Value::as_str) != Some("published") {
        return Err(invalid(
            "change notes are for published posts; a draft has no readers to tell",
        ));
    }
    Ok((args.slug, note.as_str().to_owned()))
}

fn side(slug: &str, note: &str, date: &str) -> Value {
    json!({ SIDE: { "slug": slug, "note": note, "date": date } })
}

/// Takes the note back (removes it) or, for a redo, writes it again.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
) -> Result<Reversal, ToolError> {
    let (now, then) = (entry.after.get(SIDE), entry.before.get(SIDE));
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    let refuse = |reason: &str| Ok(Reversal::Refused(reason.to_owned()));
    match (now, then) {
        (Some(now), Some(Value::Null)) => {
            let slug = now.get("slug").and_then(Value::as_str).unwrap_or_default();
            let (status, listed) = dispatch
                .get(format!("/api/admin/docs/{slug}/changes"))
                .await
                .map_err(failed)?;
            if !(200..300).contains(&status) {
                return refuse("the change notes could not be read. Nothing was changed");
            }
            let present = listed
                .as_array()
                .into_iter()
                .flatten()
                .any(|item| item.get("id").and_then(Value::as_str) == Some(&entry.target_id));
            if !present {
                return Ok(Reversal::Reversed { target: None });
            }
            let (status, _) = dispatch
                .write(
                    WriteVerb::Delete,
                    format!("/api/admin/docs/{slug}/changes/{}", entry.target_id),
                    None,
                    run,
                )
                .await
                .map_err(failed)?;
            if (200..300).contains(&status) {
                Ok(Reversal::Reversed { target: None })
            } else {
                refuse(&format!(
                    "the note could not be removed ({status}). Nothing was changed"
                ))
            }
        }
        (Some(Value::Null), Some(then)) => {
            let slug = then.get("slug").and_then(Value::as_str).unwrap_or_default();
            let note = then.get("note").and_then(Value::as_str).unwrap_or_default();
            let (status, answer) = dispatch
                .write(
                    WriteVerb::Post,
                    format!("/api/admin/docs/{slug}/changes"),
                    Some(json!({ "note": note })),
                    run,
                )
                .await
                .map_err(failed)?;
            if !(200..300).contains(&status) {
                return refuse(&format!(
                    "the note could not be added again ({status}). Nothing was changed"
                ));
            }
            Ok(Reversal::Reversed {
                target: answer.get("id").and_then(Value::as_str).map(str::to_owned),
            })
        }
        _ => refuse("this change was not written down in a way that can be taken back"),
    }
}

struct AddNote {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

impl Tool for AddNote {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move { plan(&*self.dispatch, args).await.map(|_| ()) })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let (slug, note) = plan(&*self.dispatch, &args).await?;
            let answer = send(
                &*self.dispatch,
                &context,
                Request {
                    verb: WriteVerb::Post,
                    uri: format!("/api/admin/docs/{slug}/changes"),
                    body: Some(json!({ "note": note })),
                },
                "adding the note",
                "there is no such document",
            )
            .await?;
            let id = answer
                .get("id")
                .and_then(Value::as_str)
                .ok_or_else(|| failed("the change notes answered without the note's id"))?;
            let date = answer
                .get("date")
                .and_then(Value::as_str)
                .unwrap_or_default();
            let entry = journal_change(
                &self.pool,
                &context,
                ADD,
                (SIDE, id),
                &json!({ SIDE: null }),
                &side(&slug, &note, date),
            )
            .await;
            Ok(ToolOutput::content(
                json!({ "added": true, "date": date, "journal": entry }),
            ))
        })
    }
}

/// The pack's tool, ready to register.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(AddNote {
        descriptor: ToolDescriptor {
            name: ToolName::new(ADD)?,
            description: "Proposes a change note under a PUBLISHED post: one short, dated line telling readers what changed (for \
                          example \"Added a section on checkpoints\"). Readers see it in the post's list of changes. The owner \
                          sees it and must allow it. Not for drafts."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "slug": { "type": "string", "description": "The published post's slug" },
                    "note": { "type": "string", "description": "One line, at most a sentence or two" }
                },
                "required": ["slug", "note"]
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
