//! Transactional outbox for email.
//!
//! Writing a row and then sending an email are two systems with no transaction
//! across them. Doing both inline means a refused SMTP connection leaves the
//! committed row and the unsent mail permanently disagreeing, with nothing that
//! knows a send was owed. Instead the *intent* is written in the same
//! transaction as the row that caused it, and this worker delivers afterwards.
//!
//! Delivery is at-least-once: a row is marked published only once the send
//! returns, so a crash in between redelivers. For email that is a duplicate
//! rather than a loss, which is the right way round.

use std::time::Duration;

use serde_json::Value;
use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

use crate::app::ports::Mailer;
use crate::error::AppError;

const TICK_SECS: u64 = 10;
/// Rows claimed per pass. Small because each one is an SMTP round trip.
const BATCH: i64 = 20;
/// After this many failed attempts a row stops being claimed. It stays in the
/// table unpublished with `last_error` set — visible for inspection rather than
/// deleted, and no longer retried forever against a permanently bad address.
const MAX_ATTEMPTS: i32 = 6;

pub const CONFIRM: &str = "newsletter.confirm";
pub const NEW_POST: &str = "newsletter.new_post";

/// Records an intent to send. Takes the caller's transaction rather than the
/// pool — that is the whole point, and a pool handle here would silently
/// reintroduce the dual write this module exists to remove.
pub async fn enqueue(
    tx: &mut Transaction<'_, Postgres>,
    aggregate_id: Uuid,
    event_type: &str,
    payload: Value,
) -> Result<(), AppError> {
    sqlx::query(
        "insert into outbox (id, aggregate_id, event_type, payload) values ($1, $2, $3, $4)",
    )
    .bind(Uuid::now_v7())
    .bind(aggregate_id)
    .bind(event_type)
    .bind(payload)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

pub fn spawn_outbox_worker(pool: PgPool) {
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(Duration::from_secs(TICK_SECS));
        loop {
            interval.tick().await;
            if let Err(err) = drain(&pool).await {
                tracing::warn!("outbox tick failed: {err}");
            }
        }
    });
}

/// Keeps claiming batches until a pass comes back empty, so a backlog built up
/// while the mail server was down clears in one tick rather than 20 rows every
/// ten seconds.
async fn drain(pool: &PgPool) -> Result<(), AppError> {
    while drain_once(pool).await? > 0 {}
    Ok(())
}

type Claimed = (Uuid, String, Value);

async fn drain_once(pool: &PgPool) -> Result<usize, AppError> {
    // Claim and deliver are separate transactions on purpose. Holding rows
    // locked across an SMTP round trip would pin a connection for as long as
    // the remote server feels like taking, and SKIP LOCKED already stops a
    // second worker touching what this one claimed.
    let mut tx = pool.begin().await?;
    let claimed: Vec<Claimed> = sqlx::query_as(
        "with due as ( \
             select id from outbox \
             where published_at is null and next_attempt_at <= now() and attempts < $1 \
             order by created_at \
             limit $2 \
             for update skip locked \
         ) \
         update outbox o set attempts = o.attempts + 1, next_attempt_at = now() + interval '5 minutes' \
         from due where o.id = due.id \
         returning o.id, o.event_type, o.payload",
    )
    .bind(MAX_ATTEMPTS)
    .bind(BATCH)
    .fetch_all(&mut *tx)
    .await?;
    tx.commit().await?;

    if claimed.is_empty() {
        return Ok(0);
    }

    let mailer = crate::infra::mailer::AppMailer::from_env();
    let n = claimed.len();
    for (id, event_type, payload) in claimed {
        match deliver(&mailer, &event_type, &payload).await {
            Ok(()) => {
                sqlx::query(
                    "update outbox set published_at = now(), last_error = null where id = $1",
                )
                .bind(id)
                .execute(pool)
                .await?;
            }
            Err(err) => {
                // Back off on the attempt count already bumped at claim time,
                // so a flapping mail server is retried further and further out
                // instead of every tick.
                tracing::warn!(%id, %event_type, "outbox delivery failed: {err}");
                sqlx::query(
                    "update outbox \
                     set last_error = $2, \
                         next_attempt_at = now() + (interval '1 minute' * power(3, least(attempts, 5))) \
                     where id = $1",
                )
                .bind(id)
                .bind(err.to_string())
                .execute(pool)
                .await?;
            }
        }
    }
    Ok(n)
}

async fn deliver(mailer: &impl Mailer, event_type: &str, payload: &Value) -> Result<(), AppError> {
    let field = |k: &str| -> Result<String, AppError> {
        payload
            .get(k)
            .and_then(Value::as_str)
            .map(str::to_owned)
            .ok_or_else(|| AppError::Mail(format!("outbox payload missing {k}")))
    };
    let base = crate::config::site_url();
    let to = field("to")?;

    match event_type {
        CONFIRM => {
            let token = field("token")?;
            mailer
                .send(
                    &to,
                    "Confirm your subscription",
                    &format!("Confirm your subscription:\n{base}/newsletter/confirm/{token}"),
                )
                .await
        }
        NEW_POST => {
            let (token, title, slug) = (field("token")?, field("title")?, field("slug")?);
            mailer
                .send(
                    &to,
                    &format!("New post: {title}"),
                    &format!(
                        "New post: {title}\n{base}{}\n\nUnsubscribe: {base}/newsletter/unsubscribe/{token}",
                        crate::domain::post_path(&slug)
                    ),
                )
                .await
        }
        // An unknown type is a bug, not a transient failure — retrying it six
        // times changes nothing, so let it exhaust its attempts and stay put
        // with the reason recorded.
        other => Err(AppError::Mail(format!("unknown outbox event_type {other}"))),
    }
}
