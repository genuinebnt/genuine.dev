//! A domain as data (plan §36, §66): one JSON contract names the tools an agent may use and where each one goes, the
//! agents, the skills and the prompts. A host that gives the contract a [`Dispatch`] port, a list of the paths it allows
//! and the capabilities it has can run a new domain without a line of code.
//!
//! The contract can only ask. [`DomainContract::assemble`] checks every request against what the host allows (no effect
//! above its ceiling, reads only on its read prefixes, writes only to the paths it lists, every skill and prompt valid),
//! and lists every problem found at once.

#![forbid(unsafe_code)]
#![deny(missing_docs)]

mod access;
mod assemble;
mod bind;
mod cache;
mod connect;
mod files;
mod modules;
mod reload;

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use agent_core::{EffectClass, ToolName};
use agent_pack::PackManifest;
use agent_ports::Tool;
use agent_spec::prompt::PromptSegment;
use agent_spec::skill::Skill;
use agent_spec::{AgentSpec, Tier};
use serde::{Deserialize, Serialize};
use serde_json::Value;

pub use assemble::CompiledAgent;
pub use bind::{Binding, Dispatch, Request, Response, Target, Verb, WasmCall};
pub use cache::{CacheStats, MonotonicClock};
pub use files::{FileText, Files, Grant, InMemoryFiles, Include, Loaded};
pub use reload::{Changes, DomainDiff, DomainHandle};

/// The contract format this crate writes and reads: `agent-domain/<major>.<minor>`. A contract that leaves the minor out
/// is `<major>.0`.
pub const FORMAT: &str = "agent-domain/1.3";

/// The newest format version this reader understands, as `(major, minor)`.
///
/// A minor version only adds optional parts, so a reader accepts every minor of its major up to its own and an older
/// contract needs no change. A new major breaks the shape; the change that makes it adds a migration from the major
/// before, in `from_json`, so contracts written for that one keep loading. There is none yet: major 1 is the first.
pub const FORMAT_VERSION: (u32, u32) = (1, 3);

/// Splits `agent-domain/1.1` (or `agent-domain/1`) into its major and minor.
fn parse_format(format: &str) -> Result<(u32, u32), String> {
    let version = format
        .strip_prefix("agent-domain/")
        .ok_or_else(|| format!("format is `{format}`; expected `agent-domain/<major>.<minor>`"))?;
    let (major, minor) = version.split_once('.').unwrap_or((version, "0"));
    match (major.parse::<u32>(), minor.parse::<u32>()) {
        (Ok(major), Ok(minor)) => Ok((major, minor)),
        _ => Err(format!(
            "format is `{format}`; expected `agent-domain/<major>.<minor>`"
        )),
    }
}

pub(crate) const DEFAULT_TIMEOUT_MS: u32 = 15_000;
pub(crate) const DEFAULT_OUTPUT_CAP: u32 = 16 * 1024;

/// One tool the contract declares.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct ToolDecl {
    /// `<domain>.<tool>`.
    pub name: ToolName,
    /// One line the model reads when choosing. Required, except for a `host` tool, which has its own and uses it when this
    /// is left out; when given, it must be the same text.
    #[serde(default)]
    pub description: String,
    /// The rank it needs.
    pub tier: Tier,
    /// What it can do to the world.
    pub effect: EffectClass,
    /// JSON Schema of its arguments. Required, except for a `host` tool, which has its own and uses it when this is left
    /// out; when given, it must be the same schema.
    #[serde(default)]
    pub input_schema: Value,
    /// Where its work goes.
    pub bind: Binding,
    /// How long one call may take.
    #[serde(default)]
    pub timeout_ms: Option<u32>,
    /// The most of a result kept inline.
    #[serde(default)]
    pub output_cap_bytes: Option<u32>,
    /// Whether each call waits for the owner's yes.
    #[serde(default)]
    pub requires_owner: bool,
    /// The audiences that may use it. Required, so no tool is open to anyone by leaving a line out; an agent of any
    /// other audience never has it, whatever packs it lists.
    pub audiences: Vec<String>,
    /// A short name for screens.
    #[serde(default)]
    pub title: Option<String>,
    /// Free labels for finding and grouping tools.
    #[serde(default)]
    pub tags: Vec<String>,
    /// Capabilities this tool needs on top of the domain's, so a host without one can still run the rest.
    #[serde(default)]
    pub needs: Vec<String>,
    /// How long its answers may be reused (format 1.2).
    #[serde(default)]
    pub cache: Option<CachePolicy>,
}

