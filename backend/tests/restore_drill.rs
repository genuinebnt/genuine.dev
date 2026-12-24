//! Restore drills against a real Postgres: a faithful backup passes and leaves nothing behind,
//! each kind of gap is named, and the host's claim-and-report cycle for dump drills.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `sample_content_and_backup.rs`.

mod support;

use std::collections::BTreeMap;
use std::path::PathBuf;

use genuine_dev::app::ports::ContentRepository;
use genuine_dev::domain::{Document, DocumentVersion, Kind, Lifecycle, Slug};
use genuine_dev::infra::content_backup::{export, import};
use genuine_dev::infra::notifications::NotificationHub;
use genuine_dev::infra::repo::PgContentRepository;
use genuine_dev::infra::restore_drill::assess::Alert;
use genuine_dev::infra::restore_drill::{self, DrillCheck, DrillResult, Trigger, content};
use genuine_dev::infra::working_copies::{self, Closed, CopyFields, SavedCopy, WrittenOn};
use serde_json::json;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use support::fresh_database;

/// Scratch databases are counted server-wide, so drills that run side by side would see each other's.
static ONE_DRILL_AT_A_TIME: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

fn post(slug: &str, body: &str, lifecycle: Lifecycle) -> Document {
    Document {
        id: Uuid::now_v7(),
        slug: slug.to_owned(),
        kind: Kind::Post,
        title: format!("Title of {slug}"),
        summary: None,
        body_markdown: body.to_owned(),
        body_html: format!("<p>{body}</p>"),
        reading_min: 1,
        lifecycle,
        cover_image: None,
        series: None,
        metadata: json!({ "topic": "rust", "tags": [] }),
        updated_at: OffsetDateTime::now_utc(),
    }
}

fn published() -> Lifecycle {
    Lifecycle::Published {
        at: OffsetDateTime::from_unix_timestamp(1_762_000_000).unwrap(),
    }
}

/// An uploads folder holding the named files.
fn uploads_with(names: &[&str]) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("drill-uploads-{}", Uuid::now_v7()));
    std::fs::create_dir_all(&dir).unwrap();
    for name in names {
        std::fs::write(dir.join(name), b"image").unwrap();
    }
    dir
}

async fn live_with_two_posts() -> PgPool {
    let live = fresh_database().await;
    let repo = PgContentRepository::new(live.clone());
    repo.upsert(&post(
        "with-image",
        "![x](/uploads/diagram.png)",
        published(),
    ))
    .await
    .unwrap();
    repo.upsert(&post("a-draft", "unfinished", Lifecycle::Draft))
        .await
        .unwrap();
    live
}

fn check<'a>(result: &'a DrillResult, name_part: &str) -> &'a DrillCheck {
    result
        .checks
        .iter()
        .find(|check| check.name.contains(name_part))
        .unwrap_or_else(|| panic!("no check named like `{name_part}`"))
}

async fn scratch_databases(live: &PgPool) -> i64 {
    sqlx::query_scalar("select count(*) from pg_database where datname like 'restore_drill_%'")
        .fetch_one(live)
        .await
        .unwrap()
}

#[tokio::test(flavor = "multi_thread")]
async fn a_faithful_backup_passes_every_check_and_leaves_no_scratch_database() {
    let _alone = ONE_DRILL_AT_A_TIME.lock().await;
    let live = live_with_two_posts().await;
    let backup = export::snapshot(&live).await.unwrap();
    let uploads = uploads_with(&["diagram.png"]);

    let result = content::drill_files(&live, &backup, OffsetDateTime::now_utc(), &uploads)
        .await
        .unwrap();

    assert!(
        result.checks.iter().all(|check| check.ok),
        "{:?}",
        result.checks
    );
    let posts = result
        .diff
        .iter()
        .find(|line| line.label == "post")
        .unwrap();
    assert_eq!((posts.live, posts.restored), (2, 2));
    assert_eq!(scratch_databases(&live).await, 0);
}

#[tokio::test(flavor = "multi_thread")]
async fn routines_and_their_versions_come_back_switched_off() {
    let _alone = ONE_DRILL_AT_A_TIME.lock().await;
    let live = live_with_two_posts().await;
    let routine: Uuid = sqlx::query_scalar(
        "insert into agent_workflows (name, enabled, version, definition, hash) \
         values ('weekly-review', true, 2, '{\"name\":\"weekly-review\"}', 'hash-2') returning id",
    )
    .fetch_one(&live)
    .await
    .unwrap();
    for version in 1..=2 {
        sqlx::query(
            "insert into agent_workflow_versions (workflow_id, version, definition, hash) \
             values ($1, $2, '{}', 'hash')",
        )
        .bind(routine)
        .bind(version)
        .execute(&live)
        .await
        .unwrap();
    }
    let backup = export::snapshot(&live).await.unwrap();

    let result = content::drill_files(
        &live,
        &backup,
        OffsetDateTime::now_utc(),
        &uploads_with(&["diagram.png"]),
    )
    .await
    .unwrap();

    let routines = check(&result, "routine");
    assert!(routines.ok, "{}", routines.detail);
    assert_eq!(routines.detail, "1 in the backup, 1 restored");
    let line = result
        .diff
        .iter()
        .find(|line| line.label == "routines")
        .unwrap();
    assert_eq!((line.live, line.restored), (1, 1));
}

