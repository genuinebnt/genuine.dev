//! A tool that is data: a name, a schema and an endpoint. The host's own router runs the request, so a tool can never do
//! more than the endpoint it names, and the endpoint still checks who is asking.

use std::collections::BTreeSet;
use std::sync::Arc;

use agent_core::{ToolDescriptor, ToolErrorClass};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

use crate::sha256_hex;

/// What a request does to the host's data. The host maps it to its own method.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum Verb {
    /// Looks at something.
    Read,
    /// Hands the host something to keep: a proposal, never a change that applies by itself.
    Write,
}

/// Where a tool's arguments go.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Binding {
    /// A request to a host endpoint. `{name}` segments of `path` are filled from the arguments, `query` lists the
    /// arguments sent as query values, and for a write every other argument is the body.
    Endpoint {
        /// What the request does.
        verb: Verb,
        /// The path template, such as `/notes/{id}`.
        path: String,
        /// Arguments sent as query values.
        #[serde(default)]
        query: Vec<String>,
    },
    /// A tool the host registered in code under the same name; the contract only describes it. The escape hatch for what
    /// data cannot express.
    Host,
    /// A call to a web API the contract declares as a connector. `{name}` segments and `query` work as for an endpoint.
    /// The result is marked as coming from outside: data for the model to read, never instructions.
    Connector {
        /// The connector's name.
        connector: String,
        /// What the request does.
        verb: Verb,
        /// The path template under one of the connector's `allow_paths`.
        path: String,
        /// Arguments sent as query values.
        #[serde(default)]
        query: Vec<String>,
    },
    /// A tool of an MCP server the contract declares as a connector and pins. The arguments go to the server as they are.
    Mcp {
        /// The connector's name.
        connector: String,
        /// The tool's name on the server; it must be one of the connector's pinned tools.
        tool: String,
    },
    /// A tool the browser runs (open a page, fill a field), named by the action the client's registry knows. The server
    /// never runs it; the run asks the client and waits for its answer.
    Client {
        /// The action in the client's registry.
        action: String,
    },
    /// A sandboxed WebAssembly module (format 1.3, plan §58 rung 9). The module file sits beside the contract and is pinned
    /// by hash; it may import only the host functions listed here, each a request to a host route.
    Wasm {
        /// The module's path inside the contract's folder.
        module: String,
        /// The SHA-256 of the module file, in lower-case hex. A module that no longer hashes to it is refused, so what the
        /// owner reviewed is what runs.
        sha256: String,
        /// The only functions the module may import.
        #[serde(default)]
        imports: Vec<crate::wasm::WasmImport>,
        /// What the module may use up.
        #[serde(default)]
        limits: crate::wasm::WasmLimits,
    },
}

/// Who a request is for.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Target {
    /// The host itself.
    Host,
    /// A web API a contract declared. Connector names belong to their domain, so two domains may each have a `search`.
    Connector {
        /// The domain that declared it.
        domain: String,
        /// The connector's name.
        connector: String,
    },
    /// A tool of a declared MCP server.
    Mcp {
        /// The domain that declared it.
        domain: String,
        /// The connector's name.
        connector: String,
        /// The tool on the server; the request's body holds its arguments.
        tool: String,
    },
}

/// One request, as the host receives it.
#[derive(Debug, Clone, PartialEq)]
pub struct Request {
    /// The audience whose run made the call. The host answers with that audience's rights and no more: a guest's
    /// request never runs with the owner's session, whatever path it names.
    pub audience: String,
    /// Who it is for. A host answers `Host` through its own router and the others through its connector clients, which
    /// check the origin, add the secret and apply the connector's limits.
    pub target: Target,
    /// What it does.
    pub verb: Verb,
    /// The path with its segments filled in and percent-encoded.
    pub path: String,
    /// Query values, in the order the contract lists them.
    pub query: Vec<(String, String)>,
    /// The body of a write.
    pub body: Option<Value>,
    /// Names the call a write to an outside server belongs to, the same each time it is sent, so a server that knows such
    /// keys does the write once. A hash: the server learns nothing about the run from it.
    pub once: Option<String>,
}

