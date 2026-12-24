//! The `servers` pack (docs/AGENT-PLAN.md §54): `servers.suggest` puts a tool server (MCP) the assistant found on the list
//! in Settings, once the owner allows it. A suggestion gives the assistant nothing: no tool is mounted and nothing is
//! connected to until the owner looks at what the server offers there and chooses. Undo takes the suggestion off the list,
//! and leaves a server the owner has since connected alone.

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
use super::servers::Words;
use super::undo::Reversal;
use super::writes::{send, with_note};

pub const SUGGEST: &str = "servers.suggest";

const SERVERS: &str = "/api/admin/agent/servers";
const SUGGESTED: &str = "/api/admin/agent/servers/suggested";
const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

/// Suggested servers as the routes address them: by their address.
struct Suggestions;

impl Record for Suggestions {
    fn kind(&self) -> &'static str {
        "server"
    }

    fn fetch<'a>(
        &'a self,
        dispatch: &'a dyn AdminDispatch,
        key: &'a str,
    ) -> BoxFuture<'a, Result<Option<Value>, ToolError>> {
        Box::pin(async move {
            let (status, answer) = dispatch.get(SERVERS.to_owned()).await.map_err(failed)?;
            if !(200..300).contains(&status) {
                return Err(failed(format!(
                    "reading the servers failed with status {status}"
                )));
            }
            Ok(answer
                .as_array()
                .and_then(|servers| servers.iter().find(|server| server["url"] == key))
                .map(|server| {
                    json!({
                        "title": server["title"],
                        "url": server["url"],
                        "note": server["note"],
                        "connected": server["suggested"] == false,
                    })
                }))
        })
    }

    fn create(&self, fields: &Value) -> Request {
        Request {
            verb: WriteVerb::Put,
            uri: SUGGESTED.to_owned(),
            body: Some(json!({
                "title": fields["title"],
                "url": fields["url"],
                "note": fields["note"],
            })),
        }
    }

    fn update(&self, _key: &str, fields: &Value) -> Request {
        self.create(fields)
    }

    fn delete(&self, key: &str) -> Request {
        let query = url::form_urlencoded::Serializer::new(String::new())
            .append_pair("url", key)
            .finish();
        Request {
            verb: WriteVerb::Delete,
            uri: format!("{SUGGESTED}?{query}"),
            body: None,
        }
    }
}

pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
    key: Option<&str>,
) -> Result<Reversal, ToolError> {
    records::reverse_noted(dispatch, &Suggestions, entry, key).await
}

#[derive(Deserialize)]
struct Args {
    title: String,
    url: String,
    note: String,
}

/// The suggestion as it would be kept, or why it cannot be.
async fn plan(dispatch: &dyn AdminDispatch, args: &Value) -> Result<(String, Value), ToolError> {
    let args: Args =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    let words = Words::new(&args.title, &args.url, &args.note)
        .map_err(|error| invalid(error.to_string()))?;
    if words.note.is_empty() {
        return Err(invalid("say in `note` what the owner would use it for"));
    }
    if Suggestions.fetch(dispatch, &words.url).await?.is_some() {
        return Err(invalid(
            "that server is already on the owner's list in Settings, Packs and agents",
        ));
    }
    let next =
        json!({ "title": words.title, "url": words.url, "note": words.note, "connected": false });
    Ok((words.url, next))
}

struct Suggest {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

impl Tool for Suggest {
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
            let (url, next) = plan(&*self.dispatch, &args).await?;
            let entry = Uuid::now_v7();
            let request = with_note(
                Suggestions.create(&next),
                records::made_note_for(&Suggestions, entry, SUGGEST, &url, &Value::Null, &next),
            );
            send(
                &*self.dispatch,
                &context,
                request,
                "suggesting the server",
                "the list of servers could not be found",
            )
            .await?;
            Ok(ToolOutput::content(json!({
                "suggested": true,
                "url": url,
                "next": "It is on the owner's list. You have none of its tools until the owner chooses them there.",
                "journal": entry
            })))
        })
    }
}

/// The pack's tool, ready to register.
pub fn tools(dispatch: Arc<dyn AdminDispatch>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(Suggest {
        descriptor: ToolDescriptor {
            name: ToolName::new(SUGGEST)?,
            description: "Suggests an outside tool server (MCP) the owner could connect, such as one that searches papers. \
                          The owner sees it and must allow it; it then waits on the list in Settings, where the owner chooses \
                          its tools. You get no tool from it by suggesting it. Suggest one only when the owner asks for \
                          something you have no tool for, and only with an address you read on the maker's own page."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "title": { "type": "string", "description": "What the server is called, up to 60 characters" },
                    "url": { "type": "string", "description": "Its address, starting with https://" },
                    "note": { "type": "string", "description": "What the owner would use it for, up to 200 characters" }
                },
                "required": ["title", "url", "note"]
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
    })])
}
