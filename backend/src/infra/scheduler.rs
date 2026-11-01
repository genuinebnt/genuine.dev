//! Background worker: publish scheduled documents whose time has come.

use sqlx::PgPool;

use crate::app::ports::{ContentRepository, DueScheduledPost};
use crate::domain::{Kind, Lifecycle, public_path_in_book};
use crate::error::AppError;
use crate::infra::cache::SharedContentRepo;
use crate::infra::notifications::{NotificationHub, insert_notification};
use crate::infra::subscribers::{PgSubscriberRepository, enqueue_new_post};

const TICK_SECS: u64 = 30;

/// Runs on an interval until the process shuts down. Takes the same
/// cache-wrapped `ContentRepository` every handler shares — this worker
/// publishes drafts via a raw SQL update (see `publish_one`), bypassing
/// `ContentRepository::upsert`, so it must invalidate the cache itself
/// rather than get it for free through a write method.
pub fn spawn_scheduled_publish_worker(
    pool: PgPool,
    content_repo: SharedContentRepo,
    hub: NotificationHub,
) {
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(std::time::Duration::from_secs(TICK_SECS));
        loop {
            interval.tick().await;
            if let Err(err) = publish_due_scheduled(&pool, &content_repo, &hub).await {
                tracing::warn!("scheduled publish tick failed: {err}");
            }
        }
    });
}

async fn publish_due_scheduled(
    pool: &PgPool,
    content_repo: &SharedContentRepo,
    hub: &NotificationHub,
) -> Result<(), AppError> {
    let due = content_repo.list_due_scheduled_posts().await?;

    for row in due {
        if let Err(err) = publish_one(pool, content_repo, hub, &row).await {
            tracing::warn!(slug = %row.slug, "scheduled publish failed: {err}");
        }
    }
    Ok(())
}

async fn publish_one(
    pool: &PgPool,
    content_repo: &SharedContentRepo,
    hub: &NotificationHub,
    draft: &DueScheduledPost,
) -> Result<(), AppError> {
    let scheduled = Lifecycle::Scheduled {
        at: draft.scheduled_at,
    };
    let Some(published) = scheduled.publish_if_due(time::OffsetDateTime::now_utc()) else {
        return Ok(());
    };
    // Matching on the stored time too means a reschedule that lands between
    // the due query and this update leaves the document scheduled.
    let updated = sqlx::query(
        "update documents set \
           status = 'published', published_at = $3, scheduled_at = null, updated_at = now() \
         where slug = $1 and status = 'scheduled' and scheduled_at = $2",
    )
    .bind(&draft.slug)
    .bind(draft.scheduled_at)
    .bind(published.published_at())
    .execute(pool)
    .await?;

    if updated.rows_affected() == 0 {
        return Ok(());
    }
    // This update went straight to SQL rather than through
    // `ContentRepository::upsert`, so the cache doesn't get invalidated for
    // free — without this, a scheduled post could stay missing from the
    // public listing/detail cache for up to its TTL after publishing.
    content_repo.invalidate_all().await;

    // A kind this build doesn't know still gets a link the owner can follow.
    let href = Kind::parse(&draft.kind)
        .and_then(|kind| public_path_in_book(kind, &draft.slug, draft.wiki_book.as_deref()))
        .unwrap_or_else(|| format!("/admin/edit/{}", draft.slug));
    let notification_repo =
        crate::infra::notifications::PgNotificationRepository::new(pool.clone());
    insert_notification(
        &notification_repo,
        hub,
        "scheduled_published",
        "Published on schedule",
        &draft.title,
        Some(&href),
        Some(&draft.slug),
    )
    .await?;

    if Kind::parse(&draft.kind) == Some(Kind::Post) {
        let subscriber_repo = PgSubscriberRepository::new(pool.clone());
        enqueue_new_post(pool, &subscriber_repo, &draft.title, &draft.slug).await;
    }

    tracing::info!(slug = %draft.slug, "scheduled document published");
    Ok(())
}
