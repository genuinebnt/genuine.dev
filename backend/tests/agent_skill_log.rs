//! Which skills a run was given, against a real Postgres: one row per skill and version, and old rows leave with retention.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `agent_run_index.rs`.

mod support;

use agent_core::RunId;
use agent_runtime::shelf::SkillLog;
use genuine_dev::infra::agent::retention::trim_skill_notes;
use genuine_dev::infra::agent::skill_log::{PgSkillLog, given_to};
use uuid::Uuid;

use support::fresh_database;

#[tokio::test]
async fn a_run_lists_each_skill_version_it_loaded_once_and_another_run_sees_none_of_it() {
    let pool = fresh_database().await;
    let log = PgSkillLog::new(pool.clone());
    let (mine, other) = (RunId(Uuid::now_v7()), RunId(Uuid::now_v7()));

    log.saw(mine, "voice", "v1").await.expect("noted");
    log.saw(mine, "voice", "v1")
        .await
        .expect("noted twice is fine");
    log.saw(mine, "editor-review", "v7").await.expect("noted");

    assert_eq!(
        given_to(&pool, mine).await.expect("read"),
        [
            ("editor-review".to_owned(), "v7".to_owned()),
            ("voice".to_owned(), "v1".to_owned())
        ]
    );
    assert!(given_to(&pool, other).await.expect("read").is_empty());
}

#[tokio::test]
async fn old_notes_go_and_recent_ones_stay() {
    let pool = fresh_database().await;
    let log = PgSkillLog::new(pool.clone());
    let run = RunId(Uuid::now_v7());
    log.saw(run, "voice", "old").await.expect("noted");
    log.saw(run, "voice", "new").await.expect("noted");
    sqlx::query("update agent_run_skills set first_loaded_at = now() - interval '40 days' where version = 'old'")
        .execute(&pool)
        .await
        .expect("age one");

    assert_eq!(trim_skill_notes(&pool, 30).await.expect("trim"), 1);

    assert_eq!(
        given_to(&pool, run).await.expect("read"),
        [("voice".to_owned(), "new".to_owned())]
    );
}
