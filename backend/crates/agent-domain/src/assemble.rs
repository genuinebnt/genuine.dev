//! Checking a contract against what the host allows, and what comes out: the domain and its agents compiled for their
//! audiences.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use agent_core::{EffectClass, Idempotency, Site, ToolDescriptor, ToolName};
use agent_pack::{HostCaps, PackManifest, PackSet, PackTool};
use agent_ports::Tool;
use agent_spec::prompt::PromptSegment;
use agent_spec::skill::Skill;

use crate::access::{self, Kind};
use crate::bind;
use crate::connect;
use crate::files::{self, FileText};
use crate::{
    AgentDecl, Binding, ConnectorKind, DEFAULT_OUTPUT_CAP, DEFAULT_TIMEOUT_MS, Domain,
    DomainContract, DomainError, HostBindings, Loaded,
    bind::{ClientTool, EndpointTool, Target, template_params},
    check_endpoint,
};

/// One skill or prompt text on its way to being checked.
struct Piece {
    label: String,
    text: String,
    audiences: Vec<String>,
}

impl DomainContract {
    /// Checks the contract against what `host` allows and builds the domain, or lists every problem.
    pub fn assemble(&self, host: &HostBindings) -> Result<Domain, DomainError> {
        self.assemble_with(host, &[], &[])
    }

