//! Saved routines against a real Postgres (migration 0098): versions, the slots a schedule and an event make, what a pass over
//! the due slots decides, and a routine that keeps failing switching itself off.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use agent_workflow::switches::{QuietHours, Switches};
use agent_workflow::{Limits, Missed, Overlap, Step, Trigger, Workflow};
use genuine_dev::infra::agent::workflows::{self, Ended, WorkflowEvents};
use genuine_dev::infra::events::{self, Consumer, Event};
use std::collections::BTreeMap;

use serde_json::json;
use sqlx::PgPool;
use time::{Duration, OffsetDateTime};
use uuid::Uuid;

use support::fresh_database;

fn routine(name: &str, trigger: Trigger) -> Workflow {
    Workflow {
        name: name.to_owned(),
        description: "A test routine".to_owned(),
        trigger,
        steps: vec![Step::Agent {
            id: "look".into(),
            agent: None,
            prompt: "Look at things".into(),
        }],
        missed: Missed::default(),
        overlap: Overlap::default(),
        limits: Limits::default(),
    }
}

async fn slot(
    pool: &PgPool,
    workflow: Uuid,
    key: &str,
    trigger: &str,
    due: OffsetDateTime,
) -> Uuid {
    sqlx::query_scalar(
        "insert into agent_workflow_slots (workflow_id, key, trigger, due_at, version) values ($1, $2, $3, $4, 1) returning id",
    )
    .bind(workflow)
    .bind(key)
    .bind(trigger)
    .bind(due)
    .fetch_one(pool)
    .await
    .expect("slot")
}

async fn state_of(pool: &PgPool, slot: Uuid) -> String {
    sqlx::query_scalar("select state from agent_workflow_slots where id = $1")
        .bind(slot)
        .fetch_one(pool)
        .await
        .expect("state")
}

#[tokio::test]
async fn a_new_routine_is_off_and_each_change_makes_a_version_but_the_same_text_makes_none() {
    let pool = fresh_database().await;
    let mut workflow = routine("weekly", Trigger::Manual);

    let first = workflows::save(&pool, &workflow).await.expect("save");
    let again = workflows::save(&pool, &workflow).await.expect("save again");
    workflow.description = "Changed".into();
    let changed = workflows::save(&pool, &workflow)
        .await
        .expect("save changed");

    assert!(!first.enabled);
    assert_eq!((first.version, again.version, changed.version), (1, 1, 2));
    let versions: i64 =
        sqlx::query_scalar("select count(*) from agent_workflow_versions where workflow_id = $1")
            .bind(first.id)
            .fetch_one(&pool)
            .await
            .expect("versions");
    assert_eq!(versions, 2);
}

#[tokio::test]
async fn a_schedule_makes_a_slot_for_each_time_it_came_due_once_and_none_while_off() {
    let pool = fresh_database().await;
    let stored = workflows::save(
        &pool,
        &routine(
            "often",
            Trigger::Schedule {
                rule: "* * * * *".into(),
                zone: "UTC".into(),
            },
        ),
    )
    .await
    .expect("save");
    sqlx::query(
        "update agent_workflows set schedule_from = now() - interval '5 minutes' where id = $1",
    )
    .bind(stored.id)
    .execute(&pool)
    .await
    .expect("age");
    let now = OffsetDateTime::now_utc();

    assert_eq!(
        workflows::make_schedule_slots(&pool, now)
            .await
            .expect("off"),
        0
    );
    workflows::set_enabled(&pool, "often", true)
        .await
        .expect("on");
    sqlx::query(
        "update agent_workflows set schedule_from = now() - interval '5 minutes' where id = $1",
    )
    .bind(stored.id)
    .execute(&pool)
    .await
    .expect("age again");
    let made = workflows::make_schedule_slots(&pool, now)
        .await
        .expect("make");
    let made_again = workflows::make_schedule_slots(&pool, now)
        .await
        .expect("make again");

    assert!(
        (4..=6).contains(&made),
        "five minutes of a every-minute rule: {made}"
    );
    assert_eq!(made_again, 0);
}

