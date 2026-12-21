//! What changed between two versions of a workflow (docs/AGENT-PLAN.md §45, "Version history and diff"), as short lines a
//! person can read: the trigger, the limits, and each step by its id.

use std::collections::BTreeMap;

use serde::Serialize;
use serde_json::{Map, Value};

use crate::{Step, Trigger, Workflow};

/// The longest a before or after text is shown, in characters.
const SHOWN_CHARS: usize = 160;

/// One difference between two versions.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "change", rename_all = "snake_case")]
pub enum Change {
    /// Something is in the later version only.
    Added {
        /// What it is, as `step check-stale`.
        what: String,
        /// What it holds, in a few words.
        after: String,
    },
    /// Something was in the earlier version only.
    Removed {
        /// What it was.
        what: String,
        /// What it held, in a few words.
        before: String,
    },
    /// Something is in both and differs.
    Changed {
        /// What it is, as `step summarise prompt`.
        what: String,
        /// How it was.
        before: String,
        /// How it is.
        after: String,
    },
}

/// Every difference between `before` and `after`, the one a reader looks for first (the trigger) at the top, then the
/// limits and policies, then the steps in the order of the later version with the removed ones after them.
pub fn diff(before: &Workflow, after: &Workflow) -> Vec<Change> {
    let mut changes = Vec::new();
    differ(
        &mut changes,
        "description",
        &before.description,
        &after.description,
    );
    differ(
        &mut changes,
        "trigger",
        &trigger_words(&before.trigger),
        &trigger_words(&after.trigger),
    );
    differ(
        &mut changes,
        "missed runs",
        &word_of(&before.missed),
        &word_of(&after.missed),
    );
    differ(
        &mut changes,
        "overlap",
        &word_of(&before.overlap),
        &word_of(&after.overlap),
    );
    differ(
        &mut changes,
        "limit per run",
        &micros_words(before.limits.cost_micros_per_run),
        &micros_words(after.limits.cost_micros_per_run),
    );
    differ(
        &mut changes,
        "limit per month",
        &micros_words(before.limits.cost_micros_per_month),
        &micros_words(after.limits.cost_micros_per_month),
    );
    steps(&mut changes, before, after);
    changes
}

fn differ(changes: &mut Vec<Change>, what: &str, before: &str, after: &str) {
    if before != after {
        changes.push(Change::Changed {
            what: what.to_owned(),
            before: shown(before),
            after: shown(after),
        });
    }
}

fn steps(changes: &mut Vec<Change>, before: &Workflow, after: &Workflow) {
    let was: BTreeMap<&str, &Step> = before
        .all_steps()
        .into_iter()
        .map(|s| (s.id(), s))
        .collect();
    let now: BTreeMap<&str, &Step> = after.all_steps().into_iter().map(|s| (s.id(), s)).collect();
    for step in after.all_steps() {
        let id = step.id();
        match was.get(id) {
            None => changes.push(Change::Added {
                what: format!("{} step `{id}`", step.kind()),
                after: shown(&summary(step)),
            }),
            Some(old) if old.kind() != step.kind() => changes.push(Change::Changed {
                what: format!("step `{id}`"),
                before: old.kind().to_owned(),
                after: step.kind().to_owned(),
            }),
            Some(old) => fields(changes, id, old, step),
        }
    }
    for step in before.all_steps() {
        if !now.contains_key(step.id()) {
            changes.push(Change::Removed {
                what: format!("{} step `{}`", step.kind(), step.id()),
                before: shown(&summary(step)),
            });
        }
    }
}

/// What differs in one step's own fields. The steps inside a branch, map or retry are compared under their own ids, so
/// here they only show as the list of ids an arm holds.
fn fields(changes: &mut Vec<Change>, id: &str, before: &Step, after: &Step) {
    let (old, new) = (own_fields(before), own_fields(after));
    let mut names: Vec<&String> = old.keys().chain(new.keys()).collect();
    names.sort();
    names.dedup();
    for name in names {
        let (was, now) = (old.get(name), new.get(name));
        if was != now {
            changes.push(Change::Changed {
                what: format!("step `{id}` {}", name.replace('_', " ")),
                before: shown(&value_words(was)),
                after: shown(&value_words(now)),
            });
        }
    }
}

fn own_fields(step: &Step) -> Map<String, Value> {
    let Ok(Value::Object(mut fields)) = serde_json::to_value(step) else {
        return Map::new();
    };
    fields.remove("kind");
    fields.remove("id");
    for nested in ["then", "otherwise", "body"] {
        if let Some(inside) = fields.remove(nested) {
            let ids = match inside {
                Value::Array(steps) => steps.iter().filter_map(step_id).collect::<Vec<_>>(),
                single => step_id(&single).into_iter().collect(),
            };
            fields.insert(nested.to_owned(), Value::String(ids.join(", ")));
        }
    }
    fields
}

fn step_id(step: &Value) -> Option<String> {
    step.get("id").and_then(Value::as_str).map(str::to_owned)
}

