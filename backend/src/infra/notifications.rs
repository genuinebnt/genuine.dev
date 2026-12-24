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

use crate::app::ports::{ChangeNote, NextScheduled, NotificationRepository, NotificationRow};
use crate::domain::DigestCadence;
use crate::domain::owner_alerts::{Channel, OwnerAlerts};
use crate::error::AppError;
use crate::infra::outbox;

const HUB_CAPACITY: usize = 64;

/// The most unread notifications one read of the list returns; the bell counts from these.
const UNREAD_CEILING: i64 = 200;

/// A notification with the words of what it is about.
macro_rules! select_rows {
    () => {
        "select n.id, n.kind, n.title, n.body, nullif(n.href, '/admin/comments') as href, n.document_slug, n.subject_id, \
                left(g.body, 600) as quote, n.read_at, n.resolved_at, n.created_at \
         from notifications n \
         left join guestbook_notes g on n.kind = 'guestbook_note' and g.id = n.subject_id "
    };
}

/// An unread notification the owner has not put off until later.
macro_rules! waiting {
    () => {
        "n.read_at is null and (n.snoozed_until is null or n.snoozed_until <= now())"
    };
}

/// One rule per kind that can be dealt with somewhere else. A kind with no rule stays until the owner dismisses it.
const SETTLE: &str = "\
    update notifications n set read_at = coalesce(n.read_at, now()), resolved_at = now() \
    where n.resolved_at is null and ( \
        (n.kind = 'comment' and n.subject_id is not null) \
        or (n.kind = 'guestbook_note' and n.subject_id is not null \
            and not exists (select 1 from guestbook_notes g where g.id = n.subject_id and g.approved_at is null)) \
        or (n.kind = 'review_comment' and n.document_slug is not null \
            and not exists (select 1 from review_comments rc \
                            join review_links l on l.id = rc.link_id \
                            join documents d on d.id = l.document_id \
                            where d.slug = n.document_slug and rc.resolved_at is null and not rc.from_owner)) \
        or (n.kind = 'deploy_failed' \
            and exists (select 1 from deploys d where d.ok and d.finished_at > n.created_at)) \
        or (n.kind = 'site_down' \
            and not exists (select 1 from incidents i where i.automatic and i.ended_at is null)) \
        or (n.kind = 'backup_failed' \
            and exists (select 1 from backup_runs b where b.ok and b.finished_at > n.created_at)) \
        or (n.kind = 'backup_restore_failed' \
            and exists (select 1 from backup_runs b where b.restore_ok and b.restore_checked_at > n.created_at)) \
        or (n.kind = 'backup' and n.title = 'Content backup failed' \
            and exists (select 1 from content_backup_runs r where r.ok and r.finished_at > n.created_at)) \
        or (n.kind = 'restore_drill_failed' \
            and exists (select 1 from restore_drills r where r.ok and r.finished_at > n.created_at)) \
        or (n.kind in ('reindex_failed', 'reembed_failed') \
            and exists (select 1 from notifications later \
                        where later.kind = 'reindex_complete' and later.title = 'Reindex finished' \
                          and later.created_at > n.created_at)) \
        or (n.kind = 'reembed_failed' \
            and exists (select 1 from documents d join document_embeddings e on e.document_id = d.id \
                        where d.slug = n.document_slug and e.created_at > n.created_at)) \
        or (n.kind = 'workflow_prepared' \
            and exists (select 1 from documents d \
                        where d.slug = n.document_slug and d.status in ('published', 'scheduled') \
                          and d.updated_at > n.created_at)) \
        or (n.kind = 'agent_readers_failed' \
            and exists (select 1 from agent_runs r where r.audience = 'guest' and r.state = 'finished' \
                          and r.ended_at > n.created_at)) \
        or (n.kind = 'agent_waiting' \
            and not exists (select 1 from agent_proposals p where p.state = 'pending') \
            and not exists (select 1 from agent_runs r where r.state = 'running' and r.audience = 'admin')) \
    )";

