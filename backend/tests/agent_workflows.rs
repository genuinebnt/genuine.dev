//! Saved routines against a real Postgres (migration 0098): versions, the slots a schedule and an event make, what a pass over
//! the due slots decides, and a routine that keeps failing switching itself off.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use agent_workflow::{Limits, Missed, Overlap, Step, Trigger, Workflow};
use genuine_dev::infra::agent::workflows::{self, Ended, WorkflowEvents};
use genuine_dev::infra::events::{self, Consumer, Event};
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
