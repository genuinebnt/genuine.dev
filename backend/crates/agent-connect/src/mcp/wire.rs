//! The two ways an MCP server may expect to be spoken to.
//!
//! Since 2026-07-28 there is no handshake and no session: every request says which version it speaks and what this client can
//! do, headers repeat the parts a proxy may want to read, and a result says whether it is complete. Servers of the versions
//! before it are opened with `initialize` and may hand out a session. Everything the two differ in is here.

use agent_domain::Request;
use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use reqwest::StatusCode;
use reqwest::header::{ACCEPT, CONTENT_TYPE, HeaderMap, HeaderName, HeaderValue};
use serde_json::{Value, json};

/// The version whose requests stand on their own.
const CURRENT: &str = "2026-07-28";
/// What a server that wants a handshake is offered. The version after it lets a server end an answer early and be asked for the
/// rest, which this client does not do.
const OFFERED: &str = "2025-06-18";
/// The versions with a handshake that a server may answer it with.
const WITH_HANDSHAKE: [&str; 4] = ["2025-11-25", OFFERED, "2025-03-26", "2024-11-05"];

const VERSION_HEADER: HeaderName = HeaderName::from_static("mcp-protocol-version");
pub(super) const SESSION: HeaderName = HeaderName::from_static("mcp-session-id");
const METHOD: HeaderName = HeaderName::from_static("mcp-method");
const NAME: HeaderName = HeaderName::from_static("mcp-name");

const SERVER_KEY: &str = "io.modelcontextprotocol/serverInfo";
/// Marks an argument that travels in a header as well.
const MIRROR: &str = "x-mcp-header";

const HEADER_MISMATCH: i64 = -32020;
const MISSING_CAPABILITY: i64 = -32021;
const UNSUPPORTED_VERSION: i64 = -32022;

/// Where the key of a call travels: the protocol has no field for it, and lets a client add its own under `_meta`.
pub(super) const ONCE: &str = "idempotency-key";
pub(super) const CALL: &str = "tools/call";

/// Which rules a server speaks by.
#[derive(Debug, Clone)]
pub(super) enum Era {
    /// The current version: a request carries everything needed to answer it.
    PerRequest,
    /// A version that begins with `initialize`; nothing is agreed while that is being sent.
    Handshake(Option<Agreed>),
}

/// What a handshake settled.
#[derive(Debug, Clone)]
pub(super) struct Agreed {
    version: HeaderValue,
    session: Option<HeaderValue>,
}

impl Era {
    /// `params` as this era sends them.
    pub(super) fn params(&self, mut params: Value) -> Value {
        if matches!(self, Self::PerRequest) {
            params["_meta"]["io.modelcontextprotocol/protocolVersion"] = json!(CURRENT);
            params["_meta"]["io.modelcontextprotocol/clientInfo"] = client();
            params["_meta"]["io.modelcontextprotocol/clientCapabilities"] = json!({});
        }
        params
    }

    /// The headers of a request besides the one that signs it in. `mirrored` are the arguments the called tool wants repeated.
    pub(super) fn headers(&self, method: &str, params: &Value, mirrored: &[Mirrored]) -> HeaderMap {
        let mut headers = HeaderMap::from_iter([
            (
                ACCEPT,
                HeaderValue::from_static("application/json, text/event-stream"),
            ),
            (CONTENT_TYPE, HeaderValue::from_static("application/json")),
        ]);
        match self {
            Self::PerRequest => {
                headers.insert(VERSION_HEADER, HeaderValue::from_static(CURRENT));
                headers.extend(header_value(method).map(|value| (METHOD, value)));
                if method == CALL {
                    let name = params["name"].as_str().and_then(header_value);
                    headers.extend(name.map(|value| (NAME, value)));
                    let arguments = &params["arguments"];
                    headers.extend(mirrored.iter().filter_map(|one| one.header(arguments)));
                }
            }
            Self::Handshake(Some(agreed)) => {
                headers.insert(VERSION_HEADER, agreed.version.clone());
                headers.extend(agreed.session.clone().map(|session| (SESSION, session)));
            }
            Self::Handshake(None) => {}
        }
        headers
    }

    /// Whether the server had set up something for this client that it can lose.
    fn has_session(&self) -> bool {
        matches!(self, Self::Handshake(Some(agreed)) if agreed.session.is_some())
    }
}

fn client() -> Value {
    json!({ "name": env!("CARGO_PKG_NAME"), "version": env!("CARGO_PKG_VERSION") })
}

/// The parameters of `initialize`.
pub(super) fn hello() -> Value {
    json!({ "protocolVersion": OFFERED, "capabilities": {}, "clientInfo": client() })
}

