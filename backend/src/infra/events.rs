//! The events outbox (docs/AGENT-PLAN.md §39, §62 C4): facts other parts of the app react to, without polling the table
//! that changed.
//!
//! A writer appends an event in the same transaction as the change that caused it. Each [`Consumer`] reads from its own
//! cursor in `event_cursors`, in order and at least once: the cursor moves past an event only after the consumer handled
//! it, so a crash in between hands the event over again. A consumer's handler must therefore be safe to repeat.

use std::future::Future;
use std::time::Duration;

use serde_json::Value;
use sqlx::{FromRow, PgExecutor, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::error::AppError;

const TICK: Duration = Duration::from_secs(2);
/// Events one pass hands to a consumer, so a long backlog is worked off in steps and never holds one lock for long.
const BATCH: i64 = 100;
/// An event is read only once it is this old. Ids are taken when a row is inserted but become visible when its
/// transaction commits, so a reader that went straight to the newest id could move its cursor past a row still being
/// committed. The writers here are one short statement or transaction, so a couple of seconds covers it.
const SETTLE_SECS: i32 = 2;
/// Days an event every consumer has read stays in the table.
pub const KEEP_DAYS: i32 = 30;
const TRIM_EVERY: Duration = Duration::from_secs(24 * 60 * 60);

/// One fact, as a consumer reads it.
#[derive(Debug, Clone, FromRow)]
pub struct Event {
    pub id: i64,
    pub at: OffsetDateTime,
    pub kind: String,
    pub aggregate_id: Option<Uuid>,
    pub payload: Value,
}

/// Records a fact. Takes an executor so the caller can pass its open transaction: that is what makes the fact and the
/// change one commit.
pub async fn append(
    executor: impl PgExecutor<'_>,
    kind: &str,
    aggregate_id: Option<Uuid>,
    payload: Value,
) -> Result<(), AppError> {
    sqlx::query("insert into domain_events (kind, aggregate_id, payload) values ($1, $2, $3)")
        .bind(kind)
        .bind(aggregate_id)
        .bind(payload)
        .execute(executor)
        .await?;
    Ok(())
}

/// Something that reacts to events.
pub trait Consumer: Send + Sync + 'static {
    /// The cursor's name. Renaming it makes the consumer read everything again, so it is part of the data.
    fn name(&self) -> &'static str;

    /// Whether this consumer wants events of `kind`. Events it skips still move its cursor.
    fn wants(&self, kind: &str) -> bool;

    /// Reacts to one event. Called again for the same event if the process stopped before the cursor moved.
    fn handle(&self, event: &Event) -> impl Future<Output = Result<(), AppError>> + Send;
}

/// Hands the consumer the events it has not seen, oldest first, and returns how many it handled. Stops at the first
/// handler error, leaving the cursor just before that event so the next pass retries it.
pub async fn deliver_pending<C: Consumer>(pool: &PgPool, consumer: &C) -> Result<usize, AppError> {
    let mut tx = pool.begin().await?;
    // The row lock keeps a second server from handing the same events to the same consumer at once.
    sqlx::query("insert into event_cursors (consumer) values ($1) on conflict do nothing")
        .bind(consumer.name())
        .execute(&mut *tx)
        .await?;
    let after: i64 =
        sqlx::query_scalar("select last_id from event_cursors where consumer = $1 for update")
            .bind(consumer.name())
            .fetch_one(&mut *tx)
            .await?;
    let events: Vec<Event> = sqlx::query_as(
        "select id, at, kind, aggregate_id, payload from domain_events
         where id > $1 and at < now() - make_interval(secs => $2)
         order by id limit $3",
    )
    .bind(after)
    .bind(SETTLE_SECS)
    .bind(BATCH)
    .fetch_all(&mut *tx)
    .await?;

    let mut handled = 0;
    let mut last = after;
    let mut failure = None;
    for event in &events {
        if consumer.wants(&event.kind)
            && let Err(error) = consumer.handle(event).await
        {
            failure = Some(error);
            break;
        }
        last = event.id;
        handled += 1;
    }
    if last > after {
        sqlx::query(
            "update event_cursors set last_id = $2, updated_at = now() where consumer = $1",
        )
        .bind(consumer.name())
        .bind(last)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    match failure {
        Some(error) => Err(error),
        None => Ok(handled),
    }
}

/// Runs a consumer for the life of the process: a pass every couple of seconds, and straight away again while a
/// backlog remains.
pub fn spawn<C: Consumer>(pool: PgPool, consumer: C) {
    tokio::spawn(async move {
        loop {
            match deliver_pending(&pool, &consumer).await {
                Ok(handled) if handled as i64 >= BATCH => continue,
                Ok(_) => {}
                Err(error) => {
                    tracing::warn!(
                        consumer = consumer.name(),
                        ?error,
                        "an event could not be handled; it will be tried again"
                    );
                }
            }
            tokio::time::sleep(TICK).await;
        }
    });
}

/// Deletes events older than `keep_days` that every consumer has read, and returns how many went. Nothing is deleted
/// while no consumer has ever run, since the first one to start would find the table already emptied.
pub async fn trim(pool: &PgPool, keep_days: i32) -> Result<u64, sqlx::Error> {
    Ok(sqlx::query(
        "delete from domain_events
         where at < now() - make_interval(days => $1)
           and id <= coalesce((select min(last_id) from event_cursors), 0)",
    )
    .bind(keep_days)
    .execute(pool)
    .await?
    .rows_affected())
}

/// Starts the daily job that trims events everyone has read.
pub fn spawn_trimming(pool: PgPool) {
    tokio::spawn(async move {
        tokio::time::sleep(Duration::from_secs(180)).await;
        loop {
            match trim(&pool, KEEP_DAYS).await {
                Ok(0) => {}
                Ok(removed) => tracing::info!(removed, "trimmed old domain events"),
                Err(error) => tracing::error!(%error, "domain events could not be trimmed"),
            }
            tokio::time::sleep(TRIM_EVERY).await;
        }
    });
}
