//! `testcontainers`-backed integration tests for the Postgres adapters — real
//! filters/pagination/FTS/vector behaviour against a real Postgres, not the
//! domain/render unit fakes the rest of the suite uses. Needs a local Docker
//! daemon; fails fast with a clear error if one isn't reachable.
//!
//! The database setup (one server, a migrated template, a clone per test) is in `support`.

mod support;

use genuine_dev::app::ports::{
    CommentRepository, ContentRepository, DocumentAdjacencyRepository, DocumentIndexRepository,
    NewComment, ReactionRepository,
};
use genuine_dev::domain::{Document, EdgeKind, Kind, Lifecycle, SeriesPlacement, Slug, Status};
use genuine_dev::infra::discover;
use genuine_dev::infra::document_index::PgDocumentIndexRepository;
use genuine_dev::infra::embeddings_repo::{self, EmbeddingRow, Scope};
use genuine_dev::infra::graph::load_graph;
use genuine_dev::infra::redirects::PgRedirectRepository;
use genuine_dev::infra::repo::{
    PgCommentRepository, PgContentRepository, PgDocumentAdjacencyRepository, PgReactionRepository,
    get_backlinks, get_series_neighbors, set_series_parts,
};
use genuine_dev::infra::series::{PartVisibility, PgSeriesRepository};
use genuine_dev::infra::topics::PgTagRepository;
use render::WikiLinkRef;
use sqlx::PgPool;
use support::fresh_database;
use uuid::Uuid;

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
        lifecycle: match status {
            Status::Published => Lifecycle::Published {
                at: time::OffsetDateTime::now_utc(),
            },
            Status::Scheduled => Lifecycle::Scheduled {
                at: time::OffsetDateTime::now_utc() + time::Duration::days(1),
            },
            Status::Draft => Lifecycle::Draft,
        },
        cover_image: None,
        series: None,
        metadata: serde_json::json!({}),
        updated_at: time::OffsetDateTime::now_utc(),
    }
}

#[tokio::test]
async fn create_then_get_by_slug_round_trips_a_draft() {
    let pool = fresh_database().await;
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
    let pool = fresh_database().await;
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
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool);

    // No row for this slug exists — deleting it must not error.
    repo.delete(&slug("never-existed")).await.unwrap();
}

#[tokio::test]
async fn list_published_by_kind_filters_out_other_kinds_and_drafts() {
    let pool = fresh_database().await;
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
        "a-published-chapter",
        Kind::Wiki,
        Status::Published,
        "A Published Chapter",
        "Chapter body.",
    ))
    .await
    .unwrap();

    let posts = repo.list_published_by_kind("post").await.unwrap();
    assert_eq!(posts.len(), 1);
    assert_eq!(posts[0].slug, "a-published-post");
}

#[tokio::test]
async fn list_recent_published_posts_respects_the_limit() {
    let pool = fresh_database().await;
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
    let pool = fresh_database().await;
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
async fn scheduled_documents_round_trip_and_fall_due_once_their_time_passes() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool);
    let now = time::OffsetDateTime::now_utc();

    let mut overdue = doc("overdue", Kind::Post, Status::Scheduled, "Overdue", "Body.");
    overdue.lifecycle = Lifecycle::Scheduled {
        at: now - time::Duration::minutes(5),
    };
    let later = doc("later", Kind::Post, Status::Scheduled, "Later", "Body.");
    repo.upsert(&overdue).await.unwrap();
    repo.upsert(&later).await.unwrap();

    let stored = repo.get_by_slug(&slug("later")).await.unwrap().unwrap();
    assert_eq!(stored.status(), Status::Scheduled);
    assert_eq!(
        stored
            .lifecycle
            .scheduled_at()
            .map(|at| at.unix_timestamp()),
        later.lifecycle.scheduled_at().map(|at| at.unix_timestamp())
    );

    let due: Vec<String> = repo
        .list_due_scheduled_posts()
        .await
        .unwrap()
        .into_iter()
        .map(|d| d.slug)
        .collect();
    assert_eq!(due, vec!["overdue".to_owned()]);
}

#[tokio::test]
async fn reaction_toggle_adds_then_removes_on_a_published_post() {
    let pool = fresh_database().await;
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
    let pool = fresh_database().await;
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
    let pool = fresh_database().await;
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
        .insert(doc_id, &top_level("Ada", "First comment"))
        .await
        .unwrap()
        .ok()
        .unwrap();

    let all = comments.list_all_with_post().await.unwrap();
    assert_eq!(all.len(), 1);
    assert_eq!(all[0].name, "Ada");
    assert_eq!(all[0].post_slug, "commented-post");
    assert_eq!(all[0].post_title, "Commented Post");
}

fn top_level<'a>(name: &'a str, body: &'a str) -> NewComment<'a> {
    NewComment {
        name,
        body,
        parent_id: None,
        held: false,
        by_owner: false,
        notify_email: None,
    }
}

async fn published_post_with_comments() -> (PgPool, Uuid, PgCommentRepository) {
    let pool = fresh_database().await;
    let content_repo = PgContentRepository::new(pool.clone());
    let d = doc(
        "threaded",
        Kind::Post,
        Status::Published,
        "Threaded",
        "Body.",
    );
    let doc_id = d.id;
    content_repo.create(&d).await.unwrap();
    (pool.clone(), doc_id, PgCommentRepository::new(pool))
}

#[tokio::test]
async fn a_reply_to_a_reply_is_stored_under_the_top_level_comment() {
    let (_pool, doc_id, comments) = published_post_with_comments().await;
    let top = comments
        .insert(doc_id, &top_level("Ana", "Does the guard cover reads?"))
        .await
        .unwrap()
        .ok()
        .unwrap();
    let reply = NewComment {
        parent_id: Some(top.id),
        ..top_level("Bo", "Yes")
    };
    let first = comments.insert(doc_id, &reply).await.unwrap().ok().unwrap();
    let to_the_reply = NewComment {
        parent_id: Some(first.id),
        ..top_level("Ana", "Thanks")
    };
    let second = comments
        .insert(doc_id, &to_the_reply)
        .await
        .unwrap()
        .ok()
        .unwrap();

    assert_eq!(first.parent_id, Some(top.id));
    assert_eq!(second.parent_id, Some(top.id));
}

#[tokio::test]
async fn a_held_comment_is_hidden_until_approved_and_cannot_be_answered() {
    let (_pool, doc_id, comments) = published_post_with_comments().await;
    let held = comments
        .insert(
            doc_id,
            &NewComment {
                held: true,
                ..top_level("Ana", "Waiting")
            },
        )
        .await
        .unwrap()
        .ok()
        .unwrap();
    assert!(comments.list(doc_id).await.unwrap().is_empty());
    assert_eq!(comments.held_count().await.unwrap(), 1);

    let answer = NewComment {
        parent_id: Some(held.id),
        ..top_level("Bo", "Too early")
    };
    assert!(comments.insert(doc_id, &answer).await.unwrap().is_err());

    assert!(comments.approve(held.id).await.unwrap());
    assert_eq!(comments.list(doc_id).await.unwrap().len(), 1);
    assert_eq!(comments.held_count().await.unwrap(), 0);
}

