//! Demo activity: the readers, drafts and alerts the redesign boards
//! show, so a site with no traffic yet still looks like the boards (ADR-067).
//!
//! Runs on every start, in production too, beside the content seed. Each block
//! is recorded in the `seeded_items` ledger under a `demo:` key and runs once,
//! ever: a start never adds a second copy, and nothing the owner deletes comes
//! back. Rows that land in tables real readers also fill carry `is_demo`.
//! Subscribers and AI spend are left out on purpose: a fake subscriber would be
//! emailed on the next publish, and fake spend would count against the real
//! monthly AI cap.

use std::future::Future;

use serde_json::json;
use sqlx::PgPool;
use time::{Duration, OffsetDateTime, Time, Weekday};
use uuid::Uuid;

use render::{MarkdownRenderer, NoLinkTargets, Renderer};

use crate::app::ports::ContentRepository;
use crate::domain::search::question_key;
use crate::domain::{Document, Kind, Lifecycle, ReviewAccess, ReviewComment, ReviewExpiry, Slug};
use crate::error::AppError;
use crate::infra::links::{SlugIndex, load_slug_index};
use crate::infra::repo::PgContentRepository;
use crate::infra::reviews::PgReviewLinks;
use crate::infra::seed::{already_seeded, record_seed_body, record_seeded, seed_body_replaces};
use crate::infra::seed_analytics;
use crate::infra::seed_articles;
use crate::infra::seed_control;

const LOCKFREE_SLUG: &str = "writing-a-lock-free-queue-from-scratch";
const DRAFT_SLUG: &str = "pacelc-in-practice";
const SCHEDULED_SLUG: &str = "oauth-redirect-bugs";
const AGENTIC_FLOW_SLUG: &str = "how-the-assistant-works";
const AGENTIC_FLOW_MD: &str = include_str!("seed_posts/agentic_flow.md");

/// The draft the assistant's first-run card opens for a safe first try. Sample content, so hiding the sample removes it.
pub const ASSISTANT_SAMPLE_SLUG: &str = "try-the-assistant-here";

/// The posts that show a multi-file `:::codebase` block: the standard runnable Rust one, a Python
/// package that runs, and a Go project that is only read. Each text lives in its own file.
const CODE_PROJECT_POSTS: [CodeProjectPost; 3] = [
    CodeProjectPost {
        slug: "a-ring-buffer-file-by-file",
        title: "A ring buffer in Rust, file by file",
        summary: "A queue that forgets its oldest entry, as a three-file project you can step through and run.",
        markdown: include_str!("seed_posts/ring_buffer.md"),
        topic: "systems",
        tags: &["rust", "data-structures"],
        glyph: "[1][2][3][4]\npush → drop 1",
        days_ago: 3,
    },
    CodeProjectPost {
        slug: "a-token-bucket-rate-limiter",
        title: "A token bucket rate limiter in Python",
        summary: "A burst, then a steady rate: the bucket, a clock you can move by hand, and a simulation to run.",
        markdown: include_str!("seed_posts/token_bucket.md"),
        topic: "networking",
        tags: &["python", "networking"],
        glyph: "tokens = min(cap,\n  tokens + earned)",
        days_ago: 5,
    },
    CodeProjectPost {
        slug: "a-key-value-store-with-a-log",
        title: "A key-value store that survives a restart",
        summary: "Write the change to a log, then to memory. Nine Go files read in the order they call each other.",
        markdown: include_str!("seed_posts/kv_log.md"),
        topic: "distributed",
        tags: &["go", "storage"],
        glyph: "set k v → log\nlog → replay → map",
        days_ago: 8,
    },
];

struct CodeProjectPost {
    slug: &'static str,
    title: &'static str,
    summary: &'static str,
    markdown: &'static str,
    topic: &'static str,
    tags: &'static [&'static str],
    glyph: &'static str,
    days_ago: i64,
}

