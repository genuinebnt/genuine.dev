//! The MCP server (docs/AGENT-PLAN.md §36, P5): an outside client such as Claude Desktop lists and reads the owner's documents
//! and leaves proposed changes in the inbox. It speaks JSON-RPC 2.0 over one HTTP endpoint (MCP's "streamable HTTP", answered
//! with plain JSON). It never changes a document: a proposal waits for the owner like any other.

use serde_json::{Value, json};
use sqlx::PgPool;

use super::admin_ops::safe_segment;
use super::admin_pack::AdminDispatch;
use super::mcp_tokens::Scope;
use super::proposals::{self, LeaveError, ReplaceText, Source};

const LATEST_PROTOCOL: &str = "2025-06-18";
const SUPPORTED_PROTOCOLS: [&str; 3] = ["2025-06-18", "2025-03-26", "2024-11-05"];

/// The most a document read returns, in bytes, so a very long post cannot fill the client's window.
const READ_CAP_BYTES: usize = 60_000;
const SEARCH_LIMIT: usize = 20;

const INSTRUCTIONS: &str = "The owner's blog. Find a document with search_documents, read it with read_document, and \
suggest one change with propose_replace_text. Nothing is changed: each suggestion waits in the owner's inbox until they accept it. \
Copy the passage to replace exactly, character for character.";

const SEARCH: &str = "search_documents";
const READ: &str = "read_document";
const PROPOSE: &str = "propose_replace_text";

fn tool_list(scope: Scope) -> Vec<Value> {
    let mut tools = vec![
        json!({
            "name": SEARCH,
            "description": "Finds documents (posts, drafts, pages) whose title or address contains the words; at most 20, newest first.",
            "inputSchema": { "type": "object", "properties": { "query": { "type": "string", "description": "Words from the title or address; leave out to list the newest" } } },
            "annotations": { "readOnlyHint": true }
        }),
        json!({
            "name": READ,
            "description": "Reads one document's title, status and Markdown.",
            "inputSchema": { "type": "object", "properties": { "slug": { "type": "string", "description": "The document's address" } }, "required": ["slug"] },
            "annotations": { "readOnlyHint": true }
        }),
    ];
    if scope == Scope::Propose {
        tools.push(json!({
            "name": PROPOSE,
            "description": "Suggests changing one passage of a document. The passage must appear exactly once. The owner sees the change in their inbox and decides; nothing is applied by this call.",
            "inputSchema": { "type": "object", "properties": {
                "slug": { "type": "string" },
                "quote": { "type": "string", "description": "The words to replace, copied exactly" },
                "replacement": { "type": "string" },
                "why": { "type": "string", "description": "One line for the owner on why" }
            }, "required": ["slug", "quote", "replacement"] },
            "annotations": { "readOnlyHint": false, "destructiveHint": false }
        }));
    }
    tools
}

fn reply(id: &Value, result: Value) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "result": result })
}

fn failure(id: &Value, code: i32, message: &str) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } })
}

fn text_result(text: impl Into<String>, is_error: bool) -> Value {
    json!({ "content": [{ "type": "text", "text": text.into() }], "isError": is_error })
}

/// Answers one JSON-RPC message. `None` for a notification, which has no answer.
pub async fn handle(
    pool: &PgPool,
    dispatch: &dyn AdminDispatch,
    scope: Scope,
    message: &Value,
) -> Option<Value> {
    let id = message.get("id")?;
    let Some(method) = message.get("method").and_then(Value::as_str) else {
        return Some(failure(id, -32600, "not a request"));
    };
    let params = message.get("params").cloned().unwrap_or(Value::Null);
    Some(match method {
        "initialize" => {
            let asked = params.get("protocolVersion").and_then(Value::as_str);
            let version = asked
                .filter(|version| SUPPORTED_PROTOCOLS.contains(version))
                .unwrap_or(LATEST_PROTOCOL);
            reply(
                id,
                json!({
                    "protocolVersion": version,
                    "capabilities": { "tools": {} },
                    "serverInfo": { "name": "genuine-dev", "version": env!("CARGO_PKG_VERSION") },
                    "instructions": INSTRUCTIONS,
                }),
            )
        }
        "ping" => reply(id, json!({})),
        "tools/list" => reply(id, json!({ "tools": tool_list(scope) })),
        "tools/call" => {
            let name = params.get("name").and_then(Value::as_str).unwrap_or("");
            let arguments = params.get("arguments").cloned().unwrap_or(Value::Null);
            match call(pool, dispatch, scope, name, &arguments).await {
                Some(result) => reply(id, result),
                None => failure(id, -32602, "unknown tool"),
            }
        }
        _ => failure(id, -32601, "method not found"),
    })
}

