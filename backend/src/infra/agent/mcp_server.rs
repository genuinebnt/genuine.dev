//! The MCP server (docs/AGENT-PLAN.md §36, P5): an outside client such as Claude Desktop lists and reads the owner's documents
//! (as tools and as resources), reads the current insights, is offered two ready prompts, and leaves proposed changes in the
//! inbox. It speaks JSON-RPC 2.0 over one HTTP endpoint (MCP's "streamable HTTP", answered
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

const DOC_URI_PREFIX: &str = "genuine://docs/";
const INSIGHTS_URI: &str = "genuine://insights";
/// The two lists of insights that together answer "what should I do next": the admin home and the library.
const INSIGHT_SURFACES: [&str; 2] = ["home", "articles"];

const REVIEW_PROMPT: &str = "review_draft";
const NEXT_PROMPT: &str = "what_next";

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
                    "capabilities": { "tools": {}, "resources": {}, "prompts": {} },
                    "serverInfo": { "name": "genuine-dev", "version": env!("CARGO_PKG_VERSION") },
                    "instructions": INSTRUCTIONS,
                }),
            )
        }
        "ping" => reply(id, json!({})),
        "tools/list" => reply(id, json!({ "tools": tool_list(scope) })),
        "resources/list" => reply(id, resource_list(dispatch).await),
        "resources/templates/list" => reply(id, json!({ "resourceTemplates": [doc_template()] })),
        "resources/read" => {
            let uri = params.get("uri").and_then(Value::as_str).unwrap_or("");
            match resource_read(dispatch, uri).await {
                Ok(result) => reply(id, result),
                Err(ResourceError::NotFound) => failure(id, -32002, "resource not found"),
                Err(ResourceError::Unreadable(message)) => failure(id, -32603, &message),
            }
        }
        "prompts/list" => reply(id, json!({ "prompts": prompt_list() })),
        "prompts/get" => {
            let name = params.get("name").and_then(Value::as_str).unwrap_or("");
            let arguments = params.get("arguments").cloned().unwrap_or(Value::Null);
            match prompt_get(scope, name, &arguments) {
                Ok(result) => reply(id, result),
                Err(message) => failure(id, -32602, &message),
            }
        }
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

/// Why a document could not be read.
enum DocumentError {
    NotAnAddress,
    Missing(String),
    Failed(String),
}

impl DocumentError {
    /// What the client is told.
    fn sentence(&self) -> String {
        match self {
            Self::NotAnAddress => "`slug` is not a document address.".to_owned(),
            Self::Missing(slug) => format!("There is no document `{slug}`."),
            Self::Failed(reason) => reason.clone(),
        }
    }
}

/// A document as the client reads it: title, status and Markdown, cut at [`READ_CAP_BYTES`].
async fn document_text(dispatch: &dyn AdminDispatch, slug: &str) -> Result<String, DocumentError> {
    if !safe_segment(slug) {
        return Err(DocumentError::NotAnAddress);
    }
    match dispatch.get(format!("/api/admin/docs/{slug}/open")).await {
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
            Ok(format!(
                "Title: {}\nStatus: {}\n\n{body}{note}",
                field("title"),
                field("status")
            ))
        }
        Ok((404, _)) => Err(DocumentError::Missing(slug.to_owned())),
        Ok((status, _)) => Err(DocumentError::Failed(format!(
            "The document could not be read (status {status})."
        ))),
        Err(error) => Err(DocumentError::Failed(format!(
            "The document could not be read: {error}"
        ))),
    }
}

async fn read(dispatch: &dyn AdminDispatch, slug: &str) -> Value {
    match document_text(dispatch, slug).await {
        Ok(text) => text_result(text, false),
        Err(error) => text_result(error.sentence(), true),
    }
}

/// What `resources/read` could not do.
enum ResourceError {
    NotFound,
    Unreadable(String),
}

fn doc_template() -> Value {
    json!({
        "uriTemplate": format!("{DOC_URI_PREFIX}{{slug}}"),
        "name": "A document",
        "description": "One post, draft or page: its title, status and Markdown.",
        "mimeType": "text/markdown"
    })
}

