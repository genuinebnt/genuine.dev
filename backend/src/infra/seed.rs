//! Seed: inserts rich sample content rendered through the real pipeline.
//! Demonstrates every custom directive so the site has styled content to show
//! before the admin editor is used. The backend runs it on every start, dev and
//! production alike (ADR-065): it only ever adds what is missing, and the
//! `seeded_items` ledger keeps it from bringing back anything the owner deleted.

use serde_json::json;
use sqlx::PgPool;
use time::{Duration, OffsetDateTime};
use uuid::Uuid;

use render::{NoLinkTargets, Renderer};

use crate::app::ports::{ContentRepository, DocumentIndexRepository};
use crate::domain::{
    Arrow, BoxTone, DiagramToken, Document, Kind, Lifecycle, Series, SeriesOutcome, SeriesStatus,
    Slug,
};
use crate::error::AppError;
use crate::infra::document_index::PgDocumentIndexRepository;
use crate::infra::links::load_slug_index;
use crate::infra::repo::{PgContentRepository, label_series_parts, set_series_parts};
use crate::infra::seed_control;
use crate::infra::series::{PartVisibility, PgSeriesRepository};
use render::MarkdownRenderer;

pub async fn seed_if_empty(pool: &PgPool) -> Result<(), AppError> {
    let repo = PgContentRepository::new(pool.clone());
    if repo.count().await? > 0 {
        return Ok(());
    }
    run_seed(pool, SeedMode::Create).await
}

/// Inserts any seed document whose slug is not already in the database.
pub async fn seed_missing(pool: &PgPool) -> Result<(), AppError> {
    run_seed(pool, SeedMode::SkipExisting).await
}

/// Re-renders and upserts every seed document (dev refresh after seed content changes).
pub async fn seed_refresh(pool: &PgPool) -> Result<(), AppError> {
    run_seed(pool, SeedMode::Upsert).await
}

/// Seeds only the "home" page — for sites that want the landing
/// experience populated without the demo posts/wiki entries alongside it.
pub async fn seed_landing_page(pool: &PgPool) -> Result<(), AppError> {
    let repo = PgContentRepository::new(pool.clone());
    let renderer = MarkdownRenderer::new();
    insert(
        &repo,
        &renderer,
        false,
        true,
        Kind::Page,
        "home",
        "Home",
        None,
        HOME_MD,
        json!({}),
        0,
    )
    .await
}

/// Seeds three separate multi-chapter wiki books, each with a root landing
/// chapter (`slug === book`) plus several ordered children — for populating
/// the wiki section without the demo posts/pages `--content` brings.
pub async fn seed_wiki(pool: &PgPool) -> Result<(), AppError> {
    let repo = PgContentRepository::new(pool.clone());
    let renderer = MarkdownRenderer::new();
    seed_wiki_chapters(&repo, &renderer, false, true).await
}

/// The 15-chapter body shared by [`seed_wiki`] (standalone `--wiki` seeding) and
/// `run_seed`'s own Wiki section (`--content`/default seeding) — one definition
/// instead of the two duplicated, driftable copies an earlier version had.
async fn seed_wiki_chapters(
    repo: &PgContentRepository,
    renderer: &MarkdownRenderer,
    skip_existing: bool,
    upsert: bool,
) -> Result<(), AppError> {
    // ── Book 1: Rust interview prep ────────────────────────────────────────
    const RUST_BOOK: &str = "rust-interview-prep";
    insert(
        repo,
        renderer,
        skip_existing,
        upsert,
        Kind::Wiki,
        RUST_BOOK,
        "Rust interview prep",
        Some("Ownership, traits, concurrency, and the questions that actually come up."),
        RUST_PREP_INTRO_MD,
        json!({ "topic": "systems", "tags": ["rust", "interview"],
            "wiki": { "book": RUST_BOOK, "parent": null, "order": 0 } }),
        0,
    )
    .await?;
    insert(
        repo, renderer, skip_existing, upsert, Kind::Wiki, "ownership-borrowing-and-lifetimes",
        "Ownership, borrowing, and lifetimes",
        Some("The question every Rust interview opens with, and the three sub-questions that actually answer it."),
        RUST_PREP_OWNERSHIP_MD,
        json!({ "topic": "systems", "tags": ["rust", "interview"],
            "wiki": { "book": RUST_BOOK, "parent": RUST_BOOK, "order": 1 } }),
        0,
    ).await?;
    insert(
        repo,
        renderer,
        skip_existing,
        upsert,
        Kind::Wiki,
        "traits-generics-and-trait-objects",
        "Traits, generics, and trait objects",
        Some("Static dispatch vs. dynamic dispatch, and why `dyn` costs you something concrete."),
        RUST_PREP_TRAITS_MD,
        json!({ "topic": "systems", "tags": ["rust", "interview"],
            "wiki": { "book": RUST_BOOK, "parent": RUST_BOOK, "order": 2 } }),
        0,
    )
    .await?;
    insert(
        repo, renderer, skip_existing, upsert, Kind::Wiki, "concurrency-send-sync-and-async",
        "Concurrency: Send, Sync, and async/await",
        Some("Two marker traits that make data races a compile error, and what async actually desugars to."),
        RUST_PREP_CONCURRENCY_MD,
        json!({ "topic": "systems", "tags": ["rust", "interview"],
            "wiki": { "book": RUST_BOOK, "parent": RUST_BOOK, "order": 3 } }),
        0,
    ).await?;
    insert(
        repo, renderer, skip_existing, upsert, Kind::Wiki, "common-interview-questions",
        "Common interview questions, answered",
        Some("The dozen questions that show up across most Rust interviews, with the answer an interviewer actually wants."),
        RUST_PREP_QUESTIONS_MD,
        json!({ "topic": "systems", "tags": ["rust", "interview"],
            "wiki": { "book": RUST_BOOK, "parent": RUST_BOOK, "order": 4 } }),
        0,
    ).await?;

    // ── Book 2: Pentesting ──────────────────────────────────────────────────
    const PENTEST_BOOK: &str = "web-pentesting-notes";
    insert(
        repo, renderer, skip_existing, upsert, Kind::Wiki, PENTEST_BOOK,
        "Web pentesting notes",
        Some("Recon, the vulnerability classes that actually pay, privilege escalation, and reports that get read."),
        PENTEST_INTRO_MD,
        json!({ "topic": "infosec", "tags": ["security", "pentesting"],
            "wiki": { "book": PENTEST_BOOK, "parent": null, "order": 0 } }),
        0,
    ).await?;
    insert(
        repo, renderer, skip_existing, upsert, Kind::Wiki, "recon-and-enumeration",
        "Recon and enumeration",
        Some("Most of a real engagement is here — the exploit is often the fast part once recon is thorough."),
        PENTEST_RECON_MD,
        json!({ "topic": "infosec", "tags": ["security", "pentesting"],
            "wiki": { "book": PENTEST_BOOK, "parent": PENTEST_BOOK, "order": 1 } }),
        0,
    ).await?;
    insert(
        repo, renderer, skip_existing, upsert, Kind::Wiki, "common-web-vulnerability-classes",
        "Common web vulnerability classes",
        Some("SSRF, IDOR, SQL injection, and XSS — what each one actually is underneath the acronym."),
        PENTEST_VULN_CLASSES_MD,
        json!({ "topic": "infosec", "tags": ["security", "pentesting", "web"],
            "wiki": { "book": PENTEST_BOOK, "parent": PENTEST_BOOK, "order": 2 } }),
        0,
    ).await?;
    insert(
        repo,
        renderer,
        skip_existing,
        upsert,
        Kind::Wiki,
        "privilege-escalation-basics",
        "Privilege escalation basics",
        Some(
            "Getting a shell is rarely the goal — it's the checkpoint before the actual objective.",
        ),
        PENTEST_PRIVESC_MD,
        json!({ "topic": "infosec", "tags": ["security", "pentesting"],
            "wiki": { "book": PENTEST_BOOK, "parent": PENTEST_BOOK, "order": 3 } }),
        0,
    )
    .await?;
    insert(
        repo, renderer, skip_existing, upsert, Kind::Wiki, "writing-a-report-that-gets-read",
        "Writing a report that gets read",
        Some("An unreproducible finding is a wasted finding, no matter how severe the bug actually is."),
        PENTEST_REPORTING_MD,
        json!({ "topic": "infosec", "tags": ["security", "pentesting"],
            "wiki": { "book": PENTEST_BOOK, "parent": PENTEST_BOOK, "order": 4 } }),
        0,
    ).await?;

    // ── Book 3: Distributed systems ─────────────────────────────────────────
    const DIST_BOOK: &str = "distributed-systems-primer";
    insert(
        repo, renderer, skip_existing, upsert, Kind::Wiki, DIST_BOOK,
        "Distributed systems primer",
        Some("CAP, consensus, partitioning, and replication — the four ideas everything else builds on."),
        DIST_INTRO_MD,
        json!({ "topic": "distributed", "tags": ["distributed-systems", "reference"],
            "wiki": { "book": DIST_BOOK, "parent": null, "order": 0 } }),
        0,
    ).await?;
    insert(
        repo, renderer, skip_existing, upsert, Kind::Wiki, "cap-theorem-and-consistency-models",
        "CAP theorem and consistency models",
        Some("Pick two — but the interesting part is which two, and when, and what \"eventually\" actually bounds."),
        DIST_CAP_MD,
        json!({ "topic": "distributed", "tags": ["distributed-systems", "reference"],
            "wiki": { "book": DIST_BOOK, "parent": DIST_BOOK, "order": 1 } }),
        0,
    ).await?;
    insert(
        repo, renderer, skip_existing, upsert, Kind::Wiki, "consensus-paxos-raft-and-leader-election",
        "Consensus: Paxos, Raft, and leader election",
        Some("Why agreeing on one value across unreliable machines is hard enough to build careers on."),
        DIST_CONSENSUS_MD,
        json!({ "topic": "distributed", "tags": ["distributed-systems", "reference"],
            "wiki": { "book": DIST_BOOK, "parent": DIST_BOOK, "order": 2 } }),
        0,
    ).await?;
    insert(
        repo, renderer, skip_existing, upsert, Kind::Wiki, "partitioning-sharding-and-consistent-hashing",
        "Partitioning, sharding, and consistent hashing",
        Some("Splitting data across machines without a full reshuffle every time one joins or leaves."),
        DIST_PARTITIONING_MD,
        json!({ "topic": "distributed", "tags": ["distributed-systems", "reference"],
            "wiki": { "book": DIST_BOOK, "parent": DIST_BOOK, "order": 3 } }),
        0,
    ).await?;
    insert(
        repo, renderer, skip_existing, upsert, Kind::Wiki, "replication-and-the-pacelc-tradeoff",
        "Replication and the PACELC trade-off",
        Some("CAP only covers the rare partition window — PACELC covers the trade-off a system makes on every request."),
        DIST_REPLICATION_MD,
        json!({ "topic": "distributed", "tags": ["distributed-systems", "reference"],
            "wiki": { "book": DIST_BOOK, "parent": DIST_BOOK, "order": 4 } }),
        0,
    ).await
}