#[tokio::test]
async fn run_once_runs_the_latest_missed_slot_and_names_the_older_one_missed() {
    let pool = fresh_database().await;
    let stored = workflows::save(
        &pool,
        &routine(
            "daily",
            Trigger::Schedule {
                rule: "0 8 * * *".into(),
                zone: "UTC".into(),
            },
        ),
    )
    .await
    .expect("save");
    workflows::set_enabled(&pool, "daily", true)
        .await
        .expect("on");
    let now = OffsetDateTime::now_utc();
    let older = slot(&pool, stored.id, "a", "schedule", now - Duration::hours(50)).await;
    let latest = slot(&pool, stored.id, "b", "schedule", now - Duration::hours(26)).await;

    let claimed = workflows::claim(&pool, now).await.expect("claim");

    assert_eq!(
        claimed
            .start
            .iter()
            .map(|start| start.slot)
            .collect::<Vec<_>>(),
        [latest]
    );
    assert_eq!(state_of(&pool, older).await, "missed");
    assert_eq!(state_of(&pool, latest).await, "running");
}

#[tokio::test]
async fn a_slot_that_comes_due_while_the_last_run_goes_on_is_skipped_or_waits_by_the_policy() {
    let pool = fresh_database().await;
    let mut workflow = routine("busy", Trigger::Manual);
    let stored = workflows::save(&pool, &workflow).await.expect("save");
    let now = OffsetDateTime::now_utc();
    let first = slot(&pool, stored.id, "m1", "manual", now).await;
    assert_eq!(
        workflows::claim(&pool, now)
            .await
            .expect("claim")
            .start
            .len(),
        1
    );

    let second = slot(&pool, stored.id, "m2", "manual", now).await;
    let skipped = workflows::claim(&pool, now).await.expect("claim");
    assert!(skipped.start.is_empty());
    assert_eq!(state_of(&pool, second).await, "skipped");

    workflow.overlap = Overlap::QueueOne;
    workflows::save(&pool, &workflow).await.expect("queue one");
    let third = slot(&pool, stored.id, "m3", "manual", now).await;
    let fourth = slot(&pool, stored.id, "m4", "manual", now + Duration::seconds(1)).await;
    workflows::claim(&pool, now + Duration::seconds(2))
        .await
        .expect("claim");
    assert_eq!(state_of(&pool, third).await, "waiting");
    assert_eq!(
        state_of(&pool, fourth).await,
        "skipped",
        "at most one waits"
    );

    workflows::finish(&pool, &stored, first, Ended::Done(String::new()))
        .await
        .expect("finish");
    let released = workflows::claim(&pool, now + Duration::seconds(3))
        .await
        .expect("claim");
    assert_eq!(
        released
            .start
            .iter()
            .map(|start| start.slot)
            .collect::<Vec<_>>(),
        [third]
    );
}

#[tokio::test]
async fn cancel_old_stops_the_running_slot_and_hands_back_its_runs() {
    let pool = fresh_database().await;
    let mut workflow = routine("replace", Trigger::Manual);
    workflow.overlap = Overlap::CancelOld;
    let stored = workflows::save(&pool, &workflow).await.expect("save");
    let now = OffsetDateTime::now_utc();
    let old = slot(&pool, stored.id, "m1", "manual", now).await;
    workflows::claim(&pool, now).await.expect("claim");
    let run = Uuid::now_v7();
    workflows::attach(&pool, old, Uuid::now_v7(), run)
        .await
        .expect("attach");
    let new = slot(&pool, stored.id, "m2", "manual", now).await;

    let claimed = workflows::claim(&pool, now).await.expect("claim");

    assert_eq!(claimed.cancel, [run]);
    assert_eq!(
        claimed
            .start
            .iter()
            .map(|start| start.slot)
            .collect::<Vec<_>>(),
        [new]
    );
    assert_eq!(state_of(&pool, old).await, "stopped");
    let late = workflows::finish(&pool, &stored, old, Ended::Failed("cancelled".into()))
        .await
        .expect("late finish");
    assert!(
        late.is_none(),
        "a slot something else closed is left as it is and not counted"
    );
}

