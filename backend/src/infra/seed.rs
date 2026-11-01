//! Dev-only seed: inserts rich sample content rendered through the real pipeline.
//! Demonstrates every custom directive so the site has styled content to show
//! before the admin editor is used. The NotiQ project recreates
//! `docs/notiq_portfolio.html` using the `:::` directive library.

use serde_json::json;
use sqlx::PgPool;
use time::{Duration, OffsetDateTime};
use uuid::Uuid;

use render::{NoLinkTargets, Renderer};

use crate::app::ports::{ContentRepository, DocumentIndexRepository};
use crate::domain::{Document, Kind, Lifecycle, Series, SeriesStatus, Slug};
use crate::error::AppError;
use crate::infra::document_index::PgDocumentIndexRepository;
use crate::infra::links::load_slug_index;
use crate::infra::repo::{PgContentRepository, set_series_parts};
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

/// Seeds only the "home" and "about" pages — for sites that want the landing
/// experience populated without the demo posts/projects/wiki entries alongside it.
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
        "I build systems and write about how they break.",
        None,
        HOME_MD,
        json!({}),
        0,
    )
    .await?;
    insert(
        &repo,
        &renderer,
        false,
        true,
        Kind::Page,
        "about",
        "About",
        Some("Systems engineer, Rustacean, and bug-bounty hunter."),
        ABOUT_MD,
        json!({}),
        0,
    )
    .await
}

/// Seeds three separate multi-chapter wiki books, each with a root landing
/// chapter (`slug === book`) plus several ordered children — for populating
/// the wiki section without the demo posts/projects/pages `--content` brings.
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
        json!({ "topic": "rust", "tags": ["rust", "interview"],
            "wiki": { "book": RUST_BOOK, "parent": null, "order": 0 } }),
        0,
    )
    .await?;
    insert(
        repo, renderer, skip_existing, upsert, Kind::Wiki, "ownership-borrowing-and-lifetimes",
        "Ownership, borrowing, and lifetimes",
        Some("The question every Rust interview opens with, and the three sub-questions that actually answer it."),
        RUST_PREP_OWNERSHIP_MD,
        json!({ "topic": "rust", "tags": ["rust", "interview"],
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
        json!({ "topic": "rust", "tags": ["rust", "interview"],
            "wiki": { "book": RUST_BOOK, "parent": RUST_BOOK, "order": 2 } }),
        0,
    )
    .await?;
    insert(
        repo, renderer, skip_existing, upsert, Kind::Wiki, "concurrency-send-sync-and-async",
        "Concurrency: Send, Sync, and async/await",
        Some("Two marker traits that make data races a compile error, and what async actually desugars to."),
        RUST_PREP_CONCURRENCY_MD,
        json!({ "topic": "rust", "tags": ["rust", "interview"],
            "wiki": { "book": RUST_BOOK, "parent": RUST_BOOK, "order": 3 } }),
        0,
    ).await?;
    insert(
        repo, renderer, skip_existing, upsert, Kind::Wiki, "common-interview-questions",
        "Common interview questions, answered",
        Some("The dozen questions that show up across most Rust interviews, with the answer an interviewer actually wants."),
        RUST_PREP_QUESTIONS_MD,
        json!({ "topic": "rust", "tags": ["rust", "interview"],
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
            "featured": true,
            "topic": "rust",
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
            "featured": true,
            "topic": "rust",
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
        json!({ "featured": true, "topic": "infosec", "tags": ["security", "bug-bounty"] }),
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
        json!({ "topic": "systems", "tags": ["postgres", "systems"] }),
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
        json!({ "topic": "systems", "tags": ["postgres", "performance"] }),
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
        json!({ "topic": "infosec", "tags": ["security", "bug-bounty", "web"] }),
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
        json!({ "topic": "rust", "tags": ["rust", "async", "tokio"] }),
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
        json!({ "topic": "rust", "tags": ["rust", "async"] }),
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
        json!({ "topic": "systems", "tags": ["linux", "observability"] }),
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
        json!({ "topic": "infosec", "tags": ["security", "web", "bug-bounty"] }),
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
            "topic": "rust",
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
        json!({ "topic": "systems", "tags": ["postgres", "systems"] }),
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
            "featured": true,
            "topic": "compilers",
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
            "topic": "compilers",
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
            "topic": "compilers",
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
            "topic": "compilers",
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
            "topic": "compilers",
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
            "topic": "compilers",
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
            "topic": "compilers",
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
            "topic": "compilers",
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
            "topic": "rust",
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
            "featured": true,
            "topic": "rust",
            "tags": ["rust", "data-structures", "caching"]
        }),
        0,
    )
    .await?;

    // ── Projects ──────────────────────────────────────────────────────────────
    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Project,
        "notiq",
        "NotiQ — distributed notification platform",
        Some("Eight Rust microservices over gRPC and a Postgres-native job queue."),
        NOTIQ_MD,
        json!({
            "featured": true,
            "topic": "distributed",
            "tech": ["Rust", "gRPC", "Postgres", "Redis", "AWS", "Terraform"],
            "tags": ["distributed-systems", "rust"],
            "status": "complete"
        }),
        6,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Project,
        "genuine-dev",
        "genuine.dev — this site",
        Some("A hexagonal Rust API + Next.js CMS with a custom directive renderer, DB-backed theming, and a full owner-editable site-identity system."),
        FOLIO_MD,
        json!({
            "featured": true,
            "topic": "rust",
            "tech": ["Rust", "axum", "Next.js", "Postgres", "syntect", "moka"],
            "tags": ["fullstack", "rust"],
            "status": "complete"
        }),
        40,
    )
    .await?;

    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Project,
        "db-labs",
        "Bedrock — a relational database engine",
        Some(
            "A single-node relational database engine in Rust — buffer pool, B+ tree, executors, transactions.",
        ),
        DB_LABS_MD,
        json!({
            "featured": true,
            "topic": "systems",
            "tech": ["Rust", "systems", "database"],
            "tags": ["database", "rust", "systems"]
        }),
        12,
    )
    .await?;

    // ── About page ──────────────────────────────────────────────────────────────
    insert(
        &repo,
        &renderer,
        skip_existing,
        matches!(mode, SeedMode::Upsert),
        Kind::Page,
        "about",
        "About",
        Some("Systems engineer, Rustacean, and bug-bounty hunter."),
        ABOUT_MD,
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
        "home",
        "I build systems and write about how they break.",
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
    resolve_seed_links(pool).await?;

    Ok(())
}

/// A seeded series and its parts in reading order.
struct SeedSeries {
    name: &'static str,
    description: &'static str,
    status: SeriesStatus,
    planned_parts: &'static [&'static str],
    parts: &'static [&'static str],
}

const SEED_SERIES: [SeedSeries; 3] = [
    SeedSeries {
        name: "Lock-free data structures in Rust",
        description: "From a Michael–Scott queue to hazard pointers, then the orderings that make it correct.",
        status: SeriesStatus::InProgress,
        planned_parts: &["A Treiber stack"],
        parts: &[
            "writing-a-lock-free-queue-from-scratch",
            "reclaiming-memory-hazard-pointers-vs-epochs",
            "memory-ordering-in-practice",
        ],
    },
    SeedSeries {
        name: "Crafting a parser in Rust",
        description: "A lexer, recursive descent, an AST and Pratt parsing, then error recovery, \
            incremental reparsing and fuzzing.",
        status: SeriesStatus::Complete,
        planned_parts: &[],
        parts: &[
            "crafting-a-parser-lexer",
            "crafting-a-parser-recursive-descent",
            "crafting-a-parser-ast",
            "crafting-a-parser-pratt",
            "crafting-a-parser-error-recovery",
            "crafting-a-parser-ambiguity",
            "crafting-a-parser-resilient-incremental",
            "crafting-a-parser-testing-fuzzing",
        ],
    },
    SeedSeries {
        name: "Caching algorithms in Rust",
        description: "Eviction policies built from the mechanics up, starting with an LRU on an arena.",
        status: SeriesStatus::InProgress,
        planned_parts: &["ARC", "LFU", "CLOCK", "W-TinyLFU"],
        parts: &["lru-cache-arena-not-rc-refcell"],
    },
];

/// Creates the seed series and places their parts. An existing series is left
/// as the owner arranged it, except on a refresh, which re-places every part
/// (the upserts above take each post out of its series).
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
        )?;
        let exists = series_repo
            .get(&series.slug, PartVisibility::IncludingDrafts)
            .await?
            .is_some();
        if !exists {
            series_repo.create(&series).await?;
        }
        if !exists || matches!(mode, SeedMode::Upsert) {
            let parts: Vec<String> = seed.parts.iter().map(|slug| (*slug).to_owned()).collect();
            set_series_parts(pool, &series.slug, &parts).await?;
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

    for mut doc in repo.list_all().await? {
        let rendered = renderer.render(&doc.body_markdown, &targets);
        link_repo
            .replace_code_blocks(doc.id, &rendered.code_blocks)
            .await?;
        if rendered.links.is_empty() && doc.body_html == rendered.html {
            continue;
        }
        doc.body_html = rendered.html;
        repo.upsert(&doc).await?;
        link_repo.replace_outgoing(doc.id, &rendered.links).await?;
    }
    Ok(())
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
    let existing = repo.get_by_slug(&slug).await?;
    if skip_existing && existing.is_some() {
        tracing::debug!("seed skip existing '{slug}'");
        return Ok(());
    }
    // `NoLinkTargets` here, resolved properly by `resolve_seed_links` once the
    // whole corpus is in: seeding inserts one document at a time, so a page
    // that links to one seeded after it has nothing to resolve against yet.
    let rendered = renderer.render(markdown, &NoLinkTargets);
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
    if upsert {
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
Postgres-native queue — Graphile Worker, River, and [NotiQ](/projects/notiq).
:::

## When to reach for a real broker

- Throughput beyond what a single primary can sustain.
- Cross-region replication of the queue itself.
- Fan-out to many independent consumer groups.

Until then, the database you already operate is one `SKIP LOCKED` away from being
a perfectly good job queue.
"#;

const CONSISTENT_HASH_MD: &str = r#"Consistent hashing shows up in every distributed systems interview — and in
production at [NotiQ](/projects/notiq), Cassandra, and Dynamo-shaped stores. The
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

etcd, TiKV, and countless homework implementations. [NotiQ](/projects/notiq) uses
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
Membership) spreads failure detection with gossip — the same family [NotiQ](/projects/notiq)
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
tokens — `\x1b[31m` renders as `var(--red)`, not a fixed hex, so it still reads correctly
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

// ─────────────────────────── NotiQ project (recreates notiq_portfolio.html) ─────

const NOTIQ_MD: &str = r#":::hero "Rust · Distributed Systems · AWS" "NotiQ — [[Distributed Notification Platform]]"
Eight Rust microservices communicating over gRPC and a Postgres-native job queue. Built to explore what actually breaks when you operate a reliable delivery system at scale — gossip-based membership, consistent hashing, lock-free concurrency, and end-to-end backpressure across service boundaries.
---
- Language | Rust
- Services | 8 microservices
- Queue | Postgres-native · SKIP LOCKED
- Membership | SWIM gossip · consistent hashing
- Infra | AWS ECS · Terraform
- Observability | OpenTelemetry · CloudWatch
:::

:::rainbow
:::

## System architecture

:::diagram
<svg width="100%" viewBox="0 0 960 648" role="img" style="display:block;">
<title>NotiQ microservices architecture</title>
<desc>Eight services in layers: client at top, public entry, write path, worker tier, scheduler, admin, cross-cutting stores.</desc>
<defs>
<marker id="notiq-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
<path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
</marker>
</defs>
<rect x="400" y="16" width="160" height="34" rx="6" fill="var(--surface2)" stroke="var(--border2)" stroke-width="0.5"/>
<text x="480" y="33" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" fill="var(--blue)">Client</text>
<line x1="480" y1="50" x2="480" y2="78" stroke="var(--faint)" stroke-width="1" marker-end="url(#notiq-arr)"/>
<text x="494" y="68" font-family="var(--mono)" font-size="9" fill="var(--faint)">HTTPS</text>
<text x="480" y="92" text-anchor="middle" font-family="var(--mono)" font-size="9" fill="var(--faint)" letter-spacing="0.1em">PUBLIC</text>
<rect x="20" y="100" width="920" height="64" rx="8" fill="none" stroke="color-mix(in srgb, var(--blue) 35%, transparent)" stroke-width="1" stroke-dasharray="4 3"/>
<rect x="36" y="112" width="148" height="40" rx="6" fill="var(--surface)" stroke="var(--border2)" stroke-width="0.5"/>
<text x="110" y="123" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" fill="var(--muted)">Route 53 · ALB</text>
<text x="110" y="141" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--faint)">ACM TLS</text>
<line x1="184" y1="132" x2="208" y2="132" stroke="var(--faint)" stroke-width="1" marker-end="url(#notiq-arr)"/>
<rect x="210" y="108" width="710" height="48" rx="6" fill="var(--blue-bg)" stroke="color-mix(in srgb, var(--blue) 30%, transparent)" stroke-width="1"/>
<text x="565" y="123" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="13" font-weight="500" fill="var(--blue)">gateway-svc</text>
<text x="565" y="141" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">auth · rate limit · circuit breaker · tenant routing</text>
<line x1="480" y1="164" x2="480" y2="188" stroke="var(--faint)" stroke-width="1" marker-end="url(#notiq-arr)"/>
<text x="494" y="180" font-family="var(--mono)" font-size="9" fill="var(--faint)">gRPC</text>
<text x="480" y="202" text-anchor="middle" font-family="var(--mono)" font-size="9" fill="var(--faint)" letter-spacing="0.1em">WRITE PATH</text>
<rect x="20" y="210" width="920" height="56" rx="8" fill="none" stroke="color-mix(in srgb, var(--green) 35%, transparent)" stroke-width="1" stroke-dasharray="4 3"/>
<rect x="36" y="220" width="220" height="36" rx="6" fill="var(--acc-bg)" stroke="var(--acc-border)" stroke-width="1"/>
<text x="146" y="229" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--acc)">enqueue-svc</text>
<text x="146" y="247" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">outbox · Bloom filter · idempotency</text>
<line x1="256" y1="238" x2="280" y2="238" stroke="var(--faint)" stroke-width="1" marker-end="url(#notiq-arr)"/>
<rect x="282" y="220" width="638" height="36" rx="6" fill="var(--surface)" stroke="var(--border2)" stroke-width="0.5"/>
<text x="601" y="229" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" fill="var(--text)">Postgres</text>
<text x="601" y="247" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">jobs · outbox · job_events · delivery_log · dead_letter</text>
<line x1="480" y1="266" x2="480" y2="292" stroke="var(--faint)" stroke-width="1" marker-end="url(#notiq-arr)"/>
<text x="494" y="283" font-family="var(--mono)" font-size="9" fill="var(--faint)">LISTEN/NOTIFY · SKIP LOCKED</text>
<text x="480" y="307" text-anchor="middle" font-family="var(--mono)" font-size="9" fill="var(--faint)" letter-spacing="0.1em">WORKER TIER</text>
<rect x="20" y="314" width="920" height="90" rx="8" fill="none" stroke="color-mix(in srgb, var(--green) 35%, transparent)" stroke-width="1" stroke-dasharray="4 3"/>
<rect x="36" y="326" width="252" height="40" rx="6" fill="var(--green-bg)" stroke="color-mix(in srgb, var(--green) 25%, transparent)" stroke-width="1"/>
<text x="162" y="337" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--green)">worker-svc [N]</text>
<text x="162" y="355" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">consistent hash · gossip · lock-free MPSC</text>
<text x="162" y="382" text-anchor="middle" font-family="var(--mono)" font-size="9" fill="var(--faint)">↔ UDP gossip between instances</text>
<line x1="288" y1="346" x2="312" y2="346" stroke="var(--faint)" stroke-width="1" marker-end="url(#notiq-arr)"/>
<text x="300" y="338" text-anchor="middle" font-family="var(--mono)" font-size="9" fill="var(--faint)">gRPC</text>
<rect x="314" y="326" width="194" height="40" rx="6" fill="var(--purple-bg)" stroke="color-mix(in srgb, var(--purple) 25%, transparent)" stroke-width="1"/>
<text x="411" y="337" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--purple)">delivery-email</text>
<text x="411" y="355" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">SES · retry · bulkhead</text>
<rect x="521" y="326" width="194" height="40" rx="6" fill="var(--purple-bg)" stroke="color-mix(in srgb, var(--purple) 25%, transparent)" stroke-width="1"/>
<text x="618" y="337" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--purple)">delivery-sms</text>
<text x="618" y="355" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">Twilio · retry · bulkhead</text>
<rect x="728" y="326" width="192" height="40" rx="6" fill="var(--purple-bg)" stroke="color-mix(in srgb, var(--purple) 25%, transparent)" stroke-width="1"/>
<text x="824" y="337" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--purple)">delivery-webhook</text>
<text x="824" y="355" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">HMAC · retry · bulkhead</text>
<line x1="480" y1="404" x2="480" y2="418" stroke="var(--faint)" stroke-width="1" marker-end="url(#notiq-arr)"/>
<text x="494" y="415" font-family="var(--mono)" font-size="9" fill="var(--faint)">gRPC</text>
<rect x="20" y="438" width="470" height="46" rx="8" fill="var(--warn-bg)" stroke="var(--warn-border)" stroke-width="1"/>
<text x="255" y="452" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--warn)">scheduler-svc</text>
<text x="255" y="470" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">min-heap · cron · delayed jobs · saga orchestration</text>
<rect x="500" y="438" width="440" height="46" rx="8" fill="color-mix(in srgb, var(--pink) 8%, transparent)" stroke="color-mix(in srgb, var(--pink) 25%, transparent)" stroke-width="1"/>
<text x="720" y="452" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--pink)">admin-svc</text>
<text x="720" y="470" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">CQRS read model · tenant ops · dead-letter</text>
<text x="480" y="498" text-anchor="middle" font-family="var(--mono)" font-size="9" fill="var(--faint)" letter-spacing="0.1em">CROSS-CUTTING</text>
<rect x="20" y="506" width="920" height="122" rx="8" fill="var(--surface)" stroke="var(--border)" stroke-width="0.5"/>
<rect x="36" y="520" width="168" height="94" rx="6" fill="var(--surface2)" stroke="var(--border2)" stroke-width="0.5"/>
<text x="120" y="549" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" fill="var(--text)">Redis</text>
<text x="120" y="567" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">rate limit</text>
<text x="120" y="585" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">idempotency · registry</text>
<rect x="214" y="520" width="168" height="94" rx="6" fill="var(--surface2)" stroke="var(--border2)" stroke-width="0.5"/>
<text x="298" y="549" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" fill="var(--text)">S3</text>
<text x="298" y="567" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">payloads · audit log</text>
<text x="298" y="585" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">pg_dump backups</text>
<rect x="392" y="520" width="168" height="94" rx="6" fill="var(--surface2)" stroke="var(--border2)" stroke-width="0.5"/>
<text x="476" y="549" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" fill="var(--text)">OpenTelemetry</text>
<text x="476" y="567" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">traces · metrics</text>
<text x="476" y="585" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">→ CloudWatch</text>
<rect x="570" y="520" width="168" height="94" rx="6" fill="var(--surface2)" stroke="var(--border2)" stroke-width="0.5"/>
<text x="654" y="549" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" fill="var(--text)">Secrets Manager</text>
<text x="654" y="567" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">creds · API keys</text>
<text x="654" y="585" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">tokens</text>
<rect x="748" y="520" width="168" height="94" rx="6" fill="var(--surface2)" stroke="var(--border2)" stroke-width="0.5"/>
<text x="832" y="549" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" fill="var(--text)">KMS</text>
<text x="832" y="567" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">RDS + S3</text>
<text x="832" y="585" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">at-rest enc.</text>
</svg>
:::

