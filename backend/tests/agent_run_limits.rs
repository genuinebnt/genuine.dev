//! The owner's per-run limits against a real Postgres: what is saved comes back, and a stored value that cannot be read means
//! "no limits set", never a failed run.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `agent_run_index.rs`.

mod support;

use genuine_dev::infra::agent::run_limits::{KEY, RunLimits, load, save};

use support::fresh_database;

#[tokio::test]
async fn saved_limits_come_back_and_a_cleared_one_is_blank_again() {
    let pool = fresh_database().await;
    assert_eq!(load(&pool).await, RunLimits::default());

    let set = RunLimits {
        steps: Some(24),
        seconds: None,
        tokens: Some(60_000),
        cents: Some(25),
    };
    save(&pool, &set).await.expect("saved");
    assert_eq!(load(&pool).await, set);

    save(&pool, &RunLimits::default()).await.expect("saved");
    assert_eq!(load(&pool).await, RunLimits::default());
}

#[tokio::test]
async fn a_stored_value_that_is_not_limits_reads_as_none_set() {
    let pool = fresh_database().await;
    sqlx::query("insert into site_settings (key, value) values ($1, $2)")
        .bind(KEY)
        .bind(serde_json::json!({ "steps": "plenty" }))
        .execute(&pool)
        .await
        .expect("inserted");

    assert_eq!(load(&pool).await, RunLimits::default());
}
