//! What the assistant is made of, for the owner's Packs and agents screen (docs/AGENT-PLAN.md §36): the contracts that were
//! accepted, the tools and agents each brings, the outside servers they reach and how those stand, and the contracts that
//! were refused. It only reads what boot already loaded, so it needs no database and cannot change anything.

use std::collections::{BTreeMap, BTreeSet};

use agent_connect::{Condition, ToolChange};
use agent_domain::{Binding, ConnectorKind, Loaded, Quota};
use serde::Serialize;

#[derive(Debug, Serialize)]
pub struct Catalogue {
    pub packs: Vec<Pack>,
    pub agents: Vec<AgentRow>,
    pub connectors: Vec<ConnectorRow>,
    /// Extra contracts that were found and not accepted, with why.
    pub refused: Vec<Refused>,
}

#[derive(Debug, Serialize)]
pub struct Pack {
    pub name: String,
    pub version: u32,
    pub description: String,
    /// Shipped with the app, as against read from the owner's folder of extra contracts or connected by them.
    pub built_in: bool,
    /// A tool server the owner connected in Settings.
    pub server: bool,
    /// What the host must provide for it.
    pub needs: Vec<String>,
    pub tools: Vec<ToolRow>,
    pub memory_scopes: Vec<String>,
    /// What each audience may use in a day, where this contract sets a limit.
    pub quota: BTreeMap<String, Quota>,
    /// Whether the owner can switch it off: not a pack that holds an agent.
    pub switchable: bool,
    /// Whether the owner's assistant is given its tools.
    pub on: bool,
}

#[derive(Debug, Serialize)]
pub struct ToolRow {
    pub name: String,
    pub title: Option<String>,
    pub tier: agent_spec::Tier,
    pub effect: agent_core::EffectClass,
    pub audiences: Vec<String>,
    pub requires_owner: bool,
    /// Whether calls to it are allowed; the owner may switch a misbehaving tool off for everyone.
    pub on: bool,
    /// When it is on for only some runs: how many in a hundred.
    pub share: Option<u8>,
    /// For a tool the browser runs: the action in the browser's registry. The run's frame names only the tool, so the browser
    /// finds the action here.
    pub client_action: Option<String>,
    /// For a sandboxed tool: what the owner reviews before it is on.
    pub sandbox: Option<SandboxRow>,
}

/// A sandboxed (WASM) tool as the review screen shows it: what the contract allows next to what the module itself says.
#[derive(Debug, Serialize)]
pub struct SandboxRow {
    pub module: String,
    pub sha256: String,
    pub bytes: usize,
    /// The host functions the contract lets it call, each a request to a route.
    pub allowed: Vec<SandboxImport>,
    /// What the module imports, as it says; a name the contract did not declare is refused at load.
    pub imports: Vec<String>,
    pub exports: Vec<String>,
    /// False when the file is missing or is not a module.
    pub readable: bool,
    pub fuel: u64,
    pub memory_pages: u32,
    pub host_calls: u32,
    pub timeout_ms: Option<u32>,
    pub output_cap_bytes: Option<u32>,
}

#[derive(Debug, Serialize)]
pub struct SandboxImport {
    pub name: String,
    pub verb: String,
    pub path: String,
}

#[derive(Debug, Serialize)]
pub struct AgentRow {
    pub name: String,
    pub domain: String,
    pub audience: String,
    pub version: u32,
    pub packs: Vec<String>,
    pub tier_ceiling: agent_spec::Tier,
    pub steps: Option<u32>,
}

#[derive(Debug, Serialize)]
pub struct ConnectorRow {
    pub domain: String,
    pub name: String,
    /// `http` or `mcp`.
    pub kind: &'static str,
    /// Scheme and host only: the rest of the address can carry a key.
    pub origin: String,
    pub audiences: Vec<String>,
    /// `ready`, `not_tried`, `unavailable` or `changed`.
    pub state: &'static str,
    /// Why it is unavailable, or which pinned tools stay off.
    pub detail: Vec<String>,
    /// How many MCP tools the contract pinned.
    pub pinned: usize,
    /// The pinned tools the server offers differently now, with the hash of what it offers, so the owner can approve that.
    pub changes: Vec<Change>,
}

#[derive(Debug, Serialize)]
pub struct Change {
    pub tool: String,
    /// `None` when the server no longer offers the tool, so there is nothing to approve.
    pub offered_sha256: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct Refused {
    pub name: String,
    pub why: String,
}

fn origin_of(address: &str) -> String {
    reqwest::Url::parse(address)
        .map(|url| url.origin().ascii_serialization())
        .unwrap_or_else(|_| "an address that does not read".to_owned())
}

fn state_words(condition: &Condition) -> (&'static str, Vec<String>) {
    match condition {
        Condition::Ready => ("ready", Vec::new()),
        Condition::NotTried => ("not_tried", Vec::new()),
        Condition::Unavailable(why) => ("unavailable", vec![why.clone()]),
        Condition::Changed(tools) => ("changed", tools.clone()),
    }
}

/// What the owner set for individual tools: the ones switched off, and the share of runs the others are on for.
pub struct ToolStates<'a> {
    pub off: &'a BTreeSet<String>,
    pub shares: &'a BTreeMap<String, u8>,
}

/// The accepted contracts, by where they came from.
pub struct Accepted<'a> {
    pub contracts: &'a [Loaded],
    /// The first this many ship with the app.
    pub built_in: usize,
    /// Those after them, up to here, came from the owner's folder, and the rest are the servers they connected.
    pub own: usize,
}

