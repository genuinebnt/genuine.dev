//! The `glossary` pack (docs/AGENT-PLAN.md §60 batch 2, tier T1): `glossary.add` defines a term and `glossary.update` changes
//! one. Both need the owner's yes on the Allow card, use the glossary's own routes, and are journaled so the What changed
//! list can take them back (an added term is removed again, an updated one is put back as it was).

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;

use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::{failed, invalid};
use super::journal;
use super::records::{self, Record, Request};
use super::undo::Reversal;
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

    /// The add route answers with the new id as a bare JSON string.
    fn key_in(&self, answer: &Value) -> Option<String> {
        answer.as_str().map(str::to_owned)
    }
}

pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
) -> Result<Reversal, ToolError> {
    records::reverse(dispatch, &Terms, entry).await
}

fn refused(answer: Value) -> ToolError {
    invalid(format!(
        "the glossary refused it: {}",
        super::admin_pack::fit(answer, 300)
    ))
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
    pool: PgPool,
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
            let fields = entry(&args.term, &args.definition)?;
            ensure_new(&*self.dispatch, &args.term).await?;
            let request = Terms.create(&fields);
            let (status, answer) = self
                .dispatch
                .write(
                    request.verb,
                    request.uri,
                    request.body,
                    context.run.0.to_string(),
                )
                .await
                .map_err(failed)?;
            match status {
                200..=299 => {}
                400 | 409 | 422 => return Err(refused(answer)),
                _ => {
                    return Err(failed(format!(
                        "adding the term failed with status {status}"
                    )));
                }
            }
            let id = Terms
                .key_in(&answer)
                .ok_or_else(|| failed("the glossary answered without the term's id"))?;
            let entry =
                records::journaled(&self.pool, &context, ADD, &Terms, &id, Value::Null, fields)
                    .await;
            Ok(ToolOutput::content(
                json!({ "added": true, "id": id, "journal": entry }),
            ))
        })
    }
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
    pool: PgPool,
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
            let (id, current, next) = plan_update(&*self.dispatch, &args).await?;
            let request = Terms.update(&id, &next);
            let (status, answer) = self
                .dispatch
                .write(
                    request.verb,
                    request.uri,
                    request.body,
                    context.run.0.to_string(),
                )
                .await
                .map_err(failed)?;
            match status {
                200..=299 => {}
                404 => return Err(invalid("that term is no longer in the glossary")),
                400 | 409 | 422 => return Err(refused(answer)),
                _ => {
                    return Err(failed(format!(
                        "changing the term failed with status {status}"
                    )));
                }
            }
            let entry =
                records::journaled(&self.pool, &context, UPDATE, &Terms, &id, current, next).await;
            Ok(ToolOutput::content(
                json!({ "changed": true, "id": id, "journal": entry }),
            ))
        })
    }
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
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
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
            pool: pool.clone(),
        }),
        Arc::new(Update {
            descriptor: descriptor(
                UPDATE,
                "Proposes changing a glossary term: name the term as it is now, and send only what to change (a new definition, or \
                 `new_term` to rename it). The owner sees the change and must allow it.",
                json!({ "type": "object", "properties": { "term": { "type": "string", "description": "The term as it is in the glossary now" }, "new_term": { "type": "string", "description": "A new spelling or name for it" }, "definition": definition }, "required": ["term"] }),
            )?,
            dispatch,
            pool,
        }),
    ])
}
