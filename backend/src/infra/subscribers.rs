//! Newsletter subscriber persistence (double opt-in).

use serde_json::json;
use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

use crate::app::ports::{ConfirmOutcome, FollowOutcome, Subscriber, SubscriberRepository};
use crate::domain::post_path;
use crate::error::AppError;
use crate::infra::email_templates::AlsoNew;
use crate::infra::outbox;
use crate::infra::popular::best_posts;

/// How many posts the welcome email lists.
const WELCOME_POSTS: i64 = 3;

pub struct PgSubscriberRepository {
    pool: PgPool,
}

impl PgSubscriberRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

/// A subscriber row as the opt-in flow needs it.
struct ListEntry {
    id: Uuid,
    token: String,
    confirmed: bool,
}

/// Puts `email` on the list, or refreshes the link of an address still pending, and
/// queues the confirmation email for anyone not yet confirmed — including a repeat
/// request, which is the resend path (the handler's rate limiter is what stops it being
/// a mail cannon). `all_posts` only ever widens: a follower who later subscribes takes
/// every post, a subscriber who follows a series keeps taking every post.
async fn join_list(
    tx: &mut Transaction<'_, Postgres>,
    email: &str,
    all_posts: bool,
) -> Result<ListEntry, AppError> {
    sqlx::query(
        "insert into subscribers (id, email, status, token, all_posts) values ($1, $2, 'pending', $3, $4) \
         on conflict (email) do update set \
           all_posts = subscribers.all_posts or excluded.all_posts, \
           token = case when subscribers.status = 'pending' then excluded.token else subscribers.token end, \
           token_expires_at = case when subscribers.status = 'pending' \
             then now() + interval '24 hours' else subscribers.token_expires_at end",
    )
    .bind(Uuid::now_v7())
    .bind(email)
    .bind(Uuid::now_v7().to_string())
    .bind(all_posts)
    .execute(&mut **tx)
    .await?;

    let (id, token, status): (Uuid, String, String) =
        sqlx::query_as("select id, token, status from subscribers where email = $1")
            .bind(email)
            .fetch_one(&mut **tx)
            .await?;
    let confirmed = status == "confirmed";
    // Enqueued in the same transaction as the row so the two cannot disagree.
    if !confirmed {
        outbox::enqueue(
            tx,
            id,
            outbox::CONFIRM,
            json!({ "to": email, "token": token }),
        )
        .await?;
    }
    Ok(ListEntry {
        id,
        token,
        confirmed,
    })
}

/// The posts the welcome email points at, as they are at confirmation.
async fn welcome_posts(pool: &PgPool) -> Result<Vec<AlsoNew>, AppError> {
    Ok(best_posts(pool, WELCOME_POSTS)
        .await?
        .into_iter()
        .map(|post| AlsoNew {
            path: post_path(&post.slug),
            title: post.title,
            topic: post.topic,
        })
        .collect())
}

impl SubscriberRepository for PgSubscriberRepository {
    async fn subscribe(&self, email: &str) -> Result<(String, bool), AppError> {
        let mut tx = self.pool.begin().await?;
        let entry = join_list(&mut tx, email, true).await?;
        tx.commit().await?;
        Ok((entry.token, entry.confirmed))
    }

    async fn follow(&self, email: &str, series_slug: &str) -> Result<FollowOutcome, AppError> {
        let mut tx = self.pool.begin().await?;
        let series_id: Option<Uuid> = sqlx::query_scalar("select id from series where slug = $1")
            .bind(series_slug)
            .fetch_optional(&mut *tx)
            .await?;
        let Some(series_id) = series_id else {
            return Ok(FollowOutcome::UnknownSeries);
        };
        let entry = join_list(&mut tx, email, false).await?;
        sqlx::query(
            "insert into subscriber_series (subscriber_id, series_id) values ($1, $2) \
             on conflict do nothing",
        )
        .bind(entry.id)
        .bind(series_id)
        .execute(&mut *tx)
        .await?;
        tx.commit().await?;
        Ok(if entry.confirmed {
            FollowOutcome::Following
        } else {
            FollowOutcome::CheckEmail
        })
    }

