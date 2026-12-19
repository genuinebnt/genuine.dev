//! The run index against a real Postgres (migration 0084): what a restart carries on, and that only one process can.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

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
    let (pool, _keep) = fresh_database().await;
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
    run_index::finish(&pool, done, "finished")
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
async fn only_one_process_can_claim_a_run_and_a_first_ending_is_kept() {
    let (pool, _keep) = fresh_database().await;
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

    run_index::finish(&pool, run, "stopped")
        .await
        .expect("finish");
    run_index::finish(&pool, run, "finished")
        .await
        .expect("finish");
    assert_eq!(state(&pool, run).await, "stopped");
}
