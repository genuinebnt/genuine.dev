//! A live post's working copy (docs/AGENT-PLAN.md §39) on a real Postgres: the copy is the owner's pending text and nothing a
//! reader or a search can reach, no editor writes over one it has not seen, and closing it keeps the text.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like the other integration tests.

mod support;

use genuine_dev::app::ports::ContentRepository;
use genuine_dev::domain::DocumentVersion;
use genuine_dev::infra::repo::PgContentRepository;
use genuine_dev::infra::working_copies::{
    self, Along, Closed, CopyFields, SavedCopy, WorkingCopy, WrittenOn,
};
use serde_json::json;
use sqlx::PgPool;
use support::fresh_database;
use uuid::Uuid;

async fn live_post(pool: &PgPool) {
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, search_text, status, published_at)
         values (gen_random_uuid(), 'wal', 'post', 'WAL', 'The log is written first.', '<p>x</p>',
                 'The log is written first.', 'published', now())",
    )
    .execute(pool)
    .await
    .expect("live post");
}

fn fields(body: &str) -> CopyFields {
    CopyFields {
        title: "WAL, revised".to_owned(),
        summary: String::new(),
        body_markdown: body.to_owned(),
        cover_image: None,
        metadata: json!({}),
    }
}

/// One open editor: who it is, the live version its text is written against and the copy it last saw.
struct Editor {
    writer: Uuid,
    base: &'static str,
    copy: Option<DocumentVersion>,
}

impl Editor {
    fn opened_on(base: &'static str) -> Self {
        Self {
            writer: Uuid::now_v7(),
            base,
            copy: None,
        }
    }

    async fn write(&self, pool: &PgPool, slug: &str, body: &str) -> SavedCopy {
        let on = WrittenOn {
            base: DocumentVersion::parse(self.base).expect("a version"),
            copy: self.copy,
            writer: self.writer,
            run: None,
        };
        working_copies::save_copy(pool, slug, &fields(body), &on, Along::default())
            .await
            .expect("no error")
    }

    async fn keep(&self, pool: &PgPool, body: &str) -> WorkingCopy {
        match self.write(pool, "wal", body).await {
            SavedCopy::Saved(copy) => copy,
            other => panic!("not saved: {other:?}"),
        }
    }
}

#[tokio::test]
async fn pending_text_is_kept_apart_from_what_readers_and_search_see() {
    let pool = fresh_database().await;
    live_post(&pool).await;

    Editor::opened_on("1")
        .keep(&pool, "A pending sentence, zanzibarquartz.")
        .await;

    let live: String = sqlx::query_scalar("select body_markdown from documents where slug = 'wal'")
        .fetch_one(&pool)
        .await
        .expect("live body");
    let found = PgContentRepository::new(pool.clone())
        .search_published("zanzibarquartz")
        .await
        .expect("search");
    assert_eq!(live, "The log is written first.");
    assert!(found.is_empty());
}

#[tokio::test]
async fn a_copy_says_which_live_version_its_text_was_written_against() {
    let pool = fresh_database().await;
    live_post(&pool).await;
    let mut editor = Editor::opened_on("100");
    editor.keep(&pool, "one").await;

    // The live post moved on, and the owner chose to keep this text on top of what is live now.
    editor.base = "200";
    let again = editor.keep(&pool, "two").await;

    assert_eq!(again.base_version, "200");
    assert_eq!(again.body_markdown, "two");
}

#[tokio::test]
async fn an_editor_does_not_write_over_pending_changes_it_has_not_seen() {
    let pool = fresh_database().await;
    live_post(&pool).await;
    let laptop = Editor::opened_on("100").keep(&pool, "on the laptop").await;
    let mut phone = Editor::opened_on("100");

    let refused = phone.write(&pool, "wal", "on the phone").await;
    assert_eq!(refused, SavedCopy::ReplacedElsewhere(laptop.clone()));

    phone.copy = Some(laptop.version());
    assert_eq!(phone.keep(&pool, "both").await.body_markdown, "both");
}

#[tokio::test]
async fn an_editor_whose_answer_was_lost_can_still_write_over_its_own_text() {
    let pool = fresh_database().await;
    live_post(&pool).await;
    let editor = Editor::opened_on("100");
    editor.keep(&pool, "one").await;

    // It never heard back, so it still says it has seen no copy.
    assert_eq!(editor.keep(&pool, "two").await.body_markdown, "two");
}

#[tokio::test]
async fn a_discarded_copy_is_not_offered_but_its_text_stays_and_a_new_edit_starts_afresh() {
    let pool = fresh_database().await;
    live_post(&pool).await;
    Editor::opened_on("100").keep(&pool, "one").await;

    assert!(
        working_copies::close_copy(&pool, "wal", Closed::Discarded)
            .await
            .expect("closed")
    );
    assert!(
        working_copies::open_copy(&pool, "wal")
            .await
            .expect("read")
            .is_none()
    );
    let kept: String = sqlx::query_scalar("select body_markdown from document_working_copies")
        .fetch_one(&pool)
        .await
        .expect("the row stays");
    assert_eq!(kept, "one");
    assert!(
        !working_copies::close_copy(&pool, "wal", Closed::Discarded)
            .await
            .expect("nothing open")
    );

    let fresh = Editor::opened_on("200").keep(&pool, "three").await;
    assert_eq!(
        fresh.base_version, "200",
        "a closed copy starts again from the live version"
    );
}

#[tokio::test]
async fn a_copy_of_a_post_that_does_not_exist_is_not_made() {
    let pool = fresh_database().await;

    let made = Editor::opened_on("1").write(&pool, "nope", "x").await;

    assert_eq!(made, SavedCopy::NoSuchDocument);
}