#[tokio::test]
async fn three_failures_in_a_row_switch_the_routine_off_with_the_reason_and_a_success_resets_the_count()
 {
    let pool = fresh_database().await;
    let stored = workflows::save(&pool, &routine("flaky", Trigger::Manual))
        .await
        .expect("save");
    workflows::set_enabled(&pool, "flaky", true)
        .await
        .expect("on");
    let now = OffsetDateTime::now_utc();
    let mut reasons = Vec::new();
    for round in 0..3 {
        let id = slot(&pool, stored.id, &format!("f{round}"), "manual", now).await;
        workflows::claim(&pool, now).await.expect("claim");
        let ended = if round == 1 {
            Ended::Done(String::new())
        } else {
            Ended::Failed("the provider said no".into())
        };
        reasons.push(
            workflows::finish(&pool, &stored, id, ended)
                .await
                .expect("finish"),
        );
    }
    assert!(
        reasons.iter().all(Option::is_none),
        "a success in the middle starts the count again"
    );
    for round in 3..5 {
        let id = slot(&pool, stored.id, &format!("f{round}"), "manual", now).await;
        workflows::claim(&pool, now).await.expect("claim");
        reasons.push(
            workflows::finish(
                &pool,
                &stored,
                id,
                Ended::Failed("the provider said no".into()),
            )
            .await
            .expect("finish"),
        );
    }

    let reason = reasons
        .last()
        .cloned()
        .flatten()
        .expect("the third in a row switches it off");
    assert!(reason.contains("3 times") && reason.contains("the provider said no"));
    let after = workflows::get(&pool, "flaky")
        .await
        .expect("get")
        .expect("there");
    assert!(!after.enabled);
    assert_eq!(after.disabled_reason.as_deref(), Some(reason.as_str()));
}

#[tokio::test]
async fn switching_a_routine_off_leaves_nothing_waiting_to_start_later() {
    let pool = fresh_database().await;
    let stored = workflows::save(&pool, &routine("off", Trigger::Manual))
        .await
        .expect("save");
    workflows::set_enabled(&pool, "off", true)
        .await
        .expect("on");
    let waiting = slot(&pool, stored.id, "w", "event", OffsetDateTime::now_utc()).await;

    workflows::set_enabled(&pool, "off", false)
        .await
        .expect("off");

    assert_eq!(state_of(&pool, waiting).await, "skipped");
}

#[tokio::test]
async fn an_event_makes_one_slot_for_each_routine_that_listens_even_when_handed_over_twice() {
    let pool = fresh_database().await;
    let listens = workflows::save(
        &pool,
        &routine(
            "after-publish",
            Trigger::Event {
                events: vec![workflows::POST_PUBLISHED.into()],
            },
        ),
    )
    .await
    .expect("save");
    workflows::save(
        &pool,
        &routine(
            "on-comment",
            Trigger::Event {
                events: vec![workflows::COMMENT_CREATED.into()],
            },
        ),
    )
    .await
    .expect("save");
    for name in ["after-publish", "on-comment"] {
        workflows::set_enabled(&pool, name, true).await.expect("on");
    }
    events::append(
        &pool,
        workflows::POST_PUBLISHED,
        Some(Uuid::now_v7()),
        json!({ "slug": "a-post" }),
    )
    .await
    .expect("append");
    let consumer = WorkflowEvents::new(pool.clone());
    let event: Event =
        sqlx::query_as("select id, at, kind, aggregate_id, payload from domain_events")
            .fetch_one(&pool)
            .await
            .expect("event");

    consumer.handle(&event).await.expect("handle");
    consumer.handle(&event).await.expect("handed over again");

    let made: Vec<(Uuid, String)> =
        sqlx::query_as("select workflow_id, trigger from agent_workflow_slots")
            .fetch_all(&pool)
            .await
            .expect("slots");
    assert_eq!(made, [(listens.id, "event".to_owned())]);
    assert!(consumer.wants(workflows::COMMENT_CREATED) && !consumer.wants("agent.run_failed"));
}

#[tokio::test]
async fn a_slot_still_running_when_the_server_stopped_is_closed_as_failed_and_not_tried_again() {
    let pool = fresh_database().await;
    let stored = workflows::save(&pool, &routine("cut-off", Trigger::Manual))
        .await
        .expect("save");
    let id = slot(&pool, stored.id, "c", "manual", OffsetDateTime::now_utc()).await;
    workflows::claim(&pool, OffsetDateTime::now_utc())
        .await
        .expect("claim");

    let closed = workflows::close_interrupted(&pool).await.expect("close");

    assert_eq!(closed, 1);
    assert_eq!(state_of(&pool, id).await, "failed");
}

// --- steps and triggers added by migration 0109 -----------------------------------------------------------------

use agent_workflow::Progress;
use agent_workflow::step::{Compare, Predicate};
use genuine_dev::infra::agent::workflow_checks;
use genuine_dev::infra::agent::workflows::{Resume, StepRecord};