/// JSON payload pushed to admin WebSocket clients.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum NotificationEvent {
    New {
        item: Box<NotificationPayload>,
        unread: i64,
    },
    Refresh {
        unread: i64,
    },
    /// The assistant changed something, or a change of its was taken back: an open page that shows it reads it again.
    Changed {
        tool: String,
        /// What the journal calls the thing changed (`series`, `post`, `idea`, …).
        kind: String,
        /// Its slug or id.
        id: String,
    },
    /// Some events may have been missed: a page reads everything it shows again.
    Resync,
}

#[derive(Debug, Clone, Serialize)]
pub struct NotificationPayload {
    pub id: String,
    pub kind: String,
    pub title: String,
    pub body: String,
    pub href: Option<String>,
    pub document_slug: Option<String>,
    pub subject_id: Option<String>,
    pub quote: Option<String>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub read_at: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub resolved_at: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
}

impl From<NotificationRow> for NotificationPayload {
    fn from(row: NotificationRow) -> Self {
        Self {
            id: row.id.to_string(),
            kind: row.kind,
            title: row.title,
            body: row.body,
            href: row.href,
            document_slug: row.document_slug,
            subject_id: row.subject_id.map(|id| id.to_string()),
            quote: row.quote,
            read_at: row.read_at,
            resolved_at: row.resolved_at,
            created_at: row.created_at,
        }
    }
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

pub struct PgNotificationRepository {
    pool: PgPool,
}

impl PgNotificationRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl NotificationRepository for PgNotificationRepository {
    async fn next_scheduled(&self) -> Result<Option<NextScheduled>, AppError> {
        Ok(sqlx::query_as::<_, NextScheduled>(
            "select slug, title, scheduled_at from documents \
             where status = 'scheduled' and scheduled_at > now() order by scheduled_at limit 1",
        )
        .fetch_optional(&self.pool)
        .await?)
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

    async fn set_subject(&self, id: Uuid, subject: Uuid) -> Result<(), AppError> {
        sqlx::query("update notifications set subject_id = $2 where id = $1")
            .bind(id)
            .bind(subject)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    async fn get(&self, id: Uuid) -> Result<NotificationRow, AppError> {
        Ok(
            sqlx::query_as::<_, NotificationRow>(concat!(select_rows!(), "where n.id = $1"))
                .bind(id)
                .fetch_one(&self.pool)
                .await?,
        )
    }

    async fn list(&self, read_limit: i64) -> Result<Vec<NotificationRow>, AppError> {
        Ok(sqlx::query_as::<_, NotificationRow>(concat!(
            "(",
            select_rows!(),
            "where ",
            waiting!(),
            " order by n.created_at desc limit $1) union all (",
            select_rows!(),
            "where n.read_at is not null order by n.created_at desc limit $2) \
             order by created_at desc"
        ))
        .bind(UNREAD_CEILING)
        .bind(read_limit)
        .fetch_all(&self.pool)
        .await?)
    }

    async fn history(
        &self,
        before: Option<Uuid>,
        limit: i64,
    ) -> Result<Vec<NotificationRow>, AppError> {
        Ok(sqlx::query_as::<_, NotificationRow>(concat!(
            select_rows!(),
            "where n.read_at is not null and ($1::uuid is null or (n.created_at, n.id) < \
             (select created_at, id from notifications where id = $1)) \
             order by n.created_at desc, n.id desc limit $2"
        ))
        .bind(before)
        .bind(limit)
        .fetch_all(&self.pool)
        .await?)
    }

    async fn settle(&self) -> Result<(), AppError> {
        sqlx::query(SETTLE).execute(&self.pool).await?;
        Ok(())
    }

    async fn count_unread(&self) -> Result<i64, AppError> {
        let row: (i64,) = sqlx::query_as(concat!(
            "select count(*) from notifications n where ",
            waiting!()
        ))
        .fetch_one(&self.pool)
        .await?;
        Ok(row.0)
    }

    async fn mark_read(&self, ids: &[Uuid], note: Option<&ChangeNote>) -> Result<(), AppError> {
        let mut tx = self.pool.begin().await?;
        sqlx::query(
            "update notifications set read_at = now() where id = any($1) and read_at is null",
        )
        .bind(ids)
        .execute(&mut *tx)
        .await?;
        crate::infra::agent::journal::commit_noted(tx, note).await
    }

    async fn mark_all_read(&self) -> Result<(), AppError> {
        sqlx::query(concat!(
            "update notifications n set read_at = now() where ",
            waiting!()
        ))
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    async fn mark_unread(&self, ids: &[Uuid], note: Option<&ChangeNote>) -> Result<(), AppError> {
        let mut tx = self.pool.begin().await?;
        // Something dealt with elsewhere stays dealt with, whatever is undone here.
        sqlx::query(
            "update notifications set read_at = null where id = any($1) and resolved_at is null",
        )
        .bind(ids)
        .execute(&mut *tx)
        .await?;
        crate::infra::agent::journal::commit_noted(tx, note).await
    }

    async fn snooze(&self, ids: &[Uuid], until: Option<OffsetDateTime>) -> Result<(), AppError> {
        sqlx::query("update notifications set snoozed_until = $2 where id = any($1)")
            .bind(ids)
            .bind(until)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    async fn wake_snoozed(&self) -> Result<bool, AppError> {
        let woken = sqlx::query(
            "update notifications set snoozed_until = null where snoozed_until <= now()",
        )
        .execute(&self.pool)
        .await?
        .rows_affected();
        Ok(woken > 0)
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

    async fn hold_for_digest(&self, notification_id: Uuid) -> Result<(), AppError> {
        sqlx::query("update notifications set digest_pending = true where id = $1")
            .bind(notification_id)
            .execute(&self.pool)
            .await?;
        Ok(())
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
    deliver(repo, hub, None, kind, title, body, href, document_slug).await
}

/// Shows the owner again what they put off until now. The list does so by itself on its next read; this tells an open page.
pub async fn wake_snoozed(pool: &PgPool, hub: &NotificationHub) -> Result<(), AppError> {
    let repo = PgNotificationRepository::new(pool.clone());
    if repo.wake_snoozed().await? {
        emit_refresh(&repo, hub).await?;
    }
    Ok(())
}

/// [`insert_notification`] for one thing the bell can act on: a comment or guestbook note, which it quotes and lets the owner
/// answer, or the conversation a routine's notice came from, which it opens.
#[allow(clippy::too_many_arguments)]
pub async fn insert_notification_about(
    repo: &impl NotificationRepository,
    hub: &NotificationHub,
    subject: Uuid,
    kind: &str,
    title: &str,
    body: &str,
    href: Option<&str>,
    document_slug: Option<&str>,
) -> Result<Option<Uuid>, AppError> {
    deliver(
        repo,
        hub,
        Some(subject),
        kind,
        title,
        body,
        href,
        document_slug,
    )
    .await
}

#[allow(clippy::too_many_arguments)]
async fn deliver(
    repo: &impl NotificationRepository,
    hub: &NotificationHub,
    subject: Option<Uuid>,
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
    if let Some(subject) = subject {
        repo.set_subject(id, subject).await?;
    }
    let row = repo.get(id).await?;
    let unread = repo.count_unread().await?;
    hub.emit(NotificationEvent::New {
        item: Box::new(row.into()),
        unread,
    });
    if channel == Channel::Digest
        && let Err(err) = repo.hold_for_digest(id).await
    {
        tracing::warn!(%id, "could not hold the notification for the digest: {err}");
    }
    if let (Channel::Email, Some(to)) = (channel, routing.email.as_deref()) {
        let text = alert_email_text(body, href);
        // A mail that cannot be queued must not hide the tray item that was stored.
        if let Err(err) = repo.queue_alert_email(id, to, title, &text).await {
            tracing::warn!(%id, "could not queue the notification email: {err}");
        }
    }
    Ok(Some(id))
}

/// Call after the owner deals with something a notification points at, so the bell drops it at once and not at its next
/// read. A failure only delays that, so it never fails the request that did the work.
pub async fn settle_and_refresh(pool: PgPool, hub: &NotificationHub) {
    let repo = PgNotificationRepository::new(pool);
    let settled = async {
        repo.settle().await?;
        emit_refresh(&repo, hub).await
    };
    if let Err(err) = settled.await {
        tracing::warn!("could not update the notifications: {err}");
    }
}

/// What the weekly digest says, from the notifications collected since the last one; `None` when there are none.
fn digest_email(site_url: &str, held: &[HeldNotification]) -> Option<(String, String)> {
    if held.is_empty() {
        return None;
    }
    let subject = format!(
        "Your week: {} {}",
        held.len(),
        if held.len() == 1 { "thing" } else { "things" }
    );
    let mut text = String::new();
    for note in held {
        text.push_str(&format!("- {}: {}\n", note.title, digest_line(&note.body)));
        if let Some(path) = &note.href {
            text.push_str(&format!("  {site_url}{path}\n"));
        }
    }
    Some((subject, text))
}

/// The longest a body runs in the digest, which is a list: the linked page has the rest.
const DIGEST_LINE_CHARS: usize = 200;

/// A body as one plain line. An assistant's answer is Markdown and pages long, so only its opening paragraph is kept.
fn digest_line(body: &str) -> String {
    let prose = render::claims::plain_text(body);
    let line = [prose.as_str(), body]
        .into_iter()
        .find_map(|text| text.lines().find(|line| !line.trim().is_empty()))
        .unwrap_or_default();
    match line.char_indices().nth(DIGEST_LINE_CHARS) {
        Some((end, _)) => format!("{}…", line[..end].trim_end()),
        None => line.to_owned(),
    }
}

#[derive(sqlx::FromRow)]
struct HeldNotification {
    title: String,
    body: String,
    href: Option<String>,
}

/// Mails the owner what was routed to the weekly digest, once the Monday slot has passed. Claiming the rows is what
/// makes a repeated tick harmless: the next one finds nothing held. A notification raised after the slot waits for the
/// next one.
pub async fn send_owner_digest(pool: &PgPool, now: OffsetDateTime) -> Result<(), AppError> {
    let slot = DigestCadence::Weekly.latest_slot(now);
    let mut tx = pool.begin().await?;
    let held: Vec<HeldNotification> = sqlx::query_as(
        "update notifications set digest_pending = false \
         where digest_pending and created_at < $1 \
         returning title, body, href",
    )
    .bind(slot)
    .fetch_all(&mut *tx)
    .await?;
    let routing = PgNotificationRepository::new(pool.clone())
        .alert_routing()
        .await?;
    if let (Some((subject, text)), Some(to)) = (
        digest_email(&crate::config::site_url(), &held),
        routing.email.as_deref(),
    ) {
        outbox::enqueue(
            &mut tx,
            Uuid::now_v7(),
            outbox::OWNER_ALERT,
            serde_json::json!({ "to": to, "subject": subject, "text": text }),
        )
        .await?;
    }
    tx.commit().await?;
    Ok(())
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
    fn the_digest_lists_what_was_held_with_its_links_and_is_silent_when_nothing_was() {
        assert_eq!(digest_email("https://x.dev", &[]), None);
        let held = [
            HeldNotification {
                title: "A new subscriber confirmed".to_owned(),
                body: "Someone confirmed".to_owned(),
                href: Some("/admin/settings/newsletter".to_owned()),
            },
            HeldNotification {
                title: "A deploy failed".to_owned(),
                body: "Build 3f9c1a".to_owned(),
                href: None,
            },
        ];
        let (subject, text) = digest_email("https://x.dev", &held).unwrap();
        assert_eq!(subject, "Your week: 2 things");
        assert!(text.contains("- A new subscriber confirmed: Someone confirmed\n  https://x.dev/admin/settings/newsletter\n"));
        assert!(text.contains("- A deploy failed: Build 3f9c1a\n"));
    }

    #[test]
    fn the_digest_keeps_only_the_opening_words_of_a_long_answer() {
        let answer = format!(
            "Here are **three** series.\n\n### Series 1\n\n{}",
            "word ".repeat(100)
        );
        assert_eq!(digest_line(&answer), "Here are three series.");
        assert_eq!(
            digest_line(&"a".repeat(300)).chars().count(),
            DIGEST_LINE_CHARS + 1
        );
    }

    #[test]
    fn a_notification_with_no_page_is_just_its_body() {
        assert_eq!(alert_email_text("Done", None), "Done\n");
    }
}
