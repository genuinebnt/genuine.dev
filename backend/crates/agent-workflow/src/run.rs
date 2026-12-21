//! The next-step reducer: where a run is, what it does next, and what each result changes (docs/AGENT-PLAN.md §45).
//!
//! A run is a [`Progress`] that the host keeps and this module moves. The host asks [`Workflow::next`] what to do, does it,
//! and reports the result to [`Workflow::advance`]. Because the position is plain data, a run that sleeps in a `wait`
//! step is stored as JSON and picked up again by any server, and a dry run drives the same code with recorded answers.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::definition::{Workflow, fill};
use crate::step::{MAX_BACKOFF_SECONDS, Step};

/// What a check found out.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct CheckResult {
    /// One or two lines saying what it found; this is `{{previous}}` for the next step.
    pub summary: String,
    /// Numbers a branch can test, by the check's own names.
    pub facts: BTreeMap<String, i64>,
    /// A list a map can walk (for example the names of the documents it found).
    pub items: Vec<String>,
}

/// Where a run is and what it has learned so far.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Progress {
    /// The top-level step it is on.
    pub at: usize,
    /// The step inside a branch's arm, or the item of a map, it is on.
    pub inner: usize,
    /// Which arm of the branch it is on, once the branch has decided.
    pub arm: Option<bool>,
    /// How many times the step inside a retry has been tried already.
    pub attempt: u32,
    /// What the last step said: the next step's `{{previous}}`.
    pub previous: String,
    /// The numbers checks found, as `check-id.fact`.
    pub facts: BTreeMap<String, i64>,
    /// The lists checks found, by check id.
    pub items: BTreeMap<String, Vec<String>>,
    /// The answers of the map step that is going, one per item so far.
    pub collected: Vec<String>,
}

impl Progress {
    fn leave_step(&mut self) {
        self.at += 1;
        self.inner = 0;
        self.arm = None;
        self.attempt = 0;
        self.collected.clear();
    }
}

/// One thing for the host to do.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Atom<'a> {
    /// A step that does a single thing: never a branch, map or retry.
    pub step: &'a Step,
    /// The item a map is on.
    pub item: Option<String>,
    /// Which try this is, starting at 0.
    pub attempt: u32,
}

/// What a run does next.
#[derive(Debug, PartialEq, Eq)]
pub enum Next<'a> {
    /// Do this, then report the result with [`Workflow::advance`].
    Run(Atom<'a>),
    /// A branch decided. Nothing to do: call `next` again.
    Decided {
        /// The branch.
        id: &'a str,
        /// Whether its `then` arm was taken.
        taken: bool,
    },
    /// Every step is done.
    Finished,
}

/// What came of one atom.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Outcome {
    /// An agent answered. An empty answer means it stopped to wait for the owner.
    Answered(String),
    /// A check found this.
    Checked(CheckResult),
    /// A notice, a prepared dialog or a sleep is done.
    Done,
    /// It failed. `transient` says a second try may mend it.
    Failed {
        /// Whether trying again may help (a busy or failing provider) as opposed to a stop that would repeat.
        transient: bool,
        /// What went wrong, in words for the owner.
        message: String,
    },
}

/// What to do after an outcome.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Advance {
    /// Go on with [`Workflow::next`].
    Continue,
    /// Try the same atom again after this many seconds.
    Retry {
        /// The pause.
        after_seconds: u32,
    },
    /// The run fails with this message.
    Failed(String),
}

/// A definition or a result that cannot be followed. A saved definition passed [`Workflow::problems`], so this means the
/// host fed the reducer something wrong or an old definition no longer reads.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum Fault {
    /// A branch looked at a number no check had found.
    #[error("the workflow asks about `{0}`, which no earlier check found")]
    MissingFact(String),
    /// The outcome does not belong to the step it was reported for.
    #[error("a result was reported that does not belong to step `{0}`")]
    Mismatch(String),
    /// A step is where it may not be, or the run is past the end.
    #[error("the workflow has a step in a place it may not be: {0}")]
    Malformed(String),
}

