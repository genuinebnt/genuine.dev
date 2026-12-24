//! How much the owner lets the assistant do in one chat turn: Ask, Edit or Auto (board 30's mode switch), and Interview,
//! which `/interview` turns on (docs/AGENT-PLAN.md §68.1 N1).
//!
//! The mode is shaped into the run's [`Config`] before it starts, so the policy engine enforces it and the prompt never
//! has to. No mode adds a power: publishing, deleting, sending and deploying stay unreachable (tier 3 tools are never
//! in [`AUTO_APPLIED`], and the registry refuses those verbs by name).

use std::collections::BTreeSet;

use agent_core::{Config, EffectClass, Registry, ToolName};
use agent_domain::Loaded;
use agent_spec::Tier;
use serde::Deserialize;

use super::assistant::RESERVED_VERBS;

/// What the owner lets this turn do.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ChatMode {
    /// Reads and answers. It is not offered any tool that proposes a change.
    Ask,
    /// Reads, and proposes changes the owner allows one by one. What a chat did before it had a switch.
    #[default]
    Edit,
    /// As Edit, and the draft-level changes listed in [`AUTO_APPLIED`] apply without a card. Each is journaled with Undo.
    Auto,
    /// Asks one question at a time and writes from the answers, under the `interview` skill. Proposes no change.
    Interview,
}

/// The tools Auto may apply without asking: tier 1 (drafts), private to the owner or on a draft, each with an Undo in the
/// journal. Anything that reaches readers, a shared link or the live site (redirects, tags, metadata of a published post,
/// reviews links) and anything the owner's memory keeps always asks, and so does every tier 2 and 3 tool.
pub const AUTO_APPLIED: &[&str] = &[
    "docs.append_text",
    "docs.replace_text",
    "docs.duplicate",
    "ideas.add",
    "ideas.update",
    "ideas.make_draft",
    "series.from_template",
];

/// What a model is told when the owner picked Ask, so it does not promise changes it was never given the means to make.
pub const ASK_NOTE: &str = "The owner is in Ask mode for this message: you cannot propose or make any change. Read, search and answer; if a change would help, say what you would change and that it needs Edit mode.";

impl ChatMode {
    /// The name the run index keeps, the one the client sends.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Ask => "ask",
            Self::Edit => "edit",
            Self::Auto => "auto",
            Self::Interview => "interview",
        }
    }

    /// The mode a kept name stands for; a run with none, or with a name this build does not know, goes on as Edit, which
    /// asks before every change.
    pub fn kept(name: Option<&str>) -> Self {
        [Self::Ask, Self::Auto, Self::Interview]
            .into_iter()
            .find(|mode| name == Some(mode.as_str()))
            .unwrap_or_default()
    }

    /// The note to add to what the model is told this turn, if the mode changes what it can do.
    pub fn note(self) -> Option<&'static str> {
        (self == Self::Ask).then_some(ASK_NOTE)
    }

    /// Shapes the run's rules for this mode. `auto` is [`auto_tools`] for the contracts in use.
    pub fn shape(self, config: &mut Config, auto: &BTreeSet<ToolName>) {
        match self {
            Self::Edit => {}
            Self::Ask | Self::Interview => without_proposals(config),
            Self::Auto => apply_without_card(config, auto),
        }
    }
}

/// The names Auto may apply: those of [`AUTO_APPLIED`] that a contract declares for the owner as a tier 1 proposal. A tool a
/// contract later moves to a higher tier drops out of Auto by itself.
pub fn auto_tools(contracts: &[Loaded]) -> BTreeSet<ToolName> {
    contracts
        .iter()
        .flat_map(|loaded| &loaded.contract.tools)
        .filter(|tool| {
            tool.tier == Tier::T1
                && tool.effect == EffectClass::Propose
                && tool.audiences.iter().any(|audience| audience == "admin")
                && AUTO_APPLIED.contains(&tool.name.as_str())
        })
        .map(|tool| tool.name.clone())
        .collect()
}

/// Takes every tool that proposes a change out of what the run's role may call, so the model is not offered it.
fn without_proposals(config: &mut Config) {
    let Some(role) = config.policy.role(&config.role).cloned() else {
        return;
    };
    let mut role = role;
    role.allowed_tools.retain(|name| {
        config
            .registry
            .get(name)
            .is_none_or(|tool| tool.effect != EffectClass::Propose)
    });
    config.policy = std::mem::take(&mut config.policy).with_role(config.role.clone(), role);
}

