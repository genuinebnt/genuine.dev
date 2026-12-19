//! The assistant's tools, agents and prompts, read from the JSON contracts in `domains/` (docs/AGENT-PLAN.md §66).
//!
//! Each contract says what a domain offers and to which audience. This module is the host's side of the bargain: it
//! says what the app allows (the audiences and their limits, the model routes, the memory scope, the tools it wrote in
//! code and who may have each), checks every contract against that, and hands the assistant what its audience may use.
//! A contract can narrow what is granted here and never widen it.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::Arc;

use agent_core::{EffectClass, Limits};
use agent_domain::{
    AudienceCaps, Domain, DomainContract, HostBindings, HostScope, HostTool, Loaded, PathGrant,
    Quota,
};
use agent_pack::{CompiledSpec, PackSet};
use agent_ports::Tool;
use agent_spec::Tier;
use agent_spec::prompt::SegmentKind;
use sqlx::PgPool;

use super::admin_ops;
use super::admin_pack;
use super::assistant::Audience;
use super::dir_files::DirFiles;
use super::router_port::{LateRouter, RouterPort};
use super::{memory_pack, site_pack};
use crate::error::AppError;

/// The built-in domains, in the order they are checked.
const BUILT_IN: [&str; 4] = [
    include_str!("domains/site/domain.json"),
    include_str!("domains/memory/domain.json"),
    include_str!("domains/admin/domain.json"),
    include_str!("domains/assistant/domain.json"),
];

/// The public routes a tool may read, for the owner and for visitors alike: what the site shows everyone, by exact route
/// template. Nothing here answers differently to the owner's token.
const PUBLIC_READS: &[&str] = &[
    "/posts",
    "/posts/{slug}",
    "/til",
    "/til/{slug}",
    "/wiki",
    "/wiki/{slug}",
    "/pages/{slug}",
    "/series",
    "/series/{slug}",
    "/topics",
    "/search",
    "/suggest",
    "/popular",
    "/featured",
    "/graph",
];

fn config_error(what: &str, error: impl std::fmt::Display) -> AppError {
    AppError::Config(format!("the assistant's {what} is invalid: {error}"))
}

/// The contracts, read once at boot, and the guests' roster built from them.
pub struct AgentDomains {
    contracts: Vec<Loaded>,
    router: LateRouter,
    /// Built once, so its tool caches (the site's reads) are shared by every visitor's run. The owner's roster is built per
    /// run because its admin tools hold that request's port, so its caches last one run.
    guest: Roster,
    /// Extra contracts found in the folder that were not accepted, with why. They are logged at boot and never run.
    refused: Vec<(String, String)>,
}

/// What one run of one audience is built from.
#[derive(Clone)]
pub struct Roster {
    /// The tools to register: exactly those the audience may use.
    pub tools: Vec<Arc<dyn Tool>>,
    /// The packs the tools came from, to check against the registry.
    pub packs: PackSet,
    /// The agent for the audience, compiled against its limits and its tools.
    pub agent: CompiledSpec,
    /// The system prompt segments the audience is given.
    pub system_prompt: String,
}

impl AgentDomains {
    /// Reads the built-in contracts, then any extra ones in `extra_dir` (one folder each, holding a `domain.json`), and
    /// builds the guests' roster. A built-in that is not accepted is a mistake in the build, so this fails startup. An extra
    /// contract is the owner's: one that is not accepted is logged and left out, and the others keep running.
    pub fn load(pool: &PgPool, extra_dir: Option<&Path>) -> Result<Self, AppError> {
        let mut contracts: Vec<Loaded> = BUILT_IN
            .iter()
            .map(|text| {
                DomainContract::from_json(text).map(|contract| Loaded {
                    contract,
                    skill_files: Vec::new(),
                    prompt_files: Vec::new(),
                })
            })
            .collect::<Result<_, _>>()
            .map_err(|error| config_error("contracts", error))?;
        let router = LateRouter::default();
        let guest_port = Arc::new(RouterPort::visitor(router.clone()));
        build(&contracts, pool, guest_port.clone(), Audience::Guest, None)
            .map_err(|error| config_error("contracts", error))?;
        let mut refused = Vec::new();
        if let Some(dir) = extra_dir {
            for (name, loaded) in read_folder(dir, &mut refused) {
                if let Some(clash) = clash(&contracts, &loaded) {
                    refused.push((name, clash));
                    continue;
                }
                let mut with = contracts.clone();
                with.push(loaded);
                // Both audiences are tried: a contract that only fails for one would otherwise break that audience's runs.
                let tried =
                    [Audience::Guest, Audience::Admin]
                        .into_iter()
                        .try_for_each(|audience| {
                            build(&with, pool, guest_port.clone(), audience, None).map(|_| ())
                        });
                match tried {
                    Ok(()) => contracts = with,
                    Err(why) => refused.push((name, why)),
                }
            }
        }
        for (name, why) in &refused {
            tracing::error!(domain = %name, %why, "an agent contract was not accepted and is left out");
        }
        let guest = build(&contracts, pool, guest_port, Audience::Guest, None)
            .map_err(|error| config_error("contracts", error))?;
        Ok(Self {
            contracts,
            router,
            guest,
            refused,
        })
    }

