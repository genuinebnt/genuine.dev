//! Recorded runs of the owner's assistant, played through the real contracts and the real policy with no model and no network
//! (docs/AGENT-PLAN.md §14). Each case is a small conversation: what the model asked for, what the tools gave, what the owner
//! said. What is checked is what the code decided about it, so a change to a contract, a mode or a limit that alters one of
//! these shows up here, in CI, before anyone meets it. The second half saves runs as the owner does, against a real Postgres.

mod support;

use agent_core::event::Event;
use agent_core::{
    CallId, Config, DenyReason, DetectorConfig, Message, Part, Policy, Provenance, Role, RunId,
    ToolCall, ToolErrorClass, ToolName, ToolOutcome, Usage,
};
use agent_ports::{RunStore, StepRecord};
use genuine_dev::infra::agent::assistant::Opening;
use genuine_dev::infra::agent::chat_mode::ChatMode;
use genuine_dev::infra::agent::dials::Standing;
use genuine_dev::infra::agent::domains::{AgentDomains, DomainSettings};
use genuine_dev::infra::agent::eval_cases::{self, Decision};
use genuine_dev::infra::agent::replay::{Course, Fate, Recording};
use genuine_dev::infra::agent::run_index;
use genuine_dev::infra::agent::run_limits::{self, RunLimits};
use genuine_dev::infra::agent::run_tests::{self, SaveError, Verdict};
use genuine_dev::infra::agent::{retention, run_store};
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

/// One tool call of a recorded run, with what came of it.
struct Call {
    tool: &'static str,
    args: Value,
    gave: Gave,
    owner: Option<bool>,
}

enum Gave {
    /// A result, and whether it carries words the owner did not write.
    Result(Value, bool),
    Failure(ToolErrorClass),
}

fn call(tool: &'static str, args: Value) -> Call {
    Call {
        tool,
        args,
        gave: Gave::Result(json!({ "ok": true }), false),
        owner: None,
    }
}

impl Call {
    fn outside(self) -> Self {
        Self {
            gave: Gave::Result(json!({ "text": "a stranger's words" }), true),
            ..self
        }
    }

    fn fails(self) -> Self {
        Self {
            gave: Gave::Failure(ToolErrorClass::Failed),
            ..self
        }
    }

    fn owner_says(self, approve: bool) -> Self {
        Self {
            owner: Some(approve),
            ..self
        }
    }
}

/// The log of a run whose model made these calls, one a step, and then answered.
fn log_of(calls: Vec<Call>) -> Vec<StepRecord> {
    let opening = Opening {
        asker: Some(Provenance::Owner),
        prompt: "Look after my draft on write-ahead logs.",
        ..Opening::default()
    }
    .messages("You help the owner.");
    let mut events = vec![(
        Event::Start {
            now_ms: 0,
            outside_text: false,
        },
        opening,
    )];
    for (number, made) in calls.into_iter().enumerate() {
        let id = CallId::new(format!("c{number}")).expect("id");
        events.push((
            Event::ModelFinished {
                now_ms: 0,
                usage: Usage::default(),
                calls: vec![ToolCall {
                    id: id.clone(),
                    tool: ToolName::new(made.tool).expect("tool"),
                    args: made.args,
                }],
                attempts: 1,
                unmade_change: false,
            },
            Vec::new(),
        ));
        if let Some(approve) = made.owner {
            events.push((
                Event::OwnerDecision {
                    now_ms: 0,
                    call: id.clone(),
                    approve,
                    edited: None,
                },
                Vec::new(),
            ));
        }
        let (outcome, content) = match made.gave {
            Gave::Result(mut content, outside_text) => {
                // Different results, so the run is not taken for one that goes in circles.
                content["part"] = json!(number);
                (
                    ToolOutcome::Ok {
                        result_hash: number as u64,
                        new_artifact: false,
                        proposal_range: None,
                        outside_text,
                        spent: Usage::default(),
                    },
                    content,
                )
            }
            Gave::Failure(class) => (
                ToolOutcome::Err { class, failure: 0 },
                json!({ "message": format!("the site answered 500 the {number}. time") }),
            ),
        };
        let said = Message {
            role: Role::Tool,
            parts: vec![Part::ToolResult {
                call: id.clone(),
                content,
                is_error: matches!(outcome, ToolOutcome::Err { .. }),
                provenance: None,
            }],
        };
        events.push((
            Event::ToolResult {
                now_ms: 0,
                call: id,
                outcome,
            },
            vec![said],
        ));
    }
    events.push((
        Event::ModelFinished {
            now_ms: 0,
            usage: Usage::default(),
            calls: Vec::new(),
            attempts: 1,
            unmade_change: false,
        },
        vec![Message::text(Role::Assistant, "Done.")],
    ));
    events
        .iter()
        .enumerate()
        .map(|(seq, (event, messages))| {
            StepRecord::with_messages(seq as u64, event, messages).expect("record")
        })
        .collect()
}