#[tokio::test]
async fn a_reply_alert_waits_for_confirmation_and_goes_once_per_follower() {
    let (pool, doc_id, comments) = published_post_with_comments().await;
    let top = comments
        .insert(
            doc_id,
            &NewComment {
                notify_email: Some("ana@example.com"),
                ..top_level("Ana", "Question")
            },
        )
        .await
        .unwrap()
        .ok()
        .unwrap();
    let alerts = |kind: &'static str| {
        let pool = pool.clone();
        async move {
            sqlx::query_scalar::<_, i64>("select count(*) from outbox where event_type = $1")
                .bind(kind)
                .fetch_one(&pool)
                .await
                .unwrap()
        }
    };
    // The address is asked to confirm; nothing else is sent to it yet.
    assert_eq!(alerts("comment.alert_confirm").await, 1);
    let reply = NewComment {
        parent_id: Some(top.id),
        ..top_level("Bo", "Answer")
    };
    comments.insert(doc_id, &reply).await.unwrap().ok().unwrap();
    assert_eq!(alerts("comment.reply").await, 0);

    let token: Uuid = sqlx::query_scalar("select notify_token from comments where id = $1")
        .bind(top.id)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert!(comments.confirm_reply_alert(token).await.unwrap());
    comments.insert(doc_id, &reply).await.unwrap().ok().unwrap();
    assert_eq!(alerts("comment.reply").await, 1);

    // Stopping drops the alert still waiting to be sent, and a later reply queues none.
    assert!(comments.stop_reply_alert(token).await.unwrap());
    assert_eq!(alerts("comment.reply").await, 0);
    comments.insert(doc_id, &reply).await.unwrap().ok().unwrap();
    assert_eq!(alerts("comment.reply").await, 0);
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
    let pool = fresh_database().await;
    let content_repo = PgContentRepository::new(pool.clone());
    let links = PgDocumentIndexRepository::new(pool.clone());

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
    let pool = fresh_database().await;
    let content_repo = PgContentRepository::new(pool.clone());
    let links = PgDocumentIndexRepository::new(pool.clone());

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
    let pool = fresh_database().await;
    let content_repo = PgContentRepository::new(pool.clone());
    let links = PgDocumentIndexRepository::new(pool.clone());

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
    let pool = fresh_database().await;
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

// ── outbox ───────────────────────────────────────────────────────────────────
//
// The point of the outbox is that the row and the intent to email about it
// cannot disagree. These check the two halves of that: the write is atomic,
// and the claim query behaves under the conditions the worker relies on.

#[tokio::test]
async fn subscribe_writes_the_row_and_its_email_in_one_transaction() {
    use genuine_dev::app::ports::SubscriberRepository;
    use genuine_dev::infra::subscribers::PgSubscriberRepository;

    let pool = fresh_database().await;
    let repo = PgSubscriberRepository::new(pool.clone());

    let (_token, already) = repo
        .subscribe("reader@example.com")
        .await
        .expect("subscribe");
    assert!(!already, "a fresh address is not already confirmed");

    let (event_type, to): (String, String) =
        sqlx::query_as("select event_type, payload->>'to' from outbox where published_at is null")
            .fetch_one(&pool)
            .await
            .expect("the subscribe wrote exactly one unpublished outbox row");

    assert_eq!(event_type, "newsletter.confirm");
    assert_eq!(to, "reader@example.com");
}

#[tokio::test]
async fn archive_numbers_every_email_and_lists_only_posts_still_published() {
    use genuine_dev::infra::{newsletter, outbox};

    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    for (slug, title, status) in [
        ("first", "First", Status::Published),
        ("pulled", "Pulled", Status::Draft),
        ("latest", "Latest", Status::Published),
    ] {
        repo.create(&doc(slug, Kind::Post, status, title, "s"))
            .await
            .unwrap();
    }
    // The oldest row has the shape from before posts were snapshotted; the others carry the snapshot.
    let payloads = [
        serde_json::json!({ "to": "a@example.com", "token": "t", "slug": "first", "title": "First" }),
        serde_json::json!({ "to": "a@example.com", "token": "t", "post": { "title": "Pulled", "path": "/writing/pulled" } }),
        serde_json::json!({ "to": "a@example.com", "token": "t", "post": { "title": "Latest", "path": "/writing/latest" } }),
        serde_json::json!({ "to": "b@example.com", "token": "t", "post": { "title": "Latest", "path": "/writing/latest" } }),
    ];
    for payload in payloads {
        let mut tx = pool.begin().await.unwrap();
        outbox::enqueue(&mut tx, Uuid::now_v7(), outbox::NEW_POST, payload)
            .await
            .unwrap();
        tx.commit().await.unwrap();
    }

    let issues = newsletter::sent_issues(&pool).await.unwrap();

    let listed: Vec<(i64, &str)> = issues
        .iter()
        .map(|issue| (issue.number, issue.slug.as_str()))
        .collect();
    assert_eq!(listed, vec![(3, "latest"), (1, "first")]);
}

#[tokio::test]
async fn glossary_counts_published_posts_using_a_term_and_refuses_a_duplicate() {
    use genuine_dev::domain::GlossaryEntry;
    use genuine_dev::infra::glossary::PgGlossary;

    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    let mut published = doc("uses-it", Kind::Post, Status::Published, "Uses it", "s");
    published.body_markdown = "A Lock-Free queue, and C++ too.".to_owned();
    let mut draft = doc("draft", Kind::Post, Status::Draft, "Draft", "s");
    draft.body_markdown = "lock-free".to_owned();
    let mut partial = doc("partial", Kind::Post, Status::Published, "Partial", "s");
    partial.body_markdown = "a lock-freedom story".to_owned();
    for document in [&published, &draft, &partial] {
        repo.create(document).await.unwrap();
    }

    let glossary = PgGlossary::new(pool);
    glossary
        .add(
            &GlossaryEntry::parse("lock-free", "Someone always progresses.").unwrap(),
            None,
            None,
        )
        .await
        .unwrap();
    glossary
        .add(
            &GlossaryEntry::parse("C++", "A language.").unwrap(),
            None,
            None,
        )
        .await
        .unwrap();
    let duplicate = glossary
        .add(
            &GlossaryEntry::parse("LOCK-FREE", "Again.").unwrap(),
            None,
            None,
        )
        .await;

    assert!(duplicate.is_err(), "terms are unique whatever their case");
    let counts: Vec<(String, i64)> = glossary
        .list()
        .await
        .unwrap()
        .into_iter()
        .map(|term| (term.term, term.used_in))
        .collect();
    assert_eq!(
        counts,
        vec![("C++".to_owned(), 1), ("lock-free".to_owned(), 1)]
    );
}

#[tokio::test]
async fn confirmed_subscriber_is_not_re_sent_a_confirmation() {
    use genuine_dev::app::ports::{ConfirmOutcome, SubscriberRepository};
    use genuine_dev::infra::subscribers::PgSubscriberRepository;

    let pool = fresh_database().await;
    let repo = PgSubscriberRepository::new(pool.clone());

    let (token, _) = repo
        .subscribe("reader@example.com")
        .await
        .expect("subscribe");
    assert_eq!(
        repo.confirm(&token).await.expect("confirm"),
        ConfirmOutcome::Confirmed { newly: true }
    );

    // Clear the first confirmation so only a second one could show up.
    sqlx::query("delete from outbox")
        .execute(&pool)
        .await
        .expect("clear outbox");

    let (_token, already) = repo
        .subscribe("reader@example.com")
        .await
        .expect("re-subscribe");
    assert!(already, "already confirmed");

    let queued: i64 = sqlx::query_scalar("select count(*) from outbox")
        .fetch_one(&pool)
        .await
        .expect("count outbox");
    assert_eq!(
        queued, 0,
        "a confirmed subscriber gets no further confirmation mail"
    );
}