    /// Hands over the app's router, which the assistants' endpoint tools go through. Called once, when the server has built it.
    pub fn attach_router(&self, router: axum::Router) -> Result<(), AppError> {
        self.router
            .attach(router)
            .map_err(|why| AppError::Config(why.to_owned()))
    }

    /// The port of one owner's run: the router with that owner's token.
    pub fn owner_port(&self, token: String) -> Arc<RouterPort> {
        Arc::new(RouterPort::owner(self.router.clone(), token))
    }

    /// Whether `audience` has an agent called `name`.
    pub fn has_agent(&self, audience: Audience, name: &str) -> bool {
        self.contracts.iter().any(|loaded| {
            loaded
                .contract
                .agents
                .iter()
                .any(|decl| decl.spec.name == name && decl.audience == audience.name())
        })
    }

    /// The contracts that were found but not accepted, with why.
    pub fn refused(&self) -> &[(String, String)] {
        &self.refused
    }

    /// What every visitor's assistant runs with: built at boot and shared.
    pub fn guest_roster(&self) -> Roster {
        self.guest.clone()
    }

    /// What the owner's assistant runs with, for its admin agent `agent` (the default when `None`). Built for the run around
    /// its `port`, because the admin tools reach the app as that owner.
    pub fn owner_roster(
        &self,
        pool: &PgPool,
        port: Arc<RouterPort>,
        agent: Option<&str>,
    ) -> Result<Roster, AppError> {
        build(&self.contracts, pool, port, Audience::Admin, agent)
            .map_err(|error| config_error("contracts", error))
    }
}

/// What `extra` takes that an earlier contract already has: its domain name or an agent's name. Without this the first
/// contract's agent would be run under a name the owner thinks belongs to the second.
fn clash(earlier: &[Loaded], extra: &Loaded) -> Option<String> {
    if earlier
        .iter()
        .any(|loaded| loaded.contract.domain == extra.contract.domain)
    {
        return Some(format!(
            "the domain name `{}` is already in use",
            extra.contract.domain
        ));
    }
    extra.contract.agents.iter().find_map(|agent| {
        earlier
            .iter()
            .flat_map(|loaded| &loaded.contract.agents)
            .any(|taken| taken.spec.name == agent.spec.name)
            .then(|| format!("the agent name `{}` is already in use", agent.spec.name))
    })
}

/// The extra contracts in `dir`, one per subfolder with a `domain.json`, in name order. A folder that cannot be read is
/// noted in `refused`.
fn read_folder(dir: &Path, refused: &mut Vec<(String, String)>) -> Vec<(String, Loaded)> {
    let mut found = Vec::new();
    let entries = match std::fs::read_dir(dir) {
        Ok(entries) => entries,
        Err(error) => {
            refused.push((dir.display().to_string(), error.to_string()));
            return found;
        }
    };
    let mut folders: Vec<_> = entries
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| path.join("domain.json").is_file())
        .collect();
    folders.sort();
    for folder in folders {
        let name = folder
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        let loaded = DirFiles::open(&folder)
            .map_err(|error| error.to_string())
            .and_then(|files| {
                let text = std::fs::read_to_string(folder.join("domain.json"))
                    .map_err(|error| error.to_string())?;
                DomainContract::load(&text, &files).map_err(|error| error.to_string())
            });
        match loaded {
            Ok(loaded) => found.push((name, loaded)),
            Err(why) => refused.push((name, why)),
        }
    }
    found
}