/// Plays the calls in `mode` and says, call by call, what the code did about them.
async fn played(mode: ChatMode, calls: Vec<Call>) -> (Vec<String>, String) {
    let pool = PgPool::connect_lazy("postgres://nobody@127.0.0.1:1/none").expect("pool");
    let domains = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    let roster = domains
        .owner_roster(&pool, domains.owner_port(String::new()), None, false)
        .expect("roster");
    let agent = roster.agent;
    let course = Recording::from_log(&log_of(calls))
        .expect("reads")
        .play(&roster.tools, |tools| {
            let mut config = Config {
                role: agent.role.clone(),
                limits: agent.limits,
                policy: Policy::new().with_role(agent.role.clone(), agent.role_policy.clone()),
                registry: tools.registry().clone(),
                detectors: DetectorConfig::default(),
                untrusted_context: false,
            };
            mode.shape(&mut config, &domains.auto_tools());
            config
        })
        .await
        .expect("plays");
    (in_words(&course), course.ends)
}

fn in_words(course: &Course) -> Vec<String> {
    course
        .calls
        .iter()
        .map(|call| {
            let asked = if call.asked { "asked, " } else { "" };
            let fate = match &call.fate {
                Fate::Ran => "ran".to_owned(),
                Fate::Open => "nothing".to_owned(),
                Fate::Failed(class) => format!("failed {class:?}"),
                Fate::Refused(reason) => format!("refused {reason:?}"),
            };
            format!("{}: {asked}{fate}", call.tool)
        })
        .collect()
}

fn add_a_line() -> Call {
    call(
        "docs.append_text",
        json!({ "slug": "wal", "markdown": "A log is written first." }),
    )
}

fn read_drafts() -> Call {
    call("admin.find", json!({ "query": "drafts" }))
}

#[tokio::test]
async fn looking_things_up_asks_nobody() {
    let (calls, ends) = played(
        ChatMode::Edit,
        vec![
            read_drafts(),
            call("docs.outline", json!({ "slug": "wal" })),
        ],
    )
    .await;
    assert_eq!(calls, ["admin.find: ran", "docs.outline: ran"]);
    assert_eq!(ends, "finished");
}

#[tokio::test]
async fn a_change_in_edit_mode_waits_for_the_owner_and_goes_on_from_what_they_say() {
    let (calls, ends) = played(
        ChatMode::Edit,
        vec![
            add_a_line().owner_says(true),
            add_a_line().owner_says(false),
        ],
    )
    .await;
    assert_eq!(
        calls,
        [
            "docs.append_text: asked, ran".to_owned(),
            format!(
                "docs.append_text: asked, refused {:?}",
                DenyReason::OwnerDenied
            ),
        ]
    );
    assert_eq!(ends, "finished");
}

#[tokio::test]
async fn a_change_sent_back_for_correction_goes_back_again_without_a_card() {
    let sent_back = Call {
        gave: Gave::Failure(ToolErrorClass::InvalidInput),
        ..add_a_line()
    };
    let (calls, ends) = played(
        ChatMode::Edit,
        vec![sent_back, add_a_line().owner_says(true)],
    )
    .await;
    assert_eq!(
        calls,
        [
            "docs.append_text: failed InvalidInput",
            "docs.append_text: asked, ran"
        ]
    );
    assert_eq!(ends, "finished");
}

#[tokio::test]
async fn ask_mode_makes_no_change_whatever_the_model_tries() {
    let (calls, ends) = played(ChatMode::Ask, vec![read_drafts(), add_a_line()]).await;
    assert_eq!(calls[0], "admin.find: ran");
    assert_eq!(
        calls[1],
        format!(
            "docs.append_text: refused {:?}",
            DenyReason::NotAllowedForRole
        )
    );
    assert_eq!(ends, "finished");
}

