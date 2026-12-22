//! Assistant runs and pages hold connections of their own (plan §23): whatever one side does, the other goes on answering.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use std::time::Duration;

use agent_core::RunId;
use agent_ports::Inbound;
use agent_runtime::capacity::Class;
use axum::body::{Body, to_bytes};
use axum::http::{Request, StatusCode};
use axum::response::Response;
use genuine_dev::api::AppState;
use genuine_dev::api::auth::encode_jwt;
use genuine_dev::domain::{AiFeature, AiFeatures};
use genuine_dev::infra::ai;
use genuine_dev::infra::ai_usage;
use serde_json::{Value, json};
use sqlx::pool::PoolConnection;
use sqlx::{PgPool, Postgres};
use tower::ServiceExt;
use uuid::Uuid;

use support::fresh_database;

/// Longer than any answer here takes and far shorter than the pool's own half minute of waiting for a connection.
const PATIENCE: Duration = Duration::from_secs(10);

/// A site whose assistant is on, with a key no provider would take: nothing here reaches one.
async fn site() -> AppState {
    let pool = fresh_database().await;
    let features = AiFeatures {
        enabled_opt_in: [AiFeature::Agent].into(),
        monthly_cap_cents: 1_000,
        ..AiFeatures::default()
    };
    for (key, value) in [
        (
            ai_usage::SETTINGS_KEY,
            serde_json::to_value(&features).expect("features"),
        ),
        (
            ai::SETTINGS_KEY,
            json!({ "provider": "anthropic", "model": "none", "api_key": "not-a-key" }),
        ),
    ] {
        sqlx::query("insert into site_settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value")
            .bind(key)
            .bind(value)
            .execute(&pool)
            .await
            .expect("saved");
    }
    AppState::new(pool)
}

/// Every connection `pool` may open, held until dropped.
async fn hold_all(pool: &PgPool) -> Vec<PoolConnection<Postgres>> {
    let mut held = Vec::new();
    for _ in 0..pool.options().get_max_connections() {
        held.push(pool.acquire().await.expect("a connection"));
    }
    held
}

async fn send(state: &AppState, request: Request<Body>) -> Response {
    tokio::time::timeout(
        PATIENCE,
        genuine_dev::api::router()
            .with_state(state.clone())
            .oneshot(request),
    )
    .await
    .expect("an answer in time")
    .expect("a response")
}

#[tokio::test(flavor = "multi_thread")]
async fn a_page_answers_while_runs_hold_every_connection_of_theirs() {
    let state = site().await;
    let _held = hold_all(&state.run_pool.0).await;

    let page = send(
        &state,
        Request::get("/api/posts")
            .body(Body::empty())
            .expect("a request"),
    )
    .await;

    assert_eq!(page.status(), StatusCode::OK);
}

/// The other half of the same promise: a run never waits for a page's connection, so it never takes one.
#[tokio::test(flavor = "multi_thread")]
async fn a_run_starts_is_stopped_and_is_kept_without_a_page_connection() {
    let state = site().await;
    let owner = Uuid::now_v7();
    sqlx::query("insert into users (id, username, password_hash) values ($1, 'owner', 'x')")
        .bind(owner)
        .execute(&state.pool)
        .await
        .expect("an owner");
    // Every provider call allowed at once is taken, so the run stays at its first step until it is stopped.
    let limit = state.agent_domains.governor().model_limit().clone();
    let mut busy = Vec::new();
    while let Ok(Ok(permit)) =
        tokio::time::timeout(Duration::from_millis(50), limit.acquire(Class::Interactive)).await
    {
        busy.push(permit);
    }
    let _held = hold_all(&state.pool).await;

    let started = send(
        &state,
        Request::post("/api/admin/agent/runs")
            .header("content-type", "application/json")
            .header(
                "authorization",
                format!("Bearer {}", encode_jwt(owner).expect("a token")),
            )
            .body(Body::from(json!({ "prompt": "Say hello" }).to_string()))
            .expect("a request"),
    )
    .await;
    assert_eq!(started.status(), StatusCode::OK);
    let run = state.agent_hub.live()[0].run;
    state
        .agent_hub
        .deliver(run, Inbound::Cancel)
        .expect("the run is live");
    let said = tokio::time::timeout(PATIENCE, to_bytes(started.into_body(), 1 << 20))
        .await
        .expect("the run ends in time")
        .expect("its frames");

    let last: Value = serde_json::from_slice(
        said.trim_ascii()
            .rsplit(|&byte| byte == b'\n')
            .next()
            .expect("a frame"),
    )
    .expect("a line of JSON");
    assert_eq!(last["run"]["state"]["state"], "cancelled", "{last}");
    assert_eq!(kept_as(&state.run_pool.0, run).await, "stopped");
}

/// How the turn of `run` is kept in its conversation, once it is.
async fn kept_as(pool: &PgPool, run: RunId) -> String {
    for _ in 0..100 {
        let status: Option<String> =
            sqlx::query_scalar("select status from agent_thread_turns where run_id = $1")
                .bind(run.0)
                .fetch_optional(pool)
                .await
                .expect("read");
        match status {
            Some(status) if status != "running" => return status,
            _ => tokio::time::sleep(Duration::from_millis(50)).await,
        }
    }
    panic!("the turn was never closed");
}