pub fn build(
    accepted: &Accepted<'_>,
    refused: &[(String, String)],
    conditions: &[(String, String, Condition)],
    changes: &[(String, String, Vec<ToolChange>)],
    off: &BTreeSet<String>,
    tools: &ToolStates<'_>,
) -> Catalogue {
    let Accepted {
        contracts,
        built_in,
        own,
    } = *accepted;
    let mut packs = Vec::new();
    let mut agents = Vec::new();
    let mut connectors = Vec::new();
    for (index, loaded) in contracts.iter().enumerate() {
        let contract = &loaded.contract;
        packs.push(Pack {
            name: contract.domain.clone(),
            version: contract.version,
            description: contract.description.clone(),
            built_in: index < built_in,
            server: index >= own,
            needs: contract.needs.clone(),
            tools: contract
                .tools
                .iter()
                .map(|tool| ToolRow {
                    name: tool.name.to_string(),
                    title: tool.title.clone(),
                    tier: tool.tier,
                    effect: tool.effect,
                    audiences: tool.audiences.clone(),
                    requires_owner: tool.requires_owner,
                    on: !tools.off.contains(tool.name.as_str()),
                    share: tools.shares.get(tool.name.as_str()).copied(),
                    client_action: match &tool.bind {
                        Binding::Client { action } => Some(action.clone()),
                        _ => None,
                    },
                    sandbox: sandbox_row(loaded, tool),
                })
                .collect(),
            memory_scopes: contract
                .memory
                .scopes
                .iter()
                .map(|scope| scope.name.clone())
                .collect(),
            quota: contract.runs.quota.clone(),
            switchable: contract.agents.is_empty(),
            on: !off.contains(&contract.domain),
        });
        for decl in &contract.agents {
            agents.push(AgentRow {
                name: decl.spec.name.clone(),
                domain: contract.domain.clone(),
                audience: decl.audience.clone(),
                version: decl.spec.version,
                packs: decl.spec.packs.clone(),
                tier_ceiling: decl.spec.tier_ceiling,
                steps: decl.spec.limits.steps,
            });
        }
        // A connected server has its own list, with what the owner can do about it.
        if index >= own {
            continue;
        }
        for decl in &contract.connectors {
            let condition = conditions
                .iter()
                .find(|(domain, name, _)| *domain == contract.domain && *name == decl.name)
                .map_or(&Condition::NotTried, |(_, _, condition)| condition);
            let (state, detail) = state_words(condition);
            connectors.push(ConnectorRow {
                domain: contract.domain.clone(),
                name: decl.name.clone(),
                kind: match decl.kind {
                    ConnectorKind::Http => "http",
                    ConnectorKind::Mcp => "mcp",
                },
                origin: origin_of(&decl.url),
                audiences: decl.audiences.clone(),
                state,
                detail,
                pinned: decl.pinned_tools.len(),
                changes: changes
                    .iter()
                    .find(|(domain, name, _)| *domain == contract.domain && *name == decl.name)
                    .map(|(_, _, found)| {
                        found
                            .iter()
                            .map(|change| Change {
                                tool: change.tool.clone(),
                                offered_sha256: change.offered_sha256.clone(),
                            })
                            .collect()
                    })
                    .unwrap_or_default(),
            });
        }
    }
    Catalogue {
        packs,
        agents,
        connectors,
        refused: refused
            .iter()
            .map(|(name, why)| Refused {
                name: name.clone(),
                why: why.clone(),
            })
            .collect(),
    }
}

fn sandbox_row(loaded: &Loaded, tool: &agent_domain::ToolDecl) -> Option<SandboxRow> {
    let Binding::Wasm {
        module,
        sha256,
        imports,
        limits,
    } = &tool.bind
    else {
        return None;
    };
    let bytes = loaded.wasm_modules.get(module);
    let described = bytes.and_then(|bytes| agent_wasm::describe(bytes));
    Some(SandboxRow {
        module: module.clone(),
        sha256: sha256.clone(),
        bytes: bytes.map_or(0, |bytes| bytes.len()),
        allowed: imports
            .iter()
            .map(|import| SandboxImport {
                name: import.name.clone(),
                verb: format!("{:?}", import.verb).to_lowercase(),
                path: import.path.clone(),
            })
            .collect(),
        readable: described.is_some(),
        imports: described
            .as_ref()
            .map(|d| d.imports.clone())
            .unwrap_or_default(),
        exports: described.map(|d| d.exports).unwrap_or_default(),
        fuel: limits.fuel.unwrap_or(agent_domain::DEFAULT_FUEL),
        memory_pages: limits
            .memory_pages
            .unwrap_or(agent_domain::DEFAULT_MEMORY_PAGES),
        host_calls: limits
            .host_calls
            .unwrap_or(agent_domain::DEFAULT_HOST_CALLS),
        timeout_ms: tool.timeout_ms,
        output_cap_bytes: tool.output_cap_bytes,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn origin_drops_the_path_and_the_query() {
        assert_eq!(
            origin_of("https://notes.example.com/mcp?key=secret"),
            "https://notes.example.com"
        );
    }

    #[test]
    fn a_changed_server_names_the_tools_that_stay_off() {
        let (state, detail) = state_words(&Condition::Changed(vec!["search".to_owned()]));
        assert_eq!((state, detail), ("changed", vec!["search".to_owned()]));
    }
}