async fn draft(pool: &PgPool, slug: &str, quiet_days: i32) -> Uuid {
    sqlx::query_scalar(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, updated_at) \
         values (gen_random_uuid(), $1, 'post', $2, 'x', '<p>x</p>', 'draft', now() - make_interval(days => $3)) returning id",
    )
    .bind(slug)
    .bind(format!("Title of {slug}"))
    .bind(quiet_days)
    .fetch_one(pool)
    .await
    .expect("draft")
}

async fn turn_on(pool: &PgPool, workflow: &Workflow) -> workflows::Stored {
    workflows::save(pool, workflow).await.expect("save");
    workflows::set_enabled(pool, &workflow.name, true)
        .await
        .expect("on");
    workflows::get(pool, &workflow.name)
        .await
        .expect("get")
        .expect("saved")
}

async fn slots_of(pool: &PgPool, workflow: Uuid, trigger: &str) -> i64 {
    sqlx::query_scalar(
        "select count(*) from agent_workflow_slots where workflow_id = $1 and trigger = $2",
    )
    .bind(workflow)
    .bind(trigger)
    .fetch_one(pool)
    .await
    .expect("count")
}

#[tokio::test]
async fn a_run_asleep_in_a_wait_survives_a_restart_and_wakes_where_it_stopped_on_the_version_it_began_with()
 {
    let pool = fresh_database().await;
    let mut workflow = routine("sleeper", Trigger::Manual);
    let stored = workflows::save(&pool, &workflow).await.expect("save");
    let id = slot(&pool, stored.id, "s", "manual", OffsetDateTime::now_utc()).await;
    workflows::claim(&pool, OffsetDateTime::now_utc())
        .await
        .expect("claim");
    let wake_at = OffsetDateTime::now_utc() + Duration::minutes(30);
    let resume = Resume {
        progress: Progress {
            at: 1,
            previous: "what it said".into(),
            ..Progress::default()
        },
        thread: Uuid::now_v7(),
        spent: 1_234,
        waiting: false,
        outside_text: true,
    };

    assert!(
        workflows::sleep(&pool, id, wake_at, &resume)
            .await
            .expect("sleep")
    );
    workflow.description = "Edited while it slept".into();
    workflows::save(&pool, &workflow).await.expect("edit");
    let closed = workflows::close_interrupted(&pool).await.expect("restart");
    let early = workflows::wake_due(&pool, OffsetDateTime::now_utc())
        .await
        .expect("early");
    let woken = workflows::wake_due(&pool, wake_at + Duration::seconds(1))
        .await
        .expect("wake");
    let again = workflows::wake_due(&pool, wake_at + Duration::seconds(2))
        .await
        .expect("again");

    assert_eq!(closed, 0, "a sleeping slot is not a cut-off run");
    assert!(early.is_empty() && again.is_empty());
    assert_eq!(woken.len(), 1);
    let start = &woken[0];
    assert_eq!(start.slot, id);
    assert_eq!(start.stored.workflow.description, "A test routine");
    let kept = start.resume.as_ref().expect("resume");
    assert_eq!(
        (
            kept.progress.at,
            kept.progress.previous.as_str(),
            kept.spent
        ),
        (1, "what it said", 1_234)
    );
    assert_eq!(state_of(&pool, id).await, "running");
}

#[tokio::test]
async fn a_sleeping_run_counts_as_still_running_for_the_overlap_rule_and_switching_off_stops_it() {
    let pool = fresh_database().await;
    let stored = workflows::save(&pool, &routine("napper", Trigger::Manual))
        .await
        .expect("save");
    let first = slot(&pool, stored.id, "a", "manual", OffsetDateTime::now_utc()).await;
    workflows::claim(&pool, OffsetDateTime::now_utc())
        .await
        .expect("claim");
    let resume = Resume {
        progress: Progress::default(),
        thread: Uuid::now_v7(),
        spent: 0,
        waiting: false,
        outside_text: false,
    };
    workflows::sleep(
        &pool,
        first,
        OffsetDateTime::now_utc() + Duration::hours(1),
        &resume,
    )
    .await
    .expect("sleep");
    let second = slot(&pool, stored.id, "b", "manual", OffsetDateTime::now_utc()).await;

    let claimed = workflows::claim(&pool, OffsetDateTime::now_utc())
        .await
        .expect("claim");

    assert!(
        claimed.start.is_empty(),
        "the default overlap rule skips while the last run sleeps"
    );
    assert_eq!(state_of(&pool, second).await, "skipped");
    workflows::set_enabled(&pool, "napper", true)
        .await
        .expect("on");
    workflows::set_enabled(&pool, "napper", false)
        .await
        .expect("off");
    assert_eq!(state_of(&pool, first).await, "stopped");
    let woken = workflows::wake_due(&pool, OffsetDateTime::now_utc() + Duration::hours(2))
        .await
        .expect("wake");
    assert!(woken.is_empty());
}

