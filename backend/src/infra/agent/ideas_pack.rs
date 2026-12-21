//! The `ideas` pack (docs/AGENT-PLAN.md §60 batch 2, tier T1): `ideas.add` puts an idea on the calendar's ideas lane and
//! `ideas.update` changes one. Both need the owner's yes on the Allow card, go through the same routes the calendar uses,
//! and are written to the action journal, so the What changed list can take each back: an added idea is removed again, an
//! updated one is put back as it was. Undo never overwrites: an idea edited since is left as it is and the owner is told.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use time::format_description::well_known::Iso8601;
use uuid::Uuid;

use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::{failed, invalid};
use super::journal;
use super::records::{self, Record, Request};
use super::undo::Reversal;
use super::writes::{send, with_note};
use crate::domain::IdeaDraft;

pub const ADD: &str = "ideas.add";
pub const UPDATE: &str = "ideas.update";

const IDEAS: &str = "/api/admin/ideas";
const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

/// What the owner can change on an idea. `topic` and `target_date` clear when sent empty.
#[derive(Deserialize, Default)]
struct Fields {
    title: Option<String>,
    topic: Option<String>,
    target_date: Option<String>,
    note: Option<String>,
}

/// An idea as the calendar route answers it, reduced to what an edit can change, so two of them compare equal exactly
/// when nothing the owner would notice differs.
fn fields_of(idea: &Value) -> Value {
    json!({
        "title": idea.get("title").cloned().unwrap_or(Value::Null),
        "topic": idea.get("topic").cloned().unwrap_or(Value::Null),
        "target_date": idea.get("target_date").cloned().unwrap_or(Value::Null),
        "note": idea.get("note").cloned().unwrap_or(Value::Null),
    })
}

/// The idea as the route will store it, or why it would be refused: the words go through the same `IdeaDraft` the route
/// uses, so the journal row says exactly what the lane will hold and a request the lane would refuse never reaches an Allow card.
fn normalized(fields: &Value) -> Result<Value, ToolError> {
    let text = |key: &str| fields.get(key).and_then(Value::as_str);
    let date = match text("target_date").filter(|raw| !raw.trim().is_empty()) {
        Some(raw) => Some(
            time::Date::parse(raw.trim(), &Iso8601::DATE)
                .map_err(|_| invalid("`target_date` must be YYYY-MM-DD"))?,
        ),
        None => None,
    };
    let draft = IdeaDraft::new(
        text("title").unwrap_or(""),
        text("topic"),
        date,
        text("note").unwrap_or(""),
    )
    .map_err(|error| invalid(error.to_string()))?;
    Ok(json!({
        "title": draft.title,
        "topic": draft.topic,
        "target_date": draft.target_date.map(|date| date.to_string()),
        "note": draft.note,
    }))
}

/// The request body for the route, from an idea's fields.
fn body_of(fields: &Value) -> Value {
    json!({
        "title": fields.get("title"),
        "topic": fields.get("topic"),
        "target_date": fields.get("target_date"),
        "note": fields.get("note").cloned().unwrap_or_else(|| json!("")),
    })
}

/// The idea with this id, as it is now; `None` when it is not on the lane.
async fn fetch(dispatch: &dyn AdminDispatch, id: &str) -> Result<Option<Value>, ToolError> {
    let (status, answer) = dispatch.get(IDEAS.to_owned()).await.map_err(failed)?;
    if !(200..300).contains(&status) {
        return Err(failed(format!(
            "reading the ideas failed with status {status}"
        )));
    }
    Ok(answer
        .get("ideas")
        .and_then(Value::as_array)
        .and_then(|ideas| {
            ideas
                .iter()
                .find(|idea| idea.get("id").and_then(Value::as_str) == Some(id))
        })
        .map(fields_of))
}

struct Add {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

/// What the new idea would be, from the call's arguments.
fn new_idea(args: &Value) -> Result<Value, ToolError> {
    let fields: Fields =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    normalized(&json!({
        "title": fields.title.unwrap_or_default(),
        "topic": fields.topic,
        "target_date": fields.target_date,
        "note": fields.note.unwrap_or_default(),
    }))
}

impl Tool for Add {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move { new_idea(args).map(|_| ()) })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let idea = new_idea(&args)?;
            // The idea's id is chosen here, so the route can write the journal row with it in the same transaction.
            let id = Uuid::now_v7().to_string();
            let entry = Uuid::now_v7();
            let request = with_note(
                Ideas.restore(&id, &idea),
                records::made_note_for(&Ideas, entry, ADD, &id, &Value::Null, &idea),
            );
            send(
                &*self.dispatch,
                &context,
                request,
                "adding the idea",
                "the ideas lane could not be found",
            )
            .await?;
            Ok(ToolOutput::content(
                json!({ "added": true, "id": id, "journal": entry }),
            ))
        })
    }
}

