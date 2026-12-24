//! The run index against a real Postgres (migration 0084): what a restart carries on, and that only one process can.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use genuine_dev::infra::agent::chat_mode::ChatMode;
use genuine_dev::infra::agent::dials::Standing;
use genuine_dev::infra::agent::run_index::{self, Audience, MAX_RESUMES};
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

async fn step(pool: &PgPool, run: Uuid) {
    sqlx::query("insert into agent_run_steps (run_id, seq, at_ms, kind, payload) values ($1, 0, 0, 'start', '{}')")
        .bind(run)
        .execute(pool)
        .await
        .expect("step");
}

async fn state(pool: &PgPool, run: Uuid) -> String {
    sqlx::query_scalar("select state from agent_runs where id = $1")
        .bind(run)
        .fetch_one(pool)
        .await
        .expect("state")
}

#[tokio::test]
async fn a_restart_carries_on_only_the_owners_runs_that_have_begun_and_were_not_tried_too_often() {
    let pool = fresh_database().await;
    let owner = Uuid::now_v7();
    let (mine, guest, empty, done, tired) = (
        Uuid::now_v7(),
        Uuid::now_v7(),
        Uuid::now_v7(),
        Uuid::now_v7(),
        Uuid::now_v7(),
    );
    for run in [mine, empty, done, tired] {
        run_index::register(&pool, run, Audience::Admin, Some(owner), None)
            .await
            .expect("register");
    }
    run_index::register(&pool, guest, Audience::Guest, None, None)
        .await
        .expect("register");
    for run in [mine, guest, done, tired] {
        step(&pool, run).await;
    }
    run_index::finish(&pool, done, "finished", None)
        .await
        .expect("finish");
    sqlx::query("update agent_runs set resumes = $2 where id = $1")
        .bind(tired)
        .bind(MAX_RESUMES)
        .execute(&pool)
        .await
        .expect("tire");

    let found = run_index::unfinished(&pool).await.expect("unfinished");

    assert_eq!(found.iter().map(|r| r.id).collect::<Vec<_>>(), vec![mine]);
    for run in [guest, empty, tired] {
        assert_eq!(state(&pool, run).await, "interrupted");
    }
    assert_eq!(state(&pool, done).await, "finished");
}

#[tokio::test]
async fn a_chat_is_carried_on_in_its_mode_and_a_run_that_goes_on_well_is_not_given_up() {
    let pool = fresh_database().await;
    let run = Uuid::now_v7();
    run_index::register_chat(
        &pool,
        run,
        Uuid::now_v7(),
        None,
        ChatMode::Auto,
        &Standing::default(),
    )
    .await
    .expect("register");
    step(&pool, run).await;

    // More restarts than a run may fail: each time it was still waiting for the owner, and well.
    for _ in 0..=MAX_RESUMES {
        let found = run_index::unfinished(&pool).await.expect("unfinished");
        assert_eq!(found[0].mode.as_deref(), Some("auto"));
        assert!(run_index::claim(&pool, &found[0]).await.expect("claim"));
        run_index::carried_on_well(&pool, run).await.expect("well");
    }
    assert_eq!(state(&pool, run).await, "running");
}

#[tokio::test]
async fn only_one_process_can_claim_a_run_and_a_first_ending_is_kept() {
    let pool = fresh_database().await;
    let run = Uuid::now_v7();
    run_index::register(&pool, run, Audience::Admin, Some(Uuid::now_v7()), None)
        .await
        .expect("register");
    step(&pool, run).await;
    let seen_by_both = run_index::unfinished(&pool).await.expect("unfinished");
    let first = &seen_by_both[0];

    assert!(run_index::claim(&pool, first).await.expect("claim"));
    assert!(
        !run_index::claim(&pool, first).await.expect("claim"),
        "the second process must lose"
    );

    run_index::finish(&pool, run, "stopped", None)
        .await
        .expect("finish");
    run_index::finish(&pool, run, "finished", None)
        .await
        .expect("finish");
    assert_eq!(state(&pool, run).await, "stopped");
}

