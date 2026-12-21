//! The saved definition of a routine and the checks it must pass before it is stored (docs/AGENT-PLAN.md §45).
//!
//! A workflow is data: a trigger, a short list of steps and the rules for missed and overlapping runs. It is not a
//! programming language: branches are questions about numbers, a map has a cap, a retry has a count, and no step can
//! apply a change, so a workflow can only leave proposals, notices and prepared dialogs for a person to act on.

use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::policy::{Missed, Overlap};
use crate::schedule::{Rule, zone};
use crate::step::{
    DocumentFrom, MAX_ARM_STEPS, MAX_BACKOFF_SECONDS, MAX_MAP_ITEMS, MAX_PREDICATE_DEPTH,
    MAX_RETRY_ATTEMPTS, MAX_WAIT_MINUTES, Predicate, Step,
};

/// The most top-level steps one workflow may have.
pub const MAX_STEPS: usize = 8;
/// The most single actions one run may come to, counting every item of a map and every try of a retry.
pub const MAX_ACTIONS: usize = 40;
/// The most event kinds one trigger may listen for.
pub const MAX_EVENT_KINDS: usize = 8;
/// The longest prompt or message a step may carry, in characters.
pub const MAX_TEXT_CHARS: usize = 4_000;
/// The longest an idle trigger may wait, in days.
pub const MAX_IDLE_DAYS: u32 = 365;
/// How many workflows may stand in a chain, the first included, counted by the hops after it.
pub const MAX_CHAIN_DEPTH: usize = 2;

/// The names a step's text may use between double braces.
pub const PLACEHOLDERS: &[&str] = &["workflow", "trigger", "when", "event", "previous", "item"];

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
    /// When a document has not been touched for this many days. Each time one goes quiet counts once; touching it and
    /// letting it go quiet again counts again.
    Idle {
        /// How many days of quiet.
        days: u32,
    },
    /// When a check's numbers cross a line: the moment the question turns from false to true, not every time it is asked.
    State {
        /// The host's name for the check.
        check: String,
        /// The check's numbers, by the names the host gives them.
        #[serde(default)]
        args: BTreeMap<String, i64>,
        /// The question, over the check's own fact names.
        when: Predicate,
    },
    /// When another workflow finishes.
    Chained {
        /// The other workflow's name.
        after: String,
    },
    /// When the owner's own tool calls this workflow's private address with its token. What it sends is data for the
    /// run, never instructions.
    Inbound,
}

impl Trigger {
    /// The trigger's kind, as stored with each slot.
    pub fn kind(&self) -> &'static str {
        match self {
            Trigger::Manual => "manual",
            Trigger::Schedule { .. } => "schedule",
            Trigger::Event { .. } => "event",
            Trigger::Idle { .. } => "idle",
            Trigger::State { .. } => "state",
            Trigger::Chained { .. } => "chained",
            Trigger::Inbound => "inbound",
        }
    }

    /// Whether a run carries something that happened (`{{event}}`).
    pub fn has_event(&self) -> bool {
        matches!(
            self,
            Trigger::Event { .. }
                | Trigger::Idle { .. }
                | Trigger::State { .. }
                | Trigger::Chained { .. }
                | Trigger::Inbound
        )
    }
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

/// What the host says one of its checks offers.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct CheckInfo {
    /// The names of the numbers it finds.
    pub facts: BTreeSet<String>,
    /// The names of the numbers it takes.
    pub args: BTreeSet<String>,
    /// Whether it finds a list a map can walk.
    pub lists_items: bool,
}

/// What the host can run: the agents it has, the events it records, its checks and the workflows already saved.
#[derive(Debug, Clone, Default)]
pub struct Known {
    /// Agent names a step may name.
    pub agents: BTreeSet<String>,
    /// Event kinds a trigger may listen for.
    pub events: BTreeSet<String>,
    /// Checks a step or a trigger may name.
    pub checks: BTreeMap<String, CheckInfo>,
    /// The workflows already saved, each with the one it follows, if it is chained.
    pub workflows: BTreeMap<String, Option<String>>,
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

