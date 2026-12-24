//! The error log's pages, against a real Postgres. Uses `TEST_DATABASE_SERVER_URL` like the other database tests.

mod support;

use genuine_dev::infra::errors::recent;
use support::fresh_database;

#[tokio::test]
async fn pages_run_from_the_newest_error_to_the_oldest_and_say_how_many_there_are() {
    let pool = fresh_database().await;
    // Two and three were seen at the same moment, and so were four and five: none may be on two pages or on none.
    sqlx::query(
        "insert into error_events (fingerprint, source, place, message, sample, last_seen)
         select 'f' || n, 'server', 'GET /api/posts', 'error ' || n, '{}', now() - (n / 2) * interval '1 hour'
         from generate_series(1, 5) n",
    )
    .execute(&pool)
    .await
    .expect("errors");

    let mut seen = Vec::new();
    for offset in [0, 2, 4] {
        let (groups, total) = recent(&pool, 2, offset).await.expect("page");
        assert_eq!(total, 5);
        seen.extend(groups.into_iter().map(|group| group.message));
    }

    assert_eq!(
        seen,
        ["error 1", "error 2", "error 3", "error 4", "error 5"]
    );
}
