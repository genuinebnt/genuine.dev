//! A document save and the assistant's journal row for it are one transaction (docs/AGENT-PLAN.md §56): a change and
//! its row stand together or not at all, and putting a change back claims its row in the same transaction as the words,
//! so a second Undo can never put the words back twice. Real repositories on a real Postgres.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `assistant_undo.rs`.

mod support;

use genuine_dev::app::document_use_cases::{
    ChangeLifecycle, SaveDocument, SaveDocumentInput, SetDueDate, SetSocialCard,
};
use genuine_dev::app::ports::{ChangeNote, ContentRepository, MadeChange};
use genuine_dev::domain::{DocumentVersion, Slug, SocialCard, Status};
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
    save_from(pool, None, body, note).await
}

/// A save worked out from the draft as it was at `version`.
async fn save_from(
    pool: &PgPool,
    version: Option<DocumentVersion>,
    body: &str,
    note: Option<ChangeNote>,
) -> Result<(), AppError> {
    let content = PgContentRepository::new(pool.clone());
    let revisions = PgRevisionRepository::new(pool.clone());
    let index = PgDocumentIndexRepository::new(pool.clone());
    let renderer = MarkdownRenderer::new();
    let targets = load_slug_index(pool).await?;
    SaveDocument::new(&content, &renderer, &revisions, &index)
        .noting(note)
        .expecting_version(version)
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
            call: None,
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
async fn of_saves_made_at_once_from_one_version_only_the_first_stands() {
    let pool = fresh_database().await;
    save(&pool, "The log protects commits.", None)
        .await
        .expect("first save");
    let read = PgContentRepository::new(pool.clone())
        .get_by_slug(&Slug::parse("wal").expect("slug"))
        .await
        .expect("read")
        .expect("the document");
    let version = Some(DocumentVersion::of(read.updated_at));
    let run = Uuid::now_v7();

    let saves = (0..6).map(|n| {
        let pool = pool.clone();
        async move { save_from(&pool, version, &format!("Edit {n}."), Some(made(run).1)).await }
    });
    let outcomes = futures_util::future::join_all(saves).await;

    let stood = outcomes.iter().filter(|outcome| outcome.is_ok()).count();
    assert_eq!(stood, 1, "{outcomes:?}");
    assert!(
        outcomes
            .iter()
            .all(|outcome| matches!(outcome, Ok(()) | Err(AppError::EditedElsewhere { .. }))),
        "{outcomes:?}"
    );
    let rows = journal::for_run(&pool, run).await.expect("journal");
    assert_eq!(rows.len(), 1, "a refused save leaves no row either");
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
        target: None,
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
            call: None,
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
            call: None,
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

fn made_for(run: Uuid, tool: &str, target_kind: &str, target_id: &str) -> (Uuid, ChangeNote) {
    let id = Uuid::now_v7();
    (
        id,
        ChangeNote::Made(MadeChange {
            id,
            run,
            call: None,
            tool: tool.to_owned(),
            target_kind: target_kind.to_owned(),
            target_id: target_id.to_owned(),
            before: json!({}),
            after: json!({}),
        }),
    )
}

/// A run that does not exist breaks the journal's foreign key, so a note for it cannot be written.
async fn make_journal_unwritable(pool: &PgPool) {
    sqlx::query("alter table action_journal add constraint run_must_exist foreign key (run_id) references agent_runs (id) not valid")
        .execute(pool)
        .await
        .expect("constraint");
}

#[tokio::test]
async fn an_idea_its_edit_and_its_removal_are_saved_with_their_rows_and_taken_back_once() {
    use genuine_dev::domain::IdeaDraft;
    use genuine_dev::infra::ideas::PgIdeaRepository;
    let pool = fresh_database().await;
    let ideas = PgIdeaRepository::new(pool.clone());
    let run = Uuid::now_v7();
    let draft = |title: &str| IdeaDraft::new(title, None, None, "").expect("idea");
    let id = Uuid::now_v7();
    let (created, note) = made_for(run, "ideas.add", "idea", &id.to_string());

    ideas
        .create(&draft("Queues"), Some(id), Some(&note))
        .await
        .expect("created with its row");
    let (_, note) = made_for(run, "ideas.update", "idea", &id.to_string());
    ideas
        .update(id, &draft("Lock-free queues"), Some(&note))
        .await
        .expect("updated")
        .expect("the idea");
    let (_, note) = made_for(run, "ideas.delete", "idea", &id.to_string());
    assert!(ideas.delete(id, Some(&note)).await.expect("deleted"));

    let rows = journal::for_run(&pool, run).await.expect("journal");
    assert_eq!(rows.len(), 3, "each change has its row");
    assert_eq!(rows[0].id, created);

    // Taking the creation back claims its row, and a second press changes nothing.
    let back = || ChangeNote::TakenBack {
        entry: created,
        key: None,
        target: None,
    };
    ideas
        .create(&draft("Queues, restored"), Some(id), Some(&back()))
        .await
        .expect("put back under the same id");
    let again = ideas
        .create(&draft("Twice"), Some(Uuid::now_v7()), Some(&back()))
        .await;
    assert!(
        matches!(again, Err(AppError::Validation(_))),
        "a second press is refused"
    );
    let titles: Vec<String> = ideas
        .list_open()
        .await
        .expect("lane")
        .into_iter()
        .map(|idea| idea.title)
        .collect();
    assert_eq!(
        titles,
        ["Queues, restored"],
        "the second press wrote nothing"
    );
}

#[tokio::test]
async fn an_idea_whose_row_cannot_be_written_is_not_saved_and_a_missing_one_leaves_no_row() {
    use genuine_dev::domain::IdeaDraft;
    use genuine_dev::infra::ideas::PgIdeaRepository;
    let pool = fresh_database().await;
    let ideas = PgIdeaRepository::new(pool.clone());
    let draft = IdeaDraft::new("Queues", None, None, "").expect("idea");
    let run = Uuid::now_v7();
    let (_, note) = made_for(run, "ideas.add", "idea", "x");
    make_journal_unwritable(&pool).await;

    assert!(ideas.create(&draft, None, Some(&note)).await.is_err());
    assert!(ideas.list_open().await.expect("lane").is_empty());
    let nothing = ideas
        .update(Uuid::now_v7(), &draft, Some(&note))
        .await
        .expect("no error for a missing idea");
    assert!(
        nothing.is_none(),
        "an idea that is not there is not changed"
    );
}

#[tokio::test]
async fn a_term_and_a_redirect_are_saved_with_their_rows_or_not_at_all() {
    use genuine_dev::domain::{GlossaryEntry, RedirectKind, RedirectRule};
    use genuine_dev::infra::glossary::PgGlossary;
    use genuine_dev::infra::redirects::PgRedirectRepository;
    let pool = fresh_database().await;
    let run = Uuid::now_v7();
    let glossary = PgGlossary::new(pool.clone());
    let redirects = PgRedirectRepository::new(pool.clone());
    let term = GlossaryEntry::parse("WAL", "Write-ahead log").expect("term");
    let rule = RedirectRule::new("/old", "/new", RedirectKind::Manual).expect("rule");
    let (_, term_note) = made_for(run, "glossary.add", "term", "x");
    let (_, rule_note) = made_for(run, "redirects.set", "redirect", "/old");

    glossary
        .add(&term, None, Some(&term_note))
        .await
        .expect("term with its row");
    redirects
        .save(&rule, Some(&rule_note))
        .await
        .expect("rule with its row");
    assert_eq!(
        journal::for_run(&pool, run).await.expect("journal").len(),
        2
    );

    make_journal_unwritable(&pool).await;
    let (_, unwritable) = made_for(Uuid::now_v7(), "redirects.delete", "redirect", "/old");
    assert!(redirects.delete("/old", Some(&unwritable)).await.is_err());
    assert_eq!(
        redirects.list().await.expect("rules").len(),
        1,
        "the rule stays when its row cannot be written"
    );
}

#[tokio::test]
async fn a_series_and_its_parts_are_saved_with_rows_that_say_what_the_write_moved() {
    use genuine_dev::app::content_ordering::{SetSeriesParts, SetSeriesPartsInput};
    use genuine_dev::domain::{Series, SeriesStatus};
    use genuine_dev::infra::repo::PgContentOrderingRepository;
    use genuine_dev::infra::series::PgSeriesRepository;
    let pool = fresh_database().await;
    save(&pool, "The log protects commits.", None)
        .await
        .expect("a post to be a part");
    let run = Uuid::now_v7();
    let series = Series::new(
        "Inside Postgres",
        "",
        SeriesStatus::InProgress,
        vec![],
        vec![],
    )
    .expect("series");
    let (_, note) = made_for(run, "series.create", "series", series.slug.as_str());
    PgSeriesRepository::new(pool.clone())
        .create(&series, Some(&note))
        .await
        .expect("series with its row");

    let ordering = PgContentOrderingRepository::new(pool.clone());
    let parts = |slugs: &[&str], note| {
        let ordering = &ordering;
        let slugs: Vec<String> = slugs.iter().map(|s| (*s).to_owned()).collect();
        let series = series.slug.clone();
        async move {
            SetSeriesParts::new(ordering)
                .noting(note)
                .execute(SetSeriesPartsInput { series, slugs })
                .await
        }
    };
    let (parts_row, note) = made_for(run, "series.set_parts", "series", series.slug.as_str());
    parts(&["wal"], Some(note)).await.expect("parts with a row");

    let row = journal::get(&pool, parts_row)
        .await
        .expect("journal")
        .expect("the row");
    assert_eq!(row.before["placements"][0]["series"], json!(null));
    assert_eq!(
        row.after["placements"][0]["series"],
        json!(series.slug.as_str()),
        "the row says what the write moved, which the tool could not know"
    );

    // A part that is not a post fails the whole write: no row for a change that was not made.
    let (refused_row, note) = made_for(run, "series.set_parts", "series", series.slug.as_str());
    assert!(parts(&["wal", "nope"], Some(note)).await.is_err());
    assert!(
        journal::get(&pool, refused_row)
            .await
            .expect("journal")
            .is_none()
    );
}

#[tokio::test]
async fn a_setting_and_a_checker_entry_are_saved_with_their_rows_or_not_at_all() {
    use genuine_dev::app::ports::SiteSettingsRepository;
    use genuine_dev::infra::grammar_settings::PgGrammarSettings;
    use genuine_dev::infra::repo::PgSiteSettingsRepository;
    let pool = fresh_database().await;
    let run = Uuid::now_v7();
    let settings = PgSiteSettingsRepository::new(pool.clone());
    let grammar = PgGrammarSettings::new(pool.clone());
    let (setting_row, note) = made_for(run, "settings.set_theme", "setting", "theme");

    settings
        .put_noted("site_theme", &json!({ "theme": "nord" }), Some(&note))
        .await
        .expect("setting with its row");
    grammar
        .add_word(
            "zorbleflux",
            Some(&made_for(run, "grammar.add_word", "grammar", "x").1),
        )
        .await
        .expect("word with its row");
    assert_eq!(
        journal::for_run(&pool, run).await.expect("journal").len(),
        2
    );
    assert_eq!(
        journal::get(&pool, setting_row)
            .await
            .expect("journal")
            .map(|row| row.tool),
        Some("settings.set_theme".to_owned())
    );

    // Undo claims the row with the old value, and a second press changes nothing.
    let back = || ChangeNote::TakenBack {
        entry: setting_row,
        key: None,
        target: None,
    };
    settings
        .put_noted("site_theme", &json!({ "theme": "genuine" }), Some(&back()))
        .await
        .expect("put back");
    let again = settings
        .put_noted("site_theme", &json!({ "theme": "other" }), Some(&back()))
        .await;
    assert!(matches!(again, Err(AppError::Validation(_))));
    assert_eq!(
        settings.get("site_theme").await.expect("value"),
        Some(json!({ "theme": "genuine" })),
        "the second press saved nothing"
    );

    make_journal_unwritable(&pool).await;
    let (_, unwritable) = made_for(Uuid::now_v7(), "settings.set_theme", "setting", "theme");
    assert!(
        settings
            .put_noted("site_theme", &json!({ "theme": "late" }), Some(&unwritable))
            .await
            .is_err()
    );
    assert_eq!(
        settings.get("site_theme").await.expect("value"),
        Some(json!({ "theme": "genuine" })),
        "a setting whose row cannot be written is not saved"
    );
}

#[tokio::test]
async fn a_tag_cleanup_is_saved_with_a_row_that_says_what_it_changed_or_not_at_all() {
    use genuine_dev::infra::restored::Restored;
    use genuine_dev::infra::topics::PgTagRepository;
    let pool = fresh_database().await;
    for (slug, tags) in [("a", json!(["Rustlang", "async"])), ("b", json!(["other"]))] {
        sqlx::query(
            "insert into documents (id, slug, kind, title, body_markdown, body_html, status, metadata) \
             values ($1, $2, 'post', $2, '', '', 'draft', $3)",
        )
        .bind(Uuid::now_v7())
        .bind(slug)
        .bind(json!({ "tags": tags }))
        .execute(&pool)
        .await
        .expect("document");
    }
    let tags_of = |slug: &'static str| {
        let pool = pool.clone();
        async move {
            let metadata: serde_json::Value =
                sqlx::query_scalar("select metadata from documents where slug = $1")
                    .bind(slug)
                    .fetch_one(&pool)
                    .await
                    .expect("document");
            metadata["tags"].clone()
        }
    };
    let repo = PgTagRepository::new(pool.clone());
    let run = Uuid::now_v7();
    let (row, note) = made_for(run, "tags.merge", "tags", "rust");

    let rewrite = repo
        .rewrite(&["rustlang".to_owned()], Some("rust"), Some(&note))
        .await
        .expect("cleanup with its row");
    assert_eq!(tags_of("a").await, json!(["rust", "async"]));
    // The row holds what the write really did, not what the caller guessed.
    let saved = journal::get(&pool, row)
        .await
        .expect("journal")
        .expect("the row");
    assert_eq!(
        saved.after["tags"],
        serde_json::to_value(&rewrite.after).expect("after")
    );
    assert_eq!(
        saved.before["tags"],
        serde_json::to_value(&rewrite.before).expect("before")
    );

    // Taking it back claims the row, and a second press changes nothing.
    let back = || ChangeNote::TakenBack {
        entry: row,
        key: None,
        target: None,
    };
    repo.restore(&rewrite.after, &rewrite.before, Some(&back()))
        .await
        .expect("put back");
    assert_eq!(tags_of("a").await, json!(["Rustlang", "async"]));
    // The tags are no longer as the cleanup left them, so the second press is refused before it writes anything.
    let again = repo
        .restore(&rewrite.after, &rewrite.before, Some(&back()))
        .await
        .expect("answers");
    assert!(matches!(again, Restored::Changed(_)));

    make_journal_unwritable(&pool).await;
    let (_, unwritable) = made_for(Uuid::now_v7(), "tags.merge", "tags", "rust");
    assert!(
        repo.rewrite(&["rustlang".to_owned()], Some("rust"), Some(&unwritable))
            .await
            .is_err()
    );
    assert_eq!(
        tags_of("a").await,
        json!(["Rustlang", "async"]),
        "a cleanup whose row cannot be written changes no document"
    );
}

#[tokio::test]
async fn a_change_note_is_saved_with_its_row_removed_with_the_undo_row_or_not_at_all() {
    use genuine_dev::domain::ChangeNote as ReaderNote;
    use genuine_dev::infra::changes::PgDocumentChanges;
    let pool = fresh_database().await;
    let document = Uuid::now_v7();
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status, published_at) \
         values ($1, 'wal', 'post', 'WAL', '', '', 'published', now())",
    )
    .bind(document)
    .execute(&pool)
    .await
    .expect("document");
    let changes = PgDocumentChanges::new(pool.clone());
    let text = ReaderNote::parse("Added a section on checkpoints").expect("note");
    let run = Uuid::now_v7();
    let (row, note) = made_for(run, "docs.add_change_note", "change_note", "n");
    let added = Uuid::now_v7();

    let stored = changes
        .add(
            document,
            &text,
            time::OffsetDateTime::now_utc(),
            Some(added),
            Some(&note),
        )
        .await
        .expect("note with its row");
    assert_eq!(
        stored.id, added,
        "the assistant's name for the note is kept"
    );
    assert!(journal::get(&pool, row).await.expect("journal").is_some());

    // Removing it claims the row with the note, and a second press finds nothing to remove or claim.
    let back = || ChangeNote::TakenBack {
        entry: row,
        key: None,
        target: None,
    };
    assert!(
        changes
            .remove(document, added, Some(&back()))
            .await
            .expect("removed")
    );
    assert!(changes.list(document).await.expect("list").is_empty());
    assert!(
        !changes
            .remove(document, added, Some(&back()))
            .await
            .expect("answers")
    );

    make_journal_unwritable(&pool).await;
    let (_, unwritable) = made_for(Uuid::now_v7(), "docs.add_change_note", "change_note", "n");
    assert!(
        changes
            .add(
                document,
                &text,
                time::OffsetDateTime::now_utc(),
                None,
                Some(&unwritable)
            )
            .await
            .is_err()
    );
    assert!(
        changes.list(document).await.expect("list").is_empty(),
        "a note whose row cannot be written is not added"
    );
}