#[tokio::test]
async fn an_idle_trigger_starts_one_run_per_quiet_spell_and_leaves_a_draft_that_was_already_quiet()
{
    let pool = fresh_database().await;
    let stored = turn_on(&pool, &routine("nudge", Trigger::Idle { days: 14 })).await;
    // Quiet for 20 days before the routine was switched on: not nudged by surprise.
    draft(&pool, "old-news", 20).await;
    assert_eq!(
        workflows::make_idle_slots(&pool, OffsetDateTime::now_utc())
            .await
            .expect("none"),
        0
    );
    // Went quiet for 14 days a moment after it was switched on (simulated by moving the switch-on time back).
    sqlx::query(
        "update agent_workflows set schedule_from = now() - interval '3 days' where id = $1",
    )
    .bind(stored.id)
    .execute(&pool)
    .await
    .expect("back-date");
    let fresh = draft(&pool, "just-quiet", 15).await;

    let first = workflows::make_idle_slots(&pool, OffsetDateTime::now_utc())
        .await
        .expect("first");
    let second = workflows::make_idle_slots(&pool, OffsetDateTime::now_utc())
        .await
        .expect("second");

    assert_eq!((first, second), (1, 0));
    let event: serde_json::Value = sqlx::query_scalar(
        "select event from agent_workflow_slots where workflow_id = $1 and trigger = 'idle'",
    )
    .bind(stored.id)
    .fetch_one(&pool)
    .await
    .expect("event");
    assert_eq!(event["slug"], "just-quiet");
    // Edited, then quiet again: a new spell, a new run.
    sqlx::query(
        "update documents set updated_at = now() - interval '14 days 1 minute' where id = $1",
    )
    .bind(fresh)
    .execute(&pool)
    .await
    .expect("touch");
    assert_eq!(
        workflows::make_idle_slots(&pool, OffsetDateTime::now_utc())
            .await
            .expect("again"),
        1
    );
}

#[tokio::test]
async fn a_state_trigger_fires_when_its_question_turns_true_and_not_while_it_stays_true() {
    let pool = fresh_database().await;
    let trigger = Trigger::State {
        check: workflow_checks::DRAFTS_STALE.into(),
        args: [("days".to_owned(), 14)].into(),
        when: Predicate::Compare {
            fact: "count".into(),
            op: Compare::Gte,
            value: 1,
        },
    };
    let stored = turn_on(&pool, &routine("watcher", trigger)).await;
    let look = |minutes: i64| OffsetDateTime::now_utc() + Duration::minutes(minutes);

    let baseline = workflows::make_state_slots(&pool, look(0))
        .await
        .expect("baseline");
    draft(&pool, "gone-quiet", 30).await;
    let too_soon = workflows::make_state_slots(&pool, look(0))
        .await
        .expect("too soon");
    let crossed = workflows::make_state_slots(&pool, look(2))
        .await
        .expect("crossed");
    let still = workflows::make_state_slots(&pool, look(4))
        .await
        .expect("still");

    assert_eq!((baseline, too_soon, crossed, still), (0, 0, 1, 0));
    assert_eq!(slots_of(&pool, stored.id, "state").await, 1);
}

#[tokio::test]
async fn a_state_trigger_that_already_holds_when_switched_on_waits_for_the_next_crossing() {
    let pool = fresh_database().await;
    draft(&pool, "already-quiet", 30).await;
    let trigger = Trigger::State {
        check: workflow_checks::DRAFTS_STALE.into(),
        args: BTreeMap::new(),
        when: Predicate::Compare {
            fact: "count".into(),
            op: Compare::Gt,
            value: 0,
        },
    };
    let stored = turn_on(&pool, &routine("already", trigger)).await;

    let first = workflows::make_state_slots(&pool, OffsetDateTime::now_utc())
        .await
        .expect("first");
    let later =
        workflows::make_state_slots(&pool, OffsetDateTime::now_utc() + Duration::minutes(5))
            .await
            .expect("later");

    assert_eq!((first, later), (0, 0));
    assert_eq!(slots_of(&pool, stored.id, "state").await, 0);
}