#[tokio::test]
async fn claiming_bumps_attempts_and_defers_the_row() {
    let pool = fresh_database().await;

    sqlx::query(
        "insert into outbox (id, aggregate_id, event_type, payload) \
         values ($1, $2, 'newsletter.confirm', '{\"to\":\"a@b.c\",\"token\":\"t\"}'::jsonb)",
    )
    .bind(Uuid::now_v7())
    .bind(Uuid::now_v7())
    .execute(&pool)
    .await
    .expect("seed an outbox row");

    // The worker's claim, verbatim in shape: take what is due, count the
    // attempt, and push the row out of reach until the lease expires.
    let claim = "with due as ( \
                     select id from outbox \
                     where published_at is null and next_attempt_at <= now() and attempts < 6 \
                     order by created_at limit 20 for update skip locked \
                 ) \
                 update outbox o set attempts = o.attempts + 1, \
                     next_attempt_at = now() + interval '5 minutes' \
                 from due where o.id = due.id returning o.id";

    let first: Vec<(Uuid,)> = sqlx::query_as(claim)
        .fetch_all(&pool)
        .await
        .expect("first claim");
    assert_eq!(first.len(), 1, "the due row is claimed once");

    let second: Vec<(Uuid,)> = sqlx::query_as(claim)
        .fetch_all(&pool)
        .await
        .expect("second claim");
    assert!(
        second.is_empty(),
        "a claimed row is not handed out again while leased"
    );

    let attempts: i32 = sqlx::query_scalar("select attempts from outbox")
        .fetch_one(&pool)
        .await
        .expect("read attempts");
    assert_eq!(
        attempts, 1,
        "claiming counts the attempt, so a crashed send cannot spin forever"
    );
}

#[tokio::test]
async fn a_row_past_its_attempt_budget_stops_being_claimed() {
    let pool = fresh_database().await;

    sqlx::query(
        "insert into outbox (id, aggregate_id, event_type, payload, attempts, last_error) \
         values ($1, $2, 'newsletter.confirm', '{}'::jsonb, 6, 'mailbox does not exist')",
    )
    .bind(Uuid::now_v7())
    .bind(Uuid::now_v7())
    .execute(&pool)
    .await
    .expect("seed an exhausted row");

    let claimed: Vec<(Uuid,)> = sqlx::query_as(
        "select id from outbox \
         where published_at is null and next_attempt_at <= now() and attempts < 6 \
         for update skip locked",
    )
    .fetch_all(&pool)
    .await
    .expect("claim");

    assert!(
        claimed.is_empty(),
        "exhausted rows are left alone, not retried forever"
    );

    let kept: i64 = sqlx::query_scalar("select count(*) from outbox where last_error is not null")
        .fetch_one(&pool)
        .await
        .expect("count");
    assert_eq!(
        kept, 1,
        "and they stay in the table with the reason, rather than vanishing"
    );
}

/// A unit vector along `axis` in the 1024-dimension embedding space.
fn unit_vector(axis: usize) -> Vec<f32> {
    let mut vector = vec![0.0; 1024];
    vector[axis] = 1.0;
    vector
}

#[tokio::test]
async fn nearest_chunks_ranks_by_similarity_and_ignores_other_models() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    let near = doc(
        "near",
        Kind::Post,
        Status::Published,
        "Near",
        "close to the query",
    );
    let far = doc(
        "far",
        Kind::Post,
        Status::Published,
        "Far",
        "orthogonal to the query",
    );
    let stale = doc(
        "stale",
        Kind::Post,
        Status::Published,
        "Stale",
        "an older model",
    );
    for d in [&near, &far, &stale] {
        repo.create(d).await.unwrap();
    }
    let row = |text: &str, vector| EmbeddingRow {
        chunk_text: text.to_owned(),
        embedding: vector,
    };
    embeddings_repo::replace_embeddings(
        &pool,
        near.id,
        "current",
        vec![row("near chunk", unit_vector(0))],
    )
    .await
    .unwrap();
    embeddings_repo::replace_embeddings(
        &pool,
        far.id,
        "current",
        vec![row("far chunk", unit_vector(1))],
    )
    .await
    .unwrap();
    // Identical to the query, but embedded by a model that is no longer configured.
    embeddings_repo::replace_embeddings(
        &pool,
        stale.id,
        "previous",
        vec![row("stale chunk", unit_vector(0))],
    )
    .await
    .unwrap();

    let chunks =
        embeddings_repo::nearest_chunks(&pool, unit_vector(0), "current", 10, Scope::EveryDocument)
            .await
            .unwrap();

    let slugs: Vec<&str> = chunks.iter().map(|c| c.document_slug.as_str()).collect();
    assert_eq!(slugs, ["near", "far"]);
    assert_eq!(chunks[0].document_title, "Near");
    assert_eq!(chunks[0].document_status, "published");
}

#[tokio::test]
async fn full_text_matches_a_word_prefix_in_the_body_and_quotes_it() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    let mut post = doc(
        "queues",
        Kind::Post,
        Status::Published,
        "Job runners",
        "Workers.",
    );
    post.body_html = "<p>Postgres can serve as a queue with SKIP LOCKED.</p>".to_owned();
    repo.create(&post).await.unwrap();
    let mut draft = doc(
        "draft-queues",
        Kind::Post,
        Status::Draft,
        "Queue draft",
        "Unfinished.",
    );
    draft.body_html = "<p>A queue that isn't published.</p>".to_owned();
    repo.create(&draft).await.unwrap();

    let query = genuine_dev::domain::search::prefix_tsquery("que").unwrap();
    let hits = genuine_dev::infra::search::full_text(&pool, &query)
        .await
        .unwrap();

    assert_eq!(hits.len(), 1, "drafts never match");
    assert!(!hits[0].title_match);
    let snippet = hits[0].snippet.as_deref().expect("a body match is quoted");
    assert!(snippet.contains("\u{2}queue\u{3}"), "{snippet}");
}

#[tokio::test]
async fn full_text_ranks_a_title_match_first_and_says_so() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    let mut in_body = doc("body", Kind::Post, Status::Published, "Notes", "Misc.");
    in_body.body_html = "<p>Something about raft elections.</p>".to_owned();
    repo.create(&in_body).await.unwrap();
    repo.create(&doc(
        "title",
        Kind::Post,
        Status::Published,
        "Raft, step by step",
        "Consensus.",
    ))
    .await
    .unwrap();

    let query = genuine_dev::domain::search::prefix_tsquery("raft").unwrap();
    let hits = genuine_dev::infra::search::full_text(&pool, &query)
        .await
        .unwrap();

    assert_eq!(
        hits.iter().map(|h| h.slug.as_str()).collect::<Vec<_>>(),
        ["title", "body"]
    );
    assert!(hits[0].title_match);
}

#[tokio::test]
async fn code_search_finds_the_matching_line_in_published_code_only() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    let index = PgDocumentIndexRepository::new(pool.clone());
    let published = doc(
        "queue",
        Kind::Post,
        Status::Published,
        "A queue",
        "Lock-free.",
    );
    let draft = doc("wip", Kind::Post, Status::Draft, "WIP", "Not yet.");
    repo.create(&published).await.unwrap();
    repo.create(&draft).await.unwrap();
    let block = |code: &str| render::CodeBlock {
        language: "rust".to_owned(),
        filename: Some("src/queue.rs".to_owned()),
        code: code.to_owned(),
        runnable: false,
    };
    index
        .replace_code_blocks(
            published.id,
            &[block("struct Queue;\n    fn enqueue(&self) {}")],
        )
        .await
        .unwrap();
    index
        .replace_code_blocks(draft.id, &[block("fn enqueue_draft() {}")])
        .await
        .unwrap();

    let hits = genuine_dev::infra::search::code(&pool, "ENQUEUE")
        .await
        .unwrap();

    assert_eq!(hits.len(), 1);
    assert_eq!(
        (hits[0].line, hits[0].text.as_str()),
        (2, "fn enqueue(&self) {}")
    );
    assert_eq!(hits[0].filename.as_deref(), Some("src/queue.rs"));
}

