//! Sample-content switch and content backup against a real Postgres: what hiding removes and
//! keeps, that showing it again restores it without clashes, and that a backup imported into a
//! second empty database reproduces the first.
//!
//! Uses `TEST_DATABASE_SERVER_URL` (a server URL with no database path) when set, otherwise
//! starts a `pgvector` container like `repo_integration.rs`.

use std::collections::BTreeMap;

use genuine_dev::app::ports::ContentRepository;
use genuine_dev::domain::{Document, Kind, Lifecycle, SeriesPlacement, Slug};
use genuine_dev::infra::content_backup::{export, import};
use genuine_dev::infra::repo::PgContentRepository;
use genuine_dev::infra::seed_control;
use serde_json::json;
use sqlx::{Connection, PgConnection, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

/// A migrated database of its own, on whichever server the environment provides.
async fn fresh_database() -> (PgPool, Option<Box<dyn std::any::Any>>) {
    let (server_url, keep_alive): (String, Option<Box<dyn std::any::Any>>) =
        match std::env::var("TEST_DATABASE_SERVER_URL") {
            Ok(url) => (url, None),
            Err(_) => {
                use testcontainers::core::IntoContainerPort;
                use testcontainers::core::WaitFor;
                use testcontainers::core::wait::LogWaitStrategy;
                use testcontainers::runners::AsyncRunner;
                use testcontainers::{GenericImage, ImageExt};
                let container = GenericImage::new("pgvector/pgvector", "pg17")
                    .with_wait_for(WaitFor::Log(
                        LogWaitStrategy::stdout_or_stderr(
                            "database system is ready to accept connections",
                        )
                        .with_times(2),
                    ))
                    .with_exposed_port(5432.tcp())
                    .with_env_var("POSTGRES_USER", "postgres")
                    .with_env_var("POSTGRES_PASSWORD", "postgres")
                    .start()
                    .await
                    .expect("start pgvector container — is Docker running?");
                let port = container.get_host_port_ipv4(5432).await.expect("port");
                (
                    format!("postgres://postgres:postgres@127.0.0.1:{port}"),
                    Some(Box::new(container)),
                )
            }
        };
    let name = format!("test_{}", Uuid::now_v7().simple());
    let mut admin = PgConnection::connect(&format!("{server_url}/postgres"))
        .await
        .expect("connect to the test server");
    sqlx::query(sqlx::AssertSqlSafe(format!("create database {name}")))
        .execute(&mut admin)
        .await
        .expect("create the test database");
    let pool = PgPool::connect(&format!("{server_url}/{name}"))
        .await
        .expect("connect to the test database");
    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("run migrations");
    (pool, keep_alive)
}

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
    let (pool, _server) = fresh_database().await;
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

    seed_control::hide(&pool).await.unwrap();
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
    let (source, _a) = fresh_database().await;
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
    sqlx::query("update topics set description = 'My own words' where key = 'rust'")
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

    let (target, _b) = fresh_database().await;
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
    let (source, _a) = fresh_database().await;
    let published = Lifecycle::Published {
        at: OffsetDateTime::from_unix_timestamp(1_762_000_000).unwrap(),
    };
    PgContentRepository::new(source.clone())
        .upsert(&owner_post("shared", "from the backup", published, None))
        .await
        .unwrap();
    let backup = export::snapshot(&source).await.unwrap();

    let (target, _b) = fresh_database().await;
    let repo = PgContentRepository::new(target.clone());
    repo.upsert(&owner_post("shared", "written here since", published, None))
        .await
        .unwrap();
    sqlx::query("update topics set description = 'kept here' where key = 'rust'")
        .execute(&target)
        .await
        .unwrap();

    let report = import::import(&target, &backup, true).await.unwrap();
    assert!(!report.restoring_into_empty);
    assert_eq!(report.differing_documents, vec!["shared".to_owned()]);
    let kept = repo.get_by_slug(&slug("shared")).await.unwrap().unwrap();
    assert_eq!(kept.body_markdown, "written here since");
    let topic: String = sqlx::query_scalar("select description from topics where key = 'rust'")
        .fetch_one(&target)
        .await
        .unwrap();
    assert_eq!(topic, "kept here");
}
