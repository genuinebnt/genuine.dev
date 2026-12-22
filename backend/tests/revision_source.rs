//! Where each revision came from, and the starting point of an assistant run (docs/AGENT-PLAN.md §39, §15), against a real
//! Postgres. Uses `TEST_DATABASE_SERVER_URL` like `moderation_restore.rs`.

mod support;

use genuine_dev::app::ports::{RevisionRepository, RevisionSnapshot};
use genuine_dev::domain::{RevisionAuthor, RevisionSource};
use genuine_dev::infra::agent::journal;
use genuine_dev::infra::repo::PgRevisionRepository;
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

use support::fresh_database;

async fn draft(pool: &PgPool, slug: &str) {
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status)
         values ($1, $2, 'post', $2, 'body', '<p>body</p>', 'draft')",
    )
    .bind(Uuid::now_v7())
    .bind(slug)
    .execute(pool)
    .await
    .expect("draft");
}

async fn write(
    repo: &PgRevisionRepository,
    slug: &str,
    body: &str,
    source: RevisionSource,
    run_id: Option<Uuid>,
) -> Option<Uuid> {
    let metadata = json!({});
    repo.insert(
        slug,
        &RevisionSnapshot {
            title: "Title",
            summary: None,
            body_markdown: body,
            cover_image: None,
            status: "draft",
            metadata: &metadata,
            author: if source == RevisionSource::Agent {
                RevisionAuthor::Assistant
            } else {
                RevisionAuthor::You
            },
            source,
            run_id,
        },
    )
    .await
    .expect("insert")
}

#[tokio::test]
async fn each_revision_keeps_its_source_and_run_and_an_identical_save_writes_nothing() {
    let pool = fresh_database().await;
    draft(&pool, "wal").await;
    let repo = PgRevisionRepository::new(pool.clone());
    let run = Uuid::now_v7();

    let typed = write(&repo, "wal", "one", RevisionSource::Owner, None).await;
    let auto = write(&repo, "wal", "two", RevisionSource::Autosave, None).await;
    let agent = write(&repo, "wal", "three", RevisionSource::Agent, Some(run)).await;
    let same = write(&repo, "wal", "three", RevisionSource::Owner, None).await;

    assert!(typed.is_some() && auto.is_some() && agent.is_some());
    assert_eq!(same, None, "the text is what the last revision holds");
    let listed = repo.list("wal").await.expect("list");
    let seen: Vec<(RevisionSource, Option<Uuid>)> = listed
        .iter()
        .rev()
        .map(|revision| (revision.source, revision.run_id))
        .collect();
    assert_eq!(
        seen,
        [
            (RevisionSource::Owner, None),
            (RevisionSource::Autosave, None),
            (RevisionSource::Agent, Some(run))
        ]
    );
}

#[tokio::test]
async fn a_runs_first_edit_pins_the_version_it_started_from_and_pruning_keeps_it() {
    let pool = fresh_database().await;
    draft(&pool, "wal").await;
    let repo = PgRevisionRepository::new(pool.clone());
    let run = Uuid::now_v7();
    let starting = write(&repo, "wal", "start", RevisionSource::Owner, None)
        .await
        .expect("starting revision");

    write(&repo, "wal", "edit 1", RevisionSource::Agent, Some(run)).await;
    let second = write(&repo, "wal", "edit 2", RevisionSource::Agent, Some(run))
        .await
        .expect("second edit");
    // A long session, then the owner's own saves: far more revisions than the history keeps.
    for n in 0..60 {
        write(
            &repo,
            "wal",
            &format!("later {n}"),
            RevisionSource::Owner,
            None,
        )
        .await;
    }

    let kept: Vec<Uuid> = repo
        .list("wal")
        .await
        .expect("list")
        .into_iter()
        .map(|revision| revision.id)
        .collect();
    assert!(
        kept.contains(&starting),
        "the run's starting point survives pruning"
    );
    assert!(
        !kept.contains(&second),
        "only the starting point is pinned, not every edit the run made"
    );
}