/// What came back over HTTP.
pub(super) struct Heard {
    pub(super) status: StatusCode,
    pub(super) session: Option<HeaderValue>,
    /// The JSON-RPC message that answers the request, when there was one.
    pub(super) message: Option<Value>,
}

/// Why a request got no result.
pub(super) enum Failure {
    /// What was agreed when connecting no longer holds: connecting again may help. The request was turned away unread.
    Stale(String),
    Other(String),
}

impl Failure {
    pub(super) fn text(self) -> String {
        match self {
            Self::Stale(text) | Self::Other(text) => text,
        }
    }
}

/// How a server answered `server/discover`.
pub(super) enum Greeting {
    /// It speaks the current version, and gives itself this name.
    Current(Option<String>),
    /// It wants a handshake.
    Handshake,
}

impl Heard {
    fn error(&self) -> Option<&Value> {
        self.message.as_ref()?.get("error")
    }

    /// The status, and what the server said when it said anything.
    fn refusal(&self) -> String {
        match self.error().and_then(|error| error["message"].as_str()) {
            Some(said) => format!("the server refused: {said}"),
            None => format!("the server answered {}", self.status),
        }
    }

    /// The error, when it is one only a server of the current version sends.
    fn current_error(&self) -> Option<i64> {
        self.error()?["code"].as_i64().filter(|code| {
            [HEADER_MISMATCH, MISSING_CAPABILITY, UNSUPPORTED_VERSION].contains(code)
        })
    }

    /// Which versions the server speaks, from its answer to `server/discover`. Every server of the current version answers it, so
    /// whatever is neither that nor an error of that version comes from an older one.
    pub(super) fn greeting(&self) -> Result<Greeting, Failure> {
        let refused = [
            StatusCode::UNAUTHORIZED,
            StatusCode::FORBIDDEN,
            StatusCode::TOO_MANY_REQUESTS,
        ];
        if refused.contains(&self.status) {
            return Err(Failure::Other(self.refusal()));
        }
        let result = self.message.as_ref().and_then(|told| told.get("result"));
        let versions = match (self.current_error(), result) {
            (Some(UNSUPPORTED_VERSION), _) => self.error().map(|e| &e["data"]["supported"]),
            (Some(_), _) => return Err(Failure::Other(self.refusal())),
            (None, Some(result)) => Some(&result["supportedVersions"]),
            (None, None) => None,
        };
        let Some(versions) = versions.and_then(Value::as_array) else {
            return Ok(Greeting::Handshake);
        };
        let spoken: Vec<&str> = versions.iter().filter_map(Value::as_str).collect();
        if let Some(result) = result.filter(|_| spoken.contains(&CURRENT)) {
            return Ok(Greeting::Current(own_name(&result["_meta"][SERVER_KEY])));
        }
        if spoken.iter().any(|one| WITH_HANDSHAKE.contains(one)) {
            return Ok(Greeting::Handshake);
        }
        Err(Failure::Other(format!(
            "the server speaks no version of MCP known here (it offers {})",
            spoken.join(", ")
        )))
    }

    /// What `initialize` settled, and the server's name for itself.
    pub(super) fn agreed(&self) -> Result<(Agreed, Option<String>), Failure> {
        let hello = self.result(&Era::Handshake(None))?;
        let version = hello["protocolVersion"].as_str().unwrap_or(OFFERED);
        let Some(known) = WITH_HANDSHAKE.iter().find(|one| **one == version) else {
            return Err(Failure::Other(format!(
                "the server speaks version {version} of MCP, which is not known here"
            )));
        };
        let agreed = Agreed {
            version: HeaderValue::from_static(known),
            session: self.session.clone(),
        };
        Ok((agreed, own_name(&hello["serverInfo"])))
    }

    /// The result of a request that was sent as `era` does.
    pub(super) fn result(&self, era: &Era) -> Result<Value, Failure> {
        if self.status == StatusCode::NOT_FOUND && era.has_session() {
            return Err(Failure::Stale("the server closed the session".to_owned()));
        }
        // Headers that no longer fit mean that the tool's schema changed; a version, that the server was updated.
        if matches!(
            self.current_error(),
            Some(HEADER_MISMATCH | UNSUPPORTED_VERSION)
        ) {
            return Err(Failure::Stale(self.refusal()));
        }
        if !self.status.is_success() || self.error().is_some() {
            return Err(Failure::Other(self.refusal()));
        }
        let told = self
            .message
            .as_ref()
            .ok_or_else(|| Failure::Other("the server sent no answer to the request".to_owned()))?;
        complete(told["result"].clone())
    }
}

/// The name a server gives itself, for people.
fn own_name(info: &Value) -> Option<String> {
    let name = info["title"].as_str().or_else(|| info["name"].as_str());
    name.map(str::to_owned)
}