    pub(crate) fn assemble_with(
        &self,
        host: &HostBindings,
        skill_files: &[FileText],
        prompt_files: &[FileText],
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
        let host_tools: BTreeMap<String, Arc<dyn Tool>> = host
            .host_tools
            .iter()
            .map(|tool| (tool.descriptor().name.to_string(), tool.clone()))
            .collect();
        let mut tools: Vec<Arc<dyn Tool>> = Vec::new();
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
            };
            let built: Option<Arc<dyn Tool>> = match &decl.bind {
                Binding::Host => {
                    let found = host_tools.get(&name).cloned();
                    if found.is_none() {
                        problems.push(format!(
                            "{name}: bound to the host, which has no tool of that name"
                        ));
                    }
                    found
                }
                Binding::Connector {
                    connector,
                    verb,
                    path,
                    query,
                } => {
                    let found = connectors.get(connector.as_str());
                    match found {
                        Some(c) if c.kind == ConnectorKind::Http => {
                            if !c
                                .allow_paths
                                .iter()
                                .any(|prefix| path.starts_with(prefix.as_str()))
                                || path.contains("..")
                            {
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
                    Some(Arc::new(EndpointTool {
                        descriptor: descriptor(Site::Server),
                        verb: *verb,
                        path: path.clone(),
                        query: query.clone(),
                        dispatch: host.dispatch.clone(),
                        target: Target::Connector(connector.clone()),
                    }) as Arc<dyn Tool>)
                }
                Binding::Mcp { connector, tool } => {
                    match connectors.get(connector.as_str()) {
                        Some(c) if c.kind == ConnectorKind::Mcp => {
                            if !c.pinned_tools.iter().any(|pinned| pinned.name == *tool) {
                                problems.push(format!("{name}: `{tool}` is not one of connector `{connector}`'s pinned tools"));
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
                    Some(Arc::new(EndpointTool {
                        descriptor: descriptor(Site::Server),
                        verb: bind::Verb::Write,
                        path: tool.clone(),
                        query: Vec::new(),
                        dispatch: host.dispatch.clone(),
                        target: Target::Mcp {
                            connector: connector.clone(),
                            tool: tool.clone(),
                        },
                    }) as Arc<dyn Tool>)
                }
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
                    Some(Arc::new(ClientTool {
                        descriptor: descriptor(Site::Client),
                    }) as Arc<dyn Tool>)
                }
                Binding::Endpoint { verb, path, query } => {
                    if let Err(found) = check_endpoint(decl, *verb, path, query, host) {
                        problems.extend(found.into_iter().map(|p| format!("{name}: {p}")));
                    }
                    Some(Arc::new(EndpointTool {
                        descriptor: descriptor(Site::Server),
                        verb: *verb,
                        path: path.clone(),
                        query: query.clone(),
                        dispatch: host.dispatch.clone(),
                        target: Target::Host,
                    }) as Arc<dyn Tool>)
                }
            };
            if let (Some(tool), true) = (built, problems.len() == before) {
                tools.push(tool);
                pack_tools.push(PackTool {
                    name: decl.name.clone(),
                    tier: decl.tier,
                    effect: decl.effect,
                });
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
        let mut registered: BTreeSet<String> = host.other_tools.clone();
        registered.extend(
            host.host_tools
                .iter()
                .map(|t| t.descriptor().name.to_string()),
        );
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
                let Ok(tool) = ToolName::new(expected) else {
                    continue;
                };
                let Some(usable) = tool_audiences.get(&tool) else {
                    continue;
                };
                for audience in open.iter().filter(|a| !usable.contains(*a)) {
                    problems.push(format!(
                        "skill {}: open to `{audience}`, which may not use {expected}, a tool it expects",
                        skill.name
                    ));
                }
            }
            skill_audiences.insert(skill.name.clone(), open);
            skills.push(skill);
        }

        let provided: BTreeSet<&str> = host.placeholders.iter().map(String::as_str).collect();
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
        for decl in &self.agents {
            check_agent(
                decl,
                host,
                &limits,
                &tool_audiences,
                &skill_audiences,
                &scopes,
                &mut problems,
            );
        }

        if problems.is_empty() {
            Ok(Domain {
                name: self.domain.clone(),
                version: self.version,
                manifest,
                tools,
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

fn check_agent(
    decl: &AgentDecl,
    host: &HostBindings,
    limits: &BTreeMap<String, crate::AudienceCaps>,
    tool_audiences: &BTreeMap<ToolName, BTreeSet<String>>,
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
        if !host.routes.contains(route) {
            problems.push(format!(
                "agent {}: model route `{route}` is not one the host defines",
                agent.name
            ));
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
            None if host.memory_scopes.contains(scope) => {}
            None => problems.push(format!(
                "agent {}: reads memory scope `{scope}`, which neither the domain nor the host has",
                agent.name
            )),
        }
    }
    // A tool or skill named outright is a request; one the audience may not have is a mistake in the contract, so it stops
    // the load. A tool that only comes with a pack is left out for that audience instead.
    for extra in &agent.tools_extra {
        if let Some(open) = tool_audiences.get(extra)
            && !open.contains(&decl.audience)
        {
            problems.push(format!(
                "agent {}: asks for {extra}, which `{}` may not use",
                agent.name, decl.audience
            ));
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
        let caps = self
            .limits
            .get(&decl.audience)
            .ok_or_else(|| format!("audience `{}` is not one the host serves", decl.audience))?;
        let host = HostCaps {
            max_tier: caps.max_tier,
            max_effect: caps.max_effect,
            limits: caps.limits,
        };
        let mut spec =
            agent_pack::compile(&decl.spec, packs, &host).map_err(|error| error.to_string())?;
        let mut excluded = BTreeSet::new();
        for tool in spec.role_policy.allowed_tools.clone() {
            if self
                .tool_audiences
                .get(&tool)
                .is_some_and(|open| !open.contains(&decl.audience))
            {
                spec.role_policy.allowed_tools.remove(&tool);
                excluded.insert(tool);
            }
        }
        Ok(CompiledAgent {
            spec,
            audience: decl.audience.clone(),
            excluded_by_audience: excluded,
        })
    }

    /// The tools `audience` may use.
    pub fn tools_for<'a>(
        &'a self,
        audience: &'a str,
    ) -> impl Iterator<Item = &'a Arc<dyn Tool>> + 'a {
        self.tools.iter().filter(move |tool| {
            self.tool_audiences
                .get(&tool.descriptor().name)
                .is_some_and(|open| open.contains(audience))
        })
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
        self.contract
            .assemble_with(host, &self.skill_files, &self.prompt_files)
    }
}
