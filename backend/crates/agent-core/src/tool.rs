//! Tool descriptors and the registry. A descriptor is data: the core never runs a tool, it only knows
//! what a tool is allowed to be.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::ids::ToolName;

/// What a tool can do to the world. There is deliberately no variant for publishing, deleting, sending
/// or deploying: a tool that does those cannot be described, so it cannot be registered.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum EffectClass {
    /// Looks at things and changes nothing.
    Read,
    /// Writes a proposal the owner can accept or reject. Nothing applies by itself.
    Propose,
    /// Reaches outside the host (the web, another server).
    External,
}

/// Where a tool runs.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum Site {
    /// On the server, by the driver.
    Server,
    /// On the client (a browser or app), which answers over the tool-result route.
    Client,
}

/// How safe it is to run a tool twice with the same arguments.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum Idempotency {
    /// Running it again gives the same result and no extra effect (reads).
    Natural,
    /// It has an effect, so a retry needs a ledger key to avoid doing it twice.
    Keyed,
}

/// Everything the core needs to know about a tool.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct ToolDescriptor {
    /// Unique name the model calls it by.
    pub name: ToolName,
    /// One line the model reads when choosing a tool.
    pub description: String,
    /// JSON Schema of the input, as data.
    pub input_schema: Value,
    /// What the tool can do to the world.
    pub effect: EffectClass,
    /// Where it runs.
    pub site: Site,
    /// How long one call may take, in milliseconds.
    pub timeout_ms: u32,
    /// Largest result kept inline, in bytes; anything bigger is stored by reference.
    pub output_cap_bytes: u32,
    /// Whether a retry is safe.
    pub idempotency: Idempotency,
    /// Whether each call waits for the owner's yes before it runs.
    pub requires_owner: bool,
    /// For a tool that needs no yes by itself: it needs one once the run has taken in text that people outside wrote
    /// (a reader's comment, a guestbook note), so such text cannot steer it unseen.
    #[serde(default)]
    pub owner_when_tainted: bool,
}

impl ToolDescriptor {
    /// The built-in `give_up` tool every role is offered. The core handles a call to it itself (it ends the run with
    /// [`StopReason::GaveUp`](crate::StopReason::GaveUp)), so no host registers or runs it and no policy lists it.
    pub fn give_up() -> Result<Self, crate::ids::IdError> {
        Ok(Self {
            name: ToolName::new(crate::stop::GIVE_UP_TOOL)?,
            description: "End this task because it cannot be done with the tools you have, or the owner's request is \
                impossible or unsafe. Say why in one or two sentences. Use it instead of repeating failed calls or guessing."
                .to_owned(),
            input_schema: serde_json::json!({
                "type": "object",
                "properties": { "reason": { "type": "string", "maxLength": crate::stop::GIVE_UP_REASON_MAX_CHARS } },
                "required": ["reason"],
                "additionalProperties": false
            }),
            effect: EffectClass::Read,
            site: Site::Server,
            timeout_ms: 1_000,
            output_cap_bytes: 1_024,
            idempotency: Idempotency::Natural,
            requires_owner: false,
            owner_when_tainted: false,
        })
    }
}

/// Why a registry could not be built.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum RegistryError {
    /// Two descriptors had the same name.
    #[error("tool {0} is registered twice")]
    Duplicate(String),
    /// A name began with a verb the host has reserved for actions the assistant must never perform.
    #[error("tool {name} starts with the reserved verb {verb}")]
    ReservedVerb {
        /// The offending tool name.
        name: String,
        /// The reserved verb it started with.
        verb: String,
    },
    /// A descriptor had a zero timeout or a zero output cap.
    #[error("tool {0} needs a non-zero timeout and output cap")]
    NoLimits(String),
}

/// The set of tools a host offers, checked once when it is built.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Registry {
    tools: BTreeMap<ToolName, ToolDescriptor>,
}