/// Adds whichever demo blocks this database has never had.
pub async fn seed_demo(pool: &PgPool) -> Result<(), AppError> {
    once(pool, "demo:analytics", seed_analytics::seed(pool)).await?;
    once(pool, "demo:documents", seed_documents(pool)).await?;
    once(pool, "demo:review-link", seed_review_link(pool)).await?;
    once(pool, "demo:likes", seed_likes(pool)).await?;
    once(pool, "demo:revisions", seed_revisions(pool)).await?;
    once(
        pool,
        "demo:discover-questions",
        seed_discover_questions(pool),
    )
    .await?;
    once(pool, "demo:notifications", seed_notifications(pool)).await?;
    once(pool, "demo:change-notes", seed_change_notes(pool)).await?;
    once(pool, "demo:change-diff", seed_change_diff(pool)).await?;
    once(pool, "demo:change-diff-long", seed_long_change_diff(pool)).await?;
    once(pool, "demo:til", seed_til(pool)).await?;
    once(pool, "demo:runnable-til", seed_runnable_til(pool)).await?;
    once(pool, "demo:figure-til", seed_figure_til(pool)).await?;
    once(pool, "demo:agentic-flow-post", seed_agentic_flow_post(pool)).await?;
    once(
        pool,
        "demo:assistant-sample-draft",
        seed_assistant_sample_draft(pool),
    )
    .await?;
    once(
        pool,
        "demo:code-project-posts",
        seed_code_project_posts(pool),
    )
    .await?;
    once(pool, "demo:articles", seed_articles::seed_articles(pool)).await?;
    refresh_bodies(pool).await
}

/// Gives the long sample posts the text this build ships. Their blocks run once, so without this
/// a correction or a new drawing would never reach a site that already has them.
async fn refresh_bodies(pool: &PgPool) -> Result<(), AppError> {
    let repo = PgContentRepository::new(pool.clone());
    let renderer = MarkdownRenderer::new();
    let targets = load_slug_index(pool).await?;
    let code_projects = CODE_PROJECT_POSTS
        .iter()
        .map(|post| (post.slug, post.markdown));
    let bodies = seed_articles::bodies()
        .chain(code_projects)
        .chain([(AGENTIC_FLOW_SLUG, AGENTIC_FLOW_MD)]);
    for (slug, markdown) in bodies {
        refresh_body(&repo, &renderer, &targets, slug, markdown).await?;
    }
    Ok(())
}

/// Replaces the text of one sample post, and nothing else about it. A post the owner has written in,
/// taken over or deleted stays as they left it.
async fn refresh_body(
    repo: &PgContentRepository,
    renderer: &MarkdownRenderer,
    targets: &SlugIndex,
    slug: &str,
    markdown: &str,
) -> Result<(), AppError> {
    let slug = Slug::parse(slug).expect("demo slug is valid");
    let ledger_key = format!("document:{slug}");
    let Some(mut post) = repo.get_by_slug(&slug).await? else {
        return Ok(());
    };
    if seed_control::is_owned_by_owner(repo.pool(), slug.as_str()).await?
        || !seed_body_replaces(repo.pool(), &ledger_key, &post, markdown).await?
    {
        return Ok(());
    }
    let rendered = renderer.render(markdown, targets);
    post.body_markdown = markdown.to_owned();
    post.body_html = rendered.html;
    post.reading_min = rendered.reading_min;
    post.updated_at = OffsetDateTime::now_utc();
    repo.upsert(&post).await?;
    seed_control::mark_document_as_seed(repo.pool(), slug.as_str()).await?;
    record_seeded(repo.pool(), &ledger_key).await?;
    record_seed_body(repo.pool(), &ledger_key, markdown).await
}

async fn once(
    pool: &PgPool,
    key: &str,
    block: impl Future<Output = Result<(), AppError>>,
) -> Result<(), AppError> {
    if already_seeded(pool, key).await? {
        return Ok(());
    }
    block.await?;
    record_seeded(pool, key).await?;
    tracing::info!("seeded {key}");
    Ok(())
}

/// The id of a seed document, or `None` when the owner has removed it, in
/// which case the block that hangs off it is skipped rather than failing.
async fn document_id(pool: &PgPool, slug: &str) -> Result<Option<Uuid>, AppError> {
    Ok(
        sqlx::query_scalar("select id from documents where slug = $1")
            .bind(slug)
            .fetch_optional(pool)
            .await?,
    )
}

