//! An MCP server a contract declared, reached over streamable HTTP (JSON-RPC in the body of a request).
//!
//! The first call connects: initialize, then list the server's tools and compare each pinned tool's schema with the pin.
//! A tool whose schema no longer matches is switched off until the owner approves the new hash; a tool the server offers
//! that no pin names does not exist here. Calls then go out one request each.

use std::collections::BTreeSet;
use std::sync::atomic::{AtomicU64, Ordering};

use agent_domain::{ConnectorDecl, PinnedTool, Request, Response};
use reqwest::header::{ACCEPT, CONTENT_TYPE, HeaderMap, HeaderName, HeaderValue};
use serde_json::{Value, json};
use tokio::sync::Mutex;

use crate::{Common, describe, read_capped};

const PROTOCOL: &str = "2025-03-26";
const SESSION: &str = "mcp-session-id";
const LIST_PAGES: usize = 10;

pub(crate) struct Mcp {
    common: Common,
    pinned: Vec<PinnedTool>,
    next_id: AtomicU64,
    connection: Mutex<Option<Connection>>,
}

#[derive(Clone)]
struct Connection {
    session: Option<HeaderValue>,
    /// The pinned tools whose schema the server still offers unchanged.
    approved: BTreeSet<String>,
    /// The pinned tools the server offers with a different schema, or no longer offers.
    refused: BTreeSet<String>,
}

impl Mcp {
    pub(crate) fn new(common: Common, decl: &ConnectorDecl) -> Self {
        Self {
            common,
            pinned: decl.pinned_tools.clone(),
            next_id: AtomicU64::new(1),
            connection: Mutex::new(None),
        }
    }

    /// What the last connection found. A connection being made right now counts as not tried, so the screen never waits.
    pub(crate) fn condition(&self) -> crate::Condition {
        match self.connection.try_lock().as_deref() {
            Ok(Some(connection)) if !connection.refused.is_empty() => {
                crate::Condition::Changed(connection.refused.iter().cloned().collect())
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
            return Err(format!(
                "the server's schema for `{tool}` is not the one the owner approved, or the server no longer offers it; \
                 it stays off until the pin in the contract is updated"
            ));
        }
        let arguments = request.body.unwrap_or_else(|| json!({}));
        let params = json!({ "name": tool, "arguments": arguments });
        let answer = match self
            .rpc(client, &connection, "tools/call", params.clone())
            .await
        {
            // The server forgot the session (it restarted): connect again once.
            Err(Failure::SessionGone) => {
                *self.connection.lock().await = None;
                connection = self.connected(client).await?;
                self.rpc(client, &connection, "tools/call", params).await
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
        let mut connection = Connection {
            session: None,
            approved: BTreeSet::new(),
            refused: BTreeSet::new(),
        };
        let init = json!({
            "protocolVersion": PROTOCOL,
            "capabilities": {},
            "clientInfo": { "name": "agent-connect", "version": "0.1" }
        });
        let (_, session) = self
            .send(client, &connection, Some(self.id()), "initialize", init)
            .await
            .map_err(Failure::text)?;
        connection.session = session;
        self.send(
            client,
            &connection,
            None,
            "notifications/initialized",
            json!({}),
        )
        .await
        .map_err(Failure::text)?;
        let mut offered: Vec<(String, Value)> = Vec::new();
        let mut cursor: Option<String> = None;
        for _ in 0..LIST_PAGES {
            let params = cursor
                .as_ref()
                .map_or_else(|| json!({}), |c| json!({ "cursor": c }));
            let page = self
                .rpc(client, &connection, "tools/list", params)
                .await
                .map_err(Failure::text)?;
            for tool in page["tools"]
                .as_array()
                .map(Vec::as_slice)
                .unwrap_or_default()
            {
                if let Some(name) = tool["name"].as_str() {
                    offered.push((name.to_owned(), tool["inputSchema"].clone()));
                }
            }
            cursor = page["nextCursor"].as_str().map(str::to_owned);
            if cursor.is_none() {
                break;
            }
        }
        for pinned in &self.pinned {
            let approved = offered
                .iter()
                .any(|(name, schema)| *name == pinned.name && pinned.approves(schema));
            if approved {
                connection.approved.insert(pinned.name.clone());
            } else {
                connection.refused.insert(pinned.name.clone());
            }
        }
        *guard = Some(connection.clone());
        Ok(connection)
    }

    fn id(&self) -> u64 {
        self.next_id.fetch_add(1, Ordering::Relaxed)
    }

    /// One request that expects a result, returned as the `result` object.
    async fn rpc(
        &self,
        client: &reqwest::Client,
        connection: &Connection,
        method: &str,
        params: Value,
    ) -> Result<Value, Failure> {
        self.send(client, connection, Some(self.id()), method, params)
            .await
            .map(|(result, _)| result)
    }

    /// One JSON-RPC message. With an `id` it waits for the matching answer; without one it is a notification.
    async fn send(
        &self,
        client: &reqwest::Client,
        connection: &Connection,
        id: Option<u64>,
        method: &str,
        params: Value,
    ) -> Result<(Value, Option<HeaderValue>), Failure> {
        let mut message = json!({ "jsonrpc": "2.0", "method": method, "params": params });
        if let Some(id) = id {
            message["id"] = json!(id);
        }
        let mut headers = HeaderMap::new();
        headers.insert(
            ACCEPT,
            HeaderValue::from_static("application/json, text/event-stream"),
        );
        headers.insert(CONTENT_TYPE, HeaderValue::from_static("application/json"));
        if let Some(session) = &connection.session {
            headers.insert(HeaderName::from_static(SESSION), session.clone());
            headers.insert(
                HeaderName::from_static("mcp-protocol-version"),
                HeaderValue::from_static(PROTOCOL),
            );
        }
        if let Some((name, value)) = &self.common.auth {
            headers.insert(name.clone(), value.clone());
        }
        let response = client
            .request(reqwest::Method::POST, &self.common.base)
            .timeout(self.common.timeout)
            .headers(headers)
            .body(message.to_string())
            .send()
            .await
            .map_err(|e| Failure::Other(describe(&e)))?;
        let status = response.status();
        if status == reqwest::StatusCode::NOT_FOUND && connection.session.is_some() {
            return Err(Failure::SessionGone);
        }
        let session = response.headers().get(SESSION).cloned();
        let event_stream = response
            .headers()
            .get(CONTENT_TYPE)
            .and_then(|v| v.to_str().ok())
            .is_some_and(|kind| kind.starts_with("text/event-stream"));
        let bytes = read_capped(response, self.common.max_bytes)
            .await
            .map_err(Failure::Other)?;
        if !status.is_success() {
            return Err(Failure::Other(format!("the server answered {status}")));
        }
        let Some(id) = id else {
            return Ok((Value::Null, session));
        };
        let reply = reply_with_id(&bytes, event_stream, id)
            .ok_or_else(|| Failure::Other("the server sent no answer to the request".to_owned()))?;
        if let Some(error) = reply.get("error") {
            let said = error["message"].as_str().unwrap_or("an error");
            return Err(Failure::Other(format!("the server refused: {said}")));
        }
        Ok((reply["result"].clone(), session))
    }
}

enum Failure {
    SessionGone,
    Other(String),
}

impl Failure {
    fn text(self) -> String {
        match self {
            Self::SessionGone => "the server closed the session".to_owned(),
            Self::Other(text) => text,
        }
    }
}

/// The JSON-RPC message answering `id`, from a plain JSON body or from an event stream's `data:` lines.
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
        .find(|message| message["id"] == json!(id))
}