/// Checks the contracts against what this app allows and builds what `audience`'s assistant runs with. A problem comes back
/// as the text of what is wrong.
fn build(
    contracts: &[Loaded],
    pool: &PgPool,
    port: Arc<RouterPort>,
    audience: Audience,
    agent: Option<&str>,
) -> Result<Roster, String> {
    let host = host_bindings(pool, port).map_err(|error| error.to_string())?;
    let domains: Vec<Domain> = contracts
        .iter()
        .map(|loaded| loaded.assemble(&host))
        .collect::<Result<_, _>>()
        .map_err(|error| error.to_string())?;
    let name = audience.name();
    let tools = domains
        .iter()
        .flat_map(|domain| domain.tools_for(name).iter().cloned())
        .collect();
    let packs = PackSet::compose(
        domains
            .iter()
            .map(|domain| domain.manifest_for(name))
            .collect(),
        &host.provided,
    )
    .map_err(|error| error.to_string())?;
    let agent = agent.unwrap_or_else(|| audience.agent_name());
    let owner = domains
        .iter()
        .find(|domain| {
            domain
                .agents
                .iter()
                .any(|decl| decl.spec.name == agent && decl.audience == name)
        })
        .ok_or_else(|| format!("no domain has the {name} agent `{agent}`"))?;
    let compiled = owner
        .compile(agent, &packs)
        .map_err(|error| error.to_string())?;
    let mut segments = Vec::new();
    for segment in domains
        .iter()
        .flat_map(|domain| domain.prompts_for(name))
        .filter(|segment| segment.kind == SegmentKind::System)
    {
        segments.push(
            segment
                .render(&BTreeMap::new())
                .map_err(|error| error.to_string())?,
        );
    }
    Ok(Roster {
        tools,
        packs,
        agent: compiled.spec,
        system_prompt: segments.join("\n\n"),
    })
}

/// What the app allows contracts to do.
fn host_bindings(pool: &PgPool, port: Arc<RouterPort>) -> Result<HostBindings, AppError> {
    let mut host = HostBindings::new(port.clone(), Audience::all_caps());
    host.reads = PUBLIC_READS
        .iter()
        .map(|path| PathGrant::exact(*path, ["admin", "guest"]))
        // Each admin read by its exact template, so the reads left out of the table stay out whatever a contract writes.
        .chain(
            admin_ops::READS
                .iter()
                .map(|op| PathGrant::exact(op.path, ["admin"])),
        )
        .collect();
    host.max_effect = EffectClass::Propose;
    host.provided = site_pack::provided_capabilities();
    host.routes = [
        ("balanced".to_owned(), audiences(&["admin"])),
        ("fast".to_owned(), audiences(&["guest"])),
    ]
    .into();
    host.memory_scopes = [(
        "global".to_owned(),
        HostScope {
            read: audiences(&["admin"]),
            propose: audiences(&["admin"]),
        },
    )]
    .into();
    let coded = |tools: Vec<Arc<dyn Tool>>, tier: Tier, who: &[&str]| -> Vec<HostTool> {
        tools
            .into_iter()
            .map(|tool| HostTool {
                tool,
                tier,
                audiences: audiences(who),
            })
            .collect()
    };
    let site = site_pack::tools(pool).map_err(|error| config_error("tools", error))?;
    let memory = memory_pack::tools(pool).map_err(|error| config_error("tools", error))?;
    let admin = admin_pack::tools(port).map_err(|error| config_error("tools", error))?;
    host.host_tools = [
        coded(site, Tier::T0, &["admin", "guest"]),
        coded(memory, Tier::T1, &["admin"]),
        coded(admin, Tier::T0, &["admin"]),
    ]
    .into_iter()
    .flatten()
    .collect();
    Ok(host)
}

fn audiences(names: &[&str]) -> BTreeSet<String> {
    names.iter().map(|name| (*name).to_owned()).collect()
}

impl Audience {
    /// What each audience may be given, whatever a contract asks for. Guests can read and nothing more.
    pub fn all_caps() -> BTreeMap<String, AudienceCaps> {
        [Audience::Admin, Audience::Guest]
            .into_iter()
            .map(|audience| (audience.name().to_owned(), audience.caps()))
            .collect()
    }

