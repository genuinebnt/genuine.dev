//! The assistant's tools, agents and prompts, read from the JSON contracts in `domains/` (docs/AGENT-PLAN.md §66).
//!
//! Each contract says what a domain offers and to which audience. This module is the host's side of the bargain: it
//! says what the app allows (the audiences and their limits, the model routes, the memory scope, the tools it wrote in
//! code and who may have each), checks every contract against that, and hands the assistant what its audience may use.
//! A contract can narrow what is granted here and never widen it.

use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, RwLock};

use agent_connect::{Condition, Connectors, Credential, Offer, Options, Secrets};
use agent_core::{EffectClass, Limits, RolePolicy, ToolDescriptor, ToolName};
use agent_domain::{
    AudienceCaps, Dispatch, Domain, DomainContract, HostBindings, HostScope, HostTool,
    InMemoryFiles, Loaded, PathGrant, Quota, Request, Response, Target, WasmHost,
};
use agent_pack::{CompiledSpec, PackSet};
use agent_ports::{ArtifactStore, BoxFuture, Tool};
use agent_runtime::hub::Hub;
use agent_runtime::offload::{ReadArtifact, offloading};
use agent_runtime::open_tools::{AtHand, OPEN_TOOL, OpenTools, ToolIndex};
use agent_runtime::shelf::{LoadSkill, SkillShelf};
use agent_runtime::switches::{ToolSwitches, switchable};
use agent_spec::Tier;
use agent_spec::prompt::SegmentKind;
use agent_wasm::WasmiRuntime;
use sqlx::PgPool;

use super::admin_ops;
use super::admin_pack;
use super::artifacts::PgArtifacts;
use super::asm_pack::{self, AsmView};
use super::assistant::Audience;
use super::at_hand::at_hand;
use super::check_pack;
use super::code_pack;
use super::dir_files::DirFiles;
use super::draft_code;
use super::governor::Governor;
use super::helpers::{Helpers, LateHelpers, Rosters};
use super::imported_drafts;
use super::imported_skills::ImportedSkills;
use super::journal_pack;
use super::kill_switches::KillSwitches;
use super::lookup_pack::{self, Lookups};
use super::panel_pack::{self, DEFAULT_SWARM_SIZE};
use super::passages_pack;
use super::research_pack;
use super::router_port::{LateRouter, RouterPort};
use super::servers::{self, Grant, Held, HeldCredentials, Server};
use super::skill_log::PgSkillLog;
use super::spec_agents::SpecAgents;
use super::stores::Stores;
use super::{
    blocks_pack, calendar_pack, cover_pack, docs_pack, drafts_pack, editor_pack, glossary_pack,
    grammar_pack, ideas_pack, lifecycle_pack, media_pack, metadata_pack, moderation_pack,
    notes_pack, notifications_pack, operations_pack, redirects_pack, removals_pack, replace_pack,
    reply_pack, resolve_pack, reviews_pack, sample_pack, series_pack, servers_pack, settings_pack,
    social_pack, tags_pack, views_pack, web_pack,
};
use super::{drafting_pack, interview_pack, memory_pack, run_notes, site_pack};
use crate::app::writing::rules;
use crate::domain::is_public_address;
use crate::error::AppError;
use crate::infra::reference_sources::RegistryClient;
use crate::infra::web::{LiveWeb, Web};

mod reload;
pub use reload::{PackOutcome, PackStatus, ReloadReport};
#[cfg(test)]
mod tool_reference;

/// The skill texts the built-in contracts include, read from the binary so no file has to sit beside it.
fn built_in_files() -> InMemoryFiles {
    InMemoryFiles(BTreeMap::from([
        (
            "voice.md".to_owned(),
            include_str!("domains/skills/voice.md").to_owned(),
        ),
        (
            "interview.md".to_owned(),
            include_str!("domains/interview/interview.md").to_owned(),
        ),
        (
            "editor-review.md".to_owned(),
            include_str!("domains/skills/editor-review.md").to_owned(),
        ),
        (
            "line-edit.md".to_owned(),
            include_str!("domains/skills/line-edit.md").to_owned(),
        ),
        (
            "article-blocks.md".to_owned(),
            include_str!("domains/skills/article-blocks.md")
                .replace("{{choosing a figure}}", rules::FIGURES.trim_end()),
        ),
        (
            "svg-for-articles.md".to_owned(),
            include_str!("domains/skills/svg-for-articles.md").to_owned(),
        ),
        (
            "cover-animations.md".to_owned(),
            include_str!("domains/skills/cover-animations.md").to_owned(),
        ),
        (
            "design-critic.md".to_owned(),
            include_str!("domains/skills/design-critic.md").to_owned(),
        ),
        (
            "genuine-design-language.md".to_owned(),
            include_str!("domains/skills/genuine-design-language.md").to_owned(),
        ),
    ]))
}

/// The built-in domains, in the order they are checked.
const BUILT_IN: [&str; 37] = [
    include_str!("domains/site/domain.json"),
    include_str!("domains/memory/domain.json"),
    include_str!("domains/artifacts/domain.json"),
    include_str!("domains/skills/domain.json"),
    include_str!("domains/docs/domain.json"),
    include_str!("domains/ideas/domain.json"),
    include_str!("domains/glossary/domain.json"),
    include_str!("domains/redirects/domain.json"),
    include_str!("domains/tags/domain.json"),
    include_str!("domains/series/domain.json"),
    include_str!("domains/reviews/domain.json"),
    include_str!("domains/servers/domain.json"),
    include_str!("domains/settings/domain.json"),
    include_str!("domains/grammar/domain.json"),
    include_str!("domains/guestbook/domain.json"),
    include_str!("domains/media/domain.json"),
    include_str!("domains/library/domain.json"),
    include_str!("domains/calendar/domain.json"),
    include_str!("domains/notifications/domain.json"),
    include_str!("domains/sample/domain.json"),
    include_str!("domains/newsletter/domain.json"),
    include_str!("domains/backup/domain.json"),
    include_str!("domains/github/domain.json"),
    include_str!("domains/admin/domain.json"),
    include_str!("domains/editor/domain.json"),
    include_str!("domains/research/domain.json"),
    include_str!("domains/web/domain.json"),
    include_str!("domains/lookup/domain.json"),
    include_str!("domains/journal/domain.json"),
    include_str!("domains/code/domain.json"),
    include_str!("domains/asm/domain.json"),
    include_str!("domains/models/domain.json"),
    include_str!("domains/run/domain.json"),
    include_str!("domains/ui/domain.json"),
    include_str!("domains/interview/domain.json"),
    include_str!("domains/drafting/domain.json"),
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

/// What the owner set for the contracts beyond the built-in ones.
#[derive(Debug, Default, Clone)]
pub struct DomainSettings {
    /// A folder of extra contracts, one subfolder each.
    pub extra_dir: Option<std::path::PathBuf>,
    /// The origins a connector may point at; nothing outside is reachable.
    pub allowed_origins: Vec<String>,
    /// The secrets a connector may name, by name. Only the owner's connectors may spend them.
    pub secrets: std::collections::BTreeMap<String, String>,
    /// Lets a connector use plain `http`; for tests against a local server only.
    pub allow_plain_http: bool,
}

/// What every build of a roster shares: the clients that reach outside servers, and what the owner allowed them.
#[derive(Clone)]
struct Shared {
    outside: Arc<Connectors>,
    /// The credentials `outside` signs in with, handed out one call at a time.
    credentials: Held,
    origins: Vec<String>,
    /// [`DomainSettings::allow_plain_http`].
    allow_plain_http: bool,
    secret_names: BTreeSet<String>,
    /// Starts the helper runs of `research.ask` and `web.research`; attached once their rosters exist.
    helpers: Arc<LateHelpers>,
    /// Research on the web, with the sessions going on.
    web: Arc<web_pack::Research>,
    /// The registry lookups, with their answers remembered between runs.
    lookups: Arc<Lookups<RegistryClient>>,
    /// The assembly views, with the hourly count that keeps them polite to the public service.
    asm: Arc<AsmView<RegistryClient>>,
    /// How many models the owner lets sit on a panel (1 means no panel); read by `models.panel` at each call.
    swarm: Arc<AtomicUsize>,
    /// Runs the sandboxed `wasm` tools of the owner's contracts (ADR 2026-12-21-wasm-tools). One engine for all of them.
    sandbox: Arc<WasmiRuntime>,
    /// The tools and models the owner switched off; every roster's tools ask it at each call.
    switches: Arc<KillSwitches>,
}

/// Sends a request to the app's own router or to a connector client, by where it is for.
struct HostDispatch {
    router: Arc<RouterPort>,
    outside: Arc<Connectors>,
}

impl Dispatch for HostDispatch {
    fn send(&self, request: Request) -> BoxFuture<'_, Result<Response, String>> {
        match request.target {
            Target::Host => self.router.send(request),
            _ => self.outside.send(request),
        }
    }
}

/// A server the owner connected, as the contract it is mounted as and what that contract may reach.
#[derive(Clone)]
struct Mounted {
    loaded: Loaded,
    grant: Grant,
}

/// The contracts a roster is built from, in order: the ones that ship, the ones from the owner's folder, and one for each
/// server the owner connected.
#[derive(Clone, Default)]
struct Contracts {
    /// Without the servers', and with no agent changed for them.
    own: Vec<Loaded>,
    servers: Vec<Mounted>,
    all: Vec<Loaded>,
}

impl Contracts {
    fn new(own: Vec<Loaded>, servers: Vec<Mounted>) -> Self {
        let mut all = own.clone();
        // A pack is an agent's only when the agent names it, and no contract that ships can name a server of the owner's.
        if let Some(assistant) = all
            .iter_mut()
            .flat_map(|loaded| &mut loaded.contract.agents)
            .find(|agent| agent.spec.name == Audience::Admin.agent_name())
        {
            let names = servers
                .iter()
                .map(|server| server.loaded.contract.domain.clone());
            assistant.spec.packs.extend(names);
        }
        all.extend(servers.iter().map(|server| server.loaded.clone()));
        Self { own, servers, all }
    }

    /// Those that ship and those from the owner's folder, which is all that visitors' runs are built from.
    fn own(contracts: Vec<Loaded>) -> Self {
        Self::new(contracts, Vec::new())
    }

    fn grant(&self, domain: &str) -> Option<&Grant> {
        self.servers
            .iter()
            .find(|server| server.loaded.contract.domain == domain)
            .map(|server| &server.grant)
    }
}

impl std::ops::Deref for Contracts {
    type Target = [Loaded];

    fn deref(&self) -> &[Loaded] {
        &self.all
    }
}

/// What the contracts came to: replaced as one piece by a reload, so a reader never sees half of a reload.
struct Live {
    contracts: Contracts,
    /// Built once per load, so its tool caches (the site's reads) are shared by every visitor's run. The owner's roster is
    /// built per run because its admin tools hold that request's port, so its caches last one run.
    guest: Roster,
    /// Extra contracts found in the folder that were not accepted, with why. They are logged and never run.
    refused: Vec<(String, String)>,
    /// The folder each extra contract was read from, by domain name, so a reload can tell a broken edit of a running
    /// contract from a new broken one.
    folders: BTreeMap<String, String>,
}