#[tokio::test]
async fn a_finished_routine_starts_the_one_that_follows_it_once_and_the_chain_stops_at_two_hops() {
    let pool = fresh_database().await;
    let first = turn_on(&pool, &routine("first", Trigger::Manual)).await;
    let second = turn_on(
        &pool,
        &routine(
            "second",
            Trigger::Chained {
                after: "first".into(),
            },
        ),
    )
    .await;
    let slot_id = Uuid::now_v7();

    let made = workflows::make_chained_slots(&pool, &first, slot_id, 0, "what first said", false)
        .await
        .expect("chain");
    let repeated =
        workflows::make_chained_slots(&pool, &first, slot_id, 0, "what first said", false)
            .await
            .expect("again");
    let too_deep = workflows::make_chained_slots(&pool, &first, Uuid::now_v7(), 2, "x", false)
        .await
        .expect("deep");

    assert_eq!((made, repeated, too_deep), (1, 0, 0));
    let event: serde_json::Value =
        sqlx::query_scalar("select event from agent_workflow_slots where workflow_id = $1")
            .bind(second.id)
            .fetch_one(&pool)
            .await
            .expect("event");
    assert_eq!(event["result"], "what first said");
    assert_eq!(event["depth"], 1);
}

#[tokio::test]
async fn recordings_give_a_dry_run_the_last_answer_and_the_average_cost_of_each_agent_step() {
    let pool = fresh_database().await;
    let stored = workflows::save(&pool, &routine("recorded", Trigger::Manual))
        .await
        .expect("save");
    let id = slot(&pool, stored.id, "r", "manual", OffsetDateTime::now_utc()).await;
    for (answer, cost) in [("old", 10_000), ("newer", 30_000)] {
        workflows::record_step(
            &pool,
            StepRecord {
                slot: id,
                step_id: "look",
                kind: "agent",
                outcome: "ok",
                detail: "",
                answer: Some(answer),
                cost_micros: cost,
            },
        )
        .await
        .expect("record");
    }
    workflows::record_step(
        &pool,
        StepRecord {
            slot: id,
            step_id: "look",
            kind: "agent",
            outcome: "failed",
            detail: "busy",
            answer: None,
            cost_micros: 0,
        },
    )
    .await
    .expect("failed");

    let recorded = workflows::recordings(&pool, stored.id)
        .await
        .expect("recordings");

    assert_eq!(
        recorded.answers.get("look").map(String::as_str),
        Some("newer")
    );
    assert_eq!(recorded.micros.get("look"), Some(&20_000));
}

#[tokio::test]
async fn the_checks_count_drafts_comments_and_insights_without_changing_anything() {
    let pool = fresh_database().await;
    draft(&pool, "quiet", 30).await;
    draft(&pool, "busy", 1).await;

    let stale = workflow_checks::run(
        &pool,
        workflow_checks::DRAFTS_STALE,
        &[("days".to_owned(), 14)].into(),
    )
    .await
    .expect("stale");
    let recent = workflow_checks::run(&pool, workflow_checks::DRAFTS_RECENT, &BTreeMap::new())
        .await
        .expect("recent");
    let comments = workflow_checks::run(&pool, workflow_checks::COMMENTS_NEW, &BTreeMap::new())
        .await
        .expect("comments");
    let insights = workflow_checks::run(&pool, workflow_checks::INSIGHTS_OPEN, &BTreeMap::new())
        .await
        .expect("insights");
    let unknown = workflow_checks::run(&pool, "no.such", &BTreeMap::new()).await;

    assert_eq!(
        (stale.facts["count"], stale.items.as_slice()),
        (1, ["quiet".to_owned()].as_slice())
    );
    assert_eq!(recent.items, ["busy"]);
    assert_eq!(comments.facts["count"], 0);
    assert_eq!(insights.facts["count"], 0);
    assert!(unknown.is_err());
}