#[tokio::test]
async fn trimming_deletes_the_steps_of_old_finished_runs_and_nothing_a_restart_could_still_use() {
    use genuine_dev::infra::agent::retention::trim_step_logs;

    let pool = fresh_database().await;
    let (old_done, new_done, old_running, old_unindexed) = (
        Uuid::now_v7(),
        Uuid::now_v7(),
        Uuid::now_v7(),
        Uuid::now_v7(),
    );
    for run in [old_done, new_done, old_running] {
        run_index::register(&pool, run, Audience::Guest, None, None)
            .await
            .expect("register");
    }
    sqlx::query("insert into agent_runs (id) values ($1)")
        .bind(old_unindexed)
        .execute(&pool)
        .await
        .expect("a run from before the index");
    for run in [old_done, new_done, old_running, old_unindexed] {
        step(&pool, run).await;
    }
    for run in [old_done, new_done] {
        run_index::finish(&pool, run, "finished", None)
            .await
            .expect("finish");
    }
    sqlx::query("update agent_runs set created_at = now() - interval '40 days', ended_at = case when state = 'running' then null else now() - interval '35 days' end where id = any($1)")
        .bind(vec![old_done, old_running, old_unindexed])
        .execute(&pool)
        .await
        .expect("age");

    let trimmed = trim_step_logs(&pool, 30).await.expect("trim");

    let left: Vec<Uuid> = sqlx::query_scalar("select distinct run_id from agent_run_steps")
        .fetch_all(&pool)
        .await
        .expect("left");
    assert_eq!(
        trimmed, 2,
        "the old finished run and the old run nothing indexed"
    );
    assert!(left.contains(&new_done) && left.contains(&old_running));
    assert_eq!(left.len(), 2);
}

#[tokio::test]
async fn a_child_run_remembers_its_parent_and_is_never_carried_on_by_a_restart() {
    let pool = fresh_database().await;
    let (parent, child) = (Uuid::now_v7(), Uuid::now_v7());
    run_index::register(&pool, parent, Audience::Admin, Some(Uuid::now_v7()), None)
        .await
        .expect("register");
    run_index::register_child(&pool, child, Some(parent))
        .await
        .expect("register child");
    step(&pool, parent).await;
    step(&pool, child).await;

    let found = run_index::unfinished(&pool).await.expect("unfinished");

    assert_eq!(
        found.iter().map(|run| run.id).collect::<Vec<_>>(),
        vec![parent]
    );
    assert_eq!(state(&pool, child).await, "interrupted");
    let recorded: Option<Uuid> =
        sqlx::query_scalar("select parent_run_id from agent_runs where id = $1")
            .bind(child)
            .fetch_one(&pool)
            .await
            .expect("parent");
    assert_eq!(recorded, Some(parent));
}

#[tokio::test]
async fn a_runs_summary_goes_a_year_after_it_ended_and_never_while_it_has_steps_or_a_child() {
    use genuine_dev::infra::agent::retention::trim_summaries;

    let pool = fresh_database().await;
    let (old, recent, with_steps, parent, child) = (
        Uuid::now_v7(),
        Uuid::now_v7(),
        Uuid::now_v7(),
        Uuid::now_v7(),
        Uuid::now_v7(),
    );
    for run in [old, recent, with_steps, parent] {
        run_index::register(&pool, run, Audience::Guest, None, None)
            .await
            .expect("register");
    }
    run_index::register_child(&pool, child, Some(parent))
        .await
        .expect("register child");
    step(&pool, with_steps).await;
    for run in [old, recent, with_steps, parent, child] {
        run_index::finish(&pool, run, "finished", None)
            .await
            .expect("finish");
    }
    sqlx::query("update agent_runs set ended_at = now() - interval '400 days' where id = any($1)")
        .bind(vec![old, with_steps, parent, child])
        .execute(&pool)
        .await
        .expect("age");

    let first = trim_summaries(&pool, 365).await.expect("trim");
    let second = trim_summaries(&pool, 365).await.expect("trim again");

    let left: Vec<Uuid> = sqlx::query_scalar("select id from agent_runs")
        .fetch_all(&pool)
        .await
        .expect("left");
    assert_eq!(
        (first, second),
        (2, 1),
        "old and the child, then the parent"
    );
    assert!(left.contains(&recent) && left.contains(&with_steps));
    assert_eq!(left.len(), 2);
}