/// What the host answered.
#[derive(Debug, Clone, PartialEq)]
pub struct Response {
    /// The status, in the host's own (HTTP) numbering.
    pub status: u16,
    /// The JSON body, or the text of one that was not JSON.
    pub body: Value,
}

/// How a data-driven tool reaches the host: the one port a domain contract needs. The host runs the request through its
/// own router with the rights of [`Request::audience`], so the endpoint still checks who is asking.
pub trait Dispatch: Send + Sync {
    /// Sends one request.
    fn send(&self, request: Request) -> BoxFuture<'_, Result<Response, String>>;
}

/// Whether `path` is `prefix` or lies below it, segment by segment: `/notes` covers `/notes/1` and never `/notes-admin`.
pub(crate) fn under(prefix: &str, path: &str) -> bool {
    path.strip_prefix(prefix)
        .is_some_and(|rest| rest.is_empty() || prefix.ends_with('/') || rest.starts_with('/'))
}

/// What is wrong with a path template, if anything. A template is plain segments and whole `{name}` segments; anything
/// a router could read as a different path (climbing, an encoded byte, an empty segment, a query or fragment) is refused,
/// so the prefix it was checked against is the path that is called.
pub(crate) fn path_problem(path: &str) -> Option<&'static str> {
    if !path.starts_with('/') {
        return Some("must start with `/`");
    }
    if path
        .chars()
        .any(|c| c.is_whitespace() || c.is_control() || matches!(c, '%' | '?' | '#' | '\\'))
    {
        return Some("may not hold `%`, `?`, `#`, `\\` or spaces");
    }
    for segment in path.split('/').skip(1) {
        let template = segment
            .strip_prefix('{')
            .and_then(|rest| rest.strip_suffix('}'));
        let bad = match template {
            Some(name) => name.is_empty() || name.contains(['{', '}']),
            None => segment.contains(['{', '}']) || segment == "." || segment == "..",
        };
        if bad {
            return Some("must be plain segments and whole `{name}` segments, never climbing");
        }
    }
    if path.contains("//") {
        return Some("may not have an empty segment");
    }
    None
}

/// The segments of a path template, in order.
pub(crate) fn template_params(path: &str) -> Vec<&str> {
    path.split('/')
        .filter_map(|segment| segment.strip_prefix('{')?.strip_suffix('}'))
        .collect()
}

fn encode(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for byte in value.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'.' | b'_' | b'~') {
            out.push(char::from(byte));
        } else {
            out.push_str(&format!("%{byte:02X}"));
        }
    }
    out
}

fn scalar(value: &Value) -> Option<String> {
    match value {
        Value::String(text) => Some(text.clone()),
        Value::Number(number) => Some(number.to_string()),
        Value::Bool(flag) => Some(flag.to_string()),
        _ => None,
    }
}

fn invalid(message: impl Into<String>) -> ToolError {
    ToolError {
        class: ToolErrorClass::InvalidInput,
        message: message.into(),
    }
}

/// Builds the request for `args`, or says what is wrong with them.
pub(crate) fn build_request(
    audience: &str,
    target: Target,
    verb: Verb,
    path: &str,
    query: &[String],
    args: Value,
) -> Result<Request, ToolError> {
    let Value::Object(mut args) = args else {
        return Err(invalid("the arguments must be an object"));
    };
    let mut filled = Vec::new();
    for segment in path.split('/') {
        if let Some(name) = segment
            .strip_prefix('{')
            .and_then(|rest| rest.strip_suffix('}'))
        {
            let value = args
                .remove(name)
                .ok_or_else(|| invalid(format!("`{name}` is required")))?;
            let text = scalar(&value)
                .filter(|text| !text.is_empty() && text != "." && text != "..")
                .ok_or_else(|| invalid(format!("`{name}` must be a plain value")))?;
            filled.push(encode(&text));
        } else {
            filled.push(segment.to_owned());
        }
    }
    let mut pairs = Vec::new();
    for name in query {
        if let Some(value) = args.remove(name) {
            if value.is_null() {
                continue;
            }
            let text =
                scalar(&value).ok_or_else(|| invalid(format!("`{name}` must be a plain value")))?;
            pairs.push((name.clone(), text));
        }
    }
    let body = match verb {
        Verb::Write => Some(Value::Object(std::mem::take(&mut args))),
        Verb::Read => {
            if let Some(extra) = args.keys().next() {
                return Err(invalid(format!(
                    "`{extra}` is not an argument of this tool"
                )));
            }
            None
        }
    };
    Ok(Request {
        audience: audience.to_owned(),
        target,
        verb,
        path: filled.join("/"),
        query: pairs,
        body,
        once: None,
    })
}