## Services — bounded contexts

:::cards
:::card gateway "gateway-svc" "owns: auth, routing, tenant resolution"
- API Gateway pattern
- circuit breaker
- token bucket
- mTLS
Single public entry point. JWT validation, per-tenant rate limiting via atomic Lua scripts in Redis, and downstream routing via gRPC. Circuit breaker implemented as a custom Tower::Layer — trips on error rate threshold, half-opens to probe recovery.
:::
:::card queue "enqueue-svc" "owns: job ingestion, outbox, idempotency"
- outbox pattern
- Bloom filter
- SKIP LOCKED
- event sourcing
Writes job + outbox row in a single transaction — no dual-write risk. Bloom filter pre-screens idempotency keys before the Redis round-trip, cutting ~80% of duplicate checks. Job state is an append-only event log, never an overwritten status column.
:::
:::card worker "worker-svc" "owns: dequeue, shard routing, fan-out"
- consistent hashing
- SWIM gossip
- lock-free MPSC
- backpressure
N instances, each a gossip node. A BTreeMap vnode ring routes notifications to shards — join/leave migrates only adjacent keys (~1/N). Lock-free MPSC channels connect the gossip, dequeue, and fan-out tasks inside each instance. No mutex on the hot path.
:::
:::card delivery "delivery-email" "owns: SES delivery, email retry state"
- bulkhead
- SES rate awareness
- decorrelated jitter
Calls SES v2 with send-rate awareness — tracks quota consumption and signals backpressure upstream before hitting the SES throttle. Separate ECS service with its own pool. A SES outage cannot starve SMS or webhook workers.
:::
:::card delivery "delivery-sms" "owns: Twilio delivery, SMS retry state"
- bulkhead
- per-tenant rate limit
- decorrelated jitter
Twilio HTTP client with per-tenant send-rate limiting via Redis token bucket. Separate failure domain — a Twilio outage or rate-limit breach is contained here. Retry uses decorrelated jitter across transient errors and Twilio 429s.
:::
:::card delivery "delivery-webhook" "owns: HTTP delivery, HMAC signing"
- bulkhead
- HMAC-SHA256
- strict timeout
Outbound POST with HMAC-SHA256 payload signing so receivers verify authenticity without a shared secret in the URL. Strict per-request timeout stops a slow consumer from blocking the pool. Retries on 5xx; 4xx goes straight to dead-letter.
:::
:::card scheduler "scheduler-svc" "owns: cron, delayed jobs, saga orchestration"
- min-heap
- saga
- distributed lock
BinaryHeap over next_run_at — O(1) peek, O(log N) insert. A Postgres advisory lock ensures only one replica fires a given job across a scaled deployment. Orchestrates multi-step flows with explicit compensation on failure.
:::
:::card admin "admin-svc" "owns: tenant ops, read model, dead-letter"
- CQRS
- RDS read replica
- event replay
Separate read path — queries delivery_log and job_events projections from the RDS read replica. Writes go through enqueue-svc; reads never touch the primary. Dead-letter replay and job-state reconstruction from the event log.
:::
:::

## Service communication

:::comm-table
gateway → enqueue-svc | gRPC | grpc | sync request/reply | circuit breaker trips → 503 to client
gateway → admin-svc | gRPC | grpc | sync request/reply | circuit breaker → graceful degradation
enqueue-svc → worker-svc | async queue | async | outbox + CDC + LISTEN/NOTIFY | worker down → jobs persist in Postgres, zero loss
worker-svc → delivery-* | gRPC | grpc | fan-out, bulkhead per channel | channel down → dead-letter; others unaffected
scheduler-svc → enqueue-svc | gRPC | grpc | saga orchestration step | enqueue fail → saga compensates in reverse
worker-svc ↔ worker-svc | UDP gossip | udp | SWIM probe + epidemic broadcast | partition → suspect → dead → ring rebalance
all services → Postgres | TCP / sqlx pool | | connection pool, schema per service | Multi-AZ failover, pool reconnect
all services → Redis | TCP / fred-rs | | rate limit · idempotency · backpressure | Redis down → configurable allow-all fallback
:::

## How it was built — key decisions

:::accordion 1 "Postgres as the queue broker" "SKIP LOCKED · LISTEN/NOTIFY · outbox · event sourcing" open
:::decision "Why Postgres, and where it breaks"
A Postgres-native queue (like Graphile Worker, River, Oban) keeps job state transactional with the rest of the app. No external broker, no dual-write race, no new failure domain. The honest tradeoffs: Postgres becomes the throughput ceiling at very high write rates, WAL amplifies under heavy churn, and cross-region queue replication is hard. Acceptable for this scale.
:::
:::decision "SKIP LOCKED for concurrent dequeue"
Multiple workers claim different jobs from the same table with zero serialization conflicts — no advisory locks, no SELECT FOR UPDATE blocking. Rows locked by another transaction are skipped entirely. The same mechanism behind pgqueue, Graphile Worker, and River.
:::
:::decision "LISTEN/NOTIFY for low-latency wake"
Workers sleep on a Postgres channel and wake on INSERT rather than polling. Push for latency, pull for correctness — the outbox CDC task guarantees at-least-once delivery regardless of whether the notification arrived.
:::
:::decision "Event log, not status column"
Job state is an append-only sequence: Enqueued → Claimed → Failed → Retried → Delivered. Current state is a projection. Audit trail is free, replay is exact. Overwriting a status column destroys history and makes debugging retried failures guesswork.
:::
:::

:::accordion 2 "Distributed worker fleet" "consistent hashing · SWIM gossip · lock-free concurrency" blue
:::decision "Consistent hashing for shard routing"
BTreeMap vnode ring over a 2³² token space. 150 virtual nodes per worker smooth distribution. On join/leave, only the adjacent token range migrates — ~1/N of total keys. Proven with a test: add a worker, measure the fraction of keys that moved.
:::
:::decision "SWIM-lite for membership"
Direct ping → suspect on timeout → indirect ping via K random peers → dead on no ack. Epidemic broadcast piggybacks membership deltas on outgoing pings — O(log N) convergence without a coordinator. A dead event triggers ring rebalance automatically.
:::
:::decision "Lock-free MPSC between tasks"
crossbeam-channel connects the gossip, dequeue, and fan-out tasks inside each instance. No mutex on the hot path. AtomicU8 for node liveness with Acquire/Release ordering — not SeqCst, which would be correct but unnecessarily expensive.
:::
:::decision "Zero-copy payload fan-out"
Payloads are wrapped in bytes::Bytes. Fan-out to N delivery channels clones the Arc pointer, not the heap allocation. A criterion benchmark with allocation counting confirms zero extra heap allocations per channel.
:::
:::

:::accordion 3 "Reliability under failure" "bulkhead · circuit breaker · backpressure · chaos testing" purple
:::decision "Three delivery services, not one"
Email, SMS, and webhook are separate ECS services with separate pipelines and failure domains. A SES outage tripping circuits has zero effect on Twilio throughput. The bulkhead makes failure boundaries explicit rather than accidental.
:::
:::decision "End-to-end backpressure"
Each delivery service signals capacity upstream near saturation. worker-svc aggregates via an atomic queue-depth counter and propagates upstream to enqueue-svc. Unbounded queues cause silent data loss; this prevents it.
:::
:::decision "Decorrelated jitter, not exponential"
Naive exponential backoff synchronizes retries across instances and causes thundering herd after mass failure. Decorrelated jitter (sleep = min(cap, random(base, prev × 3))) keeps retry waves spread over time.
:::
:::decision "Chaos test suite"
A --chaos flag randomly kills workers mid-flight, delays acks, and injects partitions. A run audits the delivery_log and proves zero message loss. That's the only real proof of reliability — review alone isn't enough.
:::
:::

:::accordion 4 "Cloud infrastructure" "ECS · RDS · Terraform · IAM · observability" green
:::decision "Everything in Terraform"
VPC with public/private split, SGs as code, one ECS task definition per service, RDS multi-AZ + read replica, ElastiCache, Secrets Manager, KMS, Route 53, ACM. Nothing clicked in the console — infra is reproducible and reviewable.
:::
:::decision "IRSA over static credentials"
Each ECS task assumes its own least-privilege IAM role via IRSA. enqueue-svc writes S3 and reads Secrets Manager; delivery-email calls SES. No shared credentials, no static keys in env vars or images.
:::
:::decision "Custom scaling metric"
worker-svc auto-scales on a custom CloudWatch metric — Postgres queue depth — not CPU. CPU is the wrong signal for a queue worker: low when idle, spiking when overwhelmed. Queue depth is what actually needs to scale against.
:::
:::decision "OpenTelemetry throughout"
Every service emits traces via tracing-opentelemetry. One trace ID spans gateway → enqueue → worker → delivery across gRPC boundaries via propagated context. OTLP export to CloudWatch in prod, Jaeger locally.
:::
:::

:::accordion 5 "Service communication choices" "gRPC · protobuf · per-service schema · UUID v7" warn
:::decision "gRPC over REST for inter-service"
gRPC gives strongly-typed protobuf contracts, generated client stubs, binary encoding (~3-10× smaller than JSON), and streaming. Breaking changes are caught at compile time, not at runtime in production.
:::
:::decision "Per-service Postgres schema"
Each service owns its tables under a named schema. No service queries another's tables directly — cross-service reads go through gRPC. This enforces bounded-context ownership at the database level.
:::
:::decision "UUID v7 for sortable IDs"
UUID v4 is random — poor index locality, page splits under write load. UUID v7 is time-ordered: new rows land at the end of the index, giving sequential writes and far better insert throughput on jobs and job_events.
:::
:::decision "Tokio over async-std"
axum, tonic, sqlx, fred, and crossbeam all integrate directly with Tokio. Ecosystem coherence matters more than runtime micro-benchmarks at this scale.
:::
:::

## Engineering depth

