//! The saved definition of a routine and the checks it must pass before it is stored (docs/AGENT-PLAN.md §45).
//!
//! A workflow is data: a trigger, a short list of steps and the rules for missed and overlapping runs. It is not a
//! programming language. A step either runs an agent with a prompt, or tells the owner something; neither can apply a
//! change, so a workflow can only leave proposals and notices for a person to act on.

use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::policy::{Missed, Overlap};
use crate::schedule::{Rule, zone};

/// The most steps one workflow may have.
pub const MAX_STEPS: usize = 8;
/// The most event kinds one trigger may listen for.
pub const MAX_EVENT_KINDS: usize = 8;
/// The longest prompt or message a step may carry, in characters.
pub const MAX_TEXT_CHARS: usize = 4_000;

/// The names a step's text may use between double braces.
pub const PLACEHOLDERS: &[&str] = &["workflow", "trigger", "when", "event", "previous"];

/// A saved routine.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Workflow {
    /// Lowercase words joined by hyphens, as `weekly-review`.
    pub name: String,
    /// One line saying what it is for.
    pub description: String,
    /// What starts it.
    pub trigger: Trigger,
    /// What it does, in order.
    pub steps: Vec<Step>,
    /// What happens to runs that came due while the app was not running them.
    #[serde(default)]
    pub missed: Missed,
    /// What happens when a run comes due while the last is still going.
    #[serde(default)]
    pub overlap: Overlap,
    /// How much one run and a month of runs may spend.
    #[serde(default)]
    pub limits: Limits,
}

/// What starts a workflow.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Trigger {
    /// Only when the owner presses Run.
    Manual,
    /// By the clock.
    Schedule {
        /// A five-field cron rule, as `0 8 * * mon`.
        rule: String,
        /// An IANA time zone name, as `Asia/Kolkata`.
        zone: String,
    },
    /// When the app records one of these events.
    Event {
        /// The event kinds, as `thing.happened`.
        events: Vec<String>,
    },
}

/// One step.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Step {
    /// Runs an agent with a prompt. What it answers is `{{previous}}` for the step after.
    Agent {
        /// Names the step in the run's history. Unique in the workflow.
        id: String,
        /// The agent to run; the host's default when left out.
        #[serde(default)]
        agent: Option<String>,
        /// What to ask it.
        prompt: String,
    },
    /// Puts a notice in front of the owner.
    Notify {
        /// Names the step in the run's history. Unique in the workflow.
        id: String,
        /// The notice's headline.
        title: String,
        /// The notice's text.
        body: String,
        /// Where the notice leads, as an address of the app (starting with `/`).
        #[serde(default)]
        href: Option<String>,
    },
}

/// What a workflow may spend. A field left out is not limited by the workflow itself (the host's caps still apply).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Limits {
    /// The most one run may spend, in millionths of a dollar.
    #[serde(default)]
    pub cost_micros_per_run: Option<u64>,
    /// The most all runs may spend in a month, in millionths of a dollar.
    #[serde(default)]
    pub cost_micros_per_month: Option<u64>,
}

impl Step {
    /// The step's name in a run's history.
    pub fn id(&self) -> &str {
        match self {
            Step::Agent { id, .. } | Step::Notify { id, .. } => id,
        }
    }

    fn texts(&self) -> Vec<&str> {
        match self {
            Step::Agent { prompt, .. } => vec![prompt],
            Step::Notify { title, body, .. } => vec![title, body],
        }
    }
}

/// What the host can run: the agents it has and the events it records.
#[derive(Debug, Clone, Default)]
pub struct Known {
    /// Agent names a step may name.
    pub agents: BTreeSet<String>,
    /// Event kinds a trigger may listen for.
    pub events: BTreeSet<String>,
}

impl Workflow {
    /// Everything wrong with the definition, in words for the person who wrote it. Empty means it may be saved.
    pub fn problems(&self, known: &Known) -> Vec<String> {
        let mut problems = Vec::new();
        if !is_name(&self.name) {
            problems.push(
                "the name is lowercase words joined by hyphens, up to 48 characters".to_owned(),
            );
        }
        if self.description.trim().is_empty() || self.description.chars().count() > 200 {
            problems.push("the description is one line of up to 200 characters".to_owned());
        }
        self.check_trigger(known, &mut problems);
        self.check_steps(known, &mut problems);
        if self.limits.cost_micros_per_run == Some(0)
            || self.limits.cost_micros_per_month == Some(0)
        {
            problems.push("a spending limit of nothing would stop every run: leave it out or give it an amount".to_owned());
        }
        problems
    }

