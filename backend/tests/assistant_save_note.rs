//! A document save and the assistant's journal row for it are one transaction (docs/AGENT-PLAN.md §56): a change and
//! its row stand together or not at all, and putting a change back claims its row in the same transaction as the words,
//! so a second Undo can never put the words back twice. Real repositories on a real Postgres.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `assistant_undo.rs`.

mod support;

use genuine_dev::app::document_use_cases::{
    ChangeLifecycle, SaveDocument, SaveDocumentInput, SetDueDate, SetSocialCard,
};
use genuine_dev::app::ports::{ChangeNote, MadeChange};
use genuine_dev::domain::{Slug, SocialCard, Status};
use genuine_dev::error::AppError;
use genuine_dev::infra::agent::journal;
use genuine_dev::infra::document_index::PgDocumentIndexRepository;
use genuine_dev::infra::links::load_slug_index;
use genuine_dev::infra::repo::{PgContentRepository, PgRevisionRepository};
use render::MarkdownRenderer;
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

async fn save(pool: &PgPool, body: &str, note: Option<ChangeNote>) -> Result<(), AppError> {
    let content = PgContentRepository::new(pool.clone());
    let revisions = PgRevisionRepository::new(pool.clone());
    let index = PgDocumentIndexRepository::new(pool.clone());
    let renderer = MarkdownRenderer::new();
    let targets = load_slug_index(pool).await?;
    SaveDocument::new(&content, &renderer, &revisions, &index)
        .noting(note)
        .execute(
            SaveDocumentInput {
                slug: "wal".to_owned(),
                kind: "post".to_owned(),
                title: "WAL".to_owned(),
                summary: String::new(),
                status: "draft".to_owned(),
                scheduled_at: None,
                body_markdown: body.to_owned(),
                cover_image: None,
                series: None,
                metadata: json!({}),
            },
            &targets,
        )
        .await
        .map(|_| ())
}

async fn body(pool: &PgPool) -> String {
    sqlx::query_scalar("select body_markdown from documents where slug = 'wal'")
        .fetch_one(pool)
        .await
        .expect("the document")
}

fn made(run: Uuid) -> (Uuid, ChangeNote) {
    let id = Uuid::now_v7();
    (
        id,
        ChangeNote::Made(MadeChange {
            id,
            run,
            tool: "docs.replace_text".to_owned(),
            target_kind: "document".to_owned(),
            target_id: "wal".to_owned(),
            before: json!({ "text": "protects" }),
            after: json!({ "text": "keeps" }),
        }),
    )
}

#[tokio::test]
async fn the_change_and_its_journal_row_are_saved_together() {
    let pool = fresh_database().await;
    save(&pool, "The log protects commits.", None)
        .await
        .expect("first save");
    let run = Uuid::now_v7();
    let (id, note) = made(run);

    save(&pool, "The log keeps commits.", Some(note))
        .await
        .expect("noted save");

    assert_eq!(body(&pool).await, "The log keeps commits.");
    let rows = journal::for_run(&pool, run).await.expect("journal");
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].id, id);
}

#[tokio::test]
async fn a_row_that_cannot_be_written_leaves_the_document_as_it_was() {
    let pool = fresh_database().await;
    save(&pool, "The log protects commits.", None)
        .await
        .expect("first save");
    // A run that does not exist breaks the journal's foreign key, so the note fails inside the save's transaction.
    let (_, note) = made(Uuid::now_v7());
    sqlx::query("alter table action_journal add constraint run_must_exist foreign key (run_id) references agent_runs (id)")
        .execute(&pool)
        .await
        .expect("constraint");

    let refused = save(&pool, "The log keeps commits.", Some(note)).await;

    assert!(refused.is_err(), "the save fails with its note");
    assert_eq!(
        body(&pool).await,
        "The log protects commits.",
        "nothing was saved without its row"
    );
}

#[tokio::test]
async fn putting_a_change_back_claims_its_row_with_the_words_and_never_twice() {
    let pool = fresh_database().await;
    save(&pool, "The log protects commits.", None)
        .await
        .expect("first save");
    let run = Uuid::now_v7();
    let (id, note) = made(run);
    save(&pool, "The log keeps commits.", Some(note))
        .await
        .expect("noted save");

    let back = || ChangeNote::TakenBack {
        entry: id,
        key: Some("press-1".to_owned()),
    };
    save(&pool, "The log protects commits.", Some(back()))
        .await
        .expect("undo");

    assert_eq!(body(&pool).await, "The log protects commits.");
    let rows = journal::for_run(&pool, run).await.expect("journal");
    assert_eq!(rows.len(), 2, "the change and its inverse");
    assert_eq!(rows[0].state, "undone");
    assert_eq!(rows[1].parent_id, Some(id));
    assert_eq!(
        journal::by_undo_key(&pool, "press-1")
            .await
            .expect("key")
            .map(|row| row.id),
        Some(rows[1].id)
    );

    // A second press finds the row already claimed: its words are not saved a second time.
    let again = save(&pool, "SOMETHING ELSE ENTIRELY", Some(back())).await;
    assert!(matches!(again, Err(AppError::Validation(_))), "{again:?}");
    assert_eq!(
        body(&pool).await,
        "The log protects commits.",
        "the second press changed nothing"
    );
    assert_eq!(
        journal::for_run(&pool, run).await.expect("journal").len(),
        2
    );
}

