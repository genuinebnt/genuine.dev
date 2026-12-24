//! The provider keys of Settings, AI: one for each provider, saved one at a time and never sent back (against a real
//! Postgres).
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use axum::body::{Body, to_bytes};
use axum::http::{Request, StatusCode};
use genuine_dev::api::AppState;
use genuine_dev::api::auth::encode_jwt;
use genuine_dev::domain::AiProviderKind;
use genuine_dev::infra::ai;
use genuine_dev::infra::ai::model_check;
use serde_json::{Value, json};
use sqlx::PgPool;
use tower::ServiceExt;
use uuid::Uuid;

use support::fresh_database;

const SETTINGS: &str = "/api/admin/ai/settings";

async fn put_stored(pool: &PgPool, key: &str, value: Value) {
    sqlx::query(
        "insert into site_settings (key, value) values ($1, $2)
         on conflict (key) do update set value = excluded.value",
    )
    .bind(key)
    .bind(value)
    .execute(pool)
    .await
    .expect("put setting");
}

async fn signed_in(pool: &PgPool) -> String {
    let owner = Uuid::now_v7();
    sqlx::query("insert into users (id, username, password_hash) values ($1, 'owner', 'x')")
        .bind(owner)
        .execute(pool)
        .await
        .expect("an owner");
    format!("Bearer {}", encode_jwt(owner).expect("a token"))
}

async fn send(
    state: &AppState,
    owner: &str,
    method: &str,
    body: Option<Value>,
) -> (StatusCode, Value) {
    let response = genuine_dev::api::router()
        .with_state(state.clone())
        .oneshot(
            Request::builder()
                .method(method)
                .uri(SETTINGS)
                .header("content-type", "application/json")
                .header("authorization", owner)
                .body(body.map_or_else(Body::empty, |body| Body::from(body.to_string())))
                .expect("a request"),
        )
        .await
        .expect("a response");
    let status = response.status();
    let said = to_bytes(response.into_body(), 1 << 20)
        .await
        .expect("a body");
    (status, serde_json::from_slice(&said).unwrap_or(Value::Null))
}

#[tokio::test]
async fn a_second_key_is_added_beside_the_one_saved_before_and_neither_is_sent_back() {
    let pool = fresh_database().await;
    // As the settings were stored while there was one key.
    put_stored(
        &pool,
        ai::SETTINGS_KEY,
        json!({ "provider": "openai-compatible", "model": "strong", "api_key": "first-key-1111", "base_url": "https://models.example.com/v1" }),
    )
    .await;
    let owner = signed_in(&pool).await;
    let state = AppState::new(pool.clone());

    let (status, _) = send(
        &state,
        &owner,
        "PUT",
        Some(json!({
            "provider": "openai-compatible",
            "model": "strong",
            "fast_provider": "gemini",
            "fast_model": "light",
            "base_url": "https://models.example.com/v1",
            "api_keys": { "gemini": "second-key-2222" },
        })),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (_, view) = send(&state, &owner, "GET", None).await;
    assert_eq!(view["fast_provider"], "gemini");
    assert!(!view.to_string().contains("-key-"), "{view}");
    let saved = ai::load_settings(&pool).await.expect("the settings");
    let key = |provider| saved.api_keys.get(provider);
    assert_eq!(
        key(AiProviderKind::OpenAiCompatible),
        Some("first-key-1111")
    );
    assert_eq!(key(AiProviderKind::Gemini), Some("second-key-2222"));
    assert_eq!(saved.clone().fast_route().provider, AiProviderKind::Gemini);

    let (status, _) = send(
        &state,
        &owner,
        "PUT",
        Some(json!({
            "provider": "openai-compatible",
            "model": "strong",
            "base_url": "https://models.example.com/v1",
            "api_keys": { "gemini": "" },
        })),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let saved = ai::load_settings(&pool).await.expect("the settings");
    assert_eq!(saved.api_keys.get(AiProviderKind::Gemini), None);
}

#[tokio::test]
async fn a_retired_model_is_reported_only_while_it_is_the_one_chosen() {
    let pool = fresh_database().await;
    let settings = |model: &str| json!({ "provider": "gemini", "model": model, "api_keys": { "gemini": "k" } });
    put_stored(&pool, ai::SETTINGS_KEY, settings("old")).await;
    put_stored(
        &pool,
        "ai_models_gone",
        json!([{ "provider": "gemini", "model": "old", "job": "main" }]),
    )
    .await;
    assert_eq!(model_check::gone(&pool).await.expect("read").len(), 1);

    put_stored(&pool, ai::SETTINGS_KEY, settings("new")).await;
    assert!(model_check::gone(&pool).await.expect("read").is_empty());
}