/// Whose calls may share a cached result.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum CacheScope {
    /// Every run of the audience the tool was built for. Never across audiences: each has its own cache.
    #[default]
    Audience,
    /// Only calls within one run, which stops a model that asks the same thing twice from paying twice.
    Run,
}

/// How long a read's answer may be reused (format 1.2). Only a tool that reads can have one: a proposal or a call that
/// needs the owner's yes is never served from memory, and a failed call is never kept.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct CachePolicy {
    /// How long a result is reused, in seconds (1 to 86 400). The same arguments after that run the tool again.
    pub ttl_seconds: u32,
    /// Whose calls share a result. The audience's, when left out.
    #[serde(default)]
    pub scope: CacheScope,
    /// The most results kept; the oldest goes first. 128 when left out.
    #[serde(default)]
    pub max_entries: Option<u32>,
}

/// An agent and the audience whose runs it serves.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct AgentDecl {
    /// The audience: one of the host's.
    pub audience: String,
    /// The agent.
    pub spec: AgentSpec,
}

/// A skill written as fields; it becomes a `SKILL.md` text and goes through the same checks.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct SkillDecl {
    /// Its name.
    pub name: String,
    /// One line the prompt lists.
    pub description: String,
    /// Tools it expects.
    #[serde(default)]
    pub tools: Vec<String>,
    /// The instructions, with a `Verification` section.
    pub body: String,
    /// The audiences whose agents may load it. Required.
    pub audiences: Vec<String>,
}

/// A prompt segment written as fields.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct PromptDecl {
    /// Its name.
    pub name: String,
    /// `system`, `style` or `task`.
    pub kind: String,
    /// The text, with `{{placeholders}}` the host fills.
    pub text: String,
    /// The audiences whose runs are given it. Required: an instruction for the owner never reaches a visitor by default.
    pub audiences: Vec<String>,
}

/// How a connector proves who is asking. The contract names the secret; the host holds its value, so a contract file can
/// be read, shared and committed without leaking anything.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum AuthDecl {
    /// No credentials.
    None,
    /// `Authorization: Bearer <secret>`.
    Bearer {
        /// The name of a secret the host holds, such as `CROSSREF_TOKEN`.
        secret: String,
    },
    /// A named header.
    Header {
        /// The header's name.
        name: String,
        /// The name of a secret the host holds.
        secret: String,
    },
}

/// What kind of outside server a connector is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum ConnectorKind {
    /// A web API.
    Http,
    /// An MCP server over HTTP. Its tool list is pinned; the host never starts a local process for it.
    Mcp,
}

/// The pin of a tool's input schema: SHA-256 of its canonical JSON (keys sorted, no whitespace), as 64 lower-case hex
/// digits. The contract's pin, the tool's declared `input_schema` and the schema the server offers at connect time must
/// all give the same value.
pub fn schema_sha256(schema: &Value) -> String {
    use sha2::{Digest, Sha256};
    let digest = Sha256::digest(agent_core::hash::canonical_json(schema).as_bytes());
    digest.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// One MCP tool the contract accepts, with the hash of its schema when it was approved. A server that changes a tool's
/// schema later disables it until the owner approves the new hash.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct PinnedTool {
    /// The tool's name on the MCP server.
    pub name: String,
    /// SHA-256 of its input schema, as 64 hex digits.
    pub schema_sha256: String,
}

impl PinnedTool {
    /// Whether `server_schema`, as the MCP server offers it now, is the schema that was approved. A connector client calls
    /// this when it lists the server's tools and leaves out every tool that fails.
    pub fn approves(&self, server_schema: &Value) -> bool {
        self.schema_sha256 == schema_sha256(server_schema)
    }
}