#[tokio::test]
async fn confirmation_link_expires_and_a_second_subscribe_issues_a_fresh_one() {
    use genuine_dev::app::ports::{ConfirmOutcome, SubscriberRepository};
    use genuine_dev::infra::subscribers::PgSubscriberRepository;

    let pool = fresh_database().await;
    let repo = PgSubscriberRepository::new(pool.clone());

    let (stale_token, _) = repo
        .subscribe("reader@example.com")
        .await
        .expect("subscribe");
    sqlx::query("update subscribers set token_expires_at = now() - interval '1 minute'")
        .execute(&pool)
        .await
        .expect("age the link");
    assert_eq!(
        repo.confirm(&stale_token).await.expect("confirm"),
        ConfirmOutcome::Expired {
            email: "reader@example.com".to_owned()
        }
    );

    let (fresh_token, already) = repo
        .subscribe("reader@example.com")
        .await
        .expect("resubscribe");
    assert!(!already);
    assert_ne!(fresh_token, stale_token, "resending issues a new token");
    assert_eq!(
        repo.confirm(&stale_token).await.expect("confirm stale"),
        ConfirmOutcome::Unknown,
        "the old link stops working once a new one is sent"
    );
    assert_eq!(
        repo.confirm(&fresh_token).await.expect("confirm fresh"),
        ConfirmOutcome::Confirmed { newly: true }
    );
}

#[tokio::test]
async fn unsubscribing_deletes_the_address() {
    use genuine_dev::app::ports::SubscriberRepository;
    use genuine_dev::infra::subscribers::PgSubscriberRepository;

    let pool = fresh_database().await;
    let repo = PgSubscriberRepository::new(pool.clone());

    let (token, _) = repo
        .subscribe("reader@example.com")
        .await
        .expect("subscribe");
    assert!(repo.unsubscribe(&token).await.expect("unsubscribe"));
    assert!(
        !repo.unsubscribe(&token).await.expect("unsubscribe again"),
        "the link is single use"
    );

    let remaining: i64 = sqlx::query_scalar("select count(*) from subscribers")
        .fetch_one(&pool)
        .await
        .expect("count");
    assert_eq!(remaining, 0);
}

#[tokio::test]
async fn a_subscriber_narrowed_to_one_topic_only_gets_that_topic_and_untopiced_posts() {
    use genuine_dev::app::ports::SubscriberRepository;
    use genuine_dev::infra::subscribers::PgSubscriberRepository;

    let pool = fresh_database().await;
    let repo = PgSubscriberRepository::new(pool.clone());
    for email in ["all@example.com", "rust@example.com"] {
        let (token, _) = repo.subscribe(email).await.expect("subscribe");
        assert_eq!(
            repo.confirm(&token).await.expect("confirm"),
            genuine_dev::app::ports::ConfirmOutcome::Confirmed { newly: true }
        );
        if email.starts_with("rust") {
            assert!(repo.set_topics(&token, Some("rust")).await.expect("narrow"));
        }
    }
    let emails = |subs: Vec<genuine_dev::app::ports::Subscriber>| {
        let mut emails: Vec<String> = subs.into_iter().map(|s| s.email).collect();
        emails.sort();
        emails
    };

    let for_rust = emails(
        repo.recipients_for("a-post", Some("rust"), false)
            .await
            .expect("rust"),
    );
    let for_ctf = emails(
        repo.recipients_for("a-post", Some("ctf"), false)
            .await
            .expect("ctf"),
    );
    let for_none = emails(
        repo.recipients_for("a-post", None, false)
            .await
            .expect("none"),
    );

    assert_eq!(for_rust, ["all@example.com", "rust@example.com"]);
    assert_eq!(for_ctf, ["all@example.com"]);
    assert_eq!(for_none, ["all@example.com", "rust@example.com"]);
    assert!(
        !repo
            .set_topics("no-such-token", None)
            .await
            .expect("unknown")
    );
}

#[tokio::test]
async fn a_digest_subscriber_skips_per_post_email_only_while_a_digest_is_offered() {
    use genuine_dev::app::ports::{ConfirmOutcome, SubscriberRepository};
    use genuine_dev::infra::subscribers::PgSubscriberRepository;

    let pool = fresh_database().await;
    let repo = PgSubscriberRepository::new(pool.clone());
    let (token, _) = repo
        .subscribe("digest@example.com")
        .await
        .expect("subscribe");
    assert_eq!(
        repo.confirm(&token).await.expect("confirm"),
        ConfirmOutcome::Confirmed { newly: true }
    );
    assert!(repo.set_digest(&token, true).await.expect("choose digest"));

    let while_offered = repo
        .recipients_for("a-post", None, true)
        .await
        .expect("offered");
    let after_switched_off = repo
        .recipients_for("a-post", None, false)
        .await
        .expect("off");

    assert!(while_offered.is_empty());
    assert_eq!(after_switched_off.len(), 1);
    assert!(
        !repo
            .set_digest("no-such-token", true)
            .await
            .expect("unknown")
    );
}

fn part_of(slug: &str, series: &str, part: i32) -> Document {
    Document {
        series: Some(SeriesPlacement {
            slug: Slug::from_title(series).unwrap().as_str().to_owned(),
            name: series.to_owned(),
            part,
            label: Some(format!("{slug} label")),
        }),
        ..doc(slug, Kind::Post, Status::Published, slug, "Body.")
    }
}

async fn parts_of(pool: &PgPool, series: &str) -> Vec<(i32, String)> {
    sqlx::query_as(
        "select d.series_part, d.slug from documents d join series s on s.id = d.series_id \
         where s.slug = $1 order by d.series_part",
    )
    .bind(series)
    .fetch_all(pool)
    .await
    .expect("parts")
}

#[tokio::test]
async fn saving_a_part_creates_its_series_and_inserts_at_its_position() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());

    repo.upsert(&part_of("a", "Lock free", 1)).await.unwrap();
    repo.upsert(&part_of("b", "Lock free", 2)).await.unwrap();
    repo.upsert(&part_of("c", "Lock free", 1)).await.unwrap();

    assert_eq!(
        parts_of(&pool, "lock-free").await,
        [
            (1, "c".to_owned()),
            (2, "a".to_owned()),
            (3, "b".to_owned())
        ]
    );
    let saved = repo.get_by_slug(&slug("a")).await.unwrap().unwrap();
    assert_eq!(
        saved.series,
        Some(SeriesPlacement {
            slug: "lock-free".to_owned(),
            name: "Lock free".to_owned(),
            part: 2,
            label: Some("a label".to_owned()),
        })
    );
}

#[tokio::test]
async fn a_part_past_the_end_lands_last_and_leaving_closes_the_gap() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());

    repo.upsert(&part_of("a", "db", 1)).await.unwrap();
    repo.upsert(&part_of("b", "db", 9)).await.unwrap();
    repo.upsert(&part_of("c", "db", 3)).await.unwrap();
    assert_eq!(
        parts_of(&pool, "db").await,
        [
            (1, "a".to_owned()),
            (2, "b".to_owned()),
            (3, "c".to_owned())
        ]
    );

    repo.upsert(&doc("a", Kind::Post, Status::Published, "a", "Body."))
        .await
        .unwrap();
    assert_eq!(
        parts_of(&pool, "db").await,
        [(1, "b".to_owned()), (2, "c".to_owned())]
    );
}

#[tokio::test]
async fn setting_parts_moves_posts_between_series_and_renumbers_both() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    for (slug, series, part) in [
        ("a", "one", 1),
        ("b", "one", 2),
        ("c", "one", 3),
        ("x", "two", 1),
    ] {
        repo.upsert(&part_of(slug, series, part)).await.unwrap();
    }

    set_series_parts(&pool, &slug("two"), &["b".to_owned(), "x".to_owned()], None)
        .await
        .unwrap();

    assert_eq!(
        parts_of(&pool, "one").await,
        [(1, "a".to_owned()), (2, "c".to_owned())]
    );
    assert_eq!(
        parts_of(&pool, "two").await,
        [(1, "b".to_owned()), (2, "x".to_owned())]
    );
    let err = set_series_parts(&pool, &slug("two"), &["nope".to_owned()], None).await;
    assert!(
        err.is_err(),
        "an unknown post is rejected and nothing changes"
    );
    assert_eq!(parts_of(&pool, "two").await.len(), 2);
}

