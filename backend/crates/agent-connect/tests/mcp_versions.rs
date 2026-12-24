#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic, missing_docs)]
//! The MCP client against a server of the current version, which refuses whatever does not keep to it.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use agent_connect::{Condition, Connectors, Options, Secrets};
use agent_domain::{
    AuthDecl, ConnectorDecl, ConnectorKind, Dispatch, PinnedTool, Request, Target, Verb,
    schema_sha256,
};
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::routing::post;
use axum::{Json, Router};
use serde_json::{Value, json};

const CURRENT: &str = "2026-07-28";

/// What the server is made to do, changed by a test as it goes.
struct Server {
    schema: Value,
    /// Every method it was asked, in order.
    asked: Vec<String>,
    /// The result of a call.
    answer: Value,
}

type Shared = Arc<Mutex<Server>>;

fn refuse(status: StatusCode, id: &Value, code: i64, message: &str) -> (StatusCode, Json<Value>) {
    let error = json!({ "code": code, "message": message, "data": { "supported": [CURRENT] } });
    (
        status,
        Json(json!({ "jsonrpc": "2.0", "id": id, "error": error })),
    )
}

async fn current_server(
    State(server): State<Shared>,
    headers: HeaderMap,
    Json(message): Json<Value>,
) -> (StatusCode, Json<Value>) {
    let mut server = server.lock().expect("lock");
    let header = |name: &str| headers.get(name).and_then(|value| value.to_str().ok());
    let (id, params) = (&message["id"], &message["params"]);
    let method = message["method"].as_str().unwrap_or_default();
    server.asked.push(method.to_owned());
    let meta = &params["_meta"];
    if header("mcp-protocol-version") != Some(CURRENT)
        || meta["io.modelcontextprotocol/protocolVersion"] != CURRENT
    {
        return refuse(StatusCode::BAD_REQUEST, id, -32022, "Unsupported version");
    }
    if !meta["io.modelcontextprotocol/clientCapabilities"].is_object() {
        return refuse(
            StatusCode::BAD_REQUEST,
            id,
            -32602,
            "clientCapabilities is missing",
        );
    }
    let region = params["arguments"]["region"].as_str();
    let wants_region = server.schema["properties"]["region"]["x-mcp-header"].is_string();
    let mirrored = header("mcp-method") == Some(method)
        && header("mcp-name") == params["name"].as_str()
        && (!wants_region || header("mcp-param-region") == region)
        && header("mcp-session-id").is_none();
    if !mirrored {
        return refuse(StatusCode::BAD_REQUEST, id, -32020, "Header mismatch");
    }
    let result = match method {
        "server/discover" => json!({
            "resultType": "complete",
            "supportedVersions": [CURRENT],
            "capabilities": { "tools": {} },
            "_meta": { "io.modelcontextprotocol/serverInfo": { "name": "papers", "title": "Papers" } }
        }),
        "tools/list" => json!({ "resultType": "complete", "tools": [
            { "name": "lookup", "inputSchema": server.schema },
            { "name": "broken", "inputSchema": { "properties": { "a": { "type": "number", "x-mcp-header": "A" } } } }
        ] }),
        "tools/call" => server.answer.clone(),
        _ => return refuse(StatusCode::NOT_FOUND, id, -32601, "Method not found"),
    };
    (
        StatusCode::OK,
        Json(json!({ "jsonrpc": "2.0", "id": id, "result": result })),
    )
}

fn plain_schema() -> Value {
    json!({ "type": "object", "properties": { "region": { "type": "string" } } })
}

fn marked_schema() -> Value {
    json!({ "type": "object", "properties": { "region": { "type": "string", "x-mcp-header": "Region" } } })
}