/// What one call of a sandboxed module may use. A field left out takes the default; the host's ceiling still applies.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct WasmLimits {
    /// The most instructions one call may run, in the sandbox's fuel units. A module that loops runs out, so a call always
    /// ends.
    #[serde(default = "WasmLimits::default_fuel")]
    pub fuel: u64,
    /// The most memory the module may hold, in KiB. A module that asks for more, at the start or later, is stopped.
    #[serde(default = "WasmLimits::default_memory_kib")]
    pub memory_kib: u32,
    /// The longest argument text it is given, in bytes.
    #[serde(default = "WasmLimits::default_input_bytes")]
    pub input_bytes: u32,
    /// The longest answer it may give, in bytes.
    #[serde(default = "WasmLimits::default_output_bytes")]
    pub output_bytes: u32,
}

impl WasmLimits {
    fn default_fuel() -> u64 {
        10_000_000
    }
    fn default_memory_kib() -> u32 {
        1024
    }
    fn default_input_bytes() -> u32 {
        64 * 1024
    }
    fn default_output_bytes() -> u32 {
        16 * 1024
    }

    /// Names of the fields where `self` asks for more than `ceiling` or for nothing at all.
    pub(crate) fn problems(&self, ceiling: &Self) -> Vec<String> {
        let mut found = Vec::new();
        for (name, own, most) in [
            ("fuel", self.fuel, ceiling.fuel),
            (
                "memory_kib",
                self.memory_kib.into(),
                ceiling.memory_kib.into(),
            ),
            (
                "input_bytes",
                self.input_bytes.into(),
                ceiling.input_bytes.into(),
            ),
            (
                "output_bytes",
                self.output_bytes.into(),
                ceiling.output_bytes.into(),
            ),
        ] {
            if own == 0 {
                found.push(format!("limit `{name}` must be above zero"));
            } else if own > most {
                found.push(format!("limit `{name}` is {own}, above the host's {most}"));
            }
        }
        found
    }
}

impl Default for WasmLimits {
    fn default() -> Self {
        Self {
            fuel: Self::default_fuel(),
            memory_kib: Self::default_memory_kib(),
            input_bytes: Self::default_input_bytes(),
            output_bytes: Self::default_output_bytes(),
        }
    }
}

/// One example call a module must answer as written before the owner turns it on.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct ModuleTest {
    /// What it checks, in a few words.
    pub name: String,
    /// The export to call; `run` when left out.
    #[serde(default)]
    pub export: Option<String>,
    /// The arguments.
    pub input: Value,
    /// The answer it must give, exactly.
    pub expect: Value,
}

/// A sandboxed WebAssembly module the domain's tools may call (plan §58 rung 9, format 1.3). The contract pins the module by
/// the hash of its bytes, the way an MCP tool is pinned by its schema: the host runs those bytes or none.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct ModuleDecl {
    /// Its name, which `wasm` bindings use.
    pub name: String,
    /// What it does, in a sentence the owner reads before turning it on.
    pub description: String,
    /// SHA-256 of the module's bytes, as 64 lower-case hex digits.
    pub sha256: String,
    /// The audiences whose tools may call it. A module is code the assistant may have written, so a host grants it to the
    /// owner's audience only.
    pub audiences: Vec<String>,
    /// The host functions it may import (`log`). It gets nothing else: no network, no files, no clock.
    #[serde(default)]
    pub capabilities: Vec<String>,
    /// What one call may use.
    #[serde(default)]
    pub limits: WasmLimits,
    /// Calls it must answer as written. The sandbox service runs them before the module is offered.
    #[serde(default)]
    pub tests: Vec<ModuleTest>,
}

/// What a host lets sandboxed modules do. The default allows none, so a contract with modules is refused by a host that
/// has not set up a sandbox.
#[derive(Debug, Clone, Default)]
pub struct WasmHost {
    /// The audiences whose tools may call a module.
    pub audiences: BTreeSet<String>,
    /// The host functions a module may import, each with the audiences whose modules may have it.
    pub capabilities: BTreeMap<String, BTreeSet<String>>,
    /// The largest limits any module may ask for.
    pub ceiling: WasmLimits,
}

