//! "Split into a series" (docs/AGENT-PLAN.md §65.5, C5) against a real Postgres: the route makes a draft series and its
//! draft parts, journals itself so Undo can take it back, and Redo makes the same series again. A part written in since,
//! or a series with another part, is never removed.
//!
//! Uses `TEST_DATABASE_SERVER_URL` like `restore_drill.rs`.

mod support;

use std::sync::Arc;

use agent_ports::BoxFuture;
use axum::Json;
use axum::extract::State;
use axum::http::{HeaderMap, HeaderValue};
use genuine_dev::api::auth::AuthUser;
use genuine_dev::api::journal_note::Noted;
use genuine_dev::api::series::{FromTemplateIn, SplitIn, create_from_template, split_post};
use genuine_dev::app::ports::ContentRepository;
use genuine_dev::domain::Slug;
use genuine_dev::infra::agent::ASSISTANT_RUN_HEADER;
use genuine_dev::infra::agent::admin_pack::{AdminDispatch, WriteVerb};
use genuine_dev::infra::agent::journal;
use genuine_dev::infra::agent::undo::{Undo, undo};
use genuine_dev::infra::cache::{CachedContentRepository, SharedContentRepo};
use genuine_dev::infra::repo::PgContentRepository;
use genuine_dev::infra::series::{PartVisibility, PgSeriesRepository};
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use support::{fresh_database, stores};

fn owner() -> AuthUser {
    AuthUser {
        user_id: Uuid::now_v7(),
        session_id: None,
    }
}

fn request() -> Value {
    json!({
        "name": "Locks in Rust",
        "description": "",
        "parts": [
            { "title": "Why locks exist", "recap": "The problem of shared state.", "body": "## Why\n\nText one." },
            { "title": "Mutex and RwLock", "recap": "Part one set up the problem.", "body": "## Mutex\n\nText two." },
            { "title": "Atomics", "recap": "Part two covered locks.", "body": "## Atomics\n\nText three." },
        ]
    })
}

async fn split(
    pool: &PgPool,
    content: &SharedContentRepo,
    body: Value,
    headers: HeaderMap,
) -> Result<Option<Uuid>, String> {
    let input: Noted<SplitIn> = serde_json::from_value(body).expect("request shape");
    split_post(
        owner(),
        State(pool.clone()),
        State(content.clone()),
        headers,
        Json(input),
    )
    .await
    .map(|(_, Json(out))| out.journal)
    .map_err(|error| format!("{error:?}"))
}

/// The admin routes Undo and Redo use, answered straight from the repositories the real handlers read and write.
struct Routes {
    pool: PgPool,
    content: SharedContentRepo,
}