#[tokio::test]
async fn a_review_link_a_reply_and_a_resolved_comment_are_saved_with_their_rows_or_not_at_all() {
    use genuine_dev::domain::{ReviewAccess, ReviewComment, ReviewExpiry};
    use genuine_dev::infra::reviews::PgReviewLinks;
    let pool = fresh_database().await;
    let document = Uuid::now_v7();
    sqlx::query(
        "insert into documents (id, slug, kind, title, body_markdown, body_html, status) \
         values ($1, 'wal', 'post', 'WAL', '', '', 'draft')",
    )
    .bind(document)
    .execute(&pool)
    .await
    .expect("document");
    let links = PgReviewLinks::new(pool.clone());
    let run = Uuid::now_v7();
    let now = time::OffsetDateTime::now_utc();

    // The token is drawn by the write, so the row names the link the write made.
    let (link_row, note) = made_for(run, "reviews.create_link", "link", "");
    let link = links
        .create(
            document,
            ReviewAccess::Comment,
            ReviewExpiry::SevenDays,
            now,
            Some(&note),
        )
        .await
        .expect("link with its row");
    let saved = journal::get(&pool, link_row)
        .await
        .expect("journal")
        .expect("the row");
    assert_eq!(saved.target_id, link.token);

    // Taking it back closes the link and writes the inverse row; a second press is refused.
    let back = || ChangeNote::TakenBack {
        entry: link_row,
        key: None,
        target: None,
    };
    assert!(
        links
            .revoke(&link.token, Some(&back()))
            .await
            .expect("revoked")
    );
    assert!(matches!(
        links.revoke(&link.token, Some(&back())).await,
        Err(AppError::Validation(_))
    ));
    // Putting a link back makes a new token, and the inverse row follows it.
    let again = links
        .create(
            document,
            ReviewAccess::Read,
            ReviewExpiry::OneDay,
            now,
            Some(&ChangeNote::TakenBack {
                entry: journal::inverse_of(&pool, link_row)
                    .await
                    .expect("inverse")
                    .expect("row")
                    .id,
                key: None,
                target: None,
            }),
        )
        .await
        .expect("new link");
    let inverse = journal::inverse_of(&pool, link_row)
        .await
        .expect("inverse")
        .expect("row");
    let redone = journal::inverse_of(&pool, inverse.id)
        .await
        .expect("redo")
        .expect("row");
    assert_eq!(redone.target_id, again.token);

    // A reply is named by the assistant and saved with its row.
    let reply_id = Uuid::now_v7();
    let (reply_row, reply_note) = made_for(run, "reviews.reply", "reply", &reply_id.to_string());
    let reply = ReviewComment::new("Site", "", "Fixed").expect("reply");
    let stored = links
        .add_comment(link.id, &reply, true, Some(reply_id), Some(&reply_note))
        .await
        .expect("reply with its row");
    assert_eq!(stored.id, reply_id);
    assert!(
        journal::get(&pool, reply_row)
            .await
            .expect("journal")
            .is_some()
    );
    let withdraw = ChangeNote::TakenBack {
        entry: reply_row,
        key: None,
        target: None,
    };
    assert!(
        links
            .delete_owner_reply(reply_id, Some(&withdraw))
            .await
            .expect("withdrawn")
    );
    assert!(
        !links
            .delete_owner_reply(reply_id, Some(&withdraw))
            .await
            .expect("answers"),
        "a reply that is gone claims nothing"
    );

    // A comment resolved and an unwritable row: the comment is as it was.
    let comment = links
        .add_comment(
            link.id,
            &ReviewComment::new("Rae", "", "Typo").expect("comment"),
            false,
            None,
            None,
        )
        .await
        .expect("comment");
    make_journal_unwritable(&pool).await;
    let (_, unwritable) = made_for(
        Uuid::now_v7(),
        "reviews.resolve_comment",
        "review_comment",
        "c",
    );
    assert!(
        links
            .set_resolved(comment.id, true, Some(&unwritable))
            .await
            .is_err()
    );
    let left = links.comments(link.id).await.expect("comments");
    assert!(
        left.iter().all(|c| c.resolved_at.is_none()),
        "a comment whose row cannot be written is not resolved"
    );
}