/// An outside server a domain may reach. A tool bound to it can use only this server, within these limits, and only for
/// the audiences listed. What comes back is data for the model to read, never instructions.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct ConnectorDecl {
    /// Its name, which tools bind to.
    pub name: String,
    /// Web API or MCP server.
    pub kind: ConnectorKind,
    /// Its address: `https` only, on an origin the host allows.
    pub url: String,
    /// How it is authenticated.
    pub auth: AuthDecl,
    /// The audiences whose tools may use it.
    pub audiences: Vec<String>,
    /// For a web API: the path prefixes tools may call, so a connector is never a general proxy.
    #[serde(default)]
    pub allow_paths: Vec<String>,
    /// For an MCP server: the tools accepted, with pinned schemas. Any other tool it offers does not exist here.
    #[serde(default)]
    pub pinned_tools: Vec<PinnedTool>,
    /// The longest one call may take.
    #[serde(default)]
    pub timeout_ms: Option<u32>,
    /// The most of one response read.
    #[serde(default)]
    pub max_response_bytes: Option<u32>,
    /// The most calls running at once.
    #[serde(default)]
    pub max_concurrent: Option<u32>,
    /// The most calls a minute.
    #[serde(default)]
    pub per_minute: Option<u32>,
}

/// A place the domain's agents may remember things.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct MemoryScope {
    /// Its name, which an agent's `memory.read` lists.
    pub name: String,
    /// What belongs in it.
    pub description: String,
    /// The audiences whose agents may read it.
    pub read: Vec<String>,
    /// The audiences whose agents may propose to it. A proposal is never kept until the owner approves it.
    #[serde(default)]
    pub propose: Vec<String>,
    /// How long a kept memory lives, in days; forever when left out.
    #[serde(default)]
    pub retention_days: Option<u32>,
}

/// The domain's memory.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct MemoryDecl {
    /// The scopes the domain adds to the host's own.
    #[serde(default)]
    pub scopes: Vec<MemoryScope>,
}

/// What one audience may use in a day, and how fast it may call tools. A field left out is not limited by this contract.
/// The host applies it in its admission step and may carry a ceiling of its own (see [`AudienceCaps::quota`]).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct Quota {
    /// The most runs started in a day.
    #[serde(default)]
    pub runs_per_day: Option<u32>,
    /// The most tokens (input plus output) used in a day.
    #[serde(default)]
    pub tokens_per_day: Option<u64>,
    /// The most that may be spent in a day, in millionths of a dollar.
    #[serde(default)]
    pub cost_micros_per_day: Option<u64>,
    /// The most tool calls a minute, across the audience's runs.
    #[serde(default)]
    pub tool_calls_per_minute: Option<u32>,
}

impl Quota {
    /// Whether no limit is set.
    pub fn is_unlimited(&self) -> bool {
        *self == Self::default()
    }

    /// The tighter of two quotas, field by field: a limit that only one side sets stands.
    pub fn tighter(self, other: Self) -> Self {
        fn lower<T: Ord>(a: Option<T>, b: Option<T>) -> Option<T> {
            match (a, b) {
                (Some(a), Some(b)) => Some(a.min(b)),
                (a, b) => a.or(b),
            }
        }
        Self {
            runs_per_day: lower(self.runs_per_day, other.runs_per_day),
            tokens_per_day: lower(self.tokens_per_day, other.tokens_per_day),
            cost_micros_per_day: lower(self.cost_micros_per_day, other.cost_micros_per_day),
            tool_calls_per_minute: lower(self.tool_calls_per_minute, other.tool_calls_per_minute),
        }
    }

    /// Names of the fields where `self` sets a limit looser than `ceiling`'s (or sets none where the ceiling does).
    pub(crate) fn above(&self, ceiling: &Self) -> Vec<&'static str> {
        fn over<T: Ord>(own: Option<T>, ceiling: Option<T>) -> bool {
            match (own, ceiling) {
                (_, None) => false,
                (None, Some(_)) => false,
                (Some(own), Some(ceiling)) => own > ceiling,
            }
        }
        [
            (
                "runs_per_day",
                over(self.runs_per_day, ceiling.runs_per_day),
            ),
            (
                "tokens_per_day",
                over(self.tokens_per_day, ceiling.tokens_per_day),
            ),
            (
                "cost_micros_per_day",
                over(self.cost_micros_per_day, ceiling.cost_micros_per_day),
            ),
            (
                "tool_calls_per_minute",
                over(self.tool_calls_per_minute, ceiling.tool_calls_per_minute),
            ),
        ]
        .into_iter()
        .filter_map(|(name, above)| above.then_some(name))
        .collect()
    }

    /// Names of the fields set to zero, which would stop the audience outright.
    pub(crate) fn zeroed(&self) -> Vec<&'static str> {
        [
            ("runs_per_day", self.runs_per_day == Some(0)),
            ("tokens_per_day", self.tokens_per_day == Some(0)),
            ("cost_micros_per_day", self.cost_micros_per_day == Some(0)),
            (
                "tool_calls_per_minute",
                self.tool_calls_per_minute == Some(0),
            ),
        ]
        .into_iter()
        .filter_map(|(name, zero)| zero.then_some(name))
        .collect()
    }
}

