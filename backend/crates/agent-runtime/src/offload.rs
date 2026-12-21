//! A result too big for the model's context becomes an artifact: the run keeps it and the model gets a handle with a
//! preview, then reads the pieces it needs (docs/AGENT-PLAN.md §11, §12).
//!
//! [`offloading`] wraps a host's tools so any result over its tool's `output_cap_bytes` is stored instead of refused;
//! [`ReadArtifact`] is the tool the model reads it back with. The stored text is what the tool returned, so the run's log
//! holds only the small stub and a replay never needs the artifact.

use std::sync::Arc;

use agent_core::{EffectClass, Idempotency, Site, ToolDescriptor, ToolErrorClass, ToolName};
use agent_ports::{ArtifactStore, BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde_json::{Value, json};

/// The name the model reads an artifact back with. The stub's note names it.
pub const READ_TOOL: &str = "artifacts.read";

/// The largest result that is kept; a bigger one is refused as before, so one call cannot fill the database.
pub const MAX_STORED_BYTES: usize = 1024 * 1024;

/// What one read may return, in characters, so a read never hands the model the whole artifact again.
const READ_LIMIT_CHARS: usize = 6_000;
const DEFAULT_READ_CHARS: usize = 4_000;
/// How many matching lines a search returns, and how much of each.
const MAX_MATCHES: usize = 40;
const MATCH_LINE_CHARS: usize = 200;
/// The room the stub's own fields take, so its preview fits whatever is left of the tool's cap.
const STUB_OVERHEAD_BYTES: usize = 360;
const PREVIEW_CHARS_EACH: usize = 600;

/// A tool whose too-big results are stored as artifacts.
struct Offloading {
    inner: Arc<dyn Tool>,
    store: Arc<dyn ArtifactStore>,
}

/// Wraps every tool in `tools` so an oversize result is stored and answered with a handle and a preview. The artifact
/// reader itself is left as it is: its answers are already limited.
pub fn offloading(tools: Vec<Arc<dyn Tool>>, store: &Arc<dyn ArtifactStore>) -> Vec<Arc<dyn Tool>> {
    tools
        .into_iter()
        .map(|inner| -> Arc<dyn Tool> {
            if inner.descriptor().name.as_str() == READ_TOOL {
                inner
            } else {
                Arc::new(Offloading {
                    inner,
                    store: store.clone(),
                })
            }
        })
        .collect()
}

/// The first `count` characters of `text` and the last `count`, or `None` when the two would meet.
fn ends(text: &str, count: usize) -> Option<(&str, &str)> {
    let total = text.chars().count();
    if total <= count * 2 {
        return None;
    }
    let head_end = text
        .char_indices()
        .nth(count)
        .map_or(text.len(), |(at, _)| at);
    let tail_start = text
        .char_indices()
        .nth(total - count)
        .map_or(text.len(), |(at, _)| at);
    Some((&text[..head_end], &text[tail_start..]))
}

/// The stub the model reads in place of `text`: its handle, size, and the start and end, which usually say what it is.
fn stub(handle: &str, text: &str, kind: &str, cap: usize) -> Option<Value> {
    let room = cap.checked_sub(STUB_OVERHEAD_BYTES)?;
    // Four bytes a character at worst, two ends.
    let each = (room / 8).min(PREVIEW_CHARS_EACH);
    if each < 20 {
        return None;
    }
    let (head, tail) = ends(text, each).unwrap_or((text, ""));
    Some(json!({
        "artifact": handle,
        "kind": kind,
        "size_bytes": text.len(),
        "size_chars": text.chars().count(),
        "preview_head": head,
        "preview_tail": tail,
        "note": format!("The result was too long to show. Read it with {READ_TOOL}: give offset and length, or a query to list matching lines."),
    }))
}

impl Tool for Offloading {
    fn descriptor(&self) -> &ToolDescriptor {
        self.inner.descriptor()
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        self.inner.preflight(args)
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let run = context.run;
            let mut output = self.inner.call(context, args).await?;
            let cap = self.inner.descriptor().output_cap_bytes as usize;
            let (text, kind) = match &output.content {
                Value::String(text) => (text.clone(), "text"),
                other => (other.to_string(), "json"),
            };
            let shown = serde_json::to_vec(&output.content).map_or(usize::MAX, |bytes| bytes.len());
            if shown <= cap || text.len() > MAX_STORED_BYTES {
                return Ok(output);
            }
            let Some(preview) = stub("art_pending", &text, kind, cap) else {
                return Ok(output);
            };
            let handle = match self.store.put(run, kind, text.clone()).await {
                Ok(handle) => handle,
                // Keeping it failed: say so, rather than quietly handing the model less than it asked for.
                Err(message) => {
                    return Err(ToolError {
                        class: ToolErrorClass::Unavailable,
                        message: format!(
                            "the result was too long to show and could not be kept: {message}"
                        ),
                    });
                }
            };
            let mut preview = preview;
            preview["artifact"] = Value::String(handle);
            output.content = preview;
            Ok(output)
        })
    }
}

