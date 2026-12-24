//! Connectors, memory and run settings: the parts of a contract that reach outside the domain or last beyond a run. Each
//! check refuses what the host did not allow and reports every problem found.

use std::collections::{BTreeMap, BTreeSet};

use crate::{
    AudienceCaps, AuthDecl, ConnectorDecl, ConnectorKind, DomainContract, HostBindings,
    MemoryScope, ToolDecl,
};
use agent_core::EffectClass;

fn is_label(text: &str) -> bool {
    !text.is_empty()
        && text.len() <= 64
        && text.starts_with(|c: char| c.is_ascii_lowercase())
        && text
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || matches!(c, '_' | '-'))
}

fn is_secret_name(text: &str) -> bool {
    !text.is_empty()
        && text.len() <= 64
        && text.starts_with(|c: char| c.is_ascii_uppercase())
        && text
            .chars()
            .all(|c| c.is_ascii_uppercase() || c.is_ascii_digit() || c == '_')
}

/// What keeps `url` from being an address the host lets a connector point at.
fn url_problem(url: &str, host: &HostBindings) -> Option<String> {
    let plain = host.allow_plain_http && url.starts_with("http://");
    if !plain && let Some(problem) = address_problem(url) {
        return Some(problem);
    }
    let allowed = host.allowed_origins.iter().any(|origin| {
        url == origin
            || url
                .strip_prefix(origin.as_str())
                .is_some_and(|rest| rest.starts_with(['/', '?']))
    });
    (!allowed).then(|| "is not on an origin the host allows".into())
}

/// Why `url` is not the `https` address of a public host.
fn address_problem(url: &str) -> Option<String> {
    let Some(rest) = url.strip_prefix("https://") else {
        return Some("must start with https://".into());
    };
    let authority = rest.split(['/', '?', '#']).next().unwrap_or_default();
    let name = authority
        .rsplit_once(':')
        .map_or(authority, |(name, _)| name);
    let ip_like = name.starts_with('[') || name.chars().all(|c| c.is_ascii_digit() || c == '.');
    if authority.is_empty()
        || authority.contains('@')
        || url.chars().any(|c| c.is_whitespace() || c.is_control())
        || ip_like
        || name == "localhost"
        || name.ends_with(".local")
        || name.ends_with(".internal")
    {
        return Some("must name a public host: no credentials, address literals, localhost or internal names".into());
    }
    None
}

/// Checks every connector and returns the sound ones by name.
pub(crate) fn check_connectors<'a>(
    contract: &'a DomainContract,
    host: &HostBindings,
    limits: &BTreeMap<String, AudienceCaps>,
    problems: &mut Vec<String>,
) -> BTreeMap<&'a str, &'a ConnectorDecl> {
    let mut sound = BTreeMap::new();
    for connector in &contract.connectors {
        let before = problems.len();
        let what = format!("connector {}", connector.name);
        if !is_label(&connector.name) {
            problems.push(format!(
                "{what}: the name must be lower-case letters, digits, `_` or `-`"
            ));
        }
        if sound.contains_key(connector.name.as_str()) {
            problems.push(format!("{what}: the name is used twice"));
        }
        if let Some(problem) = url_problem(&connector.url, host) {
            problems.push(format!("{what}: the url {problem}"));
        }
        let secret = |name: &str, problems: &mut Vec<String>| {
            if !is_secret_name(name) {
                problems.push(format!("{what}: `{name}` is not a secret's name (capitals, digits and `_`); never put a secret's value in a contract"));
                return;
            }
            let Some(granted) = host.secrets.get(name) else {
                problems.push(format!("{what}: the host holds no secret `{name}`"));
                return;
            };
            for audience in connector.audiences.iter().filter(|a| !granted.contains(*a)) {
                problems.push(format!(
                    "{what}: serves `{audience}`, which the host does not let spend secret `{name}`"
                ));
            }
        };
        match &connector.auth {
            AuthDecl::None => {}
            AuthDecl::Bearer { secret: name } => secret(name, problems),
            AuthDecl::Header {
                name,
                secret: value,
            } => {
                if name.is_empty() || !name.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
                    problems.push(format!("{what}: `{name}` is not a header name"));
                }
                secret(value, problems);
            }
        }
        if connector.audiences.is_empty() {
            problems.push(format!("{what}: lists no audience"));
        }
        for audience in &connector.audiences {
            match limits.get(audience) {
                None => problems.push(format!(
                    "{what}: audience `{audience}` is not one the host serves"
                )),
                Some(caps) if caps.max_effect < EffectClass::External => {
                    problems.push(format!(
                        "{what}: open to `{audience}`, which may not reach outside the host"
                    ));
                }
                Some(_) => {}
            }
        }
        match connector.kind {
            ConnectorKind::Http => {
                if connector.allow_paths.is_empty() {
                    problems.push(format!(
                        "{what}: a web API needs allow_paths, so it is never a general proxy"
                    ));
                }
                for path in &connector.allow_paths {
                    if !path.starts_with('/') || path.contains("..") {
                        problems.push(format!(
                            "{what}: allow_path `{path}` must start with `/` and not climb"
                        ));
                    }
                }
                if !connector.pinned_tools.is_empty() {
                    problems.push(format!("{what}: pinned_tools belong to an MCP server"));
                }
            }
            ConnectorKind::Mcp => {
                if connector.pinned_tools.is_empty() {
                    problems.push(format!("{what}: an MCP server needs pinned_tools; any tool not listed does not exist"));
                }
                if !connector.allow_paths.is_empty() {
                    problems.push(format!("{what}: allow_paths belong to a web API"));
                }
                let mut seen = BTreeSet::new();
                for pinned in &connector.pinned_tools {
                    let hex = pinned.schema_sha256.len() == 64
                        && pinned
                            .schema_sha256
                            .chars()
                            .all(|c| c.is_ascii_digit() || ('a'..='f').contains(&c));
                    if !hex {
                        problems.push(format!(
                            "{what}: tool {} needs schema_sha256 as 64 lower-case hex digits",
                            pinned.name
                        ));
                    }
                    if !seen.insert(pinned.name.as_str()) {
                        problems.push(format!("{what}: tool {} is pinned twice", pinned.name));
                    }
                }
            }
        }
        for (field, value) in [
            ("timeout_ms", connector.timeout_ms),
            ("max_response_bytes", connector.max_response_bytes),
            ("max_concurrent", connector.max_concurrent),
            ("per_minute", connector.per_minute),
        ] {
            if value == Some(0) {
                problems.push(format!("{what}: {field} must be more than zero"));
            }
        }
        if problems.len() == before {
            sound.insert(connector.name.as_str(), connector);
        }
    }
    sound
}

