//! Quota counting against a real Postgres (migration 0094): what an audience has used in the last day and minute.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use agent_domain::Quota;
use genuine_dev::error::AppError;
use genuine_dev::infra::agent::assistant::Audience;
use genuine_dev::infra::agent::quota::{self, Used};
use genuine_dev::infra::agent::run_index::{self, Audience as Indexed};
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

async fn call(pool: &PgPool, feature: &str, tokens: i64, cost_usd: f64, days_ago: i32) {
    sqlx::query(
        "insert into ai_calls (feature, label, input_tokens, output_tokens, cost_usd, created_at) \
         values ($1, 'test', $2, 0, $3, now() - make_interval(days => $4))",
    )
    .bind(feature)
    .bind(tokens)
    .bind(cost_usd)
    .bind(days_ago)
    .execute(pool)
    .await
    .expect("call");
}

async fn run_with_tool_calls(pool: &PgPool, audience: Indexed, calls: i64) {
    let run = Uuid::now_v7();
    run_index::register(pool, run, audience, None, None)
        .await
        .expect("register");
    for seq in 0..calls {
        sqlx::query(
            "insert into agent_run_steps (run_id, seq, at_ms, kind, payload) \
             values ($1, $2, 0, 'tool_result', '{}')",
        )
        .bind(run)
        .bind(seq)
        .execute(pool)
        .await
        .expect("step");
    }
}

#[tokio::test]
async fn the_days_runs_and_spend_are_counted_for_the_audience_alone_and_old_ones_fall_away() {
    let pool = fresh_database().await;
    run_with_tool_calls(&pool, Indexed::Guest, 0).await;
    run_with_tool_calls(&pool, Indexed::Guest, 0).await;
    run_with_tool_calls(&pool, Indexed::Admin, 0).await;
    call(&pool, "companion", 700, 0.25, 0).await;
    call(&pool, "companion", 5_000, 9.0, 3).await;
    call(&pool, "agent", 900, 0.5, 0).await;
    let quota = Quota {
        runs_per_day: Some(2),
        tokens_per_day: Some(10_000),
        cost_micros_per_day: Some(10_000_000),
        tool_calls_per_minute: None,
    };

    let used = quota::measure(&pool, Audience::Guest, &quota, true)
        .await
        .expect("measure");

    assert_eq!(
        used,
        Used {
            runs: 2,
            tokens: 700,
            cost_micros: 250_000,
            tool_calls: 0
        }
    );
    let refused = quota::admit_start(&pool, Audience::Guest, &quota).await;
    assert!(matches!(refused, Err(AppError::AiRateLimited(_))));
    quota::admit_start(&pool, Audience::Admin, &quota)
        .await
        .expect("the owner has one run of two");
}

#[tokio::test]
async fn tool_calls_in_the_last_minute_are_counted_for_the_audience_alone() {
    let pool = fresh_database().await;
    run_with_tool_calls(&pool, Indexed::Guest, 3).await;
    run_with_tool_calls(&pool, Indexed::Admin, 5).await;
    sqlx::query(
        "update agent_run_steps set recorded_at = now() - interval '5 minutes' where seq = 0",
    )
    .execute(&pool)
    .await
    .expect("age");
    let quota = Quota {
        tool_calls_per_minute: Some(100),
        ..Quota::default()
    };

    let used = quota::measure(&pool, Audience::Guest, &quota, false)
        .await
        .expect("measure");

    assert_eq!(used.tool_calls, 2);
}

#[tokio::test]
async fn a_spent_day_denies_the_next_model_call_without_waiting() {
    let pool = fresh_database().await;
    call(&pool, "companion", 50, 4.0, 0).await;
    let quota = Quota {
        cost_micros_per_day: Some(3_000_000),
        ..Quota::default()
    };

    assert!(!quota::admit_step(&pool, Audience::Guest, &quota).await);
    assert!(quota::admit_step(&pool, Audience::Admin, &quota).await);
}
