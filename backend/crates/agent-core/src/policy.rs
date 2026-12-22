//! Policy is code, evaluated before every tool call, never left to the prompt (plan §13).
//! Default deny: a call is allowed only if the role names the tool and its effect class.

use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};

use crate::ids::{RoleId, ToolName};
use crate::tool::{EffectClass, ToolDescriptor};

/// What one role may use.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct RolePolicy {
    /// Tools the role may call by name.
    pub allowed_tools: BTreeSet<ToolName>,
    /// Effect classes the role may use at all. A tool in the list is still refused if its class is not here.
    pub allowed_effects: BTreeSet<EffectClass>,
}

/// The host's policy table: which role may do what.
#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct Policy {
    roles: BTreeMap<RoleId, RolePolicy>,
}

/// The reason a call was refused. It goes back to the model as data and counts toward stagnation.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum DenyReason {
    /// The run is no longer active.
    RunNotActive,
    /// The model named a tool that is not registered.
    UnknownTool,
    /// The run's role is not in the policy table.
    UnknownRole,
    /// The role's allow-list does not include the tool.
    NotAllowedForRole,
    /// The role may not use this effect class.
    EffectNotAllowed,
    /// The run held outside text and the tool reaches outside. Such a call waits for the owner now; the name stays because
    /// frames of earlier runs are stored with it.
    UntrustedContext,
    /// The run has no budget left.
    BudgetExhausted,
    /// The owner said no.
    OwnerDenied,
}

/// The policy's answer for one call.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "decision", content = "reason", rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum Decision {
    /// Run it.
    Allow,
    /// Refuse it, for this reason.
    Deny(DenyReason),
    /// Ask the owner first.
    NeedsOwner,
}

/// What the policy needs to know about the moment of the call.
#[derive(Debug, Clone, Copy)]
pub struct PolicyInput<'a> {
    /// The run's role.
    pub role: &'a RoleId,
    /// The tool's descriptor, or `None` if the name is not registered.
    pub tool: Option<&'a ToolDescriptor>,
    /// Whether untrusted content (a fetched page, another server's text) is in the context.
    pub untrusted_context: bool,
    /// Whether the run still has budget.
    pub budget_left: bool,
    /// Whether the run is in a state that may start tools.
    pub run_active: bool,
}

impl Policy {
    /// An empty policy, which denies everything.
    pub fn new() -> Self {
        Self::default()
    }

    /// Adds or replaces a role's rules.
    pub fn with_role(mut self, role: RoleId, rules: RolePolicy) -> Self {
        self.roles.insert(role, rules);
        self
    }

    /// Looks up a role's rules.
    pub fn role(&self, role: &RoleId) -> Option<&RolePolicy> {
        self.roles.get(role)
    }