impl AdminDispatch for Routes {
    fn get(&self, uri: String) -> BoxFuture<'_, Result<(u16, Value), String>> {
        Box::pin(async move {
            if uri == "/api/admin/series" {
                let all = PgSeriesRepository::new(self.pool.clone())
                    .list(PartVisibility::IncludingDrafts)
                    .await
                    .map_err(|error| error.to_string())?;
                let list = all.iter().map(|one| json!({ "slug": one.series.slug.as_str(), "parts": one.parts.iter().map(|part| json!({ "slug": part.slug })).collect::<Vec<_>>() }));
                return Ok((200, Value::Array(list.collect())));
            }
            let Some(slug) = uri.strip_prefix("/api/admin/docs/") else {
                return Ok((404, json!({})));
            };
            let slug = Slug::parse(slug).map_err(|error| error.to_string())?;
            Ok(
                match self
                    .content
                    .get_by_slug(&slug)
                    .await
                    .map_err(|error| error.to_string())?
                {
                    // The fields of `EditDoc` (api/admin.rs) the journal's snapshot reads.
                    Some(doc) => (
                        200,
                        json!({ "slug": doc.slug, "kind": doc.kind.as_str(), "title": doc.title, "summary": doc.summary,
                        "status": doc.lifecycle.status().as_str(), "body_markdown": doc.body_markdown,
                        "cover_image": doc.cover_image, "metadata": doc.metadata }),
                    ),
                    None => (404, json!({})),
                },
            )
        })
    }

    fn write(
        &self,
        verb: WriteVerb,
        uri: String,
        request: Option<Value>,
        run: String,
    ) -> BoxFuture<'_, Result<(u16, Value), String>> {
        Box::pin(async move {
            match (verb, uri.as_str()) {
                (WriteVerb::Post, "/api/admin/series/split") => {
                    // Redo: the route again, as the assistant's own call would be, so it does not journal a second time
                    // and the note it carries is written with the last part.
                    let mut headers = HeaderMap::new();
                    headers.insert(
                        ASSISTANT_RUN_HEADER,
                        HeaderValue::from_str(&run).expect("a run header"),
                    );
                    Ok(
                        match split(
                            &self.pool,
                            &self.content,
                            request.unwrap_or_default(),
                            headers,
                        )
                        .await
                        {
                            Ok(_) => (201, json!({})),
                            Err(error) => (400, json!({ "error": error })),
                        },
                    )
                }
                (WriteVerb::Delete, path) if path.starts_with("/api/admin/docs/") => {
                    let slug = Slug::parse(path.rsplit('/').next().unwrap_or(""))
                        .map_err(|error| error.to_string())?;
                    self.content
                        .delete(&slug)
                        .await
                        .map_err(|error| error.to_string())?;
                    Ok((204, Value::Null))
                }
                (WriteVerb::Delete, path) if path.starts_with("/api/admin/series/") => {
                    let slug = Slug::parse(path.rsplit('/').next().unwrap_or(""))
                        .map_err(|error| error.to_string())?;
                    let note = request
                        .as_ref()
                        .and_then(|body| support::change_note(&run, body))
                        .map(|(note, _)| note);
                    PgSeriesRepository::new(self.pool.clone())
                        .delete(&slug, note.as_ref())
                        .await
                        .map_err(|error| error.to_string())?;
                    Ok((204, Value::Null))
                }
                (_, other) => Ok((404, json!({ "error": format!("no {other}") }))),
            }
        })
    }
}

fn content_repo(pool: &PgPool) -> SharedContentRepo {
    Arc::new(CachedContentRepository::new(PgContentRepository::new(
        pool.clone(),
    )))
}

#[tokio::test]
async fn the_parts_of_an_imported_draft_count_as_imported() {
    let pool = fresh_database().await;
    let content = content_repo(&pool);
    for outside in [true, false] {
        let mut asked = request();
        asked["name"] = json!(format!("Locks {outside}"));
        asked["outside"] = json!(outside);
        for part in asked["parts"].as_array_mut().expect("parts") {
            part["title"] = json!(format!(
                "{} {outside}",
                part["title"].as_str().expect("title")
            ));
        }
        split(&pool, &content, asked, HeaderMap::new())
            .await
            .expect("split");
        let part = content
            .get_by_slug(&Slug::parse(&format!("atomics-{outside}")).expect("slug"))
            .await
            .expect("read")
            .expect("the part");
        assert_eq!(part.metadata["imported"] == true, outside);
    }
}

async fn part_slugs(pool: &PgPool) -> Vec<String> {
    let series = PgSeriesRepository::new(pool.clone())
        .get(
            &Slug::parse("locks-in-rust").expect("slug"),
            PartVisibility::IncludingDrafts,
        )
        .await
        .expect("read")
        .map(|found| found.parts.into_iter().map(|part| part.slug).collect());
    series.unwrap_or_default()
}