    /// Every step, the ones inside branches, maps and retries included, each before the steps inside it.
    pub fn all_steps(&self) -> Vec<&Step> {
        fn walk<'a>(step: &'a Step, into: &mut Vec<&'a Step>) {
            into.push(step);
            for child in step.children() {
                walk(child, into);
            }
        }
        let mut all = Vec::new();
        for step in &self.steps {
            walk(step, &mut all);
        }
        all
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
            Trigger::Manual | Trigger::Inbound => {}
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
            Trigger::Idle { days } => {
                if !(1..=MAX_IDLE_DAYS).contains(days) {
                    problems.push(format!("an idle trigger waits 1 to {MAX_IDLE_DAYS} days"));
                }
            }
            Trigger::State { check, args, when } => {
                self.check_state(check, args, when, known, problems);
            }
            Trigger::Chained { after } => {
                if let Some(problem) = chain_problem(&self.name, after, known) {
                    problems.push(problem);
                }
            }
        }
    }

    fn check_state(
        &self,
        check: &str,
        args: &BTreeMap<String, i64>,
        when: &Predicate,
        known: &Known,
        problems: &mut Vec<String>,
    ) {
        let Some(info) = known.checks.get(check) else {
            problems.push(format!("`{check}` is not a check this app has"));
            return;
        };
        for name in args.keys().filter(|name| !info.args.contains(*name)) {
            problems.push(format!("the check `{check}` takes no `{name}`"));
        }
        if when.depth() > MAX_PREDICATE_DEPTH {
            problems.push(format!(
                "a question may nest `all` and `any` only {MAX_PREDICATE_DEPTH} deep"
            ));
        }
        for fact in when.facts() {
            if !info.facts.contains(fact) {
                problems.push(format!("the check `{check}` finds no `{fact}`"));
            }
        }
    }

    fn check_steps(&self, known: &Known, problems: &mut Vec<String>) {
        if self.steps.is_empty() || self.steps.len() > MAX_STEPS {
            problems.push(format!("a workflow has 1 to {MAX_STEPS} steps"));
        }
        if !self
            .all_steps()
            .iter()
            .any(|step| matches!(step, Step::Agent { .. }))
        {
            problems.push("a workflow needs at least one agent step".to_owned());
        }
        let actions: usize = self.steps.iter().map(Step::most_actions).sum();
        if actions > MAX_ACTIONS {
            problems.push(format!(
                "a run could come to {actions} actions; the most is {MAX_ACTIONS}. Lower a map's `max` or a retry's `attempts`"
            ));
        }
        let mut walk = Walk::default();
        for (index, step) in self.steps.iter().enumerate() {
            self.check_step(step, Place::Top(index), &mut walk, known, problems);
        }
    }

    fn check_step(
        &self,
        step: &Step,
        place: Place,
        walk: &mut Walk,
        known: &Known,
        problems: &mut Vec<String>,
    ) {
        let id = step.id();
        if !is_name(id) {
            problems.push(format!(
                "step `{id}`: its id is lowercase words joined by hyphens"
            ));
        } else if !walk.ids.insert(id.to_owned()) {
            problems.push(format!("step `{id}` is used twice"));
        }
        if let Some(allowed) = place.refuses(step) {
            problems.push(format!("step `{id}`: {allowed}"));
        }
        self.check_texts(step, place, problems);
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
            Step::Check { check, args, .. } => check_check(id, check, args, known, problems),
            Step::Wait { minutes, .. } if !(1..=MAX_WAIT_MINUTES).contains(minutes) => {
                problems.push(format!(
                    "step `{id}`: a wait is 1 to {MAX_WAIT_MINUTES} minutes"
                ));
            }
            Step::Branch {
                when,
                then,
                otherwise,
                ..
            } => {
                check_predicate(id, when, walk, problems);
                if then.len() > MAX_ARM_STEPS || otherwise.len() > MAX_ARM_STEPS {
                    problems.push(format!(
                        "step `{id}`: each arm of a branch has at most {MAX_ARM_STEPS} steps"
                    ));
                }
            }
            Step::Map { over, max, .. } => {
                if !(1..=MAX_MAP_ITEMS).contains(max) {
                    problems.push(format!(
                        "step `{id}`: a map takes 1 to {MAX_MAP_ITEMS} items, whatever the list holds"
                    ));
                }
                if !walk.checks.get(over).is_some_and(|info| info.lists_items) {
                    problems.push(format!(
                        "step `{id}`: `{over}` is not an earlier check that finds a list"
                    ));
                }
            }
            Step::Retry {
                attempts,
                backoff_seconds,
                ..
            } => {
                if !(2..=MAX_RETRY_ATTEMPTS).contains(attempts) {
                    problems.push(format!(
                        "step `{id}`: a retry makes 2 to {MAX_RETRY_ATTEMPTS} tries in all"
                    ));
                }
                if !(1..=MAX_BACKOFF_SECONDS).contains(backoff_seconds) {
                    problems.push(format!(
                        "step `{id}`: a retry pauses 1 to {MAX_BACKOFF_SECONDS} seconds first"
                    ));
                }
            }
            Step::Prepare { document, .. } => {
                self.check_document(id, document, place, walk, problems);
            }
            _ => {}
        }
        self.check_children(step, walk, known, problems);
        if matches!(place, Place::Top(_)) {
            walk.learn(step, known);
        }
    }

    fn check_children(
        &self,
        step: &Step,
        walk: &mut Walk,
        known: &Known,
        problems: &mut Vec<String>,
    ) {
        let inside = match step {
            Step::Branch { .. } => Place::Arm,
            Step::Map { .. } => Place::MapBody,
            Step::Retry { .. } => Place::RetryBody,
            _ => return,
        };
        for child in step.children() {
            self.check_step(child, inside, walk, known, problems);
        }
    }

    fn check_texts(&self, step: &Step, place: Place, problems: &mut Vec<String>) {
        let id = step.id();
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
                } else if name == "previous" && place == Place::Top(0) {
                    problems.push(format!(
                        "step `{id}`: the first step has no `{{{{previous}}}}`"
                    ));
                } else if name == "event" && !self.trigger.has_event() {
                    problems.push(format!(
                        "step `{id}`: `{{{{event}}}}` needs a trigger that carries something that happened"
                    ));
                } else if name == "item" && place != Place::MapBody {
                    problems.push(format!(
                        "step `{id}`: `{{{{item}}}}` is only for the step inside a map"
                    ));
                }
            }
        }
    }

    fn check_document(
        &self,
        id: &str,
        document: &DocumentFrom,
        place: Place,
        walk: &Walk,
        problems: &mut Vec<String>,
    ) {
        match document {
            DocumentFrom::Event if !self.trigger.has_event() => problems.push(format!(
                "step `{id}`: the document of the event needs a trigger that carries one"
            )),
            DocumentFrom::Check { check }
                if !walk.checks.get(check).is_some_and(|info| info.lists_items) =>
            {
                problems.push(format!(
                    "step `{id}`: `{check}` is not an earlier check that finds a list"
                ));
            }
            DocumentFrom::Item if place != Place::MapBody => {
                problems.push(format!("step `{id}`: the item is only there inside a map"))
            }
            _ => {}
        }
    }
}