    /// A fingerprint of the definition: the same text always gives the same one, and a changed workflow never does.
    pub fn hash(&self) -> String {
        let bytes = serde_json::to_vec(self).unwrap_or_default();
        Sha256::digest(bytes)
            .iter()
            .map(|byte| format!("{byte:02x}"))
            .collect()
    }

    fn check_trigger(&self, known: &Known, problems: &mut Vec<String>) {
        match &self.trigger {
            Trigger::Manual => {}
            Trigger::Schedule { rule, zone: name } => {
                if let Err(error) = Rule::parse(rule) {
                    problems.push(format!("schedule: {error}"));
                }
                if let Err(error) = zone(name) {
                    problems.push(format!("schedule: {error}"));
                }
            }
            Trigger::Event { events } => {
                if events.is_empty() || events.len() > MAX_EVENT_KINDS {
                    problems.push(format!(
                        "an event trigger listens for 1 to {MAX_EVENT_KINDS} event kinds"
                    ));
                }
                for kind in events {
                    if !known.events.contains(kind) {
                        problems.push(format!("`{kind}` is not an event this app records"));
                    }
                }
            }
        }
    }

    fn check_steps(&self, known: &Known, problems: &mut Vec<String>) {
        if self.steps.is_empty() || self.steps.len() > MAX_STEPS {
            problems.push(format!("a workflow has 1 to {MAX_STEPS} steps"));
        }
        if !self
            .steps
            .iter()
            .any(|step| matches!(step, Step::Agent { .. }))
        {
            problems.push("a workflow needs at least one agent step".to_owned());
        }
        let mut seen = BTreeSet::new();
        for (index, step) in self.steps.iter().enumerate() {
            let id = step.id();
            if !is_name(id) {
                problems.push(format!(
                    "step {}: its id is lowercase words joined by hyphens",
                    index + 1
                ));
            } else if !seen.insert(id) {
                problems.push(format!("step {}: `{id}` is used twice", index + 1));
            }
            for text in step.texts() {
                if text.trim().is_empty() || text.chars().count() > MAX_TEXT_CHARS {
                    problems.push(format!(
                        "step `{id}`: its text is 1 to {MAX_TEXT_CHARS} characters"
                    ));
                }
                for name in placeholders(text) {
                    if !PLACEHOLDERS.contains(&name) {
                        problems.push(format!(
                            "step `{id}`: `{{{{{name}}}}}` is not something a step can use"
                        ));
                    } else if name == "previous" && index == 0 {
                        problems.push(format!(
                            "step `{id}`: the first step has no `{{{{previous}}}}`"
                        ));
                    } else if name == "event" && !matches!(self.trigger, Trigger::Event { .. }) {
                        problems.push(format!(
                            "step `{id}`: `{{{{event}}}}` needs an event trigger"
                        ));
                    }
                }
            }
            match step {
                Step::Agent {
                    agent: Some(agent), ..
                } if !known.agents.contains(agent) => {
                    problems.push(format!("step `{id}`: there is no agent called `{agent}`"));
                }
                Step::Notify {
                    href: Some(href), ..
                } if !href.starts_with('/') || href.starts_with("//") => {
                    problems.push(format!("step `{id}`: a notice leads to an address of this app, starting with a single `/`"));
                }
                _ => {}
            }
        }
    }
}

fn is_name(text: &str) -> bool {
    !text.is_empty()
        && text.len() <= 48
        && text.split('-').all(|word| {
            !word.is_empty()
                && word
                    .bytes()
                    .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit())
        })
}

/// The names between double braces in `text`.
pub fn placeholders(text: &str) -> Vec<&str> {
    let mut found = Vec::new();
    let mut rest = text;
    while let Some(start) = rest.find("{{") {
        let after = &rest[start + 2..];
        let Some(end) = after.find("}}") else { break };
        found.push(after[..end].trim());
        rest = &after[end + 2..];
    }
    found
}