/// How the host's values fill `{{names}}` in a step's text.
#[derive(Debug, Clone)]
pub struct Context {
    /// The workflow's name.
    pub workflow: String,
    /// What started this run, in words.
    pub trigger: String,
    /// When the run was due, as text.
    pub when: String,
    /// The event that started it, as text, when there was one.
    pub event: Option<String>,
}

impl Context {
    /// Fills `text`. `previous` and `item` are the run's own; a name with no value stays visible in the text.
    pub fn fill(&self, text: &str, previous: &str, item: Option<&str>) -> String {
        fill(text, |name| match name {
            "workflow" => Some(self.workflow.clone()),
            "trigger" => Some(self.trigger.clone()),
            "when" => Some(self.when.clone()),
            "event" => self.event.clone(),
            "previous" => Some(previous.to_owned()),
            "item" => item.map(str::to_owned),
            _ => None,
        })
    }
}

/// The name a check's fact has in a branch.
pub fn fact_name(check_id: &str, fact: &str) -> String {
    format!("{check_id}.{fact}")
}

impl Workflow {
    /// What `progress` does next. A branch that has not decided yet decides here (and says so).
    pub fn next<'a>(&'a self, progress: &mut Progress) -> Result<Next<'a>, Fault> {
        loop {
            let Some(step) = self.steps.get(progress.at) else {
                return Ok(Next::Finished);
            };
            match step {
                Step::Branch {
                    id,
                    when,
                    then,
                    otherwise,
                } => {
                    let Some(taken) = progress.arm else {
                        let taken = when.holds(&progress.facts).map_err(Fault::MissingFact)?;
                        progress.arm = Some(taken);
                        progress.inner = 0;
                        return Ok(Next::Decided { id, taken });
                    };
                    let arm = if taken { then } else { otherwise };
                    match arm.get(progress.inner) {
                        Some(inner) => return Ok(atom(inner, None, 0)),
                        None => progress.leave_step(),
                    }
                }
                Step::Map {
                    over, max, body, ..
                } => {
                    let items = progress.items.get(over).map_or(&[][..], Vec::as_slice);
                    let count = items.len().min(*max as usize);
                    if let Some(item) = items.get(progress.inner).filter(|_| progress.inner < count)
                    {
                        return Ok(atom(body, Some(item.clone()), 0));
                    }
                    if count > 0 {
                        progress.previous = progress.collected.join("\n\n");
                    }
                    progress.leave_step();
                }
                Step::Retry { body, .. } => return Ok(atom(body, None, progress.attempt)),
                leaf => return Ok(atom(leaf, None, 0)),
            }
        }
    }

    /// Records what came of the atom `next` last returned, and says what to do about it.
    pub fn advance(&self, progress: &mut Progress, outcome: Outcome) -> Result<Advance, Fault> {
        let container = self
            .steps
            .get(progress.at)
            .ok_or_else(|| Fault::Malformed("the run is past the last step".into()))?;
        let leaf = self.current_leaf(container, progress)?;
        let in_map = matches!(container, Step::Map { .. });
        match outcome {
            Outcome::Failed { transient, message } => {
                Ok(retry_or_fail(container, progress, transient, message))
            }
            outcome => {
                apply(leaf, outcome, progress, in_map)?;
                match container {
                    Step::Branch { .. } | Step::Map { .. } => progress.inner += 1,
                    _ => progress.leave_step(),
                }
                Ok(Advance::Continue)
            }
        }
    }

    fn current_leaf<'a>(
        &'a self,
        container: &'a Step,
        progress: &Progress,
    ) -> Result<&'a Step, Fault> {
        match container {
            Step::Branch {
                then, otherwise, ..
            } => {
                let arm = if progress.arm == Some(true) {
                    then
                } else {
                    otherwise
                };
                arm.get(progress.inner)
                    .ok_or_else(|| Fault::Malformed("the branch has no such step".into()))
            }
            Step::Map { body, .. } | Step::Retry { body, .. } => Ok(body),
            leaf => Ok(leaf),
        }
    }
}

