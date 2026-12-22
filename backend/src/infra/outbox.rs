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
//!
//! Whether an email is still wanted is asked again when it is sent, not only when it is queued: a reader can leave and
//! a post can be taken down in between.

use serde_json::Value;
use sqlx::{PgPool, Postgres, Transaction};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::app::ports::{Email, Mailer};
use crate::error::AppError;
use crate::infra::email_templates::{self, AlsoNew, DigestMail, NewPostMail, Scheme, Site};
use crate::infra::jobs::JobOutcome;
use crate::infra::notifications::{NotificationHub, PgNotificationRepository, insert_notification};

/// Rows claimed per pass. Small because each one is an SMTP round trip.
const BATCH: i64 = 20;
/// After this many failed attempts a row stops being claimed, so a permanently bad
/// address is not retried forever. The owner is told, and Settings → Newsletter lists
/// it with its `last_error` and a Retry.
pub(crate) const MAX_ATTEMPTS: i32 = 6;

/// Where the owner sees the emails that were given up on.
const FAILED_EMAILS_HREF: &str = "/admin/settings/newsletter#failed-emails";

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

/// The emails a newsletter subscription brings: all of them end with it.
pub const LIST_EVENTS: &[&str] = &[CONFIRM, WELCOME, NEW_POST, DIGEST];
/// The emails a commenter's reply alert brings.
pub const REPLY_ALERT_EVENTS: &[&str] = &[COMMENT_ALERT_CONFIRM, COMMENT_REPLY];