:::tabs
:::tab "Microservices"
:::concept micro "Outbox pattern"
enqueue-svc writes job + outbox row in one transaction. A CDC task reads the outbox, publishes to worker-svc, then deletes the row — reliable publishing without a distributed transaction or dual-write race.
:::
:::concept micro "Saga — choreography vs orchestration"
Delivery fan-out uses choreography; multi-step scheduler flows use an explicit orchestration state machine that compensates in reverse on failure. Both patterns implemented, both understood.
:::
:::concept micro "Circuit breaker as Tower::Layer"
gateway-svc wraps downstream gRPC in a from-scratch breaker: Closed → Open on error rate, Open → Half-open after timeout, Half-open → Closed on probe success. Composable with other Tower middleware.
:::
:::concept micro "CQRS — separate read and write models"
Writes flow through enqueue-svc to the primary; reads through admin-svc against the read replica. The write model is normalized for correctness; the read model is denormalized for delivery analytics.
:::
:::
:::tab "Distributed systems"
:::concept dist "SWIM failure detection"
Direct ping → indirect ping via K peers → suspect → dead. Epidemic dissemination piggybacks on pings; convergence is O(log N). False-positive rate is tunable against detection latency — a real tradeoff.
:::
:::concept dist "Consistent hashing with virtual nodes"
BTreeMap over a 2³² token space, 150 vnodes per worker. A node leaving migrates only ~1/N of keys. Replication factor 2: each notification has a primary shard and one replica.
:::
:::concept dist "At-least-once with idempotency"
Jobs retry on failure; a Bloom filter pre-screens idempotency keys before a Redis SET NX confirms dedup. ~80% of duplicate checks never reach Redis. Delivery guaranteed, double-firing prevented.
:::
:::concept dist "End-to-end backpressure"
Delivery services signal saturation upstream via a flag in gRPC responses; worker-svc tracks it with an atomic counter and signals enqueue-svc to reject new jobs past threshold. Unbounded queues are the classic silent failure.
:::
:::
:::tab "System design"
:::concept sysdes "Push + pull hybrid delivery"
LISTEN/NOTIFY wakes workers with microsecond latency when a job is inserted. SKIP LOCKED handles the actual claim. Push gives low latency; pull gives correctness under failure.
:::
:::concept sysdes "Atomic rate limiting in Redis"
Token bucket and sliding window rate limiters run as Lua scripts executed atomically in Redis. Two separate INCR + EXPIRE commands would race — any limit that can be violated under concurrent load is not a limit.
:::
:::concept sysdes "Multi-tenant isolation at row level"
Every table carries a tenant_id column. Per-tenant rate limits, queue depth budgets, and backpressure thresholds are configurable — one noisy tenant cannot exhaust another's delivery capacity.
:::
:::concept sysdes "Graceful degradation by design"
Redis unavailability falls back to allow-all rate limiting; an SES outage trips the circuit and jobs accumulate in Postgres. No single component failure causes data loss.
:::
:::
:::tab "Rust"
:::concept rust "Custom Tower middleware"
The circuit breaker is a Tower::Layer + Tower::Service pair with each state transition modeled explicitly — composable with auth and tracing layers without coupling.
:::
:::concept rust "Atomic memory ordering"
AtomicU8 encodes liveness (alive/suspect/dead). The gossip task writes with Release; routing reads with Acquire. SeqCst would also be correct but imposes a global fence — unnecessary for a single writer/reader pair.
:::
:::concept rust "Async stream composition with pin-project"
The CDC outbox reader is a self-referential async stream via pin-project. tokio::select! multiplexes the gossip and dequeue loops inside each task — explicit waker propagation, no missed wakeups.
:::
:::concept rust "Graceful shutdown with CancellationToken"
A tokio-util CancellationToken propagates through the task tree. On SIGTERM, in-flight jobs drain before exit — proven by running the chaos suite across a rolling ECS deploy.
:::
:::
:::tab "Performance"
:::concept perf "Lock-free MPSC on the hot path"
crossbeam-channel replaces a Mutex<VecDeque> between gossip, dequeue, and fan-out tasks. Benchmarked under 10k rps: measurably lower p99 and no lock-contention spikes.
:::
:::concept perf "Zero-copy fan-out"
Payloads held as bytes::Bytes; fanning out to 3 channels clones the Arc three times — no per-channel allocation. A criterion benchmark with allocation counting confirms a flat count.
:::
:::concept perf "Bloom filter to cut Redis round-trips"
A per-process Bloom filter pre-screens idempotency keys (zero false negatives). In duplicate-heavy workloads ~80% of Redis SET NX calls are skipped.
:::
:::concept perf "Atomic queue depth without contention"
Depth is an Arc<AtomicUsize> incremented on enqueue, decremented on completion. The backpressure check is a single atomic load — never blocks on the hot path under burst load.
:::
:::
:::tab "Algorithms"
:::concept dsa "BTreeMap as a hash ring"
BTreeMap<u32, WorkerId> maps token positions to workers; clockwise successor lookup is a range() call — O(log N). Ordered iteration makes successor lookup trivial without a custom structure.
:::
:::concept dsa "Min-heap for deadline scheduling"
BinaryHeap with Reverse<Instant> orders jobs by next_run_at. O(1) peek, O(log N) insert. The scheduler sleeps until the top deadline rather than polling.
:::
:::concept dsa "Bloom filter for probabilistic dedup"
Constant-time membership with zero false negatives; the false-positive rate trades against memory. Correct use requires understanding that asymmetry.
:::
:::concept dsa "Michael-Scott lock-free queue"
crossbeam-channel's internal queue is a CAS-based MPSC structure. Understanding the ABA problem and the CAS loop is the depth behind using the library.
:::
:::
:::

## AWS infrastructure

:::grid
:::gitem "ECS Fargate"
One task definition per service. Independent deploy pipelines. Auto-scales on queue depth, not CPU.
:::
:::gitem "ALB · Route 53"
ALB in public subnet, all services private. Per-tenant subdomain routing via listener rules. ACM TLS.
:::
:::gitem "RDS Postgres · Multi-AZ"
Multi-AZ primary for HA failover. Read replica for admin-svc's CQRS read model. RTO tested and measured.
:::
:::gitem "ElastiCache Redis"
Cluster mode. Rate limiting, idempotency keys, worker registry, channel backpressure signals.
:::
:::gitem "S3 · SSE-KMS"
Large payload spill, audit log export, pg_dump backup. Server-side encryption via KMS.
:::
:::gitem "IAM · IRSA"
Each ECS task assumes its own least-privilege role. No static keys anywhere.
:::
:::gitem "Secrets Manager"
DB credentials, API keys, and Twilio tokens fetched at startup per service. Rotation without redeploy.
:::
:::gitem "KMS"
RDS encryption at rest, S3 SSE-KMS, ACM Private CA for inter-service mTLS certificates.
:::
:::gitem "CloudWatch · X-Ray"
OTel OTLP export per service. Custom queue-depth metric drives auto-scaling. Distributed traces via X-Ray.
:::
:::gitem "VPC Endpoints"
Interface endpoints for S3, Secrets Manager, and ECR — traffic stays in the VPC, off the NAT path.
:::
:::gitem "WAF · Shield"
WAF on the ALB with rate-based rules before gateway-svc limiting. Shield Standard for volumetric DDoS.
:::
:::gitem "ECR · GitHub Actions"
One ECR repo per service. Image scanning on push. CI builds, tests, pushes on merge; rolling deploy with rollback.
:::
:::

## Data model


