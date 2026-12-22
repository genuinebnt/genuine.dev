//! Toolpacks and the step that turns an `AgentSpec` into something the host can run (plan §36).
//!
//! A pack is a named bundle of tools with what it needs from the host. Composing packs refuses a missing
//! capability or a name clash at startup. Compiling a spec against the packs and the host's caps refuses anything the
//! spec asks for beyond what the host allows: a spec can never raise its own ceiling.

#![forbid(unsafe_code)]
#![deny(missing_docs)]

pub mod brief;
pub mod screens;
pub mod spec_check;
pub mod vet;

use std::collections::{BTreeMap, BTreeSet};

use agent_core::hash::hash_value;
use agent_core::tool::Registry;
use agent_core::{EffectClass, IdError, Limits, RoleId, RolePolicy, ToolName};
use agent_spec::{AgentSpec, MemoryAccess, Route, Tier};
use serde::{Deserialize, Serialize};

/// Why a pack set could not be composed.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum PackError {
    /// The manifest is not valid TOML for a pack.
    #[error("the pack manifest could not be read: {0}")]
    Parse(String),
    /// A pack name does not follow the naming rules.
    #[error("pack name {name:?} is invalid: {source}")]
    BadName {
        /// The name.
        name: String,
        /// What is wrong.
        source: IdError,
    },
    /// A tool in a pack must be named `<pack>.<tool>`.
    #[error("tool {tool} must start with {pack}. because it belongs to pack {pack}")]
    OutsideNamespace {
        /// The pack.
        pack: String,
        /// The tool.
        tool: String,
    },
    /// Two packs have the same name.
    #[error("pack {0} is listed twice")]
    DuplicatePack(String),
    /// A pack lists the same tool twice.
    #[error("pack {pack} lists tool {tool} twice")]
    DuplicateTool {
        /// The pack.
        pack: String,
        /// The tool.
        tool: String,
    },
    /// A pack needs something the host does not provide.
    #[error("pack {pack} needs {capability}, which the host does not provide")]
    MissingCapability {
        /// The pack.
        pack: String,
        /// What it needs.
        capability: String,
    },
    /// A pack declares a tool the host never registered, or declares it differently.
    #[error("pack {pack} declares {tool} as {declared:?} but the host registry has {actual}")]
    RegistryMismatch {
        /// The pack.
        pack: String,
        /// The tool.
        tool: String,
        /// What the pack says.
        declared: EffectClass,
        /// What the registry has, or "no such tool".
        actual: String,
    },
}

/// One tool a pack provides.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PackTool {
    /// Its full name, `<pack>.<tool>`.
    pub name: ToolName,
    /// The rank it needs; an agent whose ceiling is lower never sees it.
    pub tier: Tier,
    /// What it can do to the world; must match the host's registry.
    pub effect: EffectClass,
}

/// A pack's manifest (`pack.toml`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PackManifest {
    /// Its name.
    pub name: String,
    /// Bumped on every change.
    pub version: u32,
    /// One line for the owner.
    pub description: String,
    /// What the host must provide for it to work (a fetcher, a sandbox, an embedder...).
    #[serde(default)]
    pub needs: Vec<String>,
    /// The tools it provides.
    pub tools: Vec<PackTool>,
}

impl PackManifest {
    /// Reads and checks a manifest from TOML.
    pub fn from_toml(text: &str) -> Result<Self, PackError> {
        let manifest: Self =
            toml::from_str(text).map_err(|error| PackError::Parse(error.to_string()))?;
        manifest.validate()?;
        Ok(manifest)
    }

    /// Checks the name, that every tool is inside the pack's namespace, and that none repeats.
    pub fn validate(&self) -> Result<(), PackError> {
        let bad_name = |source| PackError::BadName {
            name: self.name.clone(),
            source,
        };
        let name = ToolName::new(&self.name).map_err(bad_name)?;
        if self.name.contains('.') {
            return Err(bad_name(IdError::BadChar('.')));
        }
        let prefix = format!("{}.", name.as_str());
        let mut seen = BTreeSet::new();
        for tool in &self.tools {
            if !tool.name.as_str().starts_with(&prefix) {
                return Err(PackError::OutsideNamespace {
                    pack: self.name.clone(),
                    tool: tool.name.to_string(),
                });
            }
            if !seen.insert(&tool.name) {
                return Err(PackError::DuplicateTool {
                    pack: self.name.clone(),
                    tool: tool.name.to_string(),
                });
            }
        }
        Ok(())
    }
}

