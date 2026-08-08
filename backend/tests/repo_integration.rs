//! `testcontainers`-backed integration tests for `infra::repo::PgContentRepository`
//! — real filters/pagination/FTS behaviour against a real Postgres, not the
//! domain/render unit fakes the rest of the suite uses (see `docs/ROADMAP.md`
//! §13 "Known gap"). Needs a local Docker daemon; skipped implicitly (fails
//! fast with a clear error) if one isn't reachable.

use genuine_dev::app::ports::{
    CommentRepository, ContentRepository, DocumentLinkRepository, ReactionRepository, WikiLinkRef,
};
use genuine_dev::domain::{Document, EdgeKind, Kind, Slug, Status};
use genuine_dev::infra::graph::load_graph;
use genuine_dev::infra::links::PgDocumentLinkRepository;
use genuine_dev::infra::repo::{
    PgCommentRepository, PgContentRepository, PgReactionRepository, get_backlinks,
};
use sqlx::PgPool;
use testcontainers::core::wait::LogWaitStrategy;
use testcontainers::core::{IntoContainerPort, WaitFor};
use testcontainers::runners::AsyncRunner;
use testcontainers::{ContainerAsync, GenericImage, ImageExt};
use uuid::Uuid;

/// The dev stack runs on `pgvector/pgvector` (see `docker-compose`/README),
/// and migration `0013_pgvector.sql` does `create extension vector` — a plain
/// `postgres` image would fail that migration, so the test container has to
/// match it rather than use `testcontainers_modules::postgres` (which is
/// pinned to the vanilla image and offers no way to swap the repository).
async fn spawn_postgres() -> (ContainerAsync<GenericImage>, PgPool) {
    let container = GenericImage::new("pgvector/pgvector", "pg17")
        .with_wait_for(WaitFor::Log(
            // The official postgres entrypoint logs this once for the bootstrap
            // instance used to run init scripts, then again after it restarts
            // into normal serving mode — and it lands on stderr, not stdout, so
            // this has to check both rather than `LogWaitStrategy::stdout`.
            LogWaitStrategy::stdout_or_stderr("database system is ready to accept connections")
                .with_times(2),
        ))
        .with_exposed_port(5432.tcp())
        .with_env_var("POSTGRES_USER", "postgres")
        .with_env_var("POSTGRES_PASSWORD", "postgres")
        .with_env_var("POSTGRES_DB", "postgres")
        .start()
        .await
        .expect("start pgvector container — is Docker running?");

    let port = container
        .get_host_port_ipv4(5432)
        .await
        .expect("mapped Postgres port");
    let url = format!("postgres://postgres:postgres@127.0.0.1:{port}/postgres");

    let pool = PgPool::connect(&url)
        .await
        .expect("connect to test container");
    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("run migrations against test container");

    (container, pool)
}

fn slug(s: &str) -> Slug {
    Slug::parse(s).expect("valid test slug")
}

fn doc(slug: &str, kind: Kind, status: Status, title: &str, summary: &str) -> Document {
    Document {
        id: Uuid::now_v7(),
        slug: slug.to_owned(),
        kind,
        title: title.to_owned(),
        summary: Some(summary.to_owned()),
        body_markdown: String::new(),
        body_html: String::new(),
        reading_min: 1,
        status,
        cover_image: None,
        metadata: serde_json::json!({}),
        published_at: match status {
            Status::Published => Some(time::OffsetDateTime::now_utc()),
            Status::Draft => None,
        },
    }
}

#[tokio::test]
async fn create_then_get_by_slug_round_trips_a_draft() {
    let (_container, pool) = spawn_postgres().await;
    let repo = PgContentRepository::new(pool);

    let created = doc(
        "draft-one",
        Kind::Post,
        Status::Draft,
        "Draft One",
        "A draft.",
    );
    repo.create(&created).await.unwrap();

    let fetched = repo.get_by_slug(&slug("draft-one")).await.unwrap();
    assert_eq!(fetched.unwrap().title, "Draft One");
}