    /// Decides one call. Checks run from the most basic (is the run alive) to the most specific, and the
    /// first failing check names the reason.
    pub fn authorize(&self, input: &PolicyInput<'_>) -> Decision {
        if !input.run_active {
            return Decision::Deny(DenyReason::RunNotActive);
        }
        let Some(tool) = input.tool else {
            return Decision::Deny(DenyReason::UnknownTool);
        };
        let Some(rules) = self.roles.get(input.role) else {
            return Decision::Deny(DenyReason::UnknownRole);
        };
        if !rules.allowed_tools.contains(&tool.name) {
            return Decision::Deny(DenyReason::NotAllowedForRole);
        }
        if !rules.allowed_effects.contains(&tool.effect) {
            return Decision::Deny(DenyReason::EffectNotAllowed);
        }
        if !input.budget_left {
            return Decision::Deny(DenyReason::BudgetExhausted);
        }
        // What a run sends outside could be the owner's private text, put there by words a stranger wrote.
        let asks_when_tainted = tool.owner_when_tainted || tool.effect == EffectClass::External;
        if tool.requires_owner || (asks_when_tainted && input.untrusted_context) {
            return Decision::NeedsOwner;
        }
        Decision::Allow
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::tool::Site;
    use crate::tool::testing::descriptor;

    fn role() -> RoleId {
        RoleId::new("writer").expect("valid role")
    }

    fn policy_allowing(tool: &ToolDescriptor, effects: &[EffectClass]) -> Policy {
        Policy::new().with_role(
            role(),
            RolePolicy {
                allowed_tools: [tool.name.clone()].into(),
                allowed_effects: effects.iter().copied().collect(),
            },
        )
    }

    fn input<'a>(role: &'a RoleId, tool: Option<&'a ToolDescriptor>) -> PolicyInput<'a> {
        PolicyInput {
            role,
            tool,
            untrusted_context: false,
            budget_left: true,
            run_active: true,
        }
    }

    #[test]
    fn allows_a_listed_read_tool() {
        let tool = descriptor("get_draft", EffectClass::Read, Site::Client);
        let policy = policy_allowing(&tool, &[EffectClass::Read]);
        assert_eq!(
            policy.authorize(&input(&role(), Some(&tool))),
            Decision::Allow
        );
    }

    #[test]
    fn denies_by_default_when_the_role_is_unknown() {
        let tool = descriptor("get_draft", EffectClass::Read, Site::Client);
        assert_eq!(
            Policy::new().authorize(&input(&role(), Some(&tool))),
            Decision::Deny(DenyReason::UnknownRole)
        );
    }

    #[test]
    fn denies_an_unregistered_tool() {
        let tool = descriptor("get_draft", EffectClass::Read, Site::Client);
        let policy = policy_allowing(&tool, &[EffectClass::Read]);
        assert_eq!(
            policy.authorize(&input(&role(), None)),
            Decision::Deny(DenyReason::UnknownTool)
        );
    }

    #[test]
    fn denies_a_tool_missing_from_the_allow_list() {
        let allowed = descriptor("get_draft", EffectClass::Read, Site::Client);
        let other = descriptor("read_post", EffectClass::Read, Site::Server);
        let policy = policy_allowing(&allowed, &[EffectClass::Read]);
        assert_eq!(
            policy.authorize(&input(&role(), Some(&other))),
            Decision::Deny(DenyReason::NotAllowedForRole)
        );
    }

    #[test]
    fn denies_an_effect_class_the_role_may_not_use() {
        let tool = descriptor("propose_edit", EffectClass::Propose, Site::Client);
        let policy = policy_allowing(&tool, &[EffectClass::Read]);
        assert_eq!(
            policy.authorize(&input(&role(), Some(&tool))),
            Decision::Deny(DenyReason::EffectNotAllowed)
        );
    }

    #[test]
    fn a_tool_that_reaches_outside_waits_for_the_owner_once_the_run_holds_outside_text() {
        let tool = descriptor("fetch_url", EffectClass::External, Site::Server);
        let policy = policy_allowing(&tool, &[EffectClass::External]);
        let role = role();
        let mut request = input(&role, Some(&tool));
        assert_eq!(policy.authorize(&request), Decision::Allow);
        request.untrusted_context = true;
        assert_eq!(policy.authorize(&request), Decision::NeedsOwner);
    }

    #[test]
    fn denies_when_the_budget_is_gone() {
        let tool = descriptor("get_draft", EffectClass::Read, Site::Client);
        let policy = policy_allowing(&tool, &[EffectClass::Read]);
        let role = role();
        let mut request = input(&role, Some(&tool));
        request.budget_left = false;
        assert_eq!(
            policy.authorize(&request),
            Decision::Deny(DenyReason::BudgetExhausted)
        );
    }

    #[test]
    fn denies_when_the_run_is_not_active() {
        let tool = descriptor("get_draft", EffectClass::Read, Site::Client);
        let policy = policy_allowing(&tool, &[EffectClass::Read]);
        let role = role();
        let mut request = input(&role, Some(&tool));
        request.run_active = false;
        assert_eq!(
            policy.authorize(&request),
            Decision::Deny(DenyReason::RunNotActive)
        );
    }

    #[test]
    fn a_tool_that_asks_only_when_tainted_is_allowed_until_untrusted_text_is_in() {
        let mut tool = descriptor("set_theme", EffectClass::Propose, Site::Server);
        tool.owner_when_tainted = true;
        let policy = policy_allowing(&tool, &[EffectClass::Propose]);
        let role = role();
        assert_eq!(
            policy.authorize(&input(&role, Some(&tool))),
            Decision::Allow
        );
        let mut tainted = input(&role, Some(&tool));
        tainted.untrusted_context = true;
        assert_eq!(policy.authorize(&tainted), Decision::NeedsOwner);
    }

    #[test]
    fn asks_the_owner_for_a_tool_that_requires_it() {
        let mut tool = descriptor("propose_edit", EffectClass::Propose, Site::Client);
        tool.requires_owner = true;
        let policy = policy_allowing(&tool, &[EffectClass::Propose]);
        assert_eq!(
            policy.authorize(&input(&role(), Some(&tool))),
            Decision::NeedsOwner
        );
    }
}
