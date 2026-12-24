//! The assistant's hand in the media library. Both tools are tier T3, so they wait for the owner in every chat mode.
//! `media.add_attached` copies a picture the owner attached to a message into the library, so it can stand in a draft: from
//! then on anyone with its address can open it. `media.delete` (docs/AGENT-PLAN.md §60 batch 2) finds the
//! file the library lists, refuses one a post, cover or revision still shows, and removes it only when the owner presses
//! Allow on the card.
//!
//! The file goes to the Trash like one the owner deletes: it leaves the library and the web but waits on a shelf
//! (`storage::SHELF_DIR`) for 30 days, so Undo can put it back byte for byte.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde_json::{Value, json};
use sqlx::PgPool;
use time::OffsetDateTime;
use time::format_description::well_known::Rfc3339;
use uuid::Uuid;

use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::{failed, invalid};
use super::records::{self, Record, Request};
use super::writes::{send, with_note};
use crate::app::ports::{ChangeNote, MadeChange};
use crate::infra::storage::upload_file_name;

pub const DELETE: &str = "media.delete";
pub const ADD_ATTACHED: &str = "media.add_attached";

const TIMEOUT_MS: u32 = 30_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

/// What the journal keeps of an upload: all the library row holds except whether anything uses it now, which changes
/// without the upload changing.
fn fields_of(item: &Value) -> Value {
    json!({
        "url": item["url"], "original_name": item["original_name"], "mime": item["mime"],
        "byte_size": item["byte_size"], "created_at": item["created_at"],
    })
}

/// `note` with the upload the library now has as what the change made: its address and time are settled by the insert. A note
/// that takes a change back is as it was.
pub fn noting_added(
    note: &ChangeNote,
    url: &str,
    original_name: &str,
    mime: &str,
    byte_size: i64,
    created_at: OffsetDateTime,
) -> ChangeNote {
    match note {
        ChangeNote::Made(change) => {
            let item = json!({
                "url": url, "original_name": original_name, "mime": mime, "byte_size": byte_size,
                "created_at": created_at.format(&Rfc3339).unwrap_or_default(),
            });
            ChangeNote::Made(MadeChange {
                target_id: url.to_owned(),
                after: json!({ Upload.kind(): fields_of(&item) }),
                ..change.clone()
            })
        }
        taken_back @ ChangeNote::TakenBack { .. } => taken_back.clone(),
    }
}

async fn library(dispatch: &dyn AdminDispatch) -> Result<Vec<Value>, ToolError> {
    let (status, answer) = dispatch
        .get("/api/admin/media".to_owned())
        .await
        .map_err(failed)?;
    if !(200..300).contains(&status) {
        return Err(failed(format!(
            "reading the library failed with status {status}"
        )));
    }
    Ok(answer.as_array().cloned().unwrap_or_default())
}

/// An upload, keyed by its address (`/uploads/<name>`).
pub struct Upload;

impl Record for Upload {
    fn kind(&self) -> &'static str {
        "media"
    }

    fn fetch<'a>(
        &'a self,
        dispatch: &'a dyn AdminDispatch,
        key: &'a str,
    ) -> BoxFuture<'a, Result<Option<Value>, ToolError>> {
        Box::pin(async move {
            Ok(library(dispatch)
                .await?
                .iter()
                .find(|item| item["url"] == key)
                .map(fields_of))
        })
    }

    fn create(&self, fields: &Value) -> Request {
        Request {
            verb: WriteVerb::Post,
            uri: "/api/admin/media/unshelve".to_owned(),
            body: Some(fields.clone()),
        }
    }

    /// An upload is never changed, so this is not reached; it puts the same upload back.
    fn update(&self, _key: &str, fields: &Value) -> Request {
        self.create(fields)
    }

    fn delete(&self, key: &str) -> Request {
        Request {
            verb: WriteVerb::Delete,
            uri: format!("/api/admin/media?url={key}"),
            body: None,
        }
    }
}

/// Undoes a removal or an addition, or does it again on a redo: the shared record rule. A picture something shows by now
/// stays, because taking it away would leave a broken image.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &super::journal::Entry,
    key: Option<&str>,
) -> Result<super::undo::Reversal, ToolError> {
    let takes_away = entry.before.get(Upload.kind()).is_none_or(Value::is_null);
    if takes_away
        && library(dispatch)
            .await?
            .iter()
            .any(|item| item["url"] == entry.target_id.as_str() && item["unused"] != json!(true))
    {
        return Ok(super::undo::Reversal::Refused(
            "a page shows this picture now. Take it out of the text first".to_owned(),
        ));
    }
    records::reverse(dispatch, &Upload, entry, key).await
}

