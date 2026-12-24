//! The two ways an MCP client may speak (docs/AGENT-PLAN.md §71.2).
//!
//! Since 2026-07-28 there is no handshake and no session: every request says which version it speaks and what its client can
//! do, HTTP headers repeat the parts a proxy may want to read, and a result says that it is complete. Clients of the versions
//! before it open with `initialize` and carry none of that. Both are answered at the same address; what a message carries
//! decides which rules it is held to.

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use serde_json::{Value, json};

/// The version whose requests stand on their own.
pub const CURRENT: &str = "2026-07-28";
/// The versions that open with `initialize`, newest first.
pub const WITH_HANDSHAKE: [&str; 4] = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

const VERSION_KEY: &str = "io.modelcontextprotocol/protocolVersion";
const CAPABILITIES_KEY: &str = "io.modelcontextprotocol/clientCapabilities";
const SERVER_KEY: &str = "io.modelcontextprotocol/serverInfo";

const HEADER_MISMATCH: i32 = -32020;
const UNSUPPORTED_VERSION: i32 = -32022;
pub const INVALID_REQUEST: i32 = -32600;
pub const METHOD_NOT_FOUND: i32 = -32601;
pub const INVALID_PARAMS: i32 = -32602;
pub const INTERNAL: i32 = -32603;
/// What a missing resource was called before the current version, which says [`INVALID_PARAMS`].
const RESOURCE_NOT_FOUND_BEFORE: i32 = -32002;

/// How long a client may keep a list that only a deploy changes.
const LIST_TTL_MS: u64 = 5 * 60 * 1000;

/// Which rules a request is held to.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Era {
    /// The current version: the request carries everything needed to answer it.
    PerRequest,
    /// A version that began with `initialize`.
    Handshake,
}

/// The headers that repeat a part of the body, as they came.
#[derive(Debug, Clone, Copy, Default)]
pub struct Mirrored<'a> {
    pub version: Option<&'a str>,
    pub method: Option<&'a str>,
    pub name: Option<&'a str>,
}

/// Why a request got no result.
#[derive(Debug, Clone, PartialEq)]
pub struct Refusal {
    code: i32,
    message: String,
    data: Option<Value>,
    /// The HTTP status under the current version. The versions before it answer every error with 200.
    status: u16,
}

impl Refusal {
    pub fn new(code: i32, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            data: None,
            status: 200,
        }
    }

    pub fn method_not_found() -> Self {
        Self::new(METHOD_NOT_FOUND, "method not found").with_status(404)
    }

    pub fn resource_not_found(era: Era) -> Self {
        let code = match era {
            Era::PerRequest => INVALID_PARAMS,
            Era::Handshake => RESOURCE_NOT_FOUND_BEFORE,
        };
        Self::new(code, "resource not found")
    }

    /// The request itself is not well formed.
    fn malformed(code: i32, message: impl Into<String>) -> Self {
        Self::new(code, message).with_status(400)
    }

    fn unsupported_version(asked: &str) -> Self {
        Self {
            data: Some(json!({ "supported": [CURRENT], "requested": asked })),
            ..Self::malformed(UNSUPPORTED_VERSION, "Unsupported protocol version")
        }
    }

    fn with_status(self, status: u16) -> Self {
        Self { status, ..self }
    }
}

/// What goes back over HTTP. No body for a notification.
#[derive(Debug, Clone, PartialEq)]
pub struct Answer {
    pub status: u16,
    pub body: Option<Value>,
}

impl Answer {
    /// A notification was heard; it has no answer.
    pub fn heard() -> Self {
        Self {
            status: 202,
            body: None,
        }
    }

    /// The answer to request `id`, in the form its version expects.
    pub fn to(id: &Value, era: Era, method: &str, outcome: Result<Value, Refusal>) -> Self {
        match outcome {
            Ok(result) => Self {
                status: 200,
                body: Some(
                    json!({ "jsonrpc": "2.0", "id": id, "result": finished(era, method, result) }),
                ),
            },
            Err(refusal) => {
                let mut error = json!({ "code": refusal.code, "message": refusal.message });
                if let Some(data) = refusal.data {
                    error["data"] = data;
                }
                Self {
                    status: match era {
                        Era::PerRequest => refusal.status,
                        Era::Handshake => 200,
                    },
                    body: Some(json!({ "jsonrpc": "2.0", "id": id, "error": error })),
                }
            }
        }
    }
}

/// This server, by name and version.
pub fn server_info() -> Value {
    json!({ "name": "genuine-dev", "version": env!("CARGO_PKG_VERSION") })
}

