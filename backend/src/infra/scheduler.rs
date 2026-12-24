//! Background worker: publish scheduled documents whose time has come.

use sqlx::PgPool;
use time::OffsetDateTime;

use crate::app::ports::{ContentRepository, DueScheduledPost};
use crate::domain::{Kind, Lifecycle, public_path_in_book};
use crate::error::AppError;
use crate::infra::cache::SharedContentRepo;
use crate::infra::jobs::JobOutcome;
use crate::infra::notifications::{NotificationHub, insert_notification};
use crate::infra::reviews::PgReviewLinks;

/// A few ticks of slack: only a slot missed by longer than this means the worker was down.
const LATE_AFTER: time::Duration = time::Duration::minutes(5);
/// How far ahead the owner is warned that a review link is about to close.
const REVIEW_EXPIRY_WARNING: time::Duration = time::Duration::hours(24);

/// How often the clock below looks; each thing it asks about decides whether it is due.
const CLOCK_EVERY: std::time::Duration = std::time::Duration::from_secs(30);

/// The clock of what keeps its own schedule: the newsletter digest, the owner's digest and the notices that a review link
/// is about to close and that AI is close to its monthly cap.
pub fn spawn_clock(pool: PgPool, hub: NotificationHub) {
    tokio::spawn(async move {
        loop {
            send_what_is_due(&pool, &hub).await;
            tokio::time::sleep(CLOCK_EVERY).await;
        }
    });
}

async fn send_what_is_due(pool: &PgPool, hub: &NotificationHub) {
    if let Err(err) = remind_expiring_review_links(pool, hub).await {
        tracing::warn!("review link reminder tick failed: {err}");
    }
    if let Err(err) = crate::infra::notifications::wake_snoozed(pool, hub).await {
        tracing::warn!("snoozed notifications tick failed: {err}");
    }
    if let Err(err) = crate::infra::ai_usage::notices::tell_spending(pool, hub).await {
        tracing::warn!("AI spending tick failed: {err}");
    }
    let now = OffsetDateTime::now_utc();
    if let Err(err) = crate::infra::digest::send_due(pool, now).await {
        tracing::warn!("newsletter digest tick failed: {err}");
    }
    if let Err(err) = crate::infra::notifications::send_owner_digest(pool, now).await {
        tracing::warn!("owner digest tick failed: {err}");
    }
}

/// Publishes the drafts whose time has come. Takes the same cache-wrapped `ContentRepository` every handler shares: this
/// publishes with a raw SQL update (see `publish_one`), bypassing `ContentRepository::upsert`, so it must invalidate the
/// cache itself rather than get it for free through a write method.
pub async fn publish_due(
    pool: &PgPool,
    content_repo: &SharedContentRepo,
    hub: &NotificationHub,
) -> JobOutcome {
    let mut failed = Vec::new();
    for row in content_repo.list_due_scheduled_posts().await? {
        if let Err(err) = publish_one(pool, content_repo, hub, &row).await {
            failed.push(format!("{}: {}", row.slug, err.reason()));
        }
    }
    if !failed.is_empty() {
        return Err(AppError::Validation(failed.join("; ")));
    }
    let waiting: i64 =
        sqlx::query_scalar("select count(*) from documents where status = 'scheduled'")
            .fetch_one(pool)
            .await?;
    Ok(match waiting {
        0 => "nothing scheduled".to_owned(),
        _ => format!("{waiting} waiting"),
    })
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
    let now = OffsetDateTime::now_utc();
    let Some(published) = scheduled.publish_if_due(now) else {
        return Ok(());
    };
    // Matching on the stored time too means a reschedule that lands between
    // the due query and this update leaves the document scheduled.
    let mut tx = pool.begin().await?;
    let updated: Option<uuid::Uuid> = sqlx::query_scalar(
        "update documents set \
           status = 'published', published_at = $3, scheduled_at = null, updated_at = now() \
         where slug = $1 and status = 'scheduled' and scheduled_at = $2 returning id",
    )
    .bind(&draft.slug)
    .bind(draft.scheduled_at)
    .bind(published.published_at())
    .fetch_optional(&mut *tx)
    .await?;

    let Some(id) = updated else {
        return Ok(());
    };
    crate::infra::events::append(
        &mut *tx,
        crate::infra::agent::workflows::POST_PUBLISHED,
        Some(id),
        serde_json::json!({ "slug": draft.slug, "title": draft.title, "kind": draft.kind }),
    )
    .await?;
    tx.commit().await?;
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
    let (kind, headline) = match missed_by(draft.scheduled_at, now) {
        Some(late) => (
            "scheduled_published_late",
            format!(
                "Published {} late: the server missed its slot",
                describe(late)
            ),
        ),
        None => ("scheduled_published", "Published on schedule".to_owned()),
    };
    insert_notification(
        &notification_repo,
        hub,
        kind,
        &headline,
        &draft.title,
        Some(&href),
        Some(&draft.slug),
    )
    .await?;

    if Kind::parse(&draft.kind) == Some(Kind::Post) && draft.emails_subscribers {
        crate::infra::newsletter::enqueue_new_post(pool, &draft.slug).await;
    }

    tracing::info!(slug = %draft.slug, "scheduled document published");
    Ok(())
}

/// How far past its slot a document went out, or `None` when it was on time.
fn missed_by(scheduled_at: OffsetDateTime, published_at: OffsetDateTime) -> Option<time::Duration> {
    let late = published_at - scheduled_at;
    (late > LATE_AFTER).then_some(late)
}

fn describe(late: time::Duration) -> String {
    match (late.whole_days(), late.whole_hours(), late.whole_minutes()) {
        (days @ 1.., _, _) => format!("{days} d"),
        (_, hours @ 1.., _) => format!("{hours} h"),
        (_, _, minutes) => format!("{minutes} min"),
    }
}

/// Tells the owner once per link that it closes soon, so a reviewer is not locked out
/// mid-read without warning.
async fn remind_expiring_review_links(
    pool: &PgPool,
    hub: &NotificationHub,
) -> Result<(), AppError> {
    let expiring = PgReviewLinks::new(pool.clone())
        .claim_expiring(OffsetDateTime::now_utc(), REVIEW_EXPIRY_WARNING)
        .await?;
    let notification_repo =
        crate::infra::notifications::PgNotificationRepository::new(pool.clone());
    for link in expiring {
        let href = format!("/admin/tools?doc={}", link.document_slug);
        insert_notification(
            &notification_repo,
            hub,
            "review_link_expiring",
            "A review link closes within a day",
            &link.document_title,
            Some(&href),
            Some(&link.document_slug),
        )
        .await?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(minute: i64) -> OffsetDateTime {
        OffsetDateTime::UNIX_EPOCH + time::Duration::minutes(minute)
    }

    #[test]
    fn a_publish_within_a_few_ticks_of_its_slot_is_not_late() {
        assert_eq!(missed_by(at(0), at(1)), None);
        assert_eq!(missed_by(at(0), at(5)), None);
    }

    #[test]
    fn a_publish_after_downtime_reports_how_late_it_was() {
        assert_eq!(missed_by(at(0), at(90)), Some(time::Duration::minutes(90)));
    }

    #[test]
    fn lateness_is_described_in_the_largest_whole_unit() {
        assert_eq!(describe(time::Duration::minutes(42)), "42 min");
        assert_eq!(describe(time::Duration::minutes(150)), "2 h");
        assert_eq!(describe(time::Duration::hours(50)), "2 d");
    }
}