/// How the domain's runs are kept and carried on. The host applies it and may refuse a value beyond its own.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct RunPolicy {
    /// Carry on unfinished runs after a restart (plan §62 B3); the host's default when left out.
    #[serde(default)]
    pub resume_on_boot: Option<bool>,
    /// How long a finished run's log is kept, in days.
    #[serde(default)]
    pub retention_days: Option<u32>,
    /// The most runs of each audience live at once.
    #[serde(default)]
    pub max_live: BTreeMap<String, u32>,
    /// What each audience may use in a day (format 1.1). The host's own ceiling for the audience still applies; a contract
    /// can set a lower limit, never a higher one.
    #[serde(default)]
    pub quota: BTreeMap<String, Quota>,
}

/// What the contract narrows for one audience, below what the host already allows. It can only take away.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct AudiencePolicy {
    /// A lower tier ceiling than the host's.
    #[serde(default)]
    pub max_tier: Option<Tier>,
    /// A weaker effect ceiling than the host's.
    #[serde(default)]
    pub max_effect: Option<EffectClass>,
    /// Tools this audience never has, by name or `prefix*`; wins over a tool's own audience list.
    #[serde(default)]
    pub deny_tools: Vec<String>,
    /// Skills this audience never has, by name or `prefix*`.
    #[serde(default)]
    pub deny_skills: Vec<String>,
    /// Prompt segments this audience never gets, by name or `prefix*`.
    #[serde(default)]
    pub deny_prompts: Vec<String>,
}

/// The contract's access rules.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct Policy {
    /// Per audience.
    #[serde(default)]
    pub audiences: BTreeMap<String, AudiencePolicy>,
}

/// A whole domain.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct DomainContract {
    /// Always [`FORMAT`].
    pub format: String,
    /// The domain's name, and the namespace of its tools.
    pub domain: String,
    /// Bumped on every change.
    pub version: u32,
    /// One line for the owner.
    pub description: String,
    /// What the host must provide (a store, a fetcher, an embedder).
    #[serde(default)]
    pub needs: Vec<String>,
    /// Its tools.
    #[serde(default)]
    pub tools: Vec<ToolDecl>,
    /// Its agents.
    #[serde(default)]
    pub agents: Vec<AgentDecl>,
    /// Its skills.
    #[serde(default)]
    pub skills: Vec<SkillDecl>,
    /// Its prompt segments.
    #[serde(default)]
    pub prompts: Vec<PromptDecl>,
    /// Access rules that narrow what the host allows.
    #[serde(default)]
    pub policy: Policy,
    /// Outside servers the domain may reach: web APIs and MCP servers.
    #[serde(default)]
    pub connectors: Vec<ConnectorDecl>,
    /// Sandboxed WebAssembly modules the domain's tools may call (format 1.3).
    #[serde(default)]
    pub modules: Vec<ModuleDecl>,
    /// Memory scopes.
    #[serde(default)]
    pub memory: MemoryDecl,
    /// How runs are kept and resumed.
    #[serde(default)]
    pub runs: RunPolicy,
    /// Anything else the owner wants kept with the contract (an author, a link, a changelog); never read by the engine.
    #[serde(default)]
    pub meta: BTreeMap<String, Value>,
    /// Files that hold more of the above. Read by [`DomainContract::load`]; [`DomainContract::assemble`] takes a contract
    /// whose files are already read in.
    #[serde(default)]
    pub include: Include,
}

