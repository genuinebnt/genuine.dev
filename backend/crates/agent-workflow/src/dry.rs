//! A dry run: the workflow followed step by step against what earlier runs recorded, with nothing spent and nothing changed
//! (docs/AGENT-PLAN.md §45, "Testing and safety of a workflow itself").
//!
//! It drives the very reducer a real run uses, so the branch it shows is the branch a run would take on the same facts, and
//! the cost it adds up is the cost of the steps that would run.

use std::collections::BTreeMap;

use serde::Serialize;

use crate::definition::Workflow;
use crate::run::{CheckResult, Context, Fault, Next, Outcome, Progress};
use crate::step::{Dialog, DocumentFrom, Step};

/// What an agent step is guessed to cost when no earlier run of it was recorded, in millionths of a dollar (two cents).
pub const ASSUMED_AGENT_MICROS: u64 = 20_000;

/// What an earlier run recorded for an agent step.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Recorded {
    /// What the agent answered the last time.
    pub answer: String,
    /// What a run of the step usually costs, in millionths of a dollar.
    pub micros: u64,
}

/// What a dry run may look at. Nothing here spends money or changes anything: the agent steps are answered from what was
/// recorded, and a check is a read.
pub trait Rehearsal {
    /// What was recorded for an agent step, or nothing if it never ran.
    fn agent(&self, step_id: &str) -> Option<Recorded>;
    /// What the check finds now.
    fn check(&self, check: &str, args: &BTreeMap<String, i64>) -> CheckResult;
}

/// One step of a dry run, as the owner reads it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct DryStep {
    /// The step's id.
    pub id: String,
    /// The step's kind, or `branch` for a decision.
    pub kind: &'static str,
    /// One line saying what happens.
    pub summary: String,
    /// What the step would be given or say, with its `{{names}}` filled.
    pub input: Option<String>,
    /// What the step would cost, in millionths of a dollar.
    pub micros: u64,
    /// Whether `micros` is a guess because no earlier run of the step was recorded.
    pub assumed: bool,
}

/// The result of a dry run.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct DryRun {
    /// Each step that would run, in order.
    pub steps: Vec<DryStep>,
    /// What the run would cost along this path, in millionths of a dollar.
    pub expected_micros: u64,
    /// What it could cost on its dearest path: the larger arm of every branch, every item of a map, every try of a retry.
    pub worst_case_micros: u64,
    /// Whether any agent step's cost is a guess.
    pub assumed: bool,
    /// Whether the expected cost is over the workflow's own limit for one run.
    pub over_run_limit: bool,
    /// Why the run could not be followed to its end, if it could not.
    pub fault: Option<String>,
}

impl Workflow {
    /// Follows the workflow to its end against `rehearsal`. `context` fills the `{{names}}` the way a real run would.
    pub fn dry_run(&self, context: &Context, rehearsal: &dyn Rehearsal) -> DryRun {
        let cost = |id: &str| {
            rehearsal
                .agent(id)
                .map_or(ASSUMED_AGENT_MICROS, |r| r.micros)
        };
        let mut run = DryRun {
            steps: Vec::new(),
            expected_micros: 0,
            worst_case_micros: self.steps.iter().map(|step| worst_case(step, &cost)).sum(),
            assumed: false,
            over_run_limit: false,
            fault: None,
        };
        let mut progress = Progress::default();
        // The most atoms a valid workflow can come to, plus the decisions between them.
        for _ in 0..(crate::definition::MAX_ACTIONS * 2 + crate::definition::MAX_STEPS) {
            match self.follow(&mut progress, context, rehearsal, &mut run) {
                Ok(true) => {}
                Ok(false) => break,
                Err(fault) => {
                    run.fault = Some(fault.to_string());
                    break;
                }
            }
        }
        run.expected_micros = run.steps.iter().map(|step| step.micros).sum();
        run.assumed = run.steps.iter().any(|step| step.assumed);
        run.over_run_limit = self
            .limits
            .cost_micros_per_run
            .is_some_and(|limit| run.expected_micros > limit);
        run
    }

    /// Does one move. `false` means the run is over.
    fn follow(
        &self,
        progress: &mut Progress,
        context: &Context,
        rehearsal: &dyn Rehearsal,
        run: &mut DryRun,
    ) -> Result<bool, Fault> {
        let at = progress.at;
        match self.next(progress)? {
            Next::Finished => Ok(false),
            Next::Decided { id, taken } => {
                let question = match self.steps.get(at) {
                    Some(Step::Branch { when, .. }) => when.words(),
                    _ => String::new(),
                };
                run.steps.push(DryStep {
                    id: id.to_owned(),
                    kind: "branch",
                    summary: format!("{question}? {}", if taken { "yes" } else { "no" }),
                    input: None,
                    micros: 0,
                    assumed: false,
                });
                Ok(true)
            }
            Next::Run(atom) => {
                let previous = progress.previous.clone();
                let item = atom.item.as_deref();
                let (step, outcome) =
                    rehearse(atom.step, &previous, item, progress, context, rehearsal);
                run.steps.push(step);
                self.advance(progress, outcome)?;
                Ok(true)
            }
        }
    }
}