/// A draft and a scheduled post, so the Library, Calendar and review-link
/// screens have something in each state. The scheduled post never emails
/// subscribers when the scheduler publishes it.
async fn seed_documents(pool: &PgPool) -> Result<(), AppError> {
    let repo = PgContentRepository::new(pool.clone());
    let renderer = MarkdownRenderer::new();
    let now = OffsetDateTime::now_utc();
    create_demo_post(
        &repo,
        &renderer,
        DRAFT_SLUG,
        "PACELC in practice",
        "What real databases choose when there is no partition, which is almost always.",
        PACELC_MD,
        json!({ "glyph": "P → A | C\nE → L | C", "topic": "distributed", "tags": ["distributed-systems"] }),
        Lifecycle::Draft,
    )
    .await?;
    create_demo_post(
        &repo,
        &renderer,
        SCHEDULED_SLUG,
        "OAuth redirect bugs",
        "Three ways a redirect_uri check goes wrong, and the one rule that prevents all of them.",
        OAUTH_MD,
        json!({ "glyph": "redirect_uri=\nhttps://app.example.com.evil", "topic": "infosec", "tags": ["security", "bug-bounty"], "notify": false }),
        Lifecycle::Scheduled {
            at: next_weekday_at(now, Weekday::Thursday, 10),
        },
    )
    .await
}

/// A draft that maps how the assistant is built today, drawn with the diagram
/// blocks, so the owner can review the architecture in the Library before it is
/// published. The text lives in its own file because the diagrams are long.
async fn seed_agentic_flow_post(pool: &PgPool) -> Result<(), AppError> {
    let repo = PgContentRepository::new(pool.clone());
    create_demo_post(
        &repo,
        &MarkdownRenderer::new(),
        AGENTIC_FLOW_SLUG,
        "How the assistant works, as built today",
        "The layers, one request followed through them, and the states of a run, checked against the code.",
        AGENTIC_FLOW_MD,
        json!({ "glyph": "ask → plan\ntool → answer", "topic": "ai", "tags": ["ai", "architecture"] }),
        Lifecycle::Draft,
    )
    .await
}

/// A short draft with loose prose, so the first request to the assistant is made on a copy and never on a real post.
async fn seed_assistant_sample_draft(pool: &PgPool) -> Result<(), AppError> {
    let repo = PgContentRepository::new(pool.clone());
    create_demo_post(
        &repo,
        &MarkdownRenderer::new(),
        ASSISTANT_SAMPLE_SLUG,
        "Try the assistant here",
        "A practice draft: ask for a rewrite, accept it, and undo it.",
        include_str!("seed_posts/assistant_sample.md"),
        json!({ "glyph": "ask → propose\naccept → undo", "tags": ["sample"] }),
        Lifecycle::Draft,
    )
    .await
}

/// Published posts built around a `:::codebase` block, so the code viewer has multi-file projects
/// to open in the reader and the editor.
async fn seed_code_project_posts(pool: &PgPool) -> Result<(), AppError> {
    let repo = PgContentRepository::new(pool.clone());
    let renderer = MarkdownRenderer::new();
    let now = OffsetDateTime::now_utc();
    for post in &CODE_PROJECT_POSTS {
        create_demo_post(
            &repo,
            &renderer,
            post.slug,
            post.title,
            post.summary,
            post.markdown,
            json!({ "glyph": post.glyph, "topic": post.topic, "tags": post.tags }),
            Lifecycle::Published {
                at: now - Duration::days(post.days_ago),
            },
        )
        .await?;
    }
    Ok(())
}

