//! How much the assistant may do by itself, one kind of change at a time (docs/AGENT-PLAN.md §59 and §67 M286): *Suggest*
//! (say it in words), *Ask me* (the card, and what everything starts at) or *Do it*.
//!
//! *Do it* exists only for the changes in [`MAY_BE_DONE`]: they touch drafts and ideas, nothing a reader sees, and each has
//! an Undo. The choice is the owner's and is tied to the exact tool: a tool whose description, input or effect has changed
//! since asks again. What it amounts to for one run is a [`Standing`], kept with the run, so a restart replays the run's
//! log under the rules it was written under.

use std::collections::BTreeSet;

use agent_core::hash::{canonical_json, fnv1a};
use agent_core::{Config, Registry, ToolDescriptor, ToolName};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use super::assistant::RESERVED_VERBS;
use crate::error::AppError;

/// The changes the owner may leave to the assistant, with the words Settings has for them. Drawings and toys are missing
/// on purpose: the owner's browser tries them before Accept works, and nobody's browser is there for a change without a
/// card.
pub const MAY_BE_DONE: &[(&str, &str)] = &[
    ("docs.replace_text", "Change words in a draft"),
    ("docs.append_text", "Add text to a draft"),
    ("docs.set_metadata", "Title, summary and tags of a draft"),
    ("docs.set_social", "What a shared link to a draft shows"),
    ("docs.insert_block", "Add a block to a draft"),
    ("docs.wrap_in_directive", "Turn text into a block"),
    ("docs.set_directive_args", "Change a block's settings"),
    ("docs.move_block", "Move a block"),
    ("docs.split_section", "Split a long section"),
    ("docs.start_draft", "Start a draft"),
    ("docs.duplicate", "Copy a post as a draft"),
    ("ideas.add", "Add an idea"),
    ("ideas.update", "Change an idea"),
    ("ideas.make_draft", "Turn an idea into a draft"),
    ("series.from_template", "Start a series from a template"),
];

/// How many days back [`lately`] looks, which is also how long a run's steps are kept unless the owner says otherwise.
pub const LATELY_DAYS: i32 = 30;
/// The most changes [`lately`] names.
const LATELY_SHOWN: usize = 3;

/// What the owner chose for one kind of change.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Dial {
    Suggest,
    Ask,
    Do,
}

/// One row of "What it may do alone".
#[derive(Debug, Serialize)]
pub struct Row {
    pub tool: &'static str,
    pub label: &'static str,
    pub dial: Dial,
    /// The owner chose *Do it* and the tool has changed since, so it asks again until they choose once more.
    pub changed: bool,
}

/// What the owner's choices amount to for one run.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Standing {
    /// Applied without a card, unless the run has read words the owner did not write.
    #[serde(default)]
    pub done: BTreeSet<ToolName>,
    /// Not offered to the model at all.
    #[serde(default)]
    pub suggested: BTreeSet<ToolName>,
}

impl Standing {
    /// Reads what a run kept; a run from before there was a choice asked before every change.
    pub fn kept(value: Option<serde_json::Value>) -> Self {
        value
            .and_then(|value| serde_json::from_value(value).ok())
            .unwrap_or_default()
    }

    /// Lays the choices over the rules of a run, after its chat mode has: *Suggest* wins over Auto, and *Do it* gives
    /// nothing back that Ask mode took away.
    pub fn shape(&self, config: &mut Config) {
        if !self.suggested.is_empty()
            && let Some(mut role) = config.policy.role(&config.role).cloned()
        {
            role.allowed_tools
                .retain(|tool| !self.suggested.contains(tool));
            config.policy = std::mem::take(&mut config.policy).with_role(config.role.clone(), role);
        }
        apply_without_card(config, &self.done);
    }

    /// What the model is told about the changes it is only to suggest, if there are any.
    pub fn note(&self) -> Option<String> {
        let labels: Vec<&str> = MAY_BE_DONE
            .iter()
            .filter(|(tool, _)| self.suggested.iter().any(|name| name.as_str() == *tool))
            .map(|(_, label)| *label)
            .collect();
        (!labels.is_empty()).then(|| {
            format!(
                "The owner wants some changes only suggested in words, so you have no tool for them: {}. When one would help, \
                 write out exactly what you would change and leave it to them.",
                labels.join("; ")
            )
        })
    }
}

