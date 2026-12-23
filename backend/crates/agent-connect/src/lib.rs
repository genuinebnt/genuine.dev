//! Clients for the outside servers a contract declares (docs/AGENT-PLAN.md §36, §66).
//!
//! A contract names a web API or an MCP server and the audiences that may use it; this crate is what actually talks to it.
//! It answers the `Dispatch` port of `agent-domain` for connector targets and holds the rules a contract cannot be trusted
//! with: only `https`, no redirects (a server cannot send a call somewhere else), a path under the connector's allowed
//! prefixes, an address the host lets it reach (a public name can point at a private one), the secret taken from the host and put in one header, a cap on time and on response size, and limits on calls at
//! once and calls a minute. An MCP server's tools are used only if their schema still hashes to the owner's pin.

#![cfg_attr(test, allow(clippy::expect_used, clippy::unwrap_used, clippy::panic))]

mod address;
mod gate;
mod http;
mod mcp;
mod secrets;

use std::collections::{BTreeMap, BTreeSet};
use std::net::IpAddr;
use std::sync::{Arc, OnceLock};
use std::time::Duration;

use agent_domain::{AuthDecl, ConnectorDecl, ConnectorKind, Dispatch, Request, Response, Target};
use agent_ports::BoxFuture;
use reqwest::header::{HeaderName, HeaderValue};

pub use mcp::ToolChange;
pub use secrets::Secrets;

const DEFAULT_TIMEOUT_MS: u32 = 10_000;
const DEFAULT_MAX_RESPONSE_BYTES: u32 = 256 * 1024;
const DEFAULT_MAX_CONCURRENT: u32 = 4;
const DEFAULT_PER_MINUTE: u32 = 30;

/// How the clients behave beyond what a contract says.
#[derive(Debug, Clone, Copy)]
pub struct Options {
    /// Lets a connector use plain `http`. Only for tests against a local server; a host leaves it off.
    pub allow_plain_http: bool,
    /// Whether a server may be called at this address. Asked about the address the name resolved to, on every new
    /// connection, so a name that starts pointing at the host's own network is refused too.
    pub may_reach: fn(IpAddr) -> bool,
}

/// What every kind of connector has: where it is, who may use it, what it is allowed to spend and how it signs in.
pub(crate) struct Common {
    pub(crate) name: String,
    pub(crate) base: String,
    pub(crate) audiences: BTreeSet<String>,
    pub(crate) timeout: Duration,
    pub(crate) max_bytes: usize,
    pub(crate) auth: Option<(HeaderName, HeaderValue)>,
    pub(crate) gate: gate::Gate,
}

impl Common {
    fn new(decl: &ConnectorDecl, secrets: &Secrets, options: Options) -> Result<Self, String> {
        let base = decl.url.trim_end_matches('/').to_owned();
        if !base.starts_with("https://")
            && !(options.allow_plain_http && base.starts_with("http://"))
        {
            return Err(format!("connector `{}` must use https", decl.name));
        }
        // A literal address is never looked up, so the resolver would not see it.
        if address::literal(&base).is_some_and(|ip| !(options.may_reach)(ip)) {
            return Err(format!(
                "connector `{}` names an address on a private network",
                decl.name
            ));
        }
        let auth = match &decl.auth {
            AuthDecl::None => None,
            AuthDecl::Bearer { secret } => Some((
                reqwest::header::AUTHORIZATION,
                secret_value(secrets, secret, "Bearer ")?,
            )),
            AuthDecl::Header { name, secret } => Some((
                HeaderName::from_bytes(name.as_bytes())
                    .map_err(|_| format!("`{name}` is not a header name"))?,
                secret_value(secrets, secret, "")?,
            )),
        };
        let timeout =
            Duration::from_millis(u64::from(decl.timeout_ms.unwrap_or(DEFAULT_TIMEOUT_MS)));
        Ok(Self {
            name: decl.name.clone(),
            base,
            audiences: decl.audiences.iter().cloned().collect(),
            timeout,
            max_bytes: decl
                .max_response_bytes
                .unwrap_or(DEFAULT_MAX_RESPONSE_BYTES) as usize,
            auth,
            gate: gate::Gate::new(
                decl.max_concurrent.unwrap_or(DEFAULT_MAX_CONCURRENT),
                decl.per_minute.unwrap_or(DEFAULT_PER_MINUTE),
            ),
        })
    }