#[allow(clippy::too_many_arguments)]
pub(crate) async fn create_demo_post(
    repo: &PgContentRepository,
    renderer: &MarkdownRenderer,
    slug: &str,
    title: &str,
    summary: &str,
    markdown: &str,
    metadata: serde_json::Value,
    lifecycle: Lifecycle,
) -> Result<(), AppError> {
    let slug = Slug::parse(slug).expect("demo slug is valid");
    let ledger_key = format!("document:{slug}");
    if repo.get_by_slug(&slug).await?.is_some() || already_seeded(repo.pool(), &ledger_key).await? {
        return Ok(());
    }
    let rendered = renderer.render(markdown, &NoLinkTargets);
    repo.create(&Document {
        id: Uuid::now_v7(),
        slug: slug.as_str().to_owned(),
        kind: Kind::Post,
        title: title.to_owned(),
        summary: Some(summary.to_owned()),
        body_markdown: markdown.to_owned(),
        body_html: rendered.html,
        reading_min: rendered.reading_min,
        lifecycle,
        cover_image: None,
        series: None,
        metadata,
        updated_at: OffsetDateTime::now_utc(),
    })
    .await?;
    seed_control::mark_document_as_seed(repo.pool(), slug.as_str()).await?;
    record_seeded(repo.pool(), &ledger_key).await?;
    record_seed_body(repo.pool(), &ledger_key, markdown).await
}

/// The first slot on `weekday` at `hour`:00 UTC at least three days out, so a
/// fresh deploy always shows it as upcoming.
fn next_weekday_at(now: OffsetDateTime, weekday: Weekday, hour: u8) -> OffsetDateTime {
    let mut day = now.date() + Duration::days(3);
    while day.weekday() != weekday {
        day = day.next_day().expect("date in range");
    }
    let at = Time::from_hms(hour, 0, 0).expect("valid hour");
    day.with_time(at).assume_utc()
}

/// A reviewer's comment and the owner's reply on the draft, for Author tools.
async fn seed_review_link(pool: &PgPool) -> Result<(), AppError> {
    let Some(draft_id) = document_id(pool, DRAFT_SLUG).await? else {
        return Ok(());
    };
    let links = PgReviewLinks::new(pool.clone());
    let link = links
        .create(
            draft_id,
            ReviewAccess::Comment,
            ReviewExpiry::ThirtyDays,
            OffsetDateTime::now_utc(),
            None,
        )
        .await?;
    let thread = [
        (
            "Maya",
            "Spanner sits on the PC/EC side",
            "Worth a sentence on why Spanner pays the latency on every write: TrueTime's commit wait is the EC price made visible.",
            false,
        ),
        (
            "Genuine",
            "Spanner sits on the PC/EC side",
            "Good point. Adding it under the table, with the commit-wait numbers.",
            true,
        ),
    ];
    for (author, anchor, body, from_owner) in thread {
        let comment = ReviewComment::new(author, anchor, body)?;
        links
            .add_comment(link.id, &comment, from_owner, None, None)
            .await?;
    }
    Ok(())
}

async fn seed_likes(pool: &PgPool) -> Result<(), AppError> {
    let likes = [
        (LOCKFREE_SLUG, 42),
        ("raft-leader-election-walkthrough", 31),
        ("ssrf-to-internal-dashboards", 27),
        ("what-skip-locked-actually-does", 18),
        ("memory-ordering-in-practice", 12),
    ];
    for (slug, count) in likes {
        let Some(post_id) = document_id(pool, slug).await? else {
            continue;
        };
        sqlx::query(
            "insert into reactions (document_id, kind, reactor, is_demo) \
             select $1, 'like', 'demo-' || n, true from generate_series(1, $2) as n",
        )
        .bind(post_id)
        .bind(count)
        .execute(pool)
        .await?;
    }
    Ok(())
}

/// Earlier versions of the lock-free post, for the editor's History panel.
async fn seed_revisions(pool: &PgPool) -> Result<(), AppError> {
    let Some(post_id) = document_id(pool, LOCKFREE_SLUG).await? else {
        return Ok(());
    };
    let now = OffsetDateTime::now_utc();
    let versions = [
        ("A lock-free queue in Rust", "draft", Duration::days(6)),
        ("Writing a lock-free queue", "draft", Duration::days(4)),
        (
            "Writing a lock-free queue from scratch",
            "published",
            Duration::days(2),
        ),
    ];
    for (title, status, age) in versions {
        sqlx::query(
            "insert into document_revisions \
               (id, document_id, title, summary, body_markdown, cover_image, status, metadata, created_at) \
             select $1, id, $2, summary, body_markdown, cover_image, $3, metadata, $4 \
             from documents where id = $5",
        )
        .bind(Uuid::now_v7())
        .bind(title)
        .bind(status)
        .bind(now - age)
        .bind(post_id)
        .execute(pool)
        .await?;
    }
    Ok(())
}

