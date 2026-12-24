//! The Trash against a real Postgres: what a deletion takes comes back whole, and only the owner's own erase, or 30 days,
//! ends it. Uses `TEST_DATABASE_SERVER_URL` like the other database tests.

mod support;

use std::collections::BTreeSet;

use genuine_dev::app::ports::{ContentRepository, MediaRepository, StorageBackend};
use genuine_dev::domain::Slug;
use genuine_dev::infra::repo::{PgContentRepository, PgMediaRepository};
use genuine_dev::infra::storage::LocalDiskStorage;
use genuine_dev::infra::trash::{self, PutBack, Restored, WITH_A_DOCUMENT};
use serde_json::Value;
use sqlx::PgPool;
use support::fresh_database;
use uuid::Uuid;

fn uploads() -> LocalDiskStorage {
    LocalDiskStorage::new(std::env::temp_dir().join(format!("trash-test-{}", Uuid::now_v7())))
}

async fn run(pool: &PgPool, sql: &'static str, id: Uuid) {
    sqlx::query(sql).bind(id).execute(pool).await.expect(sql);
}

/// A live post with a version, a comment that has a reply and an alert address, a tag's worth of links, and a review link
/// somebody commented on.
async fn full_post(pool: &PgPool, slug: &str) -> Uuid {
    let id = Uuid::now_v7();
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, published_at)
         values ($1, $2, 'post', 'PACELC', 'body /uploads/kept.png', '<p>body</p>', 'published', '2026-01-02T03:04:05.678901Z')",
    )
    .bind(id)
    .bind(slug)
    .execute(pool)
    .await
    .expect("post");
    for sql in [
        "insert into comments (id, document_id, name, body, notify_email, notify_token, notify_confirmed_at)
         values (gen_random_uuid(), $1, 'Bo', 'The arrows are reversed', 'bo@example.com', gen_random_uuid(), now())",
        "insert into comments (id, document_id, name, body, parent_id)
         select gen_random_uuid(), $1, 'Ana', 'So they are', id from comments where document_id = $1",
        "insert into reactions (document_id, kind, reactor) values ($1, 'like', 'r1')",
        "insert into comment_threads (document_id, repo, node_id, url) values ($1, 'me/comments', 'D_1', 'https://github.com/me/comments/discussions/1')",
        "insert into review_links (id, token, document_id, can_comment, expires_at)
         values (gen_random_uuid(), 'secret', $1, true, now() + interval '7 days')",
        "insert into document_links (from_document_id, to_slug, label) values ($1, 'other', 'Other')",
    ] {
        run(pool, sql, id).await;
    }
    id
}

/// Every row that hangs on the document, by table, as the database holds it now.
async fn everything_of(pool: &PgPool, id: Uuid) -> Vec<(String, Value)> {
    let mut found = Vec::new();
    for (table, rows) in WITH_A_DOCUMENT {
        let rows: Value = sqlx::query_scalar(sqlx::AssertSqlSafe(format!(
            "select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), '[]') from {table} t where {rows}"
        )))
        .bind(id)
        .fetch_one(pool)
        .await
        .expect(table);
        found.push(((*table).to_owned(), rows));
    }
    found
}

async fn discard(pool: &PgPool, slug: &str) -> Uuid {
    PgContentRepository::new(pool.clone())
        .move_to_trash(&Slug::parse(slug).expect("slug"), None)
        .await
        .expect("moved")
        .expect("there")
}

async fn restored(pool: &PgPool, id: Uuid, how: PutBack) -> trash::Outcome {
    match trash::restore(pool, &uploads(), id, how, None)
        .await
        .expect("restore")
    {
        Restored::Done(outcome) => outcome,
        other => panic!("not restored: {other:?}"),
    }
}

#[tokio::test]
async fn the_trash_keeps_every_table_a_deleted_document_empties() {
    let pool = fresh_database().await;
    let emptied: Vec<String> = sqlx::query_scalar(
        "with recursive emptied as (
             select 'documents'::regclass::oid as at
             union
             select c.conrelid from pg_constraint c join emptied on c.confrelid = emptied.at
             where c.contype = 'f' and c.confdeltype = 'c'
         )
         select at::regclass::text from emptied",
    )
    .fetch_all(&pool)
    .await
    .expect("cascades");
    let kept: BTreeSet<&str> = WITH_A_DOCUMENT.iter().map(|(table, _)| *table).collect();
    assert_eq!(
        emptied.iter().map(String::as_str).collect::<BTreeSet<_>>(),
        kept
    );
}

#[tokio::test]
async fn undo_puts_a_deleted_post_back_exactly_as_it_was() {
    let pool = fresh_database().await;
    let id = full_post(&pool, "pacelc").await;
    let before = everything_of(&pool, id).await;

    let entry = discard(&pool, "pacelc").await;
    let left: i64 = sqlx::query_scalar(
        "select (select count(*) from comments) + (select count(*) from documents)",
    )
    .fetch_one(&pool)
    .await
    .expect("count");
    assert_eq!(left, 0);
    let listed = trash::list(&pool).await.expect("list");
    assert_eq!(listed[0].what, "post");
    assert_eq!(listed[0].place, "/writing/pacelc");
    assert_eq!(listed[0].comes_back_with(), "2 comments, 1 review link");

    restored(&pool, entry, PutBack::AsItWas).await;
    assert_eq!(everything_of(&pool, id).await, before);
    assert!(trash::list(&pool).await.expect("list").is_empty());
}