#[tokio::test]
async fn a_split_makes_linked_draft_parts_in_a_draft_series_and_leaves_the_original_alone() {
    let pool = fresh_database().await;
    let content = content_repo(&pool);

    let journal_id = split(&pool, &content, request(), HeaderMap::new())
        .await
        .expect("split");
    assert!(
        journal_id.is_some(),
        "an editor call is journaled so Undo is offered"
    );

    let series = PgSeriesRepository::new(pool.clone())
        .get(
            &Slug::parse("locks-in-rust").expect("slug"),
            PartVisibility::IncludingDrafts,
        )
        .await
        .expect("read")
        .expect("the series exists");
    assert_eq!(series.series.status.as_str(), "in_progress");
    assert_eq!(
        series
            .parts
            .iter()
            .map(|part| part.slug.as_str())
            .collect::<Vec<_>>(),
        ["why-locks-exist", "mutex-and-rwlock", "atomics"]
    );
    assert!(
        series
            .parts
            .iter()
            .all(|part| part.status.as_str() == "draft"),
        "nothing is published"
    );

    let middle = content
        .get_by_slug(&Slug::parse("mutex-and-rwlock").expect("slug"))
        .await
        .expect("read")
        .expect("draft");
    assert!(
        middle
            .body_markdown
            .starts_with("> **Previously.** Part one set up the problem.\n\n## Mutex")
    );
    assert!(middle.body_markdown.contains(
        "Previous: [Why locks exist](/writing/why-locks-exist) · Next: [Atomics](/writing/atomics)"
    ));
}

#[tokio::test]
async fn undo_removes_the_series_and_its_drafts_redo_makes_them_again_and_a_part_written_in_since_stays()
 {
    let pool = fresh_database().await;
    let content = content_repo(&pool);
    let routes = Routes {
        pool: pool.clone(),
        content: content.clone(),
    };
    let id = split(&pool, &content, request(), HeaderMap::new())
        .await
        .expect("split")
        .expect("journaled");
    let row = journal::get(&pool, id)
        .await
        .expect("read")
        .expect("the journal row");
    assert_eq!(row.tool, "series.split_post");

    let Undo::Done(inverse) = undo(&routes, &pool, &stores(&pool), &row, None)
        .await
        .expect("undo")
    else {
        panic!("an untouched split is taken back");
    };
    assert!(part_slugs(&pool).await.is_empty(), "the series is gone");
    assert!(
        content
            .get_by_slug(&Slug::parse("atomics").expect("slug"))
            .await
            .expect("read")
            .is_none(),
        "its drafts are gone"
    );

    let Undo::Done(again) = undo(&routes, &pool, &stores(&pool), &inverse, None)
        .await
        .expect("redo")
    else {
        panic!("redo makes the series again");
    };
    assert_eq!(
        part_slugs(&pool).await,
        ["why-locks-exist", "mutex-and-rwlock", "atomics"]
    );

    // The owner writes in a part: Undo now refuses and removes nothing.
    let mut draft = content
        .get_by_slug(&Slug::parse("atomics").expect("slug"))
        .await
        .expect("read")
        .expect("draft");
    draft.body_markdown.push_str("\n\nThe owner wrote more.");
    content.upsert(&draft).await.expect("write in the draft");
    let Undo::Refused(reason) = undo(&routes, &pool, &stores(&pool), &again, None)
        .await
        .expect("undo")
    else {
        panic!("a part written in since is kept");
    };
    assert!(reason.contains("written in"), "{reason}");
    assert_eq!(part_slugs(&pool).await.len(), 3);
}

#[tokio::test]
async fn a_split_the_assistant_makes_is_not_journaled_twice_and_a_title_already_taken_makes_nothing()
 {
    let pool = fresh_database().await;
    let content = content_repo(&pool);

    let mut headers = HeaderMap::new();
    headers.insert(ASSISTANT_RUN_HEADER, HeaderValue::from_static("run-1"));
    assert_eq!(
        split(&pool, &content, request(), headers)
            .await
            .expect("split"),
        None,
        "the assistant journals its own changes"
    );
    assert!(
        journal::recently_edited(&pool, 14)
            .await
            .expect("read")
            .is_empty(),
        "the route wrote no journal row"
    );

    // The same titles again: the address is taken, so the second split fails whole and leaves the first as it was.
    let refused = split(
        &pool,
        &content,
        json!({ "name": "Another name", "parts": request()["parts"].clone() }),
        HeaderMap::new(),
    )
    .await;
    assert!(refused.is_err());
    assert_eq!(part_slugs(&pool).await.len(), 3);
}

