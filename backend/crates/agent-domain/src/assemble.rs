//! Checking a contract against what the host allows, and what comes out: the domain and its agents compiled for their
//! audiences.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use agent_core::{EffectClass, Idempotency, Site, ToolDescriptor, ToolName};
use agent_pack::{HostCaps, PackManifest, PackSet, PackTool};
use agent_ports::Tool;
use agent_spec::Tier;
use agent_spec::prompt::PromptSegment;
use agent_spec::skill::Skill;

use crate::access::{self, Kind};
use crate::bind;
use crate::cache::{CachedTool, ToolCache};
use crate::connect;
use crate::files::{self, FileText};
use crate::reload;
use crate::wasm::{self, WasmTool};
use crate::{
    AgentDecl, Binding, ConnectorKind, DEFAULT_OUTPUT_CAP, DEFAULT_TIMEOUT_MS, Domain,
    DomainContract, DomainError, HostBindings, HostTool, Loaded, ToolDecl,
    bind::{ClientTool, EndpointTool, Target, template_params},
    check_endpoint,
};

/// A tool as built, before it is handed to each audience that may use it.
enum Built {
    /// One instance every audience shares: a host tool or a client tool, which send nothing through the dispatch port.
    Shared(Arc<dyn Tool>),
    /// A data-driven tool, built again for each audience so its requests carry that audience.
    PerAudience(Box<EndpointTool>),
    /// A sandboxed module, built again for each audience for the same reason.
    Sandboxed(Box<WasmTool>),
}

impl Built {
    fn for_audience(&self, audience: &str) -> Arc<dyn Tool> {
        match self {
            Self::Shared(tool) => tool.clone(),
            Self::PerAudience(tool) => Arc::new(EndpointTool {
                audience: audience.to_owned(),
                ..(**tool).clone()
            }),
            Self::Sandboxed(tool) => Arc::new(WasmTool {
                audience: audience.to_owned(),
                ..(**tool).clone()
            }),
        }
    }
}

/// What the contract allows a tool's cache to be.
fn check_cache(decl: &ToolDecl, problems: &mut Vec<String>) {
    let Some(policy) = &decl.cache else { return };
    let name = &decl.name;
    if !(1..=86_400).contains(&policy.ttl_seconds) {
        problems.push(format!("{name}: cache ttl_seconds must be from 1 to 86400"));
    }
    if policy.max_entries == Some(0) || policy.max_entries > Some(10_000) {
        problems.push(format!("{name}: cache max_entries must be from 1 to 10000"));
    }
    let reads = match (&decl.bind, decl.effect) {
        (Binding::Client { .. } | Binding::Mcp { .. }, _) => false,
        (Binding::Connector { verb, .. }, EffectClass::External) => *verb == bind::Verb::Read,
        (_, effect) => effect == EffectClass::Read,
    };
    if !reads {
        problems.push(format!(
            "{name}: only a tool that reads can be cached; a proposal, a browser action, an MCP call or a write is always run"
        ));
    }
    if decl.requires_owner {
        problems.push(format!(
            "{name}: a tool that needs the owner's yes cannot be cached"
        ));
    }
}

/// One skill or prompt text on its way to being checked.
struct Piece {
    label: String,
    text: String,
    audiences: Vec<String>,
}

impl DomainContract {
    /// Checks the contract against what `host` allows and builds the domain, or lists every problem.
    pub fn assemble(&self, host: &HostBindings) -> Result<Domain, DomainError> {
        self.assemble_with(host, &[], &[], &BTreeMap::new())
    }