:::diagram
<svg width="100%" viewBox="0 0 940 640" style="display:block;min-width:700px;">
<g>
<rect x="20" y="20" width="200" height="178" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--acc) 35%, transparent)" stroke-width="1.5"/>
<rect x="20" y="20" width="200" height="30" rx="6" fill="color-mix(in srgb, var(--acc) 12%, transparent)" stroke="color-mix(in srgb, var(--acc) 35%, transparent)" stroke-width="1.5"/>
<rect x="20" y="43" width="200" height="7" rx="0" fill="color-mix(in srgb, var(--acc) 12%, transparent)" stroke="none"/>
<text x="120" y="40" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--acc)">tenants</text>
<line x1="20" y1="50" x2="220" y2="50" stroke="color-mix(in srgb, var(--acc) 20%, transparent)" stroke-width="0.5"/>
<text x="36" y="68" font-family="var(--mono)" font-size="10" fill="var(--muted)">id</text>
<text x="184" y="68" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--warn)">uuid PK</text>
<text x="36" y="88" font-family="var(--mono)" font-size="10" fill="var(--muted)">name</text>
<text x="184" y="88" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">text</text>
<text x="36" y="108" font-family="var(--mono)" font-size="10" fill="var(--muted)">api_key_hash</text>
<text x="184" y="108" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">text</text>
<text x="36" y="128" font-family="var(--mono)" font-size="10" fill="var(--muted)">rate_limit_rps</text>
<text x="184" y="128" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">int</text>
<text x="36" y="148" font-family="var(--mono)" font-size="10" fill="var(--muted)">schema</text>
<text x="184" y="148" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">text</text>
<text x="36" y="168" font-family="var(--mono)" font-size="10" fill="var(--muted)">created_at</text>
<text x="184" y="168" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">timestamptz</text>
<line x1="20" y1="178" x2="220" y2="178" stroke="var(--border)" stroke-width="0.5"/>
<text x="36" y="193" font-family="var(--mono)" font-size="9" fill="var(--faint)">enqueue schema</text>
</g>
<g>
<rect x="260" y="20" width="220" height="258" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--acc) 35%, transparent)" stroke-width="1.5"/>
<rect x="260" y="20" width="220" height="30" rx="6" fill="color-mix(in srgb, var(--acc) 12%, transparent)" stroke="color-mix(in srgb, var(--acc) 35%, transparent)" stroke-width="1.5"/>
<rect x="260" y="43" width="220" height="7" rx="0" fill="color-mix(in srgb, var(--acc) 12%, transparent)" stroke="none"/>
<text x="370" y="40" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--acc)">jobs</text>
<line x1="260" y1="50" x2="480" y2="50" stroke="color-mix(in srgb, var(--acc) 20%, transparent)" stroke-width="0.5"/>
<text x="276" y="68" font-family="var(--mono)" font-size="10" fill="var(--muted)">id</text>
<text x="464" y="68" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--warn)">uuid PK</text>
<text x="276" y="88" font-family="var(--mono)" font-size="10" fill="var(--muted)">tenant_id</text>
<text x="464" y="88" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--blue)">uuid FK</text>
<text x="276" y="108" font-family="var(--mono)" font-size="10" fill="var(--muted)">status</text>
<text x="464" y="108" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">text</text>
<text x="276" y="128" font-family="var(--mono)" font-size="10" fill="var(--muted)">priority</text>
<text x="464" y="128" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">smallint</text>
<text x="276" y="148" font-family="var(--mono)" font-size="10" fill="var(--muted)">payload</text>
<text x="464" y="148" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">jsonb</text>
<text x="276" y="168" font-family="var(--mono)" font-size="10" fill="var(--muted)">payload_s3_key</text>
<text x="464" y="168" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">text?</text>
<text x="276" y="188" font-family="var(--mono)" font-size="10" fill="var(--muted)">idempotency_key</text>
<text x="464" y="188" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">text</text>
<text x="276" y="208" font-family="var(--mono)" font-size="10" fill="var(--muted)">attempts</text>
<text x="464" y="208" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">int</text>
<text x="276" y="228" font-family="var(--mono)" font-size="10" fill="var(--muted)">run_at</text>
<text x="464" y="228" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">timestamptz</text>
<text x="276" y="248" font-family="var(--mono)" font-size="10" fill="var(--muted)">created_at</text>
<text x="464" y="248" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">timestamptz</text>
<line x1="260" y1="258" x2="480" y2="258" stroke="var(--border)" stroke-width="0.5"/>
<text x="276" y="272" font-family="var(--mono)" font-size="9" fill="var(--faint)">enqueue schema</text>
</g>
<g>
<rect x="540" y="20" width="200" height="198" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--blue) 35%, transparent)" stroke-width="1.5"/>
<rect x="540" y="20" width="200" height="30" rx="6" fill="color-mix(in srgb, var(--blue) 10%, transparent)" stroke="color-mix(in srgb, var(--blue) 35%, transparent)" stroke-width="1.5"/>
<rect x="540" y="43" width="200" height="7" rx="0" fill="color-mix(in srgb, var(--blue) 10%, transparent)" stroke="none"/>
<text x="640" y="40" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--blue)">job_events</text>
<line x1="540" y1="50" x2="740" y2="50" stroke="color-mix(in srgb, var(--blue) 20%, transparent)" stroke-width="0.5"/>
<text x="556" y="68" font-family="var(--mono)" font-size="10" fill="var(--muted)">id</text>
<text x="724" y="68" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--warn)">bigserial PK</text>
<text x="556" y="88" font-family="var(--mono)" font-size="10" fill="var(--muted)">job_id</text>
<text x="724" y="88" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--blue)">uuid FK</text>
<text x="556" y="108" font-family="var(--mono)" font-size="10" fill="var(--muted)">event</text>
<text x="724" y="108" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">text</text>
<text x="556" y="128" font-family="var(--mono)" font-size="10" fill="var(--muted)">worker_id</text>
<text x="724" y="128" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">text</text>
<text x="556" y="148" font-family="var(--mono)" font-size="10" fill="var(--muted)">detail</text>
<text x="724" y="148" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">jsonb</text>
<text x="556" y="168" font-family="var(--mono)" font-size="10" fill="var(--muted)">created_at</text>
<text x="724" y="168" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">timestamptz</text>
<line x1="540" y1="178" x2="740" y2="178" stroke="var(--border)" stroke-width="0.5"/>
<text x="556" y="193" font-family="var(--mono)" font-size="9" fill="var(--faint)">enqueue schema</text>
</g>
<g>
<rect x="760" y="20" width="160" height="158" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--blue) 35%, transparent)" stroke-width="1.5"/>
<rect x="760" y="20" width="160" height="30" rx="6" fill="color-mix(in srgb, var(--blue) 10%, transparent)" stroke="color-mix(in srgb, var(--blue) 35%, transparent)" stroke-width="1.5"/>
<rect x="760" y="43" width="160" height="7" rx="0" fill="color-mix(in srgb, var(--blue) 10%, transparent)" stroke="none"/>
<text x="840" y="40" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--blue)">outbox</text>
<line x1="760" y1="50" x2="920" y2="50" stroke="color-mix(in srgb, var(--blue) 20%, transparent)" stroke-width="0.5"/>
<text x="776" y="68" font-family="var(--mono)" font-size="10" fill="var(--muted)">id</text>
<text x="904" y="68" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--warn)">uuid PK</text>
<text x="776" y="88" font-family="var(--mono)" font-size="10" fill="var(--muted)">job_id</text>
<text x="904" y="88" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--blue)">uuid FK</text>
<text x="776" y="108" font-family="var(--mono)" font-size="10" fill="var(--muted)">payload</text>
<text x="904" y="108" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">text</text>
<text x="776" y="128" font-family="var(--mono)" font-size="10" fill="var(--muted)">processed</text>
<text x="904" y="128" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">bool</text>
<text x="776" y="148" font-family="var(--mono)" font-size="10" fill="var(--muted)">created_at</text>
<text x="904" y="148" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">timestamptz</text>
<line x1="760" y1="158" x2="920" y2="158" stroke="var(--border)" stroke-width="0.5"/>
<text x="776" y="173" font-family="var(--mono)" font-size="9" fill="var(--faint)">enqueue schema</text>
</g>
<g>
<rect x="20" y="360" width="220" height="218" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--purple) 35%, transparent)" stroke-width="1.5"/>
<rect x="20" y="360" width="220" height="30" rx="6" fill="color-mix(in srgb, var(--purple) 10%, transparent)" stroke="color-mix(in srgb, var(--purple) 35%, transparent)" stroke-width="1.5"/>
<rect x="20" y="383" width="220" height="7" rx="0" fill="color-mix(in srgb, var(--purple) 10%, transparent)" stroke="none"/>
<text x="130" y="380" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--purple)">notifications</text>
<line x1="20" y1="390" x2="240" y2="390" stroke="color-mix(in srgb, var(--purple) 20%, transparent)" stroke-width="0.5"/>
<text x="36" y="408" font-family="var(--mono)" font-size="10" fill="var(--muted)">id</text>
<text x="224" y="408" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--warn)">uuid PK</text>
<text x="36" y="428" font-family="var(--mono)" font-size="10" fill="var(--muted)">tenant_id</text>
<text x="224" y="428" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--blue)">uuid FK</text>
<text x="36" y="448" font-family="var(--mono)" font-size="10" fill="var(--muted)">recipient_id</text>
<text x="224" y="448" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">text</text>
<text x="36" y="468" font-family="var(--mono)" font-size="10" fill="var(--muted)">seq</text>
<text x="224" y="468" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">bigint</text>
<text x="36" y="488" font-family="var(--mono)" font-size="10" fill="var(--muted)">channels</text>
<text x="224" y="488" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">text[]</text>
<text x="36" y="508" font-family="var(--mono)" font-size="10" fill="var(--muted)">template</text>
<text x="224" y="508" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">text</text>
<text x="36" y="528" font-family="var(--mono)" font-size="10" fill="var(--muted)">vars</text>
<text x="224" y="528" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">jsonb</text>
<text x="36" y="548" font-family="var(--mono)" font-size="10" fill="var(--muted)">created_at</text>
<text x="224" y="548" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">timestamptz</text>
<line x1="20" y1="558" x2="240" y2="558" stroke="var(--border)" stroke-width="0.5"/>
<text x="36" y="573" font-family="var(--mono)" font-size="9" fill="var(--faint)">worker schema</text>
</g>
<g>
<rect x="300" y="360" width="220" height="218" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--purple) 35%, transparent)" stroke-width="1.5"/>
<rect x="300" y="360" width="220" height="30" rx="6" fill="color-mix(in srgb, var(--purple) 10%, transparent)" stroke="color-mix(in srgb, var(--purple) 35%, transparent)" stroke-width="1.5"/>
<rect x="300" y="383" width="220" height="7" rx="0" fill="color-mix(in srgb, var(--purple) 10%, transparent)" stroke="none"/>
<text x="410" y="380" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--purple)">delivery_log</text>
<line x1="300" y1="390" x2="520" y2="390" stroke="color-mix(in srgb, var(--purple) 20%, transparent)" stroke-width="0.5"/>
<text x="316" y="408" font-family="var(--mono)" font-size="10" fill="var(--muted)">id</text>
<text x="504" y="408" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--warn)">bigserial PK</text>
<text x="316" y="428" font-family="var(--mono)" font-size="10" fill="var(--muted)">notification_id</text>
<text x="504" y="428" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--blue)">uuid FK</text>
<text x="316" y="448" font-family="var(--mono)" font-size="10" fill="var(--muted)">channel</text>
<text x="504" y="448" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">text</text>
<text x="316" y="468" font-family="var(--mono)" font-size="10" fill="var(--muted)">status</text>
<text x="504" y="468" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">text</text>
<text x="316" y="488" font-family="var(--mono)" font-size="10" fill="var(--muted)">attempt</text>
<text x="504" y="488" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">int</text>
<text x="316" y="508" font-family="var(--mono)" font-size="10" fill="var(--muted)">latency_ms</text>
<text x="504" y="508" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">int</text>
<text x="316" y="528" font-family="var(--mono)" font-size="10" fill="var(--muted)">error</text>
<text x="504" y="528" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">text?</text>
<text x="316" y="548" font-family="var(--mono)" font-size="10" fill="var(--muted)">created_at</text>
<text x="504" y="548" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">timestamptz</text>
<line x1="300" y1="558" x2="520" y2="558" stroke="var(--border)" stroke-width="0.5"/>
<text x="316" y="573" font-family="var(--mono)" font-size="9" fill="var(--faint)">admin schema</text>
</g>
<g>
<rect x="580" y="360" width="200" height="198" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--faint) 80%, transparent)" stroke-width="1.5"/>
<rect x="580" y="360" width="200" height="30" rx="6" fill="color-mix(in srgb, var(--faint) 30%, transparent)" stroke="color-mix(in srgb, var(--faint) 80%, transparent)" stroke-width="1.5"/>
<rect x="580" y="383" width="200" height="7" rx="0" fill="color-mix(in srgb, var(--faint) 30%, transparent)" stroke="none"/>
<text x="680" y="380" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--muted)">dead_letter</text>
<line x1="580" y1="390" x2="780" y2="390" stroke="color-mix(in srgb, var(--faint) 50%, transparent)" stroke-width="0.5"/>
<text x="596" y="408" font-family="var(--mono)" font-size="10" fill="var(--muted)">id</text>
<text x="764" y="408" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--warn)">uuid PK</text>
<text x="596" y="428" font-family="var(--mono)" font-size="10" fill="var(--muted)">original_job_id</text>
<text x="764" y="428" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">uuid</text>
<text x="596" y="448" font-family="var(--mono)" font-size="10" fill="var(--muted)">tenant_id</text>
<text x="764" y="448" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--blue)">uuid FK</text>
<text x="596" y="468" font-family="var(--mono)" font-size="10" fill="var(--muted)">last_error</text>
<text x="764" y="468" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">text</text>
<text x="596" y="488" font-family="var(--mono)" font-size="10" fill="var(--muted)">payload</text>
<text x="764" y="488" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">jsonb</text>
<text x="596" y="508" font-family="var(--mono)" font-size="10" fill="var(--muted)">failed_at</text>
<text x="764" y="508" text-anchor="end" font-family="var(--mono)" font-size="10" fill="var(--faint)">timestamptz</text>
<line x1="580" y1="518" x2="780" y2="518" stroke="var(--border)" stroke-width="0.5"/>
<text x="596" y="533" font-family="var(--mono)" font-size="9" fill="var(--faint)">admin schema</text>
</g>
<line x1="220" y1="88" x2="260" y2="88" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="120" y1="198" x2="120" y2="340" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="120" y1="340" x2="130" y2="340" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="130" y1="340" x2="130" y2="360" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="220" y1="148" x2="248" y2="148" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="248" y1="148" x2="248" y2="330" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="248" y1="330" x2="680" y2="330" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="680" y1="330" x2="680" y2="360" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="480" y1="88" x2="540" y2="88" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="480" y1="128" x2="520" y2="128" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="520" y1="128" x2="520" y2="70" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="520" y1="70" x2="760" y2="70" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="240" y1="428" x2="300" y2="428" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<text x="240" y="84" font-family="var(--mono)" font-size="9" fill="var(--faint)">1:N</text>
<text x="490" y="84" font-family="var(--mono)" font-size="9" fill="var(--faint)">1:N</text>
<text x="244" y="428" font-family="var(--mono)" font-size="9" fill="var(--faint)">1:N</text>
<rect x="20" y="608" width="8" height="8" rx="2" fill="color-mix(in srgb, var(--acc) 50%, transparent)"/>
<text x="32" y="616" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--faint)">enqueue schema</text>
<rect x="150" y="608" width="8" height="8" rx="2" fill="color-mix(in srgb, var(--blue) 50%, transparent)"/>
<text x="162" y="616" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--faint)">worker / event schema</text>
<rect x="320" y="608" width="8" height="8" rx="2" fill="color-mix(in srgb, var(--purple) 50%, transparent)"/>
<text x="332" y="616" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--faint)">admin schema</text>
<rect x="450" y="608" width="8" height="8" rx="2" fill="color-mix(in srgb, var(--faint) 80%, transparent)"/>
<text x="462" y="616" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--faint)">shared / ops</text>
<text x="600" y="616" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--warn)">PK</text>
<text x="624" y="616" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--faint)">·</text>
<text x="632" y="616" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--blue)">FK</text>
<text x="652" y="616" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--faint)">· --- relation</text>
</svg>
:::

## Tech stack

:::stack
axum | HTTP API + Tower middleware chain
tonic + prost | gRPC server, client, codegen from .proto
tokio | async runtime throughout all services
tower | circuit breaker + middleware composition
tower-http | request tracing · compression · timeouts
sqlx | Postgres · compile-time query validation
fred | Redis · rate limiter · worker registry
crossbeam-channel | lock-free MPSC on the hot path
bytes | zero-copy payload fan-out
bloom | probabilistic idempotency pre-screen
aws-sdk-rust | SES v2 · S3 · Secrets Manager
tracing-opentelemetry | OTel span instrumentation per service
opentelemetry-otlp | OTLP export → CloudWatch · Jaeger
metrics + metrics-exporter-prometheus | custom metrics emission · queue depth gauge
tokio-console | async task profiling + starvation detection
criterion | benchmarking · allocation counting
cargo-heaptrack | heap allocation profiling
pin-project | self-referential async stream structs
tokio-util | CancellationToken · graceful shutdown
uuid (v7) | time-ordered IDs · sequential index writes
thiserror | typed errors across service boundaries
jsonwebtoken | JWT validation in gateway-svc
hmac + sha2 | webhook payload signing · vnode hashing
argon2 | tenant API key hashing
reqwest | outbound webhook HTTP delivery
testcontainers | Postgres + Redis in integration tests
refinery | versioned SQL migrations
:::

## Decisions worth discussing

:::signal-list
:::sig storage db
SKIP LOCKED gives lock-free row exclusion without advisory locks or serializable transactions. Multiple workers claim different jobs concurrently with no conflicts. Compared to SELECT FOR UPDATE, it never blocks — it simply skips locked rows and moves on.
:::
:::sig storage db
LISTEN/NOTIFY is not reliable for at-least-once delivery — a worker that crashes between notification and claim loses the message. The outbox CDC task handles delivery guarantees independently. LISTEN/NOTIFY is used only for low-latency wake, not as the delivery mechanism.
:::
:::sig storage db
Append-only event log instead of a mutable status column. Replaying job_events reconstructs any job's history at any point in time. This makes debugging failures trivial and makes the dead-letter replay in admin-svc exact rather than approximate.
:::
:::sig microservices micro
Outbox pattern over dual-write: writing to the queue atomically with the job record means there's no window where the job exists but hasn't been dispatched — or was dispatched but the write failed. The CDC task provides the eventual publishing guarantee.
:::
:::sig microservices micro
Circuit breaker as a Tower::Layer rather than a global flag: it's scoped to the downstream service it protects, composable with other middleware, and testable in isolation. A global flag would require coordination across all goroutines and can't be per-route.
:::
:::sig microservices micro
CQRS because the write path and read path have genuinely different access patterns. The write path needs low-latency transactional inserts. The admin read path runs multi-join analytics queries over millions of delivery_log rows. Forcing both through the same model means optimizing for neither.
:::
:::sig distributed dist
SWIM over a central heartbeat: a heartbeat server is a single point of failure and a bottleneck at scale. SWIM scales O(log N) and has no coordinator. The tradeoff is that false positive detection latency is tunable but never zero — this is understood and accounted for in the chaos tests.
:::
:::sig distributed dist
Consistent hashing with 150 virtual nodes: without virtual nodes, removing a single physical worker reassigns all its keys to one successor, causing a hotspot. Virtual nodes spread the impact across the ring. 150 per worker is the Cassandra default — a well-studied heuristic, not arbitrary.
:::
:::sig distributed dist
Decorrelated jitter over exponential backoff: after a mass failure, naive exponential backoff synchronizes retries across instances at the same intervals. Decorrelated jitter breaks that synchronization. The thundering herd problem it prevents is not theoretical — it has taken down production systems.
:::
:::sig infrastructure cloud
Queue depth as the ECS scaling metric instead of CPU: a queue worker's CPU is low when it's idle and spikes when overwhelmed. By the time CPU triggers scale-out, the queue has already grown. Queue depth is a leading indicator; CPU is a lagging one.
:::
:::sig infrastructure cloud
IRSA over a shared IAM role: each service needs exactly the permissions its function requires. enqueue-svc needs S3 write and Secrets Manager read. delivery-email needs SES send. A shared role is a security smell — credential scope should be minimal and auditable per service.
:::
:::sig Rust rust
Acquire/Release on AtomicU8 node state rather than SeqCst: SeqCst imposes a total global order on all atomic operations across all threads — unnecessarily expensive here. The gossip task always writes; the routing task always reads. Acquire/Release is sufficient and correct for this producer/consumer pair.
:::
:::sig Rust rust
bytes::Bytes for zero-copy fan-out: cloning an Arc pointer is two atomic increments. Cloning a heap Vec is a malloc and a memcpy. At 3 delivery channels per notification, zero-copy fan-out eliminates 3 allocations per notification on the hot path. A criterion benchmark with allocation counting confirms this — the count is flat regardless of channel count.
:::
:::
"#;

const DB_LABS_MD: &str = r#":::hero "Rust · Database Systems · Storage Engines" "Bedrock — [[a relational database engine]]"
A single-node relational database engine, built in Rust from the storage layer up — buffer pool, indexes, query execution, transactions, and recovery, each implemented from the paper rather than imported from a crate. The target is a real, Postgres-shaped engine: durable, concurrent, and fast, built one rigorously-tested layer at a time.
---
- Language | Rust, zero dependencies
- Approach | Every layer built from the paper up, no shortcuts
- Current focus | Buffer pool manager (storage layer)
- Target | Production-track single-node relational engine
- Concurrency | Latch-based, RAII page guards
- Roadmap | storage → indexes → execution → transactions → recovery → beyond
:::

:::rainbow
:::

## Why from scratch

Reference implementations explain *what* a database does. Porting every algorithm to Rust by hand — with no query engine crate, no storage-engine crate, not even a hashing crate — is what forces understanding *why* each piece exists and where it actually breaks under concurrency.

## Target architecture