/// The assistant's template call: the route with the journal note a `series.from_template` tool sends.
async fn from_template(
    pool: &PgPool,
    content: &SharedContentRepo,
    run: Uuid,
    entry: Uuid,
) -> Result<(), String> {
    let mut headers = HeaderMap::new();
    headers.insert(
        ASSISTANT_RUN_HEADER,
        HeaderValue::from_str(&run.to_string()).expect("header"),
    );
    let body: Noted<FromTemplateIn> = serde_json::from_value(json!({
        "template": "deep-dive-3", "name": "Inside Databases",
        "journal": { "made": {
            "id": entry, "tool": "series.from_template", "target_kind": "series", "target_id": "inside-databases",
            "before": { "drafts": { "made": [], "again": {} } },
            "after": { "drafts": { "made": [], "again": {} } },
        } },
    }))
    .expect("request shape");
    create_from_template(
        owner(),
        State(pool.clone()),
        State(content.clone()),
        headers,
        Json(body),
    )
    .await
    .map(|_| ())
    .map_err(|error| format!("{error:?}"))
}

#[tokio::test]
async fn a_template_series_is_saved_with_one_row_describing_every_draft_or_not_at_all() {
    let pool = fresh_database().await;
    let content = content_repo(&pool);
    let run = Uuid::now_v7();
    let entry = Uuid::now_v7();

    from_template(&pool, &content, run, entry)
        .await
        .expect("the series");
    let row = journal::get(&pool, entry)
        .await
        .expect("read")
        .expect("the row stands with the series");
    let made = row.after["drafts"]["made"].as_array().expect("drafts");
    let series = PgSeriesRepository::new(pool.clone())
        .get(
            &Slug::parse("inside-databases").expect("slug"),
            PartVisibility::IncludingDrafts,
        )
        .await
        .expect("read")
        .expect("the series");
    assert_eq!(made.len(), series.parts.len(), "the row names every draft");
    assert!(
        made.iter()
            .any(|draft| draft["slug"] == "inside-databases-the-idea")
    );
    assert!(made.len() > 1);
    assert!(
        series
            .parts
            .iter()
            .all(|part| made.iter().any(|draft| draft["slug"] == part.slug.as_str()))
    );

    // Undo and Redo through the real routes: removing the series claims the row, making it again writes the inverse.
    let routes = Routes {
        pool: pool.clone(),
        content: content.clone(),
    };
    let Undo::Done(inverse) = undo(&routes, &pool, &stores(&pool), &row, None)
        .await
        .expect("undo")
    else {
        panic!("an untouched template series goes");
    };
    assert!(
        PgSeriesRepository::new(pool.clone())
            .get(
                &Slug::parse("inside-databases").expect("slug"),
                PartVisibility::IncludingDrafts
            )
            .await
            .expect("read")
            .is_none()
    );
    assert_eq!(inverse.parent_id, Some(entry));

    // A row that cannot be written fails the last draft, and the drafts and series made before it are removed again.
    sqlx::query("alter table action_journal add constraint run_must_exist foreign key (run_id) references agent_runs (id) not valid")
        .execute(&pool)
        .await
        .expect("constraint");
    assert!(
        from_template(&pool, &content, Uuid::now_v7(), Uuid::now_v7())
            .await
            .is_err()
    );
    assert!(
        content
            .get_by_slug(&Slug::parse("inside-databases-the-idea").expect("slug"))
            .await
            .expect("read")
            .is_none()
            && PgSeriesRepository::new(pool.clone())
                .get(
                    &Slug::parse("inside-databases").expect("slug"),
                    PartVisibility::IncludingDrafts
                )
                .await
                .expect("read")
                .is_none(),
        "nothing is left when the row cannot be written"
    );
}