/// Stops asking the owner before the tools in `tools`. A tool that then runs by itself still waits for the owner once the
/// run has read outside text (`owner_when_tainted`), so a reader's comment cannot steer an unattended change.
pub(super) fn apply_without_card(config: &mut Config, tools: &BTreeSet<ToolName>) {
    if tools.is_empty() {
        return;
    }
    let descriptors = config.registry.iter().cloned().map(|mut tool| {
        if tools.contains(&tool.name) {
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

/// What a tool is, in a few characters: its description, its input and what it can do. Two tools with the same one can be
/// trusted with the same thing.
fn fingerprint(tool: &ToolDescriptor) -> String {
    let what = json!({
        "name": tool.name,
        "description": tool.description,
        "input": tool.input_schema,
        "effect": tool.effect,
        "site": tool.site,
        "asks": tool.requires_owner,
    });
    format!("{:016x}", fnv1a(canonical_json(&what).as_bytes()))
}

#[derive(FromRow)]
struct Chosen {
    tool: String,
    dial: String,
    fingerprint: String,
}

async fn chosen(pool: &PgPool, owner: Uuid) -> Result<Vec<Chosen>, sqlx::Error> {
    sqlx::query_as("select tool, dial, fingerprint from agent_dials where owner_id = $1")
        .bind(owner)
        .fetch_all(pool)
        .await
}

/// Every kind of change with what the owner chose for it, for the tools their assistant has now.
pub async fn rows(
    pool: &PgPool,
    owner: Uuid,
    tools: &[&ToolDescriptor],
) -> Result<Vec<Row>, AppError> {
    let chosen = chosen(pool, owner).await?;
    Ok(MAY_BE_DONE
        .iter()
        .filter_map(|&(name, label)| {
            let tool = tools.iter().find(|tool| tool.name.as_str() == name)?;
            let choice = chosen.iter().find(|choice| choice.tool == name);
            let (dial, changed) = match choice.map(|choice| choice.dial.as_str()) {
                Some("suggest") => (Dial::Suggest, false),
                Some("do") if choice.is_some_and(|it| it.fingerprint == fingerprint(tool)) => {
                    (Dial::Do, false)
                }
                Some(_) => (Dial::Ask, true),
                None => (Dial::Ask, false),
            };
            Some(Row {
                tool: name,
                label,
                dial,
                changed,
            })
        })
        .collect())
}

/// What the owner's choices amount to for a run that begins now with `tools`.
pub async fn standing(
    pool: &PgPool,
    owner: Uuid,
    tools: &[&ToolDescriptor],
) -> Result<Standing, AppError> {
    let mut standing = Standing::default();
    for row in rows(pool, owner, tools).await? {
        let Some(tool) = tools.iter().find(|tool| tool.name.as_str() == row.tool) else {
            continue;
        };
        match row.dial {
            Dial::Suggest => standing.suggested.insert(tool.name.clone()),
            Dial::Do => standing.done.insert(tool.name.clone()),
            Dial::Ask => false,
        };
    }
    Ok(standing)
}

/// Keeps what the owner chose for one of the [`MAY_BE_DONE`] changes. `false` when it is not one of them.
pub async fn choose(
    pool: &PgPool,
    owner: Uuid,
    tools: &[&ToolDescriptor],
    name: &str,
    dial: Dial,
) -> Result<bool, AppError> {
    let known = MAY_BE_DONE.iter().any(|(tool, _)| *tool == name);
    let Some(tool) = tools
        .iter()
        .find(|tool| known && tool.name.as_str() == name)
    else {
        return Ok(false);
    };
    let word = match dial {
        Dial::Ask => {
            sqlx::query("delete from agent_dials where owner_id = $1 and tool = $2")
                .bind(owner)
                .bind(name)
                .execute(pool)
                .await?;
            return Ok(true);
        }
        Dial::Suggest => "suggest",
        Dial::Do => "do",
    };
    sqlx::query(
        "insert into agent_dials (owner_id, tool, dial, fingerprint) values ($1, $2, $3, $4)
         on conflict (owner_id, tool) do update
            set dial = excluded.dial, fingerprint = excluded.fingerprint, set_at = now()",
    )
    .bind(owner)
    .bind(name)
    .bind(word)
    .bind(fingerprint(tool))
    .execute(pool)
    .await?;
    Ok(true)
}

/// A change the owner was asked about.
#[derive(Debug, Serialize, FromRow)]
pub struct AskedFor {
    pub run_id: Uuid,
    pub thread_id: Uuid,
    /// What the conversation is called.
    pub conversation: String,
    /// What the owner had asked.
    pub question: String,
    pub allowed: bool,
    #[serde(with = "time::serde::rfc3339")]
    pub asked_at: OffsetDateTime,
}

/// What *Do it* would have spared the owner, for one kind of change.
#[derive(Debug, Serialize)]
pub struct Lately {
    pub days: i32,
    /// How often the assistant asked about it in a conversation.
    pub asked: usize,
    /// How many of those the owner refused.
    pub refused: usize,
    /// How many would still have asked, because the run had read words the owner did not write.
    pub still_ask: usize,
    /// The latest that would have been made without asking.
    pub without_asking: Vec<AskedFor>,
}

/// What the owner was asked about `tool` in their conversations lately, read from the runs' own logs.
pub async fn lately(pool: &PgPool, tool: &str) -> Result<Lately, AppError> {
    #[derive(FromRow)]
    struct Asked {
        #[sqlx(flatten)]
        change: AskedFor,
        outside_text: bool,
    }
    let asked: Vec<Asked> = sqlx::query_as(
        "select step.run_id, turn.thread_id, thread.title as conversation, turn.prompt as question,
                (decision.payload -> 'event' ->> 'approve')::boolean as allowed,
                step.recorded_at as asked_at, turn.outside_text
         from agent_run_steps step
         cross join lateral jsonb_array_elements(step.payload -> 'event' -> 'calls') call
         join agent_run_steps decision
           on decision.run_id = step.run_id and decision.kind = 'owner_decision'
          and decision.payload -> 'event' ->> 'call' = call ->> 'id'
         join agent_thread_turns turn on turn.run_id = step.run_id
         join agent_threads thread on thread.id = turn.thread_id
         where step.kind = 'model_finished' and call ->> 'tool' = $1
           and step.recorded_at > now() - make_interval(days => $2)
         order by step.recorded_at desc",
    )
    .bind(tool)
    .bind(LATELY_DAYS)
    .fetch_all(pool)
    .await?;
    Ok(Lately {
        days: LATELY_DAYS,
        asked: asked.len(),
        refused: asked.iter().filter(|one| !one.change.allowed).count(),
        still_ask: asked.iter().filter(|one| one.outside_text).count(),
        without_asking: asked
            .into_iter()
            .filter(|one| !one.outside_text)
            .map(|one| one.change)
            .take(LATELY_SHOWN)
            .collect(),
    })
}

#[cfg(test)]
mod tests {
    use super::super::chat_mode::AUTO_APPLIED;
    use super::*;
    use agent_core::{EffectClass, Idempotency, Policy, RoleId, RolePolicy, Site};

    fn tool(name: &str) -> ToolDescriptor {
        ToolDescriptor {
            name: ToolName::new(name).expect("valid tool name"),
            description: "a tool".into(),
            input_schema: json!({"type": "object"}),
            effect: EffectClass::Propose,
            site: Site::Server,
            timeout_ms: 1_000,
            output_cap_bytes: 1_000,
            idempotency: Idempotency::Keyed,
            requires_owner: true,
            owner_when_tainted: false,
        }
    }

    fn config() -> Config {
        let tools = vec![tool("ideas.add"), tool("docs.move_block")];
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

    fn set(name: &str) -> BTreeSet<ToolName> {
        BTreeSet::from([ToolName::new(name).expect("name")])
    }

    #[test]
    fn done_runs_without_a_card_unless_outside_text_was_read_and_suggested_is_not_offered() {
        let mut rules = config();
        Standing {
            done: set("ideas.add"),
            suggested: set("docs.move_block"),
        }
        .shape(&mut rules);
        let add = rules
            .registry
            .get(&ToolName::new("ideas.add").expect("name"))
            .expect("tool");
        assert!(!add.requires_owner && add.owner_when_tainted);
        let role = rules.policy.role(&rules.role).expect("role");
        assert_eq!(role.allowed_tools, set("ideas.add"));
    }

    #[test]
    fn no_choice_leaves_the_rules_as_they_were() {
        let mut rules = config();
        Standing::default().shape(&mut rules);
        assert!(rules.registry.iter().all(|tool| tool.requires_owner));
        assert!(Standing::default().note().is_none());
    }

    #[test]
    fn a_tool_that_takes_other_input_has_another_fingerprint() {
        let before = tool("ideas.add");
        let mut after = before.clone();
        assert_eq!(fingerprint(&before), fingerprint(&after));
        after.input_schema =
            json!({"type": "object", "properties": {"publish": {"type": "boolean"}}});
        assert_ne!(fingerprint(&before), fingerprint(&after));
    }

    #[test]
    fn everything_auto_applies_can_be_chosen_one_by_one() {
        for name in AUTO_APPLIED {
            assert!(MAY_BE_DONE.iter().any(|(tool, _)| tool == name), "{name}");
        }
    }
}