:::diagram
<svg width="100%" viewBox="0 0 960 620" role="img" style="display:block;">
<title>Bedrock target architecture</title>
<desc>SQL text flows through a parser and cost-based optimizer into a Volcano-style pull executor, which drives a buffer pool manager backed by a replacer and a disk scheduler, which talks to the disk manager and the page file.</desc>
<defs>
<marker id="dbl-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
<path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
</marker>
</defs>
<rect x="380" y="16" width="200" height="38" rx="6" fill="var(--surface2)" stroke="var(--border2)" stroke-width="0.5"/>
<text x="480" y="35" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" fill="var(--muted)">SQL text (CLI / client)</text>
<line x1="480" y1="54" x2="480" y2="82" stroke="var(--faint)" stroke-width="1" marker-end="url(#dbl-arr)"/>
<text x="496" y="72" font-family="var(--mono)" font-size="9" fill="var(--faint)">parse</text>
<text x="480" y="94" text-anchor="middle" font-family="var(--mono)" font-size="9" fill="var(--faint)" letter-spacing="0.1em">QUERY ENGINE</text>
<rect x="20" y="100" width="920" height="56" rx="8" fill="none" stroke="color-mix(in srgb, var(--pink) 35%, transparent)" stroke-width="1" stroke-dasharray="4 3"/>
<rect x="40" y="112" width="280" height="32" rx="6" fill="color-mix(in srgb, var(--pink) 8%, transparent)" stroke="color-mix(in srgb, var(--pink) 30%, transparent)" stroke-width="1"/>
<text x="180" y="128" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--pink)">Parser / binder</text>
<line x1="320" y1="128" x2="356" y2="128" stroke="var(--faint)" stroke-width="1" marker-end="url(#dbl-arr)"/>
<text x="338" y="120" text-anchor="middle" font-family="var(--mono)" font-size="8" fill="var(--faint)">AST</text>
<rect x="360" y="112" width="280" height="32" rx="6" fill="var(--warn-bg)" stroke="var(--warn-border)" stroke-width="1"/>
<text x="500" y="128" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--warn)">Cost-based optimizer</text>
<line x1="640" y1="128" x2="676" y2="128" stroke="var(--faint)" stroke-width="1" marker-end="url(#dbl-arr)"/>
<text x="658" y="120" text-anchor="middle" font-family="var(--mono)" font-size="8" fill="var(--faint)">plan</text>
<rect x="680" y="112" width="240" height="32" rx="6" fill="var(--green-bg)" stroke="color-mix(in srgb, var(--green) 30%, transparent)" stroke-width="1"/>
<text x="800" y="128" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--green)">Volcano executor</text>
<line x1="480" y1="156" x2="480" y2="186" stroke="var(--faint)" stroke-width="1" marker-end="url(#dbl-arr)"/>
<text x="496" y="176" font-family="var(--mono)" font-size="9" fill="var(--faint)">next() pulls tuples</text>
<line x1="450" y1="16" x2="450" y2="8" stroke="none"/>
<rect x="350" y="190" width="260" height="70" rx="8" fill="var(--acc-bg)" stroke="var(--acc-border)" stroke-width="1"/>
<text x="480" y="212" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="13" font-weight="500" fill="var(--acc)">Buffer Pool Manager</text>
<text x="480" y="230" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">frames · page table (page_id → frame_id) · free list</text>
<text x="480" y="246" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">ReadPageGuard / WritePageGuard — RAII via Drop</text>
<line x1="420" y1="260" x2="230" y2="306" stroke="var(--faint)" stroke-width="1" marker-end="url(#dbl-arr)"/>
<line x1="540" y1="260" x2="730" y2="306" stroke="var(--faint)" stroke-width="1" marker-end="url(#dbl-arr)"/>
<rect x="120" y="310" width="220" height="54" rx="8" fill="var(--purple-bg)" stroke="color-mix(in srgb, var(--purple) 30%, transparent)" stroke-width="1"/>
<text x="230" y="328" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--purple)">Replacer</text>
<text x="230" y="346" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">ARC (two lists + ghost lists) · LRU-K</text>
<rect x="560" y="310" width="220" height="54" rx="8" fill="var(--blue-bg)" stroke="color-mix(in srgb, var(--blue) 30%, transparent)" stroke-width="1"/>
<text x="670" y="328" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--blue)">Disk Scheduler</text>
<text x="670" y="346" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">background thread · mpsc request queue</text>
<line x1="670" y1="364" x2="670" y2="396" stroke="var(--faint)" stroke-width="1" marker-end="url(#dbl-arr)"/>
<rect x="560" y="400" width="220" height="46" rx="8" fill="var(--surface)" stroke="var(--border2)" stroke-width="1"/>
<text x="670" y="416" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" fill="var(--text)">Disk Manager</text>
<text x="670" y="433" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">read_exact_at / write_all_at, 8 KB pages</text>
<line x1="670" y1="446" x2="670" y2="474" stroke="var(--faint)" stroke-width="1" marker-end="url(#dbl-arr)"/>
<text x="670" y="490" text-anchor="middle" font-family="var(--mono)" font-size="10" fill="var(--faint)">db.pages</text>
<text x="480" y="512" text-anchor="middle" font-family="var(--mono)" font-size="9" fill="var(--faint)" letter-spacing="0.1em">TRANSACTIONS &amp; RECOVERY</text>
<rect x="20" y="520" width="920" height="80" rx="8" fill="none" stroke="color-mix(in srgb, var(--warn) 35%, transparent)" stroke-width="1" stroke-dasharray="4 3"/>
<rect x="40" y="536" width="280" height="48" rx="6" fill="color-mix(in srgb, var(--warn) 8%, transparent)" stroke="var(--warn-border)" stroke-width="1"/>
<text x="180" y="552" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--warn)">Lock manager / MVCC</text>
<text x="180" y="570" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">isolation levels · deadlock detection</text>
<rect x="640" y="536" width="280" height="48" rx="6" fill="color-mix(in srgb, var(--warn) 8%, transparent)" stroke="var(--warn-border)" stroke-width="1"/>
<text x="780" y="552" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" font-weight="500" fill="var(--warn)">WAL + ARIES recovery</text>
<text x="780" y="570" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">durability · crash-consistent replay</text>
</svg>
:::

## Components

:::cards
:::card gateway "Buffer Pool Manager" "owns: frame allocation, page pinning"
- page table
- free list
- pin counts
Maps page_id to frame_id via a HashMap; a free list tracks unused frames before the replacer is consulted. `new_page`, `delete_page`, `checked_read_page`, `checked_write_page`, and `flush_page` are the surface every higher layer calls through.
:::
:::card queue "ARC Replacer" "owns: eviction policy"
- adaptive
- ghost lists
- self-tuning
Two cache lists (recently-seen once, seen more than once) plus two ghost lists of recently-evicted pages, with an adaptive target size that shifts based on ghost-list hits. Chosen over plain LRU because it resists sequential-scan pollution — a full table scan can't evict the pool's genuinely hot pages.
:::
:::card worker "Disk Scheduler" "owns: I/O dispatch"
- background thread
- mpsc channel
- decoupled I/O
A dedicated thread consumes a queue of read/write requests and dispatches them to the disk manager, completing each through a channel the caller awaits on. Decouples buffer-pool logic from blocking file I/O and is the seam where batching or prefetch would land later.
:::
:::card delivery "Page Guards" "owns: safe concurrent access"
- RAII
- Drop
- no manual unpin
`ReadPageGuard`/`WritePageGuard` pin a page on construction and unpin (flushing if dirty) automatically on drop. Rust's ownership model makes this nearly free — the C++ original needs hand-written move constructors to get the same guarantee.
:::
:::card scheduler "LRU-K Replacer" "owns: alternate eviction policy"
- k-distance
- VecDeque + HashMap
- benchmarkable
Evicts by backward k-distance rather than most-recent-use, so a page touched once doesn't look "hot" just because it was touched recently. Implemented behind the same `Replacer` trait as ARC specifically so both can be benchmarked head-to-head on the same access pattern.
:::
:::card admin "Count-Min Sketch" "owns: probabilistic frequency estimation"
- sketch matrix
- pairwise-independent hashing
- bounded error
The primer project: an approximate frequency counter in bounded memory, with a provable error bound instead of an exact count. The first proof, before touching storage, that a probabilistic data structure's guarantees can be reasoned about precisely rather than taken on faith.
:::
:::

## How it's being built

:::accordion 1 "Probabilistic primer" "Count-Min Sketch · pairwise-independent hashing" open
:::decision "Why a sketch before a storage engine"
The first project is a probabilistic data structure, not a database component — deliberately so. Understanding a data structure's *error bound* rather than just its API is the same discipline the rest of the engine demands, just in a smaller, self-contained problem first.
:::
:::decision "Bounded memory over exact counts"
A Count-Min Sketch trades exact frequency counts for a fixed-size matrix and a provable one-sided error bound — it never undercounts, only ever overcounts within a known probability. That asymmetry, and why it's acceptable, is the actual lesson.
:::
:::

:::accordion 2 "Storage: buffer pool and replacement" "ARC · LRU-K · disk scheduler · page guards" blue
:::decision "ARC over plain LRU"
Plain LRU is vulnerable to sequential flooding: one full table scan evicts every genuinely hot page in the pool. ARC's two ghost lists let it adapt toward whichever access pattern — recency or frequency — is actually winning, without a fixed policy choice baked in ahead of time.
:::
:::decision "A trait shared by both replacers"
`Replacer` (`record_access`, `set_evictable`, `evict`, `remove`, `size`) is implemented by both ARC and LRU-K, so the buffer pool manager depends on the trait, not a concrete policy — and the two can be benchmarked against each other on an identical Zipfian access pattern.
:::
:::decision "A background thread for disk I/O, not blocking calls"
The disk scheduler owns a dedicated OS thread and an mpsc queue; buffer-pool code enqueues a request and awaits its completion instead of blocking on the read/write syscall directly. This is the seam where request batching or read-ahead would attach later without touching the buffer pool at all.
:::
:::decision "RAII page guards instead of manual pin/unpin"
A page guard pins its page on construction and unpins — flushing first if dirty — when it drops. Every code path that can return early (an error, a panic during a test) still releases the pin correctly, because it's not a step anyone has to remember.
:::
:::

:::accordion 3 "What's next" "B+Tree indexes · query execution · transactions · recovery" purple
:::decision "B+Tree with concurrent latch crabbing"
The next layer is the index: a disk-backed B+Tree with search, insert, and delete, then concurrent access via latch crabbing (and later, optimistic latch coupling) so multiple threads can traverse and modify the tree safely at once.
:::
:::decision "A Volcano-model executor and a cost-based optimizer"
Each relational operator (scan, filter, join, aggregate) will be its own executor implementing a common `next()` iterator interface — the classic Volcano model — so a query plan is a tree of operators pulled one tuple at a time, the same shape as Postgres's own executor. Above it, a cost-based optimizer picks join order and access paths from table statistics instead of executing whatever order the query happened to be written in.
:::
:::decision "Transactions and recovery close the single-node engine"
Lock manager and MVCC-style concurrency control give isolation; write-ahead logging and ARIES-style recovery give atomicity and durability. Together they're what turns a fast storage engine into an actual ACID database — correct under crashes and concurrent writers, not just fast on a single thread.
:::
:::

## Engineering depth

:::tabs
:::tab "Query Engine"
:::concept sysdes "Volcano — the pull-based execution model"
Every operator (scan, filter, join, aggregate) implements the same `next()` interface and pulls one tuple at a time from its child. A query plan is a tree of these iterators; execution is just calling `next()` on the root and letting the pulls cascade down. The same shape as Postgres's own executor, and the reason a new operator only ever has to implement one method to slot into any plan.
:::
:::concept sysdes "Cost-based optimization"
Given a parsed query, there are usually many valid join orders and access paths that return the same rows — a sequential scan versus an index scan, or joining A⋈B⋈C in three different orders. The optimizer estimates the cost of each candidate plan from table/index statistics and picks the cheapest, rather than executing whatever order the query happened to be written in.
:::
:::concept sysdes "ACID as four separable guarantees"
Atomicity (a transaction's writes all happen or none do), Consistency (invariants hold before and after), Isolation (concurrent transactions don't see each other's half-finished state), and Durability (a committed write survives a crash) are four different problems with four different mechanisms — a WAL for atomicity and durability, MVCC or locking for isolation. Treating them as one bundled feature is how you end up not understanding why any of them actually hold.
:::
:::concept sysdes "Why 8 KB pages"
Smaller pages mean more page-table entries and more disk seeks for the same data; larger pages waste I/O bandwidth reading data a query doesn't need and hold more contention under concurrent writes. 8 KB (Postgres's own default) is the standard middle ground, and matters doubly here because it must also line up with the buffer pool's frame size — a page is always exactly one frame.
:::
:::
:::tab "Systems"
:::concept sysdes "Page vs. frame"
A page is 8 KB of logical data, on disk or in memory; a frame is the fixed 8 KB block of memory that holds one page while it's resident. The buffer pool is an array of frames; the page table is what makes "logical page" and "physical frame" two different, mappable things.
:::
:::concept sysdes "Why the OS page cache isn't enough"
The database knows which pages are hot, which are dirty, and when a page must be durable before a transaction commits — information the OS page cache doesn't have. A database-managed buffer pool can make eviction and flush decisions the OS fundamentally can't.
:::
:::concept sysdes "Sequential flooding"
A full table scan touches every page exactly once, which under plain LRU looks identical to "every page is hot" — and evicts pages a concurrent, more selective query actually needs. Frequency-aware policies like ARC exist specifically because recency alone is an insufficient signal.
:::
:::
:::tab "Rust"
:::concept rust "Zero dependencies, on purpose"
No crates.io hashing, queueing, or storage library — `std::collections`, `std::sync`, and `std::os::unix::fs::FileExt` do the whole job. The constraint is deliberate: importing `lru` or `crossbeam` would answer the exact question the project exists to ask.
:::
:::concept rust "Drop as the concurrency-safety mechanism"
Page guards, and later lock guards, lean on `Drop` to make "release this resource" not something a caller can forget — a guarantee a C++ equivalent needs hand-written move constructors and destructors to express, and Rust gets from the ownership model directly.
:::
:::concept rust "mpsc channels as the async/await stand-in"
The disk scheduler's request/response flow plays the same role Rust `Future`s or C++ promises would, using nothing but `std::sync::mpsc` — a oneshot-style reply channel per request, joined cleanly on shutdown.
:::
:::
:::tab "Algorithms"
:::concept dsa "ARC's adaptive target size"
The split between the two cache lists isn't fixed — a ghost-list hit on the recency side nudges the target toward recency, and vice versa for frequency. The policy adapts to the actual workload instead of assuming one access pattern up front.
:::
:::concept dsa "LRU-K's backward k-distance"
Eviction is ranked by the time of the K-th most recent access, not the single most recent one — a page touched once isn't treated as equally hot as a page touched K times, which plain LRU can't distinguish.
:::
:::concept dsa "VecDeque + HashMap for O(1) bookkeeping"
Both replacers need O(1) access recording and O(1) eviction. A `HashMap` for direct lookup alongside a `VecDeque` (or an ordered structure) for eviction order is the standard pairing for this shape of problem.
:::
:::
:::

## Stack

:::stack
std::collections | HashMap, VecDeque, BTreeMap for replacer + page-table bookkeeping
std::sync | Mutex/RwLock latches, atomic pin counts
std::sync::mpsc | disk scheduler's request/response queue
std::os::unix::fs::FileExt | positioned 8 KB page reads/writes (read_exact_at, write_all_at)
std::thread | the disk scheduler's dedicated background worker
Cargo workspace | one crate, zero external dependencies
:::

## Decisions worth discussing