#[tokio::test]
async fn series_reads_hide_draft_parts_and_neighbors_skip_them() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    repo.upsert(&part_of("a", "db", 1)).await.unwrap();
    repo.upsert(&Document {
        lifecycle: Lifecycle::Draft,
        ..part_of("b", "db", 2)
    })
    .await
    .unwrap();
    repo.upsert(&part_of("c", "db", 3)).await.unwrap();

    let series = PgSeriesRepository::new(pool.clone());
    let public = series
        .get(&slug("db"), PartVisibility::PublishedOnly)
        .await
        .unwrap()
        .unwrap();
    let slugs: Vec<_> = public.parts.iter().map(|p| p.slug.as_str()).collect();
    assert_eq!(slugs, ["a", "c"]);
    let admin = series
        .get(&slug("db"), PartVisibility::IncludingDrafts)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(admin.parts.len(), 3);

    let (prev, next) = get_series_neighbors(&pool, "c").await.unwrap();
    assert_eq!(prev.map(|p| p.slug).as_deref(), Some("a"));
    assert!(next.is_none());
}

#[tokio::test]
async fn deleting_a_series_keeps_its_parts_as_standalone_posts() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    repo.upsert(&part_of("a", "db", 1)).await.unwrap();

    assert!(
        PgSeriesRepository::new(pool.clone())
            .delete(&slug("db"), None)
            .await
            .unwrap()
    );

    let kept = repo.get_by_slug(&slug("a")).await.unwrap().unwrap();
    assert_eq!(kept.series, None);
}

async fn recipient_emails(
    repo: &genuine_dev::infra::subscribers::PgSubscriberRepository,
    post: &str,
) -> Vec<String> {
    use genuine_dev::app::ports::SubscriberRepository;
    let mut emails: Vec<_> = repo
        .recipients_for(post, None, false)
        .await
        .expect("recipients")
        .into_iter()
        .map(|s| s.email)
        .collect();
    emails.sort();
    emails
}

#[tokio::test]
async fn a_follower_hears_about_their_series_only_and_a_subscriber_about_everything() {
    use genuine_dev::app::ports::{FollowOutcome, SubscriberRepository};
    use genuine_dev::infra::subscribers::PgSubscriberRepository;

    let pool = fresh_database().await;
    let content = PgContentRepository::new(pool.clone());
    content
        .upsert(&part_of("queue", "lock free", 1))
        .await
        .unwrap();
    content
        .upsert(&part_of("lexer", "parser", 1))
        .await
        .unwrap();
    content
        .upsert(&doc(
            "loose",
            Kind::Post,
            Status::Published,
            "loose",
            "Body.",
        ))
        .await
        .unwrap();
    let repo = PgSubscriberRepository::new(pool.clone());

    assert_eq!(
        repo.follow("fan@example.com", "lock-free").await.unwrap(),
        FollowOutcome::CheckEmail
    );
    let (token, _) = repo.subscribe("all@example.com").await.unwrap();
    repo.confirm(&token).await.unwrap();
    assert!(
        recipient_emails(&repo, "queue").await == ["all@example.com"],
        "an unconfirmed follower gets nothing"
    );

    let fan_token: String =
        sqlx::query_scalar("select token from subscribers where email = 'fan@example.com'")
            .fetch_one(&pool)
            .await
            .unwrap();
    repo.confirm(&fan_token).await.unwrap();

    assert_eq!(
        recipient_emails(&repo, "queue").await,
        ["all@example.com", "fan@example.com"]
    );
    assert_eq!(recipient_emails(&repo, "lexer").await, ["all@example.com"]);
    assert_eq!(recipient_emails(&repo, "loose").await, ["all@example.com"]);
}

#[tokio::test]
async fn a_confirmed_address_follows_at_once_and_subscribing_later_widens_it() {
    use genuine_dev::app::ports::{FollowOutcome, SubscriberRepository};
    use genuine_dev::infra::subscribers::PgSubscriberRepository;

    let pool = fresh_database().await;
    let content = PgContentRepository::new(pool.clone());
    content
        .upsert(&part_of("queue", "lock free", 1))
        .await
        .unwrap();
    content
        .upsert(&doc(
            "loose",
            Kind::Post,
            Status::Published,
            "loose",
            "Body.",
        ))
        .await
        .unwrap();
    let repo = PgSubscriberRepository::new(pool.clone());

    repo.follow("fan@example.com", "lock-free").await.unwrap();
    let token: String =
        sqlx::query_scalar("select token from subscribers where email = 'fan@example.com'")
            .fetch_one(&pool)
            .await
            .unwrap();
    repo.confirm(&token).await.unwrap();
    sqlx::query("delete from outbox")
        .execute(&pool)
        .await
        .unwrap();

    assert_eq!(
        repo.follow("fan@example.com", "lock-free").await.unwrap(),
        FollowOutcome::Following,
        "following twice is harmless"
    );
    let queued: i64 = sqlx::query_scalar("select count(*) from outbox")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(
        queued, 0,
        "a confirmed address is not asked to confirm again"
    );
    assert!(recipient_emails(&repo, "loose").await.is_empty());

    let (_, already) = repo.subscribe("fan@example.com").await.unwrap();
    assert!(already);
    assert_eq!(recipient_emails(&repo, "loose").await, ["fan@example.com"]);
    assert_eq!(
        repo.follow("fan@example.com", "no-such-series")
            .await
            .unwrap(),
        FollowOutcome::UnknownSeries
    );
}

#[tokio::test]
async fn unsubscribing_also_drops_the_follows() {
    use genuine_dev::app::ports::SubscriberRepository;
    use genuine_dev::infra::subscribers::PgSubscriberRepository;

    let pool = fresh_database().await;
    PgContentRepository::new(pool.clone())
        .upsert(&part_of("queue", "lock free", 1))
        .await
        .unwrap();
    let repo = PgSubscriberRepository::new(pool.clone());
    repo.follow("fan@example.com", "lock-free").await.unwrap();
    let token: String =
        sqlx::query_scalar("select token from subscribers where email = 'fan@example.com'")
            .fetch_one(&pool)
            .await
            .unwrap();

    assert!(repo.unsubscribe(&token).await.unwrap());
    let follows: i64 = sqlx::query_scalar("select count(*) from subscriber_series")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(follows, 0);
}

#[tokio::test]
async fn series_outcomes_round_trip_through_the_record() {
    use genuine_dev::domain::{Arrow, BoxTone, DiagramToken, Series, SeriesOutcome, SeriesStatus};

    let pool = fresh_database().await;
    let outcome = SeriesOutcome::new(
        "Build",
        1,
        "A queue whose producers never wait.",
        vec![
            DiagramToken::Box {
                text: "A".to_owned(),
                tone: BoxTone::Filled,
            },
            DiagramToken::Arrow {
                glyph: Arrow::Right,
            },
        ],
    )
    .unwrap();
    let series = Series::new(
        "Lock free",
        "",
        SeriesStatus::InProgress,
        vec![],
        vec![outcome.clone()],
    )
    .unwrap();
    let repo = PgSeriesRepository::new(pool.clone());
    repo.create(&series, None).await.unwrap();

    let stored = repo
        .get(&slug("lock-free"), PartVisibility::PublishedOnly)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(stored.series.outcomes, [outcome]);
}