fn lifecycle_note(run: Uuid) -> (Uuid, ChangeNote) {
    let id = Uuid::now_v7();
    (
        id,
        ChangeNote::Made(MadeChange {
            id,
            run,
            tool: "docs.set_status".to_owned(),
            target_kind: "lifecycle".to_owned(),
            target_id: "wal".to_owned(),
            before: json!({ "lifecycle": { "status": "draft", "scheduled_at": null } }),
            after: json!({ "lifecycle": { "status": "published", "scheduled_at": null } }),
        }),
    )
}

async fn status(pool: &PgPool) -> String {
    sqlx::query_scalar("select status from documents where slug = 'wal'")
        .fetch_one(pool)
        .await
        .expect("the document")
}

#[tokio::test]
async fn a_status_change_and_its_journal_row_are_saved_together() {
    let pool = fresh_database().await;
    save(&pool, "The log protects commits.", None)
        .await
        .expect("first save");
    let run = Uuid::now_v7();
    let (id, note) = lifecycle_note(run);
    let content = PgContentRepository::new(pool.clone());

    ChangeLifecycle::new(&content)
        .noting(Some(note))
        .execute(
            &Slug::parse("wal").expect("slug"),
            Status::Published,
            None,
            time::OffsetDateTime::now_utc(),
        )
        .await
        .expect("changed")
        .expect("the document");

    assert_eq!(status(&pool).await, "published");
    let rows = journal::for_run(&pool, run).await.expect("journal");
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].id, id);
}

#[tokio::test]
async fn a_status_change_whose_row_cannot_be_written_leaves_the_status_as_it_was() {
    let pool = fresh_database().await;
    save(&pool, "The log protects commits.", None)
        .await
        .expect("first save");
    let (_, note) = lifecycle_note(Uuid::now_v7());
    sqlx::query("alter table action_journal add constraint run_must_exist foreign key (run_id) references agent_runs (id)")
        .execute(&pool)
        .await
        .expect("constraint");
    let content = PgContentRepository::new(pool.clone());

    let refused = ChangeLifecycle::new(&content)
        .noting(Some(note))
        .execute(
            &Slug::parse("wal").expect("slug"),
            Status::Published,
            None,
            time::OffsetDateTime::now_utc(),
        )
        .await;

    assert!(refused.is_err());
    assert_eq!(
        status(&pool).await,
        "draft",
        "nothing changed without its row"
    );
}

#[tokio::test]
async fn a_due_date_and_a_social_card_are_saved_with_their_rows() {
    let pool = fresh_database().await;
    save(&pool, "The log protects commits.", None)
        .await
        .expect("first save");
    let run = Uuid::now_v7();
    let content = PgContentRepository::new(pool.clone());
    let slug = Slug::parse("wal").expect("slug");
    let note = |tool: &str| {
        ChangeNote::Made(MadeChange {
            id: Uuid::now_v7(),
            run,
            tool: tool.to_owned(),
            target_kind: "x".to_owned(),
            target_id: "wal".to_owned(),
            before: json!({}),
            after: json!({}),
        })
    };

    SetDueDate::new(&content)
        .noting(Some(note("calendar.set_due")))
        .execute(&slug, Some("2027-01-02"), time::OffsetDateTime::now_utc())
        .await
        .expect("due")
        .expect("the document");
    SetSocialCard::new(&content)
        .noting(Some(note("docs.set_social")))
        .execute(
            &slug,
            SocialCard {
                title: Some("How the WAL works".to_owned()),
                ..SocialCard::default()
            },
            time::OffsetDateTime::now_utc(),
        )
        .await
        .expect("card")
        .expect("the document");

    let rows = journal::for_run(&pool, run).await.expect("journal");
    assert_eq!(rows.len(), 2);
    let metadata: serde_json::Value =
        sqlx::query_scalar("select metadata from documents where slug = 'wal'")
            .fetch_one(&pool)
            .await
            .expect("metadata");
    assert_eq!(metadata["due"], "2027-01-02");
    assert_eq!(metadata["social"]["title"], "How the WAL works");
}
