//! Sample-content switch and content backup against a real Postgres: what hiding removes and
//! keeps, that showing it again restores it without clashes, and that a backup imported into a
//! second empty database reproduces the first.
//!
//! Uses `TEST_DATABASE_SERVER_URL` (a server URL with no database path) when set, otherwise
//! starts a `pgvector` container like `repo_integration.rs`.

use std::collections::BTreeMap;

use genuine_dev::app::ports::ContentRepository;
use genuine_dev::domain::{Document, Kind, Lifecycle, SeriesPlacement, Slug};
use genuine_dev::infra::agent::answer_ratings::{self, Rating, Reason};
use genuine_dev::infra::agent::findings::TookIn;
use genuine_dev::infra::agent::reply::{self, Reply};
use genuine_dev::infra::agent::threads::{self, Asked, Ending};
use genuine_dev::infra::content_backup::{export, import};
use genuine_dev::infra::repo::PgContentRepository;
use genuine_dev::infra::seed_control;
use serde_json::json;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

mod support;

use support::{fresh_database, stores};

fn owner_post(
    slug: &str,
    body: &str,
    status: Lifecycle,
    series: Option<SeriesPlacement>,
) -> Document {
    Document {
        id: Uuid::now_v7(),
        slug: slug.to_owned(),
        kind: Kind::Post,
        title: format!("Title of {slug}"),
        summary: Some("A summary".to_owned()),
        body_markdown: body.to_owned(),
        body_html: format!("<p>{body}</p>"),
        reading_min: 1,
        lifecycle: status,
        cover_image: None,
        series,
        metadata: json!({ "topic": "rust", "tags": ["rust"] }),
        updated_at: OffsetDateTime::now_utc(),
    }
}

async fn count(pool: &PgPool, sql: &str) -> i64 {
    sqlx::query_scalar(sqlx::AssertSqlSafe(sql.to_owned()))
        .fetch_one(pool)
        .await
        .expect("count query")
}

fn slug(value: &str) -> Slug {
    Slug::parse(value).expect("valid slug")
}