struct Update {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

#[derive(Deserialize)]
struct UpdateArgs {
    id: Uuid,
    #[serde(flatten)]
    fields: Fields,
}

/// The idea as it is now and as it would be, or why it cannot change.
async fn plan_update(
    dispatch: &dyn AdminDispatch,
    args: &Value,
) -> Result<(String, Value, Value), ToolError> {
    let args: UpdateArgs =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    let id = args.id.to_string();
    let Some(current) = fetch(dispatch, &id).await? else {
        return Err(invalid(format!("there is no idea `{id}` on the lane")));
    };
    let pick = |new: Option<String>, key: &str| match new {
        Some(value) => Value::String(value),
        None => current.get(key).cloned().unwrap_or(Value::Null),
    };
    let empty_clears = |value: Value| match value.as_str() {
        Some(text) if text.trim().is_empty() => Value::Null,
        _ => value,
    };
    let next = normalized(&json!({
        "title": pick(args.fields.title, "title"),
        "topic": empty_clears(pick(args.fields.topic, "topic")),
        "target_date": empty_clears(pick(args.fields.target_date, "target_date")),
        "note": pick(args.fields.note, "note"),
    }))?;
    if next == current {
        return Err(invalid(
            "that leaves the idea as it is; there is nothing to change",
        ));
    }
    Ok((id, current, next))
}

impl Tool for Update {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move { plan_update(&*self.dispatch, args).await.map(|_| ()) })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let (id, current, next) = plan_update(&*self.dispatch, &args).await?;
            let entry = Uuid::now_v7();
            let request = with_note(
                Ideas.update(&id, &next),
                records::made_note_for(&Ideas, entry, UPDATE, &id, &current, &next),
            );
            send(
                &*self.dispatch,
                &context,
                request,
                "changing the idea",
                &format!("there is no idea `{id}` on the lane"),
            )
            .await?;
            Ok(ToolOutput::content(
                json!({ "changed": true, "id": id, "journal": entry }),
            ))
        })
    }
}

/// Ideas as the calendar's routes address them.
pub struct Ideas;

impl Record for Ideas {
    fn kind(&self) -> &'static str {
        "idea"
    }

    fn fetch<'a>(
        &'a self,
        dispatch: &'a dyn AdminDispatch,
        key: &'a str,
    ) -> BoxFuture<'a, Result<Option<Value>, ToolError>> {
        Box::pin(fetch(dispatch, key))
    }

    fn create(&self, fields: &Value) -> Request {
        Request {
            verb: WriteVerb::Post,
            uri: IDEAS.to_owned(),
            body: Some(body_of(fields)),
        }
    }

    fn update(&self, key: &str, fields: &Value) -> Request {
        Request {
            verb: WriteVerb::Put,
            uri: format!("{IDEAS}/{key}"),
            body: Some(body_of(fields)),
        }
    }

    fn delete(&self, key: &str) -> Request {
        Request {
            verb: WriteVerb::Delete,
            uri: format!("{IDEAS}/{key}"),
            body: None,
        }
    }

    /// A removed idea comes back under the id it had.
    fn restore(&self, key: &str, fields: &Value) -> Request {
        let mut request = self.create(fields);
        if let Some(body) = request.body.as_mut().and_then(Value::as_object_mut) {
            body.insert("id".to_owned(), json!(key));
        }
        request
    }
}

/// Puts an idea back the way a journal row says it was before the change.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
    key: Option<&str>,
) -> Result<Reversal, ToolError> {
    records::reverse_noted(dispatch, &Ideas, entry, key).await
}

fn descriptor(
    name: &str,
    description: &str,
    input_schema: Value,
) -> Result<ToolDescriptor, IdError> {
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
}

/// The pack's tools, ready to register.
pub fn tools(dispatch: Arc<dyn AdminDispatch>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    let fields = |extra: Option<(&str, Value)>| {
        let mut properties = json!({
            "title": { "type": "string", "description": "The idea in a few words" },
            "topic": { "type": "string", "description": "The topic it belongs to (a topic slug); empty clears it" },
            "target_date": { "type": "string", "description": "A day to aim for, YYYY-MM-DD; empty clears it" },
            "note": { "type": "string", "description": "A longer note: the angle, sources, what to cover" }
        });
        if let (Some((key, schema)), Some(map)) = (extra, properties.as_object_mut()) {
            map.insert(key.to_owned(), schema);
        }
        properties
    };
    Ok(vec![
        Arc::new(Add {
            descriptor: descriptor(
                ADD,
                "Proposes adding an idea to the owner's ideas lane (the calendar's backlog). The owner sees it and must allow it. \
                 Look at the existing ideas first (admin.read ideas.list) so it is not a duplicate.",
                json!({ "type": "object", "properties": fields(None), "required": ["title"] }),
            )?,
            dispatch: dispatch.clone(),
        }),
        Arc::new(Update {
            descriptor: descriptor(
                UPDATE,
                "Proposes changing an idea on the ideas lane: send its id (from admin.read ideas.list) and only the fields to change. \
                 The owner sees the change and must allow it.",
                json!({
                    "type": "object",
                    "properties": fields(Some(("id", json!({ "type": "string", "description": "The idea's id" })))),
                    "required": ["id"]
                }),
            )?,
            dispatch,
        }),
    ])
}
