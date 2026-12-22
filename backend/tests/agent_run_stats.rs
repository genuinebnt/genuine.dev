//! The usual duration of the owner's longer runs, read from the run index and the run log.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `agent_pack_switches.rs`.

mod support;

use genuine_dev::infra::agent::run_stats::of_agent;
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

/// A finished run of `agent` that took `seconds`, costing `cost_micros` in one model step, optionally with the owner's answer.
async fn finished_run(
    pool: &PgPool,
    agent: Option<&str>,
    seconds: i64,
    cost_micros: i64,
    asked_owner: bool,
) {
    let run = Uuid::new_v4();
    sqlx::query(
        "insert into agent_runs (id, audience, agent, state, created_at, ended_at)
         values ($1, 'admin', $2, 'finished', now() - make_interval(secs => $3 + 1), now() - interval '1 second')",
    )
    .bind(run)
    .bind(agent)
    .bind(seconds as f64)
    .execute(pool)
    .await
    .expect("run");
    let mut seq = 0_i64;
    let mut step = async |kind: &str, payload: serde_json::Value| {
        sqlx::query("insert into agent_run_steps (run_id, seq, at_ms, kind, payload) values ($1, $2, 0, $3, $4)")
            .bind(run)
            .bind(seq)
            .bind(kind)
            .bind(payload)
            .execute(pool)
            .await
            .expect("step");
        seq += 1;
    };
    step(
        "model_finished",
        serde_json::json!({ "event": { "event": "model_finished", "usage": { "cost_micros": cost_micros }, "calls": [] } }),
    )
    .await;
    if asked_owner {
        step(
            "owner_decision",
            serde_json::json!({ "event": { "event": "owner_decision" } }),
        )
        .await;
    }
}

#[tokio::test]
async fn the_range_is_read_from_the_longer_runs_that_did_not_wait_for_the_owner() {
    let pool = fresh_database().await;
    for seconds in [20, 30, 40, 50, 60] {
        finished_run(&pool, None, seconds, 30_000, false).await;
    }
    // Quick answers say nothing about a wait that has already lasted ten seconds, and a run that waited for the owner's yes
    // measures the owner.
    for _ in 0..10 {
        finished_run(&pool, None, 2, 1_000, false).await;
    }
    finished_run(&pool, None, 600, 900_000, true).await;

    let estimate = of_agent(&pool, "assistant")
        .await
        .expect("read")
        .expect("enough runs");

    assert_eq!(estimate.runs, 5);
    assert!(
        (39_000..=41_000).contains(&estimate.p50_ms),
        "{}",
        estimate.p50_ms
    );
    assert!(
        (55_000..=57_500).contains(&estimate.p90_ms),
        "{}",
        estimate.p90_ms
    );
    assert_eq!(estimate.cost_p50_micros, 30_000);
}

#[tokio::test]
async fn too_little_history_gives_no_range_and_another_agents_runs_are_not_counted() {
    let pool = fresh_database().await;
    for seconds in [20, 30, 40, 50] {
        finished_run(&pool, None, seconds, 1, false).await;
    }
    for seconds in [20, 30, 40, 50, 60, 70] {
        finished_run(&pool, Some("verifier"), seconds, 1, false).await;
    }

    assert_eq!(of_agent(&pool, "assistant").await.expect("read"), None);
    assert!(of_agent(&pool, "verifier").await.expect("read").is_some());
}