/// A result, unless it says that it is not the whole of one. Versions before the current one say nothing about it.
fn complete(result: Value) -> Result<Value, Failure> {
    let why = match result.get("resultType").map(Value::as_str) {
        None | Some(Some("complete")) => return Ok(result),
        Some(Some("input_required")) => {
            "the server asked for more before it would answer, and nobody here can give it that; it did not finish"
        }
        Some(_) => {
            "the server answered in a form that is not known here, so what it did is unknown"
        }
    };
    Err(Failure::Other(why.to_owned()))
}

/// The parameters of a tool call, with the key that makes it one call however often it is sent.
pub(super) fn call_params(tool: &str, request: Request) -> Value {
    let arguments = request.body.unwrap_or_else(|| json!({}));
    let mut params = json!({ "name": tool, "arguments": arguments });
    if let Some(once) = &request.once {
        params["_meta"] = json!({ ONCE: once });
    }
    params
}

/// An argument of a tool that is repeated in a header of its own.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct Mirrored {
    header: HeaderName,
    /// The properties that lead to it.
    path: Vec<String>,
}

impl Mirrored {
    /// The header for these arguments; none when they do not hold a value that can be sent in one.
    fn header(&self, arguments: &Value) -> Option<(HeaderName, HeaderValue)> {
        let value = self
            .path
            .iter()
            .try_fold(arguments, |value, step| value.get(step))?;
        let text = match value {
            Value::String(text) => text.clone(),
            Value::Bool(_) | Value::Number(_) => value.to_string(),
            _ => return None,
        };
        Some((self.header.clone(), header_value(&text)?))
    }
}

/// The arguments the schema of a tool wants repeated in headers. None when it marks one that cannot be: such a tool may not be
/// used at all.
pub(super) fn mirrored(schema: &Value) -> Option<Vec<Mirrored>> {
    let mut found = Vec::new();
    collect(schema, Some(&[]), &mut found).then_some(found)
}

/// Goes through a schema. `path` leads to it by properties alone; without one, what it describes has no fixed place in the
/// arguments. False when a mark breaks the rules.
fn collect(schema: &Value, path: Option<&[String]>, found: &mut Vec<Mirrored>) -> bool {
    let Some(keywords) = schema.as_object() else {
        // A list of schemas, as under `anyOf`.
        return schema
            .as_array()
            .is_none_or(|all| all.iter().all(|one| collect(one, None, found)));
    };
    keywords
        .iter()
        .all(|(keyword, value)| match keyword.as_str() {
            MIRROR => path.is_some_and(|path| mark(schema, value, path, found)),
            "properties" => value.as_object().is_none_or(|properties| {
                properties.iter().all(|(name, property)| {
                    let below = path.map(|path| [path, std::slice::from_ref(name)].concat());
                    collect(property, below.as_deref(), found)
                })
            }),
            // These name schemas, so a key in them is never a keyword.
            "$defs" | "definitions" | "patternProperties" | "dependentSchemas" => value
                .as_object()
                .is_none_or(|named| named.values().all(|one| collect(one, None, found))),
            // These hold values, not schemas.
            "const" | "default" | "enum" | "examples" => true,
            _ => collect(value, None, found),
        })
}

/// Notes one marked argument; false when it may not be marked like this.
fn mark(schema: &Value, name: &Value, path: &[String], found: &mut Vec<Mirrored>) -> bool {
    let fits = matches!(
        schema["type"].as_str(),
        Some("string" | "integer" | "boolean")
    );
    let name = name.as_str().filter(|name| !name.is_empty());
    let Some(header) = name.and_then(|name| HeaderName::try_from(format!("mcp-param-{name}")).ok())
    else {
        return false;
    };
    // Header names are lower case by now, so two that differ in case only are the same.
    if !fits || path.is_empty() || found.iter().any(|one| one.header == header) {
        return false;
    }
    found.push(Mirrored {
        header,
        path: path.to_vec(),
    });
    true
}

/// `text` as a header carries it: as it is when it is plain, in the marked Base64 form otherwise.
fn header_value(text: &str) -> Option<HeaderValue> {
    let plain = text
        .bytes()
        .all(|byte| byte == b'\t' || (b' '..=b'~').contains(&byte));
    let padded = text.trim() != text;
    let looks_encoded = text.starts_with("=?base64?") && text.ends_with("?=");
    let value = if plain && !padded && !looks_encoded {
        text.to_owned()
    } else {
        format!("=?base64?{}?=", STANDARD.encode(text))
    };
    HeaderValue::from_str(&value).ok()
}

#[cfg(test)]
#[allow(clippy::expect_used, clippy::panic)]
mod tests {
    use super::*;

    fn sent(schema: &Value, arguments: &Value) -> Vec<(String, String)> {
        let marks = mirrored(schema).expect("a schema that keeps the rules");
        let headers = marks.iter().filter_map(|mark| mark.header(arguments));
        headers
            .map(|(name, value)| {
                let value = value.to_str().expect("text").to_owned();
                (name.to_string(), value)
            })
            .collect()
    }