#[tokio::test]
async fn a_review_link_counts_only_reviewer_comments_and_their_unresolved_ones() {
    use genuine_dev::domain::{ReviewAccess, ReviewComment, ReviewExpiry, ReviewLinkState};
    use genuine_dev::infra::reviews::PgReviewLinks;

    let pool = fresh_database().await;
    let draft = doc(
        "wait-free",
        Kind::Post,
        Status::Draft,
        "Wait-free",
        "A draft.",
    );
    PgContentRepository::new(pool.clone())
        .create(&draft)
        .await
        .unwrap();
    let links = PgReviewLinks::new(pool);
    let now = time::OffsetDateTime::now_utc();
    let link = links
        .create(
            draft.id,
            ReviewAccess::Comment,
            ReviewExpiry::SevenDays,
            now,
            None,
        )
        .await
        .unwrap();

    let first = ReviewComment::new("Maya", "the queue", "Why not wait-free?").unwrap();
    let second = ReviewComment::new("Ravi", "", "Reads well.").unwrap();
    let reply = ReviewComment::new("Owner", "the queue", "Good point.").unwrap();
    let first = links
        .add_comment(link.id, &first, false, None, None)
        .await
        .unwrap();
    links
        .add_comment(link.id, &second, false, None, None)
        .await
        .unwrap();
    links
        .add_comment(link.id, &reply, true, None, None)
        .await
        .unwrap();
    assert!(links.set_resolved(first.id, true, None).await.unwrap());

    let listed = links.list_for_document(draft.id).await.unwrap();
    assert_eq!(listed.len(), 1);
    assert_eq!((listed[0].comments, listed[0].unresolved), (2, 1));

    let found = links.find(&link.token).await.unwrap().unwrap();
    assert_eq!(found.document_slug, "wait-free");
    assert_eq!(found.link.state(now), ReviewLinkState::Open);
}

#[tokio::test]
async fn revoking_a_review_link_closes_it_and_an_unknown_token_is_not_found() {
    use genuine_dev::domain::{ReviewAccess, ReviewExpiry, ReviewLinkState};
    use genuine_dev::infra::reviews::PgReviewLinks;

    let pool = fresh_database().await;
    let draft = doc(
        "lock-free",
        Kind::Post,
        Status::Draft,
        "Lock-free",
        "A draft.",
    );
    PgContentRepository::new(pool.clone())
        .create(&draft)
        .await
        .unwrap();
    let links = PgReviewLinks::new(pool);
    let now = time::OffsetDateTime::now_utc();
    let link = links
        .create(
            draft.id,
            ReviewAccess::Read,
            ReviewExpiry::OneDay,
            now,
            None,
        )
        .await
        .unwrap();

    assert!(links.revoke(&link.token, None).await.unwrap());
    let found = links.find(&link.token).await.unwrap().unwrap();
    assert_eq!(found.link.state(now), ReviewLinkState::Revoked);
    assert!(!links.revoke("not-a-token", None).await.unwrap());
    assert!(links.find("not-a-token").await.unwrap().is_none());
}

#[tokio::test]
async fn words_published_counts_whitespace_separated_words_of_recent_posts_only() {
    use genuine_dev::infra::writing::PgWritingRecord;

    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    let mut recent = doc("recent", Kind::Post, Status::Published, "Recent", "");
    recent.body_markdown = "  Atomics are\nhard,  really\thard. ".to_owned();
    let mut draft = doc("draft", Kind::Post, Status::Draft, "Draft", "");
    draft.body_markdown = "not counted at all".to_owned();
    let mut page = doc("about", Kind::Page, Status::Published, "About", "");
    page.body_markdown = "pages are not posts".to_owned();
    for d in [&recent, &draft, &page] {
        repo.create(d).await.unwrap();
    }

    let since = time::OffsetDateTime::now_utc() - time::Duration::days(30);
    let record = PgWritingRecord::new(pool);
    assert_eq!(record.words_published(since).await.unwrap(), 5);
}

#[tokio::test]
async fn an_orphan_is_a_published_post_only_drafts_or_itself_link_to() {
    use genuine_dev::infra::health::PgContentHealth;

    let pool = fresh_database().await;
    let content_repo = PgContentRepository::new(pool.clone());
    let links = PgDocumentIndexRepository::new(pool.clone());
    let linked = doc("linked", Kind::Post, Status::Published, "Linked", "");
    let lonely = doc("lonely", Kind::Post, Status::Published, "Lonely", "");
    let draft = doc("draft", Kind::Post, Status::Draft, "Draft", "");
    for d in [&linked, &lonely, &draft] {
        content_repo.create(d).await.unwrap();
    }
    let link_to = |slug: &str| WikiLinkRef {
        target_slug: slug.to_owned(),
        label: slug.to_owned(),
        resolved: true,
    };
    links
        .replace_outgoing(lonely.id, &[link_to("linked"), link_to("lonely")])
        .await
        .unwrap();
    links
        .replace_outgoing(draft.id, &[link_to("lonely")])
        .await
        .unwrap();

    let orphans = PgContentHealth::new(pool).orphans().await.unwrap();
    let slugs: Vec<&str> = orphans.iter().map(|o| o.slug.as_str()).collect();
    assert_eq!(slugs, ["lonely"]);
}

async fn others_asked_on(pool: &PgPool, page: &str) -> Vec<(String, i64)> {
    let discovery = discover::discover(pool, discover::Origin::Page(Some(page)), 5)
        .await
        .unwrap()
        .expect("the page is published");
    discovery
        .others_asked
        .into_iter()
        .map(|asked| (asked.question, asked.askers))
        .collect()
}

#[tokio::test]
async fn others_asked_shows_a_question_only_once_two_visitors_asked_it() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    repo.create(&doc(
        "raft",
        Kind::Post,
        Status::Published,
        "Raft",
        "Consensus.",
    ))
    .await
    .unwrap();

    discover::record_question(&pool, "How does Raft elect a leader?", "raft", "visitor-a")
        .await
        .unwrap();
    discover::record_question(&pool, "how does raft elect a leader", "raft", "visitor-a")
        .await
        .unwrap();
    assert!(
        others_asked_on(&pool, "raft").await.is_empty(),
        "one visitor asking twice in a day is one ask, and one ask isn't shown"
    );

    discover::record_question(&pool, "How does Raft elect a leader??", "raft", "visitor-b")
        .await
        .unwrap();
    assert_eq!(
        others_asked_on(&pool, "raft").await,
        vec![("How does Raft elect a leader??".to_owned(), 2)]
    );
}

#[tokio::test]
async fn most_asked_questions_need_two_askers_and_carry_the_answering_pages_topic() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    repo.create(&doc(
        "raft",
        Kind::Post,
        Status::Published,
        "Raft",
        "Consensus.",
    ))
    .await
    .unwrap();
    sqlx::query("update documents set metadata = jsonb_set(metadata, '{topic}', '\"distributed\"') where slug = 'raft'")
        .execute(&pool)
        .await
        .unwrap();
    for (question, visitor) in [
        ("Raft vs Paxos?", "a"),
        ("raft vs paxos", "b"),
        ("Raft vs Paxos", "c"),
        ("Why is Raft slow?", "a"),
    ] {
        discover::record_question(&pool, question, "raft", visitor)
            .await
            .unwrap();
    }

    let asked = discover::most_asked_questions(&pool, 30, 10).await.unwrap();

    assert_eq!(
        asked.len(),
        1,
        "a question one visitor asked is theirs, not the site's"
    );
    assert_eq!(asked[0].askers, 3);
    assert_eq!(asked[0].topic.as_deref(), Some("distributed"));
}