/// The contracts, read at boot and again on a reload, and the guests' roster built from them.
pub struct AgentDomains {
    live: RwLock<Arc<Live>>,
    router: LateRouter,
    shared: Shared,
    /// The folder of extra contracts, read again by a reload.
    extra_dir: Option<std::path::PathBuf>,
    guest_port: Arc<RouterPort>,
    /// Held for the whole of a reload, so two reloads never read the folder at once.
    reloading: std::sync::Mutex<()>,
    /// Held while the owner's servers are read and mounted, so the last to finish is also the last to have read them.
    mounting: tokio::sync::Mutex<()>,
    /// How many of the contracts ship with the app; the rest came from the owner's folder.
    built_in: usize,
    /// The packs the owner switched off for their own assistant: their tools are not given to its runs. Visitors' runs are
    /// not affected, and a pack that holds an agent cannot be switched off.
    off: RwLock<BTreeSet<String>>,
    /// The packs that start switched off (`OFF_BY_DEFAULT`) which the owner has switched on.
    switched_on: RwLock<BTreeSet<String>>,
    /// What every run shares to keep the host responsive: the model-call limit and the owner's typing.
    governor: Arc<Governor>,
    /// Skills the owner imported; the ones turned on are on the shelf of the owner's runs only.
    imported: Arc<ImportedSkills>,
    /// Agents the owner wrote as specs and turned on; they run as the owner's agents under their own names.
    spec_agents: Arc<SpecAgents>,
}

/// The `site_settings` key the switched-off packs are kept under.
pub(super) const SWITCHES_KEY: &str = "agent_packs_off";
/// The `site_settings` key the owner's choices to switch on an `OFF_BY_DEFAULT` pack are kept under.
const ENABLED_KEY: &str = "agent_packs_on";
/// Packs that send what they are given to someone else, so they stay off until the owner switches them on.
const OFF_BY_DEFAULT: [&str; 1] = [asm_pack::PACK];

/// The pack `models.panel` lives in.
const PANEL_PACK: &str = "models";

/// Why a pack could not be switched.
#[derive(Debug, thiserror::Error)]
pub enum SwitchError {
    #[error("there is no pack called `{0}`")]
    Unknown(String),
    #[error("`{0}` holds an agent, so it cannot be switched off")]
    HoldsAnAgent(String),
    #[error("the switch could not be saved: {0}")]
    Store(#[from] sqlx::Error),
}

/// What one run of one audience is built from.
#[derive(Clone)]
pub struct Roster {
    /// The tools to register: exactly those the audience may use.
    pub tools: Vec<Arc<dyn Tool>>,
    /// The tools every step shows in full; the others are opened when they are needed. None: all are shown.
    pub at_hand: AtHand,
    /// The packs the tools came from, to check against the registry.
    pub packs: PackSet,
    /// The agent for the audience, compiled against its limits and its tools.
    pub agent: CompiledSpec,
    /// The system prompt segments the audience is given.
    pub system_prompt: String,
    /// What the audience's runs may use in a day: the tightest of the host's ceiling and every contract's own quota.
    pub quota: Quota,
    /// The models the owner switched off, left out of every agent's route.
    pub switches: Arc<KillSwitches>,
    /// The route the critic uses and what it falls back on, from the `verifier` agent's contract; none when no contract has one.
    pub critic_route: Option<(String, Vec<String>)>,
    /// How the critic reads the post a figure stands in.
    pub drafts: Arc<dyn super::admin_pack::AdminDispatch>,
    /// Set for one run when the owner asked for one model route in place of the agent's own, such as the small model.
    pub only_route: Option<&'static str>,
    /// The credentials the run's connectors sign in with, so its scrubber knows what to mask.
    pub credentials: Held,
}

impl Roster {
    /// What every tool is, for the choices the owner makes about them.
    pub fn descriptors(&self) -> Vec<&ToolDescriptor> {
        self.tools.iter().map(|tool| tool.descriptor()).collect()
    }
}

impl AgentDomains {
    /// Reads the built-in contracts, then any extra ones in `extra_dir` (one folder each, holding a `domain.json`), and
    /// builds the guests' roster. A built-in that is not accepted is a mistake in the build, so this fails startup. An extra
    /// contract is the owner's: one that is not accepted is logged and left out, and the others keep running.
    pub fn load(pool: &PgPool, settings: &DomainSettings) -> Result<Self, AppError> {
        let built_in_files = built_in_files();
        let mut contracts: Vec<Loaded> = BUILT_IN
            .iter()
            .map(|text| DomainContract::load(text, &built_in_files))
            .collect::<Result<_, _>>()
            .map_err(|error| config_error("contracts", error))?;
        let router = LateRouter::default();
        let secrets = Secrets::new(settings.secrets.clone());
        let secret_names = secrets.names().map(str::to_owned).collect();
        let credentials: Held = Arc::new(HeldCredentials::new(secrets));
        let helpers = Arc::new(LateHelpers::default());
        let web = LiveWeb::new(pool.clone(), &crate::config::site_url())
            .map_err(|error| config_error("web research", error))?;
        let shared = Shared {
            outside: Arc::new(
                Connectors::new(
                    credentials.clone(),
                    Options {
                        allow_plain_http: settings.allow_plain_http,
                        // Plain http is only ever on to try a server on this machine.
                        may_reach: if settings.allow_plain_http {
                            |_| true
                        } else {
                            is_public_address
                        },
                    },
                )
                .map_err(|error| config_error("connectors", error))?,
            ),
            credentials,
            origins: settings.allowed_origins.clone(),
            allow_plain_http: settings.allow_plain_http,
            secret_names,
            web: Arc::new(web_pack::Research::new(helpers.clone(), Arc::new(web))),
            helpers,
            lookups: Arc::new(Lookups::new(
                RegistryClient::new(&crate::config::site_url())
                    .map_err(|error| config_error("lookups", error))?,
            )),
            asm: Arc::new(AsmView::new(
                RegistryClient::new(&crate::config::site_url())
                    .map_err(|error| config_error("assembly views", error))?,
            )),
            swarm: Arc::new(AtomicUsize::new(DEFAULT_SWARM_SIZE)),
            sandbox: Arc::new(WasmiRuntime::new()),
            switches: Arc::default(),
        };
        let guest_port = Arc::new(RouterPort::visitor(router.clone()));
        build(
            &Contracts::own(contracts.clone()),
            pool,
            guest_port.clone(),
            &shared,
            Whose::new(Audience::Guest),
        )
        .map_err(|error| config_error("contracts", error))?;
        let mut refused = Vec::new();
        let mut folders = BTreeMap::new();
        if let Some(dir) = settings.extra_dir.as_deref() {
            for (name, loaded) in read_folder(dir, &mut refused) {
                if let Some(clash) = clash(&contracts, &loaded) {
                    refused.push((name, clash));
                    continue;
                }
                let mut with = contracts.clone();
                let domain = loaded.contract.domain.clone();
                with.push(loaded);
                let with = Contracts::own(with);
                // Every audience is tried: a contract that only fails for one would otherwise break that audience's runs.
                let tried = Audience::ALL.into_iter().try_for_each(|audience| {
                    build(
                        &with,
                        pool,
                        guest_port.clone(),
                        &shared,
                        Whose::new(audience),
                    )
                    .map(|_| ())
                });
                match tried {
                    Ok(()) => {
                        folders.insert(domain, name);
                        contracts = with.own;
                    }
                    Err(why) => refused.push((name, why)),
                }
            }
        }
        for (name, why) in &refused {
            tracing::error!(domain = %name, %why, "an agent contract was not accepted and is left out");
        }
        let contracts = Contracts::own(contracts);
        let guest = build(
            &contracts,
            pool,
            guest_port.clone(),
            &shared,
            Whose::new(Audience::Guest),
        )
        .map_err(|error| config_error("contracts", error))?;
        let researcher = build(
            &contracts,
            pool,
            guest_port.clone(),
            &shared,
            Whose::new(Audience::Researcher),
        )
        .map_err(|error| config_error("contracts", error))?;
        let governor = Arc::new(Governor::new(pool.clone()));
        shared
            .helpers
            .attach(Helpers::new(
                pool.clone(),
                Rosters {
                    site: guest.clone(),
                    web: researcher,
                },
                governor.clone(),
            ))
            .map_err(|why| AppError::Config(why.to_owned()))?;
        for loaded in contracts.iter() {
            shared
                .outside
                .mount(&loaded.contract.domain, &loaded.contract.connectors);
        }
        Ok(Self {
            live: RwLock::new(Arc::new(Live {
                contracts,
                guest,
                refused,
                folders,
            })),
            router,
            shared,
            extra_dir: settings.extra_dir.clone(),
            guest_port,
            reloading: std::sync::Mutex::new(()),
            mounting: tokio::sync::Mutex::new(()),
            built_in: BUILT_IN.len(),
            off: RwLock::new(BTreeSet::new()),
            switched_on: RwLock::new(BTreeSet::new()),
            governor,
            imported: Arc::default(),
            spec_agents: Arc::default(),
        })
    }

    /// Hands over the app's router, which the assistants' endpoint tools go through. Called once, when the server has built it.
    pub fn attach_router(&self, router: axum::Router) -> Result<(), AppError> {
        self.router
            .attach(router)
            .map_err(|why| AppError::Config(why.to_owned()))
    }

    /// What every run shares to keep the host responsive.
    pub fn governor(&self) -> &Arc<Governor> {
        &self.governor
    }

    /// The hub the helper runs live in, for the shutdown to drain with the others.
    pub fn helper_hub(&self) -> Option<Hub> {
        self.shared
            .helpers
            .get()
            .map(|helpers| helpers.hub().clone())
    }

    /// Research on the web, for work of the owner's that is not a chat.
    pub fn web_research(&self) -> &web_pack::Research {
        &self.shared.web
    }

    /// The web as research reads it, for the owner's own "Read this source".
    pub fn web(&self) -> &dyn Web {
        self.shared.web.reader()
    }

    /// The port of one owner's run: the router with that owner's token.
    pub fn owner_port(&self, token: String) -> Arc<RouterPort> {
        Arc::new(RouterPort::owner(self.router.clone(), token))
    }

    /// What the contracts came to at this moment; a reload replaces it, and whoever holds this keeps the old one.
    fn live(&self) -> Arc<Live> {
        self.live
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone()
    }

    /// Whether `audience` has an agent called `name`.
    pub fn has_agent(&self, audience: Audience, name: &str) -> bool {
        self.declared_agent_names(audience)
            .iter()
            .any(|declared| declared == name)
            || (audience == Audience::Admin && self.spec_agents.get(name).is_some())
    }

    /// The names of `audience`'s agents, which a saved routine may ask to run: the contracts' and, for the owner, the specs
    /// they turned on.
    pub fn agent_names(&self, audience: Audience) -> Vec<String> {
        let mut names = self.declared_agent_names(audience);
        if audience == Audience::Admin {
            names.extend(self.spec_agents.all().into_keys());
        }
        names
    }

    /// The names of the agents the contracts declare for `audience`: the names a new spec may not take.
    pub fn declared_agent_names(&self, audience: Audience) -> Vec<String> {
        self.live()
            .contracts
            .iter()
            .flat_map(|loaded| loaded.contract.agents.iter())
            .filter(|decl| decl.audience == audience.name())
            .map(|decl| decl.spec.name.clone())
            .collect()
    }

    /// What the owner's Packs and agents screen shows: the accepted contracts, their agents and connectors, and the refused.
    pub fn catalogue(&self) -> super::catalogue::Catalogue {
        let live = self.live();
        super::catalogue::build(
            &super::catalogue::Accepted {
                contracts: &live.contracts,
                built_in: self.built_in,
                own: live.contracts.own.len(),
            },
            &live.refused,
            &self.shared.outside.conditions(),
            &self.shared.outside.changes(),
            &self.switched_off(),
            &super::catalogue::ToolStates {
                off: &self.shared.switches.tools_off(),
                shares: &self.shared.switches.shares().tools,
            },
        )
    }