    #[test]
    fn marked_arguments_are_repeated_in_headers_wherever_properties_lead_to_them() {
        let schema = json!({ "type": "object", "properties": {
            "region": { "type": "string", "x-mcp-header": "Region" },
            "page": { "type": "object", "properties": { "size": { "type": "integer", "x-mcp-header": "Size" } } },
            "dry": { "type": "boolean", "x-mcp-header": "Dry" },
            "x-mcp-header": { "type": "string" }
        } });
        let mut headers = sent(
            &schema,
            &json!({ "region": "Zürich", "page": { "size": 42 }, "dry": null, "x-mcp-header": "a plain argument" }),
        );
        headers.sort();
        assert_eq!(
            headers,
            [
                (
                    "mcp-param-region".to_owned(),
                    "=?base64?WsO8cmljaA==?=".to_owned()
                ),
                ("mcp-param-size".to_owned(), "42".to_owned()),
            ]
        );
    }

    #[test]
    fn a_schema_that_marks_what_cannot_be_a_header_is_refused() {
        let marked = json!({ "type": "string", "x-mcp-header": "Region" });
        for schema in [
            json!({ "properties": { "a": { "type": "number", "x-mcp-header": "A" } } }),
            json!({ "properties": { "a": { "type": "string", "x-mcp-header": "" } } }),
            json!({ "properties": { "a": { "type": "string", "x-mcp-header": "A\r\nCookie" } } }),
            json!({ "properties": { "a": marked, "b": { "type": "string", "x-mcp-header": "REGION" } } }),
            json!({ "properties": { "a": { "type": "array", "items": marked } } }),
            json!({ "anyOf": [{ "properties": { "a": marked } }] }),
            json!({ "$defs": { "a": marked } }),
            marked,
        ] {
            assert_eq!(mirrored(&schema), None, "{schema}");
        }
    }

    #[test]
    fn a_header_carries_plain_text_as_it_is_and_the_rest_encoded() {
        let carried = |text| {
            let value = header_value(text).expect("a header");
            value.to_str().expect("text").to_owned()
        };
        assert_eq!(carried("us-west1"), "us-west1");
        assert_eq!(carried(" padded "), "=?base64?IHBhZGRlZCA=?=");
        assert_eq!(carried("line1\nline2"), "=?base64?bGluZTEKbGluZTI=?=");
        assert_eq!(
            carried("=?base64?literal?="),
            "=?base64?PT9iYXNlNjQ/bGl0ZXJhbD89?="
        );
    }

    fn heard(status: u16, message: Value) -> Heard {
        Heard {
            status: StatusCode::from_u16(status).expect("a status"),
            session: None,
            message: (!message.is_null()).then_some(message),
        }
    }

    #[test]
    fn what_a_server_says_to_the_first_request_tells_its_version() {
        let supported = |versions: Value| json!({ "error": { "code": -32022, "message": "Unsupported protocol version", "data": { "supported": versions } } });
        let current = json!({ "result": { "supportedVersions": ["2026-07-28"], "_meta": { SERVER_KEY: { "name": "papers" } } } });
        assert!(matches!(
            heard(200, current).greeting(),
            Ok(Greeting::Current(Some(name))) if name == "papers"
        ));
        for (status, message) in [
            (400, Value::Null),
            (
                404,
                json!({ "error": { "code": -32601, "message": "Method not found" } }),
            ),
            (
                200,
                json!({ "error": { "code": -32000, "message": "Server not initialized" } }),
            ),
            (400, supported(json!(["2027-01-01", "2025-11-25"]))),
        ] {
            assert!(
                matches!(
                    heard(status, message.clone()).greeting(),
                    Ok(Greeting::Handshake)
                ),
                "{status} {message}"
            );
        }
        for (status, message, why) in [
            (401, Value::Null, "401"),
            (400, supported(json!(["2027-01-01"])), "2027-01-01"),
            (
                400,
                json!({ "error": { "code": -32021, "message": "needs sampling" } }),
                "needs sampling",
            ),
        ] {
            let Err(refused) = heard(status, message).greeting() else {
                panic!("{why} was not refused");
            };
            assert!(refused.text().contains(why));
        }
    }

    #[test]
    fn a_result_that_is_not_the_whole_answer_is_never_taken_for_one() {
        let whole = json!({ "content": [], "resultType": "complete" });
        assert!(complete(whole).is_ok());
        assert!(complete(json!({ "content": [] })).is_ok());
        for kind in [json!("input_required"), json!("task"), json!(7)] {
            assert!(complete(json!({ "resultType": kind, "content": [] })).is_err());
        }
    }
}