/// Packs composed into one set, every need met and every name unique.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct PackSet {
    packs: BTreeMap<String, PackManifest>,
}

impl PackSet {
    /// Composes packs against what the host provides. Fails on a duplicate pack or a missing capability, so a
    /// misconfigured host does not start.
    pub fn compose(
        manifests: Vec<PackManifest>,
        provided: &BTreeSet<String>,
    ) -> Result<Self, PackError> {
        let mut packs = BTreeMap::new();
        for manifest in manifests {
            manifest.validate()?;
            if let Some(missing) = manifest.needs.iter().find(|need| !provided.contains(*need)) {
                return Err(PackError::MissingCapability {
                    pack: manifest.name.clone(),
                    capability: missing.clone(),
                });
            }
            let name = manifest.name.clone();
            if packs.insert(name.clone(), manifest).is_some() {
                return Err(PackError::DuplicatePack(name));
            }
        }
        Ok(Self { packs })
    }

    /// Looks a pack up.
    pub fn get(&self, name: &str) -> Option<&PackManifest> {
        self.packs.get(name)
    }

    /// Every tool of every pack.
    pub fn tools(&self) -> impl Iterator<Item = &PackTool> {
        self.packs.values().flat_map(|pack| pack.tools.iter())
    }

    /// Checks that every tool a pack declares exists in the host's registry with the same effect class, so a pack
    /// cannot claim a tool is harmless when the host knows it is not.
    pub fn check_against(&self, registry: &Registry) -> Result<(), PackError> {
        for pack in self.packs.values() {
            for tool in &pack.tools {
                let actual = registry.get(&tool.name).map(|descriptor| descriptor.effect);
                if actual != Some(tool.effect) {
                    return Err(PackError::RegistryMismatch {
                        pack: pack.name.clone(),
                        tool: tool.name.to_string(),
                        declared: tool.effect,
                        actual: actual
                            .map_or_else(|| "no such tool".to_owned(), |e| format!("{e:?}")),
                    });
                }
            }
        }
        Ok(())
    }
}

/// What the host allows any spec, whatever it asks for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct HostCaps {
    /// The highest tier any spec may have.
    pub max_tier: Tier,
    /// The strongest effect class any tool of any spec may have. A tool above it is left out and listed, whatever its
    /// tier, so an audience that may only read can never be handed a tool that proposes or reaches outside.
    pub max_effect: EffectClass,
    /// The largest limits any spec may have, and the defaults a spec that says nothing gets.
    pub limits: Limits,
}

/// Why a spec could not be compiled.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum CompileError {
    /// The spec lists a pack that is not installed.
    #[error("spec {spec} uses pack {pack}, which is not installed")]
    UnknownPack {
        /// The spec.
        spec: String,
        /// The pack.
        pack: String,
    },
    /// The spec lists a tool no pack provides.
    #[error("spec {spec} lists tool {tool}, which no installed pack provides")]
    UnknownTool {
        /// The spec.
        spec: String,
        /// The tool.
        tool: String,
    },
    /// The spec asks for a higher tier than the host allows.
    #[error("spec {spec} asks for tier {asked:?}, above the host's {allowed:?}")]
    TierAboveHost {
        /// The spec.
        spec: String,
        /// What it asked.
        asked: Tier,
        /// What the host allows.
        allowed: Tier,
    },
    /// The spec asks for more than the host allows in one limit.
    #[error("spec {spec} asks for more {limit} than the host allows")]
    LimitAboveHost {
        /// The spec.
        spec: String,
        /// Which limit.
        limit: &'static str,
    },
}

