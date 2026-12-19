//! The assistant's tools, agents and prompts, read from the JSON contracts in `domains/` (docs/AGENT-PLAN.md §66).
//!
//! Each contract says what a domain offers and to which audience. This module is the host's side of the bargain: it
//! says what the app allows (the audiences and their limits, the model routes, the memory scope, the tools it wrote in
//! code and who may have each), checks every contract against that, and hands the assistant what its audience may use.
//! A contract can narrow what is granted here and never widen it.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use agent_core::{EffectClass, Limits};
use agent_domain::{
    AudienceCaps, Dispatch, Domain, DomainContract, HostBindings, HostScope, HostTool, Quota,
    Request, Response,
};
use agent_pack::{CompiledSpec, PackSet};
use agent_ports::{BoxFuture, Tool};
use agent_spec::Tier;
use agent_spec::prompt::SegmentKind;
use sqlx::PgPool;

use super::admin_pack::{self, AdminDispatch};
use super::assistant::Audience;
use super::{memory_pack, site_pack};
use crate::error::AppError;

/// The built-in domains, in the order they are checked. `assistant` comes last: its agents name the packs of the others.
const BUILT_IN: [&str; 4] = [
    include_str!("domains/site/domain.json"),
    include_str!("domains/memory/domain.json"),
    include_str!("domains/admin/domain.json"),
    include_str!("domains/assistant/domain.json"),
];

fn config_error(what: &str, error: impl std::fmt::Display) -> AppError {
    AppError::Config(format!("the assistant's {what} is invalid: {error}"))
}

/// The contracts, read once at boot, and the guests' roster built from them.
pub struct AgentDomains {
    contracts: Vec<DomainContract>,
    /// Built once, so its tool caches (the site's reads) are shared by every visitor's run. The owner's roster is built per
    /// run because its admin tools hold that request's dispatcher, so its caches last one run.
    guest: Roster,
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
    /// Reads the built-in contracts and builds the guests' roster. A contract that does not read or is not accepted is a
    /// mistake in the build, so this fails startup.
    pub fn built_in(pool: &PgPool) -> Result<Self, AppError> {
        let contracts: Vec<DomainContract> = BUILT_IN
            .iter()
            .map(|text| DomainContract::from_json(text))
            .collect::<Result<_, _>>()
            .map_err(|error| config_error("contracts", error))?;
        let guest = build(&contracts, pool, Arc::new(NoAdminAccess), Audience::Guest)?;
        Ok(Self { contracts, guest })
    }

    /// What `audience`'s assistant runs with. `admin` reads the admin endpoints as the owner; it is not used for a guest, whose
    /// roster was built at boot with one that refuses.
    pub fn roster(
        &self,
        pool: &PgPool,
        admin: Arc<dyn AdminDispatch>,
        audience: Audience,
    ) -> Result<Roster, AppError> {
        match audience {
            Audience::Guest => Ok(self.guest.clone()),
            Audience::Admin => build(&self.contracts, pool, admin, audience),
        }
    }
}

/// Checks the contracts against what this app allows and builds what `audience`'s assistant runs with.
fn build(
    contracts: &[DomainContract],
    pool: &PgPool,
    admin: Arc<dyn AdminDispatch>,
    audience: Audience,
) -> Result<Roster, AppError> {
    let host = host_bindings(pool, admin)?;
    let domains: Vec<Domain> = contracts
        .iter()
        .map(|contract| contract.assemble(&host))
        .collect::<Result<_, _>>()
        .map_err(|error| config_error("contracts", error))?;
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
    .map_err(|error| config_error("packs", error))?;
    let agent = audience.agent_name();
    let owner = domains
        .iter()
        .find(|domain| domain.agents.iter().any(|decl| decl.spec.name == agent))
        .ok_or_else(|| config_error("agents", format!("no domain has the agent `{agent}`")))?;
    let compiled = owner
        .compile(agent, &packs)
        .map_err(|error| config_error("agent", error))?;
    let mut segments = Vec::new();
    for segment in domains
        .iter()
        .flat_map(|domain| domain.prompts_for(name))
        .filter(|segment| segment.kind == SegmentKind::System)
    {
        segments.push(
            segment
                .render(&BTreeMap::new())
                .map_err(|error| config_error("prompts", error))?,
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
fn host_bindings(pool: &PgPool, admin: Arc<dyn AdminDispatch>) -> Result<HostBindings, AppError> {
    let mut host = HostBindings::new(Arc::new(NoEndpoints), Audience::all_caps());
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
    let admin = admin_pack::tools(admin).map_err(|error| config_error("tools", error))?;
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

/// The built-in domains have no data-driven tools, so nothing reaches this; the contract check refuses an endpoint tool
/// while the host allows no paths.
struct NoEndpoints;

impl Dispatch for NoEndpoints {
    fn send(&self, _request: Request) -> BoxFuture<'_, Result<Response, String>> {
        Box::pin(async { Err("this host has no endpoint tools".to_owned()) })
    }
}

/// The admin reads a guest's run is given in place of the owner's: every request is refused.
pub struct NoAdminAccess;

impl AdminDispatch for NoAdminAccess {
    fn get(&self, _uri: String) -> BoxFuture<'_, Result<(u16, serde_json::Value), String>> {
        Box::pin(async { Err("the admin pages are not available to this audience".to_owned()) })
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
        AgentDomains::built_in(&lazy_pool())
            .expect("the contracts read")
            .roster(&lazy_pool(), Arc::new(NoAdminAccess), audience)
            .expect("the contracts are accepted")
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
        let domains = AgentDomains::built_in(&pool).expect("the contracts read");
        let first = domains
            .roster(&pool, Arc::new(NoAdminAccess), Audience::Guest)
            .expect("roster");
        let second = domains
            .roster(&pool, Arc::new(NoAdminAccess), Audience::Guest)
            .expect("roster");
        assert!(
            first
                .tools
                .iter()
                .zip(&second.tools)
                .all(|(a, b)| Arc::ptr_eq(a, b)),
            "a visitor's run got its own copy of the tools, so nothing would be shared"
        );
        let owners = domains
            .roster(&pool, Arc::new(NoAdminAccess), Audience::Admin)
            .expect("roster");
        let owners_again = domains
            .roster(&pool, Arc::new(NoAdminAccess), Audience::Admin)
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
        let host = host_bindings(&lazy_pool(), Arc::new(NoAdminAccess)).expect("host");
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
        let host = host_bindings(&lazy_pool(), Arc::new(NoAdminAccess)).expect("host");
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
}