/// A tool bound to a connector reaches outside, so it says so, and only for audiences the connector serves.
pub(crate) fn check_outside(
    tool: &ToolDecl,
    connector: &ConnectorDecl,
    problems: &mut Vec<String>,
) {
    let name = &tool.name;
    if tool.effect != EffectClass::External {
        problems.push(format!(
            "{name}: a tool that uses connector `{}` must have effect external",
            connector.name
        ));
    }
    for audience in tool
        .audiences
        .iter()
        .filter(|a| !connector.audiences.contains(a))
    {
        problems.push(format!(
            "{name}: open to `{audience}`, which connector `{}` does not serve",
            connector.name
        ));
    }
}

/// Checks the memory scopes and returns them by name.
pub(crate) fn check_memory<'a>(
    contract: &'a DomainContract,
    host: &HostBindings,
    limits: &BTreeMap<String, AudienceCaps>,
    problems: &mut Vec<String>,
) -> BTreeMap<String, &'a MemoryScope> {
    let mut scopes = BTreeMap::new();
    for scope in &contract.memory.scopes {
        let what = format!("memory scope {}", scope.name);
        if !is_label(&scope.name) {
            problems.push(format!(
                "{what}: the name must be lower-case letters, digits, `_` or `-`"
            ));
        }
        if host.memory_scopes.contains_key(&scope.name) {
            problems.push(format!("{what}: the host already has a scope of this name"));
        }
        if scopes.insert(scope.name.clone(), scope).is_some() {
            problems.push(format!("{what}: the name is used twice"));
        }
        if scope.read.is_empty() {
            problems.push(format!("{what}: nobody may read it"));
        }
        for audience in scope.read.iter().chain(&scope.propose) {
            if !limits.contains_key(audience) {
                problems.push(format!(
                    "{what}: audience `{audience}` is not one the host serves"
                ));
            }
        }
        for audience in scope.propose.iter().filter(|a| !scope.read.contains(a)) {
            problems.push(format!(
                "{what}: `{audience}` may propose to it but not read it"
            ));
        }
        if scope.retention_days == Some(0) {
            problems.push(format!("{what}: retention_days must be more than zero"));
        }
    }
    scopes
}

/// Checks the run settings.
pub(crate) fn check_runs(
    contract: &DomainContract,
    limits: &BTreeMap<String, AudienceCaps>,
    problems: &mut Vec<String>,
) {
    let runs = &contract.runs;
    for (audience, quota) in &runs.quota {
        let what = format!("runs: quota for `{audience}`");
        let Some(caps) = limits.get(audience) else {
            problems.push(format!("{what}: the host does not serve this audience"));
            continue;
        };
        if quota.is_unlimited() {
            problems.push(format!("{what} sets no limit"));
        }
        for field in quota.zeroed() {
            problems.push(format!("{what}: {field} must be more than zero"));
        }
        for field in quota.above(&caps.quota) {
            problems.push(format!(
                "{what}: {field} is above the host's ceiling; a contract can only lower it"
            ));
        }
    }
    if runs.retention_days == Some(0) {
        problems.push("runs: retention_days must be more than zero".into());
    }
    for (audience, live) in &runs.max_live {
        if !limits.contains_key(audience) {
            problems.push(format!(
                "runs: max_live names audience `{audience}`, which the host does not serve"
            ));
        }
        if *live == 0 {
            problems.push(format!(
                "runs: max_live for `{audience}` must be more than zero"
            ));
        }
    }
}