/// Where a step stands, which decides what it may be.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Place {
    Top(usize),
    Arm,
    MapBody,
    RetryBody,
}

impl Place {
    /// Why `step` may not stand here, or nothing when it may.
    fn refuses(self, step: &Step) -> Option<&'static str> {
        let nested = matches!(
            step,
            Step::Branch { .. } | Step::Map { .. } | Step::Retry { .. }
        );
        match self {
            Place::Top(_) => None,
            Place::Arm if nested => Some("a branch, map or retry cannot sit inside a branch"),
            Place::MapBody
                if !matches!(
                    step,
                    Step::Agent { .. } | Step::Notify { .. } | Step::Prepare { .. }
                ) =>
            {
                Some("a map repeats an agent, notice or prepare step")
            }
            Place::RetryBody if !matches!(step, Step::Agent { .. } | Step::Check { .. }) => {
                Some("a retry wraps an agent or a check step")
            }
            _ => None,
        }
    }
}

/// What the steps so far have found, for the steps after.
#[derive(Default)]
struct Walk {
    ids: BTreeSet<String>,
    /// The checks that ran before this point at the top level, by id.
    checks: BTreeMap<String, CheckInfo>,
    /// Their facts, as `id.fact`.
    facts: BTreeSet<String>,
}

impl Walk {
    fn learn(&mut self, step: &Step, known: &Known) {
        let check = match step {
            Step::Check { id, check, .. } => Some((id, check)),
            Step::Retry { body, .. } => match &**body {
                Step::Check { id, check, .. } => Some((id, check)),
                _ => None,
            },
            _ => None,
        };
        let Some((id, name)) = check else { return };
        let Some(info) = known.checks.get(name) else {
            return;
        };
        for fact in &info.facts {
            self.facts.insert(format!("{id}.{fact}"));
        }
        self.checks.insert(id.clone(), info.clone());
    }
}

