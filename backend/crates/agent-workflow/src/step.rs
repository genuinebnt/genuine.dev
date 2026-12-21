//! The steps a routine is made of and the small question a branch asks (docs/AGENT-PLAN.md §45).
//!
//! There is no step that names a tool, and none that applies, publishes, deletes, sends or deploys. A step asks an agent
//! (whose own tools are the host's, each needing the owner's yes where it changes anything), reads facts, tells the owner
//! something, waits, or fills in a dialog and stops. That is what keeps "workflows only prepare" true by construction
//! instead of by a check somebody has to remember.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

/// The longest a `wait` step may sleep, in minutes (seven days).
pub const MAX_WAIT_MINUTES: u32 = 7 * 24 * 60;
/// The most items a `map` step may be given, whatever the list holds.
pub const MAX_MAP_ITEMS: u32 = 20;
/// The most tries a `retry` step may make, the first one included.
pub const MAX_RETRY_ATTEMPTS: u32 = 3;
/// The longest pause before a retry, in seconds. Each retry waits twice as long as the one before, up to this.
pub const MAX_BACKOFF_SECONDS: u32 = 60;
/// The most steps one arm of a branch may hold.
pub const MAX_ARM_STEPS: usize = 4;
/// How deeply `all` and `any` may be nested in a predicate.
pub const MAX_PREDICATE_DEPTH: usize = 2;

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
    /// Runs one of the host's checks: a fixed question put to the data, with no model and no cost. Its numbers become
    /// facts a branch can test and its list of items is what a map can walk.
    Check {
        /// Names the step; its facts are named `id.fact`.
        id: String,
        /// The host's name for the check.
        check: String,
        /// The check's numbers, by the names the host gives them.
        #[serde(default)]
        args: BTreeMap<String, i64>,
    },
    /// Stops here for a while and carries on afterwards. The run is stored while it sleeps and holds nothing open.
    Wait {
        /// Names the step in the run's history. Unique in the workflow.
        id: String,
        /// How long to sleep, in minutes.
        minutes: u32,
    },
    /// Takes one of two ways on a question about facts. Both ways are written out, and either may be empty.
    Branch {
        /// Names the step in the run's history. Unique in the workflow.
        id: String,
        /// The question.
        when: Predicate,
        /// What to do when it holds.
        then: Vec<Step>,
        /// What to do when it does not.
        otherwise: Vec<Step>,
    },
    /// Does one step for each item of a check's list, one after the other. The answers are put together as the
    /// `{{previous}}` of the step after.
    Map {
        /// Names the step in the run's history. Unique in the workflow.
        id: String,
        /// The id of an earlier check step whose list is walked.
        over: String,
        /// The most items to take, whatever the list holds. Required, so a long list can never fan out without bound.
        max: u32,
        /// What to do for each item; `{{item}}` is the item.
        body: Box<Step>,
    },
    /// Tries a step again when it fails in a way a second try can mend (a busy or failing provider), a few times with a
    /// growing pause.
    Retry {
        /// Names the step in the run's history. Unique in the workflow.
        id: String,
        /// How many tries in all, the first one included.
        attempts: u32,
        /// The pause before the second try, in seconds; each later one doubles it.
        backoff_seconds: u32,
        /// The step to try.
        body: Box<Step>,
    },
    /// Fills in a dialog for the owner and stops. The last press is always the owner's: this step cannot make it.
    Prepare {
        /// Names the step in the run's history. Unique in the workflow.
        id: String,
        /// The dialog to fill.
        dialog: Dialog,
        /// Which document the dialog is for.
        document: DocumentFrom,
    },
}

/// The dialogs a workflow may prepare. There is no variant for deleting or sending: those are not offered.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Dialog {
    /// The dialog that picks a time to go live.
    Schedule,
    /// The dialog that goes live now.
    Publish,
}

/// Where a prepare step finds its document.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "from", rename_all = "snake_case", deny_unknown_fields)]
pub enum DocumentFrom {
    /// The document the starting event is about.
    Event,
    /// The first item of an earlier check's list.
    Check {
        /// The id of the check step.
        check: String,
    },
    /// The item a map step is on.
    Item,
}

