//! Withdraws the article covers that earlier starts gave the sample posts.
//!
//! Those covers rendered poorly at card size, and the topic animations are the quality bar, so a
//! sample post falls back to its topic's animation again. Only a cover that is still exactly the
//! one that was seeded is removed, and only from a post still labelled `origin = 'seed'`: a cover
//! the owner picked, or any post they edited, is never touched. Each post is withdrawn once
//! (ledger key), so a cover the owner chooses later survives every start.
use sqlx::PgPool;

use crate::error::AppError;
use crate::infra::seed::{already_seeded, record_seeded};

/// `(slug, motif id, seed)` of the article covers #154 gave the sample posts.
const WITHDRAWN_COVERS: &[(&str, &str, u32)] = &[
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

/// Removes each sample post's seeded cover. Safe to run on every start.
pub(crate) async fn withdraw_seed_covers(pool: &PgPool) -> Result<(), AppError> {
    for &(slug, motif, seed) in WITHDRAWN_COVERS {
        let ledger_key = format!("cover-withdrawn:{slug}");
        if already_seeded(pool, &ledger_key).await? {
            continue;
        }
        sqlx::query(
            "update documents set metadata = metadata - 'cover' \
             where slug = $1 and origin = 'seed' \
               and metadata #>> '{cover,motif}' = $2 and (metadata #>> '{cover,seed}')::bigint = $3",
        )
        .bind(slug)
        .bind(motif)
        .bind(i64::from(seed))
        .execute(pool)
        .await?;
        record_seeded(pool, &ledger_key).await?;
    }
    Ok(())
}
