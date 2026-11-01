//! Newsletter subscriber persistence (double opt-in).

use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

use crate::app::ports::{Subscriber, SubscriberRepository};
use crate::error::AppError;
use crate::infra::outbox;

pub struct PgSubscriberRepository {
    pool: PgPool,
}

impl PgSubscriberRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl SubscriberRepository for PgSubscriberRepository {
    /// Records a pending subscriber (or returns the existing one). Returns the
    /// confirm token and whether they're already confirmed.
    async fn subscribe(&self, email: &str) -> Result<(String, bool), AppError> {
        let token = Uuid::now_v7().to_string();
        let mut tx = self.pool.begin().await?;
        sqlx::query(
            "insert into subscribers (id, email, status, token) values ($1, $2, 'pending', $3) \
             on conflict (email) do nothing",
        )
        .bind(Uuid::now_v7())
        .bind(email)
        .bind(&token)
        .execute(&mut *tx)
        .await?;

        let (id, tok, status): (Uuid, String, String) =
            sqlx::query_as("select id, token, status from subscribers where email = $1")
                .bind(email)
                .fetch_one(&mut *tx)
                .await?;

        // Anyone not already confirmed needs the confirmation mail, including a
        // repeat subscribe — that is the resend path, and the handler's rate
        // limiter is what stops it being a mail cannon. Enqueued in the same
        // transaction as the row above so the two cannot disagree.
        if status != "confirmed" {
            outbox::enqueue(
                &mut tx,
                id,
                outbox::CONFIRM,
                json!({ "to": email, "token": tok }),
            )
            .await?;
        }
        tx.commit().await?;
        Ok((tok, status == "confirmed"))
    }

    /// Confirms a pending subscription. Returns true if a row was updated.
    async fn confirm(&self, token: &str) -> Result<bool, AppError> {
        let res = sqlx::query(
            "update subscribers set status = 'confirmed', confirmed_at = now() \
             where token = $1 and status = 'pending'",
        )
        .bind(token)
        .execute(&self.pool)
        .await?;
        Ok(res.rows_affected() > 0)
    }

    async fn unsubscribe(&self, token: &str) -> Result<bool, AppError> {
        let res = sqlx::query("update subscribers set status = 'unsubscribed' where token = $1")
            .bind(token)
            .execute(&self.pool)
            .await?;
        Ok(res.rows_affected() > 0)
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

    async fn count_confirmed(&self) -> Result<i64, AppError> {
        Ok(
            sqlx::query_scalar("select count(*) from subscribers where status = 'confirmed'")
                .fetch_one(&self.pool)
                .await?,
        )
    }

    async fn list_confirmed_for(&self, topic: Option<&str>) -> Result<Vec<Subscriber>, AppError> {
        let rows = sqlx::query_as::<_, (String, String)>(
            "select email, token from subscribers \
             where status = 'confirmed' \
               and (topics is null or $1::text is null or $1 = any(topics))",
        )
        .bind(topic)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows
            .into_iter()
            .map(|(email, token)| Subscriber { email, token })
            .collect())
    }
}