/// How a fact is compared with a number.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Compare {
    /// Equal.
    Eq,
    /// Not equal.
    Ne,
    /// Greater.
    Gt,
    /// Greater or equal.
    Gte,
    /// Less.
    Lt,
    /// Less or equal.
    Lte,
}

impl Compare {
    fn holds(self, fact: i64, value: i64) -> bool {
        match self {
            Compare::Eq => fact == value,
            Compare::Ne => fact != value,
            Compare::Gt => fact > value,
            Compare::Gte => fact >= value,
            Compare::Lt => fact < value,
            Compare::Lte => fact <= value,
        }
    }

    fn symbol(self) -> &'static str {
        match self {
            Compare::Eq => "=",
            Compare::Ne => "≠",
            Compare::Gt => ">",
            Compare::Gte => "≥",
            Compare::Lt => "<",
            Compare::Lte => "≤",
        }
    }
}

/// A question about numbers: counts and comparisons, never free text.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case", deny_unknown_fields)]
pub enum Predicate {
    /// One fact against one number.
    Compare {
        /// The fact, as `check-id.fact` in a branch and as `fact` in a state trigger.
        fact: String,
        /// How to compare.
        op: Compare,
        /// The number.
        value: i64,
    },
    /// Holds when every part holds.
    All {
        /// The parts.
        of: Vec<Predicate>,
    },
    /// Holds when at least one part holds.
    Any {
        /// The parts.
        of: Vec<Predicate>,
    },
}

impl Predicate {
    /// Whether it holds for `facts`. The error is the name of a fact the run has no number for.
    pub fn holds(&self, facts: &BTreeMap<String, i64>) -> Result<bool, String> {
        match self {
            Predicate::Compare { fact, op, value } => facts
                .get(fact)
                .map(|known| op.holds(*known, *value))
                .ok_or_else(|| fact.clone()),
            Predicate::All { of } => {
                let all: Result<Vec<bool>, String> =
                    of.iter().map(|part| part.holds(facts)).collect();
                all.map(|held| held.iter().all(|held| *held))
            }
            Predicate::Any { of } => {
                let all: Result<Vec<bool>, String> =
                    of.iter().map(|part| part.holds(facts)).collect();
                all.map(|held| held.iter().any(|held| *held))
            }
        }
    }

    /// The facts it looks at.
    pub fn facts(&self) -> Vec<&str> {
        match self {
            Predicate::Compare { fact, .. } => vec![fact],
            Predicate::All { of } | Predicate::Any { of } => {
                of.iter().flat_map(Predicate::facts).collect()
            }
        }
    }

    /// How deeply `all` and `any` are nested (a lone comparison is 0).
    pub fn depth(&self) -> usize {
        match self {
            Predicate::Compare { .. } => 0,
            Predicate::All { of } | Predicate::Any { of } => {
                1 + of.iter().map(Predicate::depth).max().unwrap_or(0)
            }
        }
    }

    /// The question in a few words, as `stale.count > 0`.
    pub fn words(&self) -> String {
        match self {
            Predicate::Compare { fact, op, value } => format!("{fact} {} {value}", op.symbol()),
            Predicate::All { of } => join(of, " and "),
            Predicate::Any { of } => join(of, " or "),
        }
    }
}

fn join(parts: &[Predicate], with: &str) -> String {
    let words: Vec<String> = parts.iter().map(Predicate::words).collect();
    format!("({})", words.join(with))
}

impl Step {
    /// The step's name in a run's history.
    pub fn id(&self) -> &str {
        match self {
            Step::Agent { id, .. }
            | Step::Notify { id, .. }
            | Step::Check { id, .. }
            | Step::Wait { id, .. }
            | Step::Branch { id, .. }
            | Step::Map { id, .. }
            | Step::Retry { id, .. }
            | Step::Prepare { id, .. } => id,
        }
    }