    /// The packs not given to the owner's runs: the ones they switched off, and the ones that start off and they have not
    /// switched on.
    pub fn switched_off(&self) -> BTreeSet<String> {
        let on = self
            .switched_on
            .read()
            .map(|on| on.clone())
            .unwrap_or_else(|poisoned| poisoned.into_inner().clone());
        let mut off = self.stored_off();
        off.extend(
            OFF_BY_DEFAULT
                .iter()
                .filter(|name| !on.contains(**name))
                .map(|name| (*name).to_owned()),
        );
        off
    }

    /// The switches the owner set, without the packs that are off for lack of a choice.
    fn stored_off(&self) -> BTreeSet<String> {
        self.off
            .read()
            .map(|off| off.clone())
            .unwrap_or_else(|poisoned| poisoned.into_inner().clone())
    }

    /// Gives the connectors the approvals the owner made before, at boot.
    pub async fn restore_connector_approvals(&self, pool: &PgPool) {
        let rows: Vec<(String, String, String, String)> = sqlx::query_as(
            "select domain, connector, tool, schema_sha256 from connector_approvals",
        )
        .fetch_all(pool)
        .await
        .unwrap_or_else(|error| {
            tracing::warn!(%error, "the saved connector approvals could not be read");
            Vec::new()
        });
        self.shared.outside.restore_approvals(rows);
    }

    /// The owner approves the schema an MCP server now offers for a pinned tool, and the approval is kept.
    pub async fn approve_connector_tool(
        &self,
        pool: &PgPool,
        domain: &str,
        connector: &str,
        tool: &str,
        schema_sha256: &str,
    ) -> Result<(), String> {
        self.shared
            .outside
            .approve(domain, connector, tool, schema_sha256)
            .await?;
        sqlx::query(
            "insert into connector_approvals (domain, connector, tool, schema_sha256) values ($1, $2, $3, $4) \
             on conflict (domain, connector, tool) do update set schema_sha256 = excluded.schema_sha256, approved_at = now()",
        )
        .bind(domain)
        .bind(connector)
        .bind(tool)
        .bind(schema_sha256)
        .execute(pool)
        .await
        .map_err(|error| format!("the approval could not be saved: {error}"))?;
        Ok(())
    }

    /// Every credential the app holds for a connector, for what masks them on the way to a model or a log.
    pub fn held_credentials(&self) -> Vec<String> {
        self.shared.credentials.values()
    }

    /// Connects to a server that is not mounted and lists what it offers.
    pub async fn look_at_server(
        &self,
        url: &str,
        credential: Option<Credential>,
    ) -> Result<Offer, String> {
        self.shared.outside.look(url, credential).await
    }

    /// The names a new server may not take: those of every pack there is.
    pub fn pack_names(&self) -> BTreeSet<String> {
        self.live()
            .contracts
            .iter()
            .map(|loaded| loaded.contract.domain.clone())
            .collect()
    }

    /// How each connected server stands, by its pack name.
    pub fn server_conditions(&self) -> BTreeMap<String, Condition> {
        self.shared
            .outside
            .conditions()
            .into_iter()
            .filter(|(_, connector, _)| connector == servers::CONNECTOR)
            .map(|(domain, _, condition)| (domain, condition))
            .collect()
    }

    /// Whether `server` could be mounted beside the others, or why not. Nothing is changed.
    pub fn accepts_server(&self, pool: &PgPool, server: &Server) -> Result<(), String> {
        let live = self.live();
        let mut beside = live.contracts.servers.clone();
        beside.retain(|other| other.loaded.contract.domain != server.name);
        self.with_server(pool, &live.contracts.own, &beside, server)
            .map(|_| ())
    }

    /// `beside` and `server`, when the owner's assistant can be built with them.
    fn with_server(
        &self,
        pool: &PgPool,
        own: &[Loaded],
        beside: &[Mounted],
        server: &Server,
    ) -> Result<Contracts, String> {
        let loaded = server.contract()?;
        if let Some(clash) = clash(own, &loaded) {
            return Err(clash);
        }
        let mut servers = beside.to_vec();
        servers.push(Mounted {
            loaded,
            grant: server.grant(),
        });
        let with = Contracts::new(own.to_vec(), servers);
        build(
            &with,
            pool,
            self.guest_port.clone(),
            &self.shared,
            Whose::new(Audience::Admin),
        )?;
        Ok(with)
    }

    /// Reads the servers the owner keeps and mounts the ones with chosen tools, in place of those mounted before. One that
    /// cannot be mounted is logged and left out, and the others keep running. Runs already going keep what they began with.
    pub async fn mount_servers(&self, pool: &PgPool) -> Result<(), AppError> {
        let _one_at_a_time = self.mounting.lock().await;
        let mut chosen = servers::all(pool).await?;
        chosen.retain(|server| !server.is_suggestion());
        self.shared.credentials.hold(&chosen);
        let _no_reload = self
            .reloading
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        let before = self.live();
        let own = &before.contracts.own;
        let mut contracts = Contracts::own(own.clone());
        for server in &chosen {
            match self.with_server(pool, own, &contracts.servers, server) {
                Ok(with) => contracts = with,
                Err(why) => {
                    tracing::error!(server = %server.name, %why, "a connected server could not be mounted");
                }
            }
        }
        for gone in &before.contracts.servers {
            self.shared.outside.unmount(&gone.loaded.contract.domain);
        }
        for server in &contracts.servers {
            let contract = &server.loaded.contract;
            self.shared
                .outside
                .mount(&contract.domain, &contract.connectors);
        }
        *self
            .live
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = Arc::new(Live {
            contracts,
            guest: before.guest.clone(),
            refused: before.refused.clone(),
            folders: before.folders.clone(),
        });
        Ok(())
    }

    /// The skills the owner's assistant may load, by name, from the contracts in use.
    pub fn owner_skills(&self) -> Vec<agent_spec::skill::Skill> {
        let mut skills: Vec<_> = self
            .live()
            .contracts
            .iter()
            .flat_map(|loaded| &loaded.skill_files)
            .filter(|file| file.audiences.iter().any(|audience| audience == "admin"))
            .filter_map(|file| agent_spec::skill::Skill::parse(&file.text).ok())
            .collect();
        skills.sort_by(|a, b| a.name.cmp(&b.name));
        skills.dedup_by(|a, b| a.name == b.name);
        skills
    }

    /// Every tool name a skill may name: those the contracts declare, and the two the host codes itself.
    pub fn known_tool_names(&self) -> BTreeSet<String> {
        let mut names: BTreeSet<String> =
            declared_tools(&self.live().contracts).into_keys().collect();
        names.insert(agent_runtime::shelf::LOAD_TOOL.to_owned());
        names.insert(agent_runtime::offload::READ_TOOL.to_owned());
        names
    }

    /// Whether a contract declares a tool called `name`, so a switch for it means something.
    pub fn declares_tool(&self, name: &str) -> bool {
        self.live().contracts.iter().any(|loaded| {
            loaded
                .contract
                .tools
                .iter()
                .any(|tool| tool.name.as_str() == name)
        })
    }

    /// The skills the owner imported.
    pub fn imported_skills(&self) -> &Arc<ImportedSkills> {
        &self.imported
    }

    /// The agents the owner wrote as specs and turned on.
    pub fn spec_agents(&self) -> &Arc<SpecAgents> {
        &self.spec_agents
    }

    /// The tool and model switches the owner set.
    pub fn kill_switches(&self) -> &Arc<KillSwitches> {
        &self.shared.switches
    }

    /// Reads the saved switches, at boot. A name that is no longer a pack, or now holds an agent, is dropped.
    pub async fn restore_switches(&self, pool: &PgPool) {
        self.shared.switches.restore(pool).await;
        self.imported.restore(pool).await;
        self.spec_agents.restore(pool).await;
        let saved: Option<serde_json::Value> =
            sqlx::query_scalar("select value from site_settings where key = $1")
                .bind(SWITCHES_KEY)
                .fetch_optional(pool)
                .await
                .unwrap_or_else(|error| {
                    tracing::warn!(%error, "the saved pack switches could not be read");
                    None
                });
        let names: Vec<String> = saved
            .and_then(|value| serde_json::from_value(value).ok())
            .unwrap_or_default();
        let valid = names
            .into_iter()
            .filter(|name| self.can_switch(name).is_ok())
            .collect();
        if let Ok(mut off) = self.off.write() {
            *off = valid;
        }
        let enabled: Option<serde_json::Value> =
            sqlx::query_scalar("select value from site_settings where key = $1")
                .bind(ENABLED_KEY)
                .fetch_optional(pool)
                .await
                .unwrap_or_else(|error| {
                    tracing::warn!(%error, "the saved pack choices could not be read");
                    None
                });
        let names: Vec<String> = enabled
            .and_then(|value| serde_json::from_value(value).ok())
            .unwrap_or_default();
        if let Ok(mut on) = self.switched_on.write() {
            *on = names
                .into_iter()
                .filter(|name| OFF_BY_DEFAULT.contains(&name.as_str()))
                .collect();
        }
    }

    fn can_switch(&self, name: &str) -> Result<(), SwitchError> {
        let live = self.live();
        let loaded = live
            .contracts
            .iter()
            .find(|loaded| loaded.contract.domain == name)
            .ok_or_else(|| SwitchError::Unknown(name.to_owned()))?;
        if loaded.contract.agents.is_empty() {
            Ok(())
        } else {
            Err(SwitchError::HoldsAnAgent(name.to_owned()))
        }
    }

    /// Switches a pack on or off for the owner's assistant and keeps the choice. It applies to the next run.
    pub async fn set_pack(&self, pool: &PgPool, name: &str, on: bool) -> Result<(), SwitchError> {
        self.can_switch(name)?;
        let (key, mut names) = if OFF_BY_DEFAULT.contains(&name) {
            (
                ENABLED_KEY,
                self.switched_on
                    .read()
                    .map(|on| on.clone())
                    .unwrap_or_else(|poisoned| poisoned.into_inner().clone()),
            )
        } else {
            (SWITCHES_KEY, self.stored_off())
        };
        // A pack that starts off is kept as "switched on"; any other as "switched off".
        let listed = on == OFF_BY_DEFAULT.contains(&name);
        if listed {
            names.insert(name.to_owned());
        } else {
            names.remove(name);
        }
        let kept: Vec<&String> = names.iter().collect();
        sqlx::query(
            "insert into site_settings (key, value) values ($1, $2) \
             on conflict (key) do update set value = excluded.value, updated_at = now()",
        )
        .bind(key)
        .bind(serde_json::json!(kept))
        .execute(pool)
        .await?;
        let live = if key == ENABLED_KEY {
            &self.switched_on
        } else {
            &self.off
        };
        if let Ok(mut live) = live.write() {
            *live = names;
        }
        Ok(())
    }

    /// The packs not given to the owner's runs: the ones they switched off, and the panel while the swarm size is 1.
    fn off_for_owner(&self) -> BTreeSet<String> {
        let mut off = self.switched_off();
        if self.swarm_size() < 2 {
            off.insert(PANEL_PACK.to_owned());
        }
        off
    }

    /// How many models may sit on a panel; 1 means none.
    pub fn swarm_size(&self) -> usize {
        self.shared.swarm.load(Ordering::Relaxed)
    }

    /// Reads the saved swarm size, at boot.
    pub async fn restore_swarm(&self, pool: &PgPool) {
        self.shared
            .swarm
            .store(panel_pack::load_size(pool).await, Ordering::Relaxed);
    }

    /// Sets and keeps the swarm size (held between 1 and the most a panel may have). It applies from the next run.
    pub async fn set_swarm_size(&self, pool: &PgPool, size: usize) -> Result<usize, sqlx::Error> {
        let size = panel_pack::clamp_size(size);
        panel_pack::save_size(pool, size).await?;
        self.shared.swarm.store(size, Ordering::Relaxed);
        Ok(size)
    }

    /// The contracts that were found but not accepted, with why.
    pub fn refused(&self) -> Vec<(String, String)> {
        self.live().refused.clone()
    }

