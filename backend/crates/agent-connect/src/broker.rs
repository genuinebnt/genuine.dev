//! Where a connector's credential comes from (docs/AGENT-PLAN.md §24). A contract names one; it never holds one. The host's
//! broker hands the value over at the moment of a call, to the domain and tool it belongs to, and nothing keeps it after.

use std::collections::BTreeMap;
use std::fmt;

/// A credential's value. Its `Debug` does not show it.
#[derive(Clone)]
pub struct Credential(String);

impl Credential {
    /// Wraps a value read from where the host keeps it.
    pub fn new(value: impl Into<String>) -> Self {
        Self(value.into())
    }

    pub(crate) fn expose(&self) -> &str {
        &self.0
    }
}

impl fmt::Debug for Credential {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("Credential(hidden)")
    }
}

/// Who is about to spend a credential, and on what.
#[derive(Debug, Clone, Copy)]
pub struct Spender<'a> {
    /// The domain whose contract declares the connector.
    pub domain: &'a str,
    /// The connector.
    pub connector: &'a str,
    /// The MCP tool or the web API path being called; `None` for connecting and listing what a server offers.
    pub calls: Option<&'a str>,
}

/// Resolves a named credential when a call is made. The host decides who may spend which one, and answers with words that
/// never hold the value.
pub trait CredentialBroker: Send + Sync {
    /// The credential called `name`, if `spender` may have it.
    fn resolve(&self, name: &str, spender: Spender<'_>) -> Result<Credential, String>;
}

/// Credentials the host was started with, by name: any contract that names one may spend it. Its `Debug` shows names only.
#[derive(Clone, Default)]
pub struct Secrets(BTreeMap<String, String>);

impl Secrets {
    /// The secrets in `values`, name to value.
    pub fn new(values: BTreeMap<String, String>) -> Self {
        Self(values)
    }

    /// The names held.
    pub fn names(&self) -> impl Iterator<Item = &str> {
        self.0.keys().map(String::as_str)
    }

    /// The values held, for a host that masks them in what it sends or writes down.
    pub fn values(&self) -> impl Iterator<Item = &str> {
        self.0.values().map(String::as_str)
    }
}

impl CredentialBroker for Secrets {
    fn resolve(&self, name: &str, _spender: Spender<'_>) -> Result<Credential, String> {
        self.0
            .get(name)
            .map(Credential::new)
            .ok_or_else(|| format!("the host holds no secret `{name}`"))
    }
}

impl fmt::Debug for Secrets {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_list().entries(self.0.keys()).finish()
    }
}