/// What one audience may be given, by the host. A contract can narrow this and never widen it.
#[derive(Debug, Clone, Copy)]
pub struct AudienceCaps {
    /// The highest tier an agent of this audience may have.
    pub max_tier: Tier,
    /// The strongest effect any tool of this audience may have.
    pub max_effect: EffectClass,
    /// The largest limits and the defaults.
    pub limits: agent_core::Limits,
    /// The host's own daily and per-minute ceilings for the audience; a contract's quota may be lower and never higher.
    pub quota: Quota,
}

/// A tool the host wrote in code, and the most a contract may make of it. A `host` binding can describe it only as it is
/// (same effect, same need for the owner's yes), at its tier or higher, and for audiences listed here: the contract can
/// narrow a host tool and never open it wider.
pub struct HostTool {
    /// The tool.
    pub tool: Arc<dyn Tool>,
    /// The lowest tier it may be given at.
    pub tier: Tier,
    /// The audiences the host lets have it.
    pub audiences: BTreeSet<String>,
}

/// Who may use one of the host's own memory scopes.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct HostScope {
    /// The audiences whose agents may read it.
    pub read: BTreeSet<String>,
    /// The audiences whose agents may propose to it.
    pub propose: BTreeSet<String>,
}

/// A route of the host's own that tools may call, and who may reach it through a tool.
///
/// The audiences are the point: a path the owner's tools may read is not open to a guest's because both are endpoint
/// tools of one contract. A tool is accepted only if every audience it is open to has a grant covering its path.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PathGrant {
    /// The path template (`/notes/{id}`) or, for a prefix grant, the leading segments.
    pub path: String,
    /// Whether the grant covers everything under `path` (whole segments) or only `path` itself.
    pub prefix: bool,
    /// The audiences whose tools may use it.
    pub audiences: BTreeSet<String>,
}

impl PathGrant {
    /// Exactly `path`, for `audiences`.
    pub fn exact<I, S>(path: impl Into<String>, audiences: I) -> Self
    where
        I: IntoIterator<Item = S>,
        S: Into<String>,
    {
        Self {
            path: path.into(),
            prefix: false,
            audiences: audiences.into_iter().map(Into::into).collect(),
        }
    }

    /// `prefix` and everything under it, for `audiences`.
    pub fn under<I, S>(prefix: impl Into<String>, audiences: I) -> Self
    where
        I: IntoIterator<Item = S>,
        S: Into<String>,
    {
        Self {
            prefix: true,
            ..Self::exact(prefix, audiences)
        }
    }

    fn covers(&self, path: &str) -> bool {
        if self.prefix {
            bind::under(&self.path, path)
        } else {
            self.path == path
        }
    }
}

/// The audiences in `open` that no grant of `grants` covers for `path`.
fn uncovered<'a>(grants: &[PathGrant], path: &str, open: &'a BTreeSet<String>) -> Vec<&'a String> {
    open.iter()
        .filter(|audience| {
            !grants
                .iter()
                .any(|grant| grant.covers(path) && grant.audiences.contains(*audience))
        })
        .collect()
}

