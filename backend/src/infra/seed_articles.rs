//! The long sample articles: two each on compilers, databases, performance, Rust, networking and
//! security, so lists, topics and the reader have full-length posts to show.
//!
//! Each body lives in its own file under `seed_posts/`. Like every sample post they are seeded
//! without a cover, so the site draws each one its own animation from its words.

use serde_json::json;
use sqlx::PgPool;
use time::{Duration, OffsetDateTime};

use render::MarkdownRenderer;

use crate::domain::Lifecycle;
use crate::error::AppError;
use crate::infra::repo::PgContentRepository;
use crate::infra::seed_demo::create_demo_post;

struct Article {
    slug: &'static str,
    title: &'static str,
    summary: &'static str,
    markdown: &'static str,
    topic: &'static str,
    tags: &'static [&'static str],
    glyph: &'static str,
    days_ago: i64,
}

const ARTICLES: [Article; 12] = [
    Article {
        slug: "building-ssa-form-by-hand",
        title: "Building SSA form by hand",
        summary: "From a branching function to dominance frontiers, phi placement and renaming, then back out again without losing a copy.",
        markdown: include_str!("seed_posts/ssa_form.md"),
        topic: "systems",
        tags: &["compilers"],
        glyph: "x3 = φ(x1, x2)",
        days_ago: 2,
    },
    Article {
        slug: "how-a-compiler-runs-out-of-registers",
        title: "What a compiler does when it runs out of registers",
        summary: "Liveness, interference graphs, spilling and coalescing, and why a JIT often picks linear scan instead.",
        markdown: include_str!("seed_posts/register_allocation.md"),
        topic: "systems",
        tags: &["compilers"],
        glyph: "v1 — v2\n|  ╲  |\nv3 — v4",
        days_ago: 24,
    },
    Article {
        slug: "postgres-mvcc-dead-tuples-and-vacuum",
        title: "Why Postgres needs vacuum",
        summary: "Row versions, snapshots and visibility, shown in real sessions: where dead tuples come from and what stops them being removed.",
        markdown: include_str!("seed_posts/postgres_mvcc.md"),
        topic: "systems",
        tags: &["databases", "postgres"],
        glyph: "xmin 741  xmax 742\nxmin 742  xmax 0",
        days_ago: 4,
    },
    Article {
        slug: "how-a-b-tree-survives-a-crash",
        title: "How a B-tree survives a crash",
        summary: "Page splits, torn writes, fsync and the write-ahead log, with a small log you can break and recover.",
        markdown: include_str!("seed_posts/btree_wal.md"),
        topic: "systems",
        tags: &["databases", "storage"],
        glyph: "log → fsync → page",
        days_ago: 33,
    },
    Article {
        slug: "cache-lines-and-false-sharing",
        title: "The same loop, many times slower",
        summary: "Cache lines, prefetching and false sharing, measured in Rust on an ordinary cloud machine.",
        markdown: include_str!("seed_posts/cache_lines.md"),
        topic: "systems",
        tags: &["performance", "rust"],
        glyph: "[64 bytes][64 bytes]\nstride 1 → 16",
        days_ago: 7,
    },
    Article {
        slug: "tail-latency-and-why-averages-mislead",
        title: "Tail latency: the average is the wrong number",
        summary: "Percentiles, fan-out, coordinated omission, queues and hedged requests, each checked with a small simulation.",
        markdown: include_str!("seed_posts/tail_latency.md"),
        topic: "systems",
        tags: &["performance"],
        glyph: "p50 12 ms\np99 480 ms",
        days_ago: 28,
    },
    Article {
        slug: "an-async-executor-from-scratch",
        title: "An async executor from scratch",
        summary: "Poll, wakers, a task queue and a timer, built with only the standard library.",
        markdown: include_str!("seed_posts/async_executor.md"),
        topic: "systems",
        tags: &["rust", "concurrency"],
        glyph: "poll → Pending\nwake → queue",
        days_ago: 11,
    },
    Article {
        slug: "what-the-borrow-checker-checks",
        title: "What the borrow checker actually checks",
        summary: "Loans, places and liveness, the case it still gets wrong, and the patterns that satisfy it.",
        markdown: include_str!("seed_posts/borrow_checker.md"),
        topic: "systems",
        tags: &["rust"],
        glyph: "let a = &mut v;\nv.len() // error?",
        days_ago: 37,
    },
    Article {
        slug: "tcp-congestion-control-from-slow-start-to-bbr",
        title: "TCP congestion control, from slow start to BBR",
        summary: "How a sender guesses a capacity nobody tells it, why full buffers hurt, and what CUBIC and BBR each listen to.",
        markdown: include_str!("seed_posts/tcp_congestion.md"),
        topic: "networking",
        tags: &["networking"],
        glyph: "cwnd 1 2 4 8\nloss → ×0.7",
        days_ago: 6,
    },
    Article {
        slug: "how-a-dns-lookup-really-works",
        title: "How a DNS lookup really works",
        summary: "From the stub resolver to the root and back, down to the bytes, and why a changed record can seem stuck.",
        markdown: include_str!("seed_posts/dns_lookup.md"),
        topic: "networking",
        tags: &["networking", "dns"],
        glyph: ". → com. → example.com.",
        days_ago: 21,
    },
    Article {
        slug: "storing-passwords-properly",
        title: "Storing passwords properly",
        summary: "Why fast hashes fail, how to choose Argon2id settings on your own hardware, and how to move an old table across.",
        markdown: include_str!("seed_posts/password_storage.md"),
        topic: "infosec",
        tags: &["security", "cryptography"],
        glyph: "$argon2id$v=19$m=19456,t=2",
        days_ago: 14,
    },
    Article {
        slug: "what-a-tls-1-3-handshake-proves",
        title: "What a TLS 1.3 handshake proves",
        summary: "Key exchange, certificates and the Finished message, what each one rules out, and what TLS leaves open.",
        markdown: include_str!("seed_posts/tls_handshake.md"),
        topic: "infosec",
        tags: &["security", "networking"],
        glyph: "ClientHello →\n← ServerHello {cert}",
        days_ago: 42,
    },
];

/// Publishes whichever of the articles this database has never had.
pub(crate) async fn seed_articles(pool: &PgPool) -> Result<(), AppError> {
    let repo = PgContentRepository::new(pool.clone());
    let renderer = MarkdownRenderer::new();
    let now = OffsetDateTime::now_utc();
    for article in &ARTICLES {
        create_demo_post(
            &repo,
            &renderer,
            article.slug,
            article.title,
            article.summary,
            article.markdown,
            json!({
                "glyph": article.glyph,
                "topic": article.topic,
                "tags": article.tags,
            }),
            Lifecycle::Published {
                at: now - Duration::days(article.days_ago),
            },
        )
        .await?;
    }
    Ok(())
}

/// Each article's slug and the text this build ships for it.
pub(crate) fn bodies() -> impl Iterator<Item = (&'static str, &'static str)> {
    ARTICLES
        .iter()
        .map(|article| (article.slug, article.markdown))
}

#[cfg(test)]
mod tests {
    use render::{NoLinkTargets, Renderer};

    use super::*;

    /// A stray `:::` or a misspelled directive would silently show as plain text on the published
    /// post, so the renderer's diagnostics must stay empty.
    #[test]
    fn every_article_renders_without_diagnostics() {
        for article in &ARTICLES {
            let rendered = MarkdownRenderer::new().render(article.markdown, &NoLinkTargets);

            assert!(
                rendered.diagnostics.is_empty(),
                "{}: {:?}",
                article.slug,
                rendered.diagnostics
            );
        }
    }
}
