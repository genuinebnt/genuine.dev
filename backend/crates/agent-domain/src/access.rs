//! Who may have what. One rule for tools, skills and prompts: a thing is open to an audience when its own list names the
//! audience, the contract's policy does not deny it, and (for a tool) it fits within the audience's limits, which the
//! contract may lower and never raise. The host's limits come first and nothing here can pass them.

use agent_core::EffectClass;
use agent_spec::Tier;

use crate::{AudienceCaps, AudiencePolicy};

/// Whether `name` is matched by `pattern`: equal, or `pattern` ends in `*` and `name` starts with what comes before it.
pub(crate) fn matches(pattern: &str, name: &str) -> bool {
    match pattern.strip_suffix('*') {
        Some(prefix) => name.starts_with(prefix),
        None => pattern == name,
    }
}

pub(crate) fn denied(patterns: &[String], name: &str) -> bool {
    patterns.iter().any(|pattern| matches(pattern, name))
}

/// The limits for an audience after the contract's policy: the lower of each.
pub(crate) fn effective(host: &AudienceCaps, policy: Option<&AudiencePolicy>) -> AudienceCaps {
    let mut caps = *host;
    if let Some(policy) = policy {
        if let Some(tier) = policy.max_tier {
            caps.max_tier = caps.max_tier.min(tier);
        }
        if let Some(effect) = policy.max_effect {
            caps.max_effect = caps.max_effect.min(effect);
        }
    }
    caps
}

/// Problems with a policy that tries to widen what the host allows.
pub(crate) fn widening(
    audience: &str,
    host: &AudienceCaps,
    policy: &AudiencePolicy,
) -> Vec<String> {
    let mut found = Vec::new();
    if let Some(tier) = policy.max_tier
        && tier > host.max_tier
    {
        found.push(format!("policy for `{audience}`: tier {tier:?} is above the host's {:?}; a contract can only lower it", host.max_tier));
    }
    if let Some(effect) = policy.max_effect
        && effect > host.max_effect
    {
        found.push(format!("policy for `{audience}`: effect {effect:?} is above the host's {:?}; a contract can only lower it", host.max_effect));
    }
    found
}

/// What kind of thing a rule is about.
#[derive(Clone, Copy)]
pub(crate) enum Kind {
    Tool,
    Skill,
    Prompt,
}

/// Whether the contract's policy lets `audience` have the `kind` of thing called `name`.
pub(crate) fn permitted(policy: Option<&AudiencePolicy>, kind: Kind, name: &str) -> bool {
    let Some(policy) = policy else { return true };
    let deny = match kind {
        Kind::Tool => &policy.deny_tools,
        Kind::Skill => &policy.deny_skills,
        Kind::Prompt => &policy.deny_prompts,
    };
    !denied(deny, name)
}

/// Whether a tool of this tier and effect fits within `caps`.
pub(crate) fn fits(caps: &AudienceCaps, tier: Tier, effect: EffectClass) -> bool {
    tier <= caps.max_tier && effect <= caps.max_effect
}