/// Questions asked on three different days each, so Discover's "Others asked"
/// (shown from two visitor-days) lists them.
async fn seed_discover_questions(pool: &PgPool) -> Result<(), AppError> {
    let questions = [
        (
            "when is Relaxed ordering safe",
            "memory-ordering-in-practice",
        ),
        (
            "queue in postgres without redis",
            "what-skip-locked-actually-does",
        ),
        (
            "raft vs paxos in practice",
            "raft-leader-election-walkthrough",
        ),
    ];
    let now = OffsetDateTime::now_utc();
    for (index, (question, nearest)) in questions.into_iter().enumerate() {
        let Some(key) = question_key(question) else {
            continue;
        };
        if document_id(pool, nearest).await?.is_none() {
            continue;
        }
        for days_ago in 1..=3 {
            let asked_at = now - Duration::days(days_ago);
            sqlx::query(
                "insert into discover_question_asks \
                   (question_key, question, nearest_slug, visitor_hash, asked_on, asked_at, is_demo) \
                 values ($1, $2, $3, $4, $5, $6, true) on conflict do nothing",
            )
            .bind(&key)
            .bind(question)
            .bind(nearest)
            .bind(format!("demo-q{index}-{days_ago}"))
            .bind(asked_at.date())
            .bind(asked_at)
            .execute(pool)
            .await?;
        }
    }
    Ok(())
}

/// What the Notifications board shows: four that need the owner, three read.
async fn seed_notifications(pool: &PgPool) -> Result<(), AppError> {
    let now = OffsetDateTime::now_utc();
    let lockfree_href = format!("/writing/{LOCKFREE_SLUG}");
    let review_href = format!("/admin/tools?doc={DRAFT_SLUG}");
    let notifications = [
        DemoNotification {
            kind: "comment",
            title: "3 new comments on \"Writing a lock-free queue from scratch\"",
            body: "Discussion on the post",
            href: Some(&lockfree_href),
            slug: Some(LOCKFREE_SLUG),
            age: Duration::hours(2),
            read: false,
        },
        DemoNotification {
            kind: "review_comment",
            title: "Maya left a comment on your review link",
            body: "\"PACELC in practice\"",
            href: Some(&review_href),
            slug: Some(DRAFT_SLUG),
            age: Duration::hours(5),
            read: false,
        },
        DemoNotification {
            kind: "reindex_failed",
            title: "Reindex stopped at 41 of 57 pages",
            body: "Embedding provider rate limit · retry from AI settings",
            href: Some("/admin/settings/ai"),
            slug: None,
            age: Duration::minutes(40),
            read: false,
        },
        DemoNotification {
            kind: "scheduled",
            title: "\"OAuth redirect bugs\" is scheduled for Thursday 10:00",
            body: "checks pass · subscribers will not be emailed",
            href: Some("/admin/calendar"),
            slug: Some(SCHEDULED_SLUG),
            age: Duration::hours(1),
            read: false,
        },
        DemoNotification {
            kind: "published",
            title: "\"Writing a lock-free queue from scratch\" published",
            body: "Discussion opened",
            href: Some(&lockfree_href),
            slug: Some(LOCKFREE_SLUG),
            age: Duration::days(2),
            read: true,
        },
        DemoNotification {
            kind: "newsletter_sent",
            title: "Newsletter #24 sent",
            body: "61% opened",
            href: Some("/admin/analytics"),
            slug: None,
            age: Duration::days(4),
            read: true,
        },
        DemoNotification {
            kind: "backup",
            title: "Backup took 4 min, longer than usual",
            body: "41 MB · still fine",
            href: None,
            slug: None,
            age: Duration::days(5),
            read: true,
        },
    ];
    for notification in notifications {
        let created_at = now - notification.age;
        sqlx::query(
            "insert into notifications \
               (id, kind, title, body, href, document_slug, read_at, created_at, is_demo) \
             values ($1, $2, $3, $4, $5, $6, $7, $8, true)",
        )
        .bind(Uuid::now_v7())
        .bind(notification.kind)
        .bind(notification.title)
        .bind(notification.body)
        .bind(notification.href)
        .bind(notification.slug)
        .bind(notification.read.then(|| created_at + Duration::hours(1)))
        .bind(created_at)
        .execute(pool)
        .await?;
    }
    Ok(())
}

