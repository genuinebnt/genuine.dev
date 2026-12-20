//! Admin notification real-time push hub, plus the `PgNotificationRepository`
//! persistence adapter. The hub (in-process broadcast fan-out to WebSocket
//! clients) and the repository (the `notifications` table) are deliberately
//! separate concerns — a live push vs. durable storage — kept in one module
//! because callers almost always need both together.

use serde::Serialize;
use sqlx::PgPool;
use time::OffsetDateTime;
use tokio::sync::broadcast;
use uuid::Uuid;

use crate::app::ports::{NotificationRepository, NotificationRow, OwnerQueue};
use crate::domain::owner_alerts::{Channel, OwnerAlerts};
use crate::error::AppError;
use crate::infra::outbox;

const HUB_CAPACITY: usize = 64;

/// JSON payload pushed to admin WebSocket clients.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum NotificationEvent {
    New {
        item: NotificationPayload,
        unread: i64,
    },
    Refresh {
        unread: i64,
    },
}

#[derive(Debug, Clone, Serialize)]
pub struct NotificationPayload {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub body: String,
    pub href: Option<String>,
    pub document_slug: Option<String>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub read_at: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
}

/// In-process fan-out for admin notification updates.
#[derive(Clone)]
pub struct NotificationHub {
    tx: broadcast::Sender<NotificationEvent>,
}

impl NotificationHub {
    pub fn new() -> Self {
        let (tx, _) = broadcast::channel(HUB_CAPACITY);
        Self { tx }
    }

    pub fn subscribe(&self) -> broadcast::Receiver<NotificationEvent> {
        self.tx.subscribe()
    }

    pub fn emit(&self, event: NotificationEvent) {
        let _ = self.tx.send(event);
    }
}

impl Default for NotificationHub {
    fn default() -> Self {
        Self::new()
    }
}

fn row_to_payload(row: &NotificationRow) -> NotificationPayload {
    NotificationPayload {
        id: row.id.to_string(),
        kind: row.kind.clone(),
        title: row.title.clone(),
        body: row.body.clone(),
        href: row.href.clone(),
        document_slug: row.document_slug.clone(),
        read_at: row.read_at,
        created_at: row.created_at,
    }
}

pub struct PgNotificationRepository {
    pool: PgPool,
}

impl PgNotificationRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl NotificationRepository for PgNotificationRepository {
    async fn owner_queue(&self) -> Result<OwnerQueue, AppError> {
        let queue = sqlx::query_as::<_, OwnerQueue>(
            "select \
                (select count(*) from documents \
                 where status = 'scheduled')::int8 as scheduled, \
                (select count(*) from comments \
                 where created_at >= now() - interval '7 days')::int8 as comments_this_week",
        )
        .fetch_one(&self.pool)
        .await?;
        Ok(queue)
    }

    async fn insert(
        &self,
        kind: &str,
        title: &str,
        body: &str,
        href: Option<&str>,
        document_slug: Option<&str>,
    ) -> Result<Uuid, AppError> {
        let id = Uuid::now_v7();
        sqlx::query(
            "insert into notifications (id, kind, title, body, href, document_slug) \
             values ($1, $2, $3, $4, $5, $6)",
        )
        .bind(id)
        .bind(kind)
        .bind(title)
        .bind(body)
        .bind(href)
        .bind(document_slug)
        .execute(&self.pool)
        .await?;
        Ok(id)
    }

    async fn get(&self, id: Uuid) -> Result<NotificationRow, AppError> {
        let row = sqlx::query_as::<_, NotificationRow>(
            "select id, kind, title, body, href, document_slug, read_at, created_at \
             from notifications where id = $1",
        )
        .bind(id)
        .fetch_one(&self.pool)
        .await?;
        Ok(row)
    }