/// The upload the owner would lose, or why it cannot be removed.
async fn locate(dispatch: &dyn AdminDispatch, args: &Value) -> Result<(String, Value), ToolError> {
    let url = args
        .get("url")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|url| !url.is_empty())
        .ok_or_else(|| invalid("`url` is missing"))?;
    if upload_file_name(url).is_none() {
        return Err(invalid(
            "`url` is an upload address like /uploads/<name>.png, as admin.read media.list shows it",
        ));
    }
    let items = library(dispatch).await?;
    let Some(item) = items.iter().find(|item| item["url"] == url) else {
        return Err(invalid(format!("there is no file `{url}` in the library")));
    };
    if item["unused"] != json!(true) {
        return Err(invalid(format!(
            "`{url}` is still shown by a post, a cover or a saved revision; removing it would leave a broken image. Tell the owner where it is used instead"
        )));
    }
    Ok((url.to_owned(), fields_of(item)))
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
        Box::pin(async move { locate(&*self.dispatch, args).await.map(|_| ()) })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let (url, fields) = locate(&*self.dispatch, &args).await?;
            let entry = Uuid::now_v7();
            let note = records::made_note_for(&Upload, entry, DELETE, &url, &fields, &Value::Null);
            send(
                &*self.dispatch,
                &context,
                with_note(Upload.delete(&url), note),
                "removing the file",
                "it is already gone",
            )
            .await?;
            Ok(ToolOutput::content(
                json!({ "deleted": true, "url": url, "journal": entry }),
            ))
        })
    }
}

/// The attached file an argument names.
fn attached_id(args: &Value) -> Result<Uuid, ToolError> {
    args.get("file")
        .and_then(Value::as_str)
        .and_then(|id| Uuid::parse_str(id.trim()).ok())
        .ok_or_else(|| invalid("`file` is the file id written beside the attached picture's name"))
}

struct AddAttached {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

impl Tool for AddAttached {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move {
            let id = attached_id(args)?;
            let found = super::files::read(&self.pool, id)
                .await
                .map_err(|error| failed(error.to_string()))?;
            let Some((name, media_type, _)) = found else {
                return Err(invalid("there is no attached file with that id"));
            };
            if args.get("name").and_then(Value::as_str).map(str::trim) != Some(name.as_str()) {
                return Err(invalid(format!(
                    "that file is called \"{name}\"; give that as `name`, because the owner decides by it"
                )));
            }
            if !media_type.starts_with("image/") {
                return Err(invalid(format!(
                    "{name} is not a picture; the media library holds pictures only"
                )));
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
            let id = attached_id(&args)?;
            let request = Request {
                verb: WriteVerb::Post,
                uri: format!("/api/admin/agent/files/{id}/library"),
                body: None,
            };
            let entry = Uuid::now_v7();
            // The library settles the address and the rest of the row ([`noting_added`]).
            let note = records::made_note_for(
                &Upload,
                entry,
                ADD_ATTACHED,
                &id.to_string(),
                &Value::Null,
                &Value::Null,
            );
            let answer = send(
                &*self.dispatch,
                &context,
                with_note(request, note),
                "adding the picture to the library",
                "there is no attached file with that id",
            )
            .await?;
            let url = answer["url"]
                .as_str()
                .ok_or_else(|| failed("the library gave no address for the picture"))?;
            Ok(ToolOutput::content(
                json!({ "added": true, "url": url, "journal": entry }),
            ))
        })
    }
}

/// The pack's tools, ready to register at tier T3.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    let add: Arc<dyn Tool> = Arc::new(AddAttached {
        descriptor: ToolDescriptor {
            name: ToolName::new(ADD_ATTACHED)?,
            description: "Proposes copying a picture the owner attached to this conversation into the media library, and answers with its address, ready for ![alt text](address) in a draft. An attached picture is private until this is done; the library's files can be opened by anyone who has the address.".to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "file": { "type": "string", "description": "The file id written beside the picture's name in the list of attached files" },
                    "name": { "type": "string", "description": "The picture's name exactly as listed; the owner sees it on the card" }
                },
                "required": ["file", "name"]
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
        pool,
    });
    let delete: Arc<dyn Tool> = Arc::new(Delete {
        descriptor: ToolDescriptor {
            name: ToolName::new(DELETE)?,
            description: "Proposes removing a file nothing uses from the media library. A file a post, cover or saved revision still shows is refused. The owner sees which file and must allow it; Undo puts it back.".to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": { "url": { "type": "string", "description": "The file's address, like /uploads/<name>.png, from admin.read media.list" } },
                "required": ["url"]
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
    });
    Ok(vec![add, delete])
}
