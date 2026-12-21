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

use crate::app::ports::{Email, Mailer};
use crate::error::AppError;
use crate::infra::email_templates::{self, AlsoNew, DigestMail, NewPostMail, Scheme, Site};

const TICK_SECS: u64 = 10;
/// Rows claimed per pass. Small because each one is an SMTP round trip.
const BATCH: i64 = 20;
/// After this many failed attempts a row stops being claimed. It stays in the
/// table unpublished with `last_error` set — visible for inspection rather than
/// deleted, and no longer retried forever against a permanently bad address.
const MAX_ATTEMPTS: i32 = 6;

pub const CONFIRM: &str = "newsletter.confirm";
pub const NEW_POST: &str = "newsletter.new_post";
pub const DIGEST: &str = "newsletter.digest";
/// Sent once, when a subscriber confirms.
pub const WELCOME: &str = "newsletter.welcome";
/// Sent once to a commenter who asked for reply alerts, asking them to confirm the address.
pub const COMMENT_ALERT_CONFIRM: &str = "comment.alert_confirm";
/// A reply became visible in a thread the address follows.
pub const COMMENT_REPLY: &str = "comment.reply";
/// A notification the owner routed to email: `{to, subject, text}`, no subscriber token.
pub const OWNER_ALERT: &str = "owner.alert";

/// The slug a `NEW_POST` row is about, as SQL over `outbox.payload`: rows carry a post snapshot whose
/// `path` ends in the slug, and rows queued before the snapshot carry `slug` itself.
macro_rules! new_post_slug_sql {
    () => {
        "coalesce(payload->>'slug', regexp_replace(payload->'post'->>'path', '^.*/', ''))"
    };
}
/// The title of a `NEW_POST` row's post, with the same two shapes as the slug.
macro_rules! new_post_title_sql {
    () => {
        "coalesce(payload->>'title', payload->'post'->>'title')"
    };
}
pub(crate) use {new_post_slug_sql, new_post_title_sql};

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
    let site = crate::infra::newsletter::site(pool).await?;
    let n = claimed.len();
    for (id, event_type, payload) in claimed {
        match deliver(&mailer, &site, &event_type, &payload).await {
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

async fn deliver(
    mailer: &impl Mailer,
    site: &Site,
    event_type: &str,
    payload: &Value,
) -> Result<(), AppError> {
    let email = compose(site, event_type, payload)?;
    mailer.send(&email).await
}

/// Builds the email an outbox row asks for.
fn compose(site: &Site, event_type: &str, payload: &Value) -> Result<Email, AppError> {
    let field = |k: &str| -> Result<String, AppError> {
        payload
            .get(k)
            .and_then(Value::as_str)
            .map(str::to_owned)
            .ok_or_else(|| AppError::Mail(format!("outbox payload missing {k}")))
    };
    let to = field("to")?;
    if event_type == OWNER_ALERT {
        return Ok(Email {
            to,
            subject: field("subject")?,
            text: field("text")?,
            html: None,
            unsubscribe_url: None,
        });
    }
    let token = field("token")?;

    match event_type {
        CONFIRM => {
            let rendered = email_templates::confirm(site, &to, &token, Scheme::Auto);
            Ok(Email {
                to,
                subject: rendered.subject,
                text: rendered.text,
                html: Some(rendered.html),
                unsubscribe_url: None,
            })
        }
        WELCOME => {
            let posts = payload
                .get("posts")
                .cloned()
                .ok_or_else(|| AppError::Mail("outbox payload missing posts".to_owned()))
                .and_then(|value| {
                    serde_json::from_value::<Vec<AlsoNew>>(value)
                        .map_err(|e| AppError::Mail(format!("outbox welcome payload: {e}")))
                })?;
            let rendered = email_templates::welcome(site, &posts, &token, Scheme::Auto);
            Ok(Email {
                to,
                subject: rendered.subject,
                text: rendered.text,
                html: Some(rendered.html),
                unsubscribe_url: Some(email_templates::one_click_unsubscribe_url(site, &token)),
            })
        }
        COMMENT_ALERT_CONFIRM => {
            let rendered = email_templates::comment_alert_confirm(
                site,
                &to,
                &field("post_title")?,
                &token,
                Scheme::Auto,
            );
            Ok(Email {
                to,
                subject: rendered.subject,
                text: rendered.text,
                html: Some(rendered.html),
                unsubscribe_url: None,
            })
        }
        COMMENT_REPLY => {
            let mail = email_templates::CommentReplyMail {
                post_title: field("post_title")?,
                post_path: field("post_path")?,
                from: field("from")?,
                excerpt: field("excerpt")?,
            };
            let rendered = email_templates::comment_reply(site, &mail, &token, Scheme::Auto);
            Ok(Email {
                to,
                subject: rendered.subject,
                text: rendered.text,
                html: Some(rendered.html),
                unsubscribe_url: Some(email_templates::comment_alert_stop_api_url(site, &token)),
            })
        }
        NEW_POST => {
            let post = match payload.get("post") {
                Some(post) => serde_json::from_value::<NewPostMail>(post.clone())
                    .map_err(|e| AppError::Mail(format!("outbox post payload: {e}")))?,
                // Rows queued before the post snapshot existed carry only these two.
                None => NewPostMail {
                    title: field("title")?,
                    summary: None,
                    path: crate::domain::post_path(&field("slug")?),
                    topic: None,
                    reading_min: 0,
                    series: None,
                    comments_on: false,
                    also_new: Vec::new(),
                    digest_offered: None,
                },
            };
            let rendered = email_templates::new_post(site, &post, &token, Scheme::Auto);
            Ok(Email {
                to,
                subject: rendered.subject,
                text: rendered.text,
                html: Some(rendered.html),
                unsubscribe_url: Some(email_templates::one_click_unsubscribe_url(site, &token)),
            })
        }
        DIGEST => {
            let mail = payload
                .get("digest")
                .cloned()
                .ok_or_else(|| AppError::Mail("outbox payload missing digest".to_owned()))
                .and_then(|value| {
                    serde_json::from_value::<DigestMail>(value)
                        .map_err(|e| AppError::Mail(format!("outbox digest payload: {e}")))
                })?;
            let rendered = email_templates::digest(site, &mail, &token, Scheme::Auto);
            Ok(Email {
                to,
                subject: rendered.subject,
                text: rendered.text,
                html: Some(rendered.html),
                unsubscribe_url: Some(email_templates::one_click_unsubscribe_url(site, &token)),
            })
        }
        // An unknown type is a bug, not a transient failure — retrying it six
        // times changes nothing, so let it exhaust its attempts and stay put
        // with the reason recorded.
        other => Err(AppError::Mail(format!("unknown outbox event_type {other}"))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_owner_alert_needs_no_subscriber_token() {
        let site = Site {
            name: "genuine".to_owned(),
            base_url: "https://example.com".to_owned(),
        };
        let payload = serde_json::json!({ "to": "owner@example.com", "subject": "Deploy failed", "text": "see the log" });
        let email = compose(&site, OWNER_ALERT, &payload).expect("composes without a token");
        assert_eq!(email.to, "owner@example.com");
        assert_eq!(email.subject, "Deploy failed");
        assert!(email.unsubscribe_url.is_none());
    }

    #[test]
    fn a_newsletter_row_without_a_token_is_still_refused() {
        let site = Site {
            name: "genuine".to_owned(),
            base_url: "https://example.com".to_owned(),
        };
        let payload = serde_json::json!({ "to": "reader@example.com" });
        assert!(compose(&site, CONFIRM, &payload).is_err());
    }
}