/// What a host allows a contract to do.
pub struct HostBindings {
    /// The audiences the host serves and what each may have, such as `admin` and `guest`.
    pub audiences: BTreeMap<String, AudienceCaps>,
    /// How a data-driven tool reaches the host.
    pub dispatch: Arc<dyn Dispatch>,
    /// The routes a reading tool may call, each for the audiences that may. A prefix grant is for routes that are public
    /// by nature; an owner-only route is granted by its exact template so a broad prefix never opens a route nobody
    /// reviewed.
    pub reads: Vec<PathGrant>,
    /// The exact path templates a writing tool may use, each for the audiences that may. Each one must answer by
    /// storing a proposal.
    pub writes: Vec<PathGrant>,
    /// The strongest effect any tool of the contract may have.
    pub max_effect: EffectClass,
    /// Capabilities the host provides.
    pub provided: BTreeSet<String>,
    /// Placeholders the host fills into prompts, each with the audiences whose prompts may use it. A value the host fills
    /// from the owner's data is named for the owner's audience only, so a guest prompt can never ask for it.
    pub placeholders: BTreeMap<String, BTreeSet<String>>,
    /// Tools the host registered in code, which a `host` binding names, each with what the host grants it. Also counted
    /// as registered for skills.
    pub host_tools: Vec<HostTool>,
    /// Tools the host registers elsewhere (its other packs), with the audiences it lets have each. A skill may mention
    /// them, and an agent of this domain gets one only if its audience is listed here: a tool the host names for nobody
    /// is never handed out by a contract.
    pub other_tools: BTreeMap<String, BTreeSet<String>>,
    /// The origins a connector may point at, such as `https://api.crossref.org`. Nothing else is reachable.
    pub allowed_origins: Vec<String>,
    /// The secrets the host holds, each with the audiences whose connectors may spend it. A connector serving an audience
    /// not listed for its secret stops the load.
    pub secrets: BTreeMap<String, BTreeSet<String>>,
    /// Memory scopes the host has of its own, with who may read and propose to each. An agent of this domain reaches one
    /// only as the host grants it: naming the owner's scope does not open it to a guest.
    pub memory_scopes: BTreeMap<String, HostScope>,
    /// Time for cache lifetimes. A host leaves the default; a test sets one it can move.
    pub clock: Arc<dyn agent_ports::Clock>,
    /// The model routes the host defines, each with the audiences whose agents may use it, so a visitor's agent is never
    /// put on the owner's most expensive model by naming it.
    pub routes: BTreeMap<String, BTreeSet<String>>,
    /// What sandboxed modules may do. Nothing, until the host sets it.
    pub wasm: WasmHost,
}

impl HostBindings {
    /// A host that serves `audiences`, reaches itself through `dispatch`, and allows nothing else yet: no paths, no
    /// outside origins, no secrets, no scopes and no routes. Fill in what it has.
    pub fn new(dispatch: Arc<dyn Dispatch>, audiences: BTreeMap<String, AudienceCaps>) -> Self {
        Self {
            audiences,
            dispatch,
            reads: Vec::new(),
            writes: Vec::new(),
            max_effect: EffectClass::Read,
            provided: BTreeSet::new(),
            placeholders: BTreeMap::new(),
            host_tools: Vec::new(),
            other_tools: BTreeMap::new(),
            allowed_origins: Vec::new(),
            secrets: BTreeMap::new(),
            memory_scopes: BTreeMap::new(),
            routes: BTreeMap::new(),
            wasm: WasmHost::default(),
            clock: Arc::new(MonotonicClock::new()),
        }
    }
}

/// Everything wrong with a contract, found in one pass.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("the {domain} contract has {} problem(s):\n  {}", .problems.len(), .problems.join("\n  "))]
pub struct DomainError {
    /// The domain, as far as it could be read.
    pub domain: String,
    /// One sentence each.
    pub problems: Vec<String>,
}

/// A contract checked and turned into what a host registers.
pub struct Domain {
    /// The domain's name.
    pub name: String,
    /// Its version.
    pub version: u32,
    /// The pack manifest with every tool, for the owner's screens. A hub composes [`Domain::manifest_for`] instead.
    pub manifest: PackManifest,
    /// The agents, validated, with their audiences.
    pub agents: Vec<AgentDecl>,
    pub(crate) limits: BTreeMap<String, AudienceCaps>,
    /// Each audience's own instances of the tools it may use: a data-driven tool tags every request with the audience
    /// it was built for, so one audience's tools can never be registered for another.
    pub(crate) tools_by_audience: BTreeMap<String, Vec<Arc<dyn Tool>>>,
    pub(crate) tool_audiences: BTreeMap<ToolName, BTreeSet<String>>,
    /// Tools outside the contract (the host's other packs and code tools) and the audiences the host grants each.
    pub(crate) foreign_audiences: BTreeMap<String, BTreeSet<String>>,
    pub(crate) policy: Policy,
    /// The caches of the tools that have one, by audience and tool.
    pub(crate) caches: Vec<(String, ToolName, Arc<cache::ToolCache>)>,
    /// What each part was when it was built, to tell a reload what changed.
    pub(crate) fingerprints: reload::Fingerprints,
    pub(crate) quotas: BTreeMap<String, Quota>,
    /// The connectors, as accepted.
    pub connectors: Vec<ConnectorDecl>,
    /// The sandboxed modules, as accepted.
    pub modules: Vec<ModuleDecl>,
    /// The memory scopes the domain declared.
    pub memory: MemoryDecl,
    /// How its runs are kept.
    pub runs: RunPolicy,
    pub(crate) skill_audiences: BTreeMap<String, BTreeSet<String>>,
    pub(crate) prompt_audiences: BTreeMap<String, BTreeSet<String>>,
    /// The skills, checked.
    pub skills: Vec<Skill>,
    /// The prompt segments, checked.
    pub prompts: Vec<PromptSegment>,
}