#[tokio::test]
async fn a_card_is_pinned_once_and_keeps_the_reading_it_was_given() {
    use genuine_dev::domain::PinKind;
    use genuine_dev::infra::pinned::{self, Reading};

    let pool = fresh_database().await;
    let first = pinned::add(&pool, PinKind::DraftsIdle).await.unwrap();
    let again = pinned::add(&pool, PinKind::DraftsIdle).await.unwrap();
    assert_eq!(first.id, again.id, "pinning a card twice is one card");

    let now = time::OffsetDateTime::now_utc();
    let reading = Reading {
        value: 2,
        note: Some("▲ 12%".to_owned()),
    };
    pinned::store_reading(&pool, first.id, &reading, now)
        .await
        .unwrap();
    let stored = pinned::list(&pool).await.unwrap();
    assert_eq!(stored.len(), 1);
    assert_eq!(
        (stored[0].value, stored[0].note.as_deref()),
        (Some(2), Some("▲ 12%"))
    );

    assert!(pinned::remove(&pool, first.id).await.unwrap());
    assert!(!pinned::remove(&pool, first.id).await.unwrap());
}

#[tokio::test]
async fn idle_drafts_counts_only_drafts_untouched_for_two_weeks() {
    use genuine_dev::infra::pinned;

    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    for slug in ["old-draft", "new-draft", "old-post"] {
        let status = if slug == "old-post" {
            Status::Published
        } else {
            Status::Draft
        };
        repo.create(&doc(slug, Kind::Post, status, slug, "Body."))
            .await
            .unwrap();
    }
    sqlx::query("update documents set updated_at = now() - interval '20 days' where slug in ('old-draft', 'old-post')")
        .execute(&pool)
        .await
        .unwrap();

    assert_eq!(pinned::idle_drafts(&pool).await.unwrap().value, 1);
}

#[tokio::test]
async fn record_question_ignores_pages_that_are_not_published() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    repo.create(&doc(
        "secret",
        Kind::Post,
        Status::Draft,
        "Secret",
        "Draft.",
    ))
    .await
    .unwrap();

    for (slug, visitor) in [("secret", "a"), ("secret", "b"), ("missing", "a")] {
        discover::record_question(&pool, "what is this", slug, visitor)
            .await
            .unwrap();
    }
    let recorded: i64 = sqlx::query_scalar("select count(*) from discover_question_asks")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(recorded, 0);
}