fn quiet_around_now() -> Switches {
    let now = OffsetDateTime::now_utc();
    let clock = |at: OffsetDateTime| format!("{:02}:{:02}", at.hour(), at.minute());
    Switches {
        quiet: Some(QuietHours {
            from: clock(now - Duration::hours(1)),
            to: clock(now + Duration::hours(1)),
            zone: "UTC".into(),
        }),
        ..Switches::default()
    }
}

#[tokio::test]
async fn pausing_drops_what_came_due_by_itself_quiet_hours_hold_it_and_a_press_of_run_always_starts()
 {
    let pool = fresh_database().await;
    let stored = turn_on(&pool, &routine("daily", Trigger::Manual)).await;
    let now = OffsetDateTime::now_utc();
    let by_event = slot(&pool, stored.id, "e1", "event", now).await;
    let pressed = slot(&pool, stored.id, "m1", "manual", now).await;

    workflows::save_switches(
        &pool,
        &Switches {
            paused: true,
            ..Switches::default()
        },
    )
    .await
    .expect("pause");
    let paused = workflows::claim(&pool, now).await.expect("claim");

    assert_eq!(state_of(&pool, by_event).await, "skipped");
    assert_eq!(
        paused
            .start
            .iter()
            .map(|start| start.slot)
            .collect::<Vec<_>>(),
        [pressed]
    );

    let held = slot(&pool, stored.id, "e2", "event", now).await;
    workflows::finish(&pool, &stored, pressed, Ended::Done(String::new()))
        .await
        .expect("finish");
    workflows::save_switches(&pool, &quiet_around_now())
        .await
        .expect("quiet");
    let quiet = workflows::claim(&pool, now).await.expect("claim");
    assert!(quiet.start.is_empty());
    assert_eq!(
        state_of(&pool, held).await,
        "due",
        "quiet hours delay, they do not drop"
    );

    workflows::save_switches(&pool, &Switches::default())
        .await
        .expect("open");
    let open = workflows::claim(&pool, now).await.expect("claim");
    assert_eq!(
        open.start
            .iter()
            .map(|start| start.slot)
            .collect::<Vec<_>>(),
        [held]
    );
}

#[tokio::test]
async fn runs_that_start_by_themselves_stop_when_their_share_of_the_monthly_cap_is_spent() {
    let pool = fresh_database().await;
    let stored = turn_on(&pool, &routine("spender", Trigger::Manual)).await;
    let now = OffsetDateTime::now_utc();
    let earlier = slot(&pool, stored.id, "e1", "event", now - Duration::minutes(5)).await;
    sqlx::query("update agent_workflow_slots set state = 'done', started_at = now(), cost_micros = 50_000_000 where id = $1")
        .bind(earlier)
        .execute(&pool)
        .await
        .expect("spent");
    let next = slot(&pool, stored.id, "e2", "event", now).await;

    let claimed = workflows::claim(&pool, now).await.expect("claim");

    assert!(claimed.start.is_empty());
    assert_eq!(state_of(&pool, next).await, "skipped");
    let note: Option<String> =
        sqlx::query_scalar("select note from agent_workflow_slots where id = $1")
            .bind(next)
            .fetch_one(&pool)
            .await
            .expect("note");
    assert!(note.is_some_and(|note| note.contains("share")));
}

#[tokio::test]
async fn a_schedule_slot_is_nudged_by_a_steady_jitter_of_under_a_minute() {
    let pool = fresh_database().await;
    let stored = turn_on(
        &pool,
        &routine(
            "jittery",
            Trigger::Schedule {
                rule: "* * * * *".into(),
                zone: "UTC".into(),
            },
        ),
    )
    .await;
    sqlx::query(
        "update agent_workflows set schedule_from = now() - interval '10 minutes' where id = $1",
    )
    .bind(stored.id)
    .execute(&pool)
    .await
    .expect("age");

    workflows::make_schedule_slots(&pool, OffsetDateTime::now_utc())
        .await
        .expect("make");

    let late: i64 = sqlx::query_scalar(
        "select count(*) from agent_workflow_slots where workflow_id = $1 and due_at - date_trunc('minute', due_at) > interval '45 seconds'",
    )
    .bind(stored.id)
    .fetch_one(&pool)
    .await
    .expect("late");
    let moved: i64 = sqlx::query_scalar(
        "select count(*) from agent_workflow_slots where workflow_id = $1 and due_at <> date_trunc('minute', due_at)",
    )
    .bind(stored.id)
    .fetch_one(&pool)
    .await
    .expect("moved");
    assert_eq!(late, 0);
    assert!(moved > 0, "some of ten slots are moved off the minute");
}