/// `None` when this token has no tool of that name.
async fn call(
    pool: &PgPool,
    dispatch: &dyn AdminDispatch,
    scope: Scope,
    name: &str,
    arguments: &Value,
) -> Option<Value> {
    let text = |key: &str| arguments.get(key).and_then(Value::as_str).unwrap_or("");
    Some(match name {
        SEARCH => search(dispatch, text("query")).await,
        READ => read(dispatch, text("slug")).await,
        PROPOSE if scope == Scope::Propose => {
            let why = Some(text("why").trim()).filter(|why| !why.is_empty());
            propose(
                pool,
                dispatch,
                text("slug"),
                text("quote"),
                text("replacement"),
                why,
            )
            .await
        }
        _ => return None,
    })
}

async fn search(dispatch: &dyn AdminDispatch, query: &str) -> Value {
    let (status, rows) = match dispatch.get("/api/admin/docs".to_owned()).await {
        Ok(found) => found,
        Err(error) => {
            return text_result(format!("The documents could not be read: {error}"), true);
        }
    };
    if !(200..300).contains(&status) {
        return text_result(
            format!("The documents could not be read (status {status})."),
            true,
        );
    }
    let needle = query.trim().to_lowercase();
    let field = |row: &Value, key: &str| {
        row.get(key)
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_owned()
    };
    let found: Vec<String> = rows
        .as_array()
        .into_iter()
        .flatten()
        .filter(|row| {
            needle.is_empty()
                || field(row, "title").to_lowercase().contains(&needle)
                || field(row, "slug").to_lowercase().contains(&needle)
        })
        .take(SEARCH_LIMIT)
        .map(|row| {
            format!(
                "{} — {} ({})",
                field(row, "slug"),
                field(row, "title"),
                field(row, "status")
            )
        })
        .collect();
    if found.is_empty() {
        text_result("No document matches.", false)
    } else {
        text_result(found.join("\n"), false)
    }
}

async fn read(dispatch: &dyn AdminDispatch, slug: &str) -> Value {
    if !safe_segment(slug) {
        return text_result("`slug` is not a document address.", true);
    }
    match dispatch.get(format!("/api/admin/docs/{slug}")).await {
        Ok((200..=299, doc)) => {
            let field = |key: &str| doc.get(key).and_then(Value::as_str).unwrap_or("");
            let mut body = field("body_markdown").to_owned();
            let truncated = body.len() > READ_CAP_BYTES;
            if truncated {
                let mut end = READ_CAP_BYTES;
                while !body.is_char_boundary(end) {
                    end -= 1;
                }
                body.truncate(end);
            }
            let note = if truncated {
                "\n\n[the document continues; this is the first part]"
            } else {
                ""
            };
            text_result(
                format!(
                    "Title: {}\nStatus: {}\n\n{body}{note}",
                    field("title"),
                    field("status")
                ),
                false,
            )
        }
        Ok((404, _)) => text_result(format!("There is no document `{slug}`."), true),
        Ok((status, _)) => text_result(
            format!("The document could not be read (status {status})."),
            true,
        ),
        Err(error) => text_result(format!("The document could not be read: {error}"), true),
    }
}

async fn propose(
    pool: &PgPool,
    dispatch: &dyn AdminDispatch,
    slug: &str,
    quote: &str,
    replacement: &str,
    why: Option<&str>,
) -> Value {
    if slug.is_empty() || quote.is_empty() {
        return text_result("`slug` and `quote` are needed.", true);
    }
    let stored = proposals::leave_replace_text(
        pool,
        dispatch,
        None,
        Source::Mcp,
        &ReplaceText {
            slug,
            quote,
            replacement,
            why,
        },
    )
    .await;
    match stored {
        Ok(_) => text_result(
            "Left in the owner's inbox. Nothing is changed until they accept it.",
            false,
        ),
        Err(LeaveError::Invalid(reason)) => text_result(format!("Not left: {reason}"), true),
        Err(LeaveError::Failed(reason)) => {
            tracing::error!(%reason, "an MCP proposal could not be checked against its document");
            text_result(
                "The document could not be checked just now. Try again.",
                true,
            )
        }
        Err(LeaveError::Storage(error)) => {
            tracing::error!(%error, "an MCP proposal could not be stored");
            text_result("The proposal could not be saved just now. Try again.", true)
        }
    }
}