    async fn confirm(&self, token: &str) -> Result<ConfirmOutcome, AppError> {
        let row: Option<(String, String, bool)> = sqlx::query_as(
            "select email, status, token_expires_at < now() from subscribers where token = $1",
        )
        .bind(token)
        .fetch_optional(&self.pool)
        .await?;
        let Some((email, status, expired)) = row else {
            return Ok(ConfirmOutcome::Unknown);
        };
        if status == "confirmed" {
            return Ok(ConfirmOutcome::Confirmed { newly: false });
        }
        if expired {
            return Ok(ConfirmOutcome::Expired { email });
        }
        let posts = welcome_posts(&self.pool).await?;
        let mut tx = self.pool.begin().await?;
        let confirmed: Option<Uuid> = sqlx::query_scalar(
            "update subscribers set status = 'confirmed', confirmed_at = now() \
             where token = $1 and status <> 'confirmed' returning id",
        )
        .bind(token)
        .fetch_optional(&mut *tx)
        .await?;
        // A second click racing the first confirms nothing, so it sends no second welcome.
        let Some(id) = confirmed else {
            return Ok(ConfirmOutcome::Confirmed { newly: false });
        };
        // Same transaction as the status change, like the confirmation mail, so a confirmed
        // subscriber is never left without the welcome that was owed.
        outbox::enqueue(
            &mut tx,
            id,
            outbox::WELCOME,
            json!({ "to": email, "token": token, "posts": posts }),
        )
        .await?;
        tx.commit().await?;
        Ok(ConfirmOutcome::Confirmed { newly: true })
    }

    async fn unsubscribe(&self, token: &str) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let left: Option<String> =
            sqlx::query_scalar("delete from subscribers where token = $1 returning email")
                .bind(token)
                .fetch_optional(&mut *tx)
                .await?;
        if let Some(email) = &left {
            // The address goes with the subscription, also from the emails already queued or sent.
            outbox::forget(
                &mut tx,
                outbox::Recipient::Address(email),
                outbox::LIST_EVENTS,
            )
            .await?;
        }
        tx.commit().await?;
        Ok(left.is_some())
    }

    async fn set_topics(&self, token: &str, topic: Option<&str>) -> Result<bool, AppError> {
        let res = sqlx::query(
            "update subscribers set topics = case when $2::text is null then null else array[$2] end \
             where token = $1",
        )
        .bind(token)
        .bind(topic)
        .execute(&self.pool)
        .await?;
        Ok(res.rows_affected() > 0)
    }

    async fn set_digest(&self, token: &str, digest: bool) -> Result<bool, AppError> {
        let res = sqlx::query("update subscribers set digest = $2 where token = $1")
            .bind(token)
            .bind(digest)
            .execute(&self.pool)
            .await?;
        Ok(res.rows_affected() > 0)
    }

    async fn count_confirmed(&self) -> Result<i64, AppError> {
        Ok(
            sqlx::query_scalar("select count(*) from subscribers where status = 'confirmed'")
                .fetch_one(&self.pool)
                .await?,
        )
    }

    async fn count_pending(&self) -> Result<i64, AppError> {
        Ok(
            sqlx::query_scalar("select count(*) from subscribers where status = 'pending'")
                .fetch_one(&self.pool)
                .await?,
        )
    }

    async fn recipients_for(
        &self,
        document_slug: &str,
        topic: Option<&str>,
        digest_offered: bool,
    ) -> Result<Vec<Subscriber>, AppError> {
        let rows = sqlx::query_as::<_, (String, String)>(
            "select s.email, s.token from subscribers s \
             where s.status = 'confirmed' and not (s.digest and $3) and ( \
               (s.all_posts and (s.topics is null or $2::text is null or $2 = any(s.topics))) \
               or exists ( \
                 select 1 from subscriber_series f \
                 join documents d on d.series_id = f.series_id \
                 where f.subscriber_id = s.id and d.slug = $1))",
        )
        .bind(document_slug)
        .bind(topic)
        .bind(digest_offered)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows
            .into_iter()
            .map(|(email, token)| Subscriber { email, token })
            .collect())
    }
}