/// A server of the current version and a client that has these schemas pinned for `lookup`.
async fn connected(schema: Value, pin: &Value) -> (Shared, Connectors, ConnectorDecl) {
    let server = Arc::new(Mutex::new(Server {
        schema,
        asked: Vec::new(),
        answer: json!({ "resultType": "complete", "content": [{ "type": "text", "text": "found" }] }),
    }));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .expect("bind");
    let address = listener.local_addr().expect("address");
    let app = Router::new()
        .route("/", post(current_server))
        .with_state(server.clone());
    tokio::spawn(async move { axum::serve(listener, app).await });
    let decl = ConnectorDecl {
        name: "api".into(),
        kind: ConnectorKind::Mcp,
        url: format!("http://{address}"),
        auth: AuthDecl::None,
        audiences: vec!["admin".into()],
        allow_paths: Vec::new(),
        pinned_tools: vec![PinnedTool {
            name: "lookup".into(),
            schema_sha256: schema_sha256(pin),
        }],
        timeout_ms: Some(2_000),
        max_response_bytes: Some(4_096),
        max_concurrent: None,
        per_minute: Some(100),
    };
    let options = Options {
        allow_plain_http: true,
        may_reach: |_| true,
    };
    let clients =
        Connectors::new(Arc::new(Secrets::new(BTreeMap::new())), options).expect("clients");
    clients.mount("notes", std::slice::from_ref(&decl));
    (server, clients, decl)
}

fn lookup() -> Request {
    Request {
        audience: "admin".into(),
        target: Target::Mcp {
            domain: "notes".into(),
            connector: "api".into(),
            tool: "lookup".into(),
        },
        verb: Verb::Write,
        path: String::new(),
        query: Vec::new(),
        body: Some(json!({ "region": "us-west1" })),
        once: Some("5e0c".into()),
    }
}

fn asked(server: &Shared) -> Vec<String> {
    server.lock().expect("lock").asked.clone()
}

#[tokio::test]
async fn a_server_of_the_current_version_is_used_without_a_handshake() {
    let (server, clients, decl) = connected(marked_schema(), &marked_schema()).await;
    for _ in 0..2 {
        let answer = clients.send(lookup()).await.expect("answers");
        assert_eq!(
            (answer.status, &answer.body[0]["text"]),
            (200, &json!("found"))
        );
    }
    assert_eq!(
        asked(&server),
        ["server/discover", "tools/list", "tools/call", "tools/call"],
        "asked for its version once"
    );
    let offer = clients.look(&decl.url, None).await.expect("looked at");
    assert_eq!(offer.server.as_deref(), Some("Papers"));
    let names: Vec<_> = offer.tools.iter().map(|tool| tool.name.as_str()).collect();
    assert_eq!(
        names,
        ["lookup"],
        "a tool with a mark nobody can send is left out"
    );
}

#[tokio::test]
async fn a_server_that_asks_back_has_not_answered() {
    let (server, clients, _) = connected(plain_schema(), &plain_schema()).await;
    server.lock().expect("lock").answer = json!({
        "resultType": "input_required",
        "content": [{ "type": "text", "text": "half of it" }],
        "inputRequests": [{ "method": "elicitation/create" }]
    });
    let refused = clients.send(lookup()).await.expect_err("not an answer");
    assert!(refused.contains("did not finish"), "{refused}");
    assert!(!refused.contains("half of it"));
}

#[tokio::test]
async fn a_tool_that_changed_under_a_connection_is_read_again_and_stays_off() {
    let (server, clients, _) = connected(plain_schema(), &plain_schema()).await;
    clients.send(lookup()).await.expect("answers");
    server.lock().expect("lock").schema = marked_schema();
    let refused = clients.send(lookup()).await.expect_err("changed");
    assert!(
        refused.contains("not the one the owner approved"),
        "{refused}"
    );
    let calls = asked(&server);
    let calls = calls.iter().filter(|method| *method == "tools/call");
    assert_eq!(calls.count(), 2, "the changed tool was not called again");
    assert_eq!(clients.changes().len(), 1);
    assert!(matches!(
        clients.conditions()[0].2,
        Condition::Changed(ref tools) if tools == &["lookup"]
    ));
}
