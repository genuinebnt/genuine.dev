//! Addresses readers open that nothing answers, against a real Postgres. Uses `TEST_DATABASE_SERVER_URL` like the other
//! database tests.

mod support;

use genuine_dev::infra::missing_pages::{live_pages, missing_since, set_ignored, suggestion};
use sqlx::PgPool;
use support::fresh_database;
use time::{Duration, OffsetDateTime};
use uuid::Uuid;

async fn opened(pool: &PgPool, path: &str, from: &[Option<&str>]) {
    for host in from {
        sqlx::query("insert into page_views (path, referrer_host) values ($1, $2)")
            .bind(path)
            .bind(host)
            .execute(pool)
            .await
            .expect("view");
    }
}

async fn post(pool: &PgPool, slug: &str, status: &str) {
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, published_at)
         values ($1, $2, 'post', $2, '', '', $3, case when $3 = 'published' then now() end)",
    )
    .bind(Uuid::now_v7())
    .bind(slug)
    .bind(status)
    .execute(pool)
    .await
    .expect("post");
}

#[tokio::test]
async fn missing_addresses_come_with_their_source_and_the_page_they_meant_until_ignored() {
    let pool = fresh_database().await;
    let since = OffsetDateTime::now_utc() - Duration::days(1);
    post(&pool, "raft-leader-election", "published").await;
    post(&pool, "raft-election-notes", "draft").await;
    opened(
        &pool,
        "/writing/raft-election",
        &[Some("google.com"), Some("google.com"), None],
    )
    .await;
    opened(&pool, "/writing/feed.php", &[None, None, Some("lobste.rs")]).await;
    opened(&pool, "/writing/once", &[None]).await;
    opened(&pool, "/writing/raft-election-notes", &[None, None]).await;

    let missing = missing_since(&pool, since, 2, 10).await.expect("missing");
    let live = live_pages(&pool).await.expect("live");
    let shown: Vec<_> = missing
        .iter()
        .map(|page| {
            (
                page.path.as_str(),
                page.mostly_from(),
                suggestion(page, &live),
            )
        })
        .collect();
    assert_eq!(
        shown,
        [
            ("/writing/feed.php", None, None),
            (
                "/writing/raft-election",
                Some("search"),
                Some("/writing/raft-leader-election")
            ),
        ]
    );

    set_ignored(&pool, "/writing/feed.php", true)
        .await
        .expect("ignore");
    assert_eq!(
        missing_since(&pool, since, 2, 10)
            .await
            .expect("missing")
            .len(),
        1
    );
    set_ignored(&pool, "/writing/feed.php", false)
        .await
        .expect("undo");
    assert_eq!(
        missing_since(&pool, since, 2, 10)
            .await
            .expect("missing")
            .len(),
        2
    );
}