#[tokio::test]
async fn a_post_restored_from_the_trash_is_a_draft_at_a_free_address() {
    let pool = fresh_database().await;
    let id = full_post(&pool, "pacelc").await;
    let entry = discard(&pool, "pacelc").await;
    let newer = full_post_named_again(&pool).await;

    let outcome = restored(&pool, entry, PutBack::AsDraft).await;

    assert_eq!(outcome.slug.as_deref(), Some("pacelc-2"));
    assert!(outcome.note.expect("said").contains("pacelc is taken"));
    let states: Vec<(Uuid, String, bool)> =
        sqlx::query_as("select id, status, published_at is null from documents order by slug")
            .fetch_all(&pool)
            .await
            .expect("documents");
    assert_eq!(
        states,
        [
            (newer, "published".to_owned(), false),
            (id, "draft".to_owned(), true)
        ]
    );
}

async fn full_post_named_again(pool: &PgPool) -> Uuid {
    let id = Uuid::now_v7();
    run(
        pool,
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, published_at)
         values ($1, 'pacelc', 'post', 'Again', '', '', 'published', now())",
        id,
    )
    .await;
    id
}

#[tokio::test]
async fn a_restored_part_goes_last_when_its_place_in_the_series_is_taken() {
    let pool = fresh_database().await;
    let series = Uuid::now_v7();
    run(
        &pool,
        "insert into series (id, slug, name) values ($1, 'cap', 'CAP')",
        series,
    )
    .await;
    let id = full_post(&pool, "pacelc").await;
    run(
        &pool,
        "update documents set series_id = $1, series_part = 1",
        series,
    )
    .await;
    let entry = discard(&pool, "pacelc").await;
    run(
        &pool,
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, series_id, series_part)
         values (gen_random_uuid(), 'first', 'post', 'First', '', '', 'draft', $1, 1)",
        series,
    )
    .await;

    restored(&pool, entry, PutBack::AsDraft).await;

    let part: i32 = sqlx::query_scalar("select series_part from documents where id = $1")
        .bind(id)
        .fetch_one(&pool)
        .await
        .expect("part");
    assert_eq!(part, 2);
}

/// Comments moved to GitHub, but one thrown away before that is still in the Trash and still goes back.
#[tokio::test]
async fn a_comment_comes_back_with_its_replies_but_not_without_its_post() {
    let pool = fresh_database().await;
    let post = full_post(&pool, "pacelc").await;
    let comment: Uuid = sqlx::query_scalar("select id from comments where parent_id is null")
        .fetch_one(&pool)
        .await
        .expect("comment");
    run(
        &pool,
        "insert into trash (id, kind, title, place, snapshot)
         select $1, 'comment', 'The arrows are reversed', 'Bo on PACELC',
                jsonb_build_object('comments', (select jsonb_agg(to_jsonb(c)) from comments c))",
        comment,
    )
    .await;
    run(&pool, "delete from comments where document_id = $1", post).await;
    let listed = trash::list(&pool).await.expect("list");
    assert_eq!(listed[0].place, "Bo on PACELC");
    assert_eq!(listed[0].comes_back_with(), "1 reply");

    let post_entry = discard(&pool, "pacelc").await;
    let refused = trash::restore(&pool, &uploads(), comment, PutBack::AsDraft, None)
        .await
        .expect("restore");
    assert!(matches!(refused, Restored::Refused(_)));
    restored(&pool, post_entry, PutBack::AsItWas).await;
    restored(&pool, comment, PutBack::AsDraft).await;

    let back: Vec<Option<Uuid>> = sqlx::query_scalar(
        "select parent_id from comments where document_id = $1 order by parent_id nulls first",
    )
    .bind(post)
    .fetch_all(&pool)
    .await
    .expect("comments");
    assert_eq!(back, [None, Some(comment)]);
}

#[tokio::test]
async fn an_image_leaves_the_web_and_comes_back_and_one_a_trashed_post_shows_is_still_used() {
    let pool = fresh_database().await;
    let storage = uploads();
    let media = PgMediaRepository::new(pool.clone());
    let url = storage.put_as("kept.png", b"o").await.expect("file");
    media
        .insert(&url, "kept.png", "image/png", 1)
        .await
        .expect("row");
    full_post(&pool, "pacelc").await;
    let post = discard(&pool, "pacelc").await;
    assert!(!media.list().await.expect("list")[0].unused);

    let entry = trash::discard_image(&pool, &storage, &url, None)
        .await
        .expect("moved")
        .expect("there");
    assert!(media.list().await.expect("list").is_empty());
    let back = trash::restore(&pool, &storage, entry, PutBack::AsDraft, None)
        .await
        .expect("restore");
    assert!(matches!(back, Restored::Done(_)));
    assert_eq!(media.list().await.expect("list")[0].url, url);

    assert!(trash::erase(&pool, &storage, post).await.expect("erased"));
    assert!(media.list().await.expect("list")[0].unused);
}

#[tokio::test]
async fn only_what_has_been_there_for_its_whole_month_is_erased_by_itself() {
    let pool = fresh_database().await;
    let storage = uploads();
    let old = full_post(&pool, "old").await;
    discard(&pool, "old").await;
    run(
        &pool,
        "update trash set deleted_at = now() - interval '31 days' where id = $1",
        old,
    )
    .await;
    full_post(&pool, "recent").await;
    discard(&pool, "recent").await;

    assert_eq!(
        trash::erase_expired(&pool, &storage).await.expect("erased"),
        1
    );
    assert_eq!(
        trash::list(&pool).await.expect("list")[0].place,
        "/writing/recent"
    );
    assert_eq!(trash::erase_all(&pool, &storage).await.expect("emptied"), 1);
}