/// The tool that reads an artifact back, a piece at a time. It reads only what its own run stored.
pub struct ReadArtifact {
    store: Arc<dyn ArtifactStore>,
    descriptor: ToolDescriptor,
}

impl ReadArtifact {
    /// The reader over `store`.
    pub fn new(store: Arc<dyn ArtifactStore>) -> Result<Self, agent_core::IdError> {
        Ok(Self {
            store,
            descriptor: ToolDescriptor {
                name: ToolName::new(READ_TOOL)?,
                description: "Read part of a result that was too long to show. Give the artifact's handle and either an offset and length in characters, or a query to list the lines that contain it.".to_owned(),
                input_schema: json!({
                    "type": "object",
                    "properties": {
                        "handle": { "type": "string", "description": "The artifact handle from the earlier result" },
                        "offset": { "type": "integer", "minimum": 0, "description": "First character to read; 0 when left out" },
                        "length": { "type": "integer", "minimum": 1, "maximum": READ_LIMIT_CHARS, "description": "How many characters; 4000 when left out" },
                        "query": { "type": "string", "description": "List the lines that contain this text instead of reading a range" }
                    },
                    "required": ["handle"],
                    "additionalProperties": false
                }),
                effect: EffectClass::Read,
                site: Site::Server,
                timeout_ms: 5_000,
                output_cap_bytes: 32 * 1024,
                idempotency: Idempotency::Natural,
                requires_owner: false,
                owner_when_tainted: false,
            },
        })
    }
}

fn invalid(message: &str) -> ToolError {
    ToolError {
        class: ToolErrorClass::InvalidInput,
        message: message.to_owned(),
    }
}

/// The characters `offset..offset+length` of `text`, and where the next read would start (`None` at the end).
fn slice(text: &str, offset: usize, length: usize) -> (String, Option<usize>) {
    let total = text.chars().count();
    let piece: String = text.chars().skip(offset).take(length).collect();
    let next = offset + piece.chars().count();
    (piece, (next < total).then_some(next))
}

fn matching_lines(text: &str, query: &str) -> Vec<Value> {
    let needle = query.to_lowercase();
    text.lines()
        .enumerate()
        .filter(|(_, line)| line.to_lowercase().contains(&needle))
        .take(MAX_MATCHES)
        .map(|(index, line)| {
            let shown: String = line.chars().take(MATCH_LINE_CHARS).collect();
            json!({ "line": index + 1, "text": shown })
        })
        .collect()
}

impl Tool for ReadArtifact {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let handle = args
                .get("handle")
                .and_then(Value::as_str)
                .ok_or_else(|| invalid("`handle` is required"))?;
            let text = self
                .store
                .get(context.run, handle)
                .await
                .map_err(|message| ToolError {
                    class: ToolErrorClass::Unavailable,
                    message,
                })?
                .ok_or_else(|| invalid("this run has no artifact with that handle"))?;
            let number = |name: &str| {
                args.get(name)
                    .and_then(Value::as_u64)
                    .and_then(|n| usize::try_from(n).ok())
            };
            let content = if let Some(query) = args.get("query").and_then(Value::as_str) {
                let lines = matching_lines(&text, query);
                json!({ "handle": handle, "query": query, "matches": lines, "total_chars": text.chars().count() })
            } else {
                let offset = number("offset").unwrap_or(0);
                let length = number("length")
                    .unwrap_or(DEFAULT_READ_CHARS)
                    .clamp(1, READ_LIMIT_CHARS);
                let (piece, next) = slice(&text, offset, length);
                json!({
                    "handle": handle,
                    "offset": offset,
                    "text": piece,
                    "next_offset": next,
                    "total_chars": text.chars().count(),
                })
            };
            Ok(ToolOutput::content(content))
        })
    }
}
