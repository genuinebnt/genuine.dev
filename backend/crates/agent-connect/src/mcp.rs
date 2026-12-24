//! An MCP server a contract declared, reached over streamable HTTP (JSON-RPC in the body of a request).
//!
//! The first call connects: find out which version the server speaks ([`wire`]), then list its tools and compare each pinned
//! tool's schema with the pin. A tool whose schema no longer matches is switched off until the owner approves the new hash; a
//! tool the server offers that no pin names does not exist here. Calls then go out one request each.

mod wire;

use std::collections::{BTreeMap, BTreeSet};
use std::sync::atomic::{AtomicU64, Ordering};

use agent_domain::{ConnectorDecl, PinnedTool, Request, Response, schema_sha256};
use reqwest::header::CONTENT_TYPE;
use serde_json::{Value, json};
use tokio::sync::Mutex;

use crate::{Common, describe_sent, read_capped};
use wire::{CALL, Era, Failure, Greeting, Heard, Mirrored, ONCE};

const LIST_PAGES: usize = 10;

pub(crate) struct Mcp {
    common: Common,
    pinned: Vec<PinnedTool>,
    next_id: AtomicU64,
    connection: Mutex<Option<Connection>>,
    /// Schemas the owner approved after a server changed them, as tool name to the hash approved. Only that exact hash is
    /// trusted: a further change refuses the tool again.
    approved_changes: std::sync::Mutex<BTreeMap<String, String>>,
}

/// A pinned tool the server offers differently now.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ToolChange {
    /// The tool's name.
    pub tool: String,
    /// The hash of the schema the server offers now; `None` when it no longer offers the tool.
    pub offered_sha256: Option<String>,
}

/// A tool an MCP server offers, as it describes itself. The words are the server's own.
#[derive(Debug, Clone, PartialEq)]
pub struct Offered {
    /// Its name on the server.
    pub name: String,
    /// What the server says it does.
    pub description: String,
    /// The JSON Schema of its arguments.
    pub input_schema: Value,
    /// The server says it changes nothing. A hint, not a promise.
    pub reads_only: bool,
}

/// What a server answered when it was looked at.
#[derive(Debug, Clone, PartialEq)]
pub struct Offer {
    /// The name it gives itself.
    pub server: Option<String>,
    /// Its tools, in its own order.
    pub tools: Vec<Offered>,
}

#[derive(Clone)]
struct Connection {
    era: Era,
    /// The arguments each tool wants repeated in headers, for the tools that want any.
    mirrored: BTreeMap<String, Vec<Mirrored>>,
    /// The pinned tools whose schema the server still offers unchanged.
    approved: BTreeSet<String>,
    /// The pinned tools the server offers with a different schema (its hash) or no longer offers (`None`).
    refused: BTreeMap<String, Option<String>>,
}

impl Mcp {
    pub(crate) fn new(common: Common, decl: &ConnectorDecl) -> Self {
        Self {
            common,
            pinned: decl.pinned_tools.clone(),
            next_id: AtomicU64::new(1),
            connection: Mutex::new(None),
            approved_changes: std::sync::Mutex::new(BTreeMap::new()),
        }
    }

    /// Loads the approvals the owner made earlier (at start-up).
    pub(crate) fn restore(&self, approvals: impl IntoIterator<Item = (String, String)>) {
        if let Ok(mut held) = self.approved_changes.lock() {
            held.extend(approvals);
        }
    }

    /// The pinned tools the last connection found changed, with the hash of what the server offers now.
    pub(crate) fn changes(&self) -> Vec<ToolChange> {
        match self.connection.try_lock().as_deref() {
            Ok(Some(connection)) => connection
                .refused
                .iter()
                .map(|(tool, offered)| ToolChange {
                    tool: tool.clone(),
                    offered_sha256: offered.clone(),
                })
                .collect(),
            _ => Vec::new(),
        }
    }

    /// The owner approves the schema the server offers for `tool` now. It must be the very hash the last connection saw, so an
    /// approval given to a screen that is out of date cannot bless a schema nobody looked at. Takes effect at once.
    pub(crate) async fn approve(&self, tool: &str, schema_sha256: &str) -> Result<(), String> {
        let mut guard = self.connection.lock().await;
        let connection = guard.as_mut().ok_or_else(|| {
            "the server has not been reached yet, so there is nothing to approve".to_owned()
        })?;
        match connection.refused.get(tool) {
            Some(Some(offered)) if offered == schema_sha256 => {}
            Some(Some(_)) => {
                return Err("the server offers another schema now; look at it again".to_owned());
            }
            Some(None) => return Err("the server no longer offers that tool".to_owned()),
            None => return Err("that tool is not waiting for approval".to_owned()),
        }
        connection.refused.remove(tool);
        connection.approved.insert(tool.to_owned());
        self.approved_changes
            .lock()
            .map_err(|_| "the approvals could not be recorded".to_owned())?
            .insert(tool.to_owned(), schema_sha256.to_owned());
        Ok(())
    }