#[tokio::test]
async fn get_published_by_slug_excludes_drafts() {
    let (_container, pool) = spawn_postgres().await;
    let repo = PgContentRepository::new(pool);

    repo.create(&doc(
        "still-a-draft",
        Kind::Post,
        Status::Draft,
        "Still A Draft",
        "Not out yet.",
    ))
    .await
    .unwrap();

    let fetched = repo
        .get_published_by_slug(&slug("still-a-draft"))
        .await
        .unwrap();
    assert!(
        fetched.is_none(),
        "a draft must not be readable as published"
    );
}

#[tokio::test]
async fn delete_is_idempotent_on_a_missing_slug() {
    let (_container, pool) = spawn_postgres().await;
    let repo = PgContentRepository::new(pool);

    // No row for this slug exists — deleting it must not error.
    repo.delete(&slug("never-existed")).await.unwrap();
}

#[tokio::test]
async fn list_published_by_kind_filters_out_other_kinds_and_drafts() {
    let (_container, pool) = spawn_postgres().await;
    let repo = PgContentRepository::new(pool);

    repo.create(&doc(
        "a-published-post",
        Kind::Post,
        Status::Published,
        "A Published Post",
        "Post body.",
    ))
    .await
    .unwrap();
    repo.create(&doc(
        "a-draft-post",
        Kind::Post,
        Status::Draft,
        "A Draft Post",
        "Draft body.",
    ))
    .await
    .unwrap();
    repo.create(&doc(
        "a-published-project",
        Kind::Project,
        Status::Published,
        "A Published Project",
        "Project body.",
    ))
    .await
    .unwrap();

    let posts = repo.list_published_by_kind("post").await.unwrap();
    assert_eq!(posts.len(), 1);
    assert_eq!(posts[0].slug, "a-published-post");
}

#[tokio::test]
async fn list_recent_published_posts_respects_the_limit() {
    let (_container, pool) = spawn_postgres().await;
    let repo = PgContentRepository::new(pool);

    for i in 0..5 {
        repo.create(&doc(
            &format!("post-{i}"),
            Kind::Post,
            Status::Published,
            &format!("Post {i}"),
            "Body.",
        ))
        .await
        .unwrap();
    }

    let page = repo.list_recent_published_posts(3).await.unwrap();
    assert_eq!(page.len(), 3);
}

#[tokio::test]
async fn search_published_matches_title_via_full_text_search() {
    let (_container, pool) = spawn_postgres().await;
    let repo = PgContentRepository::new(pool);

    repo.create(&doc(
        "rust-async-runtimes",
        Kind::Post,
        Status::Published,
        "Rust Async Runtimes Compared",
        "tokio vs async-std vs smol.",
    ))
    .await
    .unwrap();
    repo.create(&doc(
        "baking-sourdough",
        Kind::Post,
        Status::Published,
        "Baking Sourdough At Home",
        "A weekend hobby.",
    ))
    .await
    .unwrap();

    let hits = repo.search_published("async runtimes").await.unwrap();
    assert_eq!(hits.len(), 1);
    assert_eq!(hits[0].slug, "rust-async-runtimes");

    let no_match = repo.search_published("xylophone quokka").await.unwrap();
    assert!(no_match.is_empty());
}

#[tokio::test]
async fn upsert_preserves_published_at_across_edits() {
    let (_container, pool) = spawn_postgres().await;
    let repo = PgContentRepository::new(pool);

    let mut d = doc(
        "stable-published-at",
        Kind::Post,
        Status::Published,
        "Original Title",
        "Body.",
    );
    repo.upsert(&d).await.unwrap();
    let first = repo
        .get_by_slug(&slug("stable-published-at"))
        .await
        .unwrap()
        .unwrap();

    d.title = "Edited Title".to_owned();
    repo.upsert(&d).await.unwrap();
    let second = repo
        .get_by_slug(&slug("stable-published-at"))
        .await
        .unwrap()
        .unwrap();

    assert_eq!(second.title, "Edited Title");
    assert_eq!(
        first.published_at, second.published_at,
        "re-saving a published post must not bump its original publish time"
    );
}