#[tokio::test(flavor = "multi_thread")]
async fn hiding_sample_content_keeps_the_owners_writing_and_showing_it_again_never_clashes() {
    let pool = fresh_database().await;
    seed_control::apply_choice(&pool).await.unwrap();
    let sample_before = count(
        &pool,
        "select count(*) from documents where origin = 'seed'",
    )
    .await;
    assert!(
        sample_before > 10,
        "the seed should have produced sample documents"
    );

    let repo = PgContentRepository::new(pool.clone());
    let published = Lifecycle::Published {
        at: OffsetDateTime::now_utc(),
    };
    repo.upsert(&owner_post("my-first-post", "mine", published, None))
        .await
        .unwrap();
    // Editing a sample post makes it the owner's.
    let mut edited = repo
        .get_by_slug(&slug("ssrf-to-internal-dashboards"))
        .await
        .unwrap()
        .unwrap();
    edited.body_markdown.push_str("\n\nMy own addition.");
    repo.upsert(&edited).await.unwrap();

    let preview = seed_control::preview_hide(&pool).await.unwrap();
    assert_eq!(
        preview.posts + preview.wiki_chapters + preview.til_notes,
        sample_before - 1
    );
    assert!(
        !preview
            .removed_slugs
            .contains(&"ssrf-to-internal-dashboards".to_owned())
    );

    seed_control::hide(&pool, None).await.unwrap();
    assert_eq!(
        count(
            &pool,
            "select count(*) from documents where origin = 'seed'"
        )
        .await,
        0
    );
    assert!(
        repo.get_by_slug(&slug("my-first-post"))
            .await
            .unwrap()
            .is_some()
    );
    assert!(
        repo.get_by_slug(&slug("ssrf-to-internal-dashboards"))
            .await
            .unwrap()
            .is_some()
    );
    assert!(
        repo.get_by_slug(&slug("home")).await.unwrap().is_some(),
        "Home is site furniture"
    );
    assert_eq!(
        count(&pool, "select count(*) from page_views where is_demo").await,
        0
    );

    // The owner takes a slug the sample also uses while the sample is hidden.
    repo.upsert(&owner_post(
        "what-skip-locked-actually-does",
        "my take",
        published,
        None,
    ))
    .await
    .unwrap();

    seed_control::record_choice(
        &pool,
        &seed_control::SeedChoice {
            enabled: true,
            decided: true,
            featured_removed: vec![],
        },
        None,
    )
    .await
    .unwrap();
    seed_control::apply_choice(&pool).await.unwrap();

    let clash = repo
        .get_by_slug(&slug("what-skip-locked-actually-does"))
        .await
        .unwrap()
        .unwrap();
    assert_eq!(
        clash.body_markdown, "my take",
        "the owner's slug wins over the sample"
    );
    let kept = repo
        .get_by_slug(&slug("ssrf-to-internal-dashboards"))
        .await
        .unwrap()
        .unwrap();
    assert!(
        kept.body_markdown.ends_with("My own addition."),
        "an edited sample stays as edited"
    );
    let sample_after = count(
        &pool,
        "select count(*) from documents where origin = 'seed'",
    )
    .await;
    assert_eq!(
        sample_after,
        sample_before - 2,
        "everything else came back, once"
    );
    assert_eq!(
        count(
            &pool,
            "select count(*) from (select slug from documents group by slug having count(*) > 1) d"
        )
        .await,
        0
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn a_backup_imported_into_an_empty_database_reproduces_the_original() {
    let source = fresh_database().await;
    let repo = PgContentRepository::new(source.clone());
    let published = Lifecycle::Published {
        at: OffsetDateTime::from_unix_timestamp(1_762_000_000).unwrap(),
    };
    let series = SeriesPlacement {
        slug: "lock-free".to_owned(),
        name: "Lock-free".to_owned(),
        part: 1,
        label: Some("queue".to_owned()),
    };
    repo.upsert(&owner_post(
        "part-one",
        "Links to [[part-two]].",
        published,
        Some(series),
    ))
    .await
    .unwrap();
    repo.upsert(&owner_post(
        "part-two",
        "Second.\n\n---\n\nrule above",
        published,
        None,
    ))
    .await
    .unwrap();
    repo.upsert(&owner_post("a-draft", "unfinished", Lifecycle::Draft, None))
        .await
        .unwrap();
    sqlx::query("update series set description = 'How CAS works' where slug = 'lock-free'")
        .execute(&source)
        .await
        .unwrap();
    sqlx::query("update topics set description = 'My own words' where key = 'systems'")
        .execute(&source)
        .await
        .unwrap();
    sqlx::query("insert into glossary_terms (id, term, definition) values (gen_random_uuid(), 'ABA', 'A value changes and changes back')").execute(&source).await.unwrap();
    sqlx::query(
        "insert into redirects (from_path, to_path, kind) values ('/old', '/new', 'manual')",
    )
    .execute(&source)
    .await
    .unwrap();

    let backup = export::snapshot(&source).await.unwrap();
    assert!(
        backup
            .keys()
            .any(|path| path == "content/posts/part-one.md")
    );
    assert!(
        backup
            .keys()
            .all(|path| !path.contains("secret") && !path.contains("token"))
    );

    let target = fresh_database().await;
    let preview = import::import(&target, &backup, false).await.unwrap();
    assert!(preview.restoring_into_empty);
    assert_eq!(preview.new_documents.len(), 3);
    assert_eq!(
        count(
            &target,
            "select count(*) from documents where kind = 'post'"
        )
        .await,
        0,
        "a preview changes nothing"
    );

    let applied = import::import(&target, &backup, true).await.unwrap();
    assert!(applied.problems.is_empty(), "{:?}", applied.problems);

    let restored: BTreeMap<String, Vec<u8>> = export::snapshot(&target).await.unwrap();
    assert_eq!(restored, backup, "export → import → export is the identity");

    let again = import::import(&target, &backup, true).await.unwrap();
    assert!(again.new_documents.is_empty());
    assert_eq!(again.new_collection_rows, 0);
    assert_eq!(again.identical_documents, 3);
}

#[tokio::test(flavor = "multi_thread")]
async fn importing_into_a_database_with_writing_never_overwrites_it() {
    let source = fresh_database().await;
    let published = Lifecycle::Published {
        at: OffsetDateTime::from_unix_timestamp(1_762_000_000).unwrap(),
    };
    PgContentRepository::new(source.clone())
        .upsert(&owner_post("shared", "from the backup", published, None))
        .await
        .unwrap();
    let backup = export::snapshot(&source).await.unwrap();

    let target = fresh_database().await;
    let repo = PgContentRepository::new(target.clone());
    repo.upsert(&owner_post("shared", "written here since", published, None))
        .await
        .unwrap();
    sqlx::query("update topics set description = 'kept here' where key = 'systems'")
        .execute(&target)
        .await
        .unwrap();

    let report = import::import(&target, &backup, true).await.unwrap();
    assert!(!report.restoring_into_empty);
    assert_eq!(report.differing_documents, vec!["shared".to_owned()]);
    let kept = repo.get_by_slug(&slug("shared")).await.unwrap().unwrap();
    assert_eq!(kept.body_markdown, "written here since");
    let topic: String = sqlx::query_scalar("select description from topics where key = 'systems'")
        .fetch_one(&target)
        .await
        .unwrap();
    assert_eq!(topic, "kept here");
}

#[tokio::test(flavor = "multi_thread")]
async fn sample_posts_start_without_a_seeded_cover_and_an_owner_pick_survives_every_start() {
    let pool = fresh_database().await;
    seed_control::apply_choice(&pool).await.unwrap();
    let covered = "select count(*) from documents \
                   where kind = 'post' and origin = 'seed' and metadata ? 'cover'";
    let sample_posts = count(
        &pool,
        "select count(*) from documents where kind = 'post' and origin = 'seed'",
    )
    .await;
    assert!(sample_posts >= 25);
    // The article covers #154 gave them are withdrawn (`seed_covers`): a sample post uses its topic's animation.
    assert_eq!(count(&pool, covered).await, 0);

    // The owner picks a cover and the withdrawal runs again: it only removes the exact cover that was seeded.
    let repo = PgContentRepository::new(pool.clone());
    let mut edited = repo
        .get_by_slug(&slug("raft-leader-election-walkthrough"))
        .await
        .unwrap()
        .unwrap();
    edited.metadata["cover"] = json!({ "motif": "dist-quorum", "seed": 7 });
    repo.upsert(&edited).await.unwrap();
    sqlx::query(
        "delete from seeded_items where key = 'cover-withdrawn:raft-leader-election-walkthrough'",
    )
    .execute(&pool)
    .await
    .unwrap();
    seed_control::apply_choice(&pool).await.unwrap();
    let motif: String = sqlx::query_scalar("select metadata->'cover'->>'motif' from documents where slug = 'raft-leader-election-walkthrough'")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(motif, "dist-quorum");
}

#[tokio::test(flavor = "multi_thread")]
async fn an_import_neither_repeats_a_memory_nor_revives_a_trashed_one_and_restores_skills_switched_off()
 {
    let source = fresh_database().await;
    for statement in [
        "insert into agent_memories (id, body) values (gen_random_uuid(), 'Writes British English')",
        "insert into agent_memories (id, body) values (gen_random_uuid(), 'Later thrown away')",
        "insert into agent_imported_skills (name, text, version, on_for_owner) values ('tidy', 'Tidy up.', 'v1', true)",
    ] {
        sqlx::query(statement).execute(&source).await.unwrap();
    }
    let backup = export::snapshot(&source).await.unwrap();

    sqlx::query("update agent_memories set trashed_at = now() where body = 'Later thrown away'")
        .execute(&source)
        .await
        .unwrap();
    sqlx::query("delete from agent_imported_skills")
        .execute(&source)
        .await
        .unwrap();
    import::import(&source, &backup, true).await.unwrap();

    let (kept, live): (i64, i64) = sqlx::query_as(
        "select count(*), count(*) filter (where trashed_at is null) from agent_memories",
    )
    .fetch_one(&source)
    .await
    .unwrap();
    assert_eq!((kept, live), (2, 1));
    let on: bool = sqlx::query_scalar("select on_for_owner from agent_imported_skills")
        .fetch_one(&source)
        .await
        .unwrap();
    assert!(!on);
}

#[tokio::test]
async fn a_conversation_comes_back_as_it_was_shown_with_its_other_ways_and_its_copy() {
    let source = fresh_database().await;
    let thread = threads::create(&stores(&source), "queues").await.unwrap();
    let one = answered(&source, thread, None, "one").await;
    let two = answered(&source, thread, Some(one), "two").await;
    answered(&source, thread, Some(one), "two, reworded").await;
    assert!(threads::show(&stores(&source), thread, two).await.unwrap());
    let copy = threads::copy(&stores(&source), thread)
        .await
        .unwrap()
        .unwrap();
    let three = Uuid::now_v7();
    let about = Reply {
        run: one,
        quote: Some("an answer".to_owned()),
    };
    let held = stores(&source);
    let passage = reply::passage(&held, copy, &about).await.unwrap();
    let asked = Asked {
        replies_to: passage.map(|passage| passage.of),
        ..Asked::of("three")
    };
    threads::begin_turn_after(&held, copy, three, Some(two), asked)
        .await
        .unwrap();
    finish(&source, three).await;
    let clear = Rating {
        good: true,
        reason: Some(Reason::ClearWords),
        note: String::new(),
    };
    answer_ratings::rate(&source, &held, one, &clear)
        .await
        .unwrap();
    let backup = export::snapshot(&source).await.unwrap();

    let restored = fresh_database().await;
    import::import(&restored, &backup, true).await.unwrap();
    let replied = reply::of(&stores(&restored), three).await.unwrap();
    assert_eq!(replied, Some(about));
    let (_, turns) = threads::get(&restored, &stores(&restored), copy)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(turns[0].rating, Some(clear));
    assert_eq!(shown(&restored, thread).await, ["one", "two"]);
    assert_eq!(shown(&restored, copy).await, ["one", "two", "three"]);

    // A backup from before the turns said which one they follow.
    let mut older = backup.clone();
    let file = older
        .get_mut("content/assistant-conversations.json")
        .unwrap();
    let mut rows: serde_json::Value = serde_json::from_slice(file).unwrap();
    for row in rows.as_array_mut().unwrap() {
        row.as_object_mut().unwrap().remove("tip_run");
        for turn in row["turns"].as_array_mut().unwrap() {
            turn.as_object_mut().unwrap().remove("after_run");
        }
    }
    rows.as_array_mut().unwrap().truncate(1);
    *file = serde_json::to_vec(&rows).unwrap();
    let restored = fresh_database().await;
    import::import(&restored, &older, true).await.unwrap();
    assert_eq!(
        shown(&restored, thread).await,
        ["one", "two", "two, reworded"]
    );
}

async fn answered(pool: &PgPool, thread: Uuid, after: Option<Uuid>, prompt: &str) -> Uuid {
    let run = Uuid::now_v7();
    threads::begin_turn_after(&stores(pool), thread, run, after, Asked::of(prompt))
        .await
        .unwrap();
    finish(pool, run).await;
    run
}

async fn finish(pool: &PgPool, run: Uuid) {
    let took = TookIn::default();
    threads::end_turn(&stores(pool), run, "an answer", Ending::Finished, &took)
        .await
        .unwrap();
}

async fn shown(pool: &PgPool, thread: Uuid) -> Vec<String> {
    let (_, turns) = threads::get(pool, &stores(pool), thread)
        .await
        .unwrap()
        .unwrap();
    turns.into_iter().map(|turn| turn.prompt).collect()
}