    /// Refuses a request made for an audience the connector was not declared for.
    pub(crate) fn admit(&self, request: &Request) -> Result<(), String> {
        if self.audiences.contains(&request.audience) {
            Ok(())
        } else {
            Err(format!(
                "connector `{}` is not open to the {} audience",
                self.name, request.audience
            ))
        }
    }
}

fn secret_value(secrets: &Secrets, name: &str, prefix: &str) -> Result<HeaderValue, String> {
    let value = secrets
        .get(name)
        .ok_or_else(|| format!("the host holds no secret `{name}`"))?;
    let mut header = HeaderValue::from_str(&format!("{prefix}{value}"))
        .map_err(|_| format!("secret `{name}` cannot be sent as a header"))?;
    // Keeps the value out of debug output and out of an HTTP/2 header table that logs.
    header.set_sensitive(true);
    Ok(header)
}

/// What the connector table holds for one declared connector.
enum Entry {
    Http(http::Http),
    Mcp(mcp::Mcp),
    /// Declared but not usable, with why: a missing secret, a bad URL. Every call says so.
    Unavailable(String),
}

/// How one declared connector stands, for the owner's screen.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Condition {
    /// Set up; for an MCP server, connected with every pinned schema as approved.
    Ready,
    /// An MCP server nothing has called yet, so its schemas have not been compared with the pins.
    NotTried,
    /// Declared but not usable, with why.
    Unavailable(String),
    /// An MCP server offering these pinned tools with another schema (or not at all): they stay off.
    Changed(Vec<String>),
}

/// Every connector the loaded contracts declare, and the clients that reach them.
pub struct Connectors {
    table: OnceLock<BTreeMap<(String, String), Entry>>,
    secrets: Secrets,
    options: Options,
    client: reqwest::Client,
}

impl Connectors {
    /// Clients that sign in with `secrets`. Nothing is reachable until [`Connectors::register`].
    pub fn new(secrets: Secrets, options: Options) -> Result<Self, String> {
        let client = reqwest::Client::builder()
            // A redirect would carry the call (and its secret) to an origin nobody allowed.
            .redirect(reqwest::redirect::Policy::none())
            .dns_resolver(Arc::new(address::Vetted(options.may_reach)))
            .user_agent("agent-connect/0.1")
            .build()
            .map_err(|error| error.to_string())?;
        Ok(Self {
            table: OnceLock::new(),
            secrets,
            options,
            client,
        })
    }

    /// Takes the connectors of every loaded domain, as `(domain name, connectors)`. A connector that cannot be set up (a secret
    /// the host does not hold) stays in the table and refuses its calls with the reason. Only the first call counts.
    pub fn register<'a>(
        &self,
        domains: impl IntoIterator<Item = (&'a str, &'a [ConnectorDecl])>,
    ) -> Result<(), &'static str> {
        let mut table = BTreeMap::new();
        for (domain, connectors) in domains {
            for decl in connectors {
                let entry = match Common::new(decl, &self.secrets, self.options) {
                    Err(why) => Entry::Unavailable(why),
                    Ok(common) => match decl.kind {
                        ConnectorKind::Http => Entry::Http(http::Http::new(common, decl)),
                        ConnectorKind::Mcp => Entry::Mcp(mcp::Mcp::new(common, decl)),
                    },
                };
                table.insert((domain.to_owned(), decl.name.clone()), entry);
            }
        }
        self.table
            .set(table)
            .map_err(|_| "the connectors were registered twice")
    }

    /// How every registered connector stands, as `(domain, connector, condition)` in name order.
    pub fn conditions(&self) -> Vec<(String, String, Condition)> {
        let Some(table) = self.table.get() else {
            return Vec::new();
        };
        table
            .iter()
            .map(|((domain, connector), entry)| {
                let condition = match entry {
                    Entry::Http(_) => Condition::Ready,
                    Entry::Mcp(mcp) => mcp.condition(),
                    Entry::Unavailable(why) => Condition::Unavailable(why.clone()),
                };
                (domain.clone(), connector.clone(), condition)
            })
            .collect()
    }

    /// The pinned tools each MCP server offers differently from their pin, as `(domain, connector, changes)`.
    pub fn changes(&self) -> Vec<(String, String, Vec<ToolChange>)> {
        let Some(table) = self.table.get() else {
            return Vec::new();
        };
        table
            .iter()
            .filter_map(|((domain, connector), entry)| match entry {
                Entry::Mcp(mcp) => Some((domain.clone(), connector.clone(), mcp.changes())),
                _ => None,
            })
            .filter(|(_, _, changes)| !changes.is_empty())
            .collect()
    }

    /// Gives back the approvals the owner made before a restart, as `(domain, connector, tool, schema hash)`. Call after
    /// [`Connectors::register`]; an approval for a connector that is no longer declared is ignored.
    pub fn restore_approvals(
        &self,
        approvals: impl IntoIterator<Item = (String, String, String, String)>,
    ) {
        let Some(table) = self.table.get() else {
            return;
        };
        for (domain, connector, tool, hash) in approvals {
            if let Some(Entry::Mcp(mcp)) = table.get(&(domain, connector)) {
                mcp.restore([(tool, hash)]);
            }
        }
    }

    /// The owner approves the schema an MCP server now offers for a pinned tool. See [`mcp::Mcp::approve`].
    pub async fn approve(
        &self,
        domain: &str,
        connector: &str,
        tool: &str,
        schema_sha256: &str,
    ) -> Result<(), String> {
        match self.entry(domain, connector)? {
            Entry::Mcp(mcp) => mcp.approve(tool, schema_sha256).await,
            _ => Err(format!("connector `{connector}` is not an MCP server")),
        }
    }

    fn entry(&self, domain: &str, connector: &str) -> Result<&Entry, String> {
        self.table
            .get()
            .ok_or_else(|| "the connectors are not ready yet".to_owned())?
            .get(&(domain.to_owned(), connector.to_owned()))
            .ok_or_else(|| format!("no connector `{connector}` in domain `{domain}`"))
    }
}

