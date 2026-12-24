//! The document lifecycle tools (docs/AGENT-PLAN.md §60 batch 2, tier T3): `docs.set_status` publishes, schedules or moves a
//! document back to draft, and `docs.delete` removes one. These are the actions the owner decided stay a person's: the tool
//! checks the request, and the Allow card in the chat is the press that performs the one named call. A T3 tool always asks.
//!
//! Both are journaled. Putting a status back works unless the document's status changed since, and never re-publishes
//! (making something public is the owner's own press); a deleted document comes back from the Trash as a draft with everything
//! it had, or, once the Trash no longer has it, from the copy the journal holds without its revision history.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;
use uuid::Uuid;

use super::admin_ops::safe_segment;
use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::{failed, invalid};
use super::journal;
use super::records::Request;
use super::undo::Reversal;
use super::writes::{made_note, send, send_back, take_back, with_note};
use crate::app::ports::ChangeNote;

pub const SET_STATUS: &str = "docs.set_status";
pub const DELETE: &str = "docs.delete";

pub(super) const STATUS_SIDE: &str = "lifecycle";
const DOCUMENT_SIDE: &str = "document";
/// The Trash entry a deleted document became, kept with the journal's copy of it.
const TRASH_ID: &str = "trash_id";
const TIMEOUT_MS: u32 = 30_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

/// The document as the admin routes serve it, or `None` when there is none at that address.
pub(super) async fn fetch(
    dispatch: &dyn AdminDispatch,
    slug: &str,
) -> Result<Option<Value>, ToolError> {
    let (status, doc) = dispatch
        .get(format!("/api/admin/docs/{slug}"))
        .await
        .map_err(failed)?;
    match status {
        200..=299 => Ok(Some(doc)),
        404 => Ok(None),
        _ => Err(failed(format!(
            "reading the document failed with status {status}"
        ))),
    }
}

pub(super) fn text<'a>(doc: &'a Value, key: &str) -> &'a str {
    doc.get(key).and_then(Value::as_str).unwrap_or("")
}

/// A document's lifecycle as the journal keeps it.
pub(super) fn lifecycle_of(doc: &Value) -> Value {
    json!({ "status": text(doc, "status"), "scheduled_at": doc.get("scheduled_at").cloned().unwrap_or(Value::Null) })
}

/// A moment as the route returns it and as it is sent back: compared as instants, so `Z` and `+00:00` are the same.
fn instant(value: &Value) -> Option<OffsetDateTime> {
    OffsetDateTime::parse(value.as_str()?, &Rfc3339).ok()
}

pub(super) fn same_lifecycle(left: &Value, right: &Value) -> bool {
    text(left, "status") == text(right, "status")
        && instant(&left["scheduled_at"]) == instant(&right["scheduled_at"])
}

pub(super) fn put_status(slug: &str, lifecycle: &Value) -> Request {
    let mut body = json!({ "status": text(lifecycle, "status") });
    if !lifecycle["scheduled_at"].is_null() {
        body["scheduled_at"] = lifecycle["scheduled_at"].clone();
    }
    Request {
        verb: WriteVerb::Put,
        uri: format!("/api/admin/docs/{slug}/lifecycle"),
        body: Some(body),
    }
}

#[derive(Deserialize)]
struct StatusArgs {
    slug: String,
    status: String,
    scheduled_at: Option<String>,
}

/// The slug, the lifecycle the document has and the one it would have, or why it cannot change.
async fn plan_status(
    dispatch: &dyn AdminDispatch,
    args: &Value,
) -> Result<(String, Value, Value), ToolError> {
    let args: StatusArgs =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    if !safe_segment(&args.slug) {
        return Err(invalid("`slug` is not a document address"));
    }
    if !matches!(args.status.as_str(), "draft" | "scheduled" | "published") {
        return Err(invalid("`status` is draft, scheduled or published"));
    }
    let scheduled_at = match (args.status.as_str(), args.scheduled_at.as_deref()) {
        ("scheduled", None) => {
            return Err(invalid(
                "a scheduled document needs `scheduled_at`, a time in the future as RFC 3339 (2026-12-24T09:00:00Z)",
            ));
        }
        ("scheduled", Some(at)) => {
            let at = OffsetDateTime::parse(at, &Rfc3339).map_err(|_| {
                invalid("`scheduled_at` is not a time; write it like 2026-12-24T09:00:00Z")
            })?;
            if at <= OffsetDateTime::now_utc() {
                return Err(invalid("`scheduled_at` is in the past"));
            }
            Value::String(
                at.format(&Rfc3339)
                    .map_err(|error| failed(error.to_string()))?,
            )
        }
        (_, Some(_)) => {
            return Err(invalid("`scheduled_at` is only for a scheduled document"));
        }
        _ => Value::Null,
    };
    let Some(doc) = fetch(dispatch, &args.slug).await? else {
        return Err(invalid(format!("there is no document `{}`", args.slug)));
    };
    let before = lifecycle_of(&doc);
    let next = json!({ "status": args.status, "scheduled_at": scheduled_at });
    if same_lifecycle(&before, &next) {
        return Err(invalid(format!(
            "`{}` is already {}; there is nothing to change",
            args.slug, args.status
        )));
    }
    Ok((args.slug, before, next))
}

