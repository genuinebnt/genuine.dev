//! Tells the owner, once each, that the month's spending is close to the cap and that it has reached it (docs/AGENT-PLAN.md
//! §71.4), so AI does not go quiet without a word.

use sqlx::PgPool;

use super::{load_features, month_spend};
use crate::domain::SpendMark;
use crate::error::AppError;
use crate::infra::notifications::{
    NotificationHub, PgNotificationRepository, emit_refresh, insert_notification,
};

/// The month's spending has passed four fifths of the cap.
pub const NEAR_KIND: &str = "ai_budget_near";
/// The month's spending has reached the cap, so AI is paused.
pub const REACHED_KIND: &str = "ai_budget_reached";

const SETTINGS_HREF: &str = "/admin/settings/ai";

fn kind_of(mark: SpendMark) -> &'static str {
    match mark {
        SpendMark::Near => NEAR_KIND,
        SpendMark::Reached => REACHED_KIND,
    }
}

/// Looks at the month so far and tells the owner about a mark it passed. A mark no longer passed (a new month, a higher cap)
/// is dealt with, so passing it again is told again.
pub async fn tell_spending(pool: &PgPool, hub: &NotificationHub) -> Result<(), AppError> {
    let features = load_features(pool).await;
    let spent = month_spend(pool).await?;
    let mark = features.spend_mark(spent);
    let repo = PgNotificationRepository::new(pool.clone());
    let settled = sqlx::query(
        "update notifications set read_at = coalesce(read_at, now()), resolved_at = now()
         where kind in ($1, $2) and resolved_at is null and kind is distinct from $3",
    )
    .bind(NEAR_KIND)
    .bind(REACHED_KIND)
    .bind(mark.map(kind_of))
    .execute(pool)
    .await?;
    if settled.rows_affected() > 0 {
        emit_refresh(&repo, hub).await?;
    }
    let Some(mark) = mark else {
        return Ok(());
    };
    let told: bool = sqlx::query_scalar(
        "select exists (select 1 from notifications where kind = $1 and resolved_at is null)",
    )
    .bind(kind_of(mark))
    .fetch_one(pool)
    .await?;
    if told {
        return Ok(());
    }
    let cap = f64::from(features.monthly_cap_cents) / 100.0;
    let (title, body) = match mark {
        SpendMark::Near => (
            "AI has used most of this month's budget",
            format!("${spent:.2} of ${cap:.2} is spent. AI pauses when it is all used."),
        ),
        SpendMark::Reached => (
            "AI is paused: this month's budget is used up",
            format!("${spent:.2} of ${cap:.2} is spent. Raise the cap, or it goes on next month."),
        ),
    };
    let href = Some(SETTINGS_HREF);
    insert_notification(&repo, hub, kind_of(mark), title, &body, href, None).await?;
    Ok(())
}