/// The insights, then the newest documents: what a client's resource picker shows.
async fn resource_list(dispatch: &dyn AdminDispatch) -> Value {
    let mut resources = vec![json!({
        "uri": INSIGHTS_URI,
        "name": "Insights",
        "description": "What the site's checks found, in the order worth acting on. Read only.",
        "mimeType": "text/markdown"
    })];
    if let Ok((200..=299, rows)) = dispatch.get("/api/admin/docs".to_owned()).await {
        let field = |row: &Value, key: &str| {
            row.get(key)
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_owned()
        };
        resources.extend(
            rows.as_array()
                .into_iter()
                .flatten()
                .filter(|row| safe_segment(&field(row, "slug")))
                .take(SEARCH_LIMIT)
                .map(|row| {
                    json!({
                        "uri": format!("{DOC_URI_PREFIX}{}", field(row, "slug")),
                        "name": field(row, "title"),
                        "description": format!("A {} document.", field(row, "status")),
                        "mimeType": "text/markdown"
                    })
                }),
        );
    }
    json!({ "resources": resources })
}

async fn resource_read(dispatch: &dyn AdminDispatch, uri: &str) -> Result<Value, ResourceError> {
    let text = if uri == INSIGHTS_URI {
        insights_text(dispatch)
            .await
            .map_err(ResourceError::Unreadable)?
    } else if let Some(slug) = uri.strip_prefix(DOC_URI_PREFIX) {
        match document_text(dispatch, slug).await {
            Ok(text) => text,
            Err(DocumentError::NotAnAddress | DocumentError::Missing(_)) => {
                return Err(ResourceError::NotFound);
            }
            Err(DocumentError::Failed(reason)) => return Err(ResourceError::Unreadable(reason)),
        }
    } else {
        return Err(ResourceError::NotFound);
    };
    Ok(json!({ "contents": [{ "uri": uri, "mimeType": "text/markdown", "text": text }] }))
}

/// The live insights of the home and library surfaces as a Markdown list, each once, severest first as the server ranks them.
async fn insights_text(dispatch: &dyn AdminDispatch) -> Result<String, String> {
    let mut seen = std::collections::HashSet::new();
    let mut lines = Vec::new();
    for surface in INSIGHT_SURFACES {
        let (status, body) = dispatch
            .get(format!("/api/admin/insights?surface={surface}"))
            .await
            .map_err(|error| format!("The insights could not be read: {error}"))?;
        if !(200..300).contains(&status) {
            return Err(format!("The insights could not be read (status {status})."));
        }
        for row in body
            .get("insights")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
        {
            let word = |key: &str| row.get(key).and_then(Value::as_str).unwrap_or("");
            if !seen.insert(word("key").to_owned()) {
                continue;
            }
            lines.push(format!(
                "- **{}** ({}): {}",
                word("headline"),
                word("severity"),
                word("body")
            ));
        }
    }
    Ok(if lines.is_empty() {
        "Nothing needs attention right now.".to_owned()
    } else {
        lines.join("\n")
    })
}

fn prompt_list() -> Vec<Value> {
    vec![
        json!({
            "name": REVIEW_PROMPT,
            "description": "Read one document and suggest a few precise improvements.",
            "arguments": [{ "name": "slug", "description": "The document's address", "required": true }]
        }),
        json!({
            "name": NEXT_PROMPT,
            "description": "Say what to do first on the blog, from the current insights."
        }),
    ]
}

/// `Err` is a sentence for the client.
fn prompt_get(scope: Scope, name: &str, arguments: &Value) -> Result<Value, String> {
    let user = |text: String| json!({ "messages": [{ "role": "user", "content": { "type": "text", "text": text } }] });
    match name {
        REVIEW_PROMPT => {
            let slug = arguments.get("slug").and_then(Value::as_str).unwrap_or("");
            if !safe_segment(slug) {
                return Err("`slug` is the address of a document.".to_owned());
            }
            let ending = if scope == Scope::Propose {
                format!(
                    "For each, leave it with {PROPOSE}: the passage copied exactly, your replacement and one line on why. \
                     Nothing is applied; the owner decides in their inbox."
                )
            } else {
                "Tell me each one here, quoting the passage and giving your replacement. This connection can only read, so nothing is left in the owner's inbox.".to_owned()
            };
            Ok(user(format!(
                "Read the document `{slug}` with {READ} and suggest at most five precise improvements: unclear sentences, \
                 claims without support, repeated words. Leave the author's voice alone. {ending}"
            )))
        }
        NEXT_PROMPT => Ok(user(format!(
            "Read the resource {INSIGHTS_URI}, then tell me in a few sentences what to do first on the blog and why. \
             Use only what the insights say; do not guess causes."
        ))),
        _ => Err("unknown prompt".to_owned()),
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