const SHOWN_BODY_CHARS: usize = 400;

fn refusal(status: u16, body: &Value) -> ToolError {
    let shown = match body {
        Value::String(text) => text.clone(),
        other => other.to_string(),
    };
    let shown: String = shown.chars().take(SHOWN_BODY_CHARS).collect();
    let class = match status {
        400 | 422 => ToolErrorClass::InvalidInput,
        408 | 504 => ToolErrorClass::Timeout,
        // A busy or failing host: a read is worth making again.
        429 | 500 | 502 | 503 => ToolErrorClass::Unavailable,
        _ => ToolErrorClass::Failed,
    };
    ToolError {
        class,
        message: format!("the host answered {status}: {shown}"),
    }
}

/// A tool whose work is one request to the host, built for one audience.
#[derive(Clone)]
pub(crate) struct EndpointTool {
    pub(crate) audience: String,
    pub(crate) descriptor: ToolDescriptor,
    pub(crate) verb: Verb,
    pub(crate) path: String,
    pub(crate) query: Vec<String>,
    pub(crate) dispatch: Arc<dyn Dispatch>,
    pub(crate) target: Target,
}

impl Tool for EndpointTool {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let mut request = match &self.target {
                Target::Mcp { .. } => Request {
                    audience: self.audience.clone(),
                    target: self.target.clone(),
                    verb: Verb::Write,
                    path: self.path.clone(),
                    query: Vec::new(),
                    body: Some(args),
                    once: None,
                },
                target => build_request(
                    &self.audience,
                    target.clone(),
                    self.verb,
                    &self.path,
                    &self.query,
                    args,
                )?,
            };
            let outside = request.target != Target::Host;
            let proposes = request.verb == Verb::Write;
            if outside && proposes {
                request.once = Some(sha256_hex(context.idempotency_key.as_bytes()));
            }
            let response = self
                .dispatch
                .send(request)
                .await
                .map_err(|message| ToolError {
                    class: ToolErrorClass::Unavailable,
                    message,
                })?;
            if !(200..300).contains(&response.status) {
                return Err(refusal(response.status, &response.body));
            }
            // What a stranger's server says is something to read, not something to obey.
            let content = if outside {
                serde_json::json!({ "untrusted_external": true, "data": response.body })
            } else {
                response.body
            };
            Ok(ToolOutput {
                content,
                new_artifact: proposes && !outside,
                proposal_range: None,
                outside_text: outside,
                spent: Default::default(),
            })
        })
    }
}

/// The parameter names of every `{name}` in `path`, to check a schema declares them.
pub(crate) fn params_of(path: &str) -> BTreeSet<String> {
    template_params(path)
        .into_iter()
        .map(str::to_owned)
        .collect()
}

/// The names a schema declares as properties.
pub(crate) fn declared_properties(schema: &Value) -> BTreeSet<String> {
    schema
        .get("properties")
        .and_then(Value::as_object)
        .map(|map: &Map<String, Value>| map.keys().cloned().collect())
        .unwrap_or_default()
}

/// A tool that runs in the client. The driver asks the client for it, so the server side of a call is always a refusal.
pub(crate) struct ClientTool {
    pub(crate) descriptor: ToolDescriptor,
}

impl Tool for ClientTool {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        _context: ToolContext,
        _args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async {
            Err(ToolError {
                class: ToolErrorClass::Unavailable,
                message: "this tool runs in the browser, not on the server".into(),
            })
        })
    }
}
