//! The `glossary` pack (docs/AGENT-PLAN.md §60 batch 2, tier T1): `glossary.add` defines a term and `glossary.update` changes
//! one. Both need the owner's yes on the Allow card, use the glossary's own routes, and are journaled so the What changed
//! list can take them back (an added term is removed again, an updated one is put back as it was).

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use uuid::Uuid;

use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::{failed, invalid};
use super::journal;
use super::records::{self, Record, Request};
use super::undo::Reversal;
use super::writes::{send_as, with_note};
use crate::domain::GlossaryEntry;

pub const ADD: &str = "glossary.add";
pub const UPDATE: &str = "glossary.update";

const TERMS: &str = "/api/admin/glossary";
/// The public list: it carries every term with its id, which is all a lookup needs.
const LIST: &str = "/api/glossary";
const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

/// A term as the glossary keeps it: words folded the way the route folds them, so two of them compare equal exactly when
/// nothing the owner would notice differs.
fn entry(term: &str, definition: &str) -> Result<Value, ToolError> {
    let parsed =
        GlossaryEntry::parse(term, definition).map_err(|error| invalid(error.to_string()))?;
    Ok(json!({ "term": parsed.term(), "definition": parsed.definition() }))
}

fn body_of(fields: &Value) -> Value {
    json!({ "term": fields.get("term"), "definition": fields.get("definition") })
}

/// Every term with its id.
pub(super) async fn list(dispatch: &dyn AdminDispatch) -> Result<Vec<(String, Value)>, ToolError> {
    let (status, answer) = dispatch.get(LIST.to_owned()).await.map_err(failed)?;
    if !(200..300).contains(&status) {
        return Err(failed(format!(
            "reading the glossary failed with status {status}"
        )));
    }
    Ok(answer
        .as_array()
        .map(|terms| {
            terms
                .iter()
                .filter_map(|term| {
                    let id = term.get("id").and_then(Value::as_str)?;
                    Some((
                        id.to_owned(),
                        json!({ "term": term.get("term"), "definition": term.get("definition") }),
                    ))
                })
                .collect()
        })
        .unwrap_or_default())
}

async fn fetch(dispatch: &dyn AdminDispatch, id: &str) -> Result<Option<Value>, ToolError> {
    Ok(list(dispatch)
        .await?
        .into_iter()
        .find(|(key, _)| key == id)
        .map(|(_, fields)| fields))
}

/// The term spelled this way, ignoring case and spacing.
pub(super) fn matches(fields: &Value, name: &str) -> bool {
    let folded = |text: &str| {
        text.split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
            .to_lowercase()
    };
    fields
        .get("term")
        .and_then(Value::as_str)
        .is_some_and(|term| folded(term) == folded(name))
}

/// Terms as the glossary routes address them.
pub struct Terms;

impl Record for Terms {
    fn kind(&self) -> &'static str {
        "term"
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
            uri: TERMS.to_owned(),
            body: Some(body_of(fields)),
        }
    }

    fn update(&self, key: &str, fields: &Value) -> Request {
        Request {
            verb: WriteVerb::Put,
            uri: format!("{TERMS}/{key}"),
            body: Some(body_of(fields)),
        }
    }

    fn delete(&self, key: &str) -> Request {
        Request {
            verb: WriteVerb::Delete,
            uri: format!("{TERMS}/{key}"),
            body: None,
        }
    }

    /// A removed term comes back under the id it had.
    fn restore(&self, key: &str, fields: &Value) -> Request {
        let mut request = self.create(fields);
        if let Some(body) = request.body.as_mut().and_then(Value::as_object_mut) {
            body.insert("id".to_owned(), json!(key));
        }
        request
    }
}

pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
    key: Option<&str>,
) -> Result<Reversal, ToolError> {
    records::reverse_noted(dispatch, &Terms, entry, key).await
}

/// A term already defined is changed with `glossary.update`, not added twice.
async fn ensure_new(dispatch: &dyn AdminDispatch, name: &str) -> Result<(), ToolError> {
    if list(dispatch)
        .await?
        .iter()
        .any(|(_, fields)| matches(fields, name))
    {
        return Err(invalid(format!(
            "`{name}` is already in the glossary; use glossary.update to change its definition"
        )));
    }
    Ok(())
}

#[derive(Deserialize)]
struct AddArgs {
    term: String,
    definition: String,
}

