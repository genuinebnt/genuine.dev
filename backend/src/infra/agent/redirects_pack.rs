//! The `redirects` pack (docs/AGENT-PLAN.md §60 batch 2, tier T1): `redirects.set` makes an old address answer with a
//! permanent redirect to a new one, or changes where one points. It needs the owner's yes on the Allow card, goes through the
//! redirects route, and is journaled: undone, a new rule is removed and a changed one points where it did.
//!
//! A rule the app wrote itself when a post was renamed is not the assistant's to overwrite: putting it back would turn it into
//! a manual rule, so those are refused.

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
use crate::domain::{RedirectKind, RedirectRule};

pub const SET: &str = "redirects.set";

const REDIRECTS: &str = "/api/admin/redirects";
const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

/// The rule that is there for `from`, with its kind, or `None`.
pub(super) async fn rule_for(
    dispatch: &dyn AdminDispatch,
    from: &str,
) -> Result<Option<(Value, String)>, ToolError> {
    let (status, answer) = dispatch.get(REDIRECTS.to_owned()).await.map_err(failed)?;
    if !(200..300).contains(&status) {
        return Err(failed(format!(
            "reading the redirects failed with status {status}"
        )));
    }
    Ok(answer
        .as_array()
        .and_then(|rules| {
            rules
                .iter()
                .find(|rule| rule.get("from").and_then(Value::as_str) == Some(from))
        })
        .map(|rule| {
            (
                json!({ "from": rule.get("from"), "to": rule.get("to") }),
                rule.get("kind")
                    .and_then(Value::as_str)
                    .unwrap_or("manual")
                    .to_owned(),
            )
        }))
}

/// Redirects as the route addresses them: by their old path, which never changes.
pub struct Redirects;

impl Record for Redirects {
    fn kind(&self) -> &'static str {
        "redirect"
    }

    fn fetch<'a>(
        &'a self,
        dispatch: &'a dyn AdminDispatch,
        key: &'a str,
    ) -> BoxFuture<'a, Result<Option<Value>, ToolError>> {
        Box::pin(async move { Ok(rule_for(dispatch, key).await?.map(|(fields, _)| fields)) })
    }

    fn create(&self, fields: &Value) -> Request {
        Request {
            verb: WriteVerb::Put,
            uri: REDIRECTS.to_owned(),
            body: Some(json!({ "from": fields.get("from"), "to": fields.get("to") })),
        }
    }

    fn update(&self, _key: &str, fields: &Value) -> Request {
        self.create(fields)
    }

    fn delete(&self, key: &str) -> Request {
        let query = url::form_urlencoded::Serializer::new(String::new())
            .append_pair("from", key)
            .finish();
        Request {
            verb: WriteVerb::Delete,
            uri: format!("{REDIRECTS}?{query}"),
            body: None,
        }
    }

    fn key_in(&self, _answer: &Value) -> Option<String> {
        None
    }
}

pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
) -> Result<Reversal, ToolError> {
    records::reverse(dispatch, &Redirects, entry).await
}

#[derive(Deserialize)]
struct Args {
    from: String,
    to: String,
}

/// The rule as it is now (if any) and as it would be, or why it cannot be set.
async fn plan(
    dispatch: &dyn AdminDispatch,
    args: &Value,
) -> Result<(String, Option<Value>, Value), ToolError> {
    let args: Args =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    let rule = RedirectRule::new(&args.from, &args.to, RedirectKind::Manual)
        .map_err(|error| invalid(error.to_string()))?;
    let next = json!({ "from": rule.from_path, "to": rule.to_path });
    let current = rule_for(dispatch, &rule.from_path).await?;
    match current {
        Some((_, kind)) if kind == "rename" => Err(invalid(format!(
            "`{}` is an automatic redirect from a rename; change it in Settings",
            rule.from_path
        ))),
        Some((fields, _)) if fields == next => Err(invalid(
            "that redirect is already set; there is nothing to change",
        )),
        Some((fields, _)) => Ok((rule.from_path, Some(fields), next)),
        None => Ok((rule.from_path, None, next)),
    }
}

struct Set {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

impl Tool for Set {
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
            let (from, current, next) = plan(&*self.dispatch, &args).await?;
            let request = Redirects.create(&next);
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
                400 | 409 | 422 => {
                    return Err(invalid(format!(
                        "the redirects refused it: {}",
                        super::admin_pack::fit(answer, 300)
                    )));
                }
                _ => {
                    return Err(failed(format!(
                        "setting the redirect failed with status {status}"
                    )));
                }
            }
            let entry = records::journaled(
                &self.pool,
                &context,
                SET,
                &Redirects,
                &from,
                current.unwrap_or(Value::Null),
                next,
            )
            .await;
            Ok(ToolOutput::content(
                json!({ "set": true, "from": from, "journal": entry }),
            ))
        })
    }
}

/// The pack's tool, ready to register.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(Set {
        descriptor: ToolDescriptor {
            name: ToolName::new(SET)?,
            description: "Proposes a permanent redirect from an old site path to a new one (or changes where an existing one \
                          points). The owner sees it and must allow it. Paths start with a single `/`, with no query or spaces; a \
                          redirect that would loop is refused."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "from": { "type": "string", "description": "The old path, such as /writing/old-title" },
                    "to": { "type": "string", "description": "The path it should lead to" }
                },
                "required": ["from", "to"]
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