    pub(crate) fn assemble_with(
        &self,
        host: &HostBindings,
        skill_files: &[FileText],
        prompt_files: &[FileText],
        wasm_modules: &BTreeMap<String, Arc<[u8]>>,
    ) -> Result<Domain, DomainError> {
        let i = &self.include;
        if !(i.tools.is_empty()
            && i.agents.is_empty()
            && i.skills.is_empty()
            && i.prompts.is_empty())
        {
            return Err(DomainError {
                domain: self.domain.clone(),
                problems: vec!["the contract names files in `include`; read them with `DomainContract::load` first".into()],
            });
        }
        let mut problems: Vec<String> = Vec::new();
        if self.version == 0 {
            problems.push("version must be 1 or more".into());
        }
        for need in &self.needs {
            if !host.provided.contains(need) {
                problems.push(format!(
                    "the host does not provide `{need}`, which the domain needs"
                ));
            }
        }

        // The limits each audience really has: the host's, lowered by the contract's policy, never raised.
        let mut limits = BTreeMap::new();
        for (audience, host_caps) in &host.audiences {
            limits.insert(
                audience.clone(),
                access::effective(host_caps, self.policy.audiences.get(audience)),
            );
        }
        for (audience, policy) in &self.policy.audiences {
            match host.audiences.get(audience) {
                None => problems.push(format!(
                    "policy names audience `{audience}`, which the host does not serve"
                )),
                Some(host_caps) => problems.extend(access::widening(audience, host_caps, policy)),
            }
        }
        let permitted = |audience: &str, kind: Kind, name: &str| {
            access::permitted(self.policy.audiences.get(audience), kind, name)
        };

        // Connectors, memory and runs.
        let connectors = connect::check_connectors(self, host, &limits, &mut problems);
        let scopes = connect::check_memory(self, host, &limits, &mut problems);
        connect::check_runs(self, &limits, &mut problems);

        // Tools.
        let host_tools: BTreeMap<String, &HostTool> = host
            .host_tools
            .iter()
            .map(|granted| (granted.tool.descriptor().name.to_string(), granted))
            .collect();
        let mut foreign_audiences = host.other_tools.clone();
        for (name, granted) in &host_tools {
            foreign_audiences.insert(name.clone(), granted.audiences.clone());
        }
        let mut tools_by_audience: BTreeMap<String, Vec<Arc<dyn Tool>>> = BTreeMap::new();
        let mut fingerprints = reload::Fingerprints::default();
        let mut caches = Vec::new();
        let mut pack_tools = Vec::new();
        let mut tool_audiences: BTreeMap<ToolName, BTreeSet<String>> = BTreeMap::new();
        for decl in &self.tools {
            let name = decl.name.to_string();
            let before = problems.len();
            if decl.effect > host.max_effect {
                problems.push(format!(
                    "{name}: effect {:?} is above the host's {:?}",
                    decl.effect, host.max_effect
                ));
            }
            for need in &decl.needs {
                if !host.provided.contains(need) {
                    problems.push(format!("{name}: the host does not provide `{need}`"));
                }
            }
            if decl.audiences.is_empty() {
                problems.push(format!("{name}: lists no audience, so nobody could use it"));
            }
            let mut open = BTreeSet::new();
            for audience in &decl.audiences {
                let Some(caps) = limits.get(audience) else {
                    problems.push(format!(
                        "{name}: audience `{audience}` is not one the host serves"
                    ));
                    continue;
                };
                if !permitted(audience, Kind::Tool, &name) {
                    continue;
                }
                if access::fits(caps, decl.tier, decl.effect) {
                    open.insert(audience.clone());
                } else {
                    problems.push(format!(
                        "{name}: open to `{audience}`, whose limits ({:?}, {:?}) are below the tool's ({:?}, {:?})",
                        caps.max_tier, caps.max_effect, decl.tier, decl.effect
                    ));
                }
            }
            check_cache(decl, &mut problems);
            // The plan's rule for the work that is outward or hard to reverse: the owner's press is always in front of it.
            if decl.tier >= Tier::T3 && !decl.requires_owner {
                problems.push(format!(
                    "{name}: a T3 tool must say requires_owner, because the owner's Allow card is the press"
                ));
            }
            if !matches!(decl.bind, Binding::Host) {
                if decl.description.trim().is_empty() {
                    problems.push(format!(
                        "{name}: needs a description, which the model reads when choosing"
                    ));
                }
                if decl
                    .input_schema
                    .get("type")
                    .and_then(serde_json::Value::as_str)
                    != Some("object")
                {
                    problems.push(format!("{name}: the input schema must have type object"));
                }
            }
            let descriptor = |site| ToolDescriptor {
                name: decl.name.clone(),
                description: decl.description.clone(),
                input_schema: decl.input_schema.clone(),
                effect: decl.effect,
                site,
                timeout_ms: decl.timeout_ms.unwrap_or(DEFAULT_TIMEOUT_MS),
                output_cap_bytes: decl.output_cap_bytes.unwrap_or(DEFAULT_OUTPUT_CAP),
                idempotency: if decl.effect == EffectClass::Read {
                    Idempotency::Natural
                } else {
                    Idempotency::Keyed
                },
                requires_owner: decl.requires_owner,
                owner_when_tainted: false,
            };
            let endpoint = |verb, path: &str, query: &[String], target| EndpointTool {
                audience: String::new(),
                descriptor: descriptor(Site::Server),
                verb,
                path: path.to_owned(),
                query: query.to_vec(),
                dispatch: host.dispatch.clone(),
                target,
            };
            let built: Option<Built> = match &decl.bind {
                Binding::Host => match host_tools.get(&name) {
                    None => {
                        problems.push(format!(
                            "{name}: bound to the host, which has no tool of that name"
                        ));
                        None
                    }
                    Some(granted) => {
                        check_host_tool(decl, granted, &mut problems);
                        Some(Built::Shared(granted.tool.clone()))
                    }
                },
                Binding::Connector {
                    connector,
                    verb,
                    path,
                    query,
                } => {
                    let found = connectors.get(connector.as_str());
                    match found {
                        Some(c) if c.kind == ConnectorKind::Http => {
                            if let Some(problem) = bind::path_problem(path) {
                                problems.push(format!("{name}: path `{path}` {problem}"));
                            }
                            if !c.allow_paths.iter().any(|prefix| bind::under(prefix, path)) {
                                problems.push(format!("{name}: path `{path}` is not under one of connector `{connector}`'s allow_paths"));
                            }
                            connect::check_outside(decl, c, &mut problems);
                            let declared = bind::declared_properties(&decl.input_schema);
                            for param in template_params(path)
                                .into_iter()
                                .map(str::to_owned)
                                .chain(query.iter().cloned())
                            {
                                if !declared.contains(&param) {
                                    problems.push(format!("{name}: `{param}` is used by the binding but the input schema does not declare it"));
                                }
                            }
                        }
                        Some(_) => problems.push(format!(
                            "{name}: connector `{connector}` is an MCP server; bind with `mcp`"
                        )),
                        None => {
                            problems.push(format!("{name}: there is no connector `{connector}`"))
                        }
                    }
                    Some(Built::PerAudience(Box::new(endpoint(
                        *verb,
                        path,
                        query,
                        Target::Connector {
                            domain: self.domain.clone(),
                            connector: connector.clone(),
                        },
                    ))))
                }
                Binding::Mcp { connector, tool } => {
                    match connectors.get(connector.as_str()) {
                        Some(c) if c.kind == ConnectorKind::Mcp => {
                            match c.pinned_tools.iter().find(|pinned| pinned.name == *tool) {
                                None => problems.push(format!("{name}: `{tool}` is not one of connector `{connector}`'s pinned tools")),
                                Some(pinned) if !pinned.approves(&decl.input_schema) => problems.push(format!(
                                    "{name}: its input_schema hashes to {}, not the {} pinned for `{tool}`; the model must see the schema that was approved",
                                    crate::schema_sha256(&decl.input_schema), pinned.schema_sha256
                                )),
                                Some(_) => {}
                            }
                            connect::check_outside(decl, c, &mut problems);
                        }
                        Some(_) => problems.push(format!(
                            "{name}: connector `{connector}` is a web API; bind with `connector`"
                        )),
                        None => {
                            problems.push(format!("{name}: there is no connector `{connector}`"))
                        }
                    }
                    Some(Built::PerAudience(Box::new(endpoint(
                        bind::Verb::Write,
                        tool,
                        &[],
                        Target::Mcp {
                            domain: self.domain.clone(),
                            connector: connector.clone(),
                            tool: tool.clone(),
                        },
                    ))))
                }
                Binding::Wasm {
                    module,
                    sha256,
                    imports,
                    limits,
                } => wasm::build(
                    decl,
                    &wasm::Declared {
                        module,
                        sha256,
                        imports,
                        limits: *limits,
                    },
                    wasm_modules,
                    &open,
                    host,
                    descriptor(Site::Server),
                    &mut problems,
                )
                .map(|tool| Built::Sandboxed(Box::new(tool))),
                Binding::Client { action } => {
                    if action.is_empty()
                        || action
                            .chars()
                            .any(|c| !(c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-')))
                    {
                        problems.push(format!("{name}: the client action `{action}` must be letters, digits, `.`, `_` or `-`"));
                    }
                    if decl.effect == EffectClass::External {
                        problems.push(format!(
                            "{name}: a client tool cannot reach outside the host"
                        ));
                    }
                    Some(Built::Shared(Arc::new(ClientTool {
                        descriptor: descriptor(Site::Client),
                    })))
                }
                Binding::Endpoint { verb, path, query } => {
                    if let Err(found) = check_endpoint(decl, *verb, path, query, &open, host) {
                        problems.extend(found.into_iter().map(|p| format!("{name}: {p}")));
                    }
                    Some(Built::PerAudience(Box::new(endpoint(
                        *verb,
                        path,
                        query,
                        Target::Host,
                    ))))
                }
            };
            if let (Some(built), true) = (built, problems.len() == before) {
                for audience in &open {
                    let mut tool = built.for_audience(audience);
                    if let Some(policy) = &decl.cache {
                        let cache = Arc::new(ToolCache::new(policy, host.clock.clone()));
                        caches.push((audience.clone(), decl.name.clone(), cache.clone()));
                        tool = Arc::new(CachedTool { inner: tool, cache });
                    }
                    tools_by_audience
                        .entry(audience.clone())
                        .or_default()
                        .push(tool);
                }
                pack_tools.push(PackTool {
                    name: decl.name.clone(),
                    tier: decl.tier,
                    effect: decl.effect,
                });
                fingerprints
                    .tools
                    .insert(name.clone(), reload::fingerprint(&(decl, &open)));
                tool_audiences.insert(decl.name.clone(), open);
            }
        }
        let manifest = PackManifest {
            name: self.domain.clone(),
            version: self.version,
            description: self.description.clone(),
            needs: self.needs.clone(),
            tools: pack_tools,
        };
        if let Err(error) = manifest.validate() {
            problems.push(error.to_string());
        }

        // Skills and prompts: the same rule, listed audiences minus what the policy denies.
        let mut registered: BTreeSet<String> = foreign_audiences.keys().cloned().collect();
        registered.extend(self.tools.iter().map(|t| t.name.to_string()));

        let mut skill_pieces: Vec<Piece> = Vec::new();
        for decl in &self.skills {
            if [&decl.name, &decl.description]
                .iter()
                .any(|s| s.contains('\n'))
                || decl.tools.iter().any(|t| t.contains([',', '\n']))
            {
                problems.push(format!(
                    "skill {}: name, description and tool names must be one line",
                    decl.name
                ));
                continue;
            }
            skill_pieces.push(Piece {
                label: decl.name.clone(),
                text: format!(
                    "---\nname: {}\ndescription: {}\ntools: [{}]\n---\n{}",
                    decl.name,
                    decl.description,
                    decl.tools.join(", "),
                    decl.body
                ),
                audiences: decl.audiences.clone(),
            });
        }
        skill_pieces.extend(skill_files.iter().map(|f| Piece {
            label: f.path.clone(),
            text: f.text.clone(),
            audiences: f.audiences.clone(),
        }));
        let mut skills: Vec<Skill> = Vec::new();
        let mut skill_audiences: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();
        for piece in &skill_pieces {
            let skill = match Skill::parse(&piece.text) {
                Ok(skill) => skill,
                Err(issues) => {
                    problems.extend(issues.iter().map(|i| format!("skill {}: {i}", piece.label)));
                    continue;
                }
            };
            if skill_audiences.contains_key(&skill.name) {
                problems.push(format!("skill {}: the name is used twice", skill.name));
                continue;
            }
            problems.extend(
                skill
                    .check_tools(&registered)
                    .iter()
                    .map(|i| format!("skill {}: {i}", skill.name)),
            );
            let open = open_audiences(
                &piece.audiences,
                &skill.name,
                Kind::Skill,
                &limits,
                &permitted,
                &mut problems,
                &format!("skill {}", skill.name),
            );
            for expected in &skill.tools {
                let usable = ToolName::new(expected)
                    .ok()
                    .and_then(|tool| tool_audiences.get(&tool))
                    .or_else(|| foreign_audiences.get(expected));
                let Some(usable) = usable else {
                    continue;
                };
                for audience in open.iter().filter(|a| !usable.contains(*a)) {
                    problems.push(format!(
                        "skill {}: open to `{audience}`, which may not use {expected}, a tool it expects",
                        skill.name
                    ));
                }
            }
            fingerprints.skills.insert(
                skill.name.clone(),
                reload::fingerprint(&(&skill.version, &open)),
            );
            skill_audiences.insert(skill.name.clone(), open);
            skills.push(skill);
        }

        let provided: BTreeSet<&str> = host.placeholders.keys().map(String::as_str).collect();
        let mut prompt_pieces: Vec<Piece> = Vec::new();
        for decl in &self.prompts {
            if decl.kind.contains('\n') {
                problems.push(format!("prompt {}: kind must be one line", decl.name));
                continue;
            }
            prompt_pieces.push(Piece {
                label: decl.name.clone(),
                text: format!("---\nkind: {}\n---\n{}", decl.kind, decl.text),
                audiences: decl.audiences.clone(),
            });
        }
        prompt_pieces.extend(prompt_files.iter().map(|f| Piece {
            label: files::stem(&f.path).to_owned(),
            text: f.text.clone(),
            audiences: f.audiences.clone(),
        }));
        let mut prompts: Vec<PromptSegment> = Vec::new();
        let mut prompt_audiences: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();
        for piece in &prompt_pieces {
            if prompt_audiences.contains_key(&piece.label) {
                problems.push(format!("prompt {}: the name is used twice", piece.label));
                continue;
            }
            match PromptSegment::parse(&piece.label, &piece.text, &provided) {
                Ok(segment) => {
                    let open = open_audiences(
                        &piece.audiences,
                        &piece.label,
                        Kind::Prompt,
                        &limits,
                        &permitted,
                        &mut problems,
                        &format!("prompt {}", piece.label),
                    );
                    for audience in &open {
                        for placeholder in segment.placeholders() {
                            let granted = host
                                .placeholders
                                .get(placeholder)
                                .is_some_and(|audiences| audiences.contains(audience));
                            if !granted {
                                problems.push(format!(
                                    "prompt {}: uses {{{{{placeholder}}}}}, which the host does not fill for `{audience}`",
                                    piece.label
                                ));
                            }
                        }
                    }
                    fingerprints.prompts.insert(
                        piece.label.clone(),
                        reload::fingerprint(&(&segment.version, &open)),
                    );
                    prompt_audiences.insert(piece.label.clone(), open);
                    prompts.push(segment);
                }
                Err(issues) => problems.extend(
                    issues
                        .iter()
                        .map(|i| format!("prompt {}: {i}", piece.label)),
                ),
            }
        }

        // Agents.
        let mut agent_names = BTreeSet::new();
        let mut role_audiences: BTreeMap<&str, &str> = BTreeMap::new();
        for decl in &self.agents {
            let agent = &decl.spec;
            if !agent_names.insert(agent.name.as_str()) {
                problems.push(format!("agent {}: the name is used twice", agent.name));
            }
            // A host keys its policy table by role, so a role shared across audiences would let one audience's rules
            // stand in for the other's.
            match role_audiences.insert(agent.role.as_str(), decl.audience.as_str()) {
                Some(other) if other != decl.audience => problems.push(format!(
                    "agent {}: role `{}` is already used by an agent of audience `{other}`; give each audience its own roles",
                    agent.name,
                    agent.role.as_str()
                )),
                _ => {}
            }
            check_agent(
                decl,
                host,
                &limits,
                &tool_audiences,
                &foreign_audiences,
                &skill_audiences,
                &scopes,
                &mut problems,
            );
        }

        for decl in &self.agents {
            fingerprints
                .agents
                .insert(decl.spec.name.clone(), reload::fingerprint(decl));
        }
        for connector in &self.connectors {
            fingerprints
                .connectors
                .insert(connector.name.clone(), reload::fingerprint(connector));
        }
        fingerprints.settings =
            reload::fingerprint(&(&self.policy, &self.memory, &self.runs, &self.needs));

        // What each audience may use in a day: the host's ceiling, lowered by the contract's own quota.
        let quotas = limits
            .iter()
            .map(|(audience, caps)| {
                let own = self.runs.quota.get(audience).copied().unwrap_or_default();
                (audience.clone(), caps.quota.tighter(own))
            })
            .collect();

        if problems.is_empty() {
            Ok(Domain {
                name: self.domain.clone(),
                version: self.version,
                manifest,
                tools_by_audience,
                foreign_audiences,
                policy: self.policy.clone(),
                fingerprints,
                quotas,
                caches,
                agents: self.agents.clone(),
                skills,
                prompts,
                connectors: self.connectors.clone(),
                memory: self.memory.clone(),
                runs: self.runs.clone(),
                limits,
                tool_audiences,
                skill_audiences,
                prompt_audiences,
            })
        } else {
            Err(DomainError {
                domain: self.domain.clone(),
                problems,
            })
        }
    }
}

fn open_audiences(
    listed: &[String],
    name: &str,
    kind: Kind,
    limits: &BTreeMap<String, crate::AudienceCaps>,
    permitted: &dyn Fn(&str, Kind, &str) -> bool,
    problems: &mut Vec<String>,
    what: &str,
) -> BTreeSet<String> {
    if listed.is_empty() {
        problems.push(format!("{what}: lists no audience, so nobody could use it"));
    }
    let mut open = BTreeSet::new();
    for audience in listed {
        if !limits.contains_key(audience) {
            problems.push(format!(
                "{what}: audience `{audience}` is not one the host serves"
            ));
        } else if permitted(audience, kind, name) {
            open.insert(audience.clone());
        }
    }
    open
}

/// A `host` binding describes the host's tool as it is and can only narrow what the host grants it.
fn check_host_tool(decl: &ToolDecl, granted: &HostTool, problems: &mut Vec<String>) {
    let name = &decl.name;
    let actual = granted.tool.descriptor();
    if actual.effect != decl.effect {
        problems.push(format!(
            "{name}: declared with effect {:?}, but the host's tool has {:?}",
            decl.effect, actual.effect
        ));
    }
    if granted.tier >= Tier::T3 && !actual.requires_owner {
        problems.push(format!(
            "{name}: the host gives it tier T3, and a T3 tool always needs the owner's yes"
        ));
    }
    // The owner may let a host ask only once outside text has been read; asking every time is the contract's stricter default.
    let relaxed = decl.requires_owner && !actual.requires_owner && actual.owner_when_tainted;
    if actual.requires_owner != decl.requires_owner && !relaxed {
        problems.push(format!(
            "{name}: requires_owner is {}, but the host's tool says {}",
            decl.requires_owner, actual.requires_owner
        ));
    }
    if !decl.description.is_empty() && decl.description != actual.description {
        problems.push(format!(
            "{name}: its description differs from the host tool's; leave it out to use the host's"
        ));
    }
    if !decl.input_schema.is_null() && decl.input_schema != actual.input_schema {
        problems.push(format!(
            "{name}: its input_schema differs from the host tool's; leave it out to use the host's"
        ));
    }
    for (field, declared, actual) in [
        ("timeout_ms", decl.timeout_ms, actual.timeout_ms),
        (
            "output_cap_bytes",
            decl.output_cap_bytes,
            actual.output_cap_bytes,
        ),
    ] {
        if declared.is_some_and(|declared| declared != actual) {
            problems.push(format!(
                "{name}: {field} is the host tool's own; leave it out"
            ));
        }
    }
    if decl.tier < granted.tier {
        problems.push(format!(
            "{name}: tier {:?} is below the {:?} the host gives it; a contract can only raise it",
            decl.tier, granted.tier
        ));
    }
    for audience in decl
        .audiences
        .iter()
        .filter(|a| !granted.audiences.contains(*a))
    {
        problems.push(format!(
            "{name}: open to `{audience}`, which the host does not give this tool"
        ));
    }
}

#[allow(clippy::too_many_arguments)]
fn check_agent(
    decl: &AgentDecl,
    host: &HostBindings,
    limits: &BTreeMap<String, crate::AudienceCaps>,
    tool_audiences: &BTreeMap<ToolName, BTreeSet<String>>,
    foreign_audiences: &BTreeMap<String, BTreeSet<String>>,
    skill_audiences: &BTreeMap<String, BTreeSet<String>>,
    scopes: &BTreeMap<String, &crate::MemoryScope>,
    problems: &mut Vec<String>,
) {
    let agent = &decl.spec;
    if let Err(error) = agent.validate() {
        problems.push(format!("agent {}: {error}", agent.name));
    }
    match limits.get(&decl.audience) {
        None => problems.push(format!(
            "agent {}: audience `{}` is not one the host serves",
            agent.name, decl.audience
        )),
        Some(caps) if agent.tier_ceiling > caps.max_tier => problems.push(format!(
            "agent {}: tier {:?} is above what `{}` may have ({:?})",
            agent.name, agent.tier_ceiling, decl.audience, caps.max_tier
        )),
        Some(_) => {}
    }
    for route in std::iter::once(&agent.route.primary).chain(&agent.route.fallback) {
        match host.routes.get(route) {
            None => problems.push(format!(
                "agent {}: model route `{route}` is not one the host defines",
                agent.name
            )),
            Some(granted) if !granted.contains(&decl.audience) => problems.push(format!(
                "agent {}: model route `{route}` is not one the host lets `{}` use",
                agent.name, decl.audience
            )),
            Some(_) => {}
        }
    }
    for scope in &agent.memory.read {
        match scopes.get(scope.as_str()) {
            Some(declared) => {
                if !declared.read.contains(&decl.audience) {
                    problems.push(format!(
                        "agent {}: reads memory scope `{scope}`, which `{}` may not read",
                        agent.name, decl.audience
                    ));
                }
                if agent.memory.propose && !declared.propose.contains(&decl.audience) {
                    problems.push(format!("agent {}: may propose memories, but `{}` may not propose to scope `{scope}`", agent.name, decl.audience));
                }
            }
            None => match host.memory_scopes.get(scope) {
                Some(granted) => {
                    if !granted.read.contains(&decl.audience) {
                        problems.push(format!(
                            "agent {}: reads the host's memory scope `{scope}`, which the host does not let `{}` read",
                            agent.name, decl.audience
                        ));
                    }
                    if agent.memory.propose && !granted.propose.contains(&decl.audience) {
                        problems.push(format!("agent {}: may propose memories, but the host does not let `{}` propose to scope `{scope}`", agent.name, decl.audience));
                    }
                }
                None => problems.push(format!(
                    "agent {}: reads memory scope `{scope}`, which neither the domain nor the host has",
                    agent.name
                )),
            },
        }
    }
    // A proposal goes to the scopes the agent reads: with none, there is nowhere for it to go and the owner would never see it.
    if agent.memory.propose && agent.memory.read.is_empty() {
        problems.push(format!(
            "agent {}: may propose memories but reads no memory scope, so a proposal has nowhere to go",
            agent.name
        ));
    }
    // A tool or skill named outright is a request; one the audience may not have is a mistake in the contract, so it stops
    // the load. A tool that only comes with a pack is left out for that audience instead.
    for extra in &agent.tools_extra {
        let open = tool_audiences
            .get(extra)
            .or_else(|| foreign_audiences.get(extra.as_str()));
        match open {
            Some(open) if open.contains(&decl.audience) => {}
            Some(_) => problems.push(format!(
                "agent {}: asks for {extra}, which `{}` may not use",
                agent.name, decl.audience
            )),
            None => problems.push(format!(
                "agent {}: asks for {extra}, which neither the domain nor the host offers",
                agent.name
            )),
        }
    }
    for skill in &agent.skills {
        if let Some(open) = skill_audiences.get(skill)
            && !open.contains(&decl.audience)
        {
            problems.push(format!(
                "agent {}: asks for skill {skill}, which `{}` may not load",
                agent.name, decl.audience
            ));
        }
    }
}

/// An agent compiled for its audience.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CompiledAgent {
    /// What the runtime needs; its role policy holds only tools the audience may use.
    pub spec: agent_pack::CompiledSpec,
    /// The audience.
    pub audience: String,
    /// Tools its packs offer that its audience may not use, listed so the owner can see why they are missing.
    pub excluded_by_audience: BTreeSet<ToolName>,
}

impl Domain {
    /// Compiles one of the domain's agents against the composed packs. The audience's own limits apply, and every tool the
    /// audience may not use is taken out of the role's policy, so the runtime refuses a call to it whatever the model asks.
    pub fn compile(&self, agent: &str, packs: &PackSet) -> Result<CompiledAgent, String> {
        let decl = self
            .agents
            .iter()
            .find(|decl| decl.spec.name == agent)
            .ok_or_else(|| format!("the domain has no agent `{agent}`"))?;
        self.compile_spec(&decl.spec, &decl.audience, packs)
    }

