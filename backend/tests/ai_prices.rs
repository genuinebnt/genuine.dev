//! What the models in use cost: the table in Settings, AI, and the owner's price reaching the client that sends a request
//! (against a real Postgres).
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use agent_model_rig::Tokens;
use genuine_dev::domain::{AiProviderKind, AiSettings};
use genuine_dev::infra::ai::prices::{self, Price};
use serde_json::json;
use sqlx::PgPool;

use support::fresh_database;

const OWNERS: Price = Price {
    input: Some(1.0),
    output: Some(4.0),
};

async fn set_up(pool: &PgPool) {
    sqlx::query("insert into site_settings (key, value) values ('ai_settings', $1)")
        .bind(json!({
            "provider": "anthropic", "model": "claude-haiku-4-5",
            "fast_provider": "openai-compatible", "fast_model": "house-model",
            "base_url": "https://models.example.com/v1",
        }))
        .execute(pool)
        .await
        .expect("the settings");
}

#[tokio::test]
async fn the_table_has_each_model_in_use_with_its_list_price_and_the_owners() {
    let pool = &fresh_database().await;
    set_up(pool).await;
    prices::save(
        pool,
        AiProviderKind::OpenAiCompatible,
        "house-model",
        OWNERS,
    )
    .await
    .expect("saves");

    let table = prices::table(pool).await.expect("a table");

    assert_eq!(table.len(), 2);
    assert!(table[0].listed.input.is_some(), "the list knows this one");
    assert_eq!(table[0].own, Price::default());
    assert_eq!(table[1].model, "house-model");
    assert_eq!(table[1].listed, Price::default());
    assert_eq!(table[1].own, OWNERS);
}

#[tokio::test]
async fn an_emptied_price_goes_back_to_the_list() {
    let pool = &fresh_database().await;
    let model = AiSettings::of(AiProviderKind::Anthropic, "claude-haiku-4-5");
    prices::save(pool, model.provider, &model.model, OWNERS)
        .await
        .expect("saves");
    let charged = prices::charged(pool, &model).await.expect("the owner's");
    assert_eq!(
        charged.cost_micros(Tokens {
            input: 1_000_000,
            output: 1_000_000,
            ..Tokens::default()
        }),
        5_000_000
    );

    prices::save(pool, model.provider, &model.model, Price::default())
        .await
        .expect("clears");

    assert!(prices::charged(pool, &model).await.is_none());
}

#[tokio::test]
async fn a_provider_that_says_what_it_charged_needs_no_price() {
    let pool = &fresh_database().await;
    set_up(pool).await;
    sqlx::query("update site_settings set value = value || $1::jsonb where key = 'ai_settings'")
        .bind(json!({ "provider": "openrouter", "model": "anthropic/claude-haiku-4.5" }))
        .execute(pool)
        .await
        .expect("the settings");

    let table = prices::table(pool).await.expect("a table");

    assert_eq!(table.len(), 1, "{table:?}");
    assert_eq!(table[0].model, "house-model");
    let model = AiSettings::of(AiProviderKind::OpenRouter, "anthropic/claude-haiku-4.5");
    assert!(prices::charged(pool, &model).await.is_none());
}
