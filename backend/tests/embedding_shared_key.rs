//! Gemini embeddings and the Gemini chat model share one Google key (against a real Postgres).
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use genuine_dev::infra::ai::embeddings::{load_settings, load_stored_settings};
use serde_json::json;
use sqlx::PgPool;

use support::fresh_database;

async fn put(pool: &PgPool, key: &str, value: serde_json::Value) {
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

#[tokio::test]
async fn gemini_embeddings_borrow_the_chat_key_without_storing_it() {
    let (pool, _keep) = fresh_database().await;
    put(
        &pool,
        "ai_settings",
        json!({"provider": "gemini", "model": "gemini-3.5-flash-lite", "api_key": "chat-key"}),
    )
    .await;
    put(
        &pool,
        "embedding_settings",
        json!({"provider": "gemini", "model": "gemini-embedding-001"}),
    )
    .await;

    assert_eq!(
        load_settings(&pool).await.api_key.as_deref(),
        Some("chat-key")
    );
    assert_eq!(load_stored_settings(&pool).await.api_key, None);
}

#[tokio::test]
async fn an_embedding_key_of_its_own_wins_and_other_chat_providers_lend_nothing() {
    let (pool, _keep) = fresh_database().await;
    put(
        &pool,
        "ai_settings",
        json!({"provider": "openai", "model": "gpt", "api_key": "openai-chat-key"}),
    )
    .await;
    put(
        &pool,
        "embedding_settings",
        json!({"provider": "gemini", "model": "gemini-embedding-001"}),
    )
    .await;
    assert_eq!(load_settings(&pool).await.api_key, None);

    put(
        &pool,
        "embedding_settings",
        json!({"provider": "gemini", "model": "gemini-embedding-001", "api_key": "own"}),
    )
    .await;
    assert_eq!(load_settings(&pool).await.api_key.as_deref(), Some("own"));
}
