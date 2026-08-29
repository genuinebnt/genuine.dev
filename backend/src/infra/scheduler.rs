//! Background worker: publish drafts whose `metadata.scheduled_for` is due.

use sqlx::PgPool;

use crate::app::ports::{ContentRepository, DueScheduledPost};
use crate::domain::Kind;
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
    let updated = sqlx::query(
        "update documents set \
           status = 'published', \
           published_at = coalesce(published_at, now()), \
           metadata = metadata - 'scheduled_for', \
           updated_at = now() \
         where slug = $1 and status = 'draft'",
    )
    .bind(&draft.slug)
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

    let href = public_href(&draft.kind, &draft.slug, draft.wiki_book.as_deref());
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

fn public_href(kind: &str, slug: &str, wiki_book: Option<&str>) -> String {
    match Kind::parse(kind) {
        Some(Kind::Post) => format!("/blog/{slug}"),
        Some(Kind::Project) => format!("/projects/{slug}"),
        Some(Kind::Page) => match slug {
            "about" => "/about".to_owned(),
            "now" => "/now".to_owned(),
            "uses" => "/uses".to_owned(),
            _ => format!("/{slug}"),
        },
        Some(Kind::Wiki) => format!("/wiki/{}/{slug}", wiki_book.unwrap_or(slug)),
        None => format!("/admin/edit/{slug}"),
    }
}

#[cfg(test)]
mod tests {
    use super::public_href;

    #[test]
    fn public_href_by_kind() {
        assert_eq!(public_href("post", "hello", None), "/blog/hello");
        assert_eq!(public_href("project", "notiq", None), "/projects/notiq");
        assert_eq!(public_href("page", "about", None), "/about");
        assert_eq!(public_href("page", "now", None), "/now");
    }

    #[test]
    fn public_href_wiki_uses_book_slug() {
        assert_eq!(
            public_href("wiki", "sqli-basics", Some("hacktricks-notes")),
            "/wiki/hacktricks-notes/sqli-basics"
        );
    }
}