    /// What the last connection found. A connection being made right now counts as not tried, so the screen never waits.
    pub(crate) fn condition(&self) -> crate::Condition {
        match self.connection.try_lock().as_deref() {
            Ok(Some(connection)) if !connection.refused.is_empty() => {
                crate::Condition::Changed(connection.refused.keys().cloned().collect())
            }
            Ok(Some(_)) => crate::Condition::Ready,
            _ => crate::Condition::NotTried,
        }
    }

    pub(crate) async fn call(
        &self,
        client: &reqwest::Client,
        tool: &str,
        request: Request,
    ) -> Result<Response, String> {
        self.common.admit(&request)?;
        if !self.pinned.iter().any(|pinned| pinned.name == tool) {
            return Err(format!(
                "`{tool}` is not a tool connector `{}` accepts",
                self.common.name
            ));
        }
        let _slot = self.common.gate.enter(self.common.timeout).await?;
        let mut connection = self.connected(client).await?;
        if !connection.approved.contains(tool) {
            return Err(not_approved(tool));
        }
        let params = wire::call_params(tool, request);
        let answer = match self.call_tool(client, &connection, &params).await {
            // The server restarted, was updated or changed the tool: connect again once. If the tool did change, it is off now.
            Err(Failure::Stale(_)) => {
                *self.connection.lock().await = None;
                connection = self.connected(client).await?;
                if !connection.approved.contains(tool) {
                    return Err(not_approved(tool));
                }
                self.call_tool(client, &connection, &params).await
            }
            other => other,
        }
        .map_err(Failure::text)?;
        let failed = answer["isError"].as_bool().unwrap_or(false);
        let body = answer
            .get("structuredContent")
            .cloned()
            .or_else(|| answer.get("content").cloned())
            .unwrap_or(Value::Null);
        Ok(Response {
            status: if failed { 422 } else { 200 },
            body,
        })
    }

    /// The live connection, made on first use. Held while connecting so two first calls make one session.
    async fn connected(&self, client: &reqwest::Client) -> Result<Connection, String> {
        let mut guard = self.connection.lock().await;
        if let Some(connection) = guard.as_ref() {
            return Ok(connection.clone());
        }
        let (mut connection, offer) = self.open(client).await?;
        let owner_approved = self
            .approved_changes
            .lock()
            .map(|held| held.clone())
            .unwrap_or_default();
        for pinned in &self.pinned {
            let schema = offer
                .tools
                .iter()
                .find(|tool| tool.name == pinned.name)
                .map(|tool| &tool.input_schema);
            let hash = schema.map(schema_sha256);
            let approved = schema.is_some_and(|schema| pinned.approves(schema))
                || hash
                    .as_ref()
                    .is_some_and(|hash| owner_approved.get(&pinned.name) == Some(hash));
            if approved {
                connection.approved.insert(pinned.name.clone());
            } else {
                connection.refused.insert(pinned.name.clone(), hash);
            }
        }
        *guard = Some(connection.clone());
        Ok(connection)
    }

    /// Everything the server offers, pinned or not.
    pub(crate) async fn look(&self, client: &reqwest::Client) -> Result<Offer, String> {
        self.open(client).await.map(|(_, offer)| offer)
    }

    /// How to speak to the server, and what it says it offers.
    async fn open(&self, client: &reqwest::Client) -> Result<(Connection, Offer), String> {
        let (era, server) = self.greet(client).await.map_err(Failure::text)?;
        let mut tools = Vec::new();
        let mut cursor: Option<String> = None;
        for _ in 0..LIST_PAGES {
            let params = cursor
                .as_ref()
                .map_or_else(|| json!({}), |c| json!({ "cursor": c }));
            let page = self
                .rpc(client, &era, "tools/list", params, &[])
                .await
                .map_err(Failure::text)?;
            tools.extend(
                page["tools"]
                    .as_array()
                    .map(Vec::as_slice)
                    .unwrap_or_default()
                    .iter()
                    .filter_map(offered),
            );
            cursor = page["nextCursor"].as_str().map(str::to_owned);
            if cursor.is_none() {
                break;
            }
        }
        let mut mirrored = BTreeMap::new();
        // A tool that marks an argument no header can carry may not be used at all (the specification says to leave it out).
        if matches!(era, Era::PerRequest) {
            tools.retain(|tool| {
                let marks = wire::mirrored(&tool.input_schema);
                let usable = marks.is_some();
                if let Some(marks) = marks.filter(|marks| !marks.is_empty()) {
                    mirrored.insert(tool.name.clone(), marks);
                }
                usable
            });
        }
        let connection = Connection {
            era,
            mirrored,
            approved: BTreeSet::new(),
            refused: BTreeMap::new(),
        };
        Ok((connection, Offer { server, tools }))
    }