/// Whose emails [`forget`] erases.
pub enum Recipient<'a> {
    Address(&'a str),
    Token(&'a str),
}

/// Someone left: what was queued for them is dropped, and what was sent keeps its place in the counts (issue numbers,
/// how many an issue reached) but no longer says to whom.
pub async fn forget(
    tx: &mut Transaction<'_, Postgres>,
    recipient: Recipient<'_>,
    events: &[&str],
) -> Result<(), AppError> {
    let (key, value) = match recipient {
        Recipient::Address(address) => ("to", address),
        Recipient::Token(token) => ("token", token),
    };
    sqlx::query(
        "delete from outbox where published_at is null and event_type = any($1) and payload->>$2 = $3",
    )
    .bind(events)
    .bind(key)
    .bind(value)
    .execute(&mut **tx)
    .await?;
    sqlx::query(
        "update outbox set payload = payload - 'to' - 'token' \
         where event_type = any($1) and payload->>$2 = $3",
    )
    .bind(events)
    .bind(key)
    .bind(value)
    .execute(&mut **tx)
    .await?;
    Ok(())
}

/// A given-up row, as SQL over `outbox`. A row whose last try is running has its attempts used up too, but is not due
/// yet and has no error of that try to show, so it waits for the next look.
macro_rules! given_up_sql {
    () => {
        "published_at is null and attempts >= $1 and (last_error is not null or next_attempt_at <= now())"
    };
}

/// The job that sends what is queued.
pub async fn send_queued(pool: &PgPool, hub: &NotificationHub) -> JobOutcome {
    drain(pool, &crate::infra::mailer::AppMailer::from_env(), hub).await?;
    let (waiting, failed): (i64, i64) = sqlx::query_as(concat!(
        "select count(*) filter (where not (",
        given_up_sql!(),
        ")), count(*) filter (where ",
        given_up_sql!(),
        ") from outbox where published_at is null"
    ))
    .bind(MAX_ATTEMPTS)
    .fetch_one(pool)
    .await?;
    let queue = match waiting {
        0 => "nothing waiting".to_owned(),
        _ => format!("{waiting} waiting"),
    };
    Ok(match failed {
        0 => queue,
        _ => format!("{queue}, {failed} failed"),
    })
}

/// Keeps claiming batches until a pass comes back empty, so a backlog built up
/// while the mail server was down clears in one tick rather than 20 rows every
/// ten seconds.
pub async fn drain(
    pool: &PgPool,
    mailer: &impl Mailer,
    hub: &NotificationHub,
) -> Result<(), AppError> {
    let mut given_up = 0;
    let drained = loop {
        match drain_once(pool, mailer).await {
            Ok(pass) if pass.claimed == 0 => break Ok(()),
            Ok(pass) => given_up += pass.given_up,
            Err(err) => break Err(err),
        }
    };
    // One notification for the whole tick: a mail server that is down fails a whole issue at once.
    if given_up > 0 {
        announce_given_up(pool, hub, given_up).await;
    }
    drained
}

/// Tells the owner emails were given up on. No address and no mail-server text: a notification is read in more places
/// than the list in Settings is.
async fn announce_given_up(pool: &PgPool, hub: &NotificationHub, count: usize) {
    let title = if count == 1 {
        "An email could not be sent".to_owned()
    } else {
        format!("{count} emails could not be sent")
    };
    let notified = insert_notification(
        &PgNotificationRepository::new(pool.clone()),
        hub,
        "email_failed",
        &title,
        &format!("Given up after {MAX_ATTEMPTS} tries. Settings has the reason and a Retry."),
        Some(FAILED_EMAILS_HREF),
        None,
    )
    .await;
    if let Err(err) = notified {
        tracing::warn!("could not record the failed email notification: {err}");
    }
}

/// An email given up on, as Settings → Newsletter lists it.
#[derive(Debug, sqlx::FromRow)]
pub struct FailedEmail {
    pub id: Uuid,
    pub event_type: String,
    /// The post, digest or alert it was about, for the kinds that have one.
    pub about: Option<String>,
    pub to: Option<String>,
    /// What the mail server said last; absent when the server stopped during the last try.
    pub reason: Option<String>,
    pub queued_at: OffsetDateTime,
}

pub async fn failed(pool: &PgPool) -> Result<Vec<FailedEmail>, AppError> {
    Ok(sqlx::query_as::<_, FailedEmail>(concat!(
        "select id, event_type, \
                coalesce(payload->'post'->>'title', payload->>'title', payload->>'post_title', payload->>'subject') as about, \
                payload->>'to' as \"to\", last_error as reason, created_at as queued_at \
         from outbox where ",
        given_up_sql!(),
        " order by created_at desc"
    ))
    .bind(MAX_ATTEMPTS)
    .fetch_all(pool)
    .await?)
}

/// Gives given-up emails a fresh set of attempts, starting with the next tick. Says how many of `ids` were given up on.
pub async fn retry(pool: &PgPool, ids: &[Uuid]) -> Result<u64, AppError> {
    let done = sqlx::query(concat!(
        "update outbox set attempts = 0, last_error = null, next_attempt_at = now() where id = any($2) and ",
        given_up_sql!()
    ))
    .bind(MAX_ATTEMPTS)
    .bind(ids)
    .execute(pool)
    .await?;
    Ok(done.rows_affected())
}

#[derive(sqlx::FromRow)]
struct Claimed {
    id: Uuid,
    aggregate_id: Uuid,
    event_type: String,
    payload: Value,
    attempts: i32,
}

/// Whether an email is still owed: its reader is still on the list (or still has the alert on), and a new post is still
/// public. An owner alert always is.
async fn still_wanted(pool: &PgPool, row: &Claimed) -> Result<bool, AppError> {
    let token = row.payload.get("token").and_then(Value::as_str);
    let query = match row.event_type.as_str() {
        CONFIRM => {
            "select exists (select 1 from subscribers where token = $1 and status = 'pending')"
        }
        WELCOME | DIGEST => {
            "select exists (select 1 from subscribers where token = $1 and status = 'confirmed')"
        }
        NEW_POST => {
            let slug = row
                .payload
                .get("slug")
                .and_then(Value::as_str)
                .or_else(|| row.payload.pointer("/post/path").and_then(Value::as_str))
                .and_then(|path| path.rsplit('/').next());
            // By id first: a post renamed since it was queued has another slug now.
            return Ok(sqlx::query_scalar(
                "select exists (select 1 from subscribers where token = $1 and status = 'confirmed') \
                    and exists (select 1 from documents where status = 'published' and (id = $2 or slug = $3))",
            )
            .bind(token)
            .bind(row.aggregate_id)
            .bind(slug)
            .fetch_one(pool)
            .await?);
        }
        COMMENT_ALERT_CONFIRM => {
            "select exists (select 1 from comments where notify_token::text = $1 and notify_email is not null)"
        }
        COMMENT_REPLY => {
            "select exists (select 1 from comments where notify_token::text = $1 \
                and notify_email is not null and notify_confirmed_at is not null)"
        }
        _ => return Ok(true),
    };
    Ok(sqlx::query_scalar(query)
        .bind(token)
        .fetch_one(pool)
        .await?)
}

/// What one pass over the outbox did.
struct Pass {
    claimed: usize,
    given_up: usize,
}

async fn drain_once(pool: &PgPool, mailer: &impl Mailer) -> Result<Pass, AppError> {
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
         returning o.id, o.aggregate_id, o.event_type, o.payload, o.attempts",
    )
    .bind(MAX_ATTEMPTS)
    .bind(BATCH)
    .fetch_all(&mut *tx)
    .await?;
    tx.commit().await?;

    if claimed.is_empty() {
        return Ok(Pass {
            claimed: 0,
            given_up: 0,
        });
    }

    let site = crate::infra::newsletter::site(pool).await?;
    let mut pass = Pass {
        claimed: claimed.len(),
        given_up: 0,
    };
    for row in claimed {
        if !still_wanted(pool, &row).await? {
            tracing::info!(id = %row.id, event_type = %row.event_type, "dropped an email nobody waits for any more");
            sqlx::query("delete from outbox where id = $1")
                .bind(row.id)
                .execute(pool)
                .await?;
            continue;
        }
        let (id, event_type) = (row.id, &row.event_type);
        match deliver(mailer, &site, event_type, &row.payload).await {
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
                if row.attempts >= MAX_ATTEMPTS {
                    pass.given_up += 1;
                }
            }
        }
    }
    Ok(pass)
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