#[derive(Clone, Copy)]
enum SeedMode {
    /// Used when the database is empty — always insert.
    Create,
    /// Skip slugs that already exist.
    SkipExisting,
    /// Upsert all seed slugs; preserves id + published_at on existing rows.
    Upsert,
}

async fn run_seed(pool: &PgPool, mode: SeedMode) -> Result<(), AppError> {
    let repo = PgContentRepository::new(pool.clone());
    let renderer = MarkdownRenderer::new();
    let skip_existing = matches!(mode, SeedMode::SkipExisting);
    let documents_before = repo.count().await?;

    // ── Blog posts (newest first via `days_ago`) ──────────────────────────────
    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "writing-a-lock-free-queue-from-scratch",
        "Writing a lock-free queue from scratch",
        Some("The ABA problem, pointer tagging, and CAS — by building it in Rust."),
        LOCKFREE_PART1_MD,
        json!({
            "glyph": "compare_exchange(head, A → B)\nABA: tag += 1",
            "featured": true,
            "topic": "systems",
            "tags": ["rust", "concurrency"]
        }),
        2,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "reclaiming-memory-hazard-pointers-vs-epochs",
        "Reclaiming memory: hazard pointers vs epochs",
        Some("Once the queue works, the hard part begins — freeing nodes safely."),
        LOCKFREE_PART2_MD,
        json!({
            "glyph": "hp[0] = node\nepoch 7 → 8",
            "featured": true,
            "topic": "systems",
            "tags": ["rust", "concurrency"]
        }),
        9,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "ssrf-to-internal-dashboards",
        "SSRF to internal dashboards: a bug-bounty walkthrough",
        Some("How a forgotten URL preview endpoint exposed an entire metadata service."),
        SSRF_MD,
        json!({ "glyph": "GET 169.254.169.254\n→ 200 metadata", "featured": true, "topic": "infosec", "tags": ["security", "bug-bounty"] }),
        18,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "what-skip-locked-actually-does",
        "What SKIP LOCKED actually does",
        Some("A Postgres-native job queue in 30 lines, and why it doesn't block."),
        SKIP_LOCKED_MD,
        json!({ "glyph": "SELECT … FOR UPDATE\nSKIP LOCKED\nLIMIT 1", "topic": "systems", "tags": ["postgres", "systems"] }),
        33,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "consistent-hashing-virtual-nodes",
        "Consistent hashing without the magic",
        Some("Why 150 virtual nodes per worker is a heuristic, not a religion."),
        CONSISTENT_HASH_MD,
        json!({
            "glyph": "hash(k) mod 2³²\n→ next vnode",
            "topic": "distributed",
            "tags": ["distributed-systems", "hashing"]
        }),
        5,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "reading-postgres-explain-analyze",
        "Reading Postgres EXPLAIN (ANALYZE, BUFFERS)",
        Some("Seq scans aren't always evil — learn what the planner is actually telling you."),
        EXPLAIN_MD,
        json!({ "glyph": "Seq Scan  0.41 ms\nshared hit=12", "topic": "systems", "tags": ["postgres", "performance"] }),
        12,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "idor-via-predictable-ids",
        "IDOR via predictable IDs: a logic bug dressed as auth",
        Some("When UUIDs in the URL aren't secret — and the API never checks ownership."),
        IDOR_MD,
        json!({ "glyph": "GET /orders/1041\n→ 200 (not yours)", "topic": "infosec", "tags": ["security", "bug-bounty", "web"] }),
        21,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "tokio-cooperative-scheduling",
        "Tokio's cooperative scheduler: budgets, yields, and starvation",
        Some("Async Rust isn't preemptive — long polls block everyone on the same worker."),
        TOKIO_SCHED_MD,
        json!({ "glyph": "budget: 128\npoll → Pending\nyield_now()", "topic": "systems", "tags": ["rust", "async", "tokio"] }),
        27,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "raft-leader-election-walkthrough",
        "Raft leader election, step by step",
        Some("Terms, votes, and why split votes aren't a bug — they're the protocol working."),
        RAFT_MD,
        json!({
            "glyph": "term 7\nvotes 3 / 5\nleader ✓",
            "topic": "distributed",
            "tags": ["consensus", "distributed-systems"]
        }),
        45,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "rust-pin-and-self-referential-structs",
        "Pin and self-referential structs in Rust",
        Some("Why `Pin<&mut T>` exists, and when your future really needs it."),
        PIN_MD,
        json!({ "glyph": "Pin<&mut Self>\n!Unpin", "topic": "systems", "tags": ["rust", "async"] }),
        52,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "bpf-kprobes-for-latency-tracing",
        "BPF kprobes for latency tracing",
        Some("Attach to kernel entry points without recompiling — and know when to stop."),
        BPF_MD,
        json!({ "glyph": "kprobe:tcp_sendmsg\n@ns = hist()", "topic": "systems", "tags": ["linux", "observability"] }),
        60,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "swim-gossip-membership-basics",
        "SWIM gossip membership in plain language",
        Some("Failure detectors without a central heartbeat server — and the false-positive knob."),
        SWIM_MD,
        json!({
            "glyph": "ping → ack\nsuspect(n3)",
            "topic": "distributed",
            "tags": ["distributed-systems", "gossip"]
        }),
        72,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "logic-bugs-in-checkout-flows",
        "Logic bugs in checkout flows",
        Some("When the price is right in the UI but wrong in the API — and how hunters find it."),
        CHECKOUT_MD,
        json!({ "glyph": "qty = -1\ntotal = −$49.00", "topic": "infosec", "tags": ["security", "web", "bug-bounty"] }),
        85,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "memory-ordering-in-practice",
        "Memory ordering in practice (not the spec)",
        Some("Acquire, release, and when Relaxed is actually fine on hot paths."),
        MEMORY_ORDER_MD,
        json!({
            "glyph": "Ordering::Acquire\nRelease ⇄ Acquire",
            "topic": "systems",
            "tags": ["rust", "concurrency"]
        }),
        95,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "postgres-connection-pooling-pitfalls",
        "Postgres connection pooling pitfalls",
        Some("Prepared statements, transaction pooling, and the errors that only show under load."),
        POOLING_MD,
        json!({ "glyph": "max_connections 100\npool 10 × 12", "topic": "systems", "tags": ["postgres", "systems"] }),
        105,
    )
    .await?;

    // ── Series: "Crafting a parser in Rust" (parsing deep-dive, part 1 newest) ──
    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "crafting-a-parser-lexer",
        "Crafting a parser, part 1: from source to tokens",
        Some("Before any grammar rule runs, a lexer turns characters into spanned tokens — and that token shape decides everything downstream."),
        PARSER_LEXER_MD,
        json!({
            "glyph": "Token::Ident(\"x\")\nspan 4..5",
            "featured": true,
            "topic": "systems",
            "tags": ["compilers", "parsing", "rust"]
        }),
        3,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "crafting-a-parser-recursive-descent",
        "Crafting a parser, part 2: grammars and recursive descent",
        Some("One function per grammar rule, the call stack as the parse tree, and why left recursion is a trap."),
        PARSER_RD_MD,
        json!({
            "glyph": "expr → term (+ term)*",
            "topic": "systems",
            "tags": ["compilers", "parsing", "rust"]
        }),
        11,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "crafting-a-parser-ast",
        "Crafting a parser, part 3: designing the AST",
        Some("Enums all the way down, spans on every node, and keeping semantics out of the syntax tree."),
        PARSER_AST_MD,
        json!({
            "glyph": "Expr::Binary {\n  op, lhs, rhs }",
            "topic": "systems",
            "tags": ["compilers", "parsing", "rust"]
        }),
        19,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "crafting-a-parser-pratt",
        "Crafting a parser, part 4: Pratt parsing and precedence",
        Some("One loop and a binding-power table replace a forest of precedence functions."),
        PARSER_PRATT_MD,
        json!({
            "glyph": "bp(+) = 1\nbp(*) = 2",
            "topic": "systems",
            "tags": ["compilers", "parsing", "rust"]
        }),
        27,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "crafting-a-parser-error-recovery",
        "Crafting a parser, part 5: error recovery and diagnostics",
        Some("Report many errors per run and keep a usable tree — panic-mode recovery, sync points, and messages that don't lie."),
        PARSER_RECOVERY_MD,
        json!({
            "glyph": "error[E0001]\nsync at ';'",
            "topic": "systems",
            "tags": ["compilers", "parsing", "rust"]
        }),
        35,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "crafting-a-parser-ambiguity",
        "Crafting a parser, part 6: ambiguity, lookahead, and the lexer hack",
        Some("The dangling else, the less-than-versus-generics problem, and how much backtracking is honest."),
        PARSER_AMBIGUITY_MD,
        json!({
            "glyph": "T * x;\ntype or multiply?",
            "topic": "systems",
            "tags": ["compilers", "parsing", "rust"]
        }),
        43,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "crafting-a-parser-resilient-incremental",
        "Crafting a parser, part 7: resilient, incremental parsing",
        Some("IDE-grade parsing: lossless trees, errors as the normal path, and reparsing only the edited subtree."),
        PARSER_RESILIENT_MD,
        json!({
            "glyph": "reparse 3..9\nreuse 41 nodes",
            "topic": "systems",
            "tags": ["compilers", "parsing", "rust"]
        }),
        51,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "crafting-a-parser-testing-fuzzing",
        "Crafting a parser, part 8: testing, snapshots, and fuzzing",
        Some("Snapshot the tree, round-trip for fidelity, and fuzz to enforce the never-panic contract."),
        PARSER_TESTING_MD,
        json!({
            "glyph": "cargo fuzz run parse\nsnapshot ✓",
            "topic": "systems",
            "tags": ["compilers", "parsing", "rust"]
        }),
        59,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "real-terminal-output-not-paraphrased",
        "Showing real terminal output in a post, not paraphrasing it",
        Some(
            "A new fence type renders actual captured rustc/cargo output — colored by \
             severity, through the reader's own theme, not a screenshot.",
        ),
        TERMINAL_BLOCKS_MD,
        json!({
            "glyph": "error[E0502]\nborrow later used",
            "topic": "systems",
            "tags": ["rust", "meta", "tooling"]
        }),
        1,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Post,
        "lru-cache-arena-not-rc-refcell",
        "An LRU cache is easy; the data structure Rust won't let you write isn't",
        Some(
            "Doubly linked lists need two owners per node. What you build instead — arena \
             indices, mem::replace, and the Entry borrow you can't have.",
        ),
        LRU_ARENA_MD,
        json!({
            "glyph": "Vec<Node> arena\nprev: usize",
            "featured": true,
            "topic": "systems",
            "tags": ["rust", "data-structures", "caching"]
        }),
        0,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Page,
        "home",
        "Home",
        None,
        HOME_MD,
        json!({}),
        0,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Page,
        "uses",
        "What I use",
        Some("The actual stack, not the aspirational one."),
        USES_MD,
        json!({ "eyebrow": "Uses" }),
        0,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Page,
        "now",
        "What I'm doing right now",
        Some("Updated June 2026 · inspired by nownownow.com"),
        NOW_MD,
        json!({ "eyebrow": "Now", "last_updated": "June 2026" }),
        0,
    )
    .await?;

    // ── Wiki ──────────────────────────────────────────────────────────────────
    seed_wiki_chapters(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
    )
    .await?;

    seed_series(pool, mode).await?;
    seed_home_featured(pool).await?;
    crate::infra::seed_covers::withdraw_seed_covers(pool).await?;
    // The link pass re-renders the whole corpus, the owner's pages included, so
    // a start that added nothing must not run it.
    if !skip_existing || repo.count().await? > documents_before {
        resolve_seed_links(pool).await?;
    }

    Ok(())
}