#[tokio::test]
async fn reaction_toggle_adds_then_removes_on_a_published_post() {
    let (_container, pool) = spawn_postgres().await;
    let content_repo = PgContentRepository::new(pool.clone());
    let reactions = PgReactionRepository::new(pool);

    content_repo
        .create(&doc(
            "reactable-post",
            Kind::Post,
            Status::Published,
            "Reactable Post",
            "Body.",
        ))
        .await
        .unwrap();

    let added = reactions
        .toggle("reactable-post", "like", "reactor-1")
        .await
        .unwrap();
    assert_eq!(added, Some(true), "first toggle adds the reaction");

    let removed = reactions
        .toggle("reactable-post", "like", "reactor-1")
        .await
        .unwrap();
    assert_eq!(removed, Some(false), "second toggle removes it again");

    let (counts, _mine) = reactions
        .summary("reactable-post", "reactor-1")
        .await
        .unwrap();
    assert!(
        counts.iter().all(|(_, n)| *n == 0),
        "toggled-off reaction shouldn't still be counted"
    );
}

#[tokio::test]
async fn reaction_toggle_on_a_missing_or_unpublished_post_returns_none() {
    let (_container, pool) = spawn_postgres().await;
    let content_repo = PgContentRepository::new(pool.clone());
    let reactions = PgReactionRepository::new(pool);

    content_repo
        .create(&doc(
            "still-drafted",
            Kind::Post,
            Status::Draft,
            "Still Drafted",
            "Body.",
        ))
        .await
        .unwrap();

    let on_draft = reactions
        .toggle("still-drafted", "like", "reactor-1")
        .await
        .unwrap();
    assert_eq!(on_draft, None, "can't react to an unpublished post");

    let on_missing = reactions
        .toggle("does-not-exist", "like", "reactor-1")
        .await
        .unwrap();
    assert_eq!(on_missing, None);
}

#[tokio::test]
async fn comment_list_all_with_post_joins_the_owning_document() {
    let (_container, pool) = spawn_postgres().await;
    let content_repo = PgContentRepository::new(pool.clone());
    let comments = PgCommentRepository::new(pool);

    let d = doc(
        "commented-post",
        Kind::Post,
        Status::Published,
        "Commented Post",
        "Body.",
    );
    let doc_id = d.id;
    content_repo.create(&d).await.unwrap();
    comments
        .insert(doc_id, "Ada", "First comment")
        .await
        .unwrap();

    let all = comments.list_all_with_post().await.unwrap();
    assert_eq!(all.len(), 1);
    assert_eq!(all[0].name, "Ada");
    assert_eq!(all[0].post_slug, "commented-post");
    assert_eq!(all[0].post_title, "Commented Post");
}

// ── Wikilink graph (ADR-028) ────────────────────────────────────────────────────

fn doc_with(
    slug: &str,
    kind: Kind,
    status: Status,
    title: &str,
    metadata: serde_json::Value,
) -> Document {
    Document {
        metadata,
        ..doc(slug, kind, status, title, "Summary.")
    }
}

#[tokio::test]
async fn backlinks_lists_published_referrers_and_hides_draft_ones() {
    let (_container, pool) = spawn_postgres().await;
    let content_repo = PgContentRepository::new(pool.clone());
    let links = PgDocumentLinkRepository::new(pool.clone());

    let target = doc(
        "the-target",
        Kind::Post,
        Status::Published,
        "The Target",
        "Body.",
    );
    let published_referrer = doc(
        "published-referrer",
        Kind::Post,
        Status::Published,
        "Published Referrer",
        "Body.",
    );
    let draft_referrer = doc(
        "draft-referrer",
        Kind::Post,
        Status::Draft,
        "Draft Referrer",
        "Body.",
    );
    for d in [&target, &published_referrer, &draft_referrer] {
        content_repo.create(d).await.unwrap();
    }
    for referrer in [&published_referrer, &draft_referrer] {
        links
            .replace_outgoing(
                referrer.id,
                &[WikiLinkRef {
                    target_slug: "the-target".to_owned(),
                    label: "the target".to_owned(),
                    resolved: true,
                }],
            )
            .await
            .unwrap();
    }

    let found = get_backlinks(&pool, "the-target").await.unwrap();
    let slugs: Vec<&str> = found.iter().map(|b| b.slug.as_str()).collect();
    assert_eq!(
        slugs,
        ["published-referrer"],
        "an unpublished draft must not announce itself through a backlink"
    );
}

