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

/// Creates the seed series and places their parts. An existing series is left
/// as the owner arranged it, except on a refresh, which re-places every part
/// (the upserts above take each post out of its series). A series the owner
/// deleted is not recreated.
async fn seed_series(pool: &PgPool, mode: SeedMode) -> Result<(), AppError> {
    let series_repo = PgSeriesRepository::new(pool.clone());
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
        if !exists || matches!(mode, SeedMode::Upsert) {
            let parts: Vec<String> = seed
                .parts
                .iter()
                .map(|(slug, _)| (*slug).to_owned())
                .collect();
            set_series_parts(pool, &series.slug, &parts, None).await?;
            label_series_parts(pool, seed.parts).await?;
        }
    }
    Ok(())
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
        series: None,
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

/// Whether the seed's body should replace the stored document's: the seed has changed since it last wrote this
/// document and the owner has not edited it since. An owner's edit always wins; a stale seed never does.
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

async fn seed_body_replaces(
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

async fn record_seed_body(pool: &PgPool, ledger_key: &str, markdown: &str) -> Result<(), AppError> {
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

const LOCKFREE_PART1_MD: &str = r#"A compare-and-swap only checks a pointer's *value* — not its history. That gap
is the **ABA problem**, and it's the reason a naive lock-free stack corrupts under
contention.

## The ABA problem

```rust filename="queue.rs" highlight="3"
loop {
    let head = self.head.load(Ordering::Acquire);
    let next = unsafe { (*head).next };  // danger lives here
    if self.head.compare_exchange(head, next, Acquire, Relaxed).is_ok() {
        break;
    }
}
```

:::aside 🦀 "Ferris' hot tip"
If you free that node between the `load` and the `compare_exchange`, another
thread can reuse the exact same address — same pointer value, totally different
node. CAS says "looks fine!" and you've corrupted the queue. That's ABA.
:::

## Why tagging works

crossbeam attaches a generation counter to each pointer. The CAS now compares
`(pointer, tag)` together, so a recycled address with a bumped tag fails the
swap — exactly what we want.

:::callout ⚠ "Gotcha"
Tagging needs spare bits in the pointer (alignment) or a double-width CAS. On
64-bit with 8-byte alignment you get 3 low bits for free — usually enough.
:::

## Takeaways

- Lock-free ≠ wait-free. Our queue is lock-free; a thread can spin indefinitely
  if others keep succeeding.
- ABA is silent — the code compiles and *mostly* works in tests.
- Reach for `crossbeam-epoch` before rolling your own — which is exactly what
  [the next post](/writing/reclaiming-memory-hazard-pointers-vs-epochs) is about.
"#;

const LOCKFREE_PART2_MD: &str = r#"The queue from [part one](/writing/writing-a-lock-free-queue-from-scratch) works —
until you try to `free` a popped node. Who guarantees no other thread still holds
a pointer to it? That's the **memory reclamation** problem, and it has two classic
answers.

## Hazard pointers

Each thread publishes the pointers it's currently dereferencing into a shared,
per-thread "hazard" slot. A node can only be freed once no hazard slot references
it.

:::callout ℹ "The trade-off"
Hazard pointers give tight, predictable memory bounds — at most `O(threads × K)`
unreclaimed nodes. The cost is a memory fence on *every* access to publish the
hazard, which hurts read-heavy workloads.
:::

## Epoch-based reclamation

Threads advance through global *epochs*. Retired nodes are stashed in per-epoch
bags and only freed once every thread has moved two epochs past the retirement.

```rust filename="reclaim.rs" highlight="2,3"
let guard = epoch::pin();              // enter the current epoch
let shared = self.head.load(Acquire, &guard);
guard.defer_destroy(shared);           // freed once all threads advance
```

:::aside 🦀 "Ferris' hot tip"
Epoch reclamation is what `crossbeam-epoch` uses under the hood. Pinning is cheap
(a single atomic), which is why it usually wins for general-purpose structures.
:::

## Which one?

:::cards
:::card worker "Hazard pointers" "owns: bounded memory"
- read fence per access
- tight memory bound
Best when you must cap unreclaimed memory hard — allocators, embedded systems.
:::
:::card queue "Epoch-based" "owns: throughput"
- cheap pinning
- deferred batch free
Best for general-purpose structures where a brief reclamation lag is fine.
:::
:::

The short version: **epochs for throughput, hazard pointers for bounded memory.**
"#;

const SSRF_MD: &str = r#"Server-Side Request Forgery turns *your* server into *my* HTTP client. Point it at
`169.254.169.254` and a cloud metadata service hands over credentials. Here's a
real-shaped walkthrough of how a benign-looking feature became a full read of an
internal network. It starts where every engagement does — [[recon-and-enumeration]] —
and ends in the write-up rules from [[writing-a-report-that-gets-read]].

## The entry point

A "link preview" endpoint fetched any URL the user submitted and rendered its
`<title>` and `og:image`. Classic SSRF surface.

```http filename="request.http" highlight="2"
POST /api/preview HTTP/1.1
{ "url": "http://169.254.169.254/latest/meta-data/iam/security-credentials/" }
```

:::callout ⚠ "Why this is dangerous"
The metadata endpoint requires no authentication — it trusts the network position.
A server that fetches attacker-controlled URLs *is* that trusted position.
:::

## Escalation path

:::timeline
1 Confirm SSRF — fetch a server you control, see the request land.
2 Probe internal ranges — 169.254.169.254, 10.0.0.0/8, localhost ports.
3 Read IAM creds — temporary keys from the metadata service.
4 Pivot — use the keys against internal dashboards and S3.
:::

## The fix

:::cards
:::card gateway "Allowlist" "owns: which hosts are reachable"
- deny RFC-1918
- deny link-local
Resolve the host, check the *resolved IP* against a denylist — not the string.
:::
:::card delivery "IMDSv2" "owns: metadata hardening"
- require a session token
- hop limit = 1
Session-token metadata defeats the simplest SSRF-to-credentials chain.
:::
:::

:::aside 🔒 "Disclosure note"
This composite walkthrough is for education and authorized testing only. Never
point these techniques at infrastructure you don't have written permission to test.
:::
"#;

const SKIP_LOCKED_MD: &str = r#"You don't always need Kafka. For a lot of workloads, Postgres *is* the queue — and
`SKIP LOCKED` is the one keyword that makes it work under concurrency.

## The whole queue

```sql filename="dequeue.sql" highlight="3,4"
UPDATE jobs SET status = 'claimed'
WHERE id = (
    SELECT id FROM jobs WHERE status = 'pending'
    ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1
)
RETURNING *;
```

## Why it doesn't block

Without `SKIP LOCKED`, two workers running this query at once would serialize:
the second blocks on the first's row lock. With it, the second worker *skips* any
row already locked and grabs the next available one.

:::callout ℹ "The mental model"
`FOR UPDATE` says "lock these rows." `SKIP LOCKED` adds "...and ignore the ones
someone else already locked." Together they give you contention-free, concurrent
dequeue with zero coordination.
:::

:::aside 🦀 "Ferris' hot tip"
Pair this with `LISTEN/NOTIFY` to wake workers on insert instead of polling. Push
for latency, pull (this query) for correctness. That combo is the heart of every
Postgres-native queue — Graphile Worker, River, and NotiQ.
:::

## When to reach for a real broker

- Throughput beyond what a single primary can sustain.
- Cross-region replication of the queue itself.
- Fan-out to many independent consumer groups.

Until then, the database you already operate is one `SKIP LOCKED` away from being
a perfectly good job queue.
"#;

const CONSISTENT_HASH_MD: &str = r#"Consistent hashing shows up in every distributed systems interview — and in
production at NotiQ, Cassandra, and Dynamo-shaped stores. The
idea is simple; the *details* (virtual nodes, bounded loads, rebalancing) are where
teams actually lose sleep. The primer chapter
[[partitioning-sharding-and-consistent-hashing]] covers the shape; this post is the
implementation.

## The naive problem

Modulo hashing (`hash(key) % N`) is easy until `N` changes. Add a worker and almost
every key moves — a thundering herd of cache misses and shard migrations.

Consistent hashing maps keys and nodes onto a ring. When a node leaves, only keys
*near* that node on the ring need to move — not the whole keyspace.

## Virtual nodes

One physical machine as a single point on the ring is a hotspot magnet: remove it and
its entire arc lands on one successor.

**Virtual nodes** (vnodes) spread each physical worker at many points on the ring:

:::callout ℹ "The 150 heuristic"
Cassandra's default of ~150 vnodes per host is a well-studied compromise — enough
spread to avoid hot successors, not so many that metadata overhead dominates.
Tune for your skew, not for folklore.
:::

## What to watch in production

:::cards
:::card ring "Rebalance cost" "owns: migration bandwidth"
- measure keys moved per topology change
- throttle background transfers
A ring change during peak traffic without rate limits is an outage.
:::
:::card worker "Hot keys" "owns: skew"
- salting / sub-sharding
- separate hot-key cache tier
Hashing doesn't fix popularity — it only spreads *average* load.
:::
:::

When you're building membership + routing, pair consistent hashing with a gossip layer
(see [SWIM gossip](/writing/swim-gossip-membership-basics)) so the ring view converges
without a single coordinator.
"#;

const EXPLAIN_MD: &str = r#"The first time someone runs `EXPLAIN ANALYZE` on a slow query, they either panic
at **Seq Scan** or celebrate **Index Scan** without reading the numbers. Both reactions
are wrong often enough to hurt.

## Start with actual time

```sql filename="explain.sql" highlight="1"
EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
SELECT * FROM posts WHERE topic = 'rust' ORDER BY published_at DESC LIMIT 20;
```

`ANALYZE` runs the query; `BUFFERS` tells you whether you're hitting shared buffers
or disk. *Wall time* and *rows* matter more than the operator name.

## Seq scan vs index scan

:::aside 🦀 "Ferris' hot tip"
Postgres may choose a seq scan when it expects to read a large fraction of the table
anyway — an index lookup + heap fetch for half the rows is *more* expensive than one
sequential pass. Small tables almost always seq scan.
:::

## Red flags in the plan

:::timeline
1 **Nested Loop** with huge row estimates on the inner side — missing index or stale stats.
2 **Sort** on millions of rows — consider an index that matches `ORDER BY`.
3 **Buffers: read=… written=…** dominated by `read` — you're IO-bound, not CPU-bound.
4 **Planning time** spikes — check for prepared-statement churn or pooler mode mismatches (see [pooling pitfalls](/writing/postgres-connection-pooling-pitfalls)).
:::

## Fix order

1. `ANALYZE` / autovacuum health — bad stats lie to the planner.
2. Indexes that match filter + sort columns.
3. Query shape — fewer round trips beats micro-optimizing operators.

`EXPLAIN` is a conversation with the planner, not a scoreboard.
"#;

const IDOR_MD: &str = r#"Insecure Direct Object Reference (IDOR) sounds like "broken access control" because
it is — but in bug bounty programs it often shows up as **perfectly valid UUIDs** in
URLs and APIs that never ask *"does this user own this object?"* It's one of the four
classes in [[common-web-vulnerability-classes]], and the one that survives the longest
in production.

## The pattern

```http filename="request.http" highlight="1"
GET /api/v1/invoices/7c9e6679-7425-40de-944b-e07fc1f90ae7 HTTP/1.1
Authorization: Bearer <user-a-token>
```

User A's token. User B's invoice ID. If the response is 200 with B's PDF, you have
IDOR — not "UUID guessing," just missing authorization.

:::callout ⚠ "Why UUIDs don't save you"
UUIDs are identifiers, not secrets. They leak in emails, analytics, referrers, and
browser history. Security through obscurity fails the moment one ID crosses a trust boundary.
:::

## How to hunt it

:::timeline
1 Create two accounts — low-privilege "victim" and your tester account.
2 Capture object IDs from the victim session (export, share link, notification email).
3 Replay requests from the tester session with the victim's IDs.
4 Mutate verbs — `GET` might be locked down while `PATCH` or `DELETE` isn't.
:::

## The fix

:::cards
:::card gateway "Authorize on every handler" "owns: object ownership"
- resolve resource → owner tenant/user
- deny by default
Middleware auth ≠ resource auth. Check ownership *after* you load the row.
:::
:::card delivery "Opaque IDs at the edge" "owns: public references"
- signed tokens / capability URLs
- separate internal vs external IDs
Defense in depth — but never skip server-side checks.
:::
:::

For a network-layer cousin of "trust the wrong boundary," see [SSRF walkthrough](/writing/ssrf-to-internal-dashboards).
"#;

const TOKIO_SCHED_MD: &str = r#"Tokio feels like magic until one task runs a 200ms CPU loop on a worker thread and
every other future on that worker stalls. Async Rust is **cooperative** — tasks must
yield explicitly or at await points — see [[concurrency-send-sync-and-async]] for what
`async fn` desugars to before any of this applies.

## Workers and the run queue

Each Tokio worker thread pulls tasks from a local queue (and occasionally steals from
siblings). There's no preemption: a future that never awaits monopolizes its worker.

```rust filename="bad-task.rs" highlight="3-5"
async fn poison() {
    loop {
        heavy_cpu(); // no .await — blocks the worker
    }
}
```

:::callout ⚠ "Gotcha"
`block_in_place` and `spawn_blocking` exist for a reason — don't call blocking IO or
long CPU work inside async fn bodies without them.
:::

## Task budgets (Tokio 1.x+)

Tokio can **stop polling** a task after a budget expires, forcing other tasks on the
same worker to run. This mitigates starvation but doesn't replace good hygiene.

:::aside 🦀 "Ferris' hot tip"
If you're CPU-bound, use `rayon` or a dedicated thread pool. Async is for waiting,
not for saturating cores — that's what threads are for.
:::

## Checklist

- Await at natural boundaries; chunk long loops with `yield_now().await`.
- Move blocking work to `spawn_blocking`.
- Watch p99 latency when load mixes fast handlers with heavy ones — starvation shows up
  as tail latency, not average CPU.

Pinning and self-referential futures interact with this model too — see [Pin in practice](/writing/rust-pin-and-self-referential-structs).
"#;

const RAFT_MD: &str = r#"Raft exists because Paxos is correct and unreadable. Leader election is the piece
everyone sketches on a whiteboard and then gets subtly wrong in code. For why consensus
is needed at all, start with [[consensus-paxos-raft-and-leader-election]] and the
consistency models in [[cap-theorem-and-consistency-models]].

## Roles and terms

Each server is follower, candidate, or leader. **Terms** are logical clocks — a stale
leader's writes must be rejected once a newer term has begun.

## Election in one pass

:::timeline
1 Follower times out (no heartbeat from leader) → becomes **candidate**, increments term, votes for self.
2 Sends `RequestVote` RPCs to peers; needs a **majority** to win.
3 Winner becomes leader; sends heartbeats; followers accept append entries.
4 Loser or split vote → new election after randomized timeout.
:::

## Split votes aren't failure

If two candidates split the vote, *no* leader is chosen — and that's correct. Randomized
election timeouts make another round likely to pick a single winner.

```rust filename="election.rs" highlight="4-6"
if self.state == State::Candidate && votes_received > quorum {
    self.state = State::Leader;
    self.send_heartbeats();
}
```

:::callout ℹ "The mental model"
Raft trades availability during partitions for understandability. You still need
application-level conflict handling — consensus replicates an ordered log, not your
business rules.
:::

## Where it shows up

etcd, TiKV, and countless homework implementations. NotiQ uses
Postgres advisory locks for scheduler leadership — a different tool, same *"one
decider"* shape. For membership before consensus, see [SWIM gossip](/writing/swim-gossip-membership-basics).
"#;

const PIN_MD: &str = r#"`Pin` is the type that makes people bounce off async Rust. It's not ceremony for
its own sake — it's how the language keeps **self-referential structs** (most async
state machines) from moving in memory while pointers inside them still point inward.

## The problem

```rust filename="self-ref.rs" highlight="2-3"
struct Bad {
    slice: [u8; 4],
    ptr: *const u8, // would point into slice if we built it wrong
}
```

If `Bad` moved, `ptr` would dangle. Async futures often embed pointers into their
own stack frame — same issue, bigger scale.

## Pin breaks the move

`Pin<P>` promises not to move the pointee (unless `Unpin`). The compiler then allows
safe APIs that rely on a stable address.

:::aside 🦀 "Ferris' hot tip"
Most types are `Unpin` — ordinary structs move freely. Pin matters for generated future
state machines and manual self-referential code. You'll feel it in `async` traits and
some stream adapters long before you write Pin yourself.
:::

## Practical guidance

:::cards
:::card stack "When you need Pin" "owns: stable address"
- async state machines
- intrusive lists / self-referential buffers
If you're not building those, you probably import Pin because a trait requires it.
:::
:::card heap "When you don't" "owns: everyday Rust"
- `Box<T>` + no internal pointers into self
- data moved by value only
Don't Pin everything "just in case."
:::
:::

For the concurrency story that makes all this matter, start with [lock-free part one](/writing/writing-a-lock-free-queue-from-scratch).
"#;

const BPF_MD: &str = r#"eBPF started as "run tiny programs in the kernel safely." For observability, **kprobes**
let you attach at function entry/return and export histograms without a custom kernel
module — until you overdo it and measure the observer more than the system.

## What a kprobe gives you

Attach to `tcp_sendmsg`, record timestamp delta to userspace, aggregate p99 latency.
No recompile, no `printk` spam — verifier-checked bytecode instead.

```c filename="latency.bpf.c" highlight="1"
SEC("kprobe/tcp_sendmsg")
int BPF_KPROBE(tcp_sendmsg_entry) {
    // store start ts keyed by pid/tid
    return 0;
}
```

:::callout ⚠ "Gotcha"
Probes run in kernel context on hot paths. Heavy maps, string formatting, or unbounded
loops fail verification or cost more than the syscall you're measuring.
:::

## When BPF beats strace

- Production-safe sampling at high QPS.
- Aggregated metrics in-kernel (histograms, per-cgroup counts).
- No stop-the-world attach to every process.

When you need full argument capture or userspace stacks only, `perf` / `eBPF` stack
walkers / `tokio-console` may be simpler starting points.

:::aside 🦀 "Ferris' hot tip"
Start with off-the-shelf tools (`bpftrace`, `bcc`) before writing C. Custom probes
shine when you have a specific kernel boundary and a SLO to defend — not for hello world.
:::

Pair latency tracing with [reading EXPLAIN](/writing/reading-postgres-explain-analyze) on
the database side — most "mystery slowness" is two hops, not one.
"#;

const SWIM_MD: &str = r#"Heartbeats through a central server don't scale: the coordinator becomes a SPoF and
a fan-in bottleneck. **SWIM** (Scalable Weakly-consistent Infection-style Process group
Membership) spreads failure detection with gossip — the same family NotiQ
uses for worker membership.

## Ping → ack → suspect

Each node periodically picks a random peer and sends a **ping**. No ack within timeout?
**Indirect probe**: ask other nodes to ping the target. Still silent? Mark **suspect**,
then propagate via infection-style gossip.

## The false-positive knob

Aggressive timeouts catch failures fast but flag healthy nodes on slow networks.
Conservative timeouts delay failover. There is no free lunch — only a tunable trade-off.

:::callout ℹ "The mental model"
SWIM gives you *eventually consistent membership* — not a linearizable registry.
Your routing layer (consistent hash ring, load balancer) must tolerate brief disagreement.
:::

## Ops checklist

:::timeline
1 Set probe intervals from **p99 network RTT**, not mean.
2 Cap gossip fan-out — infection-style, not broadcast storms.
3 On suspect → confirm before draining — flapping nodes hurt more than slow detection.
4 Log *why* a node was marked (direct vs indirect timeout) — postmortems need it.
:::

For where membership meets data placement, read [consistent hashing](/writing/consistent-hashing-virtual-nodes).
For consensus *after* you know who's alive, [Raft election](/writing/raft-leader-election-walkthrough).
"#;

const CHECKOUT_MD: &str = r#"Logic bugs pay bounties when authorization holds but **business rules don't**. Checkout
flows are gold: price, quantity, coupons, and shipping interact — and the UI is rarely
the source of truth.

## Classic shapes

:::cards
:::card cart "Negative quantity" "owns: cart arithmetic"
- `-1` × price → credit
- integer overflow on totals
Server must recompute totals; never trust client JSON.
:::
:::card gateway "Coupon stacking" "owns: discount rules"
- apply expired code via replay
- stack incompatible promos via parameter pollution
State machine for discounts, not nested `if`s in one handler.
:::
:::

## How to test safely

Capture the checkout API with two accounts. Replay with:

- swapped `product_id` to a cheaper SKU while keeping displayed name metadata.
- `quantity: 0` or fractional values if the schema is loose.
- race double-submit on payment intent creation.

:::callout ⚠ "Why this isn't IDOR"
IDOR is "access someone else's object." Logic bugs are "access your own cart with
rules the developer forgot." Both pay; the hunt looks different. See [IDOR patterns](/writing/idor-via-predictable-ids) for the other side.
:::

## Fix posture

Single **pricing service** (or function) used by cart, checkout, and receipts. Property
tests on invariants: total ≥ 0, discounts ≤ subtotal, inventory non-negative.
"#;

const MEMORY_ORDER_MD: &str = r#"The Rust memory model docs are precise and cold. On a hot path you need a smaller
question: *what synchronization does this atomic actually guarantee?*

This is part three of the [lock-free series](/writing/writing-a-lock-free-queue-from-scratch) —
after [ABA/tagging](/writing/writing-a-lock-free-queue-from-scratch) and [reclamation](/writing/reclaiming-memory-hazard-pointers-vs-epochs).
The marker traits underneath all of it are covered in
[[concurrency-send-sync-and-async|Send, Sync, and async]].

## The three you use daily

:::cards
:::card worker "Relaxed" "owns: atomicity only"
- counters, statistics
- no cross-thread ordering
Cheapest. Don't use for publishing a pointer others will dereference.
:::
:::card queue "Acquire / Release" "owns: publish-subscribe"
- Release store after writing data
- Acquire load before reading it
The default pattern for lock-free handoff.
:::
:::card ring "SeqCst" "owns: global order"
- rare in app code
- debugging heisenbugs
Strongest, slowest. Reach for it when weaker orders fail and you need proof.
:::
:::

## A handoff that works

```rust filename="handoff.rs" highlight="4-5"
data.write(payload);
ready.store(true, Ordering::Release);

if ready.load(Ordering::Acquire) {
    let v = data.read();
}
```

:::aside 🦀 "Ferris' hot tip"
If you're mixing atomics and mutexes on the same data, stop — pick one story. Hybrid
"mostly lock-free" code is where ordering bugs hide for months.
:::

## When to read the spec

Before you ship a general-purpose concurrent crate. Before you argue on Twitter.
For application queues and metrics, Acquire/Release + `crossbeam` gets you home.
"#;

const POOLING_MD: &str = r#"Connection poolers (PgBouncer, RDS Proxy, serverless Postgres) fix "too many connections"
and create a new class of **works on my laptop** bugs. Most of them involve transactions,
prepared statements, and which pool *mode* you're in.

## Session vs transaction pooling

**Session mode** — one server connection per client for the whole client session. Safest;
least multiplexing.

**Transaction mode** — server connection assigned only for the duration of a transaction.
Between transactions, session state (prepared statements, `SET`, temp tables) is lost or
shared wrongly.

:::callout ⚠ "Gotcha"
ORMs that prepare statements implicitly + PgBouncer transaction pooling = `prepared statement
"foo" does not exist` at 3am under load.
:::

## Symptoms under load

:::timeline
1 Intermittent `42P05` / missing prepared statement — pool mode mismatch.
2 `SET search_path` or timezone "randomly" wrong — session state leaked across clients.
3 Idle-in-transaction timeouts — long requests hold pool slots; everything else queues.
4 Planner surprises after deploy — new query shapes without updated stats (see [EXPLAIN](/writing/reading-postgres-explain-analyze)).
:::

## Practical defaults

- App servers → **session mode** unless you truly understand transaction pooling.
- Use PgBouncer `pool_mode = session` for ORMs; transaction mode for stateless micro-handlers only.
- Size pools from **Postgres `max_connections`**, not "one pool entry per thread."

[SKIP LOCKED workers](/writing/what-skip-locked-actually-does) still need sane pool sizing —
a fast dequeue loop with 500 idle connections helps nobody.
"#;

// ───────────── Series: Crafting a parser in Rust (parsing deep-dive) ────────────

const PARSER_LEXER_MD: &str = r#"A parser is only as good as the tokens it is fed. Before any grammar rule runs, a
**lexer** (or scanner) turns a flat stream of characters into a stream of *tokens* —
the atoms the parser actually reasons about. Get the token shape right and the rest
of the front-end falls into place; get it wrong and every later stage pays interest.

This is part one of [Crafting a parser in Rust](/writing/crafting-a-parser-recursive-descent).

## What a token is

A token is a small, classified slice of source: a kind plus the *span* it came from.
Keeping the span — not a copied string — is the single most important decision in the
whole series, because every diagnostic you ever print needs to point back at real source.

```rust filename="token.rs" highlight="4"
pub struct Token {
    pub kind: TokenKind,
    pub span: Span, // a byte range into the source, never an owned String
}

pub struct Span { pub start: u32, pub end: u32 }
```

## The scanning loop

The lexer holds the source and a cursor. Each call to `next_token` skips trivia
(whitespace, comments), looks at one character, and dispatches.

```rust filename="lexer.rs" highlight="4"
fn next_token(&mut self) -> Token {
    self.skip_trivia();
    let start = self.pos;
    let kind = match self.bump() {
        Some(c) if c.is_ascii_digit() => self.number(),
        Some(c) if is_ident_start(c) => self.ident_or_keyword(start),
        Some('+') => TokenKind::Plus,
        Some('(') => TokenKind::LParen,
        Some(other) => TokenKind::Unknown(other),
        None => TokenKind::Eof,
    };
    Token { kind, span: Span { start, end: self.pos } }
}
```

:::callout ℹ "Keywords are identifiers, until they aren't"
Scan an identifier first, then look it up in a keyword table. Special-casing
`if` / `while` / `fn` inside the character match is how lexers grow into
unmaintainable spaghetti. One `match ident { ... }` keeps it honest.
:::

## Lookahead and peeking

Parsers need to *look* without *consuming*. The cheapest design is a lexer that can
peek one token ahead, caching it. Most languages parse with a single token of
lookahead — keep that as the default and only reach for more when a real ambiguity
forces it (we hit one in [part six](/writing/crafting-a-parser-ambiguity)).

:::aside 🦀 "Ferris' hot tip"
Emit an explicit `Eof` token instead of returning `Option<Token>`. The parser becomes
a clean state machine that always has a current token, and you delete a pile of `None`
handling.
:::

## Don't throw on bad input

A lexer that panics on a stray `@` is useless in an editor. Emit an `Unknown` token
with its span and keep going — the parser turns it into a diagnostic later. This
never-stop-scanning rule is what makes [error recovery](/writing/crafting-a-parser-error-recovery)
possible at all.

## Takeaways

- Tokens carry a **kind + span**, never owned strings.
- Scan identifiers generically, then classify against a keyword table.
- One token of lookahead is the default; an explicit `Eof` simplifies everything.
- The lexer never panics — bad characters become tokens, not crashes.

Next: [grammars and recursive descent](/writing/crafting-a-parser-recursive-descent).
"#;

const PARSER_RD_MD: &str = r#"With a [token stream](/writing/crafting-a-parser-lexer) in hand, we can talk about
*grammar*. A parser's job is to decide whether a sequence of tokens fits the
language's rules — and to build a tree while it does.

## Grammars in one screen

A context-free grammar maps a nonterminal to sequences of terminals (tokens) and
other nonterminals. Written in EBNF, a slice of our toy language looks like this:

```text filename="grammar.ebnf"
program    = statement* EOF ;
statement  = letDecl | exprStmt ;
letDecl    = "let" IDENT "=" expression ";" ;
exprStmt   = expression ";" ;
```

## Why recursive descent

Each grammar rule becomes one function. `statement()` calls `let_decl()` or
`expr_stmt()`; those call `expression()`; the call stack *is* the parse tree. It is
the most readable parsing technique ever invented, and it is what GCC, Clang, and
rustc all use by hand.

```rust filename="parser.rs" highlight="2,3"
fn statement(&mut self) -> Stmt {
    match self.peek().kind {
        TokenKind::Let => self.let_decl(),
        _ => self.expr_stmt(),
    }
}
```

The call graph mirrors the grammar — each rule is a node, each call an edge:

:::mermaid
graph TD
  program --> statement
  statement --> letDecl
  statement --> exprStmt
  letDecl --> expression
  exprStmt --> expression
  expression --> term
  term --> factor
:::

:::callout ⚠ "Left recursion is a trap"
A rule like `expr = expr "+" term` translates directly into a function that calls
itself with no progress — instant stack overflow. Recursive descent cannot handle
left recursion. Rewrite it as iteration, `term ("+" term)*`, which is exactly what
[Pratt parsing](/writing/crafting-a-parser-pratt) formalizes.
:::

## Predictive parsing

The match above is *predictive*: one token of lookahead picks the rule, no
backtracking. A grammar where lookahead-1 always suffices is called LL(1), and it is
the sweet spot — fast, linear, and easy to reason about.

:::cards
:::card worker "consume / expect" "owns: terminals"
- `bump()` advances
- `expect(kind)` advances or records an error
The two primitives every rule is built from.
:::
:::card queue "peek" "owns: the decision"
- one token of lookahead
- never consumes
Drives every `match` that selects a production.
:::
:::

## The parser struct

```rust filename="parser.rs"
pub struct Parser<'src> {
    tokens: Lexer<'src>,
    current: Token,
}
```

Holding the lexer (not a pre-collected `Vec<Token>`) keeps parsing streaming and lets
us build the IDE-friendly variant in [part seven](/writing/crafting-a-parser-resilient-incremental).

## Takeaways

- One function per nonterminal; the call stack mirrors the tree.
- Kill left recursion by rewriting to loops.
- LL(1) + predictive dispatch gives linear-time, readable parsing.

Next: [designing the AST](/writing/crafting-a-parser-ast).
"#;

const PARSER_AST_MD: &str = r#"Recursive descent tells us *when* to build a node. This post is about *what* the node
is. A well-shaped abstract syntax tree (AST) makes every later pass —
[precedence](/writing/crafting-a-parser-pratt), resolution, type-checking — pleasant or
painful.

## Enums all the way down

Rust's enums are a perfect fit: one variant per syntactic form, recursion behind `Box`
(a tree node cannot contain itself by value).

```rust filename="ast.rs" highlight="3,8"
pub enum Expr {
    Literal(Literal),
    Unary { op: UnOp, rhs: Box<Expr> },
    Binary { lhs: Box<Expr>, op: BinOp, rhs: Box<Expr> },
    Group(Box<Expr>),
}

pub enum Stmt {
    Let { name: Ident, value: Expr },
    Expr(Expr),
}
```

## Spans belong on nodes too

The lexer attached spans to tokens; carry them onto AST nodes. A node without a span is
a diagnostic you can't print and a go-to-definition you can't serve.

:::callout ℹ "Concrete vs abstract"
A *parse tree* records every token, paren, and semicolon. An *AST* keeps only what later
passes need. Most compilers build the AST directly; IDE-grade tools keep a lossless tree
and derive the AST — more on that in [part seven](/writing/crafting-a-parser-resilient-incremental).
:::

## Don't bake semantics into syntax

Tempting mistakes: storing a resolved variable *slot* on a name node, or a *type* on an
expression. The parser knows neither yet. Keep the AST purely syntactic; attach analysis
results in side tables keyed by node id.

:::aside 🦀 "Ferris' hot tip"
Give every node a `NodeId` (a `u32` you bump as you build). Side tables
(`HashMap<NodeId, Type>`) then layer semantics on without mutating the tree or fighting
the borrow checker.
:::

## Visiting the tree

You'll walk this tree constantly. A hand-written `Visitor` trait beats macros early on —
it is explicit and debuggable.

:::cards
:::card stack "Owned tree" "owns: simplicity"
- `Box<Expr>` children
- moved and consumed by passes
Best for a batch compiler that runs once.
:::
:::card heap "Arena + ids" "owns: cross-references"
- nodes in a `Vec`, referenced by index
- cheap to share, no borrow fights
Best when many passes revisit the same nodes.
:::
:::

## Takeaways

- One enum variant per form; recurse through `Box`.
- Spans and a `NodeId` on every node; semantics live in side tables.
- Choose owned tree vs arena by how many passes touch it.

Next: [Pratt parsing and precedence](/writing/crafting-a-parser-pratt).
"#;

const PARSER_PRATT_MD: &str = r#"Expressions are where naive recursive descent gets ugly. `1 + 2 * 3` must parse as
`1 + (2 * 3)`, and a forest of `add_expr` / `mul_expr` / `unary_expr` functions encodes
precedence by *accident of nesting*. **Pratt parsing** (a.k.a. precedence climbing)
replaces that whole forest with one loop and a table.

This is part four of [Crafting a parser in Rust](/writing/crafting-a-parser-lexer).

## Binding power

Give every operator a numeric **binding power**. Higher binds tighter. `*` binds tighter
than `+`; left-associativity falls out of making the right-hand power one notch higher
than the left.

### Picking the numbers

Don't agonize over exact values — only their *order* matters. Space them out (10, 20, 30)
so you can slot a new operator between two existing ones later without renumbering.

### Left versus right associativity

Associativity is encoded as the gap between an operator's left and right power. Equal-ish
with the right one higher means left-associative; the reverse means right-associative.

```rust filename="pratt.rs" highlight="1,8"
fn expr_bp(&mut self, min_bp: u8) -> Expr {
    let mut lhs = self.prefix();             // literal, unary, or ( group )
    loop {
        let op = self.peek_infix_op();
        let (l_bp, r_bp) = infix_binding_power(op);
        if l_bp < min_bp { break; }          // operator binds too loosely: stop
        self.bump();
        let rhs = self.expr_bp(r_bp);        // recurse with the right power
        lhs = Expr::binary(lhs, op, rhs);
    }
    lhs
}
```

## Reading the loop

`expr_bp(0)` parses a full expression. Each iteration grabs an infix operator only if it
binds at least as tightly as `min_bp`; otherwise it returns and lets an outer call take
it. That single comparison is the entire precedence mechanism:

:::math
\text{keep consuming} \iff l_{bp} \ge \text{min\_bp}
:::

:::callout ℹ "Associativity in one line"
Left-assoc `+`: binding power `(1, 2)` — the right side demands a *higher* power, so a
second `+` at the same level stops and nests left. Right-assoc `=`: `(2, 1)`, and
assignment chains to the right. No grammar rewrite, just two numbers.
:::

## Prefix and postfix fit the same frame

Unary minus is a prefix op with its own binding power. Postfix `!`, call `()`, and index
`[]` slot into the same loop. Pratt handles prefix, infix, and postfix uniformly — the
reason it scales to real languages.

:::cards
:::card worker "prefix()" "owns: atoms + unary"
- literals, identifiers
- `-x`, `!x`, `( expr )`
Returns the left operand the loop starts from.
:::
:::card ring "infix loop" "owns: precedence"
- table lookup per operator
- the `min_bp` gate
Where associativity and precedence actually live.
:::
:::

:::aside 🦀 "Ferris' hot tip"
Keep the binding-power table next to the operator enum, not scattered through the parser.
When you add a new operator later, you touch exactly one function.
:::

## Takeaways

- One loop + a binding-power table replaces N precedence levels.
- Associativity is the asymmetry between left and right binding power.
- Prefix, infix, and postfix all ride the same loop.

Next: [error recovery and diagnostics](/writing/crafting-a-parser-error-recovery).
"#;

const PARSER_RECOVERY_MD: &str = r#"A parser that gives up on the first syntax error is fine for a homework interpreter and
useless for everything else. Compilers and editors must report *many* errors per run and
keep producing a usable tree. This post is about parsing that bends instead of breaking.

## Errors are data, not exceptions

Don't `panic!` or bail with the first surprise. Push a diagnostic into a list, insert an
**error node**, and keep parsing.

```rust filename="diag.rs" highlight="5"
fn expect(&mut self, kind: TokenKind) -> Token {
    if self.peek().kind == kind {
        self.bump()
    } else {
        self.error(Diagnostic::expected(kind, self.peek())); // record + continue
        Token::missing(self.peek().span)                     // synthetic node
    }
}
```

## Panic-mode recovery

When a rule is hopelessly lost, **synchronize**: skip tokens until you reach a known
boundary — a `;`, a `}`, or the start of the next statement — then resume. You lose one
construct, not the rest of the file.

:::callout ⚠ "Choose sync points deliberately"
Good synchronization tokens are statement and block boundaries. Synchronizing on, say,
every `+` makes a single typo cascade into dozens of nonsense errors. Sync rarely, at
structural seams.
:::

## Diagnostics that don't lie

The message is half the product. "expected `;`" with the span of the *previous* token
beats "syntax error" with no location. Carry the expected set and the found token; render
a caret under the source.

:::cards
:::card delivery "Good diagnostic" "owns: trust"
- expected vs found
- precise span + caret
- one error per root cause
Points at the fix.
:::
:::card gateway "Bad diagnostic" "owns: confusion"
- "parse error near line 12"
- a cascade of follow-ons
- blames recovery, not the typo
Teaches users to distrust the tool.
:::
:::

:::aside 🦀 "Ferris' hot tip"
Deduplicate cascading errors: once you emit a diagnostic, suppress further ones until you
have successfully consumed a token. One typo should yield one message, not ten.
:::

## Takeaways

- Record diagnostics and synthesize nodes; never stop at the first error.
- Panic-mode + structural sync points keep the rest of the file parseable.
- Spend effort on the message — expected/found with a real span.

Next: [ambiguity, lookahead, and the lexer hack](/writing/crafting-a-parser-ambiguity).
"#;

const PARSER_AMBIGUITY_MD: &str = r#"Real grammars have corners where one token of lookahead isn't enough — or where the
*same* token sequence has two legal readings. This post collects the classic ambiguities
and the honest tricks parsers use to resolve them.

## The dangling else

`if a if b x else y` — whose `else` is it? The grammar is genuinely ambiguous; the fix is
a *rule*, not more parsing: bind `else` to the nearest `if`. In recursive descent you get
this for free by greedily consuming `else` in the inner call.

:::callout ℹ "Disambiguate by convention"
Most ambiguities are resolved by a documented preference, not a cleverer grammar:
nearest-`else`, longest-match, max-munch. Write the rule down — it is part of the language
definition.
:::

## The less-than problem

In `a < b`, is `<` less-than, or the start of generics like `Vec<T>`? C++ famously needs
type information *during* parsing to decide — the original lexer hack. Modern languages
dodge it with syntax (Rust's turbofish) or with bounded lookahead that tries to scan a
type and backtracks.

```rust filename="ambiguity.rs" highlight="2,5"
fn parse_lt_or_generics(&mut self) -> Expr {
    let checkpoint = self.checkpoint();      // remember the position
    if let Some(args) = self.try_generic_args() {
        return self.path_with_generics(args);
    }
    self.rewind(checkpoint);                 // it was just less-than
    self.comparison()
}
```

## Bounded backtracking

Pure LL(1) forbids backtracking; real parsers allow a *little*, behind a checkpoint and
rewind. The discipline: backtrack only across a bounded, local region, never the whole
input, or you reinvent exponential-time parsing.

:::cards
:::card stack "Lookahead-k" "owns: local decisions"
- peek 2-3 tokens
- no state rollback
Cheap; handles most "which statement is this".
:::
:::card heap "Checkpoint + rewind" "owns: speculative parses"
- save/restore the cursor
- try, fail, retry
For genuine local ambiguity like type-vs-expression.
:::
:::

:::aside 🦀 "Ferris' hot tip"
Before reaching for backtracking, ask whether the language *designer* can remove the
ambiguity. The turbofish exists precisely so the parser never has to guess.
:::

## Takeaways

- Most ambiguity is resolved by a written rule (nearest-else, max-munch).
- The less-than problem is real; syntax or bounded lookahead beats type-directed parsing.
- Allow backtracking only locally, behind explicit checkpoints.

Next: [resilient, incremental parsing](/writing/crafting-a-parser-resilient-incremental).
"#;

const PARSER_RESILIENT_MD: &str = r#"A batch compiler parses a file once and moves on. An editor parses *the same file* on
every keystroke, while it is syntactically broken, and expects a tree back in under a
millisecond. That changes the design — this is the IDE-grade end of parsing.

## Lossless syntax trees

IDE parsers keep **everything**: whitespace, comments, even erroneous tokens, in a tree
where every node knows its full text range. rust-analyzer's `rowan` and Roslyn's red/green
trees are the canonical examples.

:::callout ℹ "Green and red"
A *green* tree is immutable, deduplicated, and position-free — cheap to share across
edits. A *red* tree overlays absolute offsets and parent pointers on demand. Edits rebuild
only the green nodes that changed.
:::

## Error-resilient by construction

Resilient parsers don't have an error *path* — error handling *is* the path. Every node
may contain missing or extra tokens, so a half-typed `let x =` still yields a `Let` node
with a missing value, which autocomplete can use immediately.

:::cards
:::card worker "Batch parser" "owns: correctness"
- one shot, valid input
- AST, errors abort passes
The compiler front-end.
:::
:::card delivery "Resilient parser" "owns: liveness"
- every keystroke, broken input
- lossless tree, always a result
The editor / language server.
:::
:::

## Incremental reparsing

When a user types inside one function, you shouldn't reparse the file. Keep the old tree,
find the smallest node spanning the edit, and reparse just that subtree — reusing
untouched green nodes.

:::timeline
1 Map the edit (a byte range plus its replacement) onto the old tree.
2 Find the smallest node fully covering the changed range.
3 Re-lex and re-parse only that node's text.
4 Splice the new subtree in; reuse every node outside the edit.
:::

:::aside 🦀 "Ferris' hot tip"
You don't need this on day one. Ship the batch parser from parts 1-6 first; reach for
lossless and incremental only when you are building tooling, not a compiler.
:::

## Takeaways

- Editors need lossless trees that survive broken input on every keystroke.
- Make errors the normal path: missing and extra tokens live inside nodes.
- Incremental reparse touches only the edited subtree.

Next: [testing, snapshots, and fuzzing](/writing/crafting-a-parser-testing-fuzzing).
"#;

const PARSER_TESTING_MD: &str = r#"A parser is a function from bytes to trees, which makes it one of the most *testable*
things you'll ever write — and one of the easiest to crash with input you didn't imagine.
This finale is about proving the parser works and that it never panics.

This wraps [Crafting a parser in Rust](/writing/crafting-a-parser-lexer).

## Snapshot tests

Don't hand-write expected ASTs; that is how tests rot. Pretty-print the tree and
**snapshot** it. The first run records the output; later runs diff against it, and you
review changes deliberately.

```rust filename="tests.rs" highlight="3"
#[test]
fn parses_precedence() {
    insta::assert_debug_snapshot!(parse("1 + 2 * 3"));
    // recorded once; regressions show up as a diff
}
```

## Round-trip and property tests

Two invariants catch a huge class of bugs:

:::cards
:::card ring "Lossless round-trip" "owns: fidelity"
- print(parse(src)) equals src
- only for lossless trees
Proves no token was dropped.
:::
:::card stack "Idempotent reformat" "owns: stability"
- formatting twice equals formatting once
- works for ASTs too
Proves the printer and parser agree.
:::
:::

## Fuzzing for panics

The contract from [part one](/writing/crafting-a-parser-lexer) was "never panic on bad
input." Prove it: throw random bytes at the parser and assert it always returns,
diagnostics and all.

```rust filename="fuzz_target.rs" highlight="2"
fuzz_target!(|data: &[u8]| {
    if let Ok(src) = std::str::from_utf8(data) {
        let _ = parse(src); // must return — any panic is a bug
    }
});
```

:::callout ⚠ "Fuzzing finds what you didn't imagine"
Deeply nested parens that overflow the stack, multi-byte UTF-8 split across a span, a
lone bracket — fuzzers find these in seconds. Cap recursion depth and treat every panic
the fuzzer surfaces as a real bug.
:::

:::aside 🦀 "Ferris' hot tip"
Seed the fuzzer's corpus with your snapshot-test inputs. It explores far faster when it
starts from real, structurally-valid programs.
:::

## The series, one line each

:::timeline
1 The [lexer](/writing/crafting-a-parser-lexer) turns characters into spanned tokens.
2 [Recursive descent](/writing/crafting-a-parser-recursive-descent) maps grammar rules to functions.
3 The [AST](/writing/crafting-a-parser-ast) stays purely syntactic, with spans and ids.
4 [Pratt parsing](/writing/crafting-a-parser-pratt) handles precedence with one loop.
5 [Error recovery](/writing/crafting-a-parser-error-recovery) keeps parsing past mistakes.
6 [Ambiguity](/writing/crafting-a-parser-ambiguity) is resolved by rules and bounded lookahead.
7 [Resilient parsing](/writing/crafting-a-parser-resilient-incremental) survives every keystroke.
:::

## Takeaways

- Snapshot the tree; never hand-maintain expected ASTs.
- Round-trip and idempotence properties catch dropped tokens and printer drift.
- Fuzz to enforce never-panic — and cap recursion depth.

That's a parser, end to end. Build the batch version first; everything else is an upgrade
you add when the use case demands it.
"#;

const TERMINAL_BLOCKS_MD: &str = concat!(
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

Two things make this worth having as its own fence instead of a plain ```bash block: the
color is real ANSI (`\x1b[31m`, `\x1b[1m`, …) converted through the site's own theme
tokens — `\x1b[31m` renders as `var(--bad)`, not a fixed hex, so it still reads correctly
on every theme this site ships, light or dark. And the copy button copies the plain text
a reader would actually want — no escape bytes — even though the block itself is real,
unedited output.
"#
);

const LRU_ARENA_MD: &str = r##"An LRU cache is four sentences of English. Keep the *k* most recently used entries. On a
hit, mark that entry newest. On a miss with room to spare, insert it as newest. On a miss
without room, evict the oldest and insert. There are a thousand posts that stop there,
paste sixty lines of code, and call it a data structures tutorial.

This isn't that, because the algorithm was never the hard part. The hard part is that the
data structure the algorithm implies — a doubly linked list, where every node points at its
neighbour and its neighbour points back — is the single structure Rust is worst at
expressing. Every node would need two owners. So the real question isn't "how do you write
an LRU," it's **what do you build when the language rejects the obvious shape**, what
you're trading away when you do, and which of the resulting bugs will fail loudly versus
quietly ruin your hit rate for six months.

That's the first post in this series. The later ones — ARC, LFU, CLOCK, W-TinyLFU — are
about the *policy* question: given that you can only keep *k* things, which *k*? This one
is about the mechanics underneath all of them, because every policy in the series reuses
some version of the machinery built here.

:::callout info "What you're getting"
A complete, working, tested arena-backed LRU — but the running commentary is the point.
Where the borrow checker pushed back, what it was actually objecting to, which fixes are
principled and which are bribes, and the three bugs that don't crash.
:::

## Part 1 — The structure

### The shape that compiles and still loses

The direct translation of the textbook diagram is `Rc<RefCell<Node>>`: shared ownership,
interior mutability, done by lunch.

```rust filename="the-obvious-version.rs"
struct Node<K, V> {
    key: K,
    value: V,
    prev: Option<Rc<RefCell<Node<K, V>>>>,
    next: Option<Rc<RefCell<Node<K, V>>>>,
}
```

This compiles. It is also three separate bad deals at once, and only the first one is
famous.

**The borrow checker moved to runtime.** `RefCell` doesn't remove the aliasing rule, it
defers it to a runtime check that panics instead of failing to compile. Detaching a node
touches its `prev`, its `next`, and the node itself — three `borrow_mut()` calls alive
simultaneously. Now consider a two-element list, where the node's `prev` and its `next` are
*the same node*. Borrow it twice and you don't get a compile error, you get
`already mutably borrowed: BorrowMutError` at whatever hour your traffic first produces a
two-element cache in that exact state.

**The cycles leak.** `prev` and `next` are mutual strong references: A keeps B alive, B
keeps A alive, the refcount never reaches zero, and the whole list leaks when the cache
drops. The fix is `Weak` in one direction — and then remembering, in every method you ever
write, which direction is the weak one and calling `.upgrade()` there forever.

**The layout is hostile.** Every node is an independent heap allocation, scattered wherever
the allocator felt like putting it. You are building a cache *because* you care about
speed, and you've guaranteed a pointer chase into cold memory for every hop. On a modern
machine an L1 hit is a few cycles and a main-memory hit is a few hundred; a linked list of
individually-allocated nodes is a machine for converting the former into the latter.

:::callout ⚠ "The tell"
When a Rust design needs `RefCell` in every method, that's usually not the language being
awkward. It's the language declining to pretend you have a clear ownership story when you
don't. `RefCell` is the right tool when sharing is genuinely dynamic and rare. It is the
wrong tool when you reach for it because you couldn't answer "who owns this?"
:::

### Indices are pointers the borrow checker can't see

The alternative is an arena. One `Vec` owns every node. Links become `usize` indices into
that `Vec`, and a free list tracks which slots are reusable.

```rust filename="lru.rs"
use std::collections::HashMap;
use std::fmt::Debug;
use std::hash::Hash;

#[derive(Debug, Clone)]
struct Node<K, V> {
    key: K,
    value: V,
    prev: Option<usize>,
    next: Option<usize>,
}

#[derive(Debug, Clone)]
pub struct Lru<K, V> {
    arena: Vec<Option<Node<K, V>>>,
    free_slots: Vec<usize>,
    store: HashMap<K, usize>,
    capacity: usize,
    mru: Option<usize>,
    lru: Option<usize>,
}
```

Ownership is now trivial: the `Vec` owns every node, and no node owns anything. One
allocation instead of *k*. Contiguous memory. No cycles, so no leak. No `Rc`, so no
refcount traffic. No `RefCell`, so no runtime borrow panic is even representable.

Be honest about the trade, though, because most write-ups aren't. You did not defeat the
borrow checker — you **hid the pointers from it**. A `usize` carries none of the guarantees
a `&mut` carries. Nothing stops you from holding an index to a slot that was evicted and
refilled with a different entry three operations ago, and the compiler will not say a word;
you'll read a real, valid, completely wrong value. You have swapped a class of compile-time
errors for a class of silent logic bugs.

That is a good trade *here*, for reasons worth stating explicitly rather than absorbing by
osmosis: the structure is small, entirely private, and every index is created, used, and
destroyed inside one file you control. No index is ever handed to a caller. It becomes a
bad trade the moment those indices escape the module — at which point you want generational
indices, which is the same idea plus a counter that makes stale access detectable.

:::aside 🦀 "Ferris' hot tip"
This is the same move `slotmap`, `petgraph`, and essentially every Rust ECS makes. If you
want the escaped-index bug back under supervision, a generational index — `(index,
generation)`, with the generation bumped on every slot reuse and checked on access — buys
it back for one extra word and one extra branch.
:::

### The layout details that actually cost you

Two things about that struct are worth more than a shrug, because they're where the
"contiguous memory" win partly leaks back out.

`Option<usize>` is **16 bytes**, not 8. There's no spare bit pattern in a `usize` for the
niche optimisation to use, so the compiler adds a discriminant word. Two of them per node
means 32 bytes of links alone. Swap to `u32` indices with `u32::MAX` as the "none" sentinel
and it's 8 bytes for both, at the cost of capping capacity at four billion entries and
writing your own accessor helpers. For a cache that holds a few thousand entries, don't
bother. For one holding ten million, that's 240MB of pure overhead you just deleted.

`Vec<Option<Node<K, V>>>` has the same problem one level up — the outer `Option` costs a
discriminant plus padding per slot. The alternative is `Vec<Node<K, V>>` with slots
tombstoned some other way, but then you need `Node` to be constructible in a dead state,
which usually means the fields become `Option` and you've moved the cost rather than
removed it. I kept the `Option` because "occupied or not" is genuinely the state being
modelled and `.as_mut().expect(...)` reads honestly at each use.

```rust filename="lru.rs"
impl<K, V> Lru<K, V>
where
    K: Debug + Clone + Hash + Eq,
    V: Clone,
{
    pub fn new(capacity: usize) -> Self {
        assert!(capacity > 0, "an LRU with capacity 0 is a function that discards its input");
        Self {
            arena: std::iter::repeat_with(|| None).take(capacity).collect(),
            // Reversed so `pop()` hands out 0, 1, 2… on the first fill: the initial
            // population walks the arena forward instead of backward, which is both
            // marginally friendlier to the prefetcher and much friendlier to reading
            // a debug dump.
            free_slots: (0..capacity).rev().collect(),
            store: HashMap::with_capacity(capacity),
            capacity,
            mru: None,
            lru: None,
        }
    }
}
```

That assert is not decoration. A zero-capacity cache has no valid state for the eviction
path: it must evict before every insert, but there's nothing to evict, so `self.lru` is
`None` and the code either panics somewhere less obvious or silently corrupts. Reject the
degenerate configuration at construction, where the error message can still explain itself.

## Part 2 — The bugs

### Bug one: you cannot move a value out from behind `&mut`

The first real error shows up on the simplest path — key already exists, return the old
value, store the new one:

```rust filename="lru.rs" highlight="2,3"
if let Some(node) = self.arena[index].as_mut() {
    let old_value = node.value;     // error[E0507]: cannot move out of `node.value`
    node.value = value;             // which is behind a mutable reference
}
```

Worth understanding precisely, because the mental model generalises. `self.arena[index]` is
`Option<Node<K, V>>`; `.as_mut()` gives `Option<&mut Node<K, V>>`; the pattern binds `node`
as `&mut Node<K, V>`. Writing `mut node` in the pattern — a thing people try next — makes
the *binding* reassignable and changes nothing about ownership.

And you cannot move a non-`Copy` value out through a reference, because for the instant
between the move and the reassignment, `node.value` holds nothing. Rust never permits a
live place to sit in that state. If anything panicked between those two lines, unwinding
would run `Drop` over a field that had already been moved out — a double-free, exactly the
category of bug the language exists to eliminate. The compiler is not being pedantic; it
cannot verify that nothing happens in between, so it refuses the shape entirely.

`mem::replace` is the answer, and it's the answer *because* it is one indivisible step:

```rust filename="lru.rs"
let old_value = std::mem::replace(&mut node.value, value);
```

Old value out, new value in, no instant where the field is empty. Every alternative costs
something this doesn't:

:::matrix
| Approach | Requires | Cost |
|---|---|---|
| `mem::replace(&mut f, new)` | nothing | none — one move each way |
| `mem::take(&mut f)` | `V: Default` | constructs a default you throw away |
| field is `Option<V>`, `.take()` | changing the type everywhere | every read now unwraps |
| `let old = f.clone(); f = new;` | `V: Clone` | a full clone, per write |
:::

That last row is the one to notice. `V: Clone` is already in the bounds here, so cloning
*would* have compiled — it would have worked, passed tests, and quietly cost a deep copy of
every value on every overwrite. This is the recurring shape of Rust performance bugs: not
that the fast version is hard to write, but that the slow version compiles first.

:::callout info "The general pattern"
Any time you hold `&mut` to a struct and want a field's old contents, `mem::replace` is the
move. It comes up constantly outside caches: swapping out a buffer, taking a pending-work
queue, resetting a state machine's current state while inspecting the old one.
:::

### Bug two: the borrow you can't have

The `Entry` API is the reflex for "look up once, branch on present/absent," and here it
walks you straight into a wall:

```rust filename="lru.rs"
match self.store.entry(key) {
    Entry::Vacant(entry) => {
        if self.free_slots.is_empty() {
            let victim = self.lru.expect("a full cache has a tail");
            self.detach(victim);              // error: cannot borrow `*self` as mutable
            let evicted = self.arena[victim].take().unwrap();
            self.store.remove(&evicted.key);  // error: `self.store` is already borrowed
        }
        // ...
    }
    Entry::Occupied(entry) => { /* ... */ }
}
```

`entry` holds a mutable borrow of `self.store` for as long as it lives, and `self.store` is
part of `self`. Eviction needs to remove a *different* key from that same map, and `detach`
needs `&mut self` wholesale. Both are refused, and both refusals are correct: `Entry` exists
to hold a specific position in the map open across a decision, and you are asking to
restructure the map underneath it while it does.

This is the point where people start fighting — splitting the borrow with a helper, pulling
fields out into locals, reaching for `RefCell` to make the problem go away. All of that is
paying to keep a convenience you don't need. The fix is a retreat: copy the index out, let
the borrow die, then branch.

```rust filename="lru.rs"
pub fn insert(&mut self, key: K, value: V) -> Option<V> {
    // Hit: overwrite in place and promote. The map borrow ends on this line
    // because `Some(&index)` copies the usize out.
    if let Some(&index) = self.store.get(&key) {
        let node = self.arena[index].as_mut().expect("mapped slot is occupied");
        let old_value = std::mem::replace(&mut node.value, value);
        self.detach(index);
        self.push_front(index);
        return Some(old_value);
    }

    // Miss with no room: evict the tail first.
    if self.free_slots.is_empty() {
        let victim = self.lru.expect("a full cache always has a tail");
        self.detach(victim);
        let evicted = self.arena[victim].take().expect("tail slot is occupied");
        self.store.remove(&evicted.key);
        self.free_slots.push(victim);
    }

    let index = self.free_slots.pop().expect("a slot was just freed");
    self.arena[index] = Some(Node { key: key.clone(), value, prev: None, next: None });
    self.store.insert(key, index);
    self.push_front(index);
    None
}
```

`Some(&index)` destructures through the reference and copies the `usize`; the borrow of
`self.store` ends at the end of that expression, and everything after has clean access to
all of `self`. One extra hash lookup on the miss path versus the `Entry` version. That is
the entire cost of the retreat, and it buys code that a reader can follow top to bottom
without holding a borrow graph in their head.

:::aside 🦀 "Ferris' hot tip"
`Entry` is genuinely great when the branch stays *inside* the map — insert-or-increment,
insert-or-push. It stops being the right tool the moment either arm needs to touch
something else the map is part of. Recognising that boundary early saves a lot of thrashing.
:::

### Why the node stores the key twice

That `key.clone()` deserves scrutiny, because the key now lives in two places: once in the
`HashMap`, once in the `Node`. That's real duplication, and for `String` keys it's a real
allocation per insert.

It's there because **eviction runs backwards**. Every other operation goes key → index. But
eviction starts from `self.lru`, an *index*, and must remove the corresponding entry from
the map — which needs the key. Without a key on the node, you'd be scanning the entire map
for the entry whose value equals `victim`: O(n) on the one path that has to stay O(1),
turning the cache's worst operation into its worst operation by a much wider margin.

The ways out, in increasing order of how much you have to swallow:

- **`Rc<K>` in both places.** The key is stored once, refcounted twice. Costs an
  indirection on every hash and comparison, plus refcount traffic.
- **Store only the hash in the node**, then look up via `hashbrown`'s raw entry API to find
  the map slot by hash and confirm by comparing against the arena's copy. This is fast and
  correct, and it drags an unsafe-adjacent API into an otherwise plain module.
- **Self-referential keys.** What the `lru` crate actually does: the map's keys are
  `KeyRef` wrappers holding raw pointers *into the nodes*, so the key exists exactly once
  and the map borrows it. It's the right answer for a library that will be depended on by
  thousands of crates and can afford to audit a hundred lines of `unsafe` once. It is
  emphatically not the right answer for the LRU inside your service.

Cloning the key is the correct default. It's one clone on the insert path only — never on
the read path, which is the one that actually runs constantly. Reach for a cleverer option
when a profile says the key clone is your problem, and not one minute earlier.

### Bug three: the one that doesn't crash

The list surgery splits into two operations, and the split is load-bearing. A hit needs
both — unlink from the middle, relink at the front. A fresh insert needs only the second.
Fusing them into one `promote()` seems tidier right up until the fresh-insert path calls it
on a node with garbage links.

```rust filename="lru.rs"
/// Unlinks `index` from the list, repairing its neighbours and the list ends.
/// Leaves `arena[index]` occupied and its own links stale — the caller either
/// re-links it (`push_front`) or takes the node out entirely (eviction).
fn detach(&mut self, index: usize) {
    let (prev, next) = {
        let node = self.arena[index].as_ref().expect("detaching an occupied slot");
        (node.prev, node.next)
    };

    match prev {
        Some(p) => self.arena[p].as_mut().expect("linked slot is occupied").next = next,
        None => self.mru = next,   // it was the head
    }
    match next {
        Some(n) => self.arena[n].as_mut().expect("linked slot is occupied").prev = prev,
        None => self.lru = prev,   // it was the tail
    }
}
```

The two `None` arms are the entire bug, and they are the reason this section exists.
`prev == None` means this node *was* the head, so `self.mru` has to move. `next == None`
means it was the tail, so `self.lru` moves. Omit them — and it's easy to, because the
`Some` arms are the ones you're thinking about while writing — and **nothing crashes**.

Nothing even misbehaves at first. Hits still hit. Values are still correct. `insert` and
`get` both return exactly what your unit tests assert. What's happened is that `self.mru`
now points at a slot that will eventually be recycled into an unrelated entry, and some
eviction, minutes or days later, throws away the wrong key. The symptom is a hit rate a few
points below where it should be. Nobody notices a few points. That's a bug that lives in
production for a year.

:::details "The other half — push_front"
```rust filename="lru.rs"
/// Makes `index` the head of the list. Assumes it is already detached
/// (or freshly allocated, hence unlinked).
fn push_front(&mut self, index: usize) {
    let old_mru = self.mru;
    {
        let node = self.arena[index].as_mut().expect("slot is occupied");
        node.prev = None;
        node.next = old_mru;
    }
    if let Some(old) = old_mru {
        self.arena[old].as_mut().expect("old head is occupied").prev = Some(index);
    }
    self.mru = Some(index);
    if self.lru.is_none() {
        self.lru = Some(index);   // first node in an empty list is both ends
    }
}
```

The `self.lru.is_none()` line is the counterpart to `detach`'s `None` arms: a list of one
has the same node at both ends, and every off-by-one in this structure lives in the
transitions between zero, one, and two elements.
:::

### `get` is not a read

Here's the design consequence people meet later than they should:

```rust filename="lru.rs"
pub fn get(&mut self, key: &K) -> Option<&V> {
    let &index = self.store.get(key)?;
    self.detach(index);
    self.push_front(index);
    Some(&self.arena[index].as_ref().expect("mapped slot is occupied").value)
}
```

`&mut self`. On a read. Because a cache read *is* a write — the whole premise of LRU is
that reading something changes its priority, and the recency ordering is the data
structure's real state.

This is not a Rust wart; it's the truth about the algorithm, and Rust merely refuses to let
you hide it. But it propagates all the way up your stack and constrains the shape of
everything above:

- `RwLock<Lru<K, V>>` is **useless**. Every reader needs the write lock. You get all of an
  `RwLock`'s overhead and none of its concurrency; use a `Mutex` and be honest about it.
- One `Mutex` around one cache means every read serialises through one lock. Under load
  that lock, not the memory or the hashing, becomes the entire performance story.
- The standard fix is **sharding** — *N* independent caches, each behind its own mutex,
  key routed by `hash(key) % N`. Contention drops by roughly *N*. What you lose is global
  recency: eviction decisions are now per-shard, so a shard that happens to collect hot
  keys evicts things a global LRU would have kept.
- The other fix is to change the policy so reads *aren't* writes. That's precisely why
  CLOCK exists — a read sets one bit, which can be a relaxed atomic store, which means
  reads need no exclusive access at all. It's a later post in this series, and this is the
  reason it's in it.

:::callout ⚠ "Worth internalising"
"Reads mutate" isn't a property of your implementation. It's a property of recency-based
eviction. Any policy that reorders on access inherits it, and any policy that doesn't
(CLOCK, and the sampling approach Redis uses) is buying read concurrency by giving up
precision about *which* entry is genuinely oldest.
:::

## Part 3 — Proving it

### Point assertions can't see a shredded list

Bug three is the one that should shape your entire testing approach, because it's invisible
to the obvious tests. `assert_eq!(cache.get(&"a"), Some(&1))` passes happily on a cache
whose internal list is thoroughly corrupt. The failure isn't in the return values. It's in
the links — so test the links.

One invariant check covers essentially all of it:

```rust filename="lru.rs"
#[cfg(test)]
impl<K, V> Lru<K, V>
where
    K: Debug + Clone + Hash + Eq,
    V: Clone,
{
    fn assert_invariants(&self) {
        let mut seen = 0;
        let mut cursor = self.mru;
        let mut last = None;

        while let Some(i) = cursor {
            let node = self.arena[i].as_ref().expect("linked slot is occupied");
            assert_eq!(node.prev, last, "back-pointer disagrees with the forward walk");
            assert_eq!(self.store.get(&node.key), Some(&i), "map and arena disagree");
            last = cursor;
            cursor = node.next;
            seen += 1;
            assert!(seen <= self.capacity, "cycle in the list");
        }

        assert_eq!(self.lru, last, "tail is not the last node the walk reached");
        assert_eq!(seen, self.store.len(), "list length disagrees with map size");
        assert_eq!(seen + self.free_slots.len(), self.capacity, "slots leaked");
    }
}
```

Five properties, each of which is exactly one bug:

- **back-pointers agree with the forward walk** — a broken `detach` neighbour repair.
- **every node's key maps back to its own slot** — a stale map entry after eviction.
- **the walk terminates at `lru`** — bug three, the missing `None` arm, caught the instant
  it happens.
- **list length equals map size** — a node linked but not registered, or vice versa.
- **occupied plus free equals capacity** — a slot leaked, which is the arena equivalent of
  a memory leak and just as silent.

Call it after every mutation in tests. The value is not that it catches these bugs — it's
that it catches them *at the operation that caused them* rather than fifty operations later
when a wrong value finally surfaces.

### Then stop writing the sequences yourself

Hand-written test sequences find the bugs you already thought of. The interesting ones live
in three-operation sequences on a two-element cache that nobody would think to write.

```rust filename="lru.rs"
proptest! {
    #[test]
    fn matches_a_naive_model(
        capacity in 1usize..8,
        ops in prop::collection::vec((0u8..12, 0u8..4), 0..200),
    ) {
        let mut cache = Lru::new(capacity);
        let mut model: Vec<(u8, u8)> = Vec::new();   // front = most recent

        for (key, value) in ops {
            cache.insert(key, value);
            cache.assert_invariants();

            model.retain(|(k, _)| *k != key);
            model.insert(0, (key, value));
            model.truncate(capacity);

            let mut expected: Vec<_> = model.iter().map(|(k, _)| *k).collect();
            let mut actual = cache.keys_mru_first();
            expected.sort_unstable();
            actual.sort_unstable();
            prop_assert_eq!(expected, actual);
        }
    }
}
```

The model is a `Vec` that is obviously correct and obviously too slow — O(n) on every
operation, which is fine for a capacity of eight. That's the trick: you are not testing the
implementation against your beliefs, you're testing an optimised structure against an
unoptimised one whose correctness is self-evident on inspection.

And when it fails, proptest **shrinks**. It doesn't hand you the 200-operation sequence that
broke; it hands you the three-operation minimum that still breaks, which is usually
readable enough to diagnose without a debugger. For linked-list bugs that shrinking step is
worth more than the random generation.

:::callout info "The general version"
Point assertions test the interface. The interface is the part that was already fine.
Invariant checks test the part the interface can't reach — and property testing is how you
reach it enough times to be convinced.
:::

### The test that proves the `Rc` version was wrong

One more, because it's the payoff for the whole structural argument:

```rust filename="lru.rs"
#[test]
fn evicted_values_are_dropped_not_leaked() {
    static LIVE: AtomicUsize = AtomicUsize::new(0);

    #[derive(Clone)]
    struct Counted;
    impl Counted {
        fn new() -> Self { LIVE.fetch_add(1, Ordering::SeqCst); Self }
    }
    impl Drop for Counted {
        fn drop(&mut self) { LIVE.fetch_sub(1, Ordering::SeqCst); }
    }

    {
        let mut cache = Lru::new(4);
        for key in 0..100 { cache.insert(key, Counted::new()); }
        assert_eq!(LIVE.load(Ordering::SeqCst), 4, "only capacity-many values are live");
    }
    assert_eq!(LIVE.load(Ordering::SeqCst), 0, "dropping the cache drops everything");
}
```

The `Rc<RefCell<Node>>` version fails the second assertion. Not "might" — will, every time,
until someone works out which link should be `Weak`. It's the kind of bug that never
surfaces in a test suite full of small caches that get dropped at the end of a test, and
surfaces beautifully in a long-lived process as unbounded memory growth in something that
was supposed to be bounded by construction.

### Benchmarking the wrong thing

If you reach for `criterion` here, be careful what you measure. The instinct is a loop of
random gets and a number in nanoseconds per operation. That number is nearly meaningless,
for two reasons.

**Uniform random access makes every cache look identical and useless.** If keys are drawn
uniformly from a space much larger than the cache, the hit rate is capacity ÷ keyspace
regardless of policy, and you have measured your hash function. Real workloads are skewed —
a Zipf distribution with a small handful of very hot keys is far closer to what an HTTP
cache or a database buffer pool actually sees. Every interesting difference between LRU,
LFU, and ARC only exists under skew.

**Throughput is the second-order metric.** The first-order metric is **hit rate**, because
a hit that takes 80ns instead of 40ns is irrelevant next to a miss that costs a 500µs
database round trip. A policy that is twice as slow per operation and three points better
on hit rate wins overwhelmingly in any system where a miss is expensive — which is every
system where you'd install a cache in the first place. Optimise the ns/op after you've
stopped being able to improve the hit rate, and not before.

That reordering of priorities is exactly what the rest of this series is about.

## What carries forward

The parts of this that have nothing to do with caches:

- When the borrow checker rejects a data structure, it's usually rejecting an ownership
  story you hadn't finished writing. The arena isn't a workaround for the rules; it's the
  version of the design where the rules had an answer.
- Indices are pointers with the guarantees removed. Fine while they stay private, dangerous
  the moment they escape, and generational indices are the priced-in middle ground.
- `mem::replace` is the general shape for taking a field's old value through `&mut`. The
  cloning version compiles too — that's the trap.
- `Entry` holds a borrow on the entire map. Any operation that restructures the map is off
  the table until it's dropped, and retreating to two lookups is usually cheaper than the
  fight.
- Bugs that produce *plausible* results demand invariant tests. Assertions on return values
  cannot see a corrupt interior.
- When a read mutates, that's a property of the algorithm, and it propagates all the way up
  to your locking strategy.

## Next in this series

**ARC — Adaptive Replacement Cache.** LRU's fatal flaw is that recency alone can't
distinguish a hot key from one you touched once: a single scan of a large file evicts your
entire working set, and there is nothing LRU can do about it, because from LRU's point of
view every one of those scan keys is the most recently used thing in the world. ARC keeps
*four* lists — two of live entries split by recency and frequency, two of "ghosts" holding
only the keys of things it recently evicted — and uses ghost hits to tune the balance
between the two at runtime. It has considerably more than three ways to go wrong, and the
bugs are much harder to see, because a mistuned ARC still returns correct values while
quietly performing worse than the LRU it replaced.

After that: **LFU** and the O(1) frequency-bucket construction that makes it viable,
**CLOCK** and why giving up exact recency buys read concurrency, and **W-TinyLFU**, which
admits it can't afford to track frequencies exactly and uses a count-min sketch to be
approximately right for a fraction of the memory.
"##;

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