/// Features the seed posts that carry the `featured` pin, newest first, unless the owner has
/// already arranged Home's list (migration 0060 does the same for posts that predate the list).
async fn seed_home_featured(pool: &PgPool) -> Result<(), AppError> {
    sqlx::query(
        "insert into site_settings (key, value) \
         select 'home_featured', jsonb_build_object('slugs', coalesce(jsonb_agg(slug order by published_at desc nulls last), '[]'::jsonb)) \
         from documents where kind = 'post' and status = 'published' and metadata->>'featured' = 'true' \
         on conflict (key) do nothing",
    )
    .execute(pool)
    .await?;
    Ok(())
}

/// A seeded series and its parts in reading order, each as (slug, label).
struct SeedSeries {
    name: &'static str,
    description: &'static str,
    status: SeriesStatus,
    planned_parts: &'static [&'static str],
    outcomes: &'static [SeedOutcome],
    /// The completion card's sentence; empty for none.
    completion: &'static str,
    parts: &'static [(&'static str, &'static str)],
}

/// An outcome card of a seeded series (Series board, "What you'll be able to do").
struct SeedOutcome {
    label: &'static str,
    part: i32,
    text: &'static str,
    diagram: &'static [SeedStep],
}

enum SeedStep {
    Box(&'static str, BoxTone),
    Arrow(Arrow),
}

impl SeedOutcome {
    fn build(&self) -> Result<SeriesOutcome, AppError> {
        let diagram = self
            .diagram
            .iter()
            .map(|step| match step {
                SeedStep::Box(text, tone) => DiagramToken::Box {
                    text: (*text).to_owned(),
                    tone: *tone,
                },
                SeedStep::Arrow(glyph) => DiagramToken::Arrow { glyph: *glyph },
            })
            .collect();
        Ok(SeriesOutcome::new(
            self.label, self.part, self.text, diagram,
        )?)
    }
}

const SEED_SERIES: [SeedSeries; 3] = [
    SeedSeries {
        name: "Lock-free data structures in Rust",
        description: "From a Michael–Scott queue to hazard pointers, then the orderings that make it correct.",
        status: SeriesStatus::InProgress,
        planned_parts: &["A Treiber stack"],
        outcomes: &[
            SeedOutcome {
                label: "Build",
                part: 1,
                text: "A queue whose producers never wait on each other.",
                diagram: &[
                    SeedStep::Box("A", BoxTone::Filled),
                    SeedStep::Arrow(Arrow::Right),
                    SeedStep::Box("B", BoxTone::Outline),
                    SeedStep::Arrow(Arrow::Right),
                    SeedStep::Box("C", BoxTone::Dashed),
                ],
            },
            SeedOutcome {
                label: "Reclaim",
                part: 2,
                text: "Free popped nodes without a use-after-free.",
                diagram: &[
                    SeedStep::Box("hp[0]", BoxTone::Violet),
                    SeedStep::Arrow(Arrow::Both),
                    SeedStep::Box("epoch 7", BoxTone::Green),
                ],
            },
            SeedOutcome {
                label: "Prove",
                part: 3,
                text: "Pick the weakest ordering that is still correct.",
                diagram: &[
                    SeedStep::Box("Acq", BoxTone::Green),
                    SeedStep::Arrow(Arrow::Exchange),
                    SeedStep::Box("Rel", BoxTone::Green),
                ],
            },
        ],
        completion: "You can now build a queue, reclaim its memory, and pick the weakest correct ordering.",
        parts: &[
            ("writing-a-lock-free-queue-from-scratch", "queue"),
            ("reclaiming-memory-hazard-pointers-vs-epochs", "reclaim"),
            ("memory-ordering-in-practice", "ordering"),
        ],
    },
    SeedSeries {
        name: "Crafting a parser in Rust",
        description: "A lexer, recursive descent, an AST and Pratt parsing, then error recovery, \
            incremental reparsing and fuzzing.",
        status: SeriesStatus::Complete,
        planned_parts: &[],
        outcomes: &[
            SeedOutcome {
                label: "Tokenise",
                part: 1,
                text: "Turn source text into spanned tokens a parser can trust.",
                diagram: &[
                    SeedStep::Box("src", BoxTone::Plain),
                    SeedStep::Arrow(Arrow::Right),
                    SeedStep::Box("tokens", BoxTone::Violet),
                ],
            },
            SeedOutcome {
                label: "Parse",
                part: 4,
                text: "Handle operator precedence with Pratt parsing instead of a grammar tower.",
                diagram: &[
                    SeedStep::Box("1 + 2", BoxTone::Outline),
                    SeedStep::Arrow(Arrow::Right),
                    SeedStep::Box("AST", BoxTone::Green),
                ],
            },
            SeedOutcome {
                label: "Recover",
                part: 6,
                text: "Keep parsing after an error so one typo is one message.",
                diagram: &[
                    SeedStep::Box("error", BoxTone::Bad),
                    SeedStep::Arrow(Arrow::Right),
                    SeedStep::Box("sync", BoxTone::Green),
                ],
            },
        ],
        completion: "",
        parts: &[
            ("crafting-a-parser-lexer", "lexer"),
            ("crafting-a-parser-recursive-descent", "descent"),
            ("crafting-a-parser-ast", "AST"),
            ("crafting-a-parser-pratt", "Pratt"),
            ("crafting-a-parser-error-recovery", "recovery"),
            ("crafting-a-parser-ambiguity", "ambiguity"),
            ("crafting-a-parser-resilient-incremental", "incremental"),
            ("crafting-a-parser-testing-fuzzing", "fuzzing"),
        ],
    },
    SeedSeries {
        name: "Caching algorithms in Rust",
        description: "Eviction policies built from the mechanics up, starting with an LRU on an arena.",
        status: SeriesStatus::InProgress,
        planned_parts: &["ARC", "LFU", "CLOCK", "W-TinyLFU"],
        outcomes: &[
            SeedOutcome {
                label: "Build",
                part: 1,
                text: "An LRU cache on an arena, with no Rc<RefCell<_>> in sight.",
                diagram: &[
                    SeedStep::Box("head", BoxTone::Filled),
                    SeedStep::Arrow(Arrow::Both),
                    SeedStep::Box("tail", BoxTone::Dashed),
                ],
            },
            SeedOutcome {
                label: "Evict",
                part: 2,
                text: "Choose what to throw away: ARC and LFU side by side.",
                diagram: &[
                    SeedStep::Box("T1", BoxTone::Violet),
                    SeedStep::Arrow(Arrow::Exchange),
                    SeedStep::Box("T2", BoxTone::Violet),
                ],
            },
            SeedOutcome {
                label: "Measure",
                part: 5,
                text: "Compare hit rates on a real trace before trusting a policy.",
                diagram: &[
                    SeedStep::Box("trace", BoxTone::Outline),
                    SeedStep::Arrow(Arrow::Right),
                    SeedStep::Box("hit %", BoxTone::Green),
                ],
            },
        ],
        completion: "",
        parts: &[("lru-cache-arena-not-rc-refcell", "LRU")],
    },
];

/// Set once a site's sample series have been checked for [`parts_to_put_back`].
const SERIES_REPAIR_KEY: &str = "repair:sample-series-parts";

/// Creates the seed series and places their parts. An existing series is left
/// as the owner arranged it, except on a refresh, which re-places every part.
/// A series the owner deleted is not recreated.
async fn seed_series(pool: &PgPool, mode: SeedMode) -> Result<(), AppError> {
    let series_repo = PgSeriesRepository::new(pool.clone());
    let repaired = already_seeded(pool, SERIES_REPAIR_KEY).await?;
    for seed in &SEED_SERIES {
        let series = Series::new(
            seed.name,
            seed.description,
            seed.status,
            seed.planned_parts
                .iter()
                .map(|title| (*title).to_owned())
                .collect(),
            seed.outcomes
                .iter()
                .map(SeedOutcome::build)
                .collect::<Result<_, _>>()?,
        )?
        .with_completion(seed.completion)?;
        let exists = series_repo
            .get(&series.slug, PartVisibility::IncludingDrafts)
            .await?
            .is_some();
        let ledger_key = format!("series:{}", series.slug);
        let removed_by_owner = !exists
            && matches!(mode, SeedMode::SkipExisting)
            && already_seeded(pool, &ledger_key).await?;
        if removed_by_owner {
            continue;
        }
        record_seeded(pool, &ledger_key).await?;
        if !exists {
            series_repo.create(&series, None).await?;
            seed_control::mark_series_as_seed(pool, series.slug.as_str()).await?;
        } else if matches!(mode, SeedMode::Upsert) {
            series_repo.update(&series.slug, &series, None).await?;
        }
        let parts: Vec<String> = if !exists || matches!(mode, SeedMode::Upsert) {
            seed.parts
                .iter()
                .map(|(slug, _)| (*slug).to_owned())
                .collect()
        } else if !repaired {
            parts_to_put_back(pool, &series.slug, seed.parts).await?
        } else {
            Vec::new()
        };
        if !parts.is_empty() {
            set_series_parts(pool, &series.slug, &parts, None).await?;
            let placed: Vec<(&str, &str)> = seed
                .parts
                .iter()
                .copied()
                .filter(|(slug, _)| parts.iter().any(|part| part == slug))
                .collect();
            label_series_parts(pool, &placed).await?;
        }
    }
    record_seeded(pool, SERIES_REPAIR_KEY).await
}

/// Until 2026-12-22 replacing a sample post's body also took the post out of its series, so a site that
/// already held the sample was left with empty sample series. These are the parts to put back into one:
/// none unless it is still completely empty, and never a post that has since been placed elsewhere.
async fn parts_to_put_back(
    pool: &PgPool,
    series: &Slug,
    parts: &[(&str, &str)],
) -> Result<Vec<String>, AppError> {
    let slugs: Vec<&str> = parts.iter().map(|(slug, _)| *slug).collect();
    Ok(sqlx::query_scalar(
        "select d.slug from unnest($2::text[]) with ordinality as t(slug, part) \
         join documents d on d.slug = t.slug and d.kind = 'post' and d.series_id is null \
         where exists (select 1 from series s where s.slug = $1 and s.origin = 'seed' \
                       and not exists (select 1 from documents p where p.series_id = s.id)) \
         order by t.part",
    )
    .bind(series.as_str())
    .bind(&slugs)
    .fetch_all(pool)
    .await?)
}

/// Second pass over the seeded corpus: re-render every document now that all
/// of them exist, so `[[wikilinks]]` between seed pages resolve, and record
/// the edges they produced.
///
/// A pass rather than ordering the inserts by dependency — the seed's links
/// run in both directions (a post links to a wiki chapter that links back),
/// which no insertion order can satisfy.
async fn resolve_seed_links(pool: &PgPool) -> Result<(), AppError> {
    let repo = PgContentRepository::new(pool.clone());
    let renderer = MarkdownRenderer::new();
    let link_repo = PgDocumentIndexRepository::new(pool.clone());
    let targets = load_slug_index(pool).await?;

    // Saving a document labels it the owner's; this pass saves sample documents too.
    let sample_slugs = seed_control::seed_slugs(pool).await?;
    for mut doc in repo.list_all().await? {
        let rendered = renderer.render(&doc.body_markdown, &targets);
        link_repo
            .replace_code_blocks(doc.id, &rendered.code_blocks)
            .await?;
        link_repo
            .replace_claims(doc.id, &render::claims::extract(&doc.body_markdown))
            .await?;
        if rendered.links.is_empty() && doc.body_html == rendered.html {
            continue;
        }
        doc.body_html = rendered.html;
        repo.upsert(&doc).await?;
        link_repo.replace_outgoing(doc.id, &rendered.links).await?;
    }
    seed_control::restore_seed_marks(pool, &sample_slugs).await
}

#[allow(clippy::too_many_arguments)]
async fn insert(
    repo: &PgContentRepository,
    renderer: &MarkdownRenderer,
    skip_existing: bool,
    upsert: bool,
    kind: Kind,
    slug: &str,
    title: &str,
    summary: Option<&str>,
    markdown: &str,
    metadata: serde_json::Value,
    days_ago: i64,
) -> Result<(), AppError> {
    let slug = Slug::parse(slug).expect("seed slug is valid");
    let ledger_key = format!("document:{slug}");
    let existing = repo.get_by_slug(&slug).await?;
    // The owner's own post at this slug wins, whether they wrote it before or after the seed
    // was hidden: the seed never touches it and does not claim the slug.
    if existing.is_some()
        && kind != Kind::Page
        && seed_control::is_owned_by_owner(repo.pool(), slug.as_str()).await?
    {
        tracing::debug!("seed skip '{slug}': the owner's own {}", kind.as_str());
        return Ok(());
    }
    if skip_existing
        && let Some(present) = &existing
        && !seed_body_replaces(repo.pool(), &ledger_key, present, markdown).await?
    {
        tracing::debug!("seed skip existing '{slug}'");
        record_seeded(repo.pool(), &ledger_key).await?;
        return backfill_glyph(repo.pool(), &slug, &metadata).await;
    }
    if skip_existing && existing.is_none() && already_seeded(repo.pool(), &ledger_key).await? {
        tracing::debug!("seed skip '{slug}': seeded before and since removed");
        return Ok(());
    }
    // `NoLinkTargets` here, resolved properly by `resolve_seed_links` once the
    // whole corpus is in: seeding inserts one document at a time, so a page
    // that links to one seeded after it has nothing to resolve against yet.
    let rendered = renderer.render(markdown, &NoLinkTargets);
    let metadata = keep_existing_cover(metadata, existing.as_ref());
    let doc = Document {
        id: existing.as_ref().map(|d| d.id).unwrap_or_else(Uuid::now_v7),
        slug: slug.as_str().to_owned(),
        kind,
        title: title.to_owned(),
        summary: summary.map(str::to_owned),
        body_markdown: markdown.to_owned(),
        body_html: rendered.html,
        reading_min: rendered.reading_min,
        lifecycle: Lifecycle::Published {
            at: existing
                .as_ref()
                .and_then(Document::published_at)
                .unwrap_or_else(|| OffsetDateTime::now_utc() - Duration::days(days_ago)),
        },
        cover_image: existing.as_ref().and_then(|d| d.cover_image.clone()),
        // A rewrite of the body must not take the post out of its series.
        series: existing.as_ref().and_then(|d| d.series.clone()),
        metadata,
        updated_at: OffsetDateTime::now_utc(),
    };
    if upsert || existing.is_some() {
        let kind_str = kind.as_str();
        let slug_log = doc.slug.clone();
        repo.upsert(&doc).await?;
        tracing::info!("seed upserted {kind_str} '{slug_log}'");
    } else {
        let kind_str = kind.as_str();
        let slug_log = doc.slug.clone();
        repo.create(&doc).await?;
        tracing::info!("seeded {kind_str} '{slug_log}'");
    }
    seed_control::mark_document_as_seed(repo.pool(), slug.as_str()).await?;
    record_seeded(repo.pool(), &ledger_key).await?;
    record_seed_body(repo.pool(), &ledger_key, markdown).await
}

/// A refresh replaces a seed post's metadata, which must not drop a cover the owner's editor already set.
fn keep_existing_cover(
    mut metadata: serde_json::Value,
    existing: Option<&Document>,
) -> serde_json::Value {
    let existing_cover = existing.and_then(|doc| doc.metadata.get("cover"));
    if let (Some(cover), Some(fields)) = (existing_cover, metadata.as_object_mut()) {
        fields.entry("cover").or_insert_with(|| cover.clone());
    }
    metadata
}

/// Whether the seed's body should replace the stored document's: the seed has changed since it last wrote this
/// document and the owner has not edited it since. An owner's edit always wins; a stale seed never does.
pub(crate) async fn seed_body_replaces(
    pool: &PgPool,
    ledger_key: &str,
    stored: &Document,
    seed_markdown: &str,
) -> Result<bool, AppError> {
    if stored.body_markdown == seed_markdown {
        record_seed_body(pool, ledger_key, seed_markdown).await?;
        return Ok(false);
    }
    if ledger_key == HOME_LEDGER_KEY && uses_retired_home_directives(&stored.body_markdown) {
        return Ok(true);
    }
    let (last_seeded_sha,): (Option<String>,) =
        sqlx::query_as("select content_sha from seeded_items where key = $1")
            .bind(ledger_key)
            .fetch_optional(pool)
            .await?
            .unwrap_or((None,));
    match last_seeded_sha {
        Some(sha) => Ok(sha_of(pool, &stored.body_markdown).await? == sha),
        None => {
            let (saved_in_editor,): (bool,) = sqlx::query_as(
                "select exists (select 1 from document_revisions where document_id = $1)",
            )
            .bind(stored.id)
            .fetch_one(pool)
            .await?;
            Ok(!saved_in_editor)
        }
    }
}

const HOME_LEDGER_KEY: &str = "document:home";

/// Directives the Home page was once laid out with. The page is now the tagline plus one intro paragraph,
/// so a stored body that still carries them is the old layout, never something the owner wants kept.
const RETIRED_HOME_DIRECTIVES: [&str; 3] = [
    ":::home-divider",
    ":::featured-articles",
    ":::featured-projects",
];

fn uses_retired_home_directives(markdown: &str) -> bool {
    RETIRED_HOME_DIRECTIVES
        .iter()
        .any(|directive| markdown.contains(directive))
}

async fn sha_of(pool: &PgPool, text: &str) -> Result<String, AppError> {
    let (sha,): (String,) = sqlx::query_as("select encode(sha256(convert_to($1, 'UTF8')), 'hex')")
        .bind(text)
        .fetch_one(pool)
        .await?;
    Ok(sha)
}

pub(crate) async fn record_seed_body(
    pool: &PgPool,
    ledger_key: &str,
    markdown: &str,
) -> Result<(), AppError> {
    let sha = sha_of(pool, markdown).await?;
    sqlx::query("update seeded_items set content_sha = $2 where key = $1")
        .bind(ledger_key)
        .bind(sha)
        .execute(pool)
        .await?;
    Ok(())
}

/// Gives a seed document that predates card glyphs the seed's glyph, once.
/// Only a missing key is filled, so a glyph the owner wrote is kept, and the
/// `glyph:<slug>` ledger entry means one the owner removes stays removed.
async fn backfill_glyph(
    pool: &PgPool,
    slug: &Slug,
    metadata: &serde_json::Value,
) -> Result<(), AppError> {
    let Some(glyph) = metadata.get("glyph").and_then(serde_json::Value::as_str) else {
        return Ok(());
    };
    let ledger_key = format!("glyph:{slug}");
    if already_seeded(pool, &ledger_key).await? {
        return Ok(());
    }
    sqlx::query(
        "update documents set metadata = metadata || jsonb_build_object('glyph', $1::text) \
         where slug = $2 and not metadata ? 'glyph'",
    )
    .bind(glyph)
    .bind(slug.as_str())
    .execute(pool)
    .await?;
    record_seeded(pool, &ledger_key).await
}

pub(crate) async fn already_seeded(pool: &PgPool, key: &str) -> Result<bool, AppError> {
    let found: Option<(String,)> = sqlx::query_as("select key from seeded_items where key = $1")
        .bind(key)
        .fetch_optional(pool)
        .await?;
    Ok(found.is_some())
}

pub(crate) async fn record_seeded(pool: &PgPool, key: &str) -> Result<(), AppError> {
    sqlx::query("insert into seeded_items (key) values ($1) on conflict (key) do nothing")
        .bind(key)
        .execute(pool)
        .await?;
    Ok(())
}

// ─────────────────────────── Blog posts ────────────────────────────────────────

const LOCKFREE_PART1_MD: &str =
    include_str!("seed_posts/writing_a_lock_free_queue_from_scratch.md");

const LOCKFREE_PART2_MD: &str =
    include_str!("seed_posts/reclaiming_memory_hazard_pointers_vs_epochs.md");

const SSRF_MD: &str = include_str!("seed_posts/ssrf_to_internal_dashboards.md");

const SKIP_LOCKED_MD: &str = include_str!("seed_posts/what_skip_locked_actually_does.md");

const CONSISTENT_HASH_MD: &str = include_str!("seed_posts/consistent_hashing_virtual_nodes.md");

const EXPLAIN_MD: &str = include_str!("seed_posts/reading_postgres_explain_analyze.md");

const IDOR_MD: &str = include_str!("seed_posts/idor_via_predictable_ids.md");

const TOKIO_SCHED_MD: &str = include_str!("seed_posts/tokio_cooperative_scheduling.md");

const RAFT_MD: &str = include_str!("seed_posts/raft_leader_election_walkthrough.md");

const PIN_MD: &str = include_str!("seed_posts/rust_pin_and_self_referential_structs.md");

const BPF_MD: &str = include_str!("seed_posts/bpf_kprobes_for_latency_tracing.md");

const SWIM_MD: &str = include_str!("seed_posts/swim_gossip_membership_basics.md");

const CHECKOUT_MD: &str = include_str!("seed_posts/logic_bugs_in_checkout_flows.md");

const MEMORY_ORDER_MD: &str = include_str!("seed_posts/memory_ordering_in_practice.md");

const POOLING_MD: &str = include_str!("seed_posts/postgres_connection_pooling_pitfalls.md");

// ───────────── Series: Crafting a parser in Rust (parsing deep-dive) ────────────

const PARSER_LEXER_MD: &str = include_str!("seed_posts/crafting_a_parser_lexer.md");

const PARSER_RD_MD: &str = include_str!("seed_posts/crafting_a_parser_recursive_descent.md");

const PARSER_AST_MD: &str = include_str!("seed_posts/crafting_a_parser_ast.md");

const PARSER_PRATT_MD: &str = include_str!("seed_posts/crafting_a_parser_pratt.md");

const PARSER_RECOVERY_MD: &str = include_str!("seed_posts/crafting_a_parser_error_recovery.md");

const PARSER_AMBIGUITY_MD: &str = include_str!("seed_posts/crafting_a_parser_ambiguity.md");

const PARSER_RESILIENT_MD: &str =
    include_str!("seed_posts/crafting_a_parser_resilient_incremental.md");

const PARSER_TESTING_MD: &str = include_str!("seed_posts/crafting_a_parser_testing_fuzzing.md");

const TERMINAL_BLOCKS_MD: &str = concat!(
    ":::meta-pills\nTool | cargo\nFence | ansi\nThemes | light and dark\n:::\n\n",
    r#"Most technical posts paraphrase what happened: "and then I got a borrow-checker error."
Here's the actual error, captured with `cargo build --color=always 2>&1` and pasted straight
in — same colors the terminal gave me, not a screenshot, not retyped by hand.

```ansi
"#,
    "\x1b[1m\x1b[31merror[E0502]\x1b[0m\x1b[1m: cannot borrow `self.ring` as mutable because it is also borrowed as immutable\x1b[0m\n",
    "\x1b[1m\x1b[34m  --> \x1b[0msrc/ring.rs:88:9\n",
    "\x1b[1m\x1b[34m   |\x1b[0m\n",
    "\x1b[1m\x1b[34m86 |\x1b[0m     let existing = self.ring.get(&token);\n",
    "\x1b[1m\x1b[34m   |\x1b[0m                    \x1b[35m--------- immutable borrow occurs here\x1b[0m\n",
    "\x1b[1m\x1b[34m87 |\x1b[0m     if existing.is_none() {\n",
    "\x1b[1m\x1b[34m88 |\x1b[0m         self.ring.insert(token, node);\n",
    "\x1b[1m\x1b[34m   |\x1b[0m         \x1b[1m\x1b[31m^^^^^^^^^ mutable borrow occurs here\x1b[0m\n",
    "\x1b[1m\x1b[34m89 |\x1b[0m     }\n",
    "\x1b[1m\x1b[34m   |\x1b[0m     \x1b[35m- immutable borrow later used here\x1b[0m\n",
    r#"```

The fix was dropping `existing` before the insert — obvious in hindsight, not obvious at
11pm. Once that clicked, the fleet's rebalance test went from a hang to green:

```ansi
"#,
    "running 3 tests\n",
    "test ring::tests::vnode_migration_is_bounded \x1b[1m\x1b[32m... ok\x1b[0m\n",
    "test ring::tests::join_moves_one_over_n_keys \x1b[1m\x1b[32m... ok\x1b[0m\n",
    "test ring::tests::leave_redistributes_to_neighbors \x1b[1m\x1b[33m... FLAKY, retrying\x1b[0m\n",
    "test ring::tests::leave_redistributes_to_neighbors \x1b[1m\x1b[32m... ok\x1b[0m\n",
    "\n",
    "\x1b[1m\x1b[32mtest result: ok.\x1b[0m 3 passed; 0 failed; 0 ignored; finished in 0.41s\n",
    r#"```

Two things make this worth having as its own fence instead of a plain `bash` block: the
color is real ANSI (`\x1b[31m`, `\x1b[1m`, …) converted through the site's own theme
tokens — `\x1b[31m` renders as `var(--bad)`, not a fixed hex, so it still reads correctly
on every theme this site ships, light or dark. And the copy button copies the plain text
a reader would actually want — no escape bytes — even though the block itself is real,
unedited output.
"#,
    include_str!("seed_posts/real_terminal_output_extra.md")
);

const LRU_ARENA_MD: &str = include_str!("seed_posts/lru_cache_arena_not_rc_refcell.md");

/// The Home page's intro paragraph; the headline above it is the site tagline (Settings).
const HOME_MD: &str = "Systems engineer, Rustacean and bug-bounty hunter. Long reads on lock-free code, \
consensus, Postgres internals and the bugs that pay.\n";

const USES_MD: &str = r#":::uses-section #f0703c Languages
Rust | Primary language for everything systems. axum, tokio, sqlx, tonic, crossbeam. | daily
Python | LeetCode and scripting only. Not production. | weekly
SQL | Postgres almost exclusively. Raw queries over ORMs. | daily
TypeScript | Frontend — Next.js, React. Keeps JS sane enough. | active
:::

:::uses-section var(--fnc) Editor
Neovim | rust-analyzer, nvim-cmp, telescope. Lua config in dotfiles. | daily
Cursor | AI-native editor for frontend work and rapid prototyping. | active
Helix | Backup editor. Kakoune-style selection model. | occasional
:::

:::uses-section var(--fnc) Terminal
WezTerm | GPU-accelerated, Lua config, multiplexer built in. | daily
fish | Abbreviations over aliases. starship prompt. | daily
tmux | Session management on remote servers. | occasional
:::

:::uses-section var(--acc) Stack
axum | HTTP API layer. Tower middleware, clean ergonomics. | primary
tokio | Async runtime. The entire ecosystem depends on it. | primary
sqlx | Postgres client. Runtime-checked queries. | primary
Next.js | App Router, SSR. Portfolio and blog frontend. | active
:::

:::uses-section var(--vio) Hardware
MacBook Pro M2 | Apple Silicon. Static analysis only — can't run Linux ELFs natively. | primary
Yamaha F310 | Acoustic guitar. Learning fingerstyle alongside Hindi songs. | hobby
AirPods Pro | Transparency mode while coding. Noise cancellation for deep work. | daily
:::

:::uses-section var(--acc) Security
Burp Suite | Pro. Intercept, scanner, repeater. Primary bounty tool. | active
Ghidra | Static RE on Apple Silicon. C and x86-64 targets. | weekly
oob-catcher | My own OOB interaction server. Wildcard DNS + HTTP logging. | self-built
nmap | Network scanning and service fingerprinting. | active
:::
"#;

const NOW_MD: &str = r#"## Building

**genuine.dev** — the site you're reading — is done: DB-backed theming and fonts,
a full owner-editable site-identity system (brand, logo/favicon, socials), and the
directive-driven case-study renderer all shipped. Two of the four-project Rust
backend roadmap are done now. Working through the e-commerce platform next.

:::now-status
current project | e-commerce platform | Rust backend roadmap, project 3 of 4 | purple
job hunt | Jan 2027 | targeting DB-infra companies | warn
:::

:::now-progress
NotiQ | 100 | acc
genuine.dev | 100 | blue
e-commerce platform | 0 | purple
Raft KV store | 0 | warn
:::

## Learning

Bug bounty on Bugcrowd — rotating through auth and business logic bugs right now. Reading
CMU 15-445 lecture notes alongside building. Hindi through songs as dual language + singing
practice.

:::now-chips
* bug bounty
* DB internals
Hindi
guitar
:::

## Reading

:::now-reading
var(--acc) | Database Internals | Alex Petrov | ch. 4 of 14 — B-tree internals
var(--vio) | Rust Atomics and Locks | Mara Bos | finished — reference
:::

## Fitness

Calisthenics three times a week — working towards a clean muscle-up. Running 5K twice a
week for baseline cardio. No gym, bodyweight only.

:::now-chips
calisthenics
running
:::

## Not doing

Not doing freelance work. Not doing hackathons or side projects outside the portfolio.
Not on social media other than GitHub. Focused mode until the three case studies ship.
"#;

const RUST_PREP_OWNERSHIP_MD: &str = r#":::quote "The Rust Book, ch. 4"
Ownership is a set of rules that govern how a Rust program manages memory.
:::

Three questions resolve most ownership errors, in order:

1. **Does this value need to outlive the function call?** If yes, don't borrow —
   move it, or clone if the caller still needs their copy.
2. **Do I need to mutate it?** If yes, you need `&mut T`, and the borrow checker
   will enforce that nothing else can read or write it at the same time.
3. **Is it `Copy`?** Small stack types (`i32`, `bool`, tuples of `Copy` types)
   duplicate silently on assignment — no move semantics apply, so half the
   "why did this still work" confusion disappears once you check this first.

## The rules, compressed

- Exactly one owner at a time; assignment *moves* unless the type is `Copy`.
- Any number of `&T` (shared, read-only) **or** exactly one `&mut T` (exclusive,
  read-write) — never both at once, in the same scope.
- A reference cannot outlive the value it points to (that's what lifetimes
  check, not runtime — it's fully erased by the time the binary runs).

:::matrix
| Form | Can read | Can mutate | Aliasing allowed | Cost |
|---|---|---|---|---|
| `T` (owned) | yes | yes | n/a — it's the only copy | move or stack copy |
| `&T` | yes | no | any number, simultaneously | free — just a pointer |
| `&mut T` | yes | yes | exactly one, exclusively | free — just a pointer |
| `Rc<T>` | yes | no | any number, shared ownership | refcount inc/dec |
| `RefCell<T>` | yes | yes (checked at runtime) | any number, but only one active borrow | branch per borrow |
:::

## Move vs. Copy vs. Clone

```rust filename="ownership.rs" highlight="4"
let a = String::from("hi"); // owns heap data
let b = a;                  // moved — `a` is no longer valid
println!("{a}");            // compile error: value borrowed after move
println!("{b}");            // fine
```

Fix it one of three ways, depending on what you actually need:

```rust filename="ownership_fixed.rs"
let a = String::from("hi");
let b = a.clone();      // deep copy — both valid, but you paid for the allocation
let c = &a;              // borrow — `a` still owns it, `c` just reads it
```

:::callout ⚠ "Copy is not Clone"
`Copy` types duplicate *implicitly*, on every assignment, with no method call —
that's exactly why they're restricted to types with no heap allocation and no
`Drop` impl (an `i32`, a `bool`, a tuple of `Copy` types). `Clone` is always
explicit (`.clone()`) because it might be expensive — the compiler will never
insert one for you.
:::

## Lifetimes, briefly

A lifetime is not a duration — it's a *region of code* the compiler proves a
reference stays valid for. You almost never write one until you return a
reference from a function that takes more than one:

```rust filename="lifetimes.rs"
// Without an annotation, the compiler can't tell whether the return value
// borrows from `a` or `b` — `'a` says "whichever the caller passed, the
// output won't outlive it."
fn longest<'a>(a: &'a str, b: &'a str) -> &'a str {
    if a.len() > b.len() { a } else { b }
}
```

## Where people actually get stuck

- **Returning a reference to a local** — the value drops at the end of the
  function; return an owned value (`String`, not `&str`, unless borrowing from
  a parameter) instead.
- **Mutating through a shared reference** — if you have `&T`, you cannot get to
  `&mut T` from it without `RefCell`/`Mutex`, which move the check to runtime
  on purpose.
- **Fighting the borrow checker in a loop** — usually means the loop variable
  is being borrowed and mutated in the same iteration; restructure to collect
  indices first, or use `.iter_mut()` instead of indexing.
- **"Cannot borrow as mutable more than once"** on something that looks like
  two separate borrows — check whether they're actually disjoint fields of a
  struct (the compiler is smarter about this since NLL, but not omniscient)
  or genuinely overlapping.

:::details "When to actually reach for Rc/RefCell/Arc/Mutex"
- **`Rc<T>`** — multiple owners, single-threaded, no mutation needed (or
  mutation only via `RefCell` inside it).
- **`RefCell<T>`** — you need `&mut` access through a shared reference,
  single-threaded; panics at runtime on a conflicting borrow instead of
  refusing to compile.
- **`Arc<T>`** — `Rc`'s multi-threaded sibling; atomic refcounting.
- **`Mutex<T>` / `RwLock<T>`** — `Arc<Mutex<T>>` is the multi-threaded
  equivalent of `Rc<RefCell<T>>`: shared ownership *and* interior mutability,
  safe across threads.

Reach for the plain owned/borrowed forms first — these four exist for the
specific shapes (shared ownership, interior mutability, thread-safety) that
strict ownership can't express directly, not as a default toolkit.
:::

None of this is arbitrary — it's the compiler proving, at zero runtime cost,
that two things are never simultaneously true: mutation and aliasing.
"#;

const DIST_CAP_MD: &str = r#":::quote "Eric Brewer, 2000 PODC keynote"
You can have at most two of Consistency, Availability, and Partition tolerance.
:::

Given a network partition (the **P** you don't get to opt out of — networks
fail), a distributed system must choose between:

- **Consistency** — every read sees the most recent write, or an error.
- **Availability** — every request gets a (non-error) response, even if it's
  not the latest data.

"Pick two" is misleading, because partition tolerance isn't actually optional —
real networks partition. The real choice is **CP vs AP** *during* a partition:

- **CP systems** refuse to serve a request they can't guarantee is current —
  you get an error or a timeout instead of stale data.
- **AP systems** answer anyway, using whatever data the node currently has,
  and reconcile later — you get an answer, possibly stale.

:::matrix
| | Chooses | During a partition | Real example |
|---|---|---|---|
| CP | Consistency over availability | Minority side stops answering | ZooKeeper, etcd, most SQL clusters in sync replication |
| AP | Availability over consistency | Every side keeps answering, may diverge | DNS, Cassandra (default), most CDNs |
| Tunable | Either, per-request | Caller picks the trade-off each time | DynamoDB, Cassandra (`QUORUM` reads/writes) |
:::

## How the theorem actually got proven

:::timeline
2000 Brewer states the conjecture — an informal keynote claim: pick two of three.
2002 Gilbert & Lynch publish a formal proof — for an async network model, giving it real theoretical footing.
2012 Brewer revisits it — partitions are rare and brief, so the real question is what a system does *during* the rare window, not a permanent architectural choice.
:::

## The part people skip

CAP only describes behavior *during* a partition. Outside of one, there's no
tradeoff — you can have consistency and availability simultaneously, because
every node can talk to every other node. The theorem is about a failure mode,
not a permanent architectural ceiling — which is also why "eventually
consistent" is a real, useful middle ground rather than a cop-out: it's an AP
system that bounds *how* stale the data can get once the partition heals.

:::callout ℹ "PACELC — the extension worth knowing"
CAP only talks about behavior during a **P**artition. PACELC adds the other
half: **E**lse (no partition), a system still trades **L**atency for
**C**onsistency — a strongly consistent read across regions is slower than an
eventually-consistent one, partition or not. A system's *full* character is
its answer to both halves, e.g. DynamoDB is PA/EL (available during a
partition, low-latency otherwise), most SQL replicas are PC/EC.
:::

:::details "A concrete CP failure you've probably seen"
A leader-based system (Raft/Paxos-backed) loses contact with the majority of
its cluster. The minority partition — including a former leader — can no
longer commit writes, because it can't confirm a quorum. It has two options:
keep serving reads of possibly-stale data (weakening consistency), or refuse
entirely (`503`, or a client-side timeout) until the partition heals. Refusing
is the CP choice; it's why a Raft-backed config store sometimes just... stops,
instead of quietly serving wrong answers.
:::
"#;

// ── Book: Rust interview prep ────────────────────────────────────────────────

const RUST_PREP_INTRO_MD: &str = r#":::callout ✦ "How to use this"
Five chapters, roughly in interview order: ownership first (it always comes
up), then traits and generics, then concurrency, then a straight Q&A chapter
for the specific questions that keep recurring. Each chapter stands alone —
skip to whichever gap you actually have.
:::

Most Rust interviews aren't testing whether you've memorized syntax — they're
testing whether you can *explain why the compiler is right* when it rejects
something that would compile fine in every other language you've used. That's
a different skill from writing Rust day to day, and it's worth prepping
specifically.

:::matrix
| Chapter | What it actually tests |
|---|---|
| Ownership, borrowing, lifetimes | Whether you can reason about aliasing and mutation without a garbage collector |
| Traits, generics, trait objects | Whether you know what dispatch mechanism your own code is using, and why |
| Concurrency: Send, Sync, async | Whether "fearless concurrency" is a slogan you can back up with a mechanism |
| Common questions | Whether you can give the *short*, correct answer under time pressure |
:::

The chapters build on each other loosely, but the real prep is the same in
every one: don't just recall the rule, be ready to explain the *invariant*
the rule protects. That's the question behind the question.
"#;

const RUST_PREP_TRAITS_MD: &str = r#"Traits are Rust's interface mechanism, but the interview-relevant part is
*how* a trait method actually gets called — because that's a compile-time
decision with a runtime cost attached, and being asked to explain it is one
of the most common trait-related questions.

## Static dispatch (generics)

```rust filename="static_dispatch.rs"
fn print_it<T: std::fmt::Display>(item: T) {
    println!("{item}");
}
```

The compiler **monomorphizes** this — it generates a separate copy of
`print_it` for every concrete `T` it's called with, at compile time. The call
site knows exactly which function to jump to; there's no indirection at
runtime. The cost is binary size (one copy per type used) in exchange for a
direct call and full inlining opportunity.

## Dynamic dispatch (`dyn Trait`)

```rust filename="dynamic_dispatch.rs"
fn print_it(item: &dyn std::fmt::Display) {
    println!("{item}");
}
```

Now there's exactly one `print_it`, and the concrete type is erased behind a
**vtable** — a table of function pointers built at the `&dyn` coercion site.
Calling `item`'s method is a pointer-chase through that table, not a direct
call. This is what makes heterogeneous collections possible —
`Vec<Box<dyn Trait>>` can hold different concrete types behind one interface
— at the cost of that indirection and losing inlining across the call.

:::matrix
| | Static (`impl Trait` / generics) | Dynamic (`dyn Trait`) |
|---|---|---|
| Resolved | Compile time (monomorphized) | Runtime (vtable lookup) |
| Binary size | One copy per concrete type | One copy, shared |
| Call cost | Direct, inlinable | Indirect, one pointer-chase |
| Heterogeneous collections | No — one concrete type per generic instantiation | Yes — `Vec<Box<dyn Trait>>` |
:::

## Object safety

Not every trait can become a `dyn Trait` — a trait is **object-safe** only if
none of its methods return `Self` by value or take generic type parameters,
because a vtable entry needs a fixed, known signature; "return `Self`" has no
fixed size once the concrete type is erased.

:::callout ⚠ "The question behind the question"
If asked "when would you use `dyn` over generics," the answer isn't "when I
don't know the type" — you always know the type at the call site, generic or
not. The real trigger is needing **one collection of mixed concrete types**,
or wanting to compile a plugin-style boundary once instead of monomorphizing
it per caller.
:::
"#;

const RUST_PREP_CONCURRENCY_MD: &str = r#"Two posts put this chapter to work at the sharp end:
[[memory-ordering-in-practice]] and [[tokio-cooperative-scheduling]].

Rust's pitch is "fearless concurrency" — data races are a *compile* error, not
a runtime bug you find in production. Two marker traits are the entire
mechanism behind that claim, and being able to name them (and what they check)
is the single most common concurrency interview question.

## `Send` and `Sync`

- **`Send`** — a type is `Send` if it's safe to move to another thread. Almost
  everything is; the well-known exception is `Rc<T>` (non-atomic refcounting
  — two threads incrementing it concurrently would race).
- **`Sync`** — a type is `Sync` if `&T` is safe to share across threads (i.e.
  `T` is `Send`... for a reference to it). A `Mutex<T>` is `Sync` even when
  `T` isn't, because the mutex itself serializes access.

Both are **auto traits** — the compiler derives them structurally (a struct
is `Send` iff every field is `Send`) rather than requiring a manual `impl`.
You only write `unsafe impl Send` when you're asserting a guarantee the
compiler can't see for itself — a raw pointer wrapped in a type you know is
actually safe to move.

:::callout ⚠ "Why this is a compile error, not a runtime one"
Spawning a thread with non-`Send` data, or sharing non-`Sync` data across
threads, fails to *compile* — `std::thread::spawn`'s bound is `F: Send`. There
is no code path where this reaches production and races at 3am; the compiler
refuses the build first.
:::

## async/await, briefly

`async fn` doesn't spawn a thread or run anything immediately — it returns a
value implementing `Future`, a state machine that does nothing until polled
by an executor (Tokio, in this codebase). `.await` is the point where that
state machine can pause and yield control back to the executor, which is why
async in Rust is cooperative: a long-running `.await`-free stretch of code
blocks the whole worker thread, since nothing forces a yield.

```rust filename="async_basics.rs"
async fn fetch_two() -> (String, String) {
    // Sequential — the second await doesn't start until the first resolves.
    let a = fetch("a").await;
    let b = fetch("b").await;
    (a, b)
}
```

:::details "Why tokio::join! exists"
The sequential version above is correct but wastes the overlap — both fetches
could run concurrently since neither depends on the other's result.
`tokio::join!(fetch("a"), fetch("b"))` polls both futures on the same task,
advancing whichever is ready, so the wall-clock time is roughly the *slower*
of the two instead of the sum.
:::
"#;

const RUST_PREP_QUESTIONS_MD: &str = r#"The dozen questions that keep coming back, with the answer worth actually
giving — short, and aimed at the invariant, not just the rule.

:::details "What's the difference between `String` and `&str`?"
`String` is an owned, growable, heap-allocated buffer. `&str` is a borrowed
view into UTF-8 bytes — could be borrowed from a `String`, a string literal
(`'static` lifetime), or anywhere else. Take `&str` in a function signature
unless you specifically need to own or mutate the data — it accepts both a
`&String` (via deref coercion) and a literal, so it's the more flexible
parameter type.
:::

:::details "What does `?` actually do?"
Early-returns from the function on `Err`/`None`, converting the error type
via `From` if needed (that's what makes `?` work across a chain of different
error types as long as each one has a `From` impl into your function's return
error type). It's sugar for a `match` that either unwraps `Ok`/`Some` or
returns `Err(e.into())`/`None`.
:::

:::details "Why doesn't Rust have exceptions?"
`Result<T, E>` makes the possibility of failure part of the type signature —
the compiler forces you to handle or explicitly propagate it (`?`), rather
than letting a call silently unwind through code that didn't know it could
fail. `panic!` exists for genuinely unrecoverable states, not routine error
handling.
:::

:::details "What's the difference between `unwrap()` and `expect()`?"
Identical behavior — panic on `None`/`Err` — except `expect` takes a custom
message. Neither belongs in library code or production request-handling
paths; both are fine in tests, examples, and startup code where a failure
really should crash the process immediately.
:::

:::details "What is the borrow checker actually preventing?"
Two things being true at once: **mutation** and **aliasing**. Any number of
`&T` can coexist because none of them can mutate; exactly one `&mut T` can
exist because it can, and any other live reference would let you observe a
half-mutated value or invalidate a reference out from under its holder.
:::

:::details "When would you reach for `unsafe`?"
When you need to do something the borrow checker can't prove is safe but you
can — implementing a data structure with raw pointers (a linked list, an
arena), FFI, or a hand-rolled abstraction whose *public* API is still safe
even though its internals aren't. `unsafe` doesn't turn off the borrow
checker everywhere, only for the specific operations it gates (raw pointer
deref, calling another `unsafe fn`, etc.) inside the block.
:::

:::callout ℹ "The meta-answer"
Almost every "why does Rust do X" question has the same shape of answer:
*it moves a class of bug from runtime to compile time, at the cost of the
programmer proving something to the compiler up front.* If you're stuck on
a specific question, that framing is usually the fastest way back to the
right answer.
:::
"#;

// ── Book: Web pentesting notes ───────────────────────────────────────────────

const PENTEST_INTRO_MD: &str = r#":::callout ✦ "Scope and ethics"
Everything in this book assumes an authorized engagement — a signed scope, a
bug-bounty program's published rules, or your own lab. Testing systems you
don't have permission to test is a crime in most jurisdictions regardless of
intent.
:::

A pentest has a shape most people underestimate before their first real
engagement: recon is most of the *time*, the vulnerability itself is often
the fast part, and the report is what the client actually pays for — a
finding nobody can reproduce might as well not exist.

:::matrix
| Chapter | Where it fits |
|---|---|
| Recon & enumeration | Before you touch anything interesting — mapping what's actually there |
| Vulnerability classes | The bugs that show up again and again across real engagements |
| Privilege escalation | After initial access — turning a foothold into the actual objective |
| Reporting | The deliverable — the part that determines whether the work gets acted on |
:::
"#;

const PENTEST_RECON_MD: &str = r#"Recon is the unglamorous majority of a real engagement — most successful
findings trace back to something noticed during enumeration, not a clever
exploit against a hardened target.

## Passive recon (no traffic to the target)

- **DNS enumeration** — subdomains (`subfinder`, certificate transparency logs
  via `crt.sh`) often reveal staging/internal environments never meant to be
  public.
- **Search engine dorking** — `site:target.com filetype:pdf`,
  `site:target.com inurl:admin` — indexed pages the target forgot existed.
  `WHOIS`/ASN lookups map the org's actual IP ranges.
- **Public code/config leaks** — GitHub, exposed `.git` directories, leaked
  API keys in client-side JS bundles.

## Active recon (touches the target)

```bash filename="enum.sh"
# Port + service/version sweep
nmap -sV -sC -p- target.com

# Directory/file brute force against a discovered web service
gobuster dir -u https://target.com -w wordlist.txt -x php,html,json

# Full HTTP-aware crawl + tech fingerprint
whatweb target.com
```

:::callout ⚠ "Noisy vs. quiet"
A full `-p-` Nmap SYN scan is loud — easily logged, sometimes rate-limited or
outright blocked by the target's own defenses. On an engagement with a stated
stealth requirement, start with a narrower, slower scan against known common
ports before escalating.
:::

## What you're actually building

The goal of recon isn't a list of open ports — it's an **attack surface map**:
every service, every subdomain, every parameter that accepts input,
correlated against known CVEs for the versions you found and cross-referenced
against what each service is *for* (an admin panel is worth more attention
than a marketing page). Everything in the next two chapters starts from
that map.
"#;

const PENTEST_VULN_CLASSES_MD: &str = r#"Four vulnerability classes account for a disproportionate share of real
findings. Each is a logic gap, not a "the code has a typo" bug — which is
exactly why they keep recurring across otherwise well-built applications.

## SSRF — Server-Side Request Forgery

The server makes an outbound request using attacker-influenced input (a
"fetch this URL" feature, a webhook target, an image-proxy). If nothing
validates the *resolved* address, the attacker can point it at
`169.254.169.254` (cloud metadata), `localhost`, or an internal-only service
the server can reach but the attacker never could directly.

:::callout ⚠ "The rebinding gotcha"
Validating the hostname at *setup* time isn't enough — a DNS-rebinding
hostname resolves safely during validation, then to an internal address by
the time the actual request fires. The check has to happen against the
resolved IP, at request time, not just once when the config is saved.
:::

## IDOR — Insecure Direct Object Reference

The server checks that a resource *exists*, but not that the caller is
*allowed* to access it — `GET /api/invoices/1042` returns invoice 1042 for
any authenticated user, not just its owner, because the query filters on ID
alone. The fix is always the same shape: every object-fetching query needs
an ownership/authorization clause, not just an existence check.

## SQL injection

Untrusted input reaches a query as part of the query *structure*, not as
data — string-concatenated SQL where a `'` in the input closes the intended
string literal early and lets the rest of the input become executable SQL.
Parameterized queries (bound placeholders, never string interpolation) close
this category entirely; it's a solved problem architecturally, which is why
it still shows up mostly in older code or ORMs used incorrectly.

```sql filename="vulnerable.sql"
-- Never do this — string-built SQL from request input:
SELECT * FROM users WHERE username = '" + input + "'
-- input = "' OR '1'='1" returns every row.
```

## XSS — Cross-Site Scripting

Untrusted input reaches the *browser's* HTML/JS context unescaped, so it
executes as script in another user's session — stealing cookies, forging
actions as that user. Stored XSS (the payload persists in the database and
fires for every future viewer) is more severe than reflected XSS (fires only
for the one crafted link a victim clicks), since it needs no social
engineering per victim.

:::details "Why output encoding, not input validation, is the real fix"
Input validation can reject obviously malicious input, but the same string
can be safe in one output context (plain text) and dangerous in another (an
HTML attribute, a `<script>` block, a URL). The fix that actually closes the
class is encoding *at the point of output*, matched to the specific context
the data is rendered into — a templating engine that auto-escapes by default
gets this right without every call site remembering to.
:::
"#;

const PENTEST_PRIVESC_MD: &str = r#"Initial access is rarely the objective — it's the checkpoint before it. Whatever got
you the shell — an [[idor-via-predictable-ids|IDOR]], an
[[ssrf-to-internal-dashboards|SSRF into an internal dashboard]], or a
[[logic-bugs-in-checkout-flows|checkout logic bug]] — the next question is the same. A
low-privilege shell or a stolen low-privilege token is the start of privilege
escalation, not the finish line.

## Horizontal vs. vertical

- **Horizontal** — same privilege level, different account (another user's
  data or session — most IDOR findings land here).
- **Vertical** — a genuinely higher privilege level (user → admin, or
  unprivileged shell → root/SYSTEM).

## Common vertical escalation vectors (Linux)

```bash filename="privesc_checks.sh"
# What can this user run as another user/root without a password?
sudo -l

# World-writable files owned by root, or SUID binaries worth checking
# against GTFOBins for a known escalation technique.
find / -perm -4000 -type f 2>/dev/null

# Kernel/OS version — cross-reference against known local-root exploits.
uname -a
```

:::callout ℹ "Automate the enumeration, not the judgment"
Tools like `linpeas`/`winpeas` surface the checklist fast — misconfigured
cron jobs, weak file permissions, exploitable services — but interpreting
which finding is actually exploitable in *this* environment is still the
tester's job. A tool flags a hundred maybes; the report should contain the
one or two that were actually proven.
:::

## Web-context privilege escalation

The same idea shows up inside a single application: a regular user finding a
parameter (`role=user` in a hidden form field, an unchecked `is_admin` flag
accepted from the client) that flips them to an admin role — vertical
escalation without ever touching the underlying OS. This is why every
privilege check belongs server-side, derived from the authenticated
session — never trusted from client-supplied input.
"#;

const PENTEST_REPORTING_MD: &str = r#"An unreproducible finding is a wasted finding, no matter how severe the
underlying bug actually is — the report is the actual deliverable of an
engagement, and it's graded on clarity, not on how impressive the exploit
felt to execute.

## What every finding needs

:::matrix
| Section | What goes in it |
|---|---|
| Title | Specific and searchable — "IDOR in invoice endpoint," not "Access control issue" |
| Severity | CVSS score or a documented internal scale, plus the *business* impact in plain language |
| Steps to reproduce | Numbered, literal — exact request, exact parameter, exact expected vs. actual result |
| Evidence | Request/response pairs, screenshots — proof, not just an assertion |
| Remediation | Specific and actionable — "add an ownership check on this query," not "improve access control" |
:::

## Steps to reproduce, done right

```http filename="repro-example.http"
GET /api/invoices/1042 HTTP/1.1
Host: target.com
Authorization: Bearer <token for user A>

# Expected: 403 (invoice 1042 belongs to user B)
# Actual: 200, full invoice body for user B returned
```

A developer should be able to follow this without asking a single follow-up
question. If reproducing it requires context that only exists in your head,
it isn't done yet.

:::callout ⚠ "Severity inflation kills credibility"
Rating every finding "critical" trains the client to stop trusting the
severity field — and the next genuinely critical finding gets the same
skeptical triage as a cosmetic one. Rate honestly, and let the handful of
real criticals stand out precisely because most things aren't rated that way.
:::

:::details "Why remediation advice matters as much as the finding"
A report that says "this is vulnerable" without a concrete fix pushes the
engineering work of figuring out *how* to fix it back onto a team that
already has less security context than you do. "Add an authorization check
comparing the resource's owner_id to the authenticated user_id" gets fixed
in a day; "improve access control" sits in a backlog.
:::
"#;

// ── Book: Distributed systems primer ─────────────────────────────────────────

const DIST_INTRO_MD: &str = r#":::callout ✦ "Four ideas, one primer"
Consistency models, consensus, partitioning, and replication aren't four
unrelated topics — they're four angles on the same underlying problem:
multiple machines, an unreliable network between them, and the need to agree
on *something* anyway.
:::

Every distributed system answers the same question differently: **when the
network fails (and it will), what does the system do?** The four chapters
here build toward a full answer —

:::matrix
| Chapter | Question it answers |
|---|---|
| CAP theorem & consistency models | What trade-off does the system make during a partition? |
| Consensus (Paxos/Raft) | How do multiple machines agree on one value despite failures? |
| Partitioning & sharding | How is data split across machines so no single one is the bottleneck? |
| Replication & PACELC | What's the trade-off *outside* a partition, on every single request? |
:::

Read them in order once, then treat each as a standalone reference — that's
how they're meant to be used after the first pass.
"#;

const DIST_CONSENSUS_MD: &str = r#"Consensus is the problem of getting multiple machines to agree on one value —
who's the leader, what the next entry in a log is — despite some of them
being slow, crashed, or lying. It sounds simple and is famously not; entire
careers exist around getting this exactly right.

## Why it's hard

A naive "ask everyone, take the majority answer" approach breaks the moment
messages can be delayed, lost, or arrive out of order — which, on a real
network, they eventually will. A node can't distinguish "the leader is slow"
from "the leader crashed" from "the network dropped the message" using local
information alone; consensus protocols exist specifically to make a
*correct* decision anyway.

## Paxos — the original, and the reason it has a reputation

Paxos proves consensus is solvable under these conditions, but the algorithm
itself is notoriously difficult to reason about and implement correctly — a
famous line from its own authors is that most engineers who think they've
implemented it correctly haven't. Its core mechanism: a proposer solicits
promises from a majority of acceptors before a value can be chosen, so any
two chosen values are guaranteed to share at least one acceptor in common —
which is what prevents two different values from both being "chosen."

## Raft — the same guarantees, designed to be understandable

Raft was explicitly designed as a more approachable alternative to Paxos,
decomposing consensus into three separable sub-problems:

:::matrix
| Sub-problem | What it handles |
|---|---|
| Leader election | Exactly one node is leader at a time, via randomized election timeouts that avoid split votes |
| Log replication | The leader is the only one who appends new entries; followers replicate in order |
| Safety | A candidate can't win election without holding all committed entries — via each vote confirming the candidate's log is at least as up-to-date |
:::

:::callout ℹ "Why leader election uses randomized timeouts"
If every follower waited the exact same fixed timeout before starting an
election, they'd all become candidates simultaneously, splitting the vote
and forcing a retry — repeatedly, in the worst case. A randomized timeout
per node means one candidate almost always starts first and wins before
others time out.
:::

## The core guarantee, either way

Once a majority of nodes has durably stored an entry, it's **committed** —
guaranteed to survive any future leader change, because any future leader
must have been elected by a majority that includes at least one node holding
that entry. This is the same "majority overlap" trick Paxos uses, just
packaged into an easier-to-reason-about state machine.
"#;

const DIST_PARTITIONING_MD: &str = r#"Worked example first, if you prefer code to prose:
[[consistent-hashing-virtual-nodes]].

Once a dataset outgrows one machine, it has to be split — **partitioned** (or
"sharded") across many. The hard part isn't the initial split; it's what
happens when a machine joins or leaves afterward.

## Naive hashing breaks on resize

```text filename="naive-hash.txt"
node = hash(key) % N   // N = number of nodes
```

This works until `N` changes. Adding or removing one node changes `% N` for
*almost every key* — a near-total reshuffle of data across the whole
cluster, which is exactly the operation you want to avoid on every routine
scaling event.

## Consistent hashing

Map both nodes and keys onto the same **hash ring** (a fixed circular
keyspace). A key belongs to the first node found walking clockwise from its
position. Adding or removing a node now only reassigns the keys between it
and its immediate neighbor on the ring — everyone else's ownership is
untouched.

:::callout ℹ "Why virtual nodes exist"
A handful of real nodes placed randomly on the ring load-balances poorly by
luck of the draw — one node's arc might be much larger than another's. Giving
each real node ~100-200 *virtual* positions on the ring averages this out:
more, smaller arcs per node means the law of large numbers keeps the total
load roughly even, without needing perfectly even placement by hand.
:::

## What you're actually trading off

:::matrix
| | Naive `hash % N` | Consistent hashing |
|---|---|---|
| Adding/removing a node | ~100% of keys reassigned | ~1/N of keys reassigned |
| Load balance | Even, but fragile | Even with enough virtual nodes |
| Implementation complexity | Trivial | A ring structure + virtual node bookkeeping |
:::

The reshuffle cost is the entire reason consistent hashing exists — everything
else about it follows from minimizing that one operation.
"#;

const DIST_REPLICATION_MD: &str = r#"CAP describes the rare case — an actual network partition. **PACELC**
(Abadi, 2010) extends it to the case that's true on literally every request:
even with no partition at all, a system still trades latency for consistency.

:::quote "The PACELC formulation"
If Partitioned: trade-off between Availability and Consistency;
Else: trade-off between Latency and Consistency.
:::

## Why this half matters more, day to day

A partition is rare and brief. The **Else** branch — normal operation — is
what a system spends nearly all its time in, and it still has a real choice
to make on every write: replicate synchronously to every replica before
acknowledging (strong consistency, higher latency), or acknowledge after the
local write and replicate asynchronously (lower latency, a window where a
reader on another replica sees stale data).

## Where real systems land

:::matrix
| System | Partition behavior | Normal-operation behavior | PACELC class |
|---|---|---|---|
| DynamoDB (default) | Stays available, may return stale reads | Low latency, eventual consistency | PA/EL |
| A SQL cluster in sync replication | Minority stops accepting writes | Waits for replica ack — higher latency, strong consistency | PC/EC |
| Cassandra (tunable `QUORUM`) | Configurable per query | Configurable per query | Caller's choice, PA/EL or PC/EC |
:::

:::details "Why 'eventually consistent' is a real design, not a shrug"
An AP/EL system doesn't give up on correctness — it bounds *how* stale a
read can be (typically milliseconds to seconds under normal operation) in
exchange for never blocking a write on a slow or unreachable replica. The
guarantee is precise — "every replica converges to the same value absent new
writes" — it's just a different guarantee than "every read sees the latest
write," not an absence of one.
:::

Replication strategy is really a bet on which failure mode is cheaper for
your application: a slow write, or a stale read. Neither is free — the
question PACELC forces is which one you'd rather pay for.
"#;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_old_home_layout_is_recognised_by_its_retired_directives() {
        let old_home = "Focus Backend\n\n:::home-divider\n:::\n\n:::featured-articles\n:::\n";
        assert!(uses_retired_home_directives(old_home));
        assert!(!uses_retired_home_directives(HOME_MD));
    }