#[tokio::test(flavor = "multi_thread")]
async fn what_the_owner_taught_the_assistant_comes_back_without_trashed_or_refused_notes() {
    let _alone = ONE_DRILL_AT_A_TIME.lock().await;
    let live = live_with_two_posts().await;
    for statement in [
        "insert into agent_memories (id, body, always) values (gen_random_uuid(), 'Writes British English', true)",
        "insert into agent_memories (id, body, state, origin) values \
         (gen_random_uuid(), 'Prefers short intros', 'proposed', 'from a chat')",
        "insert into agent_memories (id, body, trashed_at) values (gen_random_uuid(), 'Thrown away', now())",
        "insert into agent_memories (id, body, state) values (gen_random_uuid(), 'Refused', 'rejected')",
        "insert into agent_imported_skills (name, text, version, on_for_owner) values ('tidy', 'Tidy up.', 'v1', true)",
        "insert into agent_specs (name, version, toml, content_hash) values ('helper', 1, 'name = 1', 'h')",
        "insert into agent_threads (id, title, pinned, about_scope, about_ref) values \
         ('00000000-0000-0000-0000-00000000000a', 'Rings', true, 'document', 'wal')",
        "insert into agent_threads (id, title, deleted_at) values \
         ('00000000-0000-0000-0000-00000000000b', 'Thrown away', now())",
        "insert into agent_thread_turns (run_id, thread_id, prompt, answer, status, flag_note) values \
         (gen_random_uuid(), '00000000-0000-0000-0000-00000000000a', 'Why a ring?', 'It never grows.', 'finished', ''), \
         (gen_random_uuid(), '00000000-0000-0000-0000-00000000000a', 'And now?', null, 'running', ''), \
         (gen_random_uuid(), '00000000-0000-0000-0000-00000000000b', 'Old', 'Older', 'finished', '')",
    ] {
        sqlx::query(statement).execute(&live).await.unwrap();
    }
    let backup = export::snapshot(&live).await.unwrap();

    let result = content::drill_files(
        &live,
        &backup,
        OffsetDateTime::now_utc(),
        &uploads_with(&["diagram.png"]),
    )
    .await
    .unwrap();

    let assistant = check(&result, "assistant");
    assert!(assistant.ok, "{}", assistant.detail);
    assert_eq!(
        assistant.detail,
        "1 conversations, 2 memories, 1 skills, 1 specs restored"
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn an_image_missing_from_the_uploads_folder_fails_the_drill_by_name() {
    let _alone = ONE_DRILL_AT_A_TIME.lock().await;
    let live = live_with_two_posts().await;
    let backup = export::snapshot(&live).await.unwrap();

    let result = content::drill_files(
        &live,
        &backup,
        OffsetDateTime::now_utc(),
        &uploads_with(&[]),
    )
    .await
    .unwrap();

    let uploads = check(&result, "image");
    assert!(!uploads.ok);
    assert!(uploads.detail.contains("diagram.png"), "{}", uploads.detail);
    assert!(result.checks.iter().filter(|check| !check.ok).count() == 1);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_document_older_than_the_backup_but_absent_from_it_fails_the_drill() {
    let _alone = ONE_DRILL_AT_A_TIME.lock().await;
    let live = live_with_two_posts().await;
    let mut backup: BTreeMap<String, Vec<u8>> = export::snapshot(&live).await.unwrap();
    backup.remove("content/posts/a-draft.md");

    let result = content::drill_files(
        &live,
        &backup,
        OffsetDateTime::now_utc(),
        &uploads_with(&["diagram.png"]),
    )
    .await
    .unwrap();

    let gap = check(&result, "No live document is missing");
    assert!(!gap.ok);
    assert!(gap.detail.contains("a-draft"), "{}", gap.detail);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_dump_drill_is_queued_claimed_once_and_its_failure_raises_the_alert() {
    let live = fresh_database().await;
    let hub = NotificationHub::new();

    restore_drill::start(&live, &hub, "unused", Trigger::Manual)
        .await
        .unwrap();
    let id = restore_drill::claim_queued_dump(&live)
        .await
        .unwrap()
        .expect("the queued drill is claimed");
    assert!(
        restore_drill::claim_queued_dump(&live)
            .await
            .unwrap()
            .is_none()
    );
    assert!(
        restore_drill::start(&live, &hub, "unused", Trigger::Manual)
            .await
            .is_err(),
        "a second drill cannot start while one runs"
    );

    let reported = restore_drill::record_dump_result(
        &live,
        &hub,
        id,
        DrillResult {
            backup_ref: Some("20261102-030000-nightly.sql.gz".to_owned()),
            backup_taken_at: Some(OffsetDateTime::now_utc()),
            checks: vec![DrillCheck {
                name: "documents is not empty".to_owned(),
                ok: false,
                detail: "0 rows".to_owned(),
            }],
            diff: Vec::new(),
            error: None,
        },
    )
    .await
    .unwrap();
    assert!(reported);

    let status = restore_drill::status(&live, OffsetDateTime::now_utc())
        .await
        .unwrap();
    assert_eq!(status.alert, Alert::Failing);
    assert!(status.reason.contains("documents is not empty"));
    let notified: i64 = sqlx::query_scalar(
        "select count(*) from notifications where kind = 'restore_drill_failed'",
    )
    .fetch_one(&live)
    .await
    .unwrap();
    assert_eq!(notified, 1);
    assert!(
        !restore_drill::record_dump_result(
            &live,
            &hub,
            id,
            DrillResult {
                backup_ref: None,
                backup_taken_at: None,
                checks: Vec::new(),
                diff: Vec::new(),
                error: None
            }
        )
        .await
        .unwrap(),
        "a finished drill cannot be reported twice"
    );
}

/// A pending edit of the live post `slug`, as the editor's autosave leaves it.
async fn pending_change(db: &PgPool, slug: &str, body: &str) {
    let base = PgContentRepository::new(db.clone())
        .get_by_slug(&Slug::parse(slug).unwrap())
        .await
        .unwrap()
        .expect("the live post");
    let saved = working_copies::save_copy(
        db,
        slug,
        &CopyFields {
            title: base.title.clone(),
            summary: String::new(),
            body_markdown: body.to_owned(),
            cover_image: None,
            metadata: json!({}),
        },
        &WrittenOn {
            base: DocumentVersion::of(base.updated_at),
            copy: None,
            writer: Uuid::now_v7(),
            run: None,
        },
        working_copies::Along::default(),
    )
    .await
    .unwrap();
    assert!(matches!(saved, SavedCopy::Saved(_)));
}

#[tokio::test(flavor = "multi_thread")]
async fn unpublished_changes_to_a_live_post_are_in_the_backup_and_can_be_published_after_a_restore()
{
    let _alone = ONE_DRILL_AT_A_TIME.lock().await;
    let live = live_with_two_posts().await;
    pending_change(&live, "with-image", "a better paragraph").await;
    let backup = export::snapshot(&live).await.unwrap();

    let drill = content::drill_files(
        &live,
        &backup,
        OffsetDateTime::now_utc(),
        &uploads_with(&["diagram.png"]),
    )
    .await
    .unwrap();
    let empty = fresh_database().await;
    let preview = import::import(&empty, &backup, false).await.unwrap();
    let applied = import::import(&empty, &backup, true).await.unwrap();

    let restored = check(&drill, "Unpublished changes");
    assert!(restored.ok, "{}", restored.detail);
    assert_eq!(restored.detail, "1 restored");
    assert_eq!(preview.new_collection_rows, applied.new_collection_rows);
    let copy = working_copies::open_copy(&empty, "with-image")
        .await
        .unwrap()
        .expect("the pending change came back");
    let post = PgContentRepository::new(empty.clone())
        .get_by_slug(&Slug::parse("with-image").unwrap())
        .await
        .unwrap()
        .expect("the post came back");
    assert_eq!(copy.body_markdown, "a better paragraph");
    assert_eq!(
        copy.base_version,
        DocumentVersion::of(post.updated_at).to_string(),
        "publishing it does not claim the live post moved on"
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn changes_waiting_on_a_scheduled_post_come_back_too() {
    let source = fresh_database().await;
    let next_week = Lifecycle::Scheduled {
        at: OffsetDateTime::now_utc() + time::Duration::days(7),
    };
    PgContentRepository::new(source.clone())
        .upsert(&post("next-week", "as scheduled", next_week))
        .await
        .unwrap();
    pending_change(&source, "next-week", "a better paragraph").await;
    let backup = export::snapshot(&source).await.unwrap();

    let empty = fresh_database().await;
    import::import(&empty, &backup, true).await.unwrap();

    let copy = working_copies::open_copy(&empty, "next-week")
        .await
        .unwrap();
    assert_eq!(
        copy.expect("the pending change came back").body_markdown,
        "a better paragraph"
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn a_pending_change_the_owner_already_answered_does_not_come_back_from_a_backup() {
    let live = live_with_two_posts().await;
    pending_change(&live, "with-image", "words they thought better of").await;
    let backup = export::snapshot(&live).await.unwrap();
    working_copies::close_copy(&live, "with-image", Closed::Discarded)
        .await
        .unwrap();

    import::import(&live, &backup, true).await.unwrap();

    let open = working_copies::open_copy(&live, "with-image")
        .await
        .unwrap();
    assert_eq!(open, None);
}