fn rehearse(
    step: &Step,
    previous: &str,
    item: Option<&str>,
    progress: &Progress,
    context: &Context,
    rehearsal: &dyn Rehearsal,
) -> (DryStep, Outcome) {
    let mut dry = DryStep {
        id: step.id().to_owned(),
        kind: step.kind(),
        summary: String::new(),
        input: None,
        micros: 0,
        assumed: false,
    };
    let outcome = match step {
        Step::Agent { id, agent, prompt } => {
            let recorded = rehearsal.agent(id);
            dry.assumed = recorded.is_none();
            dry.micros = recorded.as_ref().map_or(ASSUMED_AGENT_MICROS, |r| r.micros);
            dry.summary = format!(
                "ask {}{}",
                agent.as_deref().unwrap_or("the assistant"),
                item.map_or(String::new(), |item| format!(" about {item}"))
            );
            dry.input = Some(context.fill(prompt, previous, item));
            Outcome::Answered(recorded.map_or_else(String::new, |r| r.answer))
        }
        Step::Check { check, args, .. } => {
            let result = rehearsal.check(check, args);
            dry.summary = result.summary.clone();
            Outcome::Checked(result)
        }
        Step::Notify { title, body, .. } => {
            dry.summary = format!("tell you: {}", context.fill(title, previous, item));
            dry.input = Some(context.fill(body, previous, item));
            Outcome::Done
        }
        Step::Wait { minutes, .. } => {
            dry.summary = format!("sleep {minutes} minutes, then carry on");
            Outcome::Done
        }
        Step::Prepare {
            dialog, document, ..
        } => {
            let target = match document {
                DocumentFrom::Event => "the document of the event".to_owned(),
                DocumentFrom::Check { check } => progress
                    .items
                    .get(check)
                    .and_then(|items| items.first())
                    .cloned()
                    .unwrap_or_else(|| "nothing found".to_owned()),
                DocumentFrom::Item => item.unwrap_or("the item").to_owned(),
            };
            let dialog = match dialog {
                Dialog::Schedule => "schedule",
                Dialog::Publish => "publish",
            };
            dry.summary = format!("fill the {dialog} dialog for {target}; the last press is yours");
            Outcome::Done
        }
        // The reducer only hands out single actions.
        Step::Branch { .. } | Step::Map { .. } | Step::Retry { .. } => Outcome::Done,
    };
    (dry, outcome)
}