    /// Finds out which version the server speaks, shaking hands with one that wants it. Also its name for itself.
    async fn greet(&self, client: &reqwest::Client) -> Result<(Era, Option<String>), Failure> {
        let asked = self
            .send(
                client,
                &Era::PerRequest,
                Some(self.id()),
                "server/discover",
                json!({}),
                &[],
            )
            .await?;
        if let Greeting::Current(name) = asked.greeting()? {
            return Ok((Era::PerRequest, name));
        }
        let (agreed, name) = self
            .send(
                client,
                &Era::Handshake(None),
                Some(self.id()),
                "initialize",
                wire::hello(),
                &[],
            )
            .await?
            .agreed()?;
        let era = Era::Handshake(Some(agreed));
        let heard = self
            .send(
                client,
                &era,
                None,
                "notifications/initialized",
                json!({}),
                &[],
            )
            .await?;
        if !heard.status.is_success() {
            return Err(Failure::Other(format!(
                "the server answered {}",
                heard.status
            )));
        }
        Ok((era, name))
    }

    fn id(&self) -> u64 {
        self.next_id.fetch_add(1, Ordering::Relaxed)
    }

    /// One call of a tool, whose name is in `params`.
    async fn call_tool(
        &self,
        client: &reqwest::Client,
        connection: &Connection,
        params: &Value,
    ) -> Result<Value, Failure> {
        let tool = params["name"].as_str().unwrap_or_default();
        let mirrored = connection.mirrored.get(tool).map_or(&[][..], Vec::as_slice);
        self.rpc(client, &connection.era, CALL, params.clone(), mirrored)
            .await
    }

    /// One request that expects a result, returned as the `result` object.
    async fn rpc(
        &self,
        client: &reqwest::Client,
        era: &Era,
        method: &str,
        params: Value,
        mirrored: &[Mirrored],
    ) -> Result<Value, Failure> {
        self.send(client, era, Some(self.id()), method, params, mirrored)
            .await?
            .result(era)
    }

    /// One JSON-RPC message. With an `id` it waits for the matching answer; without one it is a notification.
    async fn send(
        &self,
        client: &reqwest::Client,
        era: &Era,
        id: Option<u64>,
        method: &str,
        params: Value,
        mirrored: &[Mirrored],
    ) -> Result<Heard, Failure> {
        let params = era.params(params);
        let mut message = json!({ "jsonrpc": "2.0", "method": method, "params": &params });
        if let Some(id) = id {
            message["id"] = json!(id);
        }
        let mut headers = era.headers(method, &params, mirrored);
        let calls = (method == CALL).then(|| params["name"].as_str()).flatten();
        if let Some((name, value)) = self.common.credential(calls).map_err(Failure::Other)? {
            headers.insert(name, value);
        }
        let response = client
            .request(reqwest::Method::POST, &self.common.base)
            .timeout(self.common.timeout)
            .headers(headers)
            .body(message.to_string())
            .send()
            .await
            .map_err(|e| Failure::Other(describe_sent(&e, params["_meta"][ONCE].as_str())))?;
        let status = response.status();
        let session = response.headers().get(wire::SESSION).cloned();
        let event_stream = response
            .headers()
            .get(CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .is_some_and(|kind| kind.starts_with("text/event-stream"));
        let bytes = read_capped(response, self.common.max_bytes)
            .await
            .map_err(Failure::Other)?;
        Ok(Heard {
            status,
            session,
            message: id.and_then(|id| reply_with_id(&bytes, event_stream, id)),
        })
    }
}

fn not_approved(tool: &str) -> String {
    format!(
        "the server's schema for `{tool}` is not the one the owner approved, or the server no longer offers it; \
         it stays off until the owner approves the new schema or the pin in the contract is updated"
    )
}

fn offered(tool: &Value) -> Option<Offered> {
    Some(Offered {
        name: tool["name"].as_str()?.to_owned(),
        description: tool["description"].as_str().unwrap_or_default().to_owned(),
        input_schema: tool["inputSchema"].clone(),
        reads_only: tool["annotations"]["readOnlyHint"]
            .as_bool()
            .unwrap_or(false),
    })
}

/// The JSON-RPC message answering `id`, from a plain JSON body or from an event stream's `data:` lines. An error with no id
/// is about the one request that was sent: the server could not read which one it was.
fn reply_with_id(bytes: &[u8], event_stream: bool, id: u64) -> Option<Value> {
    let text = String::from_utf8_lossy(bytes);
    let mut candidates: Vec<Value> = Vec::new();
    if event_stream {
        let mut data = String::new();
        for line in text.lines().chain(std::iter::once("")) {
            if let Some(rest) = line.strip_prefix("data:") {
                data.push_str(rest.trim_start());
            } else if line.is_empty() && !data.is_empty() {
                candidates.extend(serde_json::from_str(&data).ok());
                data.clear();
            }
        }
    } else {
        candidates.extend(serde_json::from_str(&text).ok());
    }
    candidates
        .into_iter()
        .flat_map(|value| match value {
            Value::Array(batch) => batch,
            single => vec![single],
        })
        .find(|message| {
            message["id"] == json!(id) || (message["id"].is_null() && message["error"].is_object())
        })
}
