//! What the harness keeps, in Postgres: the run log, the ledger and the stores of `agent_ports::stores`.
//!
//! One row per event in `agent_run_steps`, ordered by `(run_id, seq)`. The adapter appends only the next sequence
//! number: a record that repeats one is a duplicate and a record that skips one is a gap, and both are refused, so a
//! run's log is always a prefix a reader can replay.

#![forbid(unsafe_code)]
#![deny(missing_docs)]

mod conversations;
mod grouped;
mod memories;
mod proposals;
mod sql;

pub use grouped::GroupedRunStore;

use agent_core::RunId;
use agent_ports::{
    BoxFuture, Claim, Ledger, LedgerError, Recorded, RunStore, StepRecord, StoreError,
};
use sqlx::PgPool;

pub use conversations::PgConversations;
pub use memories::{PgMemories, RecordWriter};
pub use proposals::PgProposals;

/// The SQL that creates the tables. A host adds it to its own numbered migrations.
pub const MIGRATION_SQL: &str = include_str!("../migrations/0001_agent_runs.sql");

/// The SQL for the ledger table, applied after [`MIGRATION_SQL`].
pub const LEDGER_MIGRATION_SQL: &str = include_str!("../migrations/0002_agent_ledger.sql");

/// The SQL for the table of [`PgProposals`].
pub const PROPOSALS_MIGRATION_SQL: &str = include_str!("../migrations/0003_agent_proposals.sql");

/// The SQL for the tables of [`PgConversations`]. It needs the pgvector extension.
pub const CONVERSATIONS_MIGRATION_SQL: &str =
    include_str!("../migrations/0004_agent_conversations.sql");

/// The SQL for the tables of [`PgMemories`]. It needs the pgvector extension.
pub const MEMORIES_MIGRATION_SQL: &str = include_str!("../migrations/0005_agent_memories.sql");

/// The SQL that lets a question say which earlier answer it is about. It goes after [`CONVERSATIONS_MIGRATION_SQL`].
pub const REPLIES_MIGRATION_SQL: &str = include_str!("../migrations/0006_agent_replies.sql");

/// The run log, over a connection pool the host owns.
#[derive(Debug, Clone)]
pub struct PgRunStore {
    pool: PgPool,
}

impl PgRunStore {
    /// A store using `pool`. The tables must already exist.
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

fn backend(error: impl std::fmt::Display) -> StoreError {
    StoreError::Backend(error.to_string())
}

fn to_db(value: u64, what: &str) -> Result<i64, StoreError> {
    i64::try_from(value)
        .map_err(|_| StoreError::Backend(format!("{what} {value} does not fit a bigint")))
}

impl RunStore for PgRunStore {
    async fn append(&self, run: RunId, record: StepRecord) -> Result<(), StoreError> {
        let seq = to_db(record.seq, "seq")?;
        let at_ms = to_db(record.at_ms, "at_ms")?;
        let mut tx = self.pool.begin().await.map_err(backend)?;
        if record.seq == 0 {
            sqlx::query("insert into agent_runs (id) values ($1) on conflict (id) do nothing")
                .bind(run.0)
                .execute(&mut *tx)
                .await
                .map_err(backend)?;
        }
        // The insert only happens when `seq` is exactly the next number, so check and write are one statement.
        let inserted = sqlx::query(
            "insert into agent_run_steps (run_id, seq, at_ms, kind, payload) \
             select $1::uuid, $2::bigint, $3::bigint, $4::text, $5::jsonb \
             where $2::bigint = coalesce((select max(seq) + 1 from agent_run_steps where run_id = $1::uuid), 0) \
               and exists (select 1 from agent_runs where id = $1::uuid)",
        )
        .bind(run.0)
        .bind(seq)
        .bind(at_ms)
        .bind(&record.kind)
        .bind(&record.payload)
        .execute(&mut *tx)
        .await;
        match inserted {
            Ok(done) if done.rows_affected() == 1 => tx.commit().await.map_err(backend),
            Ok(_) => {
                let next: i64 = sqlx::query_scalar(
                    "select coalesce(max(seq) + 1, 0) from agent_run_steps where run_id = $1",
                )
                .bind(run.0)
                .fetch_one(&mut *tx)
                .await
                .map_err(backend)?;
                let expected = u64::try_from(next).map_err(backend)?;
                if record.seq < expected {
                    Err(StoreError::DuplicateSeq {
                        run,
                        seq: record.seq,
                    })
                } else {
                    Err(StoreError::Gap {
                        run,
                        expected,
                        got: record.seq,
                    })
                }
            }
            // Two writers raced for the same number: the primary key let one through.
            Err(sqlx::Error::Database(error)) if error.is_unique_violation() => {
                Err(StoreError::DuplicateSeq {
                    run,
                    seq: record.seq,
                })
            }
            Err(error) => Err(backend(error)),
        }
    }