#[tokio::test]
async fn reseeding_keeps_owner_edits_and_deletions() {
    use genuine_dev::infra::seed;

    let pool = fresh_database().await;
    seed::seed_missing(&pool).await.expect("first seed");

    sqlx::query(
        "update documents set title = 'Owner title' where slug = 'what-skip-locked-actually-does'",
    )
    .execute(&pool)
    .await
    .unwrap();
    sqlx::query("delete from documents where slug = 'ssrf-to-internal-dashboards'")
        .execute(&pool)
        .await
        .unwrap();
    PgSeriesRepository::new(pool.clone())
        .delete(&slug("lock-free-data-structures-in-rust"), None)
        .await
        .unwrap();

    seed::seed_missing(&pool).await.expect("second seed");

    let title: String = sqlx::query_scalar(
        "select title from documents where slug = 'what-skip-locked-actually-does'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(title, "Owner title");
    let restored_posts: i64 = sqlx::query_scalar(
        "select count(*) from documents where slug = 'ssrf-to-internal-dashboards'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(restored_posts, 0);
    let restored_series: i64 = sqlx::query_scalar(
        "select count(*) from series where slug = 'lock-free-data-structures-in-rust'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(restored_series, 0);
}

/// The parts of the sample parser series, as (slug, part, label), in reading order.
async fn parser_parts(pool: &sqlx::PgPool) -> Vec<(String, i32, Option<String>)> {
    sqlx::query_as(
        "select d.slug, d.series_part, d.series_label from documents d \
         join series s on s.id = d.series_id \
         where s.slug = 'crafting-a-parser-in-rust' order by d.series_part",
    )
    .fetch_all(pool)
    .await
    .unwrap()
}

#[tokio::test]
async fn a_sample_post_with_a_newer_body_keeps_its_place_in_its_series() {
    use genuine_dev::infra::seed;

    let pool = fresh_database().await;
    seed::seed_missing(&pool).await.expect("first seed");
    let placed = parser_parts(&pool).await;
    assert_eq!(placed.len(), 8);

    // As a site holds it after an older build: the earlier sample body, recorded as the seed's.
    sqlx::query(
        "update documents set body_markdown = 'an older sample body' \
         where slug = 'crafting-a-parser-ast'",
    )
    .execute(&pool)
    .await
    .unwrap();
    sqlx::query(
        "update seeded_items set content_sha = \
         encode(sha256(convert_to('an older sample body', 'UTF8')), 'hex') \
         where key = 'document:crafting-a-parser-ast'",
    )
    .execute(&pool)
    .await
    .unwrap();

    seed::seed_missing(&pool).await.expect("second seed");

    let body: String = sqlx::query_scalar(
        "select body_markdown from documents where slug = 'crafting-a-parser-ast'",
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_ne!(body, "an older sample body");
    assert_eq!(parser_parts(&pool).await, placed);
}

#[tokio::test]
async fn an_emptied_sample_series_is_filled_again_only_once() {
    use genuine_dev::infra::seed;

    let pool = fresh_database().await;
    seed::seed_missing(&pool).await.expect("first seed");
    let placed = parser_parts(&pool).await;
    let empty_the_series = || async {
        sqlx::query(
            "update documents set series_id = null, series_part = null, series_label = null \
             where series_id = (select id from series where slug = 'crafting-a-parser-in-rust')",
        )
        .execute(&pool)
        .await
        .unwrap();
    };

    // As a site holds it after the build that emptied its sample series: no repair on record.
    empty_the_series().await;
    sqlx::query("delete from seeded_items where key = 'repair:sample-series-parts'")
        .execute(&pool)
        .await
        .unwrap();
    seed::seed_missing(&pool).await.expect("repair");
    assert_eq!(parser_parts(&pool).await, placed);

    // Emptied again, by the owner this time: it stays empty.
    empty_the_series().await;
    seed::seed_missing(&pool).await.expect("reseed");
    assert!(parser_parts(&pool).await.is_empty());
}

#[tokio::test]
async fn change_notes_list_newest_first_and_the_badge_takes_each_documents_latest_day() {
    use genuine_dev::domain::ChangeNote;
    use genuine_dev::infra::changes::PgDocumentChanges;
    use time::Duration;

    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    let queue = doc("queue", Kind::Post, Status::Published, "Queue", "A post.");
    let other = doc("other", Kind::Post, Status::Published, "Other", "A post.");
    repo.create(&queue).await.unwrap();
    repo.create(&other).await.unwrap();

    let changes = PgDocumentChanges::new(pool);
    let day_one = time::OffsetDateTime::now_utc() - Duration::days(2);
    let note = |text: &str| ChangeNote::parse(text).unwrap();
    let first = changes
        .add(queue.id, &note("Fixed line 8."), day_one, None, None)
        .await
        .unwrap();
    changes
        .add(
            queue.id,
            &note("Added a note."),
            day_one + Duration::days(1),
            None,
            None,
        )
        .await
        .unwrap();

    let listed = changes.list(queue.id).await.unwrap();
    let notes: Vec<&str> = listed.iter().map(|c| c.note.as_str()).collect();
    assert_eq!(notes, ["Added a note.", "Fixed line 8."]);

    let latest = changes.latest_by_document().await.unwrap();
    assert_eq!(
        latest.get(&queue.id).map(|at| at.date()),
        Some((day_one + Duration::days(1)).date())
    );
    assert_eq!(latest.get(&other.id), None);

    assert!(!changes.remove(other.id, first.id, None).await.unwrap());
    assert!(changes.remove(queue.id, first.id, None).await.unwrap());
    assert_eq!(changes.list(queue.id).await.unwrap().len(), 1);
}

#[tokio::test]
async fn demo_seed_runs_each_block_once_and_never_restores_deletions() {
    use genuine_dev::infra::{seed, seed_demo};

    let pool = fresh_database().await;
    seed::seed_missing(&pool).await.expect("content seed");
    seed_demo::seed_demo(&pool).await.expect("first demo seed");

    let count = |sql: &'static str| {
        let pool = pool.clone();
        async move {
            sqlx::query_scalar::<_, i64>(sql)
                .fetch_one(&pool)
                .await
                .unwrap()
        }
    };
    let likes = count("select count(*) from reactions where is_demo").await;
    assert_eq!(
        count("select count(*) from notifications where is_demo").await,
        7
    );
    assert!(likes > 0);
    assert!(count("select count(*) from page_views where is_demo").await > 0);
    assert_eq!(
        count("select count(*) from documents where slug = 'oauth-redirect-bugs' and status = 'scheduled'").await,
        1
    );

    assert_eq!(
        count("select count(*) from documents where slug = 'try-the-assistant-here' and status = 'draft' and origin = 'seed'").await,
        1
    );

    sqlx::query("delete from notifications")
        .execute(&pool)
        .await
        .unwrap();
    seed_demo::seed_demo(&pool).await.expect("second demo seed");

    assert_eq!(count("select count(*) from notifications").await, 0);
    assert_eq!(
        count("select count(*) from reactions where is_demo").await,
        likes
    );
}

#[tokio::test]
async fn reseeding_fills_a_missing_glyph_once() {
    use genuine_dev::infra::seed;

    let pool = fresh_database().await;
    seed::seed_missing(&pool).await.expect("first seed");
    let strip_glyph = || async {
        sqlx::query(
            "update documents set metadata = metadata - 'glyph' \
             where slug = 'what-skip-locked-actually-does'",
        )
        .execute(&pool)
        .await
        .unwrap();
    };
    let has_glyph = || async {
        sqlx::query_scalar::<_, bool>(
            "select metadata ? 'glyph' from documents where slug = 'what-skip-locked-actually-does'",
        )
        .fetch_one(&pool)
        .await
        .unwrap()
    };

    // A post that predates glyphs: never given one, so no ledger entry either.
    strip_glyph().await;
    sqlx::query("delete from seeded_items where key = 'glyph:what-skip-locked-actually-does'")
        .execute(&pool)
        .await
        .unwrap();
    seed::seed_missing(&pool).await.expect("backfill");
    assert!(has_glyph().await);

    // The owner removes it afterwards: it stays removed.
    strip_glyph().await;
    seed::seed_missing(&pool).await.expect("reseed");
    assert!(!has_glyph().await);
}

#[tokio::test]
async fn related_posts_lead_with_vector_neighbours_then_tag_matches_and_skip_non_posts() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    let tagged = |slug: &str, kind, status, tags: &[&str]| {
        let mut d = doc(slug, kind, status, slug, "");
        d.metadata = serde_json::json!({ "tags": tags });
        d
    };
    let source = tagged("source", Kind::Post, Status::Published, &["rust"]);
    let near = tagged("near", Kind::Post, Status::Published, &[]);
    let by_tag = tagged("by-tag", Kind::Post, Status::Published, &["rust"]);
    let draft = tagged("draft", Kind::Post, Status::Draft, &["rust"]);
    let til = tagged("til", Kind::Til, Status::Published, &["rust"]);
    for d in [&source, &near, &by_tag, &draft, &til] {
        repo.create(d).await.unwrap();
    }
    for (d, axis) in [(&source, 0), (&near, 0), (&draft, 0), (&til, 0)] {
        embeddings_repo::replace_embeddings(
            &pool,
            d.id,
            "current",
            vec![EmbeddingRow {
                chunk_text: "chunk".to_owned(),
                embedding: unit_vector(axis),
            }],
        )
        .await
        .unwrap();
    }

    let related = PgDocumentAdjacencyRepository::new(pool)
        .related_posts("source", 4)
        .await
        .unwrap();

    let slugs: Vec<&str> = related.iter().map(|r| r.slug.as_str()).collect();
    assert_eq!(slugs, ["near", "by-tag"]);
}

#[tokio::test]
async fn renaming_a_document_keeps_its_row_and_redirects_the_old_address() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    let original = doc("old-name", Kind::Post, Status::Published, "A post", "");
    repo.upsert(&original).await.unwrap();
    let redirects = PgRedirectRepository::new(pool.clone());

    let renamed = redirects
        .rename_document("old-name", "new-name")
        .await
        .unwrap();

    assert!(renamed);
    let moved = repo
        .get_by_slug(&Slug::parse("new-name").unwrap())
        .await
        .unwrap()
        .unwrap();
    assert_eq!(moved.id, original.id);
    assert!(
        repo.get_by_slug(&Slug::parse("old-name").unwrap())
            .await
            .unwrap()
            .is_none()
    );
    let rules = redirects.list().await.unwrap();
    assert_eq!(rules.len(), 1);
    assert_eq!(rules[0].rule.from_path, "/writing/old-name");
    assert_eq!(rules[0].rule.to_path, "/writing/new-name");
}

#[tokio::test]
async fn renaming_twice_keeps_one_hop_and_renaming_back_reclaims_the_address() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    repo.upsert(&doc("one", Kind::Post, Status::Published, "A post", ""))
        .await
        .unwrap();
    let redirects = PgRedirectRepository::new(pool.clone());

    redirects.rename_document("one", "two").await.unwrap();
    redirects.rename_document("two", "three").await.unwrap();
    let hops: Vec<_> = redirects
        .list()
        .await
        .unwrap()
        .into_iter()
        .map(|stored| (stored.rule.from_path, stored.rule.to_path))
        .collect();
    assert!(hops.contains(&("/writing/one".to_owned(), "/writing/three".to_owned())));
    assert!(hops.contains(&("/writing/two".to_owned(), "/writing/three".to_owned())));

    redirects.rename_document("three", "one").await.unwrap();
    assert!(
        redirects
            .list()
            .await
            .unwrap()
            .iter()
            .all(|stored| stored.rule.from_path != "/writing/one")
    );
}

#[tokio::test]
async fn renaming_onto_another_documents_slug_is_refused() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    repo.upsert(&doc("a", Kind::Post, Status::Published, "A", ""))
        .await
        .unwrap();
    repo.upsert(&doc("b", Kind::Post, Status::Published, "B", ""))
        .await
        .unwrap();

    let refused = PgRedirectRepository::new(pool)
        .rename_document("a", "b")
        .await;

    assert!(refused.is_err());
}

#[tokio::test]
async fn merging_tags_rewrites_every_document_and_keeps_the_old_spelling_as_an_alias() {
    let pool = fresh_database().await;
    let repo = PgContentRepository::new(pool.clone());
    let mut tagged = doc("tagged", Kind::Post, Status::Published, "Tagged", "");
    tagged.metadata = serde_json::json!({ "tags": ["Rustlang", "async"] });
    let mut both = doc("both", Kind::Post, Status::Draft, "Both", "");
    both.metadata = serde_json::json!({ "tags": ["rust", "rustlang"] });
    repo.upsert(&tagged).await.unwrap();
    repo.upsert(&both).await.unwrap();
    let tags = PgTagRepository::new(pool.clone());

    let changed = tags
        .rewrite(&["rustlang".to_owned()], Some("rust"), None)
        .await
        .unwrap()
        .changed;

    assert_eq!(changed, 2);
    let after = repo
        .get_by_slug(&Slug::parse("tagged").unwrap())
        .await
        .unwrap()
        .unwrap();
    assert_eq!(after.metadata["tags"], serde_json::json!(["rust", "async"]));
    let after_both = repo
        .get_by_slug(&Slug::parse("both").unwrap())
        .await
        .unwrap()
        .unwrap();
    assert_eq!(after_both.metadata["tags"], serde_json::json!(["rust"]));
    assert_eq!(
        tags.aliases().await.unwrap(),
        [("rustlang".to_owned(), "rust".to_owned())]
    );
}
