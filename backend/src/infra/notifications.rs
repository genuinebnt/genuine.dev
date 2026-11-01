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
use crate::error::AppError;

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
}

/// Inserts a notification and pushes it to connected admin clients in one call —
/// every caller that persists a notification wants both, and forgetting the
/// emit half would silently mean "saved but nobody was told".
pub async fn insert_notification(
    repo: &impl NotificationRepository,
    hub: &NotificationHub,
    kind: &str,
    title: &str,
    body: &str,
    href: Option<&str>,
    document_slug: Option<&str>,
) -> Result<Uuid, AppError> {
    let id = repo.insert(kind, title, body, href, document_slug).await?;
    let row = repo.get(id).await?;
    let unread = repo.count_unread().await?;
    hub.emit(NotificationEvent::New {
        item: row_to_payload(&row),
        unread,
    });
    Ok(id)
}

pub async fn emit_refresh(
    repo: &impl NotificationRepository,
    hub: &NotificationHub,
) -> Result<(), AppError> {
    let unread = repo.count_unread().await?;
    hub.emit(NotificationEvent::Refresh { unread });
    Ok(())
}