    const ALL_WIKI_MD: &[&str] = &[
        RUST_PREP_INTRO_MD,
        RUST_PREP_OWNERSHIP_MD,
        RUST_PREP_TRAITS_MD,
        RUST_PREP_CONCURRENCY_MD,
        RUST_PREP_QUESTIONS_MD,
        PENTEST_INTRO_MD,
        PENTEST_RECON_MD,
        PENTEST_VULN_CLASSES_MD,
        PENTEST_PRIVESC_MD,
        PENTEST_REPORTING_MD,
        DIST_INTRO_MD,
        DIST_CAP_MD,
        DIST_CONSENSUS_MD,
        DIST_PARTITIONING_MD,
        DIST_REPLICATION_MD,
    ];

    /// The editor reads and writes Markdown through `render::editor`. Whatever it rewrites
    /// (list markers, escaping, wikilink spelling) must not change what readers see.
    #[test]
    fn editor_round_trip_renders_every_seed_document_identically() {
        let renderer = MarkdownRenderer::new();
        let corpus = [
            LOCKFREE_PART1_MD,
            LOCKFREE_PART2_MD,
            SSRF_MD,
            SKIP_LOCKED_MD,
            CONSISTENT_HASH_MD,
            EXPLAIN_MD,
            IDOR_MD,
            TOKIO_SCHED_MD,
            RAFT_MD,
            PIN_MD,
            BPF_MD,
            SWIM_MD,
            CHECKOUT_MD,
            MEMORY_ORDER_MD,
            POOLING_MD,
            PARSER_LEXER_MD,
            PARSER_RD_MD,
            PARSER_AST_MD,
            PARSER_PRATT_MD,
            PARSER_RECOVERY_MD,
            PARSER_AMBIGUITY_MD,
            PARSER_RESILIENT_MD,
            PARSER_TESTING_MD,
            TERMINAL_BLOCKS_MD,
            LRU_ARENA_MD,
            HOME_MD,
            USES_MD,
            NOW_MD,
            RUST_PREP_OWNERSHIP_MD,
            DIST_CAP_MD,
            RUST_PREP_INTRO_MD,
            RUST_PREP_TRAITS_MD,
            RUST_PREP_CONCURRENCY_MD,
            RUST_PREP_QUESTIONS_MD,
            PENTEST_INTRO_MD,
            PENTEST_RECON_MD,
            PENTEST_VULN_CLASSES_MD,
            PENTEST_PRIVESC_MD,
            PENTEST_REPORTING_MD,
            DIST_INTRO_MD,
            DIST_CONSENSUS_MD,
            DIST_PARTITIONING_MD,
            DIST_REPLICATION_MD,
        ];
        for md in corpus {
            let written = render::editor::to_markdown(&render::editor::parse_markdown(md));
            // The editor joins soft-wrapped lines; a newline and a space render alike in HTML.
            let collapse = |html: String| html.split_whitespace().collect::<Vec<_>>().join(" ");
            let before = collapse(renderer.render(md, &NoLinkTargets).html);
            let after = collapse(renderer.render(&written, &NoLinkTargets).html);
            if before != after {
                let at = before
                    .bytes()
                    .zip(after.bytes())
                    .take_while(|(a, b)| a == b)
                    .count();
                let from = at.saturating_sub(200);
                panic!(
                    "round trip changed the page:\nBEFORE …{}\nAFTER  …{}",
                    &before[before.floor_char_boundary(from)
                        ..before.floor_char_boundary((at + 200).min(before.len()))],
                    &after[after.floor_char_boundary(from)
                        ..after.floor_char_boundary((at + 200).min(after.len()))]
                );
            }
            let again = render::editor::to_markdown(&render::editor::parse_markdown(&written));
            assert_eq!(written, again, "a second round trip changed the Markdown");
        }
    }

