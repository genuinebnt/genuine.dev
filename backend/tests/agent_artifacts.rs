//! Artifacts against a real Postgres: a run's too-long results are kept for it alone and leave with the retention job.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `agent_run_index.rs`.

mod support;

use agent_core::RunId;
use agent_ports::ArtifactStore;
use genuine_dev::infra::agent::artifacts::PgArtifacts;
use genuine_dev::infra::agent::retention::trim_artifacts;
use genuine_dev::infra::agent::run_index::{self, Audience};
use uuid::Uuid;

use support::fresh_database;

#[tokio::test]
async fn an_artifact_opens_for_its_own_run_only() {
    let pool = fresh_database().await;
    let store = PgArtifacts::new(pool);
    let (mine, other) = (RunId(Uuid::now_v7()), RunId(Uuid::now_v7()));
    let handle = store
        .put(mine, "text", "a long result".into())
        .await
        .expect("put");
    assert_eq!(
        store.get(mine, &handle).await.expect("get"),
        Some("a long result".into())
    );
    assert_eq!(store.get(other, &handle).await.expect("get"), None);
    // A handle that is not one of ours finds nothing and costs no query's worth of trouble.
    assert_eq!(store.get(mine, "art_nope").await.expect("get"), None);
    assert_eq!(store.get(mine, "../etc").await.expect("get"), None);
}

#[tokio::test]
async fn old_artifacts_go_but_a_running_runs_stay() {
    let pool = fresh_database().await;
    let store = PgArtifacts::new(pool.clone());
    let (over, going) = (RunId(Uuid::now_v7()), RunId(Uuid::now_v7()));
    for run in [over, going] {
        run_index::register(&pool, run.0, Audience::Admin, Some(Uuid::now_v7()), None)
            .await
            .expect("register");
        store.put(run, "text", "x".into()).await.expect("put");
    }
    run_index::finish(&pool, over.0, "finished", None)
        .await
        .expect("finish");
    sqlx::query("update agent_artifacts set created_at = now() - interval '40 days'")
        .execute(&pool)
        .await
        .expect("age");
    assert_eq!(trim_artifacts(&pool, 30).await.expect("trim"), 1);
    let left: Vec<Uuid> = sqlx::query_scalar("select run_id from agent_artifacts")
        .fetch_all(&pool)
        .await
        .expect("left");
    assert_eq!(left, vec![going.0]);
}
