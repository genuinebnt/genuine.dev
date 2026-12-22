//! Exported runs (docs/AGENT-PLAN.md §63 H7) against a real Postgres: a copy is kept once under its content's name and read
//! back unchanged. Uses `TEST_DATABASE_SERVER_URL` like `assistant_undo.rs`.

mod support;

use genuine_dev::infra::agent::run_snapshots::{self, Snapshot, Step};

use support::fresh_database;

#[tokio::test(flavor = "multi_thread")]
async fn the_same_copy_is_kept_once_and_read_back_by_its_name() {
    let pool = fresh_database().await;
    let snapshot = Snapshot {
        version: 1,
        steps: vec![Step::Asked {
            text: "What is new?".to_owned(),
        }],
        cut: false,
    };

    let first = run_snapshots::store(&pool, &snapshot).await.unwrap();
    let second = run_snapshots::store(&pool, &snapshot).await.unwrap();

    assert_eq!(first, second);
    let kept: i64 = sqlx::query_scalar("select count(*) from agent_run_snapshots")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(kept, 1);
    assert_eq!(
        run_snapshots::get(&pool, &first).await.unwrap(),
        Some(snapshot)
    );
    assert_eq!(
        run_snapshots::get(&pool, &"0".repeat(64)).await.unwrap(),
        None
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn the_picker_lists_newest_first_with_what_each_run_was_asked() {
    let pool = fresh_database().await;
    let copy = |question: &str| Snapshot {
        version: 1,
        steps: vec![
            Step::Asked {
                text: question.to_owned(),
            },
            Step::Tool {
                tool: "site.search".to_owned(),
                ok: true,
                source: run_snapshots::Source::Model,
                at_ms: 1,
            },
        ],
        cut: false,
    };
    let older = run_snapshots::store(&pool, &copy("older question"))
        .await
        .unwrap();
    sqlx::query(
        "update agent_run_snapshots set created_at = now() - interval '1 hour' where hash = $1",
    )
    .bind(&older)
    .execute(&pool)
    .await
    .unwrap();
    let newer = run_snapshots::store(&pool, &copy("newer question"))
        .await
        .unwrap();

    let listed = run_snapshots::recent(&pool, 30).await.unwrap();

    assert_eq!(
        listed
            .iter()
            .map(|one| one.hash.as_str())
            .collect::<Vec<_>>(),
        [newer.as_str(), older.as_str()]
    );
    assert_eq!(listed[0].asked.as_deref(), Some("newer question"));
    assert_eq!(listed[0].steps, 2);
}