    /// Compiles a spec this domain does not declare (one the owner wrote and turned on) as an agent for `audience`, under the
    /// same limits and the same tool exclusions as a declared one. A spec cannot raise its own ceiling: the audience's caps
    /// refuse it here exactly as they refuse a contract's.
    pub fn compile_spec(
        &self,
        agent: &agent_spec::AgentSpec,
        audience: &str,
        packs: &PackSet,
    ) -> Result<CompiledAgent, String> {
        let caps = self
            .limits
            .get(audience)
            .ok_or_else(|| format!("audience `{audience}` is not one the host serves"))?;
        let host = HostCaps {
            max_tier: caps.max_tier,
            max_effect: caps.max_effect,
            limits: caps.limits,
        };
        let mut spec =
            agent_pack::compile(agent, packs, &host).map_err(|error| error.to_string())?;
        let mut excluded = BTreeSet::new();
        let policy = self.policy.audiences.get(audience);
        for tool in spec.role_policy.allowed_tools.clone() {
            // Default deny: a tool from outside the contract is kept only if the host grants it to this audience.
            let open = self
                .tool_audiences
                .get(&tool)
                .or_else(|| self.foreign_audiences.get(tool.as_str()))
                .is_some_and(|open| open.contains(audience));
            if !open || !access::permitted(policy, Kind::Tool, tool.as_str()) {
                spec.role_policy.allowed_tools.remove(&tool);
                excluded.insert(tool);
            }
        }
        Ok(CompiledAgent {
            spec,
            audience: audience.to_owned(),
            excluded_by_audience: excluded,
        })
    }