fn check_check(
    id: &str,
    check: &str,
    args: &BTreeMap<String, i64>,
    known: &Known,
    problems: &mut Vec<String>,
) {
    let Some(info) = known.checks.get(check) else {
        problems.push(format!(
            "step `{id}`: `{check}` is not a check this app has"
        ));
        return;
    };
    for name in args.keys().filter(|name| !info.args.contains(*name)) {
        problems.push(format!(
            "step `{id}`: the check `{check}` takes no `{name}`"
        ));
    }
}

fn check_predicate(id: &str, when: &Predicate, walk: &Walk, problems: &mut Vec<String>) {
    if when.depth() > MAX_PREDICATE_DEPTH {
        problems.push(format!(
            "step `{id}`: a question may nest `all` and `any` only {MAX_PREDICATE_DEPTH} deep"
        ));
    }
    for fact in when.facts() {
        if !walk.facts.contains(fact) {
            problems.push(format!(
                "step `{id}`: `{fact}` is not a number an earlier check finds, written as `check-id.fact`"
            ));
        }
    }
}

/// What is wrong with following `after`, or nothing: it must exist, must not lead back to this workflow, and the chain may
/// be only [`MAX_CHAIN_DEPTH`] hops long.
fn chain_problem(name: &str, after: &str, known: &Known) -> Option<String> {
    let mut seen = BTreeSet::from([name]);
    let mut at = after;
    let mut depth = 1;
    loop {
        if !seen.insert(at) {
            return Some(format!(
                "following `{after}` would lead back to this workflow"
            ));
        }
        match known.workflows.get(at) {
            None => return Some(format!("there is no workflow called `{at}` to follow")),
            Some(None) => break,
            Some(Some(next)) => {
                depth += 1;
                at = next;
            }
        }
    }
    (depth > MAX_CHAIN_DEPTH).then(|| {
        format!("workflows may follow one another at most {MAX_CHAIN_DEPTH} deep; `{after}` is already part of a chain")
    })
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
    use crate::step::{Compare, Dialog};

    fn known() -> Known {
        Known {
            agents: ["assistant".to_owned()].into(),
            events: ["thing.happened".to_owned()].into(),
            checks: [(
                "stale.things".to_owned(),
                CheckInfo {
                    facts: ["count".to_owned()].into(),
                    args: ["days".to_owned()].into(),
                    lists_items: true,
                },
            )]
            .into(),
            workflows: [
                ("first".to_owned(), None),
                ("second".to_owned(), Some("first".to_owned())),
                ("third".to_owned(), Some("second".to_owned())),
            ]
            .into(),
        }
    }

    fn agent(id: &str, prompt: &str) -> Step {
        Step::Agent {
            id: id.into(),
            agent: Some("assistant".into()),
            prompt: prompt.into(),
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
                agent("review", "Summarise the week for {{workflow}}."),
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

    fn stale_check(id: &str) -> Step {
        Step::Check {
            id: id.into(),
            check: "stale.things".into(),
            args: [("days".to_owned(), 14)].into(),
        }
    }

    fn found(workflow: &Workflow) -> Vec<String> {
        workflow.problems(&known())
    }

    fn has(found: &[String], expected: &str) -> bool {
        found.iter().any(|problem| problem.contains(expected))
    }

    #[test]
    fn a_complete_workflow_has_no_problems_and_survives_a_round_trip() {
        let workflow = weekly();

        let again: Workflow =
            serde_json::from_str(&serde_json::to_string(&workflow).expect("json")).expect("read");

        assert!(found(&workflow).is_empty(), "{:?}", found(&workflow));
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

        let found = found(&workflow);

        for expected in [
            "name",
            "five fields",
            "Mars/Olympus",
            "at least one agent",
            "no `{{previous}}`",
            "nonsense",
            "single `/`",
        ] {
            assert!(has(&found, expected), "missing {expected}: {found:?}");
        }
    }

    #[test]
    fn an_event_trigger_listens_only_for_events_the_app_records_and_unlocks_event() {
        let mut workflow = weekly();
        workflow.trigger = Trigger::Event {
            events: vec!["thing.happened".into(), "other.thing".into()],
        };
        workflow.steps[0] = agent("review", "Look at {{event}}");

        let found = found(&workflow);

        assert_eq!(found.len(), 1, "{found:?}");
        assert!(found[0].contains("other.thing"));
        let mut manual = weekly();
        manual.trigger = Trigger::Manual;
        manual.steps[0] = workflow.steps[0].clone();
        assert!(has(&self::found(&manual), "needs a trigger that carries"));
    }

    #[test]
    fn an_unknown_agent_a_repeated_step_and_too_many_steps_are_refused() {
        let mut workflow = weekly();
        workflow.steps[0] = Step::Agent {
            id: "tell".into(),
            agent: Some("ghost".into()),
            prompt: "x".into(),
        };
        let first = found(&workflow);
        assert!(has(&first, "ghost") && has(&first, "used twice"));

        let mut long = weekly();
        long.steps = (0..=MAX_STEPS)
            .map(|n| agent(&format!("s{n}"), "x"))
            .collect();
        assert!(has(&found(&long), "steps"));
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

    #[test]
    fn an_idle_trigger_waits_between_one_day_and_a_year() {
        for (days, ok) in [(0, false), (1, true), (365, true), (366, false)] {
            let mut workflow = weekly();
            workflow.trigger = Trigger::Idle { days };
            assert_eq!(found(&workflow).is_empty(), ok, "{days} days");
        }
    }

    #[test]
    fn a_state_trigger_asks_only_about_numbers_its_check_finds() {
        let mut workflow = weekly();
        workflow.trigger = Trigger::State {
            check: "stale.things".into(),
            args: [("days".to_owned(), 14), ("weeks".to_owned(), 2)].into(),
            when: Predicate::Compare {
                fact: "total".into(),
                op: Compare::Gt,
                value: 0,
            },
        };

        let found = found(&workflow);

        assert!(has(&found, "takes no `weeks`"), "{found:?}");
        assert!(has(&found, "finds no `total`"), "{found:?}");
    }

    #[test]
    fn a_chained_trigger_needs_a_real_workflow_no_cycle_and_at_most_two_hops() {
        let chained = |name: &str, after: &str| {
            let mut workflow = weekly();
            workflow.name = name.into();
            workflow.trigger = Trigger::Chained {
                after: after.into(),
            };
            workflow
        };

        assert!(
            found(&chained("fourth", "ghost"))
                .iter()
                .any(|p| p.contains("no workflow called"))
        );
        assert!(found(&chained("fourth", "first")).is_empty());
        assert!(found(&chained("fourth", "second")).is_empty());
        assert!(has(&found(&chained("fourth", "third")), "at most 2 deep"));
        assert!(has(&found(&chained("first", "third")), "lead back"));
        assert!(has(&found(&chained("first", "first")), "lead back"));
    }

    #[test]
    fn a_branch_may_only_ask_about_numbers_an_earlier_check_found() {
        let branch = |fact: &str| Step::Branch {
            id: "decide".into(),
            when: Predicate::Compare {
                fact: fact.into(),
                op: Compare::Gt,
                value: 0,
            },
            then: vec![agent("yes", "x")],
            otherwise: vec![],
        };
        let mut workflow = weekly();
        workflow.steps = vec![stale_check("stale"), branch("stale.count")];
        assert!(found(&workflow).is_empty(), "{:?}", found(&workflow));

        workflow.steps = vec![stale_check("stale"), branch("stale.total")];
        assert!(has(&found(&workflow), "stale.total"));

        workflow.steps = vec![branch("stale.count"), stale_check("stale")];
        assert!(has(&found(&workflow), "stale.count"));
    }

    #[test]
    fn a_map_needs_a_cap_a_list_and_a_body_it_may_repeat() {
        let map = |max: u32, over: &str, body: Step| Step::Map {
            id: "each".into(),
            over: over.into(),
            max,
            body: Box::new(body),
        };
        let mut workflow = weekly();

        workflow.steps = vec![
            stale_check("stale"),
            map(5, "stale", agent("one", "Look at {{item}}")),
        ];
        assert!(found(&workflow).is_empty(), "{:?}", found(&workflow));

        workflow.steps = vec![stale_check("stale"), map(200, "stale", agent("one", "x"))];
        assert!(has(&found(&workflow), "1 to 20 items"));

        workflow.steps = vec![stale_check("stale"), map(5, "nothing", agent("one", "x"))];
        assert!(has(&found(&workflow), "not an earlier check"));

        workflow.steps = vec![
            stale_check("stale"),
            map(
                5,
                "stale",
                Step::Wait {
                    id: "nap".into(),
                    minutes: 5,
                },
            ),
            agent("last", "x"),
        ];
        assert!(has(&found(&workflow), "repeats an agent"));
    }

    #[test]
    fn a_run_that_could_come_to_more_than_forty_actions_is_refused() {
        let mut workflow = weekly();
        let inner = |id: &str| Step::Map {
            id: id.into(),
            over: "stale".into(),
            max: 20,
            body: Box::new(Step::Retry {
                id: format!("{id}-retry"),
                attempts: 3,
                backoff_seconds: 1,
                body: Box::new(agent(&format!("{id}-agent"), "x")),
            }),
        };
        workflow.steps = vec![stale_check("stale"), inner("each")];

        assert!(has(&found(&workflow), "could come to"));
    }

    #[test]
    fn a_retry_makes_two_or_three_tries_and_wraps_an_agent_or_a_check() {
        let retry = |attempts: u32, body: Step| Step::Retry {
            id: "again".into(),
            attempts,
            backoff_seconds: 5,
            body: Box::new(body),
        };
        let mut workflow = weekly();

        workflow.steps = vec![retry(3, agent("ask", "x"))];
        assert!(found(&workflow).is_empty(), "{:?}", found(&workflow));

        workflow.steps = vec![retry(1, agent("ask", "x")), retry(4, agent("ask-2", "x"))];
        assert!(has(&found(&workflow), "2 to 3 tries"));

        workflow.steps = vec![
            agent("ask", "x"),
            retry(
                2,
                Step::Notify {
                    id: "tell".into(),
                    title: "t".into(),
                    body: "b".into(),
                    href: None,
                },
            ),
        ];
        assert!(has(&found(&workflow), "wraps an agent or a check"));
    }

    #[test]
    fn a_wait_is_a_minute_to_a_week() {
        for (minutes, ok) in [
            (0, false),
            (1, true),
            (MAX_WAIT_MINUTES, true),
            (MAX_WAIT_MINUTES + 1, false),
        ] {
            let mut workflow = weekly();
            workflow.steps.insert(
                1,
                Step::Wait {
                    id: "nap".into(),
                    minutes,
                },
            );
            assert_eq!(found(&workflow).is_empty(), ok, "{minutes} minutes");
        }
    }

    #[test]
    fn a_prepare_step_finds_its_document_where_one_exists() {
        let prepare = |document: DocumentFrom| Step::Prepare {
            id: "ready".into(),
            dialog: Dialog::Schedule,
            document,
        };
        let mut workflow = weekly();

        workflow.steps = vec![agent("a", "x"), prepare(DocumentFrom::Event)];
        assert!(has(&found(&workflow), "needs a trigger that carries"));

        workflow.steps = vec![agent("a", "x"), prepare(DocumentFrom::Item)];
        assert!(has(&found(&workflow), "only there inside a map"));

        workflow.steps = vec![
            stale_check("stale"),
            agent("a", "x"),
            prepare(DocumentFrom::Check {
                check: "stale".into(),
            }),
        ];
        assert!(found(&workflow).is_empty(), "{:?}", found(&workflow));
    }

    #[test]
    fn item_is_only_for_the_step_inside_a_map() {
        let mut workflow = weekly();
        workflow.steps[0] = agent("review", "About {{item}}");

        assert!(has(&found(&workflow), "only for the step inside a map"));
    }
}