/// Fills the double-brace names in `text` from `value`, which says what each one is (`None` leaves the text as it was, so a
/// name the run has no value for is visible instead of silently empty).
pub fn fill(text: &str, value: impl Fn(&str) -> Option<String>) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(start) = rest.find("{{") {
        out.push_str(&rest[..start]);
        let after = &rest[start + 2..];
        match after.find("}}") {
            Some(end) => {
                let name = after[..end].trim();
                match value(name) {
                    Some(filled) => out.push_str(&filled),
                    None => {
                        out.push_str("{{");
                        out.push_str(&after[..end]);
                        out.push_str("}}");
                    }
                }
                rest = &after[end + 2..];
            }
            None => {
                out.push_str(&rest[start..]);
                rest = "";
            }
        }
    }
    out.push_str(rest);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn known() -> Known {
        Known {
            agents: ["assistant".to_owned()].into(),
            events: ["thing.happened".to_owned()].into(),
        }
    }

    fn weekly() -> Workflow {
        Workflow {
            name: "weekly-review".into(),
            description: "A short summary every Monday".into(),
            trigger: Trigger::Schedule {
                rule: "0 8 * * mon".into(),
                zone: "Asia/Kolkata".into(),
            },
            steps: vec![
                Step::Agent {
                    id: "review".into(),
                    agent: Some("assistant".into()),
                    prompt: "Summarise the week for {{workflow}}.".into(),
                },
                Step::Notify {
                    id: "tell".into(),
                    title: "Weekly review".into(),
                    body: "{{previous}}".into(),
                    href: Some("/admin/assistant".into()),
                },
            ],
            missed: Missed::default(),
            overlap: Overlap::default(),
            limits: Limits::default(),
        }
    }

    #[test]
    fn a_complete_workflow_has_no_problems_and_survives_a_round_trip() {
        let workflow = weekly();

        let again: Workflow =
            serde_json::from_str(&serde_json::to_string(&workflow).expect("json")).expect("read");

        assert!(
            workflow.problems(&known()).is_empty(),
            "{:?}",
            workflow.problems(&known())
        );
        assert_eq!(again, workflow);
        assert_eq!(again.hash(), workflow.hash());
    }

    #[test]
    fn a_changed_workflow_has_another_hash() {
        let mut changed = weekly();
        changed.description.push('!');

        assert_ne!(changed.hash(), weekly().hash());
    }

    #[test]
    fn every_mistake_is_named_not_just_the_first() {
        let mut workflow = weekly();
        workflow.name = "Weekly Review".into();
        workflow.trigger = Trigger::Schedule {
            rule: "0 8 * *".into(),
            zone: "Mars/Olympus".into(),
        };
        workflow.steps = vec![Step::Notify {
            id: "tell".into(),
            title: "Hello".into(),
            body: "{{previous}} {{nonsense}}".into(),
            href: Some("//elsewhere.example".into()),
        }];

        let found = workflow.problems(&known());

        for expected in [
            "name",
            "five fields",
            "Mars/Olympus",
            "at least one agent",
            "no `{{previous}}`",
            "nonsense",
            "single `/`",
        ] {
            assert!(
                found.iter().any(|p| p.contains(expected)),
                "missing {expected}: {found:?}"
            );
        }
    }

    #[test]
    fn an_event_trigger_listens_only_for_events_the_app_records_and_unlocks_event() {
        let mut workflow = weekly();
        workflow.trigger = Trigger::Event {
            events: vec!["thing.happened".into(), "other.thing".into()],
        };
        workflow.steps[0] = Step::Agent {
            id: "review".into(),
            agent: None,
            prompt: "Look at {{event}}".into(),
        };

        let found = workflow.problems(&known());

        assert_eq!(found.len(), 1, "{found:?}");
        assert!(found[0].contains("other.thing"));
        let mut manual = weekly();
        manual.trigger = Trigger::Manual;
        manual.steps[0] = workflow.steps[0].clone();
        assert!(
            manual
                .problems(&known())
                .iter()
                .any(|p| p.contains("needs an event trigger"))
        );
    }

    #[test]
    fn an_unknown_agent_a_repeated_step_and_too_many_steps_are_refused() {
        let mut workflow = weekly();
        workflow.steps[0] = Step::Agent {
            id: "tell".into(),
            agent: Some("ghost".into()),
            prompt: "x".into(),
        };
        let found = workflow.problems(&known());
        assert!(
            found.iter().any(|p| p.contains("ghost"))
                && found.iter().any(|p| p.contains("used twice"))
        );

        let mut long = weekly();
        long.steps = (0..=MAX_STEPS)
            .map(|n| Step::Agent {
                id: format!("s{n}"),
                agent: None,
                prompt: "x".into(),
            })
            .collect();
        assert!(long.problems(&known()).iter().any(|p| p.contains("steps")));
    }

    #[test]
    fn unknown_fields_are_refused_when_a_definition_is_read() {
        let text =
            r#"{"name":"a","description":"b","trigger":{"kind":"manual"},"steps":[],"surprise":1}"#;

        assert!(serde_json::from_str::<Workflow>(text).is_err());
    }

    #[test]
    fn placeholders_are_filled_and_an_unknown_one_stays_visible() {
        let text = "Hello {{ workflow }}, {{previous}} and {{missing}} {{open";

        let filled = fill(text, |name| {
            (name == "workflow").then(|| "weekly".to_owned())
        });

        assert_eq!(filled, "Hello weekly, {{previous}} and {{missing}} {{open");
        assert_eq!(placeholders(text), ["workflow", "previous", "missing"]);
    }
}