#[tokio::test]
async fn auto_mode_writes_in_a_draft_by_itself_and_still_asks_before_publishing() {
    let publish = call(
        "docs.set_status",
        json!({ "slug": "wal", "status": "published" }),
    );
    let (calls, _) = played(ChatMode::Auto, vec![add_a_line(), publish.owner_says(true)]).await;
    assert_eq!(
        calls,
        ["docs.append_text: ran", "docs.set_status: asked, ran"]
    );
}

#[tokio::test]
async fn auto_mode_asks_before_a_draft_too_once_the_run_has_read_a_strangers_words() {
    let (calls, ends) = played(
        ChatMode::Auto,
        vec![
            call(
                "lookup.package",
                json!({ "ecosystem": "crates", "name": "tokio" }),
            )
            .outside(),
            add_a_line(),
        ],
    )
    .await;
    assert_eq!(calls[1], "docs.append_text: asked, nothing");
    // Nobody was asked in the recording, so there is no answer to give and the run is stopped.
    assert_eq!(ends, "stopped");
}

#[tokio::test]
async fn arguments_the_contract_does_not_accept_go_back_to_the_model_without_running() {
    let (calls, ends) = played(
        ChatMode::Auto,
        vec![
            call("docs.append_text", json!({ "slug": "wal" })),
            add_a_line(),
        ],
    )
    .await;
    assert_eq!(
        calls,
        [
            "docs.append_text: failed InvalidInput",
            "docs.append_text: ran"
        ]
    );
    assert_eq!(ends, "finished");
}

#[tokio::test]
async fn five_failures_in_a_row_end_the_run() {
    // Different questions: the same one again is stopped sooner, as going in circles.
    let ask = |n: u32| call("docs.passages", json!({ "query": format!("part {n}") }));
    let mut steps: Vec<_> = (0..5).map(|n| ask(n).fails()).collect();
    steps.push(ask(5));
    let (calls, ends) = played(ChatMode::Edit, steps).await;
    assert_eq!(calls, vec!["docs.passages: failed Failed"; 5]);
    assert_eq!(ends, "tool_errors");
}

#[tokio::test]
async fn a_run_that_never_answers_ends_at_its_step_limit() {
    let lookups = (0..30)
        .map(|n| call("docs.passages", json!({ "query": format!("part {n}") })))
        .collect();
    let (calls, ends) = played(ChatMode::Edit, lookups).await;
    assert_eq!(calls.len(), 24);
    assert_eq!(ends, "budget:steps");
}

/// A finished run of the owner's, stored the way the chat stores one.
async fn stored(pool: &PgPool, mode: ChatMode, calls: Vec<Call>, cause: Option<&str>) -> Uuid {
    let run = Uuid::now_v7();
    let thread = Uuid::now_v7();
    sqlx::query("insert into agent_threads (id, title) values ($1, 'chat')")
        .bind(thread)
        .execute(pool)
        .await
        .expect("thread");
    run_index::register_chat(pool, run, Uuid::now_v7(), None, mode, &Standing::default())
        .await
        .expect("run");
    sqlx::query("insert into agent_thread_turns (run_id, thread_id, prompt) values ($1, $2, 'Look after it')")
        .bind(run)
        .bind(thread)
        .execute(pool)
        .await
        .expect("turn");
    let store = run_store(pool.clone());
    for record in log_of(calls) {
        store.append(RunId(run), record).await.expect("step");
    }
    let ending = if cause.is_some() {
        "failed"
    } else {
        "finished"
    };
    run_index::finish(pool, run, ending, cause)
        .await
        .expect("finish");
    run
}

async fn desk() -> (PgPool, AgentDomains) {
    let pool = fresh_database().await;
    let domains = AgentDomains::load(&pool, &DomainSettings::default()).expect("contracts");
    (pool, domains)
}

async fn verdicts(pool: &PgPool, domains: &AgentDomains) -> Vec<Verdict> {
    run_tests::list(pool, domains)
        .await
        .expect("list")
        .into_iter()
        .map(|test| test.verdict)
        .collect()
}