impl Registry {
    /// Builds a registry. `reserved_verbs` are name prefixes (`publish`, `delete`, ...) that may not
    /// start a tool name, matched against the part before the first `_` or `.`.
    pub fn build(
        descriptors: impl IntoIterator<Item = ToolDescriptor>,
        reserved_verbs: &[&str],
    ) -> Result<Self, RegistryError> {
        let mut tools = BTreeMap::new();
        for descriptor in descriptors {
            let name = descriptor.name.as_str().to_owned();
            let first_word = name.split(['_', '.']).next().unwrap_or(&name);
            if let Some(verb) = reserved_verbs.iter().find(|verb| **verb == first_word) {
                return Err(RegistryError::ReservedVerb {
                    name: name.clone(),
                    verb: (*verb).to_owned(),
                });
            }
            if descriptor.timeout_ms == 0 || descriptor.output_cap_bytes == 0 {
                return Err(RegistryError::NoLimits(name));
            }
            let key = descriptor.name.clone();
            if tools.insert(key, descriptor).is_some() {
                return Err(RegistryError::Duplicate(name));
            }
        }
        Ok(Self { tools })
    }

    /// Looks a tool up by name.
    pub fn get(&self, name: &ToolName) -> Option<&ToolDescriptor> {
        self.tools.get(name)
    }

    /// Every descriptor, in name order.
    pub fn iter(&self) -> impl Iterator<Item = &ToolDescriptor> {
        self.tools.values()
    }

    /// How many tools there are.
    pub fn len(&self) -> usize {
        self.tools.len()
    }

    /// Whether there are no tools.
    pub fn is_empty(&self) -> bool {
        self.tools.is_empty()
    }

    /// Whether any tool has the given effect class (used by the "public registry has no Propose or
    /// External tool" test).
    pub fn has_effect(&self, effect: EffectClass) -> bool {
        self.tools.values().any(|tool| tool.effect == effect)
    }
}

/// Test helpers shared with the testkit.
#[cfg(any(test, feature = "testing"))]
#[allow(missing_docs)]
pub mod testing {
    use super::*;
    use serde_json::json;

    /// A descriptor with sensible limits for tests.
    #[allow(clippy::expect_used)] // test helper: a bad literal name is a bug in the test, so panicking is right
    pub fn descriptor(name: &str, effect: EffectClass, site: Site) -> ToolDescriptor {
        ToolDescriptor {
            name: ToolName::new(name).expect("valid test tool name"),
            description: format!("test tool {name}"),
            input_schema: json!({"type": "object"}),
            effect,
            site,
            timeout_ms: 1_000,
            output_cap_bytes: 4_096,
            idempotency: if effect == EffectClass::Read {
                Idempotency::Natural
            } else {
                Idempotency::Keyed
            },
            requires_owner: false,
            owner_when_tainted: false,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::testing::descriptor;
    use super::*;

    #[test]
    fn rejects_duplicate_names() {
        let result = Registry::build(
            [
                descriptor("get_draft", EffectClass::Read, Site::Client),
                descriptor("get_draft", EffectClass::Read, Site::Server),
            ],
            &[],
        );
        assert_eq!(result, Err(RegistryError::Duplicate("get_draft".into())));
    }

    #[test]
    fn rejects_a_reserved_verb_even_as_a_namespace() {
        let result = Registry::build(
            [descriptor(
                "publish_post",
                EffectClass::Propose,
                Site::Server,
            )],
            &["publish", "delete"],
        );
        assert!(matches!(result, Err(RegistryError::ReservedVerb { .. })));
        let namespaced = Registry::build(
            [descriptor(
                "delete.draft",
                EffectClass::Propose,
                Site::Server,
            )],
            &["delete"],
        );
        assert!(matches!(
            namespaced,
            Err(RegistryError::ReservedVerb { .. })
        ));
    }

    #[test]
    fn allows_a_name_that_merely_contains_a_reserved_word() {
        let result = Registry::build(
            [descriptor(
                "propose_publish_note",
                EffectClass::Propose,
                Site::Server,
            )],
            &["publish"],
        );
        assert!(result.is_ok());
    }

    #[test]
    fn rejects_zero_limits() {
        let mut bad = descriptor("get_draft", EffectClass::Read, Site::Server);
        bad.timeout_ms = 0;
        assert_eq!(
            Registry::build([bad], &[]),
            Err(RegistryError::NoLimits("get_draft".into()))
        );
    }

    #[test]
    fn reports_which_effect_classes_are_present() {
        let registry = Registry::build(
            [descriptor("get_draft", EffectClass::Read, Site::Server)],
            &[],
        )
        .expect("builds");
        assert!(registry.has_effect(EffectClass::Read));
        assert!(!registry.has_effect(EffectClass::Propose));
    }
}