fn atom(step: &Step, item: Option<String>, attempt: u32) -> Next<'_> {
    Next::Run(Atom {
        step,
        item,
        attempt,
    })
}

fn retry_or_fail(
    container: &Step,
    progress: &mut Progress,
    transient: bool,
    message: String,
) -> Advance {
    let Step::Retry {
        attempts,
        backoff_seconds,
        ..
    } = container
    else {
        return Advance::Failed(message);
    };
    if !transient || progress.attempt + 1 >= *attempts {
        return Advance::Failed(message);
    }
    let after_seconds = backoff_seconds
        .saturating_mul(1u32 << progress.attempt.min(8))
        .min(MAX_BACKOFF_SECONDS);
    progress.attempt += 1;
    Advance::Retry { after_seconds }
}

fn apply(
    leaf: &Step,
    outcome: Outcome,
    progress: &mut Progress,
    in_map: bool,
) -> Result<(), Fault> {
    match (leaf, outcome) {
        (Step::Agent { .. }, Outcome::Answered(answer)) => {
            if in_map {
                progress.collected.push(answer);
            } else {
                progress.previous = answer;
            }
        }
        (Step::Check { id, .. }, Outcome::Checked(result)) => {
            for (name, value) in result.facts {
                progress.facts.insert(fact_name(id, &name), value);
            }
            progress.items.insert(id.clone(), result.items);
            progress.previous = result.summary;
        }
        (Step::Notify { .. } | Step::Prepare { .. } | Step::Wait { .. }, Outcome::Done) => {}
        (step, _) => return Err(Fault::Mismatch(step.id().to_owned())),
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::definition::{Limits, Trigger};
    use crate::policy::{Missed, Overlap};
    use crate::step::{Compare, Predicate};

    fn agent(id: &str) -> Step {
        Step::Agent {
            id: id.into(),
            agent: None,
            prompt: "p".into(),
        }
    }

    fn notify(id: &str) -> Step {
        Step::Notify {
            id: id.into(),
            title: "t".into(),
            body: "b".into(),
            href: None,
        }
    }

    fn check(id: &str) -> Step {
        Step::Check {
            id: id.into(),
            check: "x".into(),
            args: BTreeMap::new(),
        }
    }

    fn workflow(steps: Vec<Step>) -> Workflow {
        Workflow {
            name: "w".into(),
            description: "d".into(),
            trigger: Trigger::Manual,
            steps,
            missed: Missed::default(),
            overlap: Overlap::default(),
            limits: Limits::default(),
        }
    }

    fn found(count: i64, items: &[&str]) -> CheckResult {
        CheckResult {
            summary: format!("{count} found"),
            facts: [("count".to_owned(), count)].into(),
            items: items.iter().map(|item| (*item).to_owned()).collect(),
        }
    }

    /// Runs to the end with `answer` for every agent and `result` for every check; lists the ids that ran.
    fn run_all(workflow: &Workflow, result: &CheckResult) -> Vec<String> {
        let mut progress = Progress::default();
        let mut ran = Vec::new();
        for _ in 0..100 {
            match workflow.next(&mut progress).expect("next") {
                Next::Finished => return ran,
                Next::Decided { id, taken } => ran.push(format!("{id}={taken}")),
                Next::Run(atom) => {
                    let id = atom.step.id().to_owned();
                    ran.push(match &atom.item {
                        Some(item) => format!("{id}:{item}"),
                        None => id,
                    });
                    let outcome = match atom.step {
                        Step::Agent { id, .. } => Outcome::Answered(format!("answer-{id}")),
                        Step::Check { .. } => Outcome::Checked(result.clone()),
                        _ => Outcome::Done,
                    };
                    workflow.advance(&mut progress, outcome).expect("advance");
                }
            }
        }
        panic!("did not finish: {ran:?}");
    }

    #[test]
    fn plain_steps_run_in_order_and_each_answer_is_the_next_previous() {
        let workflow = workflow(vec![agent("a"), notify("n")]);
        let mut progress = Progress::default();

        workflow.next(&mut progress).expect("first");
        workflow
            .advance(&mut progress, Outcome::Answered("hello".into()))
            .expect("advance");

        assert_eq!(progress.previous, "hello");
        assert!(matches!(workflow.next(&mut progress), Ok(Next::Run(a)) if a.step.id() == "n"));
    }

    #[test]
    fn a_branch_takes_the_arm_its_facts_choose_and_skips_the_other() {
        let branch = Step::Branch {
            id: "b".into(),
            when: Predicate::Compare {
                fact: "c.count".into(),
                op: Compare::Gt,
                value: 0,
            },
            then: vec![agent("yes"), notify("said")],
            otherwise: vec![notify("none")],
        };
        let workflow = workflow(vec![check("c"), branch, notify("last")]);

        assert_eq!(
            run_all(&workflow, &found(2, &[])),
            ["c", "b=true", "yes", "said", "last"]
        );
        assert_eq!(
            run_all(&workflow, &found(0, &[])),
            ["c", "b=false", "none", "last"]
        );
    }

    #[test]
    fn a_branch_over_a_fact_no_check_found_is_a_fault_not_a_guess() {
        let branch = Step::Branch {
            id: "b".into(),
            when: Predicate::Compare {
                fact: "ghost.count".into(),
                op: Compare::Gt,
                value: 0,
            },
            then: vec![],
            otherwise: vec![],
        };

        let workflow = workflow(vec![branch]);

        let result = workflow.next(&mut Progress::default());

        assert_eq!(result, Err(Fault::MissingFact("ghost.count".into())));
    }

    #[test]
    fn a_map_walks_at_most_max_items_and_hands_on_every_answer() {
        let map = Step::Map {
            id: "m".into(),
            over: "c".into(),
            max: 2,
            body: Box::new(agent("each")),
        };
        let workflow = workflow(vec![check("c"), map, notify("end")]);
        let mut progress = Progress::default();
        let mut previous_at_end = String::new();

        for _ in 0..20 {
            match workflow.next(&mut progress).expect("next") {
                Next::Finished => break,
                Next::Decided { .. } => {}
                Next::Run(atom) => {
                    let outcome = match atom.step {
                        Step::Check { .. } => Outcome::Checked(found(3, &["a", "b", "c"])),
                        Step::Agent { .. } => {
                            Outcome::Answered(format!("saw {}", atom.item.expect("an item")))
                        }
                        _ => {
                            previous_at_end = progress.previous.clone();
                            Outcome::Done
                        }
                    };
                    workflow.advance(&mut progress, outcome).expect("advance");
                }
            }
        }

        assert_eq!(previous_at_end, "saw a\n\nsaw b");
    }

    #[test]
    fn a_map_over_an_empty_list_does_nothing_and_leaves_previous_alone() {
        let map = Step::Map {
            id: "m".into(),
            over: "c".into(),
            max: 5,
            body: Box::new(agent("each")),
        };

        let ran = run_all(
            &workflow(vec![check("c"), map, notify("end")]),
            &found(0, &[]),
        );

        assert_eq!(ran, ["c", "end"]);
    }

    fn retrying(attempts: u32) -> Workflow {
        workflow(vec![Step::Retry {
            id: "r".into(),
            attempts,
            backoff_seconds: 5,
            body: Box::new(agent("a")),
        }])
    }

    fn fail(transient: bool) -> Outcome {
        Outcome::Failed {
            transient,
            message: "busy".into(),
        }
    }

    #[test]
    fn a_retry_waits_longer_each_time_and_gives_up_after_its_attempts() {
        let workflow = retrying(3);
        let mut progress = Progress::default();

        workflow.next(&mut progress).expect("next");
        let first = workflow.advance(&mut progress, fail(true));
        let second = workflow.advance(&mut progress, fail(true));
        let third = workflow.advance(&mut progress, fail(true));

        assert_eq!(first, Ok(Advance::Retry { after_seconds: 5 }));
        assert_eq!(second, Ok(Advance::Retry { after_seconds: 10 }));
        assert_eq!(third, Ok(Advance::Failed("busy".into())));
        assert_eq!(progress.attempt, 2);
    }

    #[test]
    fn a_retry_does_not_try_again_after_a_failure_a_second_try_cannot_mend() {
        let workflow = retrying(3);
        let mut progress = Progress::default();
        workflow.next(&mut progress).expect("next");

        let result = workflow.advance(&mut progress, fail(false));

        assert_eq!(result, Ok(Advance::Failed("busy".into())));
    }

    #[test]
    fn a_retry_that_succeeds_on_the_second_try_moves_on_with_a_clean_count() {
        let workflow = workflow(vec![
            Step::Retry {
                id: "r".into(),
                attempts: 3,
                backoff_seconds: 1,
                body: Box::new(agent("a")),
            },
            notify("n"),
        ]);
        let mut progress = Progress::default();
        workflow.next(&mut progress).expect("next");
        workflow.advance(&mut progress, fail(true)).expect("retry");

        workflow
            .advance(&mut progress, Outcome::Answered("ok".into()))
            .expect("advance");

        assert_eq!((progress.at, progress.attempt), (1, 0));
        assert_eq!(progress.previous, "ok");
    }

    #[test]
    fn a_failure_outside_a_retry_fails_the_run_at_once() {
        let workflow = workflow(vec![agent("a")]);
        let mut progress = Progress::default();
        workflow.next(&mut progress).expect("next");

        assert_eq!(
            workflow.advance(&mut progress, fail(true)),
            Ok(Advance::Failed("busy".into()))
        );
    }

    #[test]
    fn a_stored_progress_resumes_where_it_stopped() {
        let workflow = workflow(vec![
            agent("a"),
            Step::Wait {
                id: "w".into(),
                minutes: 30,
            },
            notify("after"),
        ]);
        let mut progress = Progress::default();
        workflow.next(&mut progress).expect("a");
        workflow
            .advance(&mut progress, Outcome::Answered("first".into()))
            .expect("advance");
        assert!(matches!(workflow.next(&mut progress), Ok(Next::Run(a)) if a.step.id() == "w"));

        let stored = serde_json::to_string(&progress).expect("json");
        let mut resumed: Progress = serde_json::from_str(&stored).expect("read");
        workflow
            .advance(&mut resumed, Outcome::Done)
            .expect("the wait ended");

        assert_eq!(resumed.previous, "first");
        assert!(matches!(workflow.next(&mut resumed), Ok(Next::Run(a)) if a.step.id() == "after"));
    }

    #[test]
    fn a_result_that_does_not_belong_to_the_step_is_refused() {
        let workflow = workflow(vec![notify("n")]);
        let mut progress = Progress::default();
        workflow.next(&mut progress).expect("next");

        let result = workflow.advance(&mut progress, Outcome::Answered("x".into()));

        assert_eq!(result, Err(Fault::Mismatch("n".into())));
    }

    #[test]
    fn filling_uses_the_run_and_leaves_an_unknown_name_visible() {
        let context = Context {
            workflow: "weekly".into(),
            trigger: "the clock".into(),
            when: "now".into(),
            event: None,
        };

        let text = context.fill(
            "{{workflow}} {{previous}} {{item}} {{event}} {{x}}",
            "P",
            Some("I"),
        );

        assert_eq!(text, "weekly P I {{event}} {{x}}");
    }
}
