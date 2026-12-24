//! The run log written in groups (docs/AGENT-PLAN.md §37.3).
//!
//! Every live run appends a row per event, each in a transaction of its own, and a transaction costs a disk flush. One
//! writer takes whatever has been handed over since its last write and keeps it with one statement. It never waits for a
//! group to fill: a lone record goes at once, and a busy moment makes the groups by itself, because records gather while
//! the previous group is written.

use std::sync::Arc;

use agent_core::RunId;
use agent_ports::{Receipt, RunStore, StepRecord, StoreError};
use sqlx::PgPool;
use tokio::sync::{mpsc, oneshot};

use crate::{PgRunStore, backend, to_db};

/// How many records may wait for the writer. A full line holds the runs back, which is what a slow database should do.
const LINE: usize = 1_024;

/// The most records one statement keeps.
const GROUP: usize = 256;

struct Handed {
    run: RunId,
    record: StepRecord,
    kept: oneshot::Sender<Result<(), StoreError>>,
}

/// The run log, written by one task for every run of the process. Cloning shares the writer, which ends with the last clone
/// once everything handed over is kept.
#[derive(Clone)]
pub struct GroupedRunStore {
    line: mpsc::Sender<Handed>,
    log: Arc<PgRunStore>,
}

impl GroupedRunStore {
    /// Starts the writer over `pool`. Must be called on a tokio runtime; the tables must already exist.
    pub fn start(pool: PgPool) -> Self {
        let log = Arc::new(PgRunStore::new(pool));
        let (line, waiting) = mpsc::channel(LINE);
        tokio::spawn(write(log.clone(), waiting));
        Self { line, log }
    }
}

impl RunStore for GroupedRunStore {
    async fn append(&self, run: RunId, record: StepRecord) -> Result<(), StoreError> {
        self.submit(run, record).await.kept().await
    }

    async fn submit(&self, run: RunId, record: StepRecord) -> Receipt {
        let (kept, answer) = oneshot::channel();
        // A writer that is gone drops `kept`, which the receipt reports.
        let _ = self.line.send(Handed { run, record, kept }).await;
        Receipt::pending(async move {
            answer
                .await
                .unwrap_or_else(|_| Err(backend("the log writer stopped")))
        })
    }

    async fn load(&self, run: RunId) -> Result<Vec<StepRecord>, StoreError> {
        self.log.load(run).await
    }
}

async fn write(log: Arc<PgRunStore>, mut line: mpsc::Receiver<Handed>) {
    let mut group = Vec::with_capacity(GROUP);
    while line.recv_many(&mut group, GROUP).await > 0 {
        if group.len() > 1 && matches!(keep_together(&log.pool, &group).await, Ok(true)) {
            for handed in group.drain(..) {
                let _ = handed.kept.send(Ok(()));
            }
            continue;
        }
        // Alone, or one of them could not be kept. One at a time each gets its own answer, and a refused record does not
        // take the other runs' with it.
        for handed in group.drain(..) {
            let answer = log.append(handed.run, handed.record).await;
            let _ = handed.kept.send(answer);
        }
    }
}

/// Keeps every record of the group, or none and answers false: each must be exactly the next of its run, counting the ones
/// before it in the group.
async fn keep_together(pool: &PgPool, group: &[Handed]) -> Result<bool, StoreError> {
    let mut runs = Vec::with_capacity(group.len());
    let mut started = Vec::new();
    let mut seqs = Vec::with_capacity(group.len());
    let mut times = Vec::with_capacity(group.len());
    let mut kinds = Vec::with_capacity(group.len());
    let mut payloads = Vec::with_capacity(group.len());
    for Handed { run, record, .. } in group {
        if record.seq == 0 {
            started.push(run.0);
        }
        runs.push(run.0);
        seqs.push(to_db(record.seq, "seq")?);
        times.push(to_db(record.at_ms, "at_ms")?);
        kinds.push(record.kind.as_str());
        payloads.push(&record.payload);
    }
    let mut tx = pool.begin().await.map_err(backend)?;
    if !started.is_empty() {
        sqlx::query(
            "insert into agent_runs (id) select unnest($1::uuid[]) on conflict (id) do nothing",
        )
        .bind(&started)
        .execute(&mut *tx)
        .await
        .map_err(backend)?;
    }
    let kept = sqlx::query(
        "with handed as ( \
             select * from unnest($1::uuid[], $2::bigint[], $3::bigint[], $4::text[], $5::jsonb[]) \
                 with ordinality as t (run_id, seq, at_ms, kind, payload, place) \
         ), placed as ( \
             select handed.*, row_number() over (partition by run_id order by place) - 1 \
                 + coalesce((select max(kept.seq) + 1 from agent_run_steps kept where kept.run_id = handed.run_id), 0) as next \
             from handed \
         ) \
         insert into agent_run_steps (run_id, seq, at_ms, kind, payload) \
         select run_id, seq, at_ms, kind, payload from placed \
         where seq = next and exists (select 1 from agent_runs where id = run_id)",
    )
    .bind(&runs)
    .bind(&seqs)
    .bind(&times)
    .bind(&kinds)
    .bind(&payloads)
    .execute(&mut *tx)
    .await
    .map_err(backend)?;
    if usize::try_from(kept.rows_affected()).is_ok_and(|kept| kept == group.len()) {
        tx.commit().await.map_err(backend)?;
        return Ok(true);
    }
    tx.rollback().await.map_err(backend)?;
    Ok(false)
}