fn summary(step: &Step) -> String {
    match step {
        Step::Agent { prompt, .. } => prompt.clone(),
        Step::Notify { title, .. } => title.clone(),
        Step::Check { check, .. } => check.clone(),
        Step::Wait { minutes, .. } => format!("{minutes} minutes"),
        Step::Branch { when, .. } => when.words(),
        Step::Map { over, max, .. } => format!("each item of {over}, at most {max}"),
        Step::Retry { attempts, .. } => format!("up to {attempts} tries"),
        Step::Prepare { dialog, .. } => format!("{dialog:?} dialog").to_lowercase(),
    }
}

fn value_words(value: Option<&Value>) -> String {
    match value {
        None | Some(Value::Null) => "nothing".to_owned(),
        Some(Value::String(text)) if text.is_empty() => "nothing".to_owned(),
        Some(Value::String(text)) => text.clone(),
        Some(other) => other.to_string(),
    }
}

fn word_of(value: &impl Serialize) -> String {
    match serde_json::to_value(value) {
        Ok(Value::String(word)) => word.replace('_', " "),
        _ => String::new(),
    }
}

fn micros_words(micros: Option<u64>) -> String {
    micros.map_or_else(
        || "none".to_owned(),
        |micros| format!("${:.2}", micros as f64 / 1_000_000.0),
    )
}

/// The trigger in a few words, for a version's line and for the change between two.
pub fn trigger_words(trigger: &Trigger) -> String {
    match trigger {
        Trigger::Manual => "when you press Run".to_owned(),
        Trigger::Schedule { rule, zone } => format!("schedule `{rule}` in {zone}"),
        Trigger::Event { events } => format!("events {}", events.join(", ")),
        Trigger::Idle { days } => format!("a draft quiet for {days} days"),
        Trigger::State { check, when, .. } => format!("{check}: {}", when.words()),
        Trigger::Chained { after } => format!("after {after}"),
        Trigger::Inbound => "a call from your own tool".to_owned(),
    }
}

fn shown(text: &str) -> String {
    let mut chars = text.chars();
    let head: String = chars.by_ref().take(SHOWN_CHARS).collect();
    if chars.next().is_some() {
        format!("{head}…")
    } else {
        head
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{Limits, Missed, Overlap};

    fn base() -> Workflow {
        Workflow {
            name: "weekly".into(),
            description: "A weekly look".into(),
            trigger: Trigger::Schedule {
                rule: "0 8 * * mon".into(),
                zone: "Asia/Kolkata".into(),
            },
            steps: vec![
                Step::Agent {
                    id: "look".into(),
                    agent: None,
                    prompt: "Look at the week".into(),
                },
                Step::Notify {
                    id: "tell".into(),
                    title: "Done".into(),
                    body: "{{previous}}".into(),
                    href: None,
                },
            ],
            missed: Missed::default(),
            overlap: Overlap::default(),
            limits: Limits::default(),
        }
    }

    #[test]
    fn the_same_workflow_has_no_changes() {
        assert!(diff(&base(), &base()).is_empty());
    }

    #[test]
    fn a_new_time_a_new_limit_and_an_edited_prompt_each_show_once() {
        let mut later = base();
        later.trigger = Trigger::Schedule {
            rule: "0 9 * * tue".into(),
            zone: "Asia/Kolkata".into(),
        };
        later.limits.cost_micros_per_run = Some(400_000);
        if let Step::Agent { prompt, .. } = &mut later.steps[0] {
            *prompt = "Look at the month".into();
        }

        let changes = diff(&base(), &later);

        assert_eq!(changes.len(), 3);
        assert!(matches!(&changes[0], Change::Changed { what, after, .. }
            if what == "trigger" && after.contains("0 9 * * tue")));
        assert!(
            matches!(&changes[1], Change::Changed { what, before, after }
            if what == "limit per run" && before == "none" && after == "$0.40")
        );
        assert!(
            matches!(&changes[2], Change::Changed { what, before, after }
            if what == "step `look` prompt" && before == "Look at the week" && after == "Look at the month")
        );
    }

    #[test]
    fn steps_added_and_removed_are_named_by_id_and_a_step_that_changed_kind_says_so() {
        let mut later = base();
        later.steps.remove(1);
        later.steps.push(Step::Wait {
            id: "pause".into(),
            minutes: 30,
        });
        later.steps[0] = Step::Notify {
            id: "look".into(),
            title: "Hi".into(),
            body: "There".into(),
            href: None,
        };

        let changes = diff(&base(), &later);

        assert!(changes.contains(&Change::Added {
            what: "wait step `pause`".into(),
            after: "30 minutes".into(),
        }));
        assert!(changes.contains(&Change::Removed {
            what: "notify step `tell`".into(),
            before: "Done".into(),
        }));
        assert!(changes.contains(&Change::Changed {
            what: "step `look`".into(),
            before: "agent".into(),
            after: "notify".into(),
        }));
    }

    #[test]
    fn a_long_text_is_cut_for_showing() {
        let mut later = base();
        later.description = "x".repeat(500);

        let changes = diff(&base(), &later);

        assert!(
            matches!(changes.first(), Some(Change::Changed { after, .. })
            if after.chars().count() == SHOWN_CHARS + 1 && after.ends_with('…'))
        );
    }
}
