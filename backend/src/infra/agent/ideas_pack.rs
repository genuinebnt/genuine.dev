//! The `ideas` pack (docs/AGENT-PLAN.md §60 batch 2, tier T1): `ideas.add` puts an idea on the calendar's ideas lane and
//! `ideas.update` changes one. Both need the owner's yes on the Allow card, go through the same routes the calendar uses,
//! and are written to the action journal, so the What changed list can take each back: an added idea is removed again, an
//! updated one is put back as it was. Undo never overwrites: an idea edited since is left as it is and the owner is told.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;
use time::format_description::well_known::Iso8601;
use uuid::Uuid;

use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::{failed, invalid};
use super::journal;
use super::undo::Reversal;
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

/// Checks the words the way the route will, so a request that would be refused never reaches an Allow card.
fn check(fields: &Value) -> Result<(), ToolError> {
    let text = |key: &str| fields.get(key).and_then(Value::as_str);
    let date = match text("target_date").filter(|raw| !raw.trim().is_empty()) {
        Some(raw) => Some(
            time::Date::parse(raw.trim(), &Iso8601::DATE)
                .map_err(|_| invalid("`target_date` must be YYYY-MM-DD"))?,
        ),
        None => None,
    };
    IdeaDraft::new(
        text("title").unwrap_or(""),
        text("topic"),
        date,
        text("note").unwrap_or(""),
    )
    .map(|_| ())
    .map_err(|error| invalid(error.to_string()))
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

fn refused(answer: Value) -> ToolError {
    invalid(format!(
        "the ideas lane refused it: {}",
        super::admin_pack::fit(answer, 300)
    ))
}

/// An idea saved by the route: its id and fields, from the route's answer.
fn saved(answer: &Value) -> Result<(String, Value), ToolError> {
    let id = answer
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(|| failed("the ideas lane answered without the idea's id"))?;
    Ok((id.to_owned(), fields_of(answer)))
}

async fn journaled(
    pool: &PgPool,
    context: &ToolContext,
    tool: &str,
    id: &str,
    before: Value,
    after: Value,
) -> Option<Uuid> {
    // The change is made; a journal that cannot be written is logged, not turned into a failure the model would retry.
    match journal::record(
        pool,
        context.run.0,
        tool,
        ("idea", id),
        &json!({ "idea": before }),
        &json!({ "idea": after }),
    )
    .await
    {
        Ok(entry) => Some(entry),
        Err(error) => {
            tracing::error!(%error, idea = id, "an assistant change could not be journaled");
            None
        }
    }
}

struct Add {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

/// What the new idea would be, from the call's arguments.
fn new_idea(args: &Value) -> Result<Value, ToolError> {
    let fields: Fields =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    let idea = json!({
        "title": fields.title.unwrap_or_default().trim(),
        "topic": fields.topic.filter(|topic| !topic.trim().is_empty()),
        "target_date": fields.target_date.filter(|date| !date.trim().is_empty()),
        "note": fields.note.unwrap_or_default(),
    });
    check(&idea)?;
    Ok(idea)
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
            let (status, answer) = self
                .dispatch
                .write(
                    WriteVerb::Post,
                    IDEAS.to_owned(),
                    Some(body_of(&idea)),
                    context.run.0.to_string(),
                )
                .await
                .map_err(failed)?;
            match status {
                200..=299 => {}
                400 | 409 | 422 => return Err(refused(answer)),
                _ => {
                    return Err(failed(format!(
                        "adding the idea failed with status {status}"
                    )));
                }
            }
            let (id, stored) = saved(&answer)?;
            let entry = journaled(&self.pool, &context, ADD, &id, Value::Null, stored).await;
            Ok(ToolOutput::content(
                json!({ "added": true, "id": id, "journal": entry }),
            ))
        })
    }
}

struct Update {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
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
    let next = json!({
        "title": pick(args.fields.title, "title"),
        "topic": empty_clears(pick(args.fields.topic, "topic")),
        "target_date": empty_clears(pick(args.fields.target_date, "target_date")),
        "note": pick(args.fields.note, "note"),
    });
    check(&next)?;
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
            let (status, answer) = self
                .dispatch
                .write(
                    WriteVerb::Put,
                    format!("{IDEAS}/{id}"),
                    Some(body_of(&next)),
                    context.run.0.to_string(),
                )
                .await
                .map_err(failed)?;
            match status {
                200..=299 => {}
                404 => return Err(invalid(format!("there is no idea `{id}` on the lane"))),
                400 | 409 | 422 => return Err(refused(answer)),
                _ => {
                    return Err(failed(format!(
                        "changing the idea failed with status {status}"
                    )));
                }
            }
            let (_, stored) = saved(&answer)?;
            let entry = journaled(&self.pool, &context, UPDATE, &id, current, stored).await;
            Ok(ToolOutput::content(
                json!({ "changed": true, "id": id, "journal": entry }),
            ))
        })
    }
}

/// Puts an idea back the way a journal row says it was before the change: `after` becomes `before`. The idea must still be
/// exactly as the change left it; one edited since is refused and left alone.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
) -> Result<Reversal, ToolError> {
    let idea_of = |side: &Value| side.get("idea").cloned();
    let (Some(now), Some(then)) = (idea_of(&entry.after), idea_of(&entry.before)) else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    let current = fetch(dispatch, &entry.target_id).await?;
    let current = current.unwrap_or(Value::Null);
    if current == then {
        return Ok(Reversal::Reversed { target: None });
    }
    if current != now {
        return Ok(Reversal::Refused(
            "the idea was changed since, so it was left as it is. Nothing was changed".to_owned(),
        ));
    }
    let id = &entry.target_id;
    let (verb, uri, body) = match (now.is_null(), then.is_null()) {
        (_, true) => (WriteVerb::Delete, format!("{IDEAS}/{id}"), None),
        (true, false) => (WriteVerb::Post, IDEAS.to_owned(), Some(body_of(&then))),
        (false, false) => (
            WriteVerb::Put,
            format!("{IDEAS}/{id}"),
            Some(body_of(&then)),
        ),
    };
    let (status, answer) = dispatch.write(verb, uri, body, run).await.map_err(failed)?;
    if !(200..300).contains(&status) {
        return Ok(Reversal::Refused(format!(
            "the ideas lane would not take it ({status}). Nothing was changed"
        )));
    }
    // Putting a removed idea back gives it a new id; the chain continues on that one.
    let target = if now.is_null() {
        saved(&answer).ok().map(|(id, _)| id)
    } else {
        None
    };
    Ok(Reversal::Reversed { target })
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
    })
}

/// The pack's tools, ready to register.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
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
            pool: pool.clone(),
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
            pool,
        }),
    ])
}