#[tokio::test]
async fn a_journaled_change_can_say_which_revision_it_created() {
    let pool = fresh_database().await;
    let entry = journal::record(
        &pool,
        Uuid::now_v7(),
        "docs.replace_text",
        ("document", "wal"),
        &json!({ "text": "a" }),
        &json!({ "text": "b" }),
    )
    .await
    .expect("record");
    let revision = Uuid::now_v7();

    journal::attach_revision(&pool, entry, revision).await;

    let found = journal::get(&pool, entry).await.expect("get").expect("row");
    assert_eq!(found.revision_id, Some(revision));
}

#[tokio::test]
async fn an_agent_save_writes_the_assistants_revision_with_its_run_and_reports_its_id() {
    use genuine_dev::app::document_use_cases::{SaveDocument, SaveDocumentInput};
    use genuine_dev::infra::document_index::PgDocumentIndexRepository;
    use genuine_dev::infra::links::load_slug_index;
    use genuine_dev::infra::repo::PgContentRepository;
    use render::MarkdownRenderer;

    let pool = fresh_database().await;
    let content = PgContentRepository::new(pool.clone());
    let revisions = PgRevisionRepository::new(pool.clone());
    let index = PgDocumentIndexRepository::new(pool.clone());
    let renderer = MarkdownRenderer::new();
    let targets = load_slug_index(&pool).await.expect("targets");
    let run = Uuid::now_v7();

    let saved = SaveDocument::new(&content, &renderer, &revisions, &index)
        .sourced(RevisionSource::Agent, Some(run))
        .execute(
            SaveDocumentInput {
                slug: "wal".to_owned(),
                kind: "post".to_owned(),
                title: "WAL".to_owned(),
                summary: String::new(),
                status: "draft".to_owned(),
                scheduled_at: None,
                body_markdown: "words".to_owned(),
                cover_image: None,
                series: None,
                metadata: json!({}),
            },
            &targets,
        )
        .await
        .expect("saved");

    let revision = repo_revision(&revisions, saved.revision).await;
    assert_eq!(revision.source, RevisionSource::Agent);
    assert_eq!(revision.run_id, Some(run));
    assert_eq!(revision.author, RevisionAuthor::Assistant);
}

/// A draft that reached the database without a save (or before history existed) still has its starting text kept.
#[tokio::test]
async fn a_runs_first_save_keeps_the_text_it_started_from_even_when_history_had_none() {
    use genuine_dev::app::document_use_cases::{SaveDocument, SaveDocumentInput};
    use genuine_dev::infra::document_index::PgDocumentIndexRepository;
    use genuine_dev::infra::links::load_slug_index;
    use genuine_dev::infra::repo::PgContentRepository;
    use render::MarkdownRenderer;

    let pool = fresh_database().await;
    draft(&pool, "wal").await;
    let content = PgContentRepository::new(pool.clone());
    let revisions = PgRevisionRepository::new(pool.clone());
    let index = PgDocumentIndexRepository::new(pool.clone());
    let renderer = MarkdownRenderer::new();
    let targets = load_slug_index(&pool).await.expect("targets");
    let run = Uuid::now_v7();

    SaveDocument::new(&content, &renderer, &revisions, &index)
        .sourced(RevisionSource::Agent, Some(run))
        .execute(
            SaveDocumentInput {
                slug: "wal".to_owned(),
                kind: "post".to_owned(),
                title: "wal".to_owned(),
                summary: String::new(),
                status: "draft".to_owned(),
                scheduled_at: None,
                body_markdown: "the assistant's words".to_owned(),
                cover_image: None,
                series: None,
                metadata: json!({}),
            },
            &targets,
        )
        .await
        .expect("saved");

    let history = revisions.list("wal").await.expect("list");
    let bodies: Vec<&str> = history
        .iter()
        .map(|revision| revision.body_markdown.as_str())
        .collect();
    assert_eq!(bodies, ["the assistant's words", "body"]);
    let pinned: Vec<String> =
        sqlx::query_scalar("select body_markdown from document_revisions where pinned")
            .fetch_all(&pool)
            .await
            .expect("pinned");
    assert_eq!(pinned, ["body"]);
}

async fn repo_revision(
    repo: &PgRevisionRepository,
    id: Option<Uuid>,
) -> genuine_dev::app::ports::Revision {
    let id = id.expect("the save reports the revision it wrote");
    repo.get("wal", id).await.expect("get").expect("revision")
}