    // Guards against exactly the bug that shipped once already: a wrong colon
    // count (`::::` instead of `:::`) on a directive fence doesn't error, it
    // just leaves the raw fence text sitting in the rendered HTML.
    #[test]
    fn wiki_seed_content_has_no_leaked_directive_fences() {
        let renderer = MarkdownRenderer::new();
        for md in ALL_WIKI_MD {
            let out = renderer.render(md, &NoLinkTargets);
            assert!(
                !out.html.contains(":::"),
                "a directive fence leaked into rendered HTML: {}",
                out.html
            );
        }
    }

    // Also guards against the bug that shipped once already: a multi-line
    // timeline entry (a wrapped paragraph instead of one line per entry)
    // doesn't error, it just mangles into broken entries silently.
    #[test]
    fn wiki_seed_content_renders_its_directives() {
        let renderer = MarkdownRenderer::new();
        let rust_out = renderer.render(RUST_PREP_OWNERSHIP_MD, &NoLinkTargets);
        assert!(
            rust_out.html.contains("<table>"),
            "matrix directive should render a table"
        );
        assert!(
            rust_out.html.contains("pullquote"),
            "quote directive should render a pullquote"
        );

        let cap_out = renderer.render(DIST_CAP_MD, &NoLinkTargets);
        assert!(
            cap_out.html.contains("class=\"timeline\""),
            "timeline directive should render"
        );
        assert!(
            cap_out.html.contains("<details"),
            "details directive should render"
        );

        let recon_out = renderer.render(PENTEST_RECON_MD, &NoLinkTargets);
        assert!(
            recon_out.html.contains("data-copy="),
            "code fence should render with a copy button"
        );
    }
}