#[tokio::test]
async fn notifications_marked_read_are_saved_with_their_rows_or_not_at_all() {
    use genuine_dev::app::ports::NotificationRepository;
    use genuine_dev::infra::notifications::PgNotificationRepository;
    let pool = fresh_database().await;
    let repo = PgNotificationRepository::new(pool.clone());
    let first = repo
        .insert("comment", "a", "x", None, None)
        .await
        .expect("first");
    let run = Uuid::now_v7();
    let (row, note) = made_for(run, "notifications.mark_read", "notifications", "inbox");

    repo.mark_read(&[first], Some(&note))
        .await
        .expect("read with its row");
    assert_eq!(repo.count_unread().await.expect("count"), 0);
    assert!(journal::get(&pool, row).await.expect("journal").is_some());

    let back = || ChangeNote::TakenBack {
        entry: row,
        key: None,
        target: None,
    };
    repo.mark_unread(&[first], Some(&back()))
        .await
        .expect("unread");
    assert_eq!(repo.count_unread().await.expect("count"), 1);
    assert!(
        repo.mark_read(&[first], Some(&back())).await.is_err(),
        "a second press is refused"
    );
    assert_eq!(
        repo.count_unread().await.expect("count"),
        1,
        "and marks nothing"
    );

    make_journal_unwritable(&pool).await;
    let (_, unwritable) = made_for(
        Uuid::now_v7(),
        "notifications.mark_read",
        "notifications",
        "inbox",
    );
    assert!(repo.mark_read(&[first], Some(&unwritable)).await.is_err());
    assert_eq!(
        repo.count_unread().await.expect("count"),
        1,
        "a notification whose row cannot be written stays unread"
    );
}