    /// The step's kind, as written in a definition.
    pub fn kind(&self) -> &'static str {
        match self {
            Step::Agent { .. } => "agent",
            Step::Notify { .. } => "notify",
            Step::Check { .. } => "check",
            Step::Wait { .. } => "wait",
            Step::Branch { .. } => "branch",
            Step::Map { .. } => "map",
            Step::Retry { .. } => "retry",
            Step::Prepare { .. } => "prepare",
        }
    }

    /// Every kind a step may have. Nothing in it names a tool or an action: see the test that keeps it so.
    pub const KINDS: &'static [&'static str] = &[
        "agent", "notify", "check", "wait", "branch", "map", "retry", "prepare",
    ];

    /// The text a step carries, which may hold `{{names}}`.
    pub(crate) fn texts(&self) -> Vec<&str> {
        match self {
            Step::Agent { prompt, .. } => vec![prompt],
            Step::Notify { title, body, .. } => vec![title, body],
            _ => Vec::new(),
        }
    }

    /// The steps inside this one: a branch's two arms, a map's or retry's body.
    pub(crate) fn children(&self) -> Vec<&Step> {
        match self {
            Step::Branch {
                then, otherwise, ..
            } => then.iter().chain(otherwise).collect(),
            Step::Map { body, .. } | Step::Retry { body, .. } => vec![body],
            _ => Vec::new(),
        }
    }

    /// The most single actions this step can come to in one run, for the limit on a run's length.
    pub fn most_actions(&self) -> usize {
        let arm = |steps: &[Step]| steps.iter().map(Step::most_actions).sum::<usize>();
        match self {
            Step::Branch {
                then, otherwise, ..
            } => 1 + arm(then).max(arm(otherwise)),
            Step::Map { max, body, .. } => {
                (*max as usize).saturating_mul(body.most_actions()).max(1)
            }
            Step::Retry { attempts, body, .. } => {
                (*attempts as usize).saturating_mul(body.most_actions())
            }
            _ => 1,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn facts(pairs: &[(&str, i64)]) -> BTreeMap<String, i64> {
        pairs.iter().map(|(k, v)| ((*k).to_owned(), *v)).collect()
    }

    fn compare(fact: &str, op: Compare, value: i64) -> Predicate {
        Predicate::Compare {
            fact: fact.into(),
            op,
            value,
        }
    }

    #[test]
    fn every_comparison_is_decided_by_its_own_rule() {
        let known = facts(&[("a.n", 3)]);
        let cases = [
            (Compare::Eq, 3, true),
            (Compare::Eq, 4, false),
            (Compare::Ne, 4, true),
            (Compare::Gt, 2, true),
            (Compare::Gt, 3, false),
            (Compare::Gte, 3, true),
            (Compare::Lt, 4, true),
            (Compare::Lt, 3, false),
            (Compare::Lte, 3, true),
        ];

        for (op, value, expected) in cases {
            assert_eq!(
                compare("a.n", op, value).holds(&known),
                Ok(expected),
                "{op:?} {value}"
            );
        }
    }

    #[test]
    fn all_and_any_combine_parts_and_a_missing_fact_is_an_error_not_false() {
        let known = facts(&[("a.n", 3), ("b.n", 0)]);
        let yes = compare("a.n", Compare::Gt, 0);
        let no = compare("b.n", Compare::Gt, 0);

        let all = Predicate::All {
            of: vec![yes.clone(), no.clone()],
        };
        let any = Predicate::Any {
            of: vec![yes.clone(), no.clone()],
        };
        let gap = Predicate::Any {
            of: vec![yes, compare("c.n", Compare::Gt, 0)],
        };

        assert_eq!(all.holds(&known), Ok(false));
        assert_eq!(any.holds(&known), Ok(true));
        // Even when another part already holds: a question about a number the run never had is a broken workflow.
        assert_eq!(gap.holds(&known), Err("c.n".to_owned()));
        assert_eq!(any.depth(), 1);
        assert_eq!(any.words(), "(a.n > 0 or b.n > 0)");
    }

    /// Adding a step kind must make this fail to compile, so the next test is extended with it.
    fn one_of_each() -> Vec<Step> {
        let leaf = || {
            Box::new(Step::Notify {
                id: "n".into(),
                title: "t".into(),
                body: "b".into(),
                href: None,
            })
        };
        let steps = vec![
            Step::Agent {
                id: "a".into(),
                agent: None,
                prompt: "p".into(),
            },
            Step::Notify {
                id: "n".into(),
                title: "t".into(),
                body: "b".into(),
                href: None,
            },
            Step::Check {
                id: "c".into(),
                check: "x".into(),
                args: BTreeMap::new(),
            },
            Step::Wait {
                id: "w".into(),
                minutes: 1,
            },
            Step::Branch {
                id: "b".into(),
                when: compare("c.n", Compare::Gt, 0),
                then: vec![],
                otherwise: vec![],
            },
            Step::Map {
                id: "m".into(),
                over: "c".into(),
                max: 1,
                body: leaf(),
            },
            Step::Retry {
                id: "r".into(),
                attempts: 2,
                backoff_seconds: 1,
                body: leaf(),
            },
            Step::Prepare {
                id: "p".into(),
                dialog: Dialog::Schedule,
                document: DocumentFrom::Event,
            },
        ];
        for step in &steps {
            match step {
                Step::Agent { .. }
                | Step::Notify { .. }
                | Step::Check { .. }
                | Step::Wait { .. }
                | Step::Branch { .. }
                | Step::Map { .. }
                | Step::Retry { .. }
                | Step::Prepare { .. } => {}
            }
        }
        steps
    }

    #[test]
    fn no_step_kind_can_hold_a_tool_or_an_action_and_the_list_of_kinds_is_complete() {
        let forbidden = [
            "tool", "apply", "publish", "delete", "send", "deploy", "schedule", "run",
        ];
        let written: Vec<String> = one_of_each()
            .iter()
            .map(|step| {
                serde_json::to_value(step).expect("json")["kind"]
                    .as_str()
                    .expect("a kind")
                    .to_owned()
            })
            .collect();

        assert_eq!(written, Step::KINDS);
        for step in one_of_each() {
            assert_eq!(
                step.kind(),
                written[Step::KINDS
                    .iter()
                    .position(|k| *k == step.kind())
                    .expect("listed")]
            );
        }
        for kind in Step::KINDS {
            assert!(
                forbidden.iter().all(|word| !kind.contains(word)),
                "{kind} names an action"
            );
        }
        for word in forbidden {
            let text = format!(r#"{{"kind":"{word}","id":"x","name":"docs.apply"}}"#);
            assert!(
                serde_json::from_str::<Step>(&text).is_err(),
                "a `{word}` step was read"
            );
        }
    }

    #[test]
    fn a_dialog_can_only_be_schedule_or_publish_and_never_delete_or_send() {
        for word in ["delete", "send", "deploy", "apply"] {
            assert!(serde_json::from_str::<Dialog>(&format!("\"{word}\"")).is_err());
        }
        assert_eq!(
            serde_json::from_str::<Dialog>("\"schedule\"").expect("read"),
            Dialog::Schedule
        );
    }

    #[test]
    fn the_most_actions_count_the_larger_arm_every_item_and_every_try() {
        let agent = |id: &str| Step::Agent {
            id: id.into(),
            agent: None,
            prompt: "p".into(),
        };
        let branch = Step::Branch {
            id: "b".into(),
            when: compare("c.n", Compare::Gt, 0),
            then: vec![agent("x"), agent("y")],
            otherwise: vec![agent("z")],
        };
        let map = Step::Map {
            id: "m".into(),
            over: "c".into(),
            max: 5,
            body: Box::new(agent("q")),
        };
        let retry = Step::Retry {
            id: "r".into(),
            attempts: 3,
            backoff_seconds: 1,
            body: Box::new(agent("q")),
        };

        assert_eq!(branch.most_actions(), 3);
        assert_eq!(map.most_actions(), 5);
        assert_eq!(retry.most_actions(), 3);
        assert_eq!(agent("a").most_actions(), 1);
    }
}
