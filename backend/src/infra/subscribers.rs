//! Newsletter subscriber persistence (double opt-in).

use sqlx::PgPool;
use uuid::Uuid;

use crate::app::ports::{Subscriber, SubscriberRepository};
use crate::error::AppError;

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
        sqlx::query(
            "insert into subscribers (id, email, status, token) values ($1, $2, 'pending', $3) \
             on conflict (email) do nothing",
        )
        .bind(Uuid::now_v7())
        .bind(email)
        .bind(&token)
        .execute(&self.pool)
        .await?;

        let (tok, status): (String, String) =
            sqlx::query_as("select token, status from subscribers where email = $1")
                .bind(email)
                .fetch_one(&self.pool)
                .await?;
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

    async fn list_confirmed(&self) -> Result<Vec<Subscriber>, AppError> {
        let rows = sqlx::query_as::<_, (String, String)>(
            "select email, token from subscribers where status = 'confirmed'",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(rows
            .into_iter()
            .map(|(email, token)| Subscriber { email, token })
            .collect())
    }
}

/// Emails confirmed subscribers about a newly published post (SMTP in prod, logs in dev).
pub async fn notify_new_post(repo: &impl SubscriberRepository, title: &str, slug: &str) {
    use crate::app::ports::Mailer;
    let base = crate::config::site_url();
    let mailer = crate::infra::mailer::AppMailer::from_env();
    let subs = match repo.list_confirmed().await {
        Ok(subs) => subs,
        Err(err) => {
            tracing::error!("could not load confirmed subscribers, notifying nobody: {err}");
            return;
        }
    };
    for s in subs {
        let body = format!(
            "New post: {title}\n{base}/blog/{slug}\n\nUnsubscribe: {base}/newsletter/unsubscribe/{}",
            s.token
        );
        if let Err(err) = mailer
            .send(&s.email, &format!("New post: {title}"), &body)
            .await
        {
            tracing::warn!(email = %s.email, error = %err, "failed to send new-post notification");
        }
    }
}
