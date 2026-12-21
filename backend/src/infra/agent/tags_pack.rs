//! The `tags` pack (docs/AGENT-PLAN.md §60 batch 2, tier T1): `tags.merge` folds one or more tags into another (a rename is a
//! merge of one) and `tags.remove` takes tags off every document that carries them. Both need the owner's yes on the Allow
//! card, go through the tag cleanup route, and are journaled.
//!
//! A cleanup also writes alias rows (so old tag links keep working) and re-spells a document's other tags, which is why the
//! journal keeps the exact tag data before and after it, per document and per alias, rather than the old and new tag names:
//! undoing puts all of it back through `/admin/tags/restore`, and refuses if any of it was edited since.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use uuid::Uuid;

use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::{failed, invalid};
use super::journal;
use super::records::Request;
use super::undo::Reversal;
use super::writes::{made_note, send, take_back, with_note};
use crate::domain::{TagState, parse_tag};

pub const MERGE: &str = "tags.merge";
pub const REMOVE: &str = "tags.remove";

/// The journal side both tools keep their tag data under.
const SIDE: &str = crate::infra::topics::TAGS_SIDE;
const PREVIEW: &str = "/api/admin/tags/preview";
const APPLY: &str = "/api/admin/tags/apply";
const RESTORE: &str = "/api/admin/tags/restore";
const TIMEOUT_MS: u32 = 30_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

/// Takes a cleanup back: the tag data must still be exactly as the cleanup left it. The route writes the inverse journal
/// row in the same transaction as the tags it puts back.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
    key: Option<&str>,
) -> Result<Reversal, ToolError> {
    let state =
        |side: &Value| -> Option<TagState> { serde_json::from_value(side.get(SIDE)?.clone()).ok() };
    let (Some(now), Some(then)) = (state(&entry.after), state(&entry.before)) else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    take_back(
        dispatch,
        entry,
        key,
        None,
        Request {
            verb: WriteVerb::Post,
            uri: RESTORE.to_owned(),
            body: Some(json!({ "expect": now, "set": then })),
        },
        "the tags could not be put back",
    )
    .await
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Mode {
    Merge,
    Remove,
}

#[derive(Deserialize)]
struct MergeArgs {
    from: Vec<String>,
    into: String,
}

#[derive(Deserialize)]
struct RemoveArgs {
    tags: Vec<String>,
}

/// A cleanup as the route takes it, and how many documents it would change.
struct Plan {
    body: Value,
    /// The tag the journal row is filed under.
    target: String,
    documents: usize,
}

async fn plan(mode: Mode, dispatch: &dyn AdminDispatch, args: &Value) -> Result<Plan, ToolError> {
    let (from, into) = match mode {
        Mode::Merge => {
            let args: MergeArgs =
                serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
            let into = parse_tag(&args.into).map_err(|error| invalid(error.to_string()))?;
            (args.from, Some(into))
        }
        Mode::Remove => {
            let args: RemoveArgs =
                serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
            (args.tags, None)
        }
    };
    let mut from = from
        .iter()
        .map(|tag| parse_tag(tag).map_err(|error| invalid(error.to_string())))
        .collect::<Result<Vec<_>, _>>()?;
    // Merging into a tag that is also listed keeps that tag as it is, as the route does.
    from.retain(|tag| Some(tag) != into.as_ref());
    from.sort();
    from.dedup();
    if from.is_empty() {
        return Err(invalid("name at least one tag to change"));
    }
    let body = json!({ "from": from, "into": into });
    let (status, answer) = dispatch
        .write(
            WriteVerb::Post,
            PREVIEW.to_owned(),
            Some(body.clone()),
            String::new(),
        )
        .await
        .map_err(failed)?;
    if !(200..300).contains(&status) {
        return Err(failed(format!(
            "looking up the tags failed with status {status}"
        )));
    }
    let documents = answer
        .get("documents")
        .and_then(Value::as_array)
        .map_or(0, Vec::len);
    if documents == 0 {
        return Err(invalid(format!(
            "no document carries {}; look at admin.read tags.overview for the tags in use",
            from.join(", ")
        )));
    }
    let target = into.unwrap_or_else(|| from.join(","));
    Ok(Plan {
        body,
        target,
        documents,
    })
}

struct Change {
    descriptor: ToolDescriptor,
    mode: Mode,
    dispatch: Arc<dyn AdminDispatch>,
}

impl Tool for Change {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move { plan(self.mode, &*self.dispatch, args).await.map(|_| ()) })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let plan = plan(self.mode, &*self.dispatch, &args).await?;
            // The route fills in the tag data the cleanup really changed (it re-spells other tags and moves aliases), so
            // the row's before and after are exact and are written in the cleanup's own transaction.
            let entry = Uuid::now_v7();
            let note = made_note(
                entry,
                &self.descriptor.name.to_string(),
                (SIDE, &plan.target),
                &json!({ SIDE: {} }),
                &json!({ SIDE: {} }),
            );
            let answer = send(
                &*self.dispatch,
                &context,
                with_note(
                    Request {
                        verb: WriteVerb::Post,
                        uri: APPLY.to_owned(),
                        body: Some(plan.body),
                    },
                    note,
                ),
                "changing the tags",
                "there is nothing to change",
            )
            .await?;
            Ok(ToolOutput::content(json!({
                "changed": answer.get("changed").cloned().unwrap_or(Value::Null),
                "expected": plan.documents,
                "journal": entry,
            })))
        })
    }
}

/// The pack's tools, ready to register.
pub fn tools(dispatch: Arc<dyn AdminDispatch>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    let descriptor = |name: &str, description: &str, input_schema: Value| -> Result<_, IdError> {
        Ok(ToolDescriptor {
            name: ToolName::new(name)?,
            description: description.to_owned(),
            input_schema,
            effect: EffectClass::Propose,
            site: Site::Server,
            timeout_ms: TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Keyed,
            requires_owner: true,
            owner_when_tainted: false,
        })
    };
    let merge = descriptor(
        MERGE,
        "Proposes renaming a tag, or merging several tags into one, on every document that carries them (drafts and published \
         posts alike; the old spellings keep working as links). The owner sees it and must allow it. Look at admin.read \
         tags.overview first and use the tags exactly as listed. A rename is a merge of one tag.",
        json!({
            "type": "object",
            "properties": {
                "from": { "type": "array", "items": { "type": "string" }, "description": "The tags to fold away" },
                "into": { "type": "string", "description": "The tag they become" }
            },
            "required": ["from", "into"]
        }),
    )?;
    let remove = descriptor(
        REMOVE,
        "Proposes taking tags off every document that carries them. The owner sees it and must allow it. Look at admin.read \
         tags.overview first and use the tags exactly as listed.",
        json!({
            "type": "object",
            "properties": {
                "tags": { "type": "array", "items": { "type": "string" }, "description": "The tags to remove" }
            },
            "required": ["tags"]
        }),
    )?;
    Ok(vec![
        Arc::new(Change {
            descriptor: merge,
            mode: Mode::Merge,
            dispatch: dispatch.clone(),
        }),
        Arc::new(Change {
            descriptor: remove,
            mode: Mode::Remove,
            dispatch,
        }),
    ])
}
