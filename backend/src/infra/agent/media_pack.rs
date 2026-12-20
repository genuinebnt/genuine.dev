//! Removing an upload from the media library (docs/AGENT-PLAN.md §60 batch 2, tier T3): `media.delete`. The tool finds the
//! file the library lists, refuses one a post, cover or revision still shows, and removes it only when the owner presses
//! Allow on the card.
//!
//! The file is shelved, not deleted: it leaves the library and the web but waits on a shelf (`storage::SHELF_DIR`) so Undo
//! can put it back byte for byte. The daily housekeeping deletes shelves once the journal can no longer undo them.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde_json::{Value, json};
use sqlx::PgPool;

use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::{failed, invalid};
use super::records::{self, Record, Request};
use super::writes::send;
use crate::infra::storage::upload_file_name;

pub const DELETE: &str = "media.delete";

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
            verb: WriteVerb::Post,
            uri: "/api/admin/media/shelve".to_owned(),
            body: Some(json!({ "url": key })),
        }
    }

    fn key_in(&self, _answer: &Value) -> Option<String> {
        None
    }
}

/// Undoes a removal, or removes the file again on a redo: the shared record rule.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &super::journal::Entry,
) -> Result<super::undo::Reversal, ToolError> {
    records::reverse(dispatch, &Upload, entry).await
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
    pool: PgPool,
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
            send(
                &*self.dispatch,
                &context,
                Upload.delete(&url),
                "removing the file",
                "it is already gone",
            )
            .await?;
            let entry = records::journaled(
                &self.pool,
                &context,
                DELETE,
                &Upload,
                &url,
                fields,
                Value::Null,
            )
            .await;
            Ok(ToolOutput::content(
                json!({ "deleted": true, "url": url, "journal": entry }),
            ))
        })
    }
}

/// The pack's tool, ready to register at tier T3.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    let tool: Arc<dyn Tool> = Arc::new(Delete {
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
        pool,
    });
    Ok(vec![tool])
}