struct DemoNotification<'a> {
    kind: &'a str,
    title: &'a str,
    body: &'a str,
    href: Option<&'a str>,
    slug: Option<&'a str>,
    age: Duration,
    read: bool,
}

const PACELC_MD: &str = r#"CAP gets the attention, but it only describes the rare minutes a network is
partitioned. PACELC adds the part that matters the rest of the time: **else**, when
the network is fine, does the system favour **latency** or **consistency**?

## The trade-off on every request

A replicated write has to reach more than one machine before it is safe. Waiting for
a quorum costs a round trip to the slowest replica in it; answering after the local
write is fast, and a read on another replica may not see it yet. That choice is made
on every request, not only during an outage.

| System | Partition | Else | What it means day to day |
|---|---|---|---|
| Spanner | C | C | every commit waits out clock uncertainty |
| DynamoDB (default) | A | L | reads can be stale for a moment |
| Cassandra (`ONE`) | A | L | tunable per query, latency by default |
| Postgres + sync replica | C | C | a commit waits for the standby |

## Reading a system's choice from its knobs

Most systems let you move along the axis per query. Cassandra's consistency level,
DynamoDB's `ConsistentRead`, Postgres's `synchronous_commit`: each is the same
question asked again. The useful habit is to name, for each read path, whether a
stale answer is acceptable, and pick the cheapest setting that keeps it correct.

## Still to write

- Measured p99 for quorum versus local reads on a three-node cluster.
- Where follower reads with bounded staleness fit.
"#;

const OAUTH_MD: &str = r#"Most account-takeover reports against OAuth logins are not about the protocol.
They are about one string comparison: does this `redirect_uri` belong to the client?

## Prefix matching

A check that the URI *starts with* `https://app.example.com` also accepts
`https://app.example.com.attacker.net/callback`. The authorization code is then
delivered to the attacker's host, which trades it for a session.

## Path traversal in an allowed host

Matching the host but not the path lets `https://app.example.com/callback/../open-redirect?to=…`
through. If any page on the allowed host redirects onward, the code leaks in the
`Referer` or the next URL.

## Parser disagreement

The server validates the URI with one parser and the browser follows it with another.
Backslashes, `@` in the authority, and percent-encoded dots are where they disagree:
`https://app.example.com\@attacker.net` is one host to a lax validator and a different
one to the browser.

## The rule that prevents all three

Register exact redirect URIs and compare them **byte for byte**, after no
normalisation at all. Anything looser is a parser you now have to defend.
"#;

/// Two "what changed" notes on the lock-free post, the newer one with a kept diff, so the post's
/// change list, "Show changes" and the public changelog have something to show.
async fn seed_change_notes(pool: &PgPool) -> Result<(), AppError> {
    let Some(post_id) = document_id(pool, LOCKFREE_SLUG).await? else {
        return Ok(());
    };
    let now = OffsetDateTime::now_utc();
    let before = insert_pinned_revision(
        pool,
        post_id,
        now - Duration::days(3),
        Some(("Release", "Relaxed")),
    )
    .await?;
    let after = insert_pinned_revision(pool, post_id, now - Duration::days(2), None).await?;
    let notes = [
        (
            now - Duration::days(2),
            "Fixed the ordering on line 8: ~~Relaxed~~ ++Release++.",
            Some((before, after)),
        ),
        (
            now - Duration::days(1),
            "Added a note on `compare_exchange_weak` in the retry loop.",
            None,
        ),
    ];
    for (at, note, revisions) in notes {
        sqlx::query(
            "insert into document_changes (id, document_id, noted_on, note, created_at, revision_id, base_revision_id) \
             values ($1, $2, $3, $4, $5, $6, $7)",
        )
        .bind(Uuid::now_v7())
        .bind(post_id)
        .bind(at.date())
        .bind(note)
        .bind(at)
        .bind(revisions.map(|(_, revision)| revision))
        .bind(revisions.map(|(base, _)| base))
        .execute(pool)
        .await?;
    }
    Ok(())
}