    async fn load(&self, run: RunId) -> Result<Vec<StepRecord>, StoreError> {
        let rows: Vec<(i64, i64, String, serde_json::Value)> = sqlx::query_as(
            "select seq, at_ms, kind, payload from agent_run_steps where run_id = $1 order by seq",
        )
        .bind(run.0)
        .fetch_all(&self.pool)
        .await
        .map_err(backend)?;
        rows.into_iter()
            .map(|(seq, at_ms, kind, payload)| {
                Ok(StepRecord {
                    seq: u64::try_from(seq).map_err(backend)?,
                    at_ms: u64::try_from(at_ms).map_err(backend)?,
                    kind,
                    payload,
                })
            })
            .collect()
    }
}

/// The side-effect ledger in Postgres. One `insert … on conflict do nothing` decides who owns an intent, so two
/// processes racing for one key get exactly one [`Claim::Fresh`].
#[derive(Debug, Clone)]
pub struct PgLedger {
    pool: PgPool,
}

impl PgLedger {
    /// A ledger using `pool`. The `agent_ledger` table must already exist.
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

fn ledger_error(error: impl std::fmt::Display) -> LedgerError {
    LedgerError(error.to_string())
}

impl Ledger for PgLedger {
    fn claim<'a>(&'a self, key: &'a str) -> BoxFuture<'a, Result<Claim, LedgerError>> {
        Box::pin(async move {
            let inserted = sqlx::query(
                "insert into agent_ledger (key) values ($1) on conflict (key) do nothing",
            )
            .bind(key)
            .execute(&self.pool)
            .await
            .map_err(ledger_error)?;
            if inserted.rows_affected() == 1 {
                return Ok(Claim::Fresh);
            }
            let outcome: Option<serde_json::Value> =
                sqlx::query_scalar("select outcome from agent_ledger where key = $1")
                    .bind(key)
                    .fetch_one(&self.pool)
                    .await
                    .map_err(ledger_error)?;
            match outcome {
                None => Ok(Claim::InDoubt),
                Some(value) => {
                    let recorded: Recorded = serde_json::from_value(value).map_err(ledger_error)?;
                    Ok(Claim::Done(recorded))
                }
            }
        })
    }

    fn finish<'a>(
        &'a self,
        key: &'a str,
        outcome: &'a Recorded,
    ) -> BoxFuture<'a, Result<(), LedgerError>> {
        Box::pin(async move {
            let value = serde_json::to_value(outcome).map_err(ledger_error)?;
            // The first recorded outcome stands: a repeat matches no row.
            sqlx::query(
                "insert into agent_ledger (key, outcome, finished_at) values ($1, $2, now()) \
                 on conflict (key) do update set outcome = excluded.outcome, finished_at = now() \
                 where agent_ledger.outcome is null",
            )
            .bind(key)
            .bind(value)
            .execute(&self.pool)
            .await
            .map_err(ledger_error)?;
            Ok(())
        })
    }
}