:::signal-list
:::sig storage db
ARC over LRU: a plain recency policy is defenseless against sequential flooding — one full scan can evict every hot page. ARC's ghost lists let the policy shift toward whichever access pattern, recency or frequency, the workload is actually exhibiting.
:::
:::sig storage db
A page table separate from the frame array: pages and frames are different lifetimes — a page can exist on disk with no frame at all. Keeping page_id → frame_id as its own map is what makes eviction and re-fetch correct instead of coincidentally working.
:::
:::sig rust rust
RAII page guards over manual pin/unpin calls: a pin that isn't released on every exit path — including panics and early returns — is a latent bug that only shows up under load. Tying release to `Drop` removes the failure mode instead of relying on discipline to avoid it.
:::
:::sig rust rust
Zero dependencies as a constraint, not an accident: every data structure this project needs already exists on crates.io. Building each one anyway is the entire point — a shortcut here would be a shortcut around the thing being learned.
:::
:::sig systems micro
A background-thread disk scheduler instead of synchronous reads in the buffer pool: decoupling I/O dispatch from buffer-pool logic is what makes request batching or read-ahead a future addition to one component, not a rewrite of two.
:::
:::
"#;

const FOLIO_MD: &str = r#":::hero "Rust · Next.js · Hexagonal-ish" "genuine.dev — [[the site you're reading]]"
A DB-backed CMS with a Rust axum JSON API, a Next.js frontend, and a custom markdown renderer that powers the `:::` directive blocks used across these case studies. Authoring happens entirely in a browser admin — Postgres is the single source of truth, no git/markdown ingest step.
---
- Language | Rust + TypeScript
- Backend | axum · sqlx · Postgres
- Frontend | Next.js 16 · React 19
- Auth | Stateless JWT — no session store
- Theming | 7 DB-backed families + custom themes + fonts
- Identity | Brand, logo/favicon, socials — all owner-editable
- Deploy | Single VPS · Caddy · GitHub Actions
:::

:::rainbow
:::

## Why build it from scratch

Off-the-shelf CMSs hide exactly the parts worth learning. Building it surfaced real decisions about boundaries, rendering, and a browser-based authoring experience.

## Architecture

:::diagram
<svg width="100%" viewBox="0 0 960 520" role="img" style="display:block;">
<title>genuine.dev system architecture</title>
<desc>Visitor and owner traffic through Caddy to either the Next.js frontend or the axum JSON API, backed by Postgres, local-disk uploads, and an SMTP mailer.</desc>
<defs>
<marker id="folio-arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
<path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
</marker>
</defs>
<rect x="330" y="16" width="130" height="34" rx="6" fill="var(--surface2)" stroke="var(--border2)" stroke-width="0.5"/>
<text x="395" y="33" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" fill="var(--blue)">Visitor</text>
<rect x="500" y="16" width="130" height="34" rx="6" fill="var(--surface2)" stroke="var(--border2)" stroke-width="0.5"/>
<text x="565" y="33" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" fill="var(--purple)">Owner / Admin</text>
<line x1="395" y1="50" x2="480" y2="82" stroke="var(--faint)" stroke-width="1" marker-end="url(#folio-arr)"/>
<line x1="565" y1="50" x2="480" y2="82" stroke="var(--faint)" stroke-width="1" marker-end="url(#folio-arr)"/>
<text x="500" y="66" font-family="var(--mono)" font-size="9" fill="var(--faint)">HTTPS</text>
<rect x="330" y="86" width="300" height="44" rx="8" fill="var(--acc-bg)" stroke="var(--acc-border)" stroke-width="1"/>
<text x="480" y="102" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="13" font-weight="500" fill="var(--acc)">Caddy</text>
<text x="480" y="119" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">TLS termination · security headers · reverse proxy</text>
<line x1="380" y1="130" x2="200" y2="168" stroke="var(--faint)" stroke-width="1" marker-end="url(#folio-arr)"/>
<text x="290" y="150" font-family="var(--mono)" font-size="9" fill="var(--faint)">everything else</text>
<line x1="580" y1="130" x2="760" y2="168" stroke="var(--faint)" stroke-width="1" marker-end="url(#folio-arr)"/>
<text x="670" y="150" font-family="var(--mono)" font-size="9" fill="var(--faint)">/api · /feed.xml · /uploads</text>
<rect x="40" y="172" width="320" height="56" rx="8" fill="var(--blue-bg)" stroke="color-mix(in srgb, var(--blue) 30%, transparent)" stroke-width="1"/>
<text x="200" y="190" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="13" font-weight="500" fill="var(--blue)">Next.js frontend</text>
<text x="200" y="208" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">SSR + RSC · admin editor · theme boot script</text>
<rect x="580" y="172" width="340" height="56" rx="8" fill="var(--green-bg)" stroke="color-mix(in srgb, var(--green) 30%, transparent)" stroke-width="1"/>
<text x="750" y="190" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="13" font-weight="500" fill="var(--green)">axum JSON API</text>
<text x="750" y="208" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">domain → app ports → infra adapters</text>
<line x1="200" y1="228" x2="480" y2="290" stroke="var(--faint)" stroke-width="1" marker-end="url(#folio-arr)"/>
<text x="300" y="252" font-family="var(--mono)" font-size="9" fill="var(--faint)">SSR fetch, API_INTERNAL_URL</text>
<line x1="750" y1="228" x2="480" y2="290" stroke="var(--faint)" stroke-width="1"/>
<rect x="330" y="294" width="300" height="46" rx="8" fill="var(--surface)" stroke="var(--border2)" stroke-width="1"/>
<text x="480" y="310" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" fill="var(--text)">Postgres</text>
<text x="480" y="327" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">documents · site_settings · comments · media …</text>
<line x1="750" y1="228" x2="750" y2="350" stroke="var(--faint)" stroke-width="1" marker-end="url(#folio-arr)"/>
<rect x="640" y="354" width="220" height="46" rx="8" fill="var(--warn-bg)" stroke="var(--warn-border)" stroke-width="1"/>
<text x="750" y="370" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="12" fill="var(--warn)">SMTP mailer</text>
<text x="750" y="387" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="9" fill="var(--muted)">newsletter · notify-on-publish</text>
<line x1="880" y1="228" x2="880" y2="350" stroke="var(--faint)" stroke-width="1" marker-end="url(#folio-arr)"/>
<rect x="870" y="354" width="60" height="46" rx="8" fill="var(--pink-bg, transparent)" stroke="color-mix(in srgb, var(--pink) 30%, transparent)" stroke-width="1"/>
<text x="900" y="373" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="10" fill="var(--pink)">/uploads</text>
<text x="900" y="389" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="8" fill="var(--muted)">local disk</text>
</svg>
:::

:::cards
:::card gateway "backend (Rust)" "owns: domain, API, rendering"
- axum
- sqlx
- hexagonal-leaning
A modular monolith: pure `domain`, `app` port traits, and `infra` adapters (Postgres repo, syntect renderer, local-disk storage). The web layer is a thin JSON API (`api/`) that maps `ApiError` to HTTP — no business logic in handlers.
:::
:::card worker "frontend (Next.js)" "owns: SSR, admin editor"
- React 19
- TipTap
- SCSS
Server-rendered reading experience plus a WYSIWYG admin editor that serializes back to markdown — so the render pipeline stays the single source of truth. Theme resolution runs identically on the server and in an inline pre-paint boot script, so there's no flash of the wrong theme.
:::
:::card queue "Postgres" "owns: content, settings, everything"
- sqlx runtime-checked queries
- full-text search
- key/JSONB settings
No ORM, no compile-time `query!` macros coupling the build to a live database — correctness comes from integration tests on the repository. `site_settings` is a key/JSONB table for owner-wide config (themes, fonts, topic colors, brand/social identity) that reaches every visitor, read through an in-process moka cache in front of Postgres.
:::
:::card delivery "render pipeline" "owns: markdown, directives, syntax highlighting"
- comrak
- syntect
- directive AST parser
Markdown flows through three passes: code fences get syntect classed-span highlighting, `:::` directives parse into a proper AST (not a scan-and-rescan preprocessor), then comrak handles the rest. Rendering happens on save, not on read.
:::
:::

## The directive renderer

The interesting part is the renderer. Markdown flows through three passes: code
fences are syntax-highlighted with **syntect** (classed spans, not baked-in colors —
code blocks follow the active theme), then `:::` directives parse into an AST and
become themed HTML, then comrak handles the rest.

```rust filename="render.rs" highlight="2,3,4"
fn render(&self, markdown: &str) -> Rendered {
    let with_code = self.preprocess_code_blocks(markdown);
    let (nodes, diagnostics) = directive::parse(&preprocessed);
    let html = render_nodes(&nodes, &mut diagnostics);
    Rendered { html, reading_min: reading_time(markdown), diagnostics }
}
```

:::callout ℹ "Source of truth"
Posts are stored as markdown, not HTML. The WYSIWYG editor round-trips to markdown
so the backend renderer always produces the final HTML — no drift between what you
edit and what ships. The directive parser never fails outright either: malformed
input still renders best-effort, with problems surfaced as line-accurate diagnostics
the editor preview can show.
:::

## Design decisions

:::accordion 1 "A Rust API, decoupled from the frontend" "axum JSON API + independent Next.js frontend" open
:::decision "Two apps, one contract"
The backend is a pure JSON API — no HTML rendering, no framework coupling to the frontend. That boundary lets the frontend use the best tool for a rich editor UX (React + TipTap) without constraining the backend's ecosystem, and either side deploys independently as long as the API contract holds.
:::
:::decision "Rust where correctness matters, React where iteration speed matters"
Domain logic, rendering, auth, and storage all live in Rust, where the type system and `cargo test` catch mistakes early. The admin editor and public site live in React/Next.js, where a mature component ecosystem (TipTap, React Query) moves faster than hand-rolling the same UI in Rust would.
:::
:::decision "Hexagonal-leaning architecture"
Ports are defined at the real seams — `ContentRepository`, `Renderer`, `StorageBackend`, `AuthProvider`, `SiteSettingsRepository`, `Mailer` — each with a concrete Postgres/local-disk/SMTP adapter behind it, so a second implementation (S3 storage, a different mailer) is a new adapter, not a rewrite.
:::
:::decision "sqlx runtime-checked queries, not query! macros"
Compile-time query macros couple every build to a live database and slow iteration. Correctness comes from integration tests on the repository instead, and migrations stay the single schema authority.
:::
:::decision "Two API URLs, one for SSR, one for the browser"
The frontend calls the backend through `API_INTERNAL_URL` during server-side rendering (a direct container-to-container hop in production) and through the public URL from the browser — same API, no CORS dance for the common case, and Caddy only has to proxy one path publicly.
:::
:::

:::accordion 2 "Stateless auth, no session store" "JWT · argon2 · no tower-sessions" blue
:::decision "JWT over server-side sessions"
Auth is a signed JWT validated per request — there's no session store to run, back up, or scale. A release build refuses to start without an explicit signing secret.
:::
:::decision "argon2 for password hashing"
The single-owner admin's password is hashed with argon2, not a faster general-purpose hash — deliberately expensive to slow down offline brute-force if the hash ever leaked. The owner can rotate it from the admin settings UI without touching the database directly.
:::
:::decision "Origin-scoped CORS in release"
A release build restricts CORS to the configured site origin — the API doesn't answer cross-origin requests from anywhere else.
:::
:::

:::accordion 3 "Theme and identity: DB-backed, not localStorage" "7 families · fonts · custom themes · site identity" purple
:::decision "Every visitor sees the owner's actual choice"
Theme, fonts, brand text, logo/favicon, and social links all live in `site_settings`, not a browser's localStorage — the owner sets them once from the admin UI and every visitor sees the same thing, applied before first paint via a blocking inline boot script.
:::
:::decision "Seven families, each with a mode"
Default, Nord, Gruvbox, Rosé Pine, Catppuccin, One, and Ayu, each with dark and light variants selected by the family's `mode` (light/dark/auto). Custom owner-defined palettes derive a full ~20-variable theme from four input colors and store alongside the built-ins.
:::
:::decision "Topic colors are fixed hex, not theme-derived"
A topic's color is its identity — how a reader recognizes "this is a security post" across every list and badge — so it stays constant across themes rather than shifting with the active palette.
:::
:::decision "Coding fonts ship self-hosted, subsetted per font"
Nerd Font icon glyphs are subsetted and self-hosted per coding font rather than pulled from a CDN — the public site loads only the two fonts actually in use, while the admin settings page loads the full catalog once for live preview across every option.
:::
:::

:::accordion 4 "Directive-driven case studies" "AST parser · classed-span highlighting · theme-adaptive SVG" green
:::decision "A real AST, not a scan-and-rescan preprocessor"
`directive::parse` walks the document once, recursively, into a tree of `Block { name, arg, body, children }`. The parser never fails outright — a malformed directive still renders best-effort with a line-accurate diagnostic instead of silently dropping content.
:::
:::decision "Classed-span code highlighting, not inline RGB"
Syntect tokenizes each line into CSS classes, not literal color values baked into `style=` attributes — code blocks follow the active theme and light/dark mode like the rest of the page.
:::
:::decision "Hand-authored SVG diagrams, themed with CSS vars"
The `:::diagram` directive passes raw SVG through unescaped — authors use `var(--acc)`, `var(--blue)`, and friends directly in `fill`/`stroke` attributes, so an architecture or ER diagram re-colors with the visitor's theme instead of staying a fixed palette baked in at authoring time.
:::
:::

:::accordion 5 "Admin authoring: no git, no markdown ingest" "browser editor · revisions · media library" pink
:::decision "One browser editor, not a git workflow"
The entire site is authored from a browser admin — no local markdown files, no git push to publish. Postgres is the single source of truth; the WYSIWYG editor round-trips to markdown so the same renderer produces the final HTML for every save.
:::
:::decision "Every save is a revision"
Each admin save snapshots the previous version into `document_revisions` before writing the new one — the editor can browse, diff, and restore any past revision without a separate versioning system.
:::
:::decision "A real media library, not orphaned uploads"
Every upload is recorded in `media` — original filename, MIME type, byte size — even though the stored file itself sits under a random UUID name on disk. The library can always answer "what was this?" without touching the filesystem.
:::
:::

## Engineering depth