/// A copy of the post's current text as a kept revision; `swap` replaces one word, so two copies differ.
async fn insert_pinned_revision(
    pool: &PgPool,
    post_id: Uuid,
    at: OffsetDateTime,
    swap: Option<(&str, &str)>,
) -> Result<Uuid, AppError> {
    let id = Uuid::now_v7();
    let (from, to) = swap.unwrap_or(("", ""));
    sqlx::query(
        "insert into document_revisions \
           (id, document_id, title, summary, body_markdown, cover_image, status, metadata, created_at, pinned) \
         select $1, id, title, summary, \
                case when $3 = '' then body_markdown else replace(body_markdown, $3, $4) end, \
                cover_image, 'published', metadata, $2, true \
         from documents where id = $5",
    )
    .bind(id)
    .bind(at)
    .bind(from)
    .bind(to)
    .bind(post_id)
    .execute(pool)
    .await?;
    Ok(id)
}

/// A change note whose two kept versions really differ, so "Show changes" has a paragraph to draw.
/// (`demo:change-notes` swaps text the post never contained, so its versions compare equal.)
async fn seed_change_diff(pool: &PgPool) -> Result<(), AppError> {
    let Some(post_id) = document_id(pool, LOCKFREE_SLUG).await? else {
        return Ok(());
    };
    let now = OffsetDateTime::now_utc();
    let before = insert_pinned_revision(
        pool,
        post_id,
        now - Duration::hours(2),
        Some(("generation counter", "generation count")),
    )
    .await?;
    let after = insert_pinned_revision(pool, post_id, now - Duration::hours(1), None).await?;
    sqlx::query(
        "insert into document_changes (id, document_id, noted_on, note, created_at, revision_id, base_revision_id) \
         values ($1, $2, $3, $4, $5, $6, $7)",
    )
    .bind(Uuid::now_v7())
    .bind(post_id)
    .bind(now.date())
    .bind("Named the tag: ~~generation count~~ ++generation counter++.")
    .bind(now - Duration::hours(1))
    .bind(after)
    .bind(before)
    .execute(pool)
    .await?;
    Ok(())
}

/// More changed paragraphs than the change view shows, plus one paragraph added since, so it draws its
/// "more changed than shown" line and an added hunk as well as changed ones.
async fn seed_long_change_diff(pool: &PgPool) -> Result<(), AppError> {
    // The added paragraph leads, apart from the rewritten ones by an unchanged anchor, because the view keeps
    // only the first hunks and pairs a run's paragraphs in order (an extra one would come last in the run).
    let paragraphs = [
        "Added at the start.".to_owned(),
        "Unchanged anchor.".to_owned(),
    ]
    .into_iter()
    .chain((1..=45).map(|n| format!("Paragraph {n}.")))
    .collect::<Vec<_>>()
    .join("\n\n");
    insert_til(
        pool,
        "forty-five-edited-paragraphs",
        "Forty-five edited paragraphs",
        "A note whose change view is longer than it shows",
        &paragraphs,
        4,
    )
    .await?;
    let Some(post_id) = document_id(pool, "forty-five-edited-paragraphs").await? else {
        return Ok(());
    };
    let now = OffsetDateTime::now_utc();
    let before = insert_pinned_revision(
        pool,
        post_id,
        now - Duration::hours(2),
        Some(("Paragraph", "Para")),
    )
    .await?;
    sqlx::query("update document_revisions set body_markdown = replace(body_markdown, 'Added at the start.' || chr(10) || chr(10), '') where id = $1")
        .bind(before)
        .execute(pool)
        .await?;
    let after = insert_pinned_revision(pool, post_id, now - Duration::hours(1), None).await?;
    sqlx::query(
        "insert into document_changes (id, document_id, noted_on, note, created_at, revision_id, base_revision_id) \
         values ($1, $2, $3, $4, $5, $6, $7)",
    )
    .bind(Uuid::now_v7())
    .bind(post_id)
    .bind(now.date())
    .bind("Spelled out every paragraph label.")
    .bind(now - Duration::hours(1))
    .bind(after)
    .bind(before)
    .execute(pool)
    .await?;
    Ok(())
}