    /// What the cache of `tool` for `audience` has done, or `None` when that tool has no cache for that audience.
    pub fn cache_stats(&self, audience: &str, tool: &str) -> Option<crate::CacheStats> {
        self.caches
            .iter()
            .find(|(a, t, _)| a == audience && t.as_str() == tool)
            .map(|(_, _, cache)| cache.stats())
    }

    /// What `audience` may use in a day: the host's ceiling lowered by the contract's quota. Unlimited for an audience
    /// the host does not serve, which has no tools to spend it on.
    pub fn quota_for(&self, audience: &str) -> crate::Quota {
        self.quotas.get(audience).copied().unwrap_or_default()
    }

    /// The tools to register in `audience`'s hub, and only those: each one built for that audience, so its requests
    /// carry it. Empty for an audience with none.
    pub fn tools_for(&self, audience: &str) -> &[Arc<dyn Tool>] {
        self.tools_by_audience
            .get(audience)
            .map_or(&[], Vec::as_slice)
    }

    /// The pack manifest of the tools `audience` may use, to compose and check against that audience's registry.
    pub fn manifest_for(&self, audience: &str) -> PackManifest {
        PackManifest {
            tools: self
                .manifest
                .tools
                .iter()
                .filter(|tool| {
                    self.tool_audiences
                        .get(&tool.name)
                        .is_some_and(|open| open.contains(audience))
                })
                .cloned()
                .collect(),
            ..self.manifest.clone()
        }
    }

    /// The skills `audience` may load.
    pub fn skills_for<'a>(&'a self, audience: &'a str) -> impl Iterator<Item = &'a Skill> + 'a {
        self.skills.iter().filter(move |skill| {
            self.skill_audiences
                .get(&skill.name)
                .is_some_and(|open| open.contains(audience))
        })
    }

    /// The prompt segments `audience`'s runs are given.
    pub fn prompts_for<'a>(
        &'a self,
        audience: &'a str,
    ) -> impl Iterator<Item = &'a PromptSegment> + 'a {
        self.prompts.iter().filter(move |segment| {
            self.prompt_audiences
                .get(&segment.name)
                .is_some_and(|open| open.contains(audience))
        })
    }
}

impl Loaded {
    /// Checks everything against what `host` allows and builds the domain, as [`DomainContract::assemble`] does.
    pub fn assemble(&self, host: &HostBindings) -> Result<Domain, DomainError> {
        self.contract.assemble_with(
            host,
            &self.skill_files,
            &self.prompt_files,
            &self.wasm_modules,
        )
    }
}