:::tabs
:::tab "Rendering"
:::concept rust "Classed-span syntax highlighting"
Syntect tokenizes each line into CSS classes, not literal color values baked into inline `style=` attributes. Code blocks follow the visitor's active theme and light/dark mode like the rest of the page.
:::
:::concept rust "Directive AST, parsed once"
`directive::parse` walks the document once, recursively, into a tree of `Block { name, arg, body, children }`. The parser never fails outright; a malformed directive still renders best-effort with a line-accurate diagnostic.
:::
:::concept rust "Theme-adaptive SVG diagrams"
The `:::diagram` directive passes hand-authored SVG through unescaped. Authors write `fill="var(--blue)"` directly in the markup instead of a literal hex, so an architecture diagram re-colors when the visitor switches themes — same mechanism as every other themed element on the site.
:::
:::
:::tab "Security"
:::concept dist "Release-mode JWT secret guard"
A release build refuses to start if `JWT_SECRET` isn't set explicitly — checked once at startup, not lazily per request.
:::
:::concept dist "Origin-scoped CORS in release"
A release build restricts `Access-Control-Allow-Origin` to the configured site URL — the API doesn't answer cross-origin requests from anywhere else.
:::
:::concept dist "CSP with a report endpoint, not just a header"
The Content-Security-Policy header runs Report-Only while the inline theme-boot script still needs `unsafe-inline`, and every violation POSTs to a real backend endpoint instead of being silently dropped — observability before enforcement.
:::
:::concept dist "Argon2 password hashing, owner-rotatable"
The admin password is hashed with argon2 and changeable from the settings UI with the current password required — no direct database access needed to rotate it.
:::
:::
:::tab "Frontend"
:::concept micro "A boot script that mirrors resolveTheme and the font catalog exactly"
Theme and font resolution each run twice: once as a pure function for the rest of the app, and once as an inline `<script>` string that applies the identical precedence before first paint — no flash of the wrong theme or font. A vitest suite executes the generated boot script in a sandboxed DOM stub and asserts it agrees with the pure resolver across the whole override matrix.
:::
:::concept micro "Server and client resolve site identity from the same data"
The root layout fetches the site theme, fonts, brand, custom themes, and topic colors server-side, threading them into both the SSR render and an inline boot script — the very first paint already shows the owner's configured site, not a default a client-side effect swaps in afterward.
:::
:::concept micro "One admin editor, generic over directive types"
Inserting a `:::` block in the TipTap editor reads from one template array — adding a new directive to the insert menu and slash-command list is a one-line addition, no new editor plumbing per directive type.
:::
:::
:::tab "Data & Ops"
:::concept perf "One cache abstraction, several settings blobs"
`CachedSiteSettingsRepository` wraps `SiteSettingsRepository` with an in-process moka cache, invalidated synchronously on write — theme, font, and site-identity reads never round-trip to Postgres on a warm cache.
:::
:::concept dist "Two analytics sources, one dashboard"
The Rust backend only sees API traffic behind the reverse proxy, so `request_logs` (axum middleware) and `page_views` (first-party frontend beacons) feed the same analytics dashboard from two different vantage points — infra metrics from one source, content metrics from the other.
:::
:::concept sysdes "Revision history without a version-control system"
`document_revisions` snapshots the full document — markdown, metadata, status — on every admin save, keyed to the document's stable id. Browsing, diffing, and restoring a past version is a query, not a git operation.
:::
:::concept sysdes "Retrieval-augmented search over the content corpus"
Every save re-embeds the document unconditionally into `document_embeddings`, chunked and stored with a self-contained retrieval payload — a title edit's next save keeps the index fresh for free, and the similarity search filters on the currently-configured embedding model so a provider change can't silently mix incompatible vectors.
:::
:::
:::

## Data model

Sixteen tables across five areas: content (documents, tags, revisions, comments,
reactions, embeddings), site-wide config, auth, growth (subscribers, notifications,
media), and analytics/AI. `site_settings` carries the site-wide keys — `site_theme`, `site_layout`,
`site_fonts`, `site_profile`, the AI settings and more.

:::diagram
<svg width="100%" viewBox="0 0 984 560" style="display:block;min-width:760px;">
<g>
<rect x="20" y="20" width="220" height="118" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--acc) 35%, transparent)" stroke-width="1.5"/>
<rect x="20" y="20" width="220" height="26" rx="6" fill="var(--acc-bg)" stroke="color-mix(in srgb, var(--acc) 35%, transparent)" stroke-width="1.5"/>
<rect x="20" y="39" width="220" height="7" fill="var(--acc-bg)" stroke="none"/>
<text x="130" y="33" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--acc)">documents</text>
<line x1="20" y1="46" x2="240" y2="46" stroke="color-mix(in srgb, var(--acc) 20%, transparent)" stroke-width="0.5"/>
<text x="34" y="64" font-family="var(--mono)" font-size="9" fill="var(--muted)">id</text>
<text x="226" y="64" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--warn)">uuid PK</text>
<text x="34" y="80" font-family="var(--mono)" font-size="9" fill="var(--muted)">slug</text>
<text x="226" y="80" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">text UK</text>
<text x="34" y="96" font-family="var(--mono)" font-size="9" fill="var(--muted)">metadata</text>
<text x="226" y="96" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">jsonb</text>
<line x1="20" y1="106" x2="240" y2="106" stroke="var(--border)" stroke-width="0.5"/>
<text x="34" y="120" font-family="var(--mono)" font-size="8" fill="var(--faint)">core content table</text>
</g>
<g>
<rect x="256" y="20" width="220" height="118" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--purple) 35%, transparent)" stroke-width="1.5"/>
<rect x="256" y="20" width="220" height="26" rx="6" fill="var(--purple-bg)" stroke="color-mix(in srgb, var(--purple) 35%, transparent)" stroke-width="1.5"/>
<rect x="256" y="39" width="220" height="7" fill="var(--purple-bg)" stroke="none"/>
<text x="366" y="33" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--purple)">tags</text>
<line x1="256" y1="46" x2="476" y2="46" stroke="color-mix(in srgb, var(--purple) 20%, transparent)" stroke-width="0.5"/>
<text x="270" y="64" font-family="var(--mono)" font-size="9" fill="var(--muted)">id</text>
<text x="462" y="64" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--warn)">uuid PK</text>
<text x="270" y="80" font-family="var(--mono)" font-size="9" fill="var(--muted)">slug</text>
<text x="462" y="80" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">text UK</text>
<text x="270" y="96" font-family="var(--mono)" font-size="9" fill="var(--muted)">accent</text>
<text x="462" y="96" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">text?</text>
<line x1="256" y1="106" x2="476" y2="106" stroke="var(--border)" stroke-width="0.5"/>
<text x="270" y="120" font-family="var(--mono)" font-size="8" fill="var(--faint)">flat tag list</text>
</g>
<g>
<rect x="492" y="20" width="220" height="118" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--blue) 35%, transparent)" stroke-width="1.5"/>
<rect x="492" y="20" width="220" height="26" rx="6" fill="var(--blue-bg)" stroke="color-mix(in srgb, var(--blue) 35%, transparent)" stroke-width="1.5"/>
<rect x="492" y="39" width="220" height="7" fill="var(--blue-bg)" stroke="none"/>
<text x="602" y="33" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--blue)">document_tags</text>
<line x1="492" y1="46" x2="712" y2="46" stroke="color-mix(in srgb, var(--blue) 20%, transparent)" stroke-width="0.5"/>
<text x="506" y="64" font-family="var(--mono)" font-size="9" fill="var(--muted)">document_id</text>
<text x="698" y="64" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--acc)">uuid FK</text>
<text x="506" y="80" font-family="var(--mono)" font-size="9" fill="var(--muted)">tag_id</text>
<text x="698" y="80" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--purple)">uuid FK</text>
<line x1="492" y1="106" x2="712" y2="106" stroke="var(--border)" stroke-width="0.5"/>
<text x="506" y="120" font-family="var(--mono)" font-size="8" fill="var(--faint)">documents × tags join</text>
</g>
<g>
<rect x="728" y="20" width="220" height="118" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--green) 35%, transparent)" stroke-width="1.5"/>
<rect x="728" y="20" width="220" height="26" rx="6" fill="var(--green-bg)" stroke="color-mix(in srgb, var(--green) 35%, transparent)" stroke-width="1.5"/>
<rect x="728" y="39" width="220" height="7" fill="var(--green-bg)" stroke="none"/>
<text x="838" y="33" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--green)">document_revisions</text>
<line x1="728" y1="46" x2="948" y2="46" stroke="color-mix(in srgb, var(--green) 20%, transparent)" stroke-width="0.5"/>
<text x="742" y="64" font-family="var(--mono)" font-size="9" fill="var(--muted)">id</text>
<text x="934" y="64" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--warn)">uuid PK</text>
<text x="742" y="80" font-family="var(--mono)" font-size="9" fill="var(--muted)">document_id</text>
<text x="934" y="80" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--acc)">uuid FK</text>
<text x="742" y="96" font-family="var(--mono)" font-size="9" fill="var(--muted)">metadata</text>
<text x="934" y="96" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">jsonb</text>
<line x1="728" y1="106" x2="948" y2="106" stroke="var(--border)" stroke-width="0.5"/>
<text x="742" y="120" font-family="var(--mono)" font-size="8" fill="var(--faint)">snapshot on save</text>
</g>
<g>
<rect x="20" y="154" width="220" height="118" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--green) 35%, transparent)" stroke-width="1.5"/>
<rect x="20" y="154" width="220" height="26" rx="6" fill="var(--green-bg)" stroke="color-mix(in srgb, var(--green) 35%, transparent)" stroke-width="1.5"/>
<rect x="20" y="173" width="220" height="7" fill="var(--green-bg)" stroke="none"/>
<text x="130" y="167" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--green)">comments</text>
<line x1="20" y1="180" x2="240" y2="180" stroke="color-mix(in srgb, var(--green) 20%, transparent)" stroke-width="0.5"/>
<text x="34" y="198" font-family="var(--mono)" font-size="9" fill="var(--muted)">id</text>
<text x="226" y="198" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--warn)">uuid PK</text>
<text x="34" y="214" font-family="var(--mono)" font-size="9" fill="var(--muted)">document_id</text>
<text x="226" y="214" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--acc)">uuid FK</text>
<text x="34" y="230" font-family="var(--mono)" font-size="9" fill="var(--muted)">body</text>
<text x="226" y="230" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">text</text>
<line x1="20" y1="240" x2="240" y2="240" stroke="var(--border)" stroke-width="0.5"/>
<text x="34" y="254" font-family="var(--mono)" font-size="8" fill="var(--faint)">unauthenticated, flat</text>
</g>
<g>
<rect x="256" y="154" width="220" height="118" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--green) 35%, transparent)" stroke-width="1.5"/>
<rect x="256" y="154" width="220" height="26" rx="6" fill="var(--green-bg)" stroke="color-mix(in srgb, var(--green) 35%, transparent)" stroke-width="1.5"/>
<rect x="256" y="173" width="220" height="7" fill="var(--green-bg)" stroke="none"/>
<text x="366" y="167" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--green)">reactions</text>
<line x1="256" y1="180" x2="476" y2="180" stroke="color-mix(in srgb, var(--green) 20%, transparent)" stroke-width="0.5"/>
<text x="270" y="198" font-family="var(--mono)" font-size="9" fill="var(--muted)">id</text>
<text x="462" y="198" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--warn)">uuid PK</text>
<text x="270" y="214" font-family="var(--mono)" font-size="9" fill="var(--muted)">document_id</text>
<text x="462" y="214" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--acc)">uuid FK</text>
<text x="270" y="230" font-family="var(--mono)" font-size="9" fill="var(--muted)">reactor</text>
<text x="462" y="230" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">text</text>
<line x1="256" y1="240" x2="476" y2="240" stroke="var(--border)" stroke-width="0.5"/>
<text x="270" y="254" font-family="var(--mono)" font-size="8" fill="var(--faint)">anonymous, deduped</text>
</g>
<g>
<rect x="492" y="154" width="220" height="118" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--teal) 35%, transparent)" stroke-width="1.5"/>
<rect x="492" y="154" width="220" height="26" rx="6" fill="color-mix(in srgb, var(--teal) 10%, transparent)" stroke="color-mix(in srgb, var(--teal) 35%, transparent)" stroke-width="1.5"/>
<rect x="492" y="173" width="220" height="7" fill="color-mix(in srgb, var(--teal) 10%, transparent)" stroke="none"/>
<text x="602" y="167" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--teal)">document_embeddings</text>
<line x1="492" y1="180" x2="712" y2="180" stroke="color-mix(in srgb, var(--teal) 20%, transparent)" stroke-width="0.5"/>
<text x="506" y="198" font-family="var(--mono)" font-size="9" fill="var(--muted)">document_id</text>
<text x="698" y="198" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--acc)">uuid FK</text>
<text x="506" y="214" font-family="var(--mono)" font-size="9" fill="var(--muted)">embedding</text>
<text x="698" y="214" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">vector(1024)</text>
<text x="506" y="230" font-family="var(--mono)" font-size="9" fill="var(--muted)">model</text>
<text x="698" y="230" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">text</text>
<line x1="492" y1="240" x2="712" y2="240" stroke="var(--border)" stroke-width="0.5"/>
<text x="506" y="254" font-family="var(--mono)" font-size="8" fill="var(--faint)">RAG chunks, HNSW index</text>
</g>
<g>
<rect x="728" y="154" width="220" height="118" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--faint) 60%, transparent)" stroke-width="1.5"/>
<rect x="728" y="154" width="220" height="26" rx="6" fill="color-mix(in srgb, var(--faint) 20%, transparent)" stroke="color-mix(in srgb, var(--faint) 60%, transparent)" stroke-width="1.5"/>
<rect x="728" y="173" width="220" height="7" fill="color-mix(in srgb, var(--faint) 20%, transparent)" stroke="none"/>
<text x="838" y="167" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--text)">site_settings</text>
<line x1="728" y1="180" x2="948" y2="180" stroke="color-mix(in srgb, var(--faint) 30%, transparent)" stroke-width="0.5"/>
<text x="742" y="198" font-family="var(--mono)" font-size="9" fill="var(--muted)">key</text>
<text x="934" y="198" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--warn)">text PK</text>
<text x="742" y="214" font-family="var(--mono)" font-size="9" fill="var(--muted)">value</text>
<text x="934" y="214" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">jsonb</text>
<line x1="728" y1="224" x2="948" y2="224" stroke="var(--border)" stroke-width="0.5"/>
<text x="742" y="238" font-family="var(--mono)" font-size="8" fill="var(--faint)">5 keys — theme, fonts,</text>
<text x="742" y="250" font-family="var(--mono)" font-size="8" fill="var(--faint)">profile, themes, topics</text>
</g>
<g>
<rect x="20" y="288" width="220" height="118" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--purple) 35%, transparent)" stroke-width="1.5"/>
<rect x="20" y="288" width="220" height="26" rx="6" fill="var(--purple-bg)" stroke="color-mix(in srgb, var(--purple) 35%, transparent)" stroke-width="1.5"/>
<rect x="20" y="307" width="220" height="7" fill="var(--purple-bg)" stroke="none"/>
<text x="130" y="301" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--purple)">users</text>
<line x1="20" y1="314" x2="240" y2="314" stroke="color-mix(in srgb, var(--purple) 20%, transparent)" stroke-width="0.5"/>
<text x="34" y="332" font-family="var(--mono)" font-size="9" fill="var(--muted)">id</text>
<text x="226" y="332" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--warn)">uuid PK</text>
<text x="34" y="348" font-family="var(--mono)" font-size="9" fill="var(--muted)">username</text>
<text x="226" y="348" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">text UK</text>
<text x="34" y="364" font-family="var(--mono)" font-size="9" fill="var(--muted)">password_hash</text>
<text x="226" y="364" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">text</text>
<line x1="20" y1="374" x2="240" y2="374" stroke="var(--border)" stroke-width="0.5"/>
<text x="34" y="388" font-family="var(--mono)" font-size="8" fill="var(--faint)">single-owner admin</text>
</g>
<g>
<rect x="256" y="288" width="220" height="118" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--pink) 35%, transparent)" stroke-width="1.5"/>
<rect x="256" y="288" width="220" height="26" rx="6" fill="color-mix(in srgb, var(--pink) 10%, transparent)" stroke="color-mix(in srgb, var(--pink) 35%, transparent)" stroke-width="1.5"/>
<rect x="256" y="307" width="220" height="7" fill="color-mix(in srgb, var(--pink) 10%, transparent)" stroke="none"/>
<text x="366" y="301" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--pink)">media</text>
<line x1="256" y1="314" x2="476" y2="314" stroke="color-mix(in srgb, var(--pink) 20%, transparent)" stroke-width="0.5"/>
<text x="270" y="332" font-family="var(--mono)" font-size="9" fill="var(--muted)">id</text>
<text x="462" y="332" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--warn)">uuid PK</text>
<text x="270" y="348" font-family="var(--mono)" font-size="9" fill="var(--muted)">url</text>
<text x="462" y="348" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">text UK</text>
<text x="270" y="364" font-family="var(--mono)" font-size="9" fill="var(--muted)">byte_size</text>
<text x="462" y="364" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">bigint</text>
<line x1="256" y1="374" x2="476" y2="374" stroke="var(--border)" stroke-width="0.5"/>
<text x="270" y="388" font-family="var(--mono)" font-size="8" fill="var(--faint)">uploads library</text>
</g>
<g>
<rect x="492" y="288" width="220" height="118" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--warn) 35%, transparent)" stroke-width="1.5"/>
<rect x="492" y="288" width="220" height="26" rx="6" fill="var(--warn-bg)" stroke="color-mix(in srgb, var(--warn) 35%, transparent)" stroke-width="1.5"/>
<rect x="492" y="307" width="220" height="7" fill="var(--warn-bg)" stroke="none"/>
<text x="602" y="301" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--warn)">subscribers</text>
<line x1="492" y1="314" x2="712" y2="314" stroke="color-mix(in srgb, var(--warn) 20%, transparent)" stroke-width="0.5"/>
<text x="506" y="332" font-family="var(--mono)" font-size="9" fill="var(--muted)">id</text>
<text x="698" y="332" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--warn)">uuid PK</text>
<text x="506" y="348" font-family="var(--mono)" font-size="9" fill="var(--muted)">email</text>
<text x="698" y="348" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">text UK</text>
<text x="506" y="364" font-family="var(--mono)" font-size="9" fill="var(--muted)">status</text>
<text x="698" y="364" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">pending|confirmed</text>
<line x1="492" y1="374" x2="712" y2="374" stroke="var(--border)" stroke-width="0.5"/>
<text x="506" y="388" font-family="var(--mono)" font-size="8" fill="var(--faint)">double opt-in</text>
</g>
<g>
<rect x="728" y="288" width="220" height="118" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--warn) 35%, transparent)" stroke-width="1.5"/>
<rect x="728" y="288" width="220" height="26" rx="6" fill="var(--warn-bg)" stroke="color-mix(in srgb, var(--warn) 35%, transparent)" stroke-width="1.5"/>
<rect x="728" y="307" width="220" height="7" fill="var(--warn-bg)" stroke="none"/>
<text x="838" y="301" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--warn)">notifications</text>
<line x1="728" y1="314" x2="948" y2="314" stroke="color-mix(in srgb, var(--warn) 20%, transparent)" stroke-width="0.5"/>
<text x="742" y="332" font-family="var(--mono)" font-size="9" fill="var(--muted)">id</text>
<text x="934" y="332" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--warn)">uuid PK</text>
<text x="742" y="348" font-family="var(--mono)" font-size="9" fill="var(--muted)">kind</text>
<text x="934" y="348" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">text</text>
<text x="742" y="364" font-family="var(--mono)" font-size="9" fill="var(--muted)">document_slug</text>
<text x="934" y="364" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">text?</text>
<line x1="728" y1="374" x2="948" y2="374" stroke="var(--border)" stroke-width="0.5"/>
<text x="742" y="388" font-family="var(--mono)" font-size="8" fill="var(--faint)">admin-only alerts</text>
</g>
<g>
<rect x="20" y="422" width="220" height="118" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--blue) 35%, transparent)" stroke-width="1.5"/>
<rect x="20" y="422" width="220" height="26" rx="6" fill="var(--blue-bg)" stroke="color-mix(in srgb, var(--blue) 35%, transparent)" stroke-width="1.5"/>
<rect x="20" y="441" width="220" height="7" fill="var(--blue-bg)" stroke="none"/>
<text x="130" y="435" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--blue)">request_logs</text>
<line x1="20" y1="448" x2="240" y2="448" stroke="color-mix(in srgb, var(--blue) 20%, transparent)" stroke-width="0.5"/>
<text x="34" y="466" font-family="var(--mono)" font-size="9" fill="var(--muted)">id</text>
<text x="226" y="466" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--warn)">bigserial PK</text>
<text x="34" y="482" font-family="var(--mono)" font-size="9" fill="var(--muted)">path</text>
<text x="226" y="482" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">text</text>
<text x="34" y="498" font-family="var(--mono)" font-size="9" fill="var(--muted)">latency_ms</text>
<text x="226" y="498" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">int</text>
<line x1="20" y1="508" x2="240" y2="508" stroke="var(--border)" stroke-width="0.5"/>
<text x="34" y="522" font-family="var(--mono)" font-size="8" fill="var(--faint)">axum middleware</text>
</g>
<g>
<rect x="256" y="422" width="220" height="118" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--blue) 35%, transparent)" stroke-width="1.5"/>
<rect x="256" y="422" width="220" height="26" rx="6" fill="var(--blue-bg)" stroke="color-mix(in srgb, var(--blue) 35%, transparent)" stroke-width="1.5"/>
<rect x="256" y="441" width="220" height="7" fill="var(--blue-bg)" stroke="none"/>
<text x="366" y="435" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--blue)">page_views</text>
<line x1="256" y1="448" x2="476" y2="448" stroke="color-mix(in srgb, var(--blue) 20%, transparent)" stroke-width="0.5"/>
<text x="270" y="466" font-family="var(--mono)" font-size="9" fill="var(--muted)">id</text>
<text x="462" y="466" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--warn)">bigserial PK</text>
<text x="270" y="482" font-family="var(--mono)" font-size="9" fill="var(--muted)">path</text>
<text x="462" y="482" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">text</text>
<text x="270" y="498" font-family="var(--mono)" font-size="9" fill="var(--muted)">visitor_hash</text>
<text x="462" y="498" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">text?</text>
<line x1="256" y1="508" x2="476" y2="508" stroke="var(--border)" stroke-width="0.5"/>
<text x="270" y="522" font-family="var(--mono)" font-size="8" fill="var(--faint)">first-party beacons</text>
</g>
<g>
<rect x="492" y="422" width="220" height="118" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--acc) 35%, transparent)" stroke-width="1.5"/>
<rect x="492" y="422" width="220" height="26" rx="6" fill="var(--acc-bg)" stroke="color-mix(in srgb, var(--acc) 35%, transparent)" stroke-width="1.5"/>
<rect x="492" y="441" width="220" height="7" fill="var(--acc-bg)" stroke="none"/>
<text x="602" y="435" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--acc)">ai_conversations</text>
<line x1="492" y1="448" x2="712" y2="448" stroke="color-mix(in srgb, var(--acc) 20%, transparent)" stroke-width="0.5"/>
<text x="506" y="466" font-family="var(--mono)" font-size="9" fill="var(--muted)">id</text>
<text x="698" y="466" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--warn)">uuid PK</text>
<text x="506" y="482" font-family="var(--mono)" font-size="9" fill="var(--muted)">title</text>
<text x="698" y="482" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">text</text>
<text x="506" y="498" font-family="var(--mono)" font-size="9" fill="var(--muted)">updated_at</text>
<text x="698" y="498" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">timestamptz</text>
<line x1="492" y1="508" x2="712" y2="508" stroke="var(--border)" stroke-width="0.5"/>
<text x="506" y="522" font-family="var(--mono)" font-size="8" fill="var(--faint)">Cmd+K chat history</text>
</g>
<g>
<rect x="728" y="422" width="220" height="118" rx="6" fill="var(--surface2)" stroke="color-mix(in srgb, var(--acc) 35%, transparent)" stroke-width="1.5"/>
<rect x="728" y="422" width="220" height="26" rx="6" fill="var(--acc-bg)" stroke="color-mix(in srgb, var(--acc) 35%, transparent)" stroke-width="1.5"/>
<rect x="728" y="441" width="220" height="7" fill="var(--acc-bg)" stroke="none"/>
<text x="838" y="435" text-anchor="middle" dominant-baseline="central" font-family="var(--mono)" font-size="11" font-weight="500" fill="var(--acc)">ai_messages</text>
<line x1="728" y1="448" x2="948" y2="448" stroke="color-mix(in srgb, var(--acc) 20%, transparent)" stroke-width="0.5"/>
<text x="742" y="466" font-family="var(--mono)" font-size="9" fill="var(--muted)">id</text>
<text x="934" y="466" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--warn)">uuid PK</text>
<text x="742" y="482" font-family="var(--mono)" font-size="9" fill="var(--muted)">conversation_id</text>
<text x="934" y="482" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--acc)">uuid FK</text>
<text x="742" y="498" font-family="var(--mono)" font-size="9" fill="var(--muted)">role</text>
<text x="934" y="498" text-anchor="end" font-family="var(--mono)" font-size="9" fill="var(--faint)">system|user|assistant</text>
<line x1="728" y1="508" x2="948" y2="508" stroke="var(--border)" stroke-width="0.5"/>
<text x="742" y="522" font-family="var(--mono)" font-size="8" fill="var(--faint)">chat turns</text>
</g>
<line x1="240" y1="60" x2="492" y2="70" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="240" y1="80" x2="728" y2="70" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="130" y1="138" x2="130" y2="154" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="240" y1="120" x2="366" y2="154" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="240" y1="130" x2="602" y2="180" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="476" y1="60" x2="492" y2="60" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<line x1="712" y1="470" x2="728" y2="470" stroke="var(--faint)" stroke-width="1" stroke-dasharray="4 3"/>
<text x="250" y="58" font-family="var(--mono)" font-size="8" fill="var(--faint)">1:N from documents</text>
</svg>
:::