struct Add {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

impl Tool for Add {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move {
            let args: AddArgs =
                serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
            entry(&args.term, &args.definition)?;
            ensure_new(&*self.dispatch, &args.term).await
        })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: AddArgs =
                serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
            let (id, journal) = add_term(
                &*self.dispatch,
                context.run.0.to_string(),
                &args.term,
                &args.definition,
            )
            .await?;
            Ok(ToolOutput::content(
                json!({ "added": true, "id": id, "journal": journal }),
            ))
        })
    }
}

/// Defines a term, journaled so it can be taken back; returns its id and the journal row's. `actor` is the run (or the
/// proposal) the audit log names. A term already defined is refused.
pub(super) async fn add_term(
    dispatch: &dyn AdminDispatch,
    actor: String,
    term: &str,
    definition: &str,
) -> Result<(String, Uuid), ToolError> {
    let fields = entry(term, definition)?;
    ensure_new(dispatch, term).await?;
    // The term's id is chosen here, so the route can write the journal row with it in the same transaction.
    let id = Uuid::now_v7().to_string();
    let journal = Uuid::now_v7();
    let request = with_note(
        Terms.restore(&id, &fields),
        records::made_note_for(&Terms, journal, ADD, &id, &Value::Null, &fields),
    );
    send_as(
        dispatch,
        actor,
        request,
        "adding the term",
        "the glossary could not be found",
    )
    .await?;
    Ok((id, journal))
}

#[derive(Deserialize)]
struct UpdateArgs {
    /// The term as it is now; found ignoring case.
    term: String,
    new_term: Option<String>,
    definition: Option<String>,
}

struct Update {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

/// The term as it is now and as it would be, or why it cannot change.
async fn plan_update(
    dispatch: &dyn AdminDispatch,
    args: &Value,
) -> Result<(String, Value, Value), ToolError> {
    let args: UpdateArgs =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    let Some((id, current)) = list(dispatch)
        .await?
        .into_iter()
        .find(|(_, fields)| matches(fields, &args.term))
    else {
        return Err(invalid(format!(
            "`{}` is not in the glossary; use glossary.add to define it",
            args.term
        )));
    };
    let held = |key: &str| current.get(key).and_then(Value::as_str).unwrap_or("");
    let next = entry(
        args.new_term.as_deref().unwrap_or(held("term")),
        args.definition.as_deref().unwrap_or(held("definition")),
    )?;
    if next == current {
        return Err(invalid(
            "that leaves the term as it is; there is nothing to change",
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
            let (id, journal) =
                change_term(&*self.dispatch, context.run.0.to_string(), &args).await?;
            Ok(ToolOutput::content(
                json!({ "changed": true, "id": id, "journal": journal }),
            ))
        })
    }
}

/// Changes a term as `glossary.update`'s arguments say, journaled like [`add_term`].
pub(super) async fn change_term(
    dispatch: &dyn AdminDispatch,
    actor: String,
    args: &Value,
) -> Result<(String, Uuid), ToolError> {
    let (id, current, next) = plan_update(dispatch, args).await?;
    let journal = Uuid::now_v7();
    let request = with_note(
        Terms.update(&id, &next),
        records::made_note_for(&Terms, journal, UPDATE, &id, &current, &next),
    );
    send_as(
        dispatch,
        actor,
        request,
        "changing the term",
        "that term is no longer in the glossary",
    )
    .await?;
    Ok((id, journal))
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
    let term = json!({ "type": "string", "description": "The word or phrase being defined" });
    let definition =
        json!({ "type": "string", "description": "A short definition, one or two sentences" });
    Ok(vec![
        Arc::new(Add {
            descriptor: descriptor(
                ADD,
                "Proposes defining a new term in the site's glossary. The owner sees it and must allow it. A term that is already \
                 defined is refused: change it with glossary.update.",
                json!({ "type": "object", "properties": { "term": term, "definition": definition }, "required": ["term", "definition"] }),
            )?,
            dispatch: dispatch.clone(),
        }),
        Arc::new(Update {
            descriptor: descriptor(
                UPDATE,
                "Proposes changing a glossary term: name the term as it is now, and send only what to change (a new definition, or \
                 `new_term` to rename it). The owner sees the change and must allow it.",
                json!({ "type": "object", "properties": { "term": { "type": "string", "description": "The term as it is in the glossary now" }, "new_term": { "type": "string", "description": "A new spelling or name for it" }, "definition": definition }, "required": ["term"] }),
            )?,
            dispatch,
        }),
    ])
}