#[tokio::test]
async fn replacing_a_documents_links_removes_the_ones_it_no_longer_has() {
    let (_container, pool) = spawn_postgres().await;
    let content_repo = PgContentRepository::new(pool.clone());
    let links = PgDocumentLinkRepository::new(pool.clone());

    let referrer = doc(
        "referrer",
        Kind::Post,
        Status::Published,
        "Referrer",
        "Body.",
    );
    content_repo.create(&referrer).await.unwrap();
    let link_to = |slug: &str| WikiLinkRef {
        target_slug: slug.to_owned(),
        label: slug.to_owned(),
        resolved: false,
    };

    links
        .replace_outgoing(referrer.id, &[link_to("first"), link_to("second")])
        .await
        .unwrap();
    links
        .replace_outgoing(referrer.id, &[link_to("first")])
        .await
        .unwrap();

    assert_eq!(
        links.slugs_linking_to("first").await.unwrap(),
        ["referrer"],
        "the surviving link should still be recorded"
    );
    assert!(
        links.slugs_linking_to("second").await.unwrap().is_empty(),
        "an edge the author deleted must not linger"
    );
}

#[tokio::test]
async fn the_graph_joins_links_by_slug_so_a_later_written_target_connects_itself() {
    let (_container, pool) = spawn_postgres().await;
    let content_repo = PgContentRepository::new(pool.clone());
    let links = PgDocumentLinkRepository::new(pool.clone());

    let referrer = doc_with(
        "referrer",
        Kind::Post,
        Status::Published,
        "Referrer",
        serde_json::json!({ "topic": "rust" }),
    );
    content_repo.create(&referrer).await.unwrap();
    // Written while the target did not exist — the classic forward link.
    links
        .replace_outgoing(
            referrer.id,
            &[WikiLinkRef {
                target_slug: "written-later".to_owned(),
                label: "written later".to_owned(),
                resolved: false,
            }],
        )
        .await
        .unwrap();

    assert!(
        load_graph(&pool).await.unwrap().edges.is_empty(),
        "an edge needs two endpoints to draw between"
    );

    content_repo
        .create(&doc_with(
            "written-later",
            Kind::Post,
            Status::Published,
            "Written Later",
            serde_json::json!({ "topic": "rust" }),
        ))
        .await
        .unwrap();

    // No re-render, no backfill: the edge exists because the join is by slug.
    let graph = load_graph(&pool).await.unwrap();
    assert_eq!(graph.edges.len(), 1);
    assert_eq!(graph.edges[0].kind, EdgeKind::Link);
}

#[tokio::test]
async fn the_graph_leaves_out_drafts_and_pages() {
    let (_container, pool) = spawn_postgres().await;
    let content_repo = PgContentRepository::new(pool.clone());

    for d in [
        doc("a-post", Kind::Post, Status::Published, "A Post", "Body."),
        doc("a-draft", Kind::Post, Status::Draft, "A Draft", "Body."),
        doc("uses", Kind::Page, Status::Published, "Uses", "Body."),
    ] {
        content_repo.create(&d).await.unwrap();
    }

    let graph = load_graph(&pool).await.unwrap();
    let slugs: Vec<&str> = graph.nodes.iter().map(|n| n.slug.as_str()).collect();
    assert_eq!(slugs, ["a-post"]);
}
