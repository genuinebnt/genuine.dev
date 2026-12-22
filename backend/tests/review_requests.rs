//! Every open review link in one list, against a real Postgres. Uses `TEST_DATABASE_SERVER_URL` like the other database
//! tests.

mod support;

use genuine_dev::domain::{ReviewAccess, ReviewComment, ReviewExpiry};
use genuine_dev::infra::reviews::PgReviewLinks;
use sqlx::PgPool;
use support::fresh_database;
use time::{Duration, OffsetDateTime};
use uuid::Uuid;

/// A draft with one open link, by its token and the link's id.
async fn draft_out_for_review(pool: &PgPool, title: &str) -> (String, Uuid) {
    let id = Uuid::now_v7();
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html)
         values ($1, lower($2), 'post', $2, 'One.\n\nThe *latency* number.', '')",
    )
    .bind(id)
    .bind(title)
    .execute(pool)
    .await
    .expect("draft");
    let link = PgReviewLinks::new(pool.clone())
        .create(
            id,
            ReviewAccess::Comment,
            ReviewExpiry::SevenDays,
            OffsetDateTime::now_utc(),
            None,
        )
        .await
        .expect("link");
    (link.token, link.id)
}

async fn says(pool: &PgPool, link: Uuid, anchor: &str, body: &str, owner: bool) -> Uuid {
    let comment = ReviewComment::new("Ana", anchor, body).expect("comment");
    PgReviewLinks::new(pool.clone())
        .add_comment(link, &comment, owner, None, None)
        .await
        .expect("stored")
        .id
}

#[tokio::test]
async fn drafts_with_a_comment_to_answer_come_first_until_it_is_answered() {
    let pool = fresh_database().await;
    let links = PgReviewLinks::new(pool.clone());
    let now = OffsetDateTime::now_utc();
    let (_, quiet) = draft_out_for_review(&pool, "Quiet").await;
    let (_, busy) = draft_out_for_review(&pool, "Busy").await;
    let (closed, _) = draft_out_for_review(&pool, "Closed").await;
    links.revoke(&closed, None).await.expect("revoke");
    let done = says(&pool, quiet, "", "Reads well.", false).await;
    links.set_resolved(done, true, None).await.expect("resolve");
    says(&pool, busy, "latency number", "One region or two?", false).await;

    let open = links.open_requests(now).await.expect("open");
    let shown: Vec<_> = open
        .iter()
        .map(|r| (r.title.as_str(), r.comments, r.waiting, r.paragraph))
        .collect();
    assert_eq!(shown, [("Busy", 1, 1, Some(2)), ("Quiet", 1, 0, None)]);

    says(&pool, busy, "latency number", "Two.", true).await;
    let open = links.open_requests(now).await.expect("open");
    assert!(open.iter().all(|request| request.waiting == 0));
}

#[tokio::test]
async fn an_open_link_is_kept_a_week_longer_and_a_closed_one_is_not() {
    let pool = fresh_database().await;
    let links = PgReviewLinks::new(pool.clone());
    let now = OffsetDateTime::now_utc();
    let (token, _) = draft_out_for_review(&pool, "Draft").await;
    let before = links.find(&token).await.expect("find").expect("link").link;
    assert!(links.extend(&token, now).await.expect("extend"));
    let after = links.find(&token).await.expect("find").expect("link").link;
    assert_eq!(after.expires_at - before.expires_at, Duration::days(7));

    links.revoke(&token, None).await.expect("revoke");
    assert!(!links.extend(&token, now).await.expect("closed"));
}
