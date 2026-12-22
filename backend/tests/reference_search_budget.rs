//! The daily budget for "Suggest more" searches (docs/AGENT-PLAN.md §65.1, R2): one row of `ai_calls` per search,
//! counted from midnight UTC, refused once the limit in Settings → AI is reached. Uses `TEST_DATABASE_SERVER_URL`
//! like `media_restore.rs`.

mod support;

use genuine_dev::app::ports::SiteSettingsRepository;
use genuine_dev::error::AppError;
use genuine_dev::infra::ai_usage::{self, SearchBudget};
use genuine_dev::infra::repo::PgSiteSettingsRepository;
use serde_json::json;

use support::fresh_database;

#[tokio::test]
async fn searches_are_counted_per_day_and_refused_at_the_limit() {
    let pool = fresh_database().await;
    PgSiteSettingsRepository::new(pool.clone())
        .put(
            ai_usage::SETTINGS_KEY,
            &json!({ "reference_searches_per_day": 2 }),
        )
        .await
        .expect("limit saved");
    // Two days ago does not count against today.
    sqlx::query("insert into ai_calls (feature, label, created_at) values ('reference-search', 'old', now() - interval '2 days')")
        .execute(&pool)
        .await
        .expect("old search");

    let first = ai_usage::take_reference_search(&pool, "one")
        .await
        .expect("first");
    let second = ai_usage::take_reference_search(&pool, "two")
        .await
        .expect("second");
    assert_eq!(first, SearchBudget { used: 1, limit: 2 });
    assert_eq!(second, SearchBudget { used: 2, limit: 2 });

    let third = ai_usage::take_reference_search(&pool, "three").await;
    assert!(
        matches!(third, Err(AppError::AiPaused(message)) if message.contains("all 2 reference searches"))
    );
    assert_eq!(
        ai_usage::reference_searches_today(&pool)
            .await
            .expect("count"),
        2,
        "a refused search is not counted"
    );
}

#[tokio::test]
async fn the_default_limit_is_twenty_a_day() {
    let pool = fresh_database().await;
    let budget = ai_usage::take_reference_search(&pool, "first")
        .await
        .expect("first");
    assert_eq!(budget, SearchBudget { used: 1, limit: 20 });
}

#[tokio::test]
async fn searches_of_the_web_have_a_limit_of_their_own() {
    let pool = fresh_database().await;
    PgSiteSettingsRepository::new(pool.clone())
        .put(
            ai_usage::SETTINGS_KEY,
            &json!({ "reference_searches_per_day": 1, "web_searches_per_day": 1 }),
        )
        .await
        .expect("limits saved");
    ai_usage::take_reference_search(&pool, "references")
        .await
        .expect("the reference search");

    ai_usage::take_web_search(&pool, "one")
        .await
        .expect("the references do not count against the web");
    let second = ai_usage::take_web_search(&pool, "two").await;
    assert!(matches!(second, Err(AppError::AiPaused(message)) if message.contains("web search")));
}