    async fn list(&self, limit: i64) -> Result<Vec<NotificationRow>, AppError> {
        let rows = sqlx::query_as::<_, NotificationRow>(
            "select id, kind, title, body, href, document_slug, read_at, created_at \
             from notifications \
             order by created_at desc \
             limit $1",
        )
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn count_unread(&self) -> Result<i64, AppError> {
        let row: (i64,) =
            sqlx::query_as("select count(*) from notifications where read_at is null")
                .fetch_one(&self.pool)
                .await?;
        Ok(row.0)
    }

    async fn mark_read(&self, ids: &[Uuid]) -> Result<(), AppError> {
        if ids.is_empty() {
            return Ok(());
        }
        sqlx::query(
            "update notifications set read_at = now() where id = any($1) and read_at is null",
        )
        .bind(ids)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    async fn mark_all_read(&self) -> Result<(), AppError> {
        sqlx::query("update notifications set read_at = now() where read_at is null")
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    async fn mark_unread(&self, ids: &[Uuid]) -> Result<(), AppError> {
        if ids.is_empty() {
            return Ok(());
        }
        sqlx::query("update notifications set read_at = null where id = any($1)")
            .bind(ids)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    async fn alert_routing(&self) -> Result<OwnerAlerts, AppError> {
        let stored = sqlx::query_scalar::<_, serde_json::Value>(
            "select value from site_settings where key = $1",
        )
        .bind(OwnerAlerts::SETTINGS_KEY)
        .fetch_optional(&self.pool)
        .await?;
        Ok(stored
            .and_then(|value| match serde_json::from_value(value) {
                Ok(alerts) => Some(alerts),
                Err(err) => {
                    tracing::warn!(
                        "stored owner alert routing did not parse, using the tray: {err}"
                    );
                    None
                }
            })
            .unwrap_or_default())
    }

    async fn queue_alert_email(
        &self,
        notification_id: Uuid,
        to: &str,
        subject: &str,
        text: &str,
    ) -> Result<(), AppError> {
        let mut tx = self.pool.begin().await?;
        outbox::enqueue(
            &mut tx,
            notification_id,
            outbox::OWNER_ALERT,
            serde_json::json!({ "to": to, "subject": subject, "text": text }),
        )
        .await?;
        tx.commit().await?;
        Ok(())
    }
}

/// Inserts a notification and pushes it to connected admin clients in one call —
/// every caller that persists a notification wants both, and forgetting the
/// emit half would silently mean "saved but nobody was told".
///
/// The owner's routing (Settings → Notifications) is applied here, once, so no caller can forget it:
/// `Off` stores nothing and returns `None`, `Email` also queues a mail for the outbox worker.
pub async fn insert_notification(
    repo: &impl NotificationRepository,
    hub: &NotificationHub,
    kind: &str,
    title: &str,
    body: &str,
    href: Option<&str>,
    document_slug: Option<&str>,
) -> Result<Option<Uuid>, AppError> {
    let routing = repo.alert_routing().await?;
    let channel = routing.channel_for(kind);
    if channel == Channel::Off {
        return Ok(None);
    }
    let id = repo.insert(kind, title, body, href, document_slug).await?;
    let row = repo.get(id).await?;
    let unread = repo.count_unread().await?;
    hub.emit(NotificationEvent::New {
        item: row_to_payload(&row),
        unread,
    });
    if let (Channel::Email, Some(to)) = (channel, routing.email.as_deref()) {
        let text = alert_email_text(body, href);
        // A mail that cannot be queued must not hide the tray item that was stored.
        if let Err(err) = repo.queue_alert_email(id, to, title, &text).await {
            tracing::warn!(%id, "could not queue the notification email: {err}");
        }
    }
    Ok(Some(id))
}

fn alert_email_text(body: &str, href: Option<&str>) -> String {
    match href {
        Some(path) => format!("{body}\n\n{}{path}\n", crate::config::site_url()),
        None => format!("{body}\n"),
    }
}

pub async fn emit_refresh(
    repo: &impl NotificationRepository,
    hub: &NotificationHub,
) -> Result<(), AppError> {
    let unread = repo.count_unread().await?;
    hub.emit(NotificationEvent::Refresh { unread });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_emailed_text_links_the_page_the_tray_item_opens() {
        let text = alert_email_text("A deploy failed", Some("/admin/settings/deploy"));
        assert!(text.starts_with("A deploy failed\n\n"));
        assert!(text.trim_end().ends_with("/admin/settings/deploy"));
    }

    #[test]
    fn a_notification_with_no_page_is_just_its_body() {
        assert_eq!(alert_email_text("Done", None), "Done\n");
    }
}