fn worst_case(step: &Step, cost: &dyn Fn(&str) -> u64) -> u64 {
    let arm = |steps: &[Step]| steps.iter().map(|step| worst_case(step, cost)).sum::<u64>();
    match step {
        Step::Agent { id, .. } => cost(id),
        Step::Branch {
            then, otherwise, ..
        } => arm(then).max(arm(otherwise)),
        Step::Map { max, body, .. } => u64::from(*max) * worst_case(body, cost),
        Step::Retry { attempts, body, .. } => u64::from(*attempts) * worst_case(body, cost),
        _ => 0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::definition::{Limits, Trigger};
    use crate::policy::{Missed, Overlap};
    use crate::step::{Compare, Predicate};

    struct Tape {
        agents: BTreeMap<String, Recorded>,
        check: CheckResult,
    }

    impl Rehearsal for Tape {
        fn agent(&self, step_id: &str) -> Option<Recorded> {
            self.agents.get(step_id).cloned()
        }
        fn check(&self, _: &str, _: &BTreeMap<String, i64>) -> CheckResult {
            self.check.clone()
        }
    }

    fn tape(agents: &[(&str, u64)], count: i64, items: &[&str]) -> Tape {
        Tape {
            agents: agents
                .iter()
                .map(|(id, micros)| {
                    (
                        (*id).to_owned(),
                        Recorded {
                            answer: format!("{id} said"),
                            micros: *micros,
                        },
                    )
                })
                .collect(),
            check: CheckResult {
                summary: format!("{count} found"),
                facts: [("count".to_owned(), count)].into(),
                items: items.iter().map(|item| (*item).to_owned()).collect(),
            },
        }
    }

    fn context() -> Context {
        Context {
            workflow: "w".into(),
            trigger: "you pressed Run".into(),
            when: "now".into(),
            event: None,
        }
    }

    fn agent(id: &str, prompt: &str) -> Step {
        Step::Agent {
            id: id.into(),
            agent: None,
            prompt: prompt.into(),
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

    fn check(id: &str) -> Step {
        Step::Check {
            id: id.into(),
            check: "x".into(),
            args: BTreeMap::new(),
        }
    }

    #[test]
    fn the_cost_is_the_sum_of_the_agent_steps_that_would_run_and_nothing_for_the_rest() {
        let workflow = workflow(vec![
            check("c"),
            agent("first", "x"),
            Step::Notify {
                id: "tell".into(),
                title: "t".into(),
                body: "{{previous}}".into(),
                href: None,
            },
            agent("second", "{{previous}}"),
        ]);

        let dry = workflow.dry_run(
            &context(),
            &tape(&[("first", 30_000), ("second", 5_000)], 1, &[]),
        );

        assert_eq!(dry.expected_micros, 35_000);
        assert_eq!(dry.worst_case_micros, 35_000);
        assert!(!dry.assumed && dry.fault.is_none());
        let inputs: Vec<_> = dry.steps.iter().map(|s| s.input.clone()).collect();
        assert_eq!(inputs[2].as_deref(), Some("first said"));
        assert_eq!(inputs[3].as_deref(), Some("first said"));
    }

    #[test]
    fn only_the_arm_the_facts_choose_is_costed_but_the_worst_case_is_the_dearer_arm() {
        let branch = Step::Branch {
            id: "decide".into(),
            when: Predicate::Compare {
                fact: "c.count".into(),
                op: Compare::Gt,
                value: 0,
            },
            then: vec![agent("big", "x"), agent("bigger", "x")],
            otherwise: vec![agent("small", "x")],
        };
        let workflow = workflow(vec![check("c"), branch]);
        let recorded = [("big", 10_000), ("bigger", 20_000), ("small", 4_000)];

        let yes = workflow.dry_run(&context(), &tape(&recorded, 3, &[]));
        let no = workflow.dry_run(&context(), &tape(&recorded, 0, &[]));

        assert_eq!(yes.expected_micros, 30_000);
        assert_eq!(no.expected_micros, 4_000);
        assert_eq!(yes.worst_case_micros, 30_000);
        let decision = yes
            .steps
            .iter()
            .find(|s| s.kind == "branch")
            .expect("a decision");
        assert_eq!(decision.summary, "c.count > 0? yes");
    }

    #[test]
    fn a_map_costs_one_run_of_its_step_per_item_up_to_its_cap_and_a_retry_counts_in_the_worst_case_only()
     {
        let map = Step::Map {
            id: "each".into(),
            over: "c".into(),
            max: 3,
            body: Box::new(agent("one", "About {{item}}")),
        };
        let retry = Step::Retry {
            id: "again".into(),
            attempts: 3,
            backoff_seconds: 1,
            body: Box::new(agent("flaky", "x")),
        };
        let workflow = workflow(vec![check("c"), map, retry]);
        let recorded = [("one", 7_000), ("flaky", 2_000)];

        let few = workflow.dry_run(&context(), &tape(&recorded, 2, &["a", "b"]));
        let many = workflow.dry_run(&context(), &tape(&recorded, 9, &["a", "b", "c", "d", "e"]));

        assert_eq!(few.expected_micros, 2 * 7_000 + 2_000);
        assert_eq!(many.expected_micros, 3 * 7_000 + 2_000);
        assert_eq!(many.worst_case_micros, 3 * 7_000 + 3 * 2_000);
        assert_eq!(few.steps[1].input.as_deref(), Some("About a"));
    }

    #[test]
    fn a_step_that_never_ran_is_costed_at_the_assumed_price_and_marked_so() {
        let workflow = workflow(vec![agent("new", "x")]);

        let dry = workflow.dry_run(&context(), &tape(&[], 0, &[]));

        assert_eq!(dry.expected_micros, ASSUMED_AGENT_MICROS);
        assert!(dry.assumed && dry.steps[0].assumed);
    }

    #[test]
    fn a_run_dearer_than_its_own_limit_is_flagged() {
        let mut workflow = workflow(vec![agent("a", "x")]);
        workflow.limits.cost_micros_per_run = Some(5_000);

        let dry = workflow.dry_run(&context(), &tape(&[("a", 9_000)], 0, &[]));

        assert!(dry.over_run_limit);
        workflow.limits.cost_micros_per_run = Some(9_000);
        assert!(
            !workflow
                .dry_run(&context(), &tape(&[("a", 9_000)], 0, &[]))
                .over_run_limit
        );
    }

    #[test]
    fn a_workflow_that_cannot_be_followed_says_why_instead_of_guessing() {
        let branch = Step::Branch {
            id: "decide".into(),
            when: Predicate::Compare {
                fact: "ghost.count".into(),
                op: Compare::Gt,
                value: 0,
            },
            then: vec![],
            otherwise: vec![],
        };

        let dry = workflow(vec![branch]).dry_run(&context(), &tape(&[], 0, &[]));

        assert!(dry.fault.expect("a fault").contains("ghost.count"));
    }
}