#[tokio::test]
async fn an_inbound_call_needs_the_right_token_makes_one_slot_per_key_and_stops_at_the_hourly_limit()
 {
    let pool = fresh_database().await;
    let stored = turn_on(&pool, &routine("hook", Trigger::Inbound)).await;
    let token = workflows::make_inbound_token(&pool, "hook")
        .await
        .expect("token")
        .expect("an inbound routine");

    let wrong = workflows::take_inbound(&pool, "hook", "wfk_nope", json!({}), None)
        .await
        .expect("wrong");
    let first = workflows::take_inbound(&pool, "hook", &token, json!({ "n": 1 }), Some("k1"))
        .await
        .expect("first");
    let repeated = workflows::take_inbound(&pool, "hook", &token, json!({ "n": 1 }), Some("k1"))
        .await
        .expect("repeated");

    assert_eq!(wrong, workflows::InboundResult::Refused);
    assert_eq!(first, workflows::InboundResult::Accepted);
    assert_eq!(repeated, workflows::InboundResult::Accepted);
    assert_eq!(slots_of(&pool, stored.id, "inbound").await, 1);
    let kept: String =
        sqlx::query_scalar("select token_hash from agent_workflow_tokens where workflow_id = $1")
            .bind(stored.id)
            .fetch_one(&pool)
            .await
            .expect("hash");
    assert!(!kept.contains(&token), "only a hash of the token is stored");

    for n in 0..workflows::INBOUND_PER_HOUR {
        workflows::take_inbound(&pool, "hook", &token, json!({}), Some(&format!("more-{n}")))
            .await
            .expect("call");
    }
    let limited = workflows::take_inbound(&pool, "hook", &token, json!({}), Some("one-too-many"))
        .await
        .expect("limited");
    assert_eq!(limited, workflows::InboundResult::Limited);

    workflows::revoke_inbound_token(&pool, "hook")
        .await
        .expect("revoke");
    let revoked = workflows::take_inbound(&pool, "hook", &token, json!({}), Some("late"))
        .await
        .expect("revoked");
    assert_eq!(revoked, workflows::InboundResult::Refused);
}

#[tokio::test]
async fn only_an_inbound_routine_gets_a_token_and_a_switched_off_one_answers_no_one() {
    let pool = fresh_database().await;
    workflows::save(&pool, &routine("plain", Trigger::Manual))
        .await
        .expect("save");
    workflows::save(&pool, &routine("sleeping-hook", Trigger::Inbound))
        .await
        .expect("save");

    let none = workflows::make_inbound_token(&pool, "plain")
        .await
        .expect("plain");
    let token = workflows::make_inbound_token(&pool, "sleeping-hook")
        .await
        .expect("token")
        .expect("inbound");
    let off = workflows::take_inbound(&pool, "sleeping-hook", &token, json!({}), None)
        .await
        .expect("off");

    assert!(none.is_none());
    assert_eq!(off, workflows::InboundResult::Refused);
}

#[tokio::test]
async fn an_earlier_version_is_restored_as_a_new_version_and_the_diff_names_what_changed() {
    let pool = fresh_database().await;
    let mut workflow = routine("edited", Trigger::Manual);
    workflows::save(&pool, &workflow).await.expect("v1");
    workflow.description = "A second wording".into();
    workflows::save(&pool, &workflow).await.expect("v2");

    let listed = workflows::versions(&pool, "edited")
        .await
        .expect("versions");
    let first = listed.iter().find(|row| row.version == 1).expect("v1");
    let restored = workflows::save(&pool, &first.workflow)
        .await
        .expect("restore");
    let after = workflows::versions(&pool, "edited")
        .await
        .expect("versions");

    assert_eq!(
        listed.iter().map(|row| row.version).collect::<Vec<_>>(),
        [2, 1]
    );
    assert_eq!(restored.version, 3);
    assert_eq!(after.len(), 3);
    assert_eq!(
        after[0].hash, first.hash,
        "the restored text is the old text exactly"
    );
    let changes = agent_workflow::diff(&listed[1].workflow, &listed[0].workflow);
    assert_eq!(changes.len(), 1);
}