/// Puts a lifecycle back, unless the document's status changed since the change was made. It never publishes:
/// making something public is the owner's own press.
pub async fn reverse_status(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
    key: Option<&str>,
) -> Result<Reversal, ToolError> {
    let (Some(now), Some(then)) = (entry.after.get(STATUS_SIDE), entry.before.get(STATUS_SIDE))
    else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    let slug = &entry.target_id;
    let Some(doc) = fetch(dispatch, slug).await? else {
        return Ok(Reversal::Refused(
            "the document is gone, so its status cannot be put back. Nothing was changed"
                .to_owned(),
        ));
    };
    let current = lifecycle_of(&doc);
    if same_lifecycle(&current, then) {
        return Ok(Reversal::Reversed { target: None });
    }
    if !same_lifecycle(&current, now) {
        return Ok(Reversal::Refused(
            "the status was changed since, so it was left as it is. Nothing was changed".to_owned(),
        ));
    }
    if text(then, "status") == "published" {
        return Ok(Reversal::Refused(
            "putting it back would make it public again, which is yours to do; publish it from the Library if you mean to. Nothing was changed"
                .to_owned(),
        ));
    }
    take_back(
        dispatch,
        entry,
        key,
        None,
        put_status(slug, then),
        "the status could not be put back",
    )
    .await
}

struct SetStatus {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

impl Tool for SetStatus {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move { plan_status(&*self.dispatch, args).await.map(|_| ()) })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let (slug, before, next) = plan_status(&*self.dispatch, &args).await?;
            // The route writes the journal row in the same transaction as the change.
            let entry = Uuid::now_v7();
            let note = made_note(
                entry,
                SET_STATUS,
                (STATUS_SIDE, &slug),
                &json!({ STATUS_SIDE: before }),
                &json!({ STATUS_SIDE: next }),
            );
            send(
                &*self.dispatch,
                &context,
                with_note(put_status(&slug, &next), note),
                "changing the status",
                "there is no such document",
            )
            .await?;
            Ok(ToolOutput::content(
                json!({ "changed": true, "slug": slug, "status": next["status"], "journal": entry }),
            ))
        })
    }
}

#[derive(Deserialize)]
struct DeleteArgs {
    slug: String,
}

/// The document that would be removed, whole, or why it cannot be.
async fn plan_delete(
    dispatch: &dyn AdminDispatch,
    args: &Value,
) -> Result<(String, Value), ToolError> {
    let args: DeleteArgs =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    if !safe_segment(&args.slug) {
        return Err(invalid("`slug` is not a document address"));
    }
    let Some(doc) = fetch(dispatch, &args.slug).await? else {
        return Err(invalid(format!("there is no document `{}`", args.slug)));
    };
    Ok((args.slug, doc))
}

/// What the save route takes to make this document again, as a draft.
fn restore_body(doc: &Value) -> Value {
    let mut body = json!({
        "slug": doc["slug"],
        "kind": doc["kind"],
        "title": doc["title"],
        "summary": text(doc, "summary"),
        "status": "draft",
        "body": text(doc, "body_markdown"),
        "metadata": doc.get("metadata").cloned().unwrap_or(Value::Null),
    });
    if let Some(cover) = doc.get("cover_image").filter(|cover| !cover.is_null()) {
        body["cover_image"] = cover.clone();
    }
    if let Some(series) = doc.get("series").filter(|series| !series.is_null()) {
        body["series"] =
            json!({ "name": series["name"], "part": series["part"], "label": series["label"] });
    }
    body
}

/// The words a document is known by: what must be unchanged for a restored copy to be deleted again by a redo.
fn same_words(left: &Value, right: &Value) -> bool {
    text(left, "title") == text(right, "title")
        && text(left, "body_markdown") == text(right, "body_markdown")
}

/// `note` with the Trash entry the document became, so Undo can put that back. A note that takes a change back is as it was.
pub fn noting_trashed(note: &ChangeNote, trash_id: Uuid) -> ChangeNote {
    let mut note = note.clone();
    if let ChangeNote::Made(change) = &mut note
        && let Some(document) = change.before.get_mut(DOCUMENT_SIDE)
    {
        document[TRASH_ID] = json!(trash_id);
    }
    note
}

fn delete_request(slug: &str) -> Request {
    Request {
        verb: WriteVerb::Delete,
        uri: format!("/api/admin/docs/{slug}"),
        body: None,
    }
}