/// Stops asking the owner before the tools in `auto`. A tool that waits for the owner only once the run has read outside
/// text (`owner_when_tainted`) keeps doing so, so a reader's comment cannot steer an unattended change.
fn apply_without_card(config: &mut Config, auto: &BTreeSet<ToolName>) {
    if auto.is_empty() {
        return;
    }
    let descriptors = config.registry.iter().cloned().map(|mut tool| {
        if auto.contains(&tool.name) {
            tool.requires_owner = false;
            tool.owner_when_tainted = true;
        }
        tool
    });
    // The same descriptors under the same rules: rebuilding cannot fail unless the registry could not have been built.
    if let Ok(registry) = Registry::build(descriptors, RESERVED_VERBS) {
        config.registry = registry;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use agent_core::{Idempotency, Policy, RoleId, RolePolicy, Site, ToolDescriptor};
    use serde_json::json;

    fn tool(name: &str, effect: EffectClass, requires_owner: bool) -> ToolDescriptor {
        ToolDescriptor {
            name: ToolName::new(name).expect("valid tool name"),
            description: "a tool".into(),
            input_schema: json!({"type": "object"}),
            effect,
            site: Site::Server,
            timeout_ms: 1_000,
            output_cap_bytes: 1_000,
            idempotency: Idempotency::Natural,
            requires_owner,
            owner_when_tainted: false,
        }
    }

    fn config(tools: Vec<ToolDescriptor>) -> Config {
        let role = RoleId::new("writer").expect("valid role");
        let rules = RolePolicy {
            allowed_tools: tools.iter().map(|tool| tool.name.clone()).collect(),
            allowed_effects: [EffectClass::Read, EffectClass::Propose].into(),
        };
        Config {
            role: role.clone(),
            limits: Default::default(),
            policy: Policy::new().with_role(role, rules),
            registry: Registry::build(tools, RESERVED_VERBS).expect("registry"),
            detectors: Default::default(),
            untrusted_context: false,
        }
    }

    fn names(config: &Config) -> Vec<String> {
        let role = config.policy.role(&config.role).expect("role");
        role.allowed_tools
            .iter()
            .map(|name| name.to_string())
            .collect()
    }

    #[test]
    fn ask_offers_reads_and_no_proposals() {
        let mut shaped = config(vec![
            tool("docs.get", EffectClass::Read, false),
            tool("docs.replace_text", EffectClass::Propose, true),
        ]);
        ChatMode::Ask.shape(&mut shaped, &BTreeSet::new());
        assert_eq!(names(&shaped), vec!["docs.get"]);
    }

    #[test]
    fn an_interview_offers_no_proposals() {
        let mut shaped = config(vec![
            tool("interview.write_section", EffectClass::Read, false),
            tool("docs.replace_text", EffectClass::Propose, true),
        ]);
        ChatMode::Interview.shape(&mut shaped, &BTreeSet::new());
        assert_eq!(names(&shaped), vec!["interview.write_section"]);
    }

    #[test]
    fn edit_changes_nothing() {
        let tools = vec![
            tool("docs.get", EffectClass::Read, false),
            tool("docs.replace_text", EffectClass::Propose, true),
        ];
        let mut shaped = config(tools.clone());
        ChatMode::Edit.shape(&mut shaped, &BTreeSet::new());
        assert_eq!(names(&shaped), vec!["docs.get", "docs.replace_text"]);
        assert!(
            shaped
                .registry
                .get(&tools[1].name)
                .expect("tool")
                .requires_owner
        );
    }

    #[test]
    fn auto_stops_asking_only_for_the_tools_it_may_apply() {
        let applied = ToolName::new("docs.replace_text").expect("name");
        let mut shaped = config(vec![
            tool("docs.replace_text", EffectClass::Propose, true),
            tool("docs.set_status", EffectClass::Propose, true),
        ]);
        ChatMode::Auto.shape(&mut shaped, &BTreeSet::from([applied.clone()]));
        let kept = shaped.registry.get(&applied).expect("tool");
        assert!(!kept.requires_owner);
        assert!(
            kept.owner_when_tainted,
            "text from outside still needs a yes"
        );
        let other = ToolName::new("docs.set_status").expect("name");
        assert!(shaped.registry.get(&other).expect("tool").requires_owner);
    }

    /// What a restart does with a chat's log: replays it under the rules of the mode the run index kept.
    #[test]
    fn a_run_goes_on_from_its_log_only_under_the_mode_it_began_in() {
        use agent_core::{CallId, Event, Run, RunId, RunState, ToolCall, ToolOutcome, Usage, fold};

        let applied = ToolName::new("docs.replace_text").expect("name");
        let auto = BTreeSet::from([applied.clone()]);
        let call = CallId::new("c1").expect("id");
        let log = [
            Event::Start {
                now_ms: 0,
                outside_text: false,
            },
            Event::ModelFinished {
                now_ms: 1,
                usage: Usage::default(),
                calls: vec![ToolCall {
                    id: call.clone(),
                    tool: applied,
                    args: json!({}),
                }],
                attempts: 0,
                unmade_change: false,
            },
            Event::ToolResult {
                now_ms: 2,
                call,
                outcome: ToolOutcome::Ok {
                    result_hash: 1,
                    new_artifact: true,
                    proposal_range: None,
                    outside_text: false,
                    spent: Usage::default(),
                },
            },
        ];
        let replay = |mode: ChatMode| {
            let mut rules = config(vec![tool("docs.replace_text", EffectClass::Propose, true)]);
            mode.shape(&mut rules, &auto);
            fold(Run::new(RunId(uuid::Uuid::nil())), &log, &rules)
        };

        let (run, _) = replay(ChatMode::kept(Some("auto"))).expect("the log fits its own rules");
        assert_eq!(run.state, RunState::Running);
        assert!(replay(ChatMode::kept(None)).is_err());
    }

    #[test]
    fn a_kept_mode_reads_back_as_itself_and_anything_else_asks_before_every_change() {
        for mode in [
            ChatMode::Ask,
            ChatMode::Edit,
            ChatMode::Auto,
            ChatMode::Interview,
        ] {
            assert_eq!(ChatMode::kept(Some(mode.as_str())), mode);
        }
        assert_eq!(ChatMode::kept(Some("turbo")), ChatMode::Edit);
    }

    #[test]
    fn auto_never_names_a_tool_above_tier_one() {
        // `docs.set_status` is the publishing tool: it must stay out of the list whatever a contract says.
        assert!(!AUTO_APPLIED.contains(&"docs.set_status"));
        assert!(
            AUTO_APPLIED
                .iter()
                .all(|name| !RESERVED_VERBS.iter().any(|verb| name.starts_with(verb)))
        );
    }
}
