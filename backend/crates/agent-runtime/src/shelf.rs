//! The skills an audience may load, and the tool that loads one (docs/AGENT-PLAN.md §3).
//!
//! The prompt carries only each skill's name and one line ([`SkillShelf::listing`]); the model calls [`LoadSkill`] for the
//! body when a task fits, so a skill costs context only when it is used. A skill is words, never a tool: loading one
//! changes nothing about what the run may call.

use std::sync::{Arc, RwLock};

use agent_core::{EffectClass, Idempotency, Site, ToolDescriptor, ToolErrorClass, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use agent_spec::skill::Skill;
use serde_json::{Value, json};

/// The name the model loads a skill with.
pub const LOAD_TOOL: &str = "skills.load";

/// The skills one audience may load. The tool is built before the contracts that hold the skills are assembled, so the shelf
/// is stocked afterwards and the tool reads it on each call.
#[derive(Clone, Default)]
pub struct SkillShelf {
    skills: Arc<RwLock<Vec<Skill>>>,
}

impl SkillShelf {
    /// Replaces what is on the shelf.
    pub fn stock(&self, skills: Vec<Skill>) {
        match self.skills.write() {
            Ok(mut shelf) => *shelf = skills,
            Err(poisoned) => *poisoned.into_inner() = skills,
        }
    }

    fn find(&self, name: &str) -> Option<Skill> {
        let shelf = self
            .skills
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        shelf.iter().find(|skill| skill.name == name).cloned()
    }

    fn names(&self) -> Vec<String> {
        let shelf = self
            .skills
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        shelf.iter().map(|skill| skill.name.clone()).collect()
    }

    /// The prompt lines that name each skill, or `None` when the shelf is empty. Sorted, so the prompt is the same on every
    /// run and the provider's prefix cache keeps hitting.
    pub fn listing(&self) -> Option<String> {
        let shelf = self
            .skills
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if shelf.is_empty() {
            return None;
        }
        let mut lines: Vec<String> = shelf
            .iter()
            .map(|skill| format!("- {}: {}", skill.name, skill.description))
            .collect();
        lines.sort();
        Some(format!(
            "Skills you can load with {LOAD_TOOL} when a task fits one:\n{}",
            lines.join("\n")
        ))
    }
}

/// The tool that returns a skill's body, with the version so a run's log says which text the model read.
pub struct LoadSkill {
    shelf: SkillShelf,
    descriptor: ToolDescriptor,
}

impl LoadSkill {
    /// The loader over `shelf`.
    pub fn new(shelf: SkillShelf) -> Result<Self, agent_core::IdError> {
        Ok(Self {
            shelf,
            descriptor: ToolDescriptor {
                name: ToolName::new(LOAD_TOOL)?,
                description: "Read a skill: written guidance for one kind of task, named in the system prompt. Give its name.".to_owned(),
                input_schema: json!({
                    "type": "object",
                    "properties": {
                        "name": { "type": "string", "description": "The skill's name, as the prompt lists it" }
                    },
                    "required": ["name"],
                    "additionalProperties": false
                }),
                effect: EffectClass::Read,
                site: Site::Server,
                timeout_ms: 2_000,
                output_cap_bytes: 24 * 1024,
                idempotency: Idempotency::Natural,
                requires_owner: false,
                owner_when_tainted: false,
            },
        })
    }
}

impl Tool for LoadSkill {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        _context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let name = args
                .get("name")
                .and_then(Value::as_str)
                .ok_or_else(|| ToolError {
                    class: ToolErrorClass::InvalidInput,
                    message: "`name` is required".to_owned(),
                })?;
            let skill = self.shelf.find(name).ok_or_else(|| ToolError {
                class: ToolErrorClass::InvalidInput,
                message: format!(
                    "there is no skill `{name}`; the skills are: {}",
                    self.shelf.names().join(", ")
                ),
            })?;
            Ok(ToolOutput::content(json!({
                "name": skill.name,
                "version": skill.version,
                "body": skill.body,
            })))
        })
    }
}