#[tokio::test]
async fn a_copy_and_an_idea_draft_are_saved_with_rows_that_say_what_was_made_or_not_at_all() {
    use genuine_dev::app::document_use_cases::DuplicateDocument;
    use genuine_dev::infra::agent::drafts_pack::{noting_made, snapshot_of_document};
    let pool = fresh_database().await;
    let content = PgContentRepository::new(pool.clone());
    save(&pool, "The log comes first.", None)
        .await
        .expect("the post to copy");
    let renderer = MarkdownRenderer::new();
    let targets = load_slug_index(&pool).await.expect("targets");
    let run = Uuid::now_v7();
    let (row, note) = made_for(run, "docs.duplicate", "drafts", "");
    let copying = |note: ChangeNote| {
        DuplicateDocument::new(&content, &renderer).noting_built(move |doc| {
            noting_made(&note, vec![snapshot_of_document(doc)], Some(&doc.slug))
        })
    };

    let copy = copying(note)
        .execute("wal", &targets)
        .await
        .expect("copy with its row")
        .expect("the post exists");
    assert_eq!(copy.slug, "wal-copy");
    // The row holds the copy the save really made, which only the save could name.
    let saved = journal::get(&pool, row)
        .await
        .expect("journal")
        .expect("the row");
    assert_eq!(saved.target_id, "wal-copy");
    assert_eq!(saved.after["drafts"]["made"][0]["slug"], "wal-copy");
    assert_eq!(
        saved.after["drafts"]["made"][0]["body"],
        "The log comes first."
    );
    assert_eq!(saved.before["drafts"]["made"], json!([]));

    // Taking it back removes the copy and claims the row together; a second press removes and claims nothing.
    let back = ChangeNote::TakenBack {
        entry: row,
        key: None,
        target: None,
    };
    let slug = Slug::parse("wal-copy").expect("slug");
    content
        .move_to_trash(&slug, Some(&back))
        .await
        .expect("removed");
    assert!(content.get_by_slug(&slug).await.expect("read").is_none());
    assert!(content.move_to_trash(&slug, Some(&back)).await.is_err());

    make_journal_unwritable(&pool).await;
    let (_, unwritable) = made_for(Uuid::now_v7(), "docs.duplicate", "drafts", "");
    assert!(copying(unwritable).execute("wal", &targets).await.is_err());
    assert!(
        content.get_by_slug(&slug).await.expect("read").is_none(),
        "a copy whose row cannot be written is not made"
    );
}