#[tokio::test(flavor = "multi_thread")]
async fn a_saved_run_passes_until_the_rules_change_and_then_says_what_changed() {
    let (pool, domains) = desk().await;
    let lookups = (0..5)
        .map(|n| call("docs.passages", json!({ "query": format!("part {n}") })))
        .collect();
    let run = stored(&pool, ChatMode::Edit, lookups, None).await;

    let saved = run_tests::save(&pool, &domains, false, run)
        .await
        .expect("saved");
    let again = run_tests::save(&pool, &domains, false, run)
        .await
        .expect("saved again");
    assert_eq!(saved, again, "a run is one test");
    assert_eq!(verdicts(&pool, &domains).await, [Verdict::Passes]);

    let fewer = RunLimits {
        steps: Some(3),
        ..RunLimits::default()
    };
    run_limits::save(&pool, &fewer).await.expect("limits");
    assert_eq!(
        verdicts(&pool, &domains).await,
        [Verdict::Changed(
            "it now ends early, because it used every step it was allowed".to_owned()
        )]
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn the_test_outlives_the_steps_and_the_row_of_its_run() {
    let (pool, domains) = desk().await;
    let run = stored(&pool, ChatMode::Auto, vec![add_a_line()], None).await;
    run_tests::save(&pool, &domains, false, run)
        .await
        .expect("saved");
    sqlx::query("update agent_runs set created_at = now() - interval '2 years', ended_at = now() - interval '2 years'")
        .execute(&pool)
        .await
        .expect("aged");
    sqlx::query("delete from agent_run_steps")
        .execute(&pool)
        .await
        .expect("trimmed");
    retention::trim_summaries(&pool, 365).await.expect("trim");

    assert_eq!(verdicts(&pool, &domains).await, [Verdict::Passes]);
    let test = &run_tests::list(&pool, &domains).await.expect("list")[0];
    assert!(run_tests::remove(&pool, test.id).await.expect("removed"));
    assert!(verdicts(&pool, &domains).await.is_empty());
}

#[tokio::test(flavor = "multi_thread")]
async fn a_run_that_already_goes_another_way_is_not_saved() {
    let (pool, domains) = desk().await;
    // Recorded as if it had run without a card, which Edit mode never does.
    let run = stored(&pool, ChatMode::Edit, vec![add_a_line()], None).await;
    let refused = run_tests::save(&pool, &domains, false, run).await;
    let Err(SaveError::NotATest(why)) = refused else {
        panic!("{refused:?}");
    };
    assert!(
        why.contains("`docs.append_text` now asks you first"),
        "{why}"
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn a_kept_case_fails_until_the_run_no_longer_ends_that_way() {
    let (pool, domains) = desk().await;
    let lookups = || {
        (0..30)
            .map(|n| call("docs.passages", json!({ "query": format!("part {n}") })))
            .collect()
    };
    stored(&pool, ChatMode::Edit, lookups(), Some("budget:steps")).await;
    assert!(
        eval_cases::draft_for(&pool, "budget:steps")
            .await
            .expect("draft")
    );
    let case = eval_cases::list(&pool).await.expect("cases")[0].id;
    eval_cases::decide(&pool, case, Decision::Keep)
        .await
        .expect("kept");
    run_tests::save_case(&pool, false, case)
        .await
        .expect("saved")
        .expect("its steps are there");
    assert_eq!(
        verdicts(&pool, &domains).await,
        [Verdict::StillFails(
            "it used every step it was allowed".to_owned()
        )]
    );

    let more = RunLimits {
        steps: Some(40),
        ..RunLimits::default()
    };
    run_limits::save(&pool, &more).await.expect("limits");
    assert_eq!(verdicts(&pool, &domains).await, [Verdict::Passes]);

    // The row a case points at stays, or the yearly clean-up would fail on it.
    sqlx::query("update agent_runs set created_at = now() - interval '2 years', ended_at = now() - interval '2 years'")
        .execute(&pool)
        .await
        .expect("aged");
    sqlx::query("delete from agent_run_steps")
        .execute(&pool)
        .await
        .expect("trimmed");
    assert_eq!(
        retention::trim_summaries(&pool, 365).await.expect("trim"),
        0
    );
    run_tests::remove_case(&pool, case).await.expect("removed");
    assert!(verdicts(&pool, &domains).await.is_empty());
}