impl Dispatch for Connectors {
    fn send(&self, request: Request) -> BoxFuture<'_, Result<Response, String>> {
        Box::pin(async move {
            match request.target.clone() {
                Target::Host => {
                    Err("the app's own routes are not reached through a connector".to_owned())
                }
                Target::Connector { domain, connector } => {
                    match self.entry(&domain, &connector)? {
                        Entry::Http(http) => http.send(&self.client, request).await,
                        Entry::Mcp(_) => Err(format!("connector `{connector}` is an MCP server")),
                        Entry::Unavailable(why) => Err(why.clone()),
                    }
                }
                Target::Mcp {
                    domain,
                    connector,
                    tool,
                } => match self.entry(&domain, &connector)? {
                    Entry::Mcp(mcp) => mcp.call(&self.client, &tool, request).await,
                    Entry::Http(_) => Err(format!("connector `{connector}` is a web API")),
                    Entry::Unavailable(why) => Err(why.clone()),
                },
            }
        })
    }
}

/// A transport failure in words that cannot carry the address or a header.
pub(crate) fn describe(error: &reqwest::Error) -> String {
    if error.is_timeout() {
        "the server did not answer in time".to_owned()
    } else if error.is_connect() {
        "could not connect to the server".to_owned()
    } else {
        "the request to the server failed".to_owned()
    }
}

/// [`describe`] for a request that may have a lasting effect: unless it never left, the server may have done it.
pub(crate) fn describe_sent(error: &reqwest::Error, once: Option<&str>) -> String {
    let said = describe(error);
    if once.is_none() || error.is_connect() {
        return said;
    }
    format!("{said}, and may have done what it was asked all the same: look before asking again")
}

/// The body read in full up to `max` bytes; a longer one is refused rather than cut, so a half answer is never taken for a whole one.
pub(crate) async fn read_capped(
    mut response: reqwest::Response,
    max: usize,
) -> Result<Vec<u8>, String> {
    let too_large = || format!("the response is larger than the {max} bytes allowed");
    if response
        .content_length()
        .is_some_and(|len| len > max as u64)
    {
        return Err(too_large());
    }
    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(|e| describe(&e))? {
        if body.len() + chunk.len() > max {
            return Err(too_large());
        }
        body.extend_from_slice(&chunk);
    }
    Ok(body)
}

/// A response body as the JSON it is, or as text when it is not.
pub(crate) fn body_value(bytes: &[u8]) -> serde_json::Value {
    serde_json::from_slice(bytes)
        .unwrap_or_else(|_| serde_json::Value::String(String::from_utf8_lossy(bytes).into_owned()))
}

/// Whether `path` is `prefix` or lies below it, segment by segment.
pub(crate) fn under(prefix: &str, path: &str) -> bool {
    path.strip_prefix(prefix)
        .is_some_and(|rest| rest.is_empty() || prefix.ends_with('/') || rest.starts_with('/'))
}
