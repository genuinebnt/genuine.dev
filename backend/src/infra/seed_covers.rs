//! Cover animations for the sample posts.
//!
//! Each pick is the catalogue motif that best explains its post (chosen by hand, starting from
//! the editor's suggestion scores), written into `metadata.cover` as the same `{motif, seed}`
//! the editor stores. A start applies each pick once per post, and only to a post still
//! labelled `origin = 'seed'` with no cover, so a post the owner edited or already gave a
//! cover keeps theirs. New picks are new ledger keys, which is how a deploy reaches posts that
//! were seeded before the pick existed.
use sqlx::PgPool;

use crate::error::AppError;
use crate::infra::seed::{already_seeded, record_seeded};

/// `(slug, motif id, seed)`; the seed is `hashText("slug|motif|0")` from the frontend, the
/// value the editor would offer as its first suggestion for that motif.
const SEED_COVERS: &[(&str, &str, u32)] = &[
    (
        "writing-a-lock-free-queue-from-scratch",
        "rust-cas",
        1559327880,
    ),
    (
        "reclaiming-memory-hazard-pointers-vs-epochs",
        "conc-rcu",
        3974870557,
    ),
    ("ssrf-to-internal-dashboards", "web-request", 1954157125),
    ("what-skip-locked-actually-does", "cloud-queue", 1011866473),
    (
        "consistent-hashing-virtual-nodes",
        "hash-consistent-ring",
        279233082,
    ),
    ("reading-postgres-explain-analyze", "db-planner", 1801186133),
    ("idor-via-predictable-ids", "cloud-iam", 11811998),
    (
        "tokio-cooperative-scheduling",
        "conc-green-threads",
        3708463071,
    ),
    ("raft-leader-election-walkthrough", "dist-raft", 3156866983),
    (
        "rust-pin-and-self-referential-structs",
        "rust-unsafe",
        2658335648,
    ),
    (
        "bpf-kprobes-for-latency-tracing",
        "devops-observability",
        882062507,
    ),
    ("swim-gossip-membership-basics", "dist-gossip", 1347779326),
    (
        "logic-bugs-in-checkout-flows",
        "pat-state-machine",
        501304373,
    ),
    (
        "memory-ordering-in-practice",
        "conc-memory-ordering",
        449203811,
    ),
    (
        "postgres-connection-pooling-pitfalls",
        "idi-pool",
        3653086613,
    ),
    ("crafting-a-parser-lexer", "cmp-lexer", 453005407),
    (
        "crafting-a-parser-recursive-descent",
        "sys-stack-frames",
        1222429226,
    ),
    ("crafting-a-parser-ast", "cmp-const-fold", 597082504),
    ("crafting-a-parser-pratt", "cmp-parser", 442188501),
    ("crafting-a-parser-error-recovery", "rust-tape", 4275044813),
    (
        "crafting-a-parser-ambiguity",
        "cmp-shift-reduce",
        1826561571,
    ),
    (
        "crafting-a-parser-resilient-incremental",
        "cmp-incremental-build",
        2454133428,
    ),
    (
        "crafting-a-parser-testing-fuzzing",
        "test-fuzz-coverage",
        2701438987,
    ),
    (
        "real-terminal-output-not-paraphrased",
        "cmp-pipeline",
        3330500047,
    ),
    ("lru-cache-arena-not-rc-refcell", "cache-lru", 688028747),
];

/// Gives every sample post without a cover its animation. Safe to run on every start.
pub(crate) async fn seed_covers(pool: &PgPool) -> Result<(), AppError> {
    for &(slug, motif, seed) in SEED_COVERS {
        let ledger_key = format!("cover:{slug}");
        if already_seeded(pool, &ledger_key).await? {
            continue;
        }
        let exists: Option<bool> = sqlx::query_scalar("select true from documents where slug = $1")
            .bind(slug)
            .fetch_optional(pool)
            .await?;
        // A hidden sample has no row to dress; showing it again clears the ledger and re-seeds.
        if exists.is_none() {
            continue;
        }
        sqlx::query(
            "update documents \
             set metadata = metadata || jsonb_build_object('cover', jsonb_build_object('motif', $1::text, 'seed', $2::bigint)) \
             where slug = $3 and origin = 'seed' and not metadata ? 'cover'",
        )
        .bind(motif)
        .bind(i64::from(seed))
        .bind(slug)
        .execute(pool)
        .await?;
        record_seeded(pool, &ledger_key).await?;
    }
    Ok(())
}