/// A short note for the TIL feed (Extras board).
async fn seed_til(pool: &PgPool) -> Result<(), AppError> {
    insert_til(
        pool,
        "cargo-nextest-retries-flaky-tests",
        "cargo nextest retries flaky tests",
        "--retries 2",
        "`cargo nextest run --retries 2` reruns a failing test before it reports a failure, and marks it flaky when it passes the second time.",
        3,
    )
    .await
}

/// A note with a runnable block, the Extras board's "Run Rust snippets in place".
async fn seed_runnable_til(pool: &PgPool) -> Result<(), AppError> {
    insert_til(
        pool,
        "run-rust-snippets-in-place",
        "Run Rust snippets in place",
        "Readers can edit and re-run",
        "A runnable block has a Run button:\n\n```rust run=\"true\"\nlet a = std::sync::atomic::AtomicUsize::new(0);\na.fetch_add(1, std::sync::atomic::Ordering::Relaxed);\nprintln!(\"{}\", a.load(std::sync::atomic::Ordering::Relaxed));\n```",
        5,
    )
    .await
}

/// A note with pictures, so the reader's image viewer has something to open.
async fn seed_figure_til(pool: &PgPool) -> Result<(), AppError> {
    insert_til(
        pool,
        "reading-a-queue-diagram",
        "Reading a queue diagram",
        "Two pictures to open in the viewer",
        "Head and tail are the two ends of the queue.\n\n![Head and tail of the queue](/icons/icon-512.png)\n\nA second picture follows.\n\n![The same queue after a pop](/icons/icon-192.png)",
        6,
    )
    .await
}

async fn insert_til(
    pool: &PgPool,
    slug: &str,
    title: &str,
    summary: &str,
    markdown: &str,
    days_ago: i64,
) -> Result<(), AppError> {
    let repo = PgContentRepository::new(pool.clone());
    let slug = Slug::parse(slug).expect("demo slug is valid");
    if repo.get_by_slug(&slug).await?.is_some() {
        return Ok(());
    }
    let rendered = MarkdownRenderer::new().render(markdown, &NoLinkTargets);
    repo.create(&Document {
        id: Uuid::now_v7(),
        slug: slug.as_str().to_owned(),
        kind: Kind::Til,
        title: title.to_owned(),
        summary: Some(summary.to_owned()),
        body_markdown: markdown.to_owned(),
        body_html: rendered.html,
        reading_min: rendered.reading_min,
        lifecycle: Lifecycle::Published {
            at: OffsetDateTime::now_utc() - Duration::days(days_ago),
        },
        cover_image: None,
        series: None,
        metadata: json!({ "topic": "systems", "tags": ["rust"] }),
        updated_at: OffsetDateTime::now_utc(),
    })
    .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The post is long hand-drawn SVG inside directives; a stray `:::` or an unclosed step would silently turn a
    /// diagram into plain text, so the renderer's diagnostics must stay empty.
    #[test]
    fn the_agentic_flow_post_renders_its_diagrams_without_diagnostics() {
        let rendered = MarkdownRenderer::new().render(AGENTIC_FLOW_MD, &NoLinkTargets);

        assert!(
            rendered.diagnostics.is_empty(),
            "{:?}",
            rendered.diagnostics
        );
        assert_eq!(rendered.html.matches(r#"class="diagram-wrap""#).count(), 2);
        assert_eq!(rendered.html.matches("data-count=\"7\"").count(), 1);
    }

    /// A step that names a missing file, or lines past the end of one, is reported by the renderer and
    /// then silently dropped from the walkthrough, so a typo in a seed post would only show on screen.
    #[test]
    fn the_code_project_posts_render_without_diagnostics() {
        for post in &CODE_PROJECT_POSTS {
            let rendered = MarkdownRenderer::new().render(post.markdown, &NoLinkTargets);

            assert!(
                rendered.diagnostics.is_empty(),
                "{}: {:?}",
                post.slug,
                rendered.diagnostics
            );
            assert_eq!(
                rendered.html.matches(r#"class="cp""#).count(),
                1,
                "{}",
                post.slug
            );
        }
    }
}