impl DomainContract {
    /// Reads a contract from JSON. The format is checked first, so a contract written for a newer reader is told so
    /// plainly instead of failing on its first field this reader does not know. Unknown fields are refused after that.
    pub fn from_json(text: &str) -> Result<Self, DomainError> {
        let fail = |domain: String, problem: String| DomainError {
            domain,
            problems: vec![problem],
        };
        let raw: Value = serde_json::from_str(text).map_err(|error| {
            fail(
                String::new(),
                format!("the contract is not valid JSON: {error}"),
            )
        })?;
        let domain = raw
            .get("domain")
            .and_then(Value::as_str)
            .unwrap_or_default()
            .to_owned();
        let format = raw
            .get("format")
            .and_then(Value::as_str)
            .ok_or_else(|| fail(domain.clone(), "the contract has no `format`".into()))?;
        let (major, minor) =
            parse_format(format).map_err(|problem| fail(domain.clone(), problem))?;
        if (major, minor) > FORMAT_VERSION {
            return Err(fail(
                domain,
                format!(
                    "format `{format}` is newer than this reader's `agent-domain/{}.{}`; update the host or write the contract for the older format",
                    FORMAT_VERSION.0, FORMAT_VERSION.1
                ),
            ));
        }
        if major < FORMAT_VERSION.0 {
            return Err(fail(
                domain,
                format!(
                    "format `{format}` is older than this reader understands; no migration to `agent-domain/{}` exists yet",
                    FORMAT_VERSION.0
                ),
            ));
        }
        serde_json::from_value(raw)
            .map_err(|error| fail(domain, format!("the contract is not valid: {error}")))
    }
}

fn names(audiences: &[&String]) -> String {
    audiences
        .iter()
        .map(|a| format!("`{a}`"))
        .collect::<Vec<_>>()
        .join(", ")
}

pub(crate) fn check_endpoint(
    decl: &ToolDecl,
    verb: Verb,
    path: &str,
    query: &[String],
    open: &BTreeSet<String>,
    host: &HostBindings,
) -> Result<(), Vec<String>> {
    let mut found = Vec::new();
    if let Some(problem) = bind::path_problem(path) {
        found.push(format!("path `{path}` {problem}"));
    }
    match (decl.effect, verb) {
        (EffectClass::Read, Verb::Read) => {
            let refused = uncovered(&host.reads, path, open);
            if !refused.is_empty() {
                found.push(format!(
                    "path `{path}` is not one the host lets tools read for {}",
                    names(&refused)
                ));
            }
        }
        (EffectClass::Propose, Verb::Write) => {
            let refused = uncovered(&host.writes, path, open);
            if !refused.is_empty() {
                found.push(format!(
                    "path `{path}` is not one the host lets tools write to for {}",
                    names(&refused)
                ));
            }
        }
        (EffectClass::Read, Verb::Write) => found.push("a reading tool cannot write".into()),
        (EffectClass::Propose, Verb::Read) => {
            found.push("a proposing tool must write its proposal".into())
        }
        (EffectClass::External, _) => {
            found.push("an endpoint tool cannot reach outside the host; use a host tool".into())
        }
    }
    let declared = bind::declared_properties(&decl.input_schema);
    for param in bind::params_of(path).iter().chain(query) {
        if !declared.contains(param) {
            found.push(format!(
                "`{param}` is used by the binding but the input schema does not declare it"
            ));
        }
    }
    if decl.input_schema.get("type").and_then(Value::as_str) != Some("object") {
        found.push("the input schema must have type object".into());
    }
    if found.is_empty() { Ok(()) } else { Err(found) }
}

#[cfg(test)]
mod domain_tests;