## Tech stack

:::stack
axum | HTTP API, multipart uploads, websockets
tokio | async runtime
tower + tower-http | tracing · compression · CORS · security headers
sqlx | Postgres, runtime-checked queries, migrations
comrak | GFM markdown to HTML
syntect | classed-span syntax highlighting
argon2 | admin password hashing
jsonwebtoken | stateless JWT auth
lettre | SMTP mailer — newsletter + notify-on-publish
moka | in-process cache in front of settings + content reads
thiserror | typed error enums per layer
uuid (v7) | time-ordered IDs
Next.js 16 | App Router, SSR + RSC
React 19 | admin editor + public site components
TipTap | markdown-serializing WYSIWYG editor
Vitest | pure-logic unit tests (theme resolution, custom themes)
sass | globals.scss — theme tokens, all page/component styles
:::

## Decisions worth discussing

:::signal-list
:::sig storage db
Runtime-checked sqlx queries over the compile-time query! macros: correctness comes from integration tests on the repository, not from coupling every build to a live database schema. Iteration stays fast; migrations stay the one schema authority.
:::
:::sig auth rust
Stateless JWT instead of a server-side session store: nothing to run, back up, or scale beyond the API itself. The tradeoff — no server-side revocation before expiry — is accepted for a single-owner admin with a short token lifetime.
:::
:::sig theming rust
Topic colors are a fixed hex per topic, not derived from the active theme: a topic's color is its identity across every list and badge, so it has to stay constant when the visitor switches themes, unlike the page accent, which is meant to shift.
:::
:::sig infrastructure cloud
Node 24 LTS in Docker and CI only, not pinned in local dev: the runtime that actually ships is what's version-locked; a developer's local Node just needs to be new enough, not identical.
:::
:::sig architecture micro
Ports are defined only at real seams — `ContentRepository`, `Renderer`, `StorageBackend`, `AuthProvider`, `SiteSettingsRepository` — each with one concrete adapter today and room for a second (S3 storage, a different mailer) without touching the domain or API layers.
:::
:::sig caching rust
One generic `CachedSiteSettingsRepository` wraps the `SiteSettingsRepository` port and fronts every settings blob — theme, fonts, brand/social identity — with an in-process moka cache, invalidated on write.
:::
:::sig identity micro
Brand text, logo/favicon, and social links live in `site_settings`, applied before first paint like the theme — the owner edits the site's identity from the admin UI, not the source.
:::
:::
"#;

const HOME_MD: &str = r#":::eyebrow Rust · Systems · Infosec
:::

# I build **systems** and write about how they break.

Backend & distributed-systems engineer working mostly in **Rust**. I write deep
technical posts on systems programming, distributed systems, and offensive/defensive
security.

:::meta-pills
Focus | Rust
Writing | coding · infosec
Bug bounty | active
Stack | axum · postgres
:::

:::home-divider
:::

:::featured-articles
:::

:::featured-projects selected projects
:::
"#;

const USES_MD: &str = r#":::uses-section #f0703c Languages
Rust | Primary language for everything systems. axum, tokio, sqlx, tonic, crossbeam. | daily
Python | LeetCode and scripting only. Not production. | weekly
SQL | Postgres almost exclusively. Raw queries over ORMs. | daily
TypeScript | Frontend — Next.js, React. Keeps JS sane enough. | active
:::

:::uses-section var(--blue) Editor
Neovim | rust-analyzer, nvim-cmp, telescope. Lua config in dotfiles. | daily
Cursor | AI-native editor for frontend work and rapid prototyping. | active
Helix | Backup editor. Kakoune-style selection model. | occasional
:::

:::uses-section var(--blue) Terminal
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

:::uses-section var(--purple) Hardware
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
var(--purple) | Rust Atomics and Locks | Mara Bos | finished — reference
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

const ABOUT_MD: &str = r#"Backend & distributed-systems engineer working mostly in **Rust**. I like things
that are fast, correct, and a little over-engineered.

I write about systems programming, distributed systems, and security — and hunt
bugs in my spare time.

:::icon-cards accent
clock | Currently | Mastering full-stack Rust by building everything myself. See the projects section for what's live.
:::

## Timeline

:::timeline
2026 | genuine.dev | Built this site, started writing weekly. | home | current
2025 | NotiQ | Distributed notification platform in Rust. | work
2024 | Bug bounty | First valid SSRF report, hooked since. | shield
2023 | Systems deep-dive | Started learning OS internals and concurrency. | book
:::

## Focus areas

:::icon-cards
chip | Systems programming | Lock-free concurrency, memory models, OS interfaces.
network | Distributed systems | Consensus, gossip, consistent hashing, backpressure.
shield | Offensive security | SSRF, IDOR, logic bugs; active bug-bounty hunter.
:::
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
            NOTIQ_MD,
            DB_LABS_MD,
            FOLIO_MD,
            HOME_MD,
            USES_MD,
            NOW_MD,
            ABOUT_MD,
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