    /// What this audience may be given.
    pub fn caps(self) -> AudienceCaps {
        match self {
            Audience::Admin => AudienceCaps {
                max_tier: Tier::T1,
                max_effect: EffectClass::Propose,
                limits: Limits::default(),
                quota: Quota::default(),
            },
            Audience::Guest => AudienceCaps {
                max_tier: Tier::T0,
                max_effect: EffectClass::Read,
                limits: Limits {
                    max_steps: 4,
                    max_wall_ms: 180_000,
                    max_tokens: 20_000,
                    max_cost_micros: 50_000,
                    max_consecutive_tool_errors: 2,
                    ..Limits::default()
                },
                quota: Quota::default(),
            },
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use agent_core::Registry;
    use serde_json::{Value, json};

    use crate::infra::agent::assistant::RESERVED_VERBS;

    fn lazy_pool() -> PgPool {
        PgPool::connect_lazy("postgres://nobody@127.0.0.1:1/none").expect("a lazy pool")
    }

    fn roster(audience: Audience) -> Roster {
        let domains = AgentDomains::load(&lazy_pool(), None).expect("the contracts read");
        let port = domains.owner_port("token".to_owned());
        match audience {
            Audience::Guest => domains.guest_roster(),
            Audience::Admin => domains
                .owner_roster(&lazy_pool(), port, None)
                .expect("the contracts are accepted"),
        }
    }

    fn allowed(roster: &Roster) -> Vec<&str> {
        roster
            .agent
            .role_policy
            .allowed_tools
            .iter()
            .map(|tool| tool.as_str())
            .collect()
    }

    #[tokio::test]
    async fn each_audience_gets_its_tools_and_only_the_admin_reaches_memory_and_the_admin_pages() {
        let admin = roster(Audience::Admin);
        let guest = roster(Audience::Guest);
        let mut admin_tools = allowed(&admin);
        admin_tools.sort_unstable();
        assert_eq!(
            admin_tools,
            [
                "admin.find",
                "admin.read",
                "memory.remember",
                "site.list_recent",
                "site.search"
            ]
        );
        let mut guest_tools = allowed(&guest);
        guest_tools.sort_unstable();
        assert_eq!(guest_tools, ["site.list_recent", "site.search"]);
        // What is registered for a hub is the same list, so a guest hub holds nothing it could be asked for by name.
        let registered = |roster: &Roster| {
            let mut names: Vec<String> = roster
                .tools
                .iter()
                .map(|tool| tool.descriptor().name.to_string())
                .collect();
            names.sort();
            names
        };
        assert_eq!(registered(&admin).len(), 5);
        assert_eq!(registered(&guest), ["site.list_recent", "site.search"]);
    }

    #[tokio::test]
    async fn every_visitor_run_shares_the_guest_tools_and_so_their_caches() {
        let pool = lazy_pool();
        let domains = AgentDomains::load(&pool, None).expect("the contracts read");
        let first = domains.guest_roster();
        let second = domains.guest_roster();
        assert!(
            first
                .tools
                .iter()
                .zip(&second.tools)
                .all(|(a, b)| Arc::ptr_eq(a, b)),
            "a visitor's run got its own copy of the tools, so nothing would be shared"
        );
        let owners = domains
            .owner_roster(&pool, domains.owner_port("token".to_owned()), None)
            .expect("roster");
        let owners_again = domains
            .owner_roster(&pool, domains.owner_port("token".to_owned()), None)
            .expect("roster");
        assert!(
            !owners
                .tools
                .iter()
                .zip(&owners_again.tools)
                .any(|(a, b)| Arc::ptr_eq(a, b)),
            "the owner's tools hold that run's dispatcher and must not be shared between runs"
        );
    }

    #[tokio::test]
    async fn the_packs_match_the_registered_tools_and_no_tool_starts_with_a_reserved_verb() {
        for audience in [Audience::Admin, Audience::Guest] {
            let roster = roster(audience);
            let registry = Registry::build(
                roster.tools.iter().map(|tool| tool.descriptor().clone()),
                RESERVED_VERBS,
            )
            .expect("the tools register");
            roster
                .packs
                .check_against(&registry)
                .expect("the manifests and the registry agree");
        }
    }

    #[tokio::test]
    async fn a_guest_gets_smaller_limits_than_the_admin_and_no_memory() {
        let guest = roster(Audience::Guest).agent;
        let admin = roster(Audience::Admin).agent;
        assert!(guest.limits.max_steps < admin.limits.max_steps);
        assert!(guest.limits.max_cost_micros < admin.limits.max_cost_micros);
        assert!(guest.limits.max_tokens < admin.limits.max_tokens);
        assert!(guest.memory.read.is_empty() && !guest.memory.propose);
        assert!(admin.memory.propose);
        assert_eq!(admin.limits.max_steps, 12);
    }

    #[tokio::test]
    async fn each_audience_is_given_its_own_system_prompt() {
        let admin = roster(Audience::Admin).system_prompt;
        let guest = roster(Audience::Guest).system_prompt;
        assert!(admin.contains("working for its owner") && admin.contains("memory.remember"));
        assert!(guest.contains("visitor") && !guest.contains("memory.remember"));
    }

    /// The assistant contract with the guest's agent changed by `edit`, assembled with the other built-in domains.
    fn guest_agent_edited(edit: impl FnOnce(&mut Value)) -> Result<Vec<Domain>, Vec<String>> {
        let mut texts: Vec<Value> = BUILT_IN
            .iter()
            .map(|text| serde_json::from_str(text).expect("json"))
            .collect();
        edit(&mut texts[3]["agents"][1]["spec"]);
        let host = host_bindings(
            &lazy_pool(),
            Arc::new(RouterPort::visitor(LateRouter::default())),
        )
        .expect("host");
        texts
            .iter()
            .map(|value| {
                DomainContract::from_json(&value.to_string())
                    .map_err(|error| error.problems)?
                    .assemble(&host)
                    .map_err(|error| error.problems)
            })
            .collect()
    }

    #[tokio::test]
    async fn a_guest_agent_that_names_the_memory_pack_is_still_not_given_its_tool() {
        let domains = guest_agent_edited(|spec| spec["packs"] = json!(["site", "memory", "admin"]))
            .expect("assembles: packs are a request, not a grant");
        let host = host_bindings(
            &lazy_pool(),
            Arc::new(RouterPort::visitor(LateRouter::default())),
        )
        .expect("host");
        let packs = PackSet::compose(
            domains
                .iter()
                .map(|domain| domain.manifest_for("guest"))
                .collect(),
            &host.provided,
        )
        .expect("composes");
        let compiled = domains[3].compile("reader", &packs).expect("compiles");
        let mut tools: Vec<&str> = compiled
            .spec
            .role_policy
            .allowed_tools
            .iter()
            .map(|tool| tool.as_str())
            .collect();
        tools.sort_unstable();
        assert_eq!(tools, ["site.list_recent", "site.search"]);
    }

    #[tokio::test]
    async fn a_guest_agent_that_asks_for_more_than_the_guest_may_have_is_refused() {
        let greedy_tier = guest_agent_edited(|spec| spec["tier_ceiling"] = json!("T1"));
        assert!(greedy_tier.is_err_and(|problems| problems.iter().any(|p| p.contains("tier"))));
        let owners_route =
            guest_agent_edited(|spec| spec["route"] = json!({ "primary": "balanced" }));
        assert!(
            owners_route.is_err_and(|problems| problems.iter().any(|p| p.contains("balanced")))
        );
        let owners_memory =
            guest_agent_edited(|spec| spec["memory"] = json!({ "read": ["global"] }));
        assert!(owners_memory.is_err_and(|problems| problems.iter().any(|p| p.contains("global"))));
    }

    #[test]
    fn the_guest_caps_cannot_be_raised_past_reading() {
        let caps = Audience::Guest.caps();
        assert_eq!(caps.max_tier, Tier::T0);
        assert_eq!(caps.max_effect, EffectClass::Read);
    }

    #[tokio::test]
    async fn remembering_always_asks_the_owner() {
        let admin = roster(Audience::Admin);
        let remember = admin
            .tools
            .iter()
            .find(|tool| tool.descriptor().name.as_str() == "memory.remember")
            .expect("registered for the admin");
        let descriptor = remember.descriptor();
        assert!(descriptor.requires_owner);
        assert_eq!(descriptor.effect, EffectClass::Propose);
        assert_eq!(descriptor.idempotency, agent_core::Idempotency::Keyed);
    }

    /// A folder of extra contracts holding the named domains, each as the JSON given.
    fn folder_with(name: &str, domains: &[(&str, Value)]) -> std::path::PathBuf {
        let dir = std::env::temp_dir().join(format!("agent-domains-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        for (folder, contract) in domains {
            std::fs::create_dir_all(dir.join(folder)).expect("folder");
            std::fs::write(dir.join(folder).join("domain.json"), contract.to_string())
                .expect("contract");
        }
        dir
    }

    fn extra(tool_path: &str, audiences: Value) -> Value {
        json!({
            "format": "agent-domain/1.2", "domain": "recent", "version": 1,
            "description": "Recent posts, read through the app's own route",
            "tools": [{
                "name": "recent.list", "description": "The latest posts.", "tier": "T0", "effect": "read",
                "audiences": audiences,
                "input_schema": { "type": "object", "properties": {} },
                "bind": { "kind": "endpoint", "verb": "read", "path": tool_path }
            }],
            "agents": [{
                "audience": "admin",
                "spec": {
                    "name": "recent_helper", "version": 1, "role": "helper", "route": { "primary": "balanced" },
                    "packs": ["recent"], "tier_ceiling": "T0",
                    "limits": { "steps": 4, "tokens": 20000, "cost_cents": 5, "wall_seconds": 120 },
                    "stop": ["budget", "stagnation", "owner_cancel"]
                }
            }]
        })
    }

    #[tokio::test]
    async fn an_extra_contract_in_the_folder_adds_an_agent_the_owner_can_run() {
        let dir = folder_with(
            "good",
            &[("recent", extra("/posts", json!(["admin", "guest"])))],
        );
        let domains = AgentDomains::load(&lazy_pool(), Some(&dir)).expect("loads");
        assert!(domains.refused().is_empty(), "{:?}", domains.refused());
        assert!(domains.has_agent(Audience::Admin, "recent_helper"));
        assert!(!domains.has_agent(Audience::Guest, "recent_helper"));
        let roster = domains
            .owner_roster(
                &lazy_pool(),
                domains.owner_port("token".to_owned()),
                Some("recent_helper"),
            )
            .expect("roster");
        assert_eq!(allowed(&roster), ["recent.list"]);
    }

    #[tokio::test]
    async fn an_extra_contract_that_reaches_for_an_owner_route_through_a_guest_tool_is_left_out() {
        let dir = folder_with(
            "leaky",
            &[
                ("recent", extra("/admin/docs", json!(["admin", "guest"]))),
                ("fine", {
                    let mut ok = extra("/posts", json!(["admin"]));
                    ok["domain"] = json!("fine");
                    ok["tools"][0]["name"] = json!("fine.list");
                    ok["agents"][0]["spec"]["name"] = json!("fine_helper");
                    ok["agents"][0]["spec"]["packs"] = json!(["fine"]);
                    ok
                }),
            ],
        );
        let domains = AgentDomains::load(&lazy_pool(), Some(&dir)).expect("loads");
        assert_eq!(domains.refused().len(), 1);
        assert_eq!(domains.refused()[0].0, "recent");
        assert!(
            domains.refused()[0].1.contains("for `guest`"),
            "{:?}",
            domains.refused()
        );
        // The refused one did not stop the next, and the built-ins still run.
        assert!(domains.has_agent(Audience::Admin, "fine_helper"));
        assert!(!domains.has_agent(Audience::Admin, "recent_helper"));
        assert!(domains.has_agent(Audience::Admin, "assistant"));
    }

    #[tokio::test]
    async fn an_extra_contract_cannot_take_a_built_in_agents_name() {
        let mut taken = extra("/posts", json!(["admin"]));
        taken["agents"][0]["spec"]["name"] = json!("assistant");
        let dir = folder_with("taken", &[("recent", taken)]);
        let domains = AgentDomains::load(&lazy_pool(), Some(&dir)).expect("loads");
        assert_eq!(domains.refused().len(), 1, "{:?}", domains.refused());
    }
}
