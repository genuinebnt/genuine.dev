//! The owner-only routes behind the Undo of the assistant's moderation tools (docs/AGENT-PLAN.md §60 T3): each puts back
//! exactly what was removed or closed. Uses `TEST_DATABASE_SERVER_URL` like `related_posts.rs`.

mod support;

use genuine_dev::domain::GuestbookNote;
use genuine_dev::infra::changes::{PgDocumentChanges, StoredChange};
use genuine_dev::infra::guestbook::PgGuestbook;
use genuine_dev::infra::repo::{CommentRestored, PgCommentRepository};
use genuine_dev::infra::reviews::PgReviewLinks;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use support::fresh_database;

async fn post(pool: &PgPool, slug: &str) -> Uuid {
    let id = Uuid::now_v7();
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, published_at)
         values ($1, $2, 'post', $2, 'body', '<p>body</p>', 'published', now())",
    )
    .bind(id)
    .bind(slug)
    .execute(pool)
    .await
    .expect("post");
    id
}

#[tokio::test]
async fn a_guestbook_note_is_hidden_again_and_a_removed_one_comes_back_exactly() {
    let (pool, _keep) = fresh_database().await;
    let book = PgGuestbook::new(pool.clone());
    let id = book
        .add(&GuestbookNote::parse("Ada", "ada@example.org", "Lovely posts").expect("note"))
        .await
        .expect("added");
    assert!(book.approve(id).await.expect("approved"));
    assert_eq!(book.list_approved().await.expect("list").len(), 1);

    assert!(book.unapprove(id).await.expect("unapproved"));
    assert!(book.list_approved().await.expect("list").is_empty());
    assert!(!book.unapprove(Uuid::now_v7()).await.expect("unknown"));

    assert!(book.approve(id).await.expect("approved again"));
    let before = book.list_all().await.expect("all").remove(0);
    assert!(book.remove(id).await.expect("removed"));
    assert!(book.list_all().await.expect("all").is_empty());
    assert!(book.restore(&before).await.expect("restored"));
    let after = book.list_all().await.expect("all").remove(0);
    assert_eq!(
        (
            after.id,
            &after.name,
            &after.email,
            &after.body,
            after.approved,
            after.created_at
        ),
        (
            before.id,
            &before.name,
            &before.email,
            &before.body,
            before.approved,
            before.created_at
        ),
        "the same note, at the same place, still approved"
    );
    assert!(
        !book.restore(&before).await.expect("twice"),
        "putting it back twice does nothing the second time"
    );
}

#[tokio::test]
async fn a_deleted_comment_goes_back_under_its_post_with_its_old_time_and_only_once() {
    let (pool, _keep) = fresh_database().await;
    let doc = post(&pool, "wal").await;
    let id = Uuid::now_v7();
    let at = OffsetDateTime::now_utc() - time::Duration::days(3);
    sqlx::query("insert into comments (id, document_id, name, body, created_at) values ($1, $2, 'Bo', 'Nice', $3)")
        .bind(id)
        .bind(doc)
        .bind(at)
        .execute(&pool)
        .await
        .expect("comment");
    sqlx::query("delete from comments where id = $1")
        .bind(id)
        .execute(&pool)
        .await
        .expect("delete");

    let comments = PgCommentRepository::new(pool.clone());
    assert!(matches!(
        comments
            .restore(id, "wal", "Bo", "Nice", at)
            .await
            .expect("restore"),
        CommentRestored::Done
    ));
    let (name, stored_at): (String, OffsetDateTime) =
        sqlx::query_as("select name, created_at from comments where id = $1")
            .bind(id)
            .fetch_one(&pool)
            .await
            .expect("back");
    assert_eq!(name, "Bo");
    assert_eq!(stored_at.unix_timestamp(), at.unix_timestamp());
    assert!(matches!(
        comments
            .restore(id, "wal", "Bo", "Nice", at)
            .await
            .expect("again"),
        CommentRestored::AlreadyThere
    ));
    assert!(matches!(
        comments
            .restore(Uuid::now_v7(), "gone", "Bo", "Nice", at)
            .await
            .expect("no post"),
        CommentRestored::NoPost
    ));
}

#[tokio::test]
async fn a_removed_change_note_comes_back_on_its_day_and_a_revoked_link_opens_again() {
    let (pool, _keep) = fresh_database().await;
    let doc = post(&pool, "wal").await;
    let changes = PgDocumentChanges::new(pool.clone());
    let note = StoredChange {
        id: Uuid::now_v7(),
        noted_on: time::Date::from_calendar_date(2026, time::Month::December, 1).expect("date"),
        note: "Fixed a typo in the checkpoint section".to_owned(),
        created_at: OffsetDateTime::now_utc() - time::Duration::days(2),
        has_diff: false,
    };
    assert!(changes.restore(doc, &note).await.expect("restored"));
    assert!(!changes.restore(doc, &note).await.expect("twice"));
    let listed = changes.list(doc).await.expect("list");
    assert_eq!(
        (listed[0].id, listed[0].noted_on, &listed[0].note),
        (note.id, note.noted_on, &note.note)
    );
    assert!(changes.remove(doc, note.id).await.expect("removed"));
    assert!(changes.restore(doc, &note).await.expect("back"));

    let token = "tok-moderation-test";
    sqlx::query(
        "insert into review_links (id, token, document_id, can_comment, expires_at) values ($1, $2, $3, true, now() + interval '1 day')",
    )
    .bind(Uuid::now_v7())
    .bind(token)
    .bind(doc)
    .execute(&pool)
    .await
    .expect("link");
    let links = PgReviewLinks::new(pool.clone());
    assert!(links.revoke(token).await.expect("revoked"));
    let revoked: Option<OffsetDateTime> =
        sqlx::query_scalar("select revoked_at from review_links where token = $1")
            .bind(token)
            .fetch_one(&pool)
            .await
            .expect("row");
    assert!(revoked.is_some());
    assert!(links.reopen(token).await.expect("reopened"));
    let revoked: Option<OffsetDateTime> =
        sqlx::query_scalar("select revoked_at from review_links where token = $1")
            .bind(token)
            .fetch_one(&pool)
            .await
            .expect("row");
    assert!(revoked.is_none());
    assert!(!links.reopen("nope").await.expect("unknown"));
}