/// `result` with what the current version adds to every result: that it is complete, who answered, and for a list or a
/// resource how long and for whom it may be kept.
fn finished(era: Era, method: &str, mut result: Value) -> Value {
    if era == Era::Handshake {
        return result;
    }
    result["resultType"] = json!("complete");
    result["_meta"] = json!({ SERVER_KEY: server_info() });
    if let Some((ttl_ms, scope)) = freshness(method) {
        result["ttlMs"] = json!(ttl_ms);
        result["cacheScope"] = json!(scope);
    }
    result
}

/// How long the result of `method` stays fresh and whether another token may be given it. The tools depend on what the token
/// may do, and the documents are the owner's, so those are private.
fn freshness(method: &str) -> Option<(u64, &'static str)> {
    Some(match method {
        "server/discover" | "prompts/list" | "resources/templates/list" => (LIST_TTL_MS, "public"),
        "tools/list" => (LIST_TTL_MS, "private"),
        "resources/list" | "resources/read" => (0, "private"),
        _ => return None,
    })
}

/// Which rules `message` is held to, or why it breaks the ones it claims. A request whose `_meta` names a version speaks the
/// current way; one that names none is a client that opened with `initialize`.
pub fn era(mirrored: &Mirrored<'_>, message: &Value) -> Result<Era, Refusal> {
    let meta = &message["params"]["_meta"];
    let Some(asked) = meta[VERSION_KEY].as_str() else {
        return match mirrored.version {
            Some(CURRENT) => Err(Refusal::malformed(
                INVALID_PARAMS,
                format!("`_meta` must hold `{VERSION_KEY}` on every request"),
            )),
            Some(version) if !WITH_HANDSHAKE.contains(&version) => {
                Err(Refusal::unsupported_version(version))
            }
            _ => Ok(Era::Handshake),
        };
    };
    same("MCP-Protocol-Version", mirrored.version, asked)?;
    if asked != CURRENT {
        return Err(Refusal::unsupported_version(asked));
    }
    if !meta[CAPABILITIES_KEY].is_object() {
        return Err(Refusal::malformed(
            INVALID_PARAMS,
            format!("`_meta` must hold `{CAPABILITIES_KEY}` on every request"),
        ));
    }
    if !(message["id"].is_string() || message["id"].is_i64() || message["id"].is_u64()) {
        return Err(Refusal::malformed(
            INVALID_REQUEST,
            "`id` must be a string or a whole number",
        ));
    }
    let method = message["method"].as_str().unwrap_or_default();
    same("Mcp-Method", mirrored.method, method)?;
    let named = match method {
        "tools/call" | "prompts/get" => message["params"]["name"].as_str(),
        "resources/read" => message["params"]["uri"].as_str(),
        _ => None,
    };
    if let Some(named) = named {
        let header = mirrored.name.and_then(plain);
        same("Mcp-Name", header.as_deref(), named)?;
    }
    Ok(Era::PerRequest)
}

/// Refuses a request whose header is missing or says something else than its body: a proxy that decided by the header would
/// have let through another request than the one carried out.
fn same(header: &str, given: Option<&str>, body: &str) -> Result<(), Refusal> {
    match given {
        Some(given) if given == body => Ok(()),
        Some(given) => Err(Refusal::malformed(
            HEADER_MISMATCH,
            format!("Header mismatch: {header} is '{given}' and the body says '{body}'"),
        )),
        None => Err(Refusal::malformed(
            HEADER_MISMATCH,
            format!("Header mismatch: {header} is missing or cannot be read"),
        )),
    }
}