    /// What every visitor's assistant runs with: built when the contracts are read, and shared.
    pub fn guest_roster(&self) -> Roster {
        self.live().guest.clone()
    }

    /// The tools a chat in Auto mode may apply without a card, read from the contracts in use.
    pub fn auto_tools(&self) -> BTreeSet<agent_core::ToolName> {
        super::chat_mode::auto_tools(&self.live().contracts)
    }

    /// What the owner's assistant runs with, for its admin agent `agent` (the default when `None`). Built for the run around
    /// its `port`, because the admin tools reach the app as that owner.
    pub fn owner_roster(
        &self,
        pool: &PgPool,
        port: Arc<RouterPort>,
        agent: Option<&str>,
        settings_without_card: bool,
    ) -> Result<Roster, AppError> {
        build(
            &self.live().contracts,
            pool,
            port,
            &self.shared,
            Whose {
                agent,
                settings_without_card,
                off: self.off_for_owner(),
                extra_skills: self.imported.turned_on(),
                stored: agent
                    .and_then(|name| self.spec_agents.get(name))
                    .map(|on| on.spec),
                ..Whose::new(Audience::Admin)
            },
        )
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

/// Whose run a roster is built for, and what the owner set for it.
struct Whose<'a> {
    audience: Audience,
    /// The agent by name; the audience's default when `None`.
    agent: Option<&'a str>,
    settings_without_card: bool,
    /// The packs switched off for this run; always empty for visitors.
    off: BTreeSet<String>,
    /// Skills the owner imported and turned on; always empty for visitors.
    extra_skills: Vec<agent_spec::skill::Skill>,
    /// The owner's turned-on spec of the same name as `agent`, run when no contract declares that name.
    stored: Option<agent_spec::AgentSpec>,
}

impl Whose<'_> {
    fn new(audience: Audience) -> Self {
        Self {
            audience,
            agent: None,
            settings_without_card: false,
            off: BTreeSet::new(),
            extra_skills: Vec::new(),
            stored: None,
        }
    }
}

/// Every tool the contracts declare and the audiences it names, so an agent in one contract can list a pack another contract
/// declares. Without this the host would hand an agent only the tools its own contract holds and the tools coded in Rust.
fn declared_tools(contracts: &[Loaded]) -> BTreeMap<String, BTreeSet<String>> {
    contracts
        .iter()
        .flat_map(|loaded| &loaded.contract.tools)
        .map(|tool| {
            (
                tool.name.to_string(),
                tool.audiences.iter().cloned().collect(),
            )
        })
        .collect()
}

/// Checks the contracts against what this app allows and builds what `audience`'s assistant runs with. A problem comes back
/// as the text of what is wrong.
fn build(
    contracts: &Contracts,
    pool: &PgPool,
    port: Arc<RouterPort>,
    shared: &Shared,
    whose: Whose<'_>,
) -> Result<Roster, String> {
    let Whose {
        audience,
        agent,
        settings_without_card,
        off,
        extra_skills,
        stored,
    } = whose;
    let off = &off;
    let shelf = SkillShelf::default();
    let drafts = port.clone();
    let index = ToolIndex::default();
    let mut host = host_bindings(pool, port, shared, settings_without_card, &shelf, &index)
        .map_err(|error| error.to_string())?;
    host.other_tools = declared_tools(contracts);
    let mut domains: Vec<Domain> = Vec::with_capacity(contracts.len());
    let everywhere = (host.allowed_origins.clone(), host.secrets.clone());
    for loaded in contracts.iter() {
        // A server's contract reaches its own address with its own token; no other contract gains either.
        (host.allowed_origins, host.secrets) = match contracts.grant(&loaded.contract.domain) {
            Some(grant) => (
                vec![grant.origin.clone()],
                grant
                    .secret
                    .map(|name| (name.to_owned(), audiences(&["admin"])))
                    .into_iter()
                    .collect(),
            ),
            None => everywhere.clone(),
        };
        domains.push(loaded.assemble(&host).map_err(|error| error.to_string())?);
    }
    let name = audience.name();
    let live = |index: usize| !off.contains(&contracts[index].contract.domain);
    shelf.stock(
        domains
            .iter()
            .enumerate()
            .filter(|(index, _)| live(*index))
            .flat_map(|(_, domain)| domain.skills_for(name).cloned())
            .chain(extra_skills)
            .collect(),
    );
    let given: Vec<Arc<dyn Tool>> = domains
        .iter()
        .enumerate()
        .filter(|(index, _)| live(*index))
        .flat_map(|(_, domain)| domain.tools_for(name).iter().cloned())
        .collect();
    index.list(
        given
            .iter()
            .map(|tool| tool.descriptor().name.to_string())
            .collect(),
    );
    // The other two never see a draft: a visitor's tools show published posts, a web helper's the web.
    let given = match audience {
        Audience::Admin => imported_drafts::marking(given, pool),
        Audience::Guest | Audience::Researcher => given,
    };
    let tools = switchable(
        offloading(given, &artifact_store(pool)),
        &(shared.switches.clone() as Arc<dyn ToolSwitches>),
    );
    // A switched-off pack stays in the set with no tools, so an agent that names it still compiles and simply has none of them.
    let packs = PackSet::compose(
        domains
            .iter()
            .enumerate()
            .map(|(index, domain)| {
                let mut manifest = domain.manifest_for(name);
                if !live(index) {
                    manifest.tools.clear();
                }
                manifest
            })
            .collect(),
        &host.provided,
    )
    .map_err(|error| error.to_string())?;
    let agent = agent.unwrap_or_else(|| audience.agent_name());
    let declaring = domains.iter().find(|domain| {
        domain
            .agents
            .iter()
            .any(|decl| decl.spec.name == agent && decl.audience == name)
    });
    let compiled = match (declaring, stored) {
        (Some(owner), _) => owner.compile(agent, &packs),
        // The owner's own spec is compiled by the assistant's domain, under the owner's limits and the same tool exclusions.
        (None, Some(spec)) => domains
            .iter()
            .find(|domain| domain.name == "assistant")
            .ok_or_else(|| "the assistant domain is missing".to_owned())?
            .compile_spec(&spec, name, &packs),
        (None, None) => return Err(format!("no domain has the {name} agent `{agent}`")),
    }?;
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
    segments.extend(shelf.listing());
    segments.extend(directive_index(&tools, &compiled.spec.role_policy));
    let at_hand = at_hand(&shared.switches);
    segments.extend(open_tools_note(&at_hand.tools, &compiled.spec.role_policy));
    if !off.is_empty() {
        segments.push(format!(
            "The owner has switched these packs off, so their tools are not available: {}.",
            off.iter()
                .map(String::as_str)
                .collect::<Vec<_>>()
                .join(", ")
        ));
    }
    let tools_off = shared.switches.tools_off();
    if audience == Audience::Admin && !tools_off.is_empty() {
        segments.push(format!(
            "The owner has switched these tools off, so a call to one is refused: {}.",
            tools_off
                .iter()
                .map(String::as_str)
                .collect::<Vec<_>>()
                .join(", ")
        ));
    }
    Ok(Roster {
        tools,
        at_hand,
        packs,
        agent: compiled.spec,
        system_prompt: segments.join("\n\n"),
        quota: domains
            .iter()
            .map(|domain| domain.quota_for(name))
            .fold(Quota::default(), Quota::tighter),
        switches: shared.switches.clone(),
        drafts,
        only_route: None,
        credentials: shared.credentials.clone(),
        critic_route: domains
            .iter()
            .flat_map(|domain| &domain.agents)
            .find(|decl| decl.spec.name == super::verify::AGENT && decl.audience == name)
            .map(|decl| {
                (
                    decl.spec.route.primary.clone(),
                    decl.spec.route.fallback.clone(),
                )
            }),
    })
}

/// The `:::` blocks, a line each, for an agent that can look the rest up with `editor.describe_directive`. Built from the
/// registry, so a new directive reaches the agent with nothing written by hand (docs/AGENT-PLAN.md §34.0.1).
fn directive_index(tools: &[Arc<dyn Tool>], policy: &RolePolicy) -> Option<String> {
    let describes = |name: &str| name == editor_pack::DESCRIBE_TOOL_NAME;
    let may_look_up = tools
        .iter()
        .any(|tool| describes(tool.descriptor().name.as_str()))
        && policy
            .allowed_tools
            .iter()
            .any(|tool| describes(tool.as_str()));
    may_look_up.then(|| {
        format!(
            "The site's `:::` blocks, one line each. Before you write or change one, call {} with its name for the exact syntax and an example; never invent a block or an argument.\n{}\n\n{}",
            editor_pack::DESCRIBE_TOOL_NAME,
            render::catalogue::index(render::catalogue::Scope::Content),
            render::catalogue::asked_guide(),
        )
    })
}

/// What an agent is told when some of the tools this prompt names are not shown to it in full.
fn open_tools_note(at_hand: &BTreeSet<ToolName>, policy: &RolePolicy) -> Option<String> {
    let may_open = policy
        .allowed_tools
        .iter()
        .any(|tool| tool.as_str() == OPEN_TOOL);
    (may_open && !at_hand.is_empty()).then(|| {
        format!(
            "Some of the tools named above are not among the ones you are shown: {OPEN_TOOL} lists them. To use one that you are not \
             shown, open it with {OPEN_TOOL} first, with every other one the task will need, and call it in your next step. You do \
             have them all, so never say one is missing."
        )
    })
}

/// Where a run keeps a result that was too long to show, shared by the tools that store one and the tool that reads it back.
fn artifact_store(pool: &PgPool) -> Arc<dyn ArtifactStore> {
    Arc::new(PgArtifacts::new(pool.clone()))
}

/// What the app allows contracts to do.
fn host_bindings(
    pool: &PgPool,
    port: Arc<RouterPort>,
    shared: &Shared,
    settings_without_card: bool,
    shelf: &SkillShelf,
    index: &ToolIndex,
) -> Result<HostBindings, AppError> {
    let dispatch = Arc::new(HostDispatch {
        router: port.clone(),
        outside: shared.outside.clone(),
    });
    let mut host = HostBindings::new(dispatch, Audience::all_caps());
    host.allowed_origins = shared.origins.clone();
    host.allow_plain_http = shared.allow_plain_http;
    // A secret is the owner's: a visitor's connector can never spend one.
    host.secrets = shared
        .secret_names
        .iter()
        .map(|name| (name.clone(), audiences(&["admin"])))
        .collect();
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
    // The owner's tools may reach outside through a declared connector; once a run holds text people
    // outside wrote, such a call waits for the owner. A visitor's audience below has none.
    host.max_effect = EffectClass::External;
    // A module is code the owner (or the assistant, with the owner's yes) wrote: only the owner's tools may be one, and the
    // module's imports are granted by the same route tables as any tool's (plan §58.5).
    host.wasm = Some(WasmHost {
        runtime: shared.sandbox.clone(),
        audiences: audiences(&["admin"]),
    });
    host.provided = site_pack::provided_capabilities();
    host.routes = [
        ("balanced".to_owned(), audiences(&["admin", "researcher"])),
        (
            "fast".to_owned(),
            audiences(&["admin", "guest", "researcher"]),
        ),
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
    let mut site = site_pack::tools(pool).map_err(|error| config_error("tools", error))?;
    let stores = Stores::postgres(pool);
    site.extend(
        passages_pack::public_tools(pool, &stores.pages)
            .map_err(|error| config_error("tools", error))?,
    );
    let own_passages = passages_pack::owner_tools(pool, &stores.pages)
        .map_err(|error| config_error("tools", error))?;
    let memory = memory_pack::tools(pool, &stores).map_err(|error| config_error("tools", error))?;
    let recall =
        memory_pack::read_tools(pool, &stores).map_err(|error| config_error("tools", error))?;
    let mut docs = docs_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?;
    docs.extend(blocks_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?);
    docs.extend(notes_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?);
    docs.extend(social_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?);
    docs.extend(metadata_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?);
    docs.extend(cover_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?);
    docs.extend(replace_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?);
    let checks = check_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?;
    let drafts = drafts_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?;
    let reviews =
        reviews_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?;
    let ideas = ideas_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?;
    let glossary =
        glossary_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?;
    let redirects =
        redirects_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?;
    let servers =
        servers_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?;
    let tags = tags_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?;
    let series = series_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?;
    let settings = settings_pack::tools(port.clone(), pool.clone(), settings_without_card)
        .map_err(|error| config_error("tools", error))?;
    let grammar = grammar_pack::tools(port.clone(), pool.clone(), settings_without_card)
        .map_err(|error| config_error("tools", error))?;
    let grammar_check =
        grammar_pack::read_tools(pool).map_err(|error| config_error("tools", error))?;
    let mut views = views_pack::tools(port.clone(), pool.clone())
        .map_err(|error| config_error("tools", error))?;
    views.extend(
        resolve_pack::tools(port.clone(), pool.clone())
            .map_err(|error| config_error("tools", error))?,
    );
    views.extend(
        calendar_pack::tools(port.clone(), pool.clone())
            .map_err(|error| config_error("tools", error))?,
    );
    views.extend(
        notifications_pack::tools(port.clone(), pool.clone())
            .map_err(|error| config_error("tools", error))?,
    );
    let mut hard =
        lifecycle_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?;
    hard.extend(removals_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?);
    hard.extend(
        moderation_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?,
    );
    hard.extend(reply_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?);
    hard.extend(
        media_pack::tools(port.clone(), pool.clone())
            .map_err(|error| config_error("tools", error))?,
    );
    hard.extend(sample_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?);
    hard.extend(
        operations_pack::tools(port.clone(), pool.clone())
            .map_err(|error| config_error("tools", error))?,
    );
    let editor = editor_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?;
    let research = research_pack::tools(shared.helpers.clone())
        .map_err(|error| config_error("tools", error))?;
    let web =
        web_pack::owner_tools(shared.web.clone()).map_err(|error| config_error("tools", error))?;
    let web_helper =
        web_pack::helper_tools(shared.web.clone()).map_err(|error| config_error("tools", error))?;
    let lookup = lookup_pack::tools(shared.lookups.clone(), port.clone())
        .map_err(|error| config_error("tools", error))?;
    let journal = journal_pack::tools(pool).map_err(|error| config_error("tools", error))?;
    let mut code = code_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?;
    code.extend(draft_code::tools(port.clone()).map_err(|error| config_error("tools", error))?);
    let asm = asm_pack::tools(shared.asm.clone()).map_err(|error| config_error("tools", error))?;
    let panel = panel_pack::tools(pool.clone(), shared.swarm.clone())
        .map_err(|error| config_error("tools", error))?;
    let mut run = run_notes::tools(pool).map_err(|error| config_error("tools", error))?;
    run.push(Arc::new(
        OpenTools::new(index.clone()).map_err(|error| config_error("tools", error))?,
    ));
    let interview = interview_pack::tools(&stores).map_err(|error| config_error("tools", error))?;
    let drafting =
        drafting_pack::tools(port.clone()).map_err(|error| config_error("tools", error))?;
    let admin = admin_pack::tools(port).map_err(|error| config_error("tools", error))?;
    let artifacts = vec![Arc::new(
        ReadArtifact::new(artifact_store(pool)).map_err(|error| config_error("tools", error))?,
    ) as Arc<dyn Tool>];
    let skills = vec![Arc::new(
        LoadSkill::new(shelf.clone())
            .map_err(|error| config_error("tools", error))?
            .noting_in(Arc::new(PgSkillLog::new(pool.clone()))),
    ) as Arc<dyn Tool>];
    host.host_tools = [
        coded(artifacts, Tier::T0, &["admin", "guest"]),
        coded(skills, Tier::T0, &["admin"]),
        coded(site, Tier::T0, &["admin", "guest"]),
        coded(own_passages, Tier::T0, &["admin"]),
        coded(checks, Tier::T0, &["admin"]),
        coded(memory, Tier::T1, &["admin"]),
        coded(recall, Tier::T0, &["admin"]),
        coded(admin, Tier::T0, &["admin"]),
        coded(editor, Tier::T1, &["admin"]),
        coded(research, Tier::T0, &["admin"]),
        coded(web, Tier::T0, &["admin"]),
        coded(web_helper, Tier::T0, &["researcher"]),
        coded(lookup, Tier::T0, &["admin"]),
        coded(journal, Tier::T0, &["admin"]),
        coded(code, Tier::T0, &["admin"]),
        coded(asm, Tier::T0, &["admin"]),
        coded(panel, Tier::T0, &["admin"]),
        coded(run, Tier::T0, &["admin"]),
        coded(interview, Tier::T0, &["admin"]),
        coded(drafting, Tier::T0, &["admin"]),
        coded(docs, Tier::T1, &["admin"]),
        coded(ideas, Tier::T1, &["admin"]),
        coded(glossary, Tier::T1, &["admin"]),
        coded(redirects, Tier::T1, &["admin"]),
        coded(servers, Tier::T1, &["admin"]),
        coded(tags, Tier::T1, &["admin"]),
        coded(series, Tier::T1, &["admin"]),
        coded(reviews, Tier::T1, &["admin"]),
        coded(drafts, Tier::T1, &["admin"]),
        coded(settings, Tier::T2, &["admin"]),
        coded(grammar, Tier::T2, &["admin"]),
        coded(grammar_check, Tier::T0, &["admin"]),
        coded(views, Tier::T2, &["admin"]),
        coded(hard, Tier::T3, &["admin"]),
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
    /// What each audience may be given, whatever a contract asks for. Only the owner's own runs may do more than read.
    pub fn all_caps() -> BTreeMap<String, AudienceCaps> {
        Audience::ALL
            .into_iter()
            .map(|audience| (audience.name().to_owned(), audience.caps()))
            .collect()
    }

    /// What this audience may be given.
    pub fn caps(self) -> AudienceCaps {
        match self {
            Audience::Admin => AudienceCaps {
                max_tier: Tier::T3,
                max_effect: EffectClass::External,
                limits: Limits {
                    // A proposal the check turns back is a failed call, and up to `MAX_REPAIRS` of them in a row are how a
                    // proposal gets better; with one slip before them the default would end the run there.
                    max_consecutive_tool_errors: 5,
                    ..Limits::default()
                },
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
                // Anyone can ask, so the day's use is bounded: the owner's monthly cap is the last line, this keeps one
                // busy day from spending a month. The owner is not limited here.
                quota: Quota {
                    runs_per_day: Some(500),
                    tokens_per_day: None,
                    cost_micros_per_day: Some(3_000_000),
                    tool_calls_per_minute: Some(120),
                },
            },
            // Many pages pass through its context, and each is read again at every later step; the asking run's own money and
            // time cut this down further (`web_pack::share`).
            Audience::Researcher => AudienceCaps {
                max_tier: Tier::T0,
                max_effect: EffectClass::Read,
                limits: Limits {
                    max_steps: 24,
                    max_wall_ms: 240_000,
                    max_tokens: 400_000,
                    max_cost_micros: 300_000,
                    max_consecutive_tool_errors: 5,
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

    pub(super) fn roster(audience: Audience) -> Roster {
        let domains = AgentDomains::load(&lazy_pool(), &DomainSettings::default())
            .expect("the contracts read");
        let port = domains.owner_port("token".to_owned());
        match audience {
            Audience::Researcher => build(
                &domains.live().contracts,
                &lazy_pool(),
                domains.guest_port.clone(),
                &domains.shared,
                Whose::new(audience),
            )
            .expect("the contracts are accepted"),
            Audience::Guest => domains.guest_roster(),
            Audience::Admin => domains
                .owner_roster(&lazy_pool(), port, None, false)
                .expect("the contracts are accepted"),
        }
    }

    #[tokio::test]
    async fn what_may_be_left_to_the_assistant_is_draft_level_in_the_contracts() {
        let domains = AgentDomains::load(&lazy_pool(), &DomainSettings::default())
            .expect("the contracts read");
        let live = domains.live();
        for (name, _) in super::super::dials::MAY_BE_DONE {
            let tool = live
                .contracts
                .iter()
                .flat_map(|loaded| &loaded.contract.tools)
                .find(|tool| tool.name.as_str() == *name)
                .unwrap_or_else(|| panic!("{name} is in no contract"));
            assert_eq!(tool.tier, agent_spec::Tier::T1, "{name}");
        }
    }

    const OWNERS_SPEC: &str = r#"
name = "tidy"
version = 1
role = "tidy"
route = { primary = "fast" }
packs = ["site"]
tier_ceiling = "T0"
limits = { steps = 3 }
stop = ["budget", "owner_cancel"]
"#;

    #[tokio::test]
    async fn a_spec_the_owner_turned_on_runs_as_an_agent_under_its_own_name_with_its_own_limits() {
        let domains = AgentDomains::load(&lazy_pool(), &DomainSettings::default())
            .expect("the contracts read");
        let spec = agent_spec::AgentSpec::from_toml(OWNERS_SPEC).expect("reads");
        assert!(!domains.has_agent(Audience::Admin, "tidy"));

        domains.spec_agents().put_in_memory(1, spec);

        assert!(domains.has_agent(Audience::Admin, "tidy"));
        assert!(
            domains
                .agent_names(Audience::Admin)
                .contains(&"tidy".to_owned())
        );
        assert!(
            !domains
                .declared_agent_names(Audience::Admin)
                .contains(&"tidy".to_owned()),
            "a contract does not declare it, so its name is still free to save a next version under"
        );
        assert!(
            !domains.has_agent(Audience::Guest, "tidy"),
            "visitors never get the owner's agents"
        );
        let port = domains.owner_port("token".to_owned());
        let roster = domains
            .owner_roster(&lazy_pool(), port, Some("tidy"), false)
            .expect("compiles under the owner's ceiling");
        assert_eq!(roster.agent.name, "tidy");
        assert_eq!(roster.agent.limits.max_steps, 3);
        let tools: Vec<&str> = roster
            .agent
            .role_policy
            .allowed_tools
            .iter()
            .map(|tool| tool.as_str())
            .collect();
        assert!(tools.contains(&"site.search"));
        assert!(
            !tools.iter().any(|tool| tool.starts_with("docs.")),
            "only the tools of the packs it names: {tools:?}"
        );
    }

    #[tokio::test]
    async fn a_spec_cannot_take_more_than_the_owner_may_be_given_or_a_pack_that_is_not_installed() {
        let domains = AgentDomains::load(&lazy_pool(), &DomainSettings::default())
            .expect("the contracts read");
        let greedy = OWNERS_SPEC.replace("limits = { steps = 3 }", "limits = { steps = 100000 }");
        let missing = OWNERS_SPEC.replace("packs = [\"site\"]", "packs = [\"not-installed\"]");
        for text in [greedy, missing] {
            domains
                .spec_agents()
                .put_in_memory(1, agent_spec::AgentSpec::from_toml(&text).expect("reads"));
            let port = domains.owner_port("token".to_owned());

            let built = domains.owner_roster(&lazy_pool(), port, Some("tidy"), false);

            assert!(
                built.is_err(),
                "refused at compile, as a contract's agent would be: {text}"
            );
        }
    }

    #[tokio::test]
    async fn the_catalogue_lists_every_built_in_contract_with_its_agents() {
        let domains = AgentDomains::load(&lazy_pool(), &DomainSettings::default())
            .expect("the contracts read");
        let catalogue = domains.catalogue();
        assert_eq!(catalogue.packs.len(), BUILT_IN.len());
        assert!(catalogue.packs.iter().all(|pack| pack.built_in));
        assert!(
            catalogue
                .agents
                .iter()
                .any(|agent| agent.audience == "admin" && agent.domain == "assistant")
        );
        assert!(catalogue.refused.is_empty());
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
    async fn a_guests_day_is_limited_by_the_host_and_the_owners_is_not() {
        let guest = roster(Audience::Guest).quota;

        assert_eq!(guest.runs_per_day, Some(500));
        assert!(guest.cost_micros_per_day.is_some() && guest.tool_calls_per_minute.is_some());
        assert!(roster(Audience::Admin).quota.is_unlimited());
    }

    #[tokio::test]
    async fn the_assembly_pack_is_given_to_a_run_only_after_the_owner_switches_it_on() {
        let domains = AgentDomains::load(&lazy_pool(), &DomainSettings::default())
            .expect("the contracts read");
        let has_view = |domains: &AgentDomains| {
            let port = domains.owner_port("token".to_owned());
            let roster = domains
                .owner_roster(&lazy_pool(), port, None, false)
                .expect("the contracts are accepted");
            allowed(&roster).contains(&asm_pack::VIEW)
        };
        assert!(domains.switched_off().contains(asm_pack::PACK));
        assert!(!has_view(&domains));
        domains
            .switched_on
            .write()
            .expect("lock")
            .insert(asm_pack::PACK.to_owned());
        assert!(!domains.switched_off().contains(asm_pack::PACK));
        assert!(has_view(&domains));
    }

    fn named_roster(agent: &str) -> Roster {
        let domains = AgentDomains::load(&lazy_pool(), &DomainSettings::default())
            .expect("the contracts read");
        domains
            .owner_roster(
                &lazy_pool(),
                domains.owner_port("token".to_owned()),
                Some(agent),
                false,
            )
            .expect("the contracts are accepted")
    }

    #[tokio::test]
    async fn the_writer_edits_drafts_but_cannot_publish_or_delete_and_the_reviewer_only_reads() {
        let writer = named_roster("writer");
        let writer_tools = allowed(&writer);
        assert!(writer_tools.contains(&"docs.replace_text"));
        assert!(writer_tools.contains(&"editor.run_tool"));
        assert!(!writer_tools.contains(&"docs.set_status"));
        assert!(!writer_tools.contains(&"docs.delete"));
        assert!(!writer_tools.contains(&"settings.set_theme"));
        assert!(!writer_tools.contains(&"backup.run"));

        let reviewer = named_roster("reviewer");
        let reviewer_tools = allowed(&reviewer);
        assert!(reviewer_tools.contains(&"admin.read"));
        assert!(reviewer_tools.contains(&"docs.review"));
        assert!(reviewer_tools.contains(&"code.run_block"));
        assert!(
            reviewer
                .tools
                .iter()
                .map(|tool| tool.descriptor())
                .filter(|tool| reviewer_tools.contains(&tool.name.as_str()))
                .all(|tool| tool.effect != EffectClass::Propose),
            "a reviewer proposes nothing: {reviewer_tools:?}"
        );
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
                "artifacts.read",
                "backup.run",
                "calendar.move_post",
                "calendar.set_due",
                "code.list_blocks",
                "code.run_block",
                "code.rust_bench",
                "code.rust_check",
                "docs.add_change_note",
                "docs.animate_diagram",
                "docs.append_text",
                "docs.change_diagram",
                "docs.check",
                "docs.delete",
                "docs.duplicate",
                "docs.insert_block",
                "docs.insert_demo",
                "docs.insert_diagram",
                "docs.move_block",
                "docs.offer_covers",
                "docs.outline",
                "docs.passages",
                "docs.propose_replace_everywhere",
                "docs.propose_replace_text",
                "docs.read_section",
                "docs.remove_change_note",
                "docs.replace_text",
                "docs.review",
                "docs.set_directive_args",
                "docs.set_metadata",
                "docs.set_social",
                "docs.set_status",
                "docs.split_section",
                "docs.start_draft",
                "docs.wrap_in_directive",
                "drafting.offer",
                "drafting.suggest",
                "editor.audit_access",
                "editor.describe_directive",
                "editor.run_tool",
                "github.sync",
                "glossary.add",
                "glossary.delete",
                "glossary.update",
                "grammar.add_word",
                "grammar.check",
                "grammar.remove_word",
                "grammar.set_rule",
                "guestbook.approve",
                "guestbook.delete",
                "ideas.add",
                "ideas.delete",
                "ideas.make_draft",
                "ideas.update",
                "interview.write_section",
                "journal.recent",
                "library.save_view",
                "lookup.advisories",
                "lookup.browser_support",
                "lookup.docs",
                "lookup.package",
                "lookup.paper",
                "media.add_attached",
                "media.delete",
                "memory.remember",
                "memory.review",
                "memory.search_conversations",
                "newsletter.send_test",
                "notifications.mark_read",
                "redirects.delete",
                "redirects.set",
                "research.ask",
                "reviews.create_link",
                "reviews.reply",
                "reviews.resolve_comment",
                "reviews.revoke_link",
                "run.notes.get",
                "run.notes.set",
                "run.open_tools",
                "sample.set_shown",
                "series.create",
                "series.delete",
                "series.from_template",
                "series.set_parts",
                "series.update",
                "servers.suggest",
                "settings.set_digest",
                "settings.set_featured",
                "settings.set_fonts",
                "settings.set_layout",
                "settings.set_navigation",
                "settings.set_notice",
                "settings.set_profile",
                "settings.set_search",
                "settings.set_theme",
                "settings.set_topic",
                "settings.set_writing_goal",
                "site.list_recent",
                "site.passages",
                "site.search",
                "skills.load",
                "tags.merge",
                "tags.remove",
                "ui.close_panels",
                "ui.fill_field",
                "ui.find",
                "ui.go_to_heading",
                "ui.move_view",
                "ui.open_page",
                "ui.open_panel",
                "ui.select_rows",
                "ui.set_filter",
                "ui.set_grammar",
                "ui.set_preview",
                "ui.set_typewriter",
                "ui.set_view",
                "ui.snapshot",
                "web.research"
            ]
        );
        let mut guest_tools = allowed(&guest);
        guest_tools.sort_unstable();
        assert_eq!(
            guest_tools,
            [
                "artifacts.read",
                "site.list_recent",
                "site.passages",
                "site.search"
            ]
        );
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
        assert_eq!(registered(&admin).len(), 120);
        assert_eq!(
            registered(&guest),
            [
                "artifacts.read",
                "site.list_recent",
                "site.passages",
                "site.search"
            ]
        );
    }

    /// A page can say anything to the run that reads it, so that run must have nothing to lose: no tool that writes, sends or
    /// reads what is the owner's, and nothing about them in its prompt.
    #[tokio::test]
    async fn the_run_that_reads_web_pages_can_search_open_and_keep_and_nothing_else() {
        let researcher = roster(Audience::Researcher);
        let mut registered: Vec<&str> = researcher
            .tools
            .iter()
            .map(|tool| tool.descriptor().name.as_str())
            .collect();
        registered.sort_unstable();
        assert_eq!(registered, ["web.keep", "web.open", "web.search"]);
        assert!(
            researcher
                .tools
                .iter()
                .all(|tool| tool.descriptor().effect == EffectClass::Read)
        );
        assert!(!researcher.system_prompt.contains("memory."));
        assert!(!researcher.system_prompt.contains("admin."));

        let admin = roster(Audience::Admin);
        let admin_tools = allowed(&admin);
        assert!(admin_tools.contains(&web_pack::RESEARCH));
        assert!(
            !admin_tools
                .iter()
                .any(|tool| ["web.search", "web.open", "web.keep"].contains(tool)),
            "the owner's run never reads a page itself"
        );
    }

    #[test]
    fn every_preference_tool_counts_toward_the_daily_limit() {
        let mut uncounted = Vec::new();
        for contract in BUILT_IN {
            let contract: Value = serde_json::from_str(contract).expect("a contract is JSON");
            for tool in contract["tools"].as_array().into_iter().flatten() {
                let name = tool["name"].as_str().expect("a tool has a name");
                // A browser tool changes only what that browser shows: nothing is written down for the limit to count.
                if tool["bind"]["kind"] != "client"
                    && tool["tier"] == "T2"
                    && !crate::infra::agent::journal::counts_toward_daily_limit(name)
                {
                    uncounted.push(name.to_owned());
                }
            }
        }
        assert!(
            uncounted.is_empty(),
            "T2 tools the daily limit would not count (add them to journal::DAILY_LIMITED): {uncounted:?}"
        );
    }

    /// The tools of the built-in contracts, as declared: name, tier and how they are bound.
    fn declared_tools() -> Vec<(String, String, String)> {
        BUILT_IN
            .iter()
            .flat_map(|contract| {
                let contract: Value = serde_json::from_str(contract).expect("a contract is JSON");
                contract["tools"].as_array().cloned().unwrap_or_default()
            })
            .map(|tool| {
                let text = |value: &Value| value.as_str().unwrap_or_default().to_owned();
                (
                    text(&tool["name"]),
                    text(&tool["tier"]),
                    text(&tool["bind"]["kind"]),
                )
            })
            .collect()
    }

    /// Publish-class tools exist only as prepared actions: the owner's Allow card is the press (§31, §60, decided
    /// 2026-12-18). A new name here is a decision to let the assistant ask for one more thing readers can see or lose.
    #[tokio::test]
    async fn every_publish_class_tool_is_listed_here_and_waits_for_the_owner_in_every_mode() {
        let mut publish_class: Vec<String> = declared_tools()
            .into_iter()
            .filter(|(_, tier, _)| tier == "T3")
            .map(|(name, ..)| name)
            .collect();
        publish_class.sort();
        assert_eq!(
            publish_class,
            [
                "backup.run",
                "docs.delete",
                "docs.remove_change_note",
                "docs.set_status",
                "github.sync",
                "glossary.delete",
                "guestbook.approve",
                "guestbook.delete",
                "ideas.delete",
                "media.add_attached",
                "media.delete",
                "newsletter.send_test",
                "redirects.delete",
                "reviews.reply",
                "reviews.revoke_link",
                "sample.set_shown",
                "series.delete"
            ]
        );
        let registered = roster(Audience::Admin);
        let auto = AgentDomains::load(&lazy_pool(), &DomainSettings::default())
            .expect("the contracts read")
            .auto_tools();
        for name in publish_class {
            let tool = registered
                .tools
                .iter()
                .find(|tool| tool.descriptor().name.as_str() == name)
                .unwrap_or_else(|| panic!("{name} is registered"));
            assert!(
                tool.descriptor().requires_owner,
                "{name} runs without the owner"
            );
            assert!(
                !auto.contains(&tool.descriptor().name),
                "Auto applies {name}"
            );
        }
    }

    /// The assistant's own switches, caps, keys and permissions are under Settings → AI and Account. No tool writes them:
    /// these are all the settings tools there are.
    #[test]
    fn no_tool_changes_the_assistants_own_limits_or_keys() {
        let mut settings: Vec<String> = declared_tools()
            .into_iter()
            .map(|(name, ..)| name)
            .filter(|name| name.starts_with("settings."))
            .collect();
        settings.sort();
        assert_eq!(
            settings,
            [
                "settings.set_digest",
                "settings.set_featured",
                "settings.set_fonts",
                "settings.set_layout",
                "settings.set_navigation",
                "settings.set_notice",
                "settings.set_profile",
                "settings.set_search",
                "settings.set_theme",
                "settings.set_topic",
                "settings.set_writing_goal"
            ]
        );
    }

    /// A browser tool runs on the owner's screen with no card, so it may only look (T0) or change what stays in
    /// that browser (T2): its preferences, or a form the owner has not saved. Draft edits go through the journaled `docs.*` tools and publishing has no browser tool at all.
    #[test]
    fn a_browser_tool_never_edits_a_draft_or_publishes() {
        let browser: Vec<(String, String)> = declared_tools()
            .into_iter()
            .filter(|(_, _, bound)| bound == "client")
            .map(|(name, tier, _)| (name, tier))
            .collect();
        assert!(!browser.is_empty());
        for (name, tier) in browser {
            assert!(tier == "T0" || tier == "T2", "{name} is {tier}");
            assert!(name.starts_with("ui."), "{name} is outside the ui pack");
        }
    }

    #[tokio::test]
    async fn every_visitor_run_shares_the_guest_tools_and_so_their_caches() {
        let pool = lazy_pool();
        let domains =
            AgentDomains::load(&pool, &DomainSettings::default()).expect("the contracts read");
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
            .owner_roster(&pool, domains.owner_port("token".to_owned()), None, false)
            .expect("roster");
        let owners_again = domains
            .owner_roster(&pool, domains.owner_port("token".to_owned()), None, false)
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
        for audience in Audience::ALL {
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
        assert_eq!(admin.limits.max_steps, 24);
    }

    #[tokio::test]
    async fn only_the_owners_agent_is_given_the_directive_index() {
        let index = render::catalogue::index(render::catalogue::Scope::Content);
        let asked = render::catalogue::asked_guide();
        let admin = roster(Audience::Admin).system_prompt;
        assert!(admin.contains(&index) && admin.contains(&asked));
        assert!(
            !roster(Audience::Guest)
                .system_prompt
                .contains("`:::timeline`")
        );
    }

    #[tokio::test]
    async fn each_audience_is_given_its_own_system_prompt() {
        let admin = roster(Audience::Admin).system_prompt;
        let guest = roster(Audience::Guest).system_prompt;
        assert!(admin.contains("working for its owner") && admin.contains("memory.remember"));
        assert!(guest.contains("visitor") && !guest.contains("memory.remember"));
    }

    #[tokio::test]
    async fn every_tool_kept_at_hand_is_one_the_assistant_has_and_it_can_open_the_others() {
        let roster = roster(Audience::Admin);
        let allowed = &roster.agent.role_policy.allowed_tools;

        let missing: Vec<_> = roster.at_hand.tools.difference(allowed).collect();

        assert!(missing.is_empty(), "{missing:?}");
        assert!(allowed.iter().any(|tool| tool.as_str() == OPEN_TOOL));
        assert!(roster.system_prompt.contains(OPEN_TOOL));
    }

    #[tokio::test]
    async fn the_owner_is_told_which_skills_exist_and_a_visitor_is_told_of_none() {
        let admin = roster(Audience::Admin).system_prompt;
        let guest = roster(Audience::Guest).system_prompt;
        assert!(
            admin.contains("skills.load")
                && admin.contains("- voice:")
                && admin.contains("- editor-review:")
                && admin.contains("- line-edit:")
        );
        assert!(!guest.contains("skills.load"));
    }

    /// The prompt teaches the callout by example, so the example has to be one the renderer accepts as written.
    #[tokio::test]
    async fn the_callout_example_in_the_answer_format_prompt_renders_as_a_callout() {
        use render::{MarkdownRenderer, NoLinkTargets, Renderer};
        for audience in [Audience::Admin, Audience::Guest] {
            let prompt = roster(audience).system_prompt;
            let start = prompt
                .find(":::callout tip")
                .expect("the prompt shows a callout");
            let example = &prompt[start..];
            let end = example.find("\n:::").expect("the example is closed") + "\n:::".len();
            let rendered = MarkdownRenderer::new().render(&example[..end], &NoLinkTargets);
            assert!(
                rendered.diagnostics.is_empty(),
                "{:?}",
                rendered.diagnostics
            );
            assert!(rendered.html.contains("callout"), "{}", rendered.html);
        }
    }

    fn settings_for(dir: &Path) -> DomainSettings {
        DomainSettings {
            extra_dir: Some(dir.to_path_buf()),
            ..DomainSettings::default()
        }
    }

    /// What the app allows, with no outside servers and no secrets.
    fn test_host() -> HostBindings {
        let helpers = Arc::new(LateHelpers::default());
        let credentials = Arc::new(HeldCredentials::new(Secrets::default()));
        let shared = Shared {
            outside: Arc::new(
                Connectors::new(
                    credentials.clone(),
                    Options {
                        allow_plain_http: false,
                        may_reach: is_public_address,
                    },
                )
                .expect("clients"),
            ),
            credentials,
            origins: Vec::new(),
            allow_plain_http: false,
            secret_names: BTreeSet::new(),
            helpers: helpers.clone(),
            web: Arc::new(web_pack::Research::new(
                helpers,
                Arc::new(LiveWeb::new(lazy_pool(), "https://example.org").expect("client")),
            )),
            lookups: Arc::new(Lookups::new(
                RegistryClient::new("https://example.org").expect("client"),
            )),
            asm: Arc::new(AsmView::new(
                RegistryClient::new("https://example.org").expect("client"),
            )),
            swarm: Arc::new(AtomicUsize::new(DEFAULT_SWARM_SIZE)),
            sandbox: Arc::new(WasmiRuntime::new()),
            switches: Arc::default(),
        };
        host_bindings(
            &lazy_pool(),
            Arc::new(RouterPort::visitor(LateRouter::default())),
            &shared,
            false,
            &SkillShelf::default(),
            &ToolIndex::default(),
        )
        .expect("host")
    }

    /// The assistant contract with the guest's agent changed by `edit`, assembled with the other built-in domains.
    fn guest_agent_edited(edit: impl FnOnce(&mut Value)) -> Result<Vec<Domain>, Vec<String>> {
        let mut texts: Vec<Value> = BUILT_IN
            .iter()
            .map(|text| serde_json::from_str(text).expect("json"))
            .collect();
        let assistant = texts
            .iter_mut()
            .find(|text| text["domain"] == "assistant")
            .expect("the assistant domain");
        edit(&mut assistant["agents"][1]["spec"]);
        let host = test_host();
        let files = built_in_files();
        texts
            .iter()
            .map(|value| {
                DomainContract::load(&value.to_string(), &files)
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
        let host = test_host();
        let packs = PackSet::compose(
            domains
                .iter()
                .map(|domain| domain.manifest_for("guest"))
                .collect(),
            &host.provided,
        )
        .expect("composes");
        let assistant = domains
            .iter()
            .find(|domain| domain.name == "assistant")
            .expect("the assistant domain");
        let compiled = assistant.compile("reader", &packs).expect("compiles");
        let mut tools: Vec<&str> = compiled
            .spec
            .role_policy
            .allowed_tools
            .iter()
            .map(|tool| tool.as_str())
            .collect();
        tools.sort_unstable();
        assert_eq!(tools, ["site.list_recent", "site.passages", "site.search"]);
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

    fn write_contract(dir: &Path, folder: &str, contract: &Value) {
        std::fs::create_dir_all(dir.join(folder)).expect("folder");
        std::fs::write(dir.join(folder).join("domain.json"), contract.to_string())
            .expect("contract");
    }

    fn outcome<'a>(report: &'a ReloadReport, pack: &str) -> &'a PackOutcome {
        report
            .packs
            .iter()
            .find(|outcome| outcome.pack == pack)
            .unwrap_or_else(|| panic!("no outcome for `{pack}` in {report:?}"))
    }

    #[tokio::test]
    async fn a_pack_put_in_the_folder_runs_after_a_reload_and_not_before() {
        let dir = folder_with("reload-add", &[]);
        std::fs::create_dir_all(&dir).expect("folder");
        let domains = AgentDomains::load(&lazy_pool(), &settings_for(&dir)).expect("loads");
        assert!(!domains.has_agent(Audience::Admin, "recent_helper"));

        write_contract(&dir, "recent", &extra("/posts", json!(["admin"])));
        let report = domains.reload(&lazy_pool()).expect("reloads");

        assert_eq!(outcome(&report, "recent").status, PackStatus::Added);
        assert!(domains.has_agent(Audience::Admin, "recent_helper"));
    }

    #[tokio::test]
    async fn a_changed_pack_replaces_the_running_one_only_with_a_higher_version() {
        let dir = folder_with(
            "reload-version",
            &[("recent", extra("/posts", json!(["admin"])))],
        );
        let domains = AgentDomains::load(&lazy_pool(), &settings_for(&dir)).expect("loads");
        let mut edited = extra("/posts", json!(["admin"]));
        edited["tools"][0]["description"] = json!("The newest posts, first.");

        write_contract(&dir, "recent", &edited);
        let stale = domains.reload(&lazy_pool()).expect("reloads");
        let refused = outcome(&stale, "recent");
        assert_eq!(refused.status, PackStatus::Refused);
        assert!(
            refused
                .why
                .as_deref()
                .is_some_and(|why| why.contains("does not go above")),
            "{refused:?}"
        );
        assert!(
            domains.has_agent(Audience::Admin, "recent_helper"),
            "the running one stays"
        );

        edited["version"] = json!(2);
        write_contract(&dir, "recent", &edited);
        let bumped = domains.reload(&lazy_pool()).expect("reloads");
        let changed = outcome(&bumped, "recent");
        assert_eq!(changed.status, PackStatus::Changed);
        assert_eq!(
            (changed.from_version, changed.to_version),
            (Some(1), Some(2))
        );
        assert_eq!(changed.changes, ["tool `recent.list` changed"]);
    }

    #[tokio::test]
    async fn reading_an_unchanged_folder_again_changes_nothing() {
        let dir = folder_with(
            "reload-same",
            &[("recent", extra("/posts", json!(["admin"])))],
        );
        let domains = AgentDomains::load(&lazy_pool(), &settings_for(&dir)).expect("loads");

        let report = domains.reload(&lazy_pool()).expect("reloads");

        assert_eq!(outcome(&report, "recent").status, PackStatus::Unchanged);
        assert!(domains.has_agent(Audience::Admin, "recent_helper"));
    }

    #[tokio::test]
    async fn a_half_saved_pack_does_not_stop_the_one_that_is_running() {
        let dir = folder_with(
            "reload-broken",
            &[("recent", extra("/posts", json!(["admin"])))],
        );
        let domains = AgentDomains::load(&lazy_pool(), &settings_for(&dir)).expect("loads");
        std::fs::write(dir.join("recent").join("domain.json"), "{ \"domain\": ").expect("write");

        let report = domains.reload(&lazy_pool()).expect("reloads");

        assert_eq!(outcome(&report, "recent").status, PackStatus::Refused);
        assert!(domains.has_agent(Audience::Admin, "recent_helper"));
    }

    #[tokio::test]
    async fn a_pack_whose_folder_is_gone_is_removed_for_new_runs() {
        let dir = folder_with(
            "reload-gone",
            &[("recent", extra("/posts", json!(["admin"])))],
        );
        let domains = AgentDomains::load(&lazy_pool(), &settings_for(&dir)).expect("loads");
        std::fs::remove_dir_all(dir.join("recent")).expect("remove");

        let report = domains.reload(&lazy_pool()).expect("reloads");

        assert_eq!(outcome(&report, "recent").status, PackStatus::Removed);
        assert!(!domains.has_agent(Audience::Admin, "recent_helper"));
        assert!(domains.has_agent(Audience::Admin, "assistant"));
    }

    #[tokio::test]
    async fn a_connector_comes_changes_and_goes_with_its_pack_at_a_reload() {
        let dir = folder_with("reload-connector", &[]);
        std::fs::create_dir_all(&dir).expect("folder");
        let settings = settings_with(&dir, &["https://api.example.org"], &[]);
        let domains = AgentDomains::load(&lazy_pool(), &settings).expect("loads");
        let registered = || domains.shared.outside.conditions();
        let mut contract = with_connector(json!(["admin"]), json!({ "kind": "none" }));
        write_contract(&dir, "recent", &contract);

        let report = domains.reload(&lazy_pool()).expect("reloads");
        assert_eq!(outcome(&report, "recent").status, PackStatus::Added);
        assert_eq!(
            registered(),
            [("recent".into(), "papers".into(), Condition::Ready)]
        );

        // Another address in the same version is refused, and the one running stays.
        contract["connectors"][0]["url"] = json!("https://api.example.org/v2");
        write_contract(&dir, "recent", &contract);
        let report = domains.reload(&lazy_pool()).expect("reloads");
        assert_eq!(outcome(&report, "recent").status, PackStatus::Refused);
        assert_eq!(registered().len(), 1);

        contract["version"] = json!(9);
        write_contract(&dir, "recent", &contract);
        let report = domains.reload(&lazy_pool()).expect("reloads");
        let changed = outcome(&report, "recent");
        assert_eq!(changed.status, PackStatus::Changed);
        assert!(
            changed
                .changes
                .contains(&"connector `papers` changed".to_owned()),
            "{changed:?}"
        );

        std::fs::remove_dir_all(dir.join("recent")).expect("remove");
        domains.reload(&lazy_pool()).expect("reloads");
        assert!(registered().is_empty());
    }

    #[tokio::test]
    async fn an_extra_contract_in_the_folder_adds_an_agent_the_owner_can_run() {
        let dir = folder_with(
            "good",
            &[("recent", extra("/posts", json!(["admin", "guest"])))],
        );
        let domains = AgentDomains::load(&lazy_pool(), &settings_for(&dir)).expect("loads");
        assert!(domains.refused().is_empty(), "{:?}", domains.refused());
        assert!(domains.has_agent(Audience::Admin, "recent_helper"));
        assert!(!domains.has_agent(Audience::Guest, "recent_helper"));
        let roster = domains
            .owner_roster(
                &lazy_pool(),
                domains.owner_port("token".to_owned()),
                Some("recent_helper"),
                false,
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
        let domains = AgentDomains::load(&lazy_pool(), &settings_for(&dir)).expect("loads");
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
        let domains = AgentDomains::load(&lazy_pool(), &settings_for(&dir)).expect("loads");
        assert_eq!(domains.refused().len(), 1, "{:?}", domains.refused());
    }

    #[tokio::test]
    async fn an_extra_contract_cannot_name_a_tool_outside_its_own_pack() {
        for taken in ["docs.read", "docs.anything", "list"] {
            let mut contract = extra("/posts", json!(["admin"]));
            contract["tools"][0]["name"] = json!(taken);
            let dir = folder_with("tool-name", &[("recent", contract)]);

            let domains = AgentDomains::load(&lazy_pool(), &settings_for(&dir)).expect("loads");

            assert_eq!(domains.refused().len(), 1, "{taken} was taken");
            assert!(!domains.has_agent(Audience::Admin, "recent_helper"));
        }
    }

    /// An extra contract with one web API connector and one tool bound to it.
    fn with_connector(audiences: Value, auth: Value) -> Value {
        let mut contract = extra("/posts", json!(["admin"]));
        contract["tools"][0] = json!({
            "name": "recent.lookup", "description": "Look a paper up.", "tier": "T1", "effect": "external",
            "audiences": ["admin"], "input_schema": { "type": "object", "properties": {} },
            "bind": { "kind": "connector", "connector": "papers", "verb": "read", "path": "/works" }
        });
        contract["connectors"] = json!([{
            "name": "papers", "kind": "http", "url": "https://api.example.org", "auth": auth,
            "audiences": audiences, "allow_paths": ["/works"]
        }]);
        contract
    }

    fn settings_with(dir: &Path, origins: &[&str], secrets: &[(&str, &str)]) -> DomainSettings {
        DomainSettings {
            allowed_origins: origins.iter().map(|o| (*o).to_owned()).collect(),
            secrets: secrets
                .iter()
                .map(|(k, v)| ((*k).to_owned(), (*v).to_owned()))
                .collect(),
            ..settings_for(dir)
        }
    }

    #[tokio::test]
    async fn a_connector_is_reached_only_on_an_origin_the_owner_allowed() {
        let dir = folder_with(
            "origin",
            &[(
                "recent",
                with_connector(json!(["admin"]), json!({ "kind": "none" })),
            )],
        );
        let closed = AgentDomains::load(&lazy_pool(), &settings_for(&dir)).expect("loads");
        assert_eq!(closed.refused().len(), 1, "no origin is allowed by default");
        let open = AgentDomains::load(
            &lazy_pool(),
            &settings_with(&dir, &["https://api.example.org"], &[]),
        )
        .expect("loads");
        assert!(open.refused().is_empty(), "{:?}", open.refused());
        assert!(open.has_agent(Audience::Admin, "recent_helper"));
    }

    #[tokio::test]
    async fn a_secret_is_spent_only_by_the_owners_connectors() {
        let bearer = json!({ "kind": "bearer", "secret": "PAPERS_TOKEN" });
        let owners = folder_with(
            "secret-admin",
            &[("recent", with_connector(json!(["admin"]), bearer.clone()))],
        );
        let settings = |dir: &Path| {
            settings_with(
                dir,
                &["https://api.example.org"],
                &[("PAPERS_TOKEN", "s3cret")],
            )
        };
        assert!(
            AgentDomains::load(&lazy_pool(), &settings(&owners))
                .expect("loads")
                .refused()
                .is_empty()
        );
        let visitors = folder_with(
            "secret-guest",
            &[(
                "recent",
                with_connector(json!(["admin", "guest"]), bearer.clone()),
            )],
        );
        let leaky = AgentDomains::load(&lazy_pool(), &settings(&visitors)).expect("loads");
        assert_eq!(
            leaky.refused().len(),
            1,
            "a guest connector must not spend the owner's secret"
        );
        let unheld = AgentDomains::load(
            &lazy_pool(),
            &settings_with(&owners, &["https://api.example.org"], &[]),
        )
        .expect("loads");
        assert_eq!(
            unheld.refused().len(),
            1,
            "a secret the host does not hold stops the load"
        );
    }
    fn example_dir() -> std::path::PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("src/infra/agent/example_domains")
    }

    /// The example folder copied to a scratch place, so a test can change a file of it.
    fn copied_example(name: &str) -> std::path::PathBuf {
        let target = std::env::temp_dir().join(format!("agent-wasm-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&target);
        std::fs::create_dir_all(target.join("text_stats")).expect("folder");
        for file in ["domain.json", "text_stats.wasm"] {
            std::fs::copy(
                example_dir().join("text_stats").join(file),
                target.join("text_stats").join(file),
            )
            .expect("copies");
        }
        target
    }

    /// Regenerate the binary after editing the source with `UPDATE_EXAMPLE_WASM=1 cargo test text_stats_binary`, then put
    /// the printed hash in `domain.json`: the pin is what the owner reviews.
    #[test]
    fn the_text_stats_binary_is_what_its_source_compiles_to() {
        let folder = example_dir().join("text_stats");
        let compiled =
            wat::parse_file(folder.join("text_stats.wat")).expect("the source is valid text");
        if std::env::var_os("UPDATE_EXAMPLE_WASM").is_some() {
            std::fs::write(folder.join("text_stats.wasm"), &compiled).expect("writes");
            println!("sha256 {}", agent_domain::module_sha256(&compiled));
        }
        let committed = std::fs::read(folder.join("text_stats.wasm")).expect("the binary exists");
        assert_eq!(
            committed, compiled,
            "text_stats.wasm is out of date; regenerate with UPDATE_EXAMPLE_WASM=1"
        );
    }

    #[tokio::test]
    async fn the_text_stats_example_loads_from_the_owners_folder_and_measures_a_passage() {
        let settings = DomainSettings {
            extra_dir: Some(example_dir()),
            ..DomainSettings::default()
        };
        let domains = AgentDomains::load(&lazy_pool(), &settings).expect("loads");
        assert!(domains.refused().is_empty(), "{:?}", domains.refused());
        let owner = domains
            .owner_roster(
                &lazy_pool(),
                domains.owner_port("token".to_owned()),
                Some("text_stats_helper"),
                false,
            )
            .expect("roster");
        assert_eq!(allowed(&owner), ["text_stats.measure"]);
        let measure = owner
            .tools
            .iter()
            .find(|tool| tool.descriptor().name.as_str() == "text_stats.measure")
            .expect("registered for the owner");
        let context = agent_ports::ToolContext::detached(
            agent_core::RunId(uuid::Uuid::nil()),
            agent_core::CallId::new("c1").expect("id"),
            String::new(),
        );
        let text = "It's a short note. Is it read in a minute? Yes!\nA second line, with \"quotes\" and caf\u{e9}.";
        let output = measure
            .call(context, json!({ "text": text }))
            .await
            .expect("measures");
        assert_eq!(
            output.content,
            json!({ "words": 18, "sentences": 4, "reading_minutes": 1 })
        );
        assert!(
            !domains.guest_roster().tools.iter().any(|tool| tool
                .descriptor()
                .name
                .as_str()
                .starts_with("text_stats")),
            "visitors never get a sandboxed tool"
        );
    }

    #[tokio::test]
    async fn the_catalogue_shows_a_sandboxed_tool_for_review() {
        let dir = copied_example("review");
        let domains = AgentDomains::load(&lazy_pool(), &settings_for(&dir)).expect("loads");
        let catalogue = domains.catalogue();
        let row = catalogue
            .packs
            .iter()
            .flat_map(|pack| &pack.tools)
            .find(|tool| tool.name == "text_stats.measure")
            .and_then(|tool| tool.sandbox.as_ref())
            .expect("the module is described");
        assert!(row.readable && row.bytes > 0);
        assert_eq!(row.sha256.len(), 64);
        assert!(row.exports.iter().any(|name| name.contains("memory")));
        assert!(row.allowed.is_empty() && row.imports.is_empty());
        assert!(row.fuel > 0 && row.memory_pages > 0);
    }

    #[tokio::test]
    async fn a_module_changed_after_the_owner_pinned_it_is_left_out() {
        let dir = copied_example("edited");
        let module = dir.join("text_stats/text_stats.wasm");
        let mut bytes = std::fs::read(&module).expect("reads");
        bytes.extend_from_slice(&[0, 1, 0]); // a custom section nobody reviewed
        std::fs::write(&module, bytes).expect("writes");
        let domains = AgentDomains::load(&lazy_pool(), &settings_for(&dir)).expect("loads");
        assert_eq!(domains.refused().len(), 1);
        assert!(
            domains.refused()[0].1.contains("hashes to"),
            "{:?}",
            domains.refused()
        );
        assert!(!domains.has_agent(Audience::Admin, "text_stats_helper"));
    }

    #[tokio::test]
    async fn a_sandboxed_tool_opened_to_visitors_is_left_out() {
        let dir = copied_example("guest");
        let file = dir.join("text_stats/domain.json");
        let mut contract: Value =
            serde_json::from_str(&std::fs::read_to_string(&file).expect("reads")).expect("json");
        contract["tools"][0]["audiences"] = json!(["admin", "guest"]);
        std::fs::write(&file, contract.to_string()).expect("writes");
        let domains = AgentDomains::load(&lazy_pool(), &settings_for(&dir)).expect("loads");
        assert_eq!(domains.refused().len(), 1);
        assert!(
            domains.refused()[0].1.contains("sandboxed"),
            "{:?}",
            domains.refused()
        );
    }
}