/// Restores a deleted document from the Trash. `None` when the Trash has nothing under that id.
async fn from_trash(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
    key: Option<&str>,
    id: &str,
) -> Result<Option<Reversal>, ToolError> {
    if id.is_empty() {
        return Ok(None);
    }
    let request = Request {
        verb: WriteVerb::Post,
        uri: format!("/api/admin/trash/{id}/restore"),
        body: None,
    };
    let taken = send_back(dispatch, entry, key, None, request).await?;
    Ok(match taken {
        (404, _) => None,
        (status, answer) => Some(reversal(status, answer)),
    })
}

fn reversal(status: u16, answer: Value) -> Reversal {
    if (200..300).contains(&status) {
        Reversal::Noted
    } else {
        Reversal::Refused(format!(
            "it could not be done ({status}: {}). Nothing was changed",
            super::admin_pack::fit(answer, 200)
        ))
    }
}

/// Makes a deleted document again as a draft, or removes the restored copy again when it has not been edited since.
pub async fn reverse_delete(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
    key: Option<&str>,
) -> Result<Reversal, ToolError> {
    let (Some(now), Some(then)) = (
        entry.after.get(DOCUMENT_SIDE),
        entry.before.get(DOCUMENT_SIDE),
    ) else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    let slug = &entry.target_id;
    let current = fetch(dispatch, slug).await?;
    let request = match (now.is_null(), then.is_null()) {
        // The deletion is undone: the document comes back.
        (true, false) => {
            if current.is_some() {
                return Ok(Reversal::Refused(
                    "a document with that address exists now, so nothing was put back. Nothing was changed"
                        .to_owned(),
                ));
            }
            if let Some(back) = from_trash(dispatch, entry, key, text(then, TRASH_ID)).await? {
                return Ok(back);
            }
            Request {
                verb: WriteVerb::Post,
                uri: "/api/admin/docs".to_owned(),
                body: Some(restore_body(then)),
            }
        }
        // The undo is undone: the restored copy goes again, if nobody has written in it.
        (false, true) => {
            let Some(copy) = current else {
                return Ok(Reversal::Reversed { target: None });
            };
            if !same_words(&copy, now) {
                return Ok(Reversal::Refused(
                    "the restored document was edited since, so it was left as it is. Nothing was changed"
                        .to_owned(),
                ));
            }
            delete_request(slug)
        }
        _ => {
            return Ok(Reversal::Refused(
                "this change was not written down in a way that can be taken back".to_owned(),
            ));
        }
    };
    let (status, answer) = send_back(dispatch, entry, key, None, request).await?;
    Ok(reversal(status, answer))
}

struct Delete {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

impl Tool for Delete {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move { plan_delete(&*self.dispatch, args).await.map(|_| ()) })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let (slug, doc) = plan_delete(&*self.dispatch, &args).await?;
            let entry = Uuid::now_v7();
            let note = made_note(
                entry,
                DELETE,
                (DOCUMENT_SIDE, &slug),
                &json!({ DOCUMENT_SIDE: doc }),
                &json!({ DOCUMENT_SIDE: Value::Null }),
            );
            send(
                &*self.dispatch,
                &context,
                with_note(delete_request(&slug), note),
                "deleting the document",
                "there is no such document",
            )
            .await?;
            Ok(ToolOutput::content(
                json!({ "deleted": true, "slug": slug, "journal": entry }),
            ))
        })
    }
}

/// The pack's tools, ready to register at tier T3.
pub fn tools(dispatch: Arc<dyn AdminDispatch>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    let descriptor = |name: &str, description: &str, schema: Value| -> Result<_, IdError> {
        Ok(ToolDescriptor {
            name: ToolName::new(name)?,
            description: format!(
                "{description} The owner sees what it will do and must allow it; it is never done without that."
            ),
            input_schema: schema,
            effect: EffectClass::Propose,
            site: Site::Server,
            timeout_ms: TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Keyed,
            requires_owner: true,
            owner_when_tainted: false,
        })
    };
    Ok(vec![
        Arc::new(SetStatus {
            descriptor: descriptor(
                SET_STATUS,
                "Proposes publishing a document now, scheduling it for a time, or moving it back to a draft, leaving its content as it \
                 is. Publishing a post can email the subscribers who follow its topics.",
                json!({
                    "type": "object",
                    "properties": {
                        "slug": { "type": "string", "description": "The document's slug" },
                        "status": { "type": "string", "enum": ["draft", "scheduled", "published"] },
                        "scheduled_at": { "type": "string", "description": "Only for `scheduled`: a time in the future, RFC 3339, e.g. 2026-12-24T09:00:00Z" }
                    },
                    "required": ["slug", "status"]
                }),
            )?,
            dispatch: dispatch.clone(),
        }),
        Arc::new(Delete {
            descriptor: descriptor(
                DELETE,
                "Proposes deleting a document, whatever its status. Undo makes it again as a draft from the copy kept in the journal \
                 (its revision history is not kept).",
                json!({
                    "type": "object",
                    "properties": { "slug": { "type": "string", "description": "The document's slug" } },
                    "required": ["slug"]
                }),
            )?,
            dispatch,
        }),
    ])
}