/// A header value as it was meant: a value a header cannot carry travels as `=?base64?…?=`. `None` when that does not decode.
fn plain(value: &str) -> Option<String> {
    let Some(encoded) = value
        .strip_prefix("=?base64?")
        .and_then(|rest| rest.strip_suffix("?="))
    else {
        return Some(value.to_owned());
    };
    String::from_utf8(STANDARD.decode(encoded).ok()?).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn request(method: &str, params: Value) -> Value {
        let mut params = params;
        params["_meta"] = json!({ VERSION_KEY: CURRENT, CAPABILITIES_KEY: {} });
        json!({ "jsonrpc": "2.0", "id": 1, "method": method, "params": params })
    }

    fn headers<'a>(method: &'a str, name: Option<&'a str>) -> Mirrored<'a> {
        Mirrored {
            version: Some(CURRENT),
            method: Some(method),
            name,
        }
    }

    fn code(outcome: Result<Era, Refusal>) -> (i32, u16) {
        let refusal = outcome.expect_err("a refusal");
        (refusal.code, refusal.status)
    }

    #[test]
    fn a_request_that_names_its_version_stands_on_its_own_and_one_that_does_not_had_a_handshake() {
        let list = request("tools/list", json!({}));
        assert_eq!(
            era(&headers("tools/list", None), &list),
            Ok(Era::PerRequest)
        );

        let old = json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/list" });
        assert_eq!(era(&Mirrored::default(), &old), Ok(Era::Handshake));
        let since_june = Mirrored {
            version: Some("2025-06-18"),
            ..Mirrored::default()
        };
        assert_eq!(era(&since_june, &old), Ok(Era::Handshake));
    }

    #[test]
    fn a_header_that_is_missing_or_disagrees_with_the_body_is_refused() {
        let call = request("tools/call", json!({ "name": "read_document" }));
        assert!(era(&headers("tools/call", Some("read_document")), &call).is_ok());

        let mismatch = (HEADER_MISMATCH, 400);
        assert_eq!(code(era(&headers("tools/call", None), &call)), mismatch);
        assert_eq!(
            code(era(&headers("tools/call", Some("search")), &call)),
            mismatch
        );
        assert_eq!(
            code(era(&headers("tools/list", Some("read_document")), &call)),
            mismatch
        );
        let other_version = Mirrored {
            version: Some("2025-06-18"),
            ..headers("tools/call", Some("read_document"))
        };
        assert_eq!(code(era(&other_version, &call)), mismatch);
    }

    #[test]
    fn a_name_a_header_cannot_carry_is_read_from_its_encoded_form() {
        let read = request("resources/read", json!({ "uri": "genuine://docs/café" }));
        let encoded = format!("=?base64?{}?=", STANDARD.encode("genuine://docs/café"));
        assert!(era(&headers("resources/read", Some(&encoded)), &read).is_ok());
        assert_eq!(
            code(era(
                &headers("resources/read", Some("=?base64?%%?=")),
                &read
            )),
            (HEADER_MISMATCH, 400)
        );
    }

    #[test]
    fn an_unknown_version_is_told_the_one_that_works() {
        let mut list = request("tools/list", json!({}));
        list["params"]["_meta"][VERSION_KEY] = json!("1900-01-01");
        let asked = Mirrored {
            version: Some("1900-01-01"),
            ..headers("tools/list", None)
        };
        let refusal = era(&asked, &list).expect_err("a refusal");
        assert_eq!((refusal.code, refusal.status), (UNSUPPORTED_VERSION, 400));
        assert_eq!(
            refusal.data,
            Some(json!({ "supported": [CURRENT], "requested": "1900-01-01" }))
        );
    }

    #[test]
    fn a_request_of_the_current_version_must_say_what_its_client_can_do_and_have_an_id() {
        let mut list = request("tools/list", json!({}));
        list["params"]["_meta"] = json!({ VERSION_KEY: CURRENT });
        assert_eq!(
            code(era(&headers("tools/list", None), &list)),
            (INVALID_PARAMS, 400)
        );
        list["params"]["_meta"] = json!({});
        assert_eq!(
            code(era(&headers("tools/list", None), &list)),
            (INVALID_PARAMS, 400)
        );
        let mut nameless = request("tools/list", json!({}));
        nameless["id"] = Value::Null;
        assert_eq!(
            code(era(&headers("tools/list", None), &nameless)),
            (INVALID_REQUEST, 400)
        );
    }

    #[test]
    fn a_missing_method_and_a_missing_resource_are_told_as_each_version_tells_them() {
        let id = json!(1);
        let answer = |era, refusal| Answer::to(&id, era, "x", Err(refusal));
        assert_eq!(
            answer(Era::PerRequest, Refusal::method_not_found()).status,
            404
        );
        assert_eq!(
            answer(Era::Handshake, Refusal::method_not_found()).status,
            200
        );
        for (era, code) in [(Era::PerRequest, -32602), (Era::Handshake, -32002)] {
            let body = answer(era, Refusal::resource_not_found(era)).body;
            assert_eq!(body.expect("a body")["error"]["code"], code);
        }
    }

    #[test]
    fn only_the_current_version_marks_its_results() {
        let id = json!(1);
        let result = |era| {
            Answer::to(&id, era, "tools/list", Ok(json!({ "tools": [] })))
                .body
                .expect("a body")["result"]
                .clone()
        };
        assert_eq!(result(Era::Handshake), json!({ "tools": [] }));
        let marked = result(Era::PerRequest);
        assert_eq!(marked["resultType"], "complete");
        assert_eq!(marked["cacheScope"], "private");
        assert_eq!(marked["ttlMs"], 300_000);
        assert_eq!(marked["_meta"][SERVER_KEY]["name"], "genuine-dev");
    }
}