/// A spec resolved against the packs and the host's caps: immutable, ready to hand to the driver.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CompiledSpec {
    /// A hash of the spec as written; a run records it with the version.
    pub spec_hash: u64,
    /// The spec's name.
    pub name: String,
    /// The spec's version.
    pub version: u32,
    /// The role its runs have.
    pub role: RoleId,
    /// Its limits, after the host's defaults filled the gaps.
    pub limits: Limits,
    /// Most tools it runs side by side in one step.
    pub parallel_tools: u32,
    /// Most tokens in one answer, if it set one.
    pub output_tokens: Option<u32>,
    /// What the policy table should say about its role.
    pub role_policy: RolePolicy,
    /// Tools left out because they need a higher tier than its ceiling, so the owner can see why they are missing.
    pub excluded_by_tier: BTreeSet<ToolName>,
    /// Tools left out because their effect class is above what the host allows this audience.
    pub excluded_by_effect: BTreeSet<ToolName>,
    /// Its model route.
    pub route: Route,
    /// Skills it may load.
    pub skills: Vec<String>,
    /// Checks every result must pass.
    pub must_pass: Vec<String>,
    /// What it may remember.
    pub memory: MemoryAccess,
}

const DEFAULT_PARALLEL_TOOLS: u32 = 4;

/// Resolves `spec` against `packs` and `caps`.
pub fn compile(
    spec: &AgentSpec,
    packs: &PackSet,
    caps: &HostCaps,
) -> Result<CompiledSpec, CompileError> {
    let name = spec.name.clone();
    if spec.tier_ceiling > caps.max_tier {
        return Err(CompileError::TierAboveHost {
            spec: name,
            asked: spec.tier_ceiling,
            allowed: caps.max_tier,
        });
    }
    let limits = spec.limits.over(caps.limits);
    let above = [
        ("steps", limits.max_steps > caps.limits.max_steps),
        ("wall time", limits.max_wall_ms > caps.limits.max_wall_ms),
        ("tokens", limits.max_tokens > caps.limits.max_tokens),
        ("cost", limits.max_cost_micros > caps.limits.max_cost_micros),
    ];
    if let Some((limit, _)) = above.into_iter().find(|(_, over)| *over) {
        return Err(CompileError::LimitAboveHost { spec: name, limit });
    }

    let mut candidates: BTreeMap<ToolName, &PackTool> = BTreeMap::new();
    for pack_name in &spec.packs {
        let pack = packs
            .get(pack_name)
            .ok_or_else(|| CompileError::UnknownPack {
                spec: name.clone(),
                pack: pack_name.clone(),
            })?;
        candidates.extend(pack.tools.iter().map(|tool| (tool.name.clone(), tool)));
    }
    for extra in &spec.tools_extra {
        let tool = packs
            .tools()
            .find(|tool| &tool.name == extra)
            .ok_or_else(|| CompileError::UnknownTool {
                spec: name.clone(),
                tool: extra.to_string(),
            })?;
        candidates.insert(extra.clone(), tool);
    }

    let mut role_policy = RolePolicy::default();
    let mut excluded_by_tier = BTreeSet::new();
    let mut excluded_by_effect = BTreeSet::new();
    for (tool_name, tool) in candidates {
        if tool.effect > caps.max_effect {
            excluded_by_effect.insert(tool_name);
        } else if tool.tier > spec.tier_ceiling {
            excluded_by_tier.insert(tool_name);
        } else {
            role_policy.allowed_effects.insert(tool.effect);
            role_policy.allowed_tools.insert(tool_name);
        }
    }

    Ok(CompiledSpec {
        spec_hash: hash_value(&serde_json::to_value(spec).unwrap_or_default()),
        name: spec.name.clone(),
        version: spec.version,
        role: spec.role.clone(),
        limits,
        parallel_tools: spec.limits.parallel_tools.unwrap_or(DEFAULT_PARALLEL_TOOLS),
        output_tokens: spec.limits.output_tokens,
        role_policy,
        excluded_by_tier,
        excluded_by_effect,
        route: spec.route.clone(),
        skills: spec.skills.clone(),
        must_pass: spec.must_pass.clone(),
        memory: spec.memory.clone(),
    })
}

#[cfg(test)]
mod pack_tests;
