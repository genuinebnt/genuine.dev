//! The AuthorTools writing-goals card: the goal itself (a setting) and how the record
//! measures up to it.

use axum::Json;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use serde::Serialize;
use sqlx::PgPool;
use time::{Duration, OffsetDateTime, Weekday};

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, Noted};
use crate::app::ports::{AnalyticsRepository, SiteSettingsRepository, ViewFilter};
use crate::domain::{
    WEEKS_SHOWN, WeekMark, WritingGoal, best_slots, next_on, published_this_month, streak_months,
    weekly_marks,
};
use crate::infra::analytics_repo::PgAnalyticsRepository;
use crate::infra::cache::SharedSiteSettingsRepo;
use crate::infra::writing::PgWritingRecord;

const KEY: &str = WritingGoal::SETTINGS_KEY;

pub async fn get_goal(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<WritingGoal>, ApiError> {
    Ok(Json(load_goal(&settings).await?))
}

async fn load_goal(settings: &SharedSiteSettingsRepo) -> Result<WritingGoal, ApiError> {
    let Some(value) = settings.get(KEY).await? else {
        return Ok(WritingGoal::default());
    };
    Ok(serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!("stored {KEY} did not match WritingGoal shape, using default: {err}");
        WritingGoal::default()
    }))
}

pub async fn put_goal(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
    headers: HeaderMap,
    Json(Noted {
        body: goal,
        journal,
    }): Json<Noted<WritingGoal>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    goal.validate()?;
    let value = serde_json::to_value(goal)
        .map_err(|_| ApiError::BadRequest("could not encode the writing goal".to_owned()))?;
    settings.put_noted(KEY, &value, note.as_ref()).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Serialize)]
pub struct WritingStats {
    posts_per_month: u8,
    published_this_month: usize,
    streak_months: u32,
    words_30d: i64,
    /// The next day on the Calendar's best weekday, absent until readers give one.
    next_slot: Option<NextSlot>,
    weeks: Vec<WeekMark>,
}

#[derive(Serialize)]
pub struct NextSlot {
    /// `YYYY-MM-DD`, UTC.
    date: String,
    hour: u8,
}

/// The streak can run back further than the strip, so the record is read for longer.
const STREAK_LOOKBACK_DAYS: i64 = 3 * 365;

pub async fn stats(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<WritingStats>, ApiError> {
    let goal = load_goal(&settings).await?;
    let now = OffsetDateTime::now_utc();
    let today = now.date();
    let record = PgWritingRecord::new(pool.clone());
    let (published, drafted, words_30d, next_slot) = tokio::try_join!(
        async {
            Ok(record
                .published_days(now - Duration::days(STREAK_LOOKBACK_DAYS))
                .await?)
        },
        async {
            Ok(record
                .drafted_days(now - Duration::weeks(WEEKS_SHOWN as i64))
                .await?)
        },
        async { Ok(record.words_published(now - Duration::days(30)).await?) },
        next_slot(pool, now),
    )?;
    Ok(Json(WritingStats {
        posts_per_month: goal.posts_per_month,
        published_this_month: published_this_month(today, &published),
        streak_months: streak_months(today, goal, &published),
        words_30d,
        next_slot,
        weeks: weekly_marks(today, &published, &drafted),
    }))
}

/// The Calendar's top slot, moved onto the next date it falls on.
async fn next_slot(pool: PgPool, now: OffsetDateTime) -> Result<Option<NextSlot>, ApiError> {
    let window = ViewFilter {
        start: now - Duration::days(90),
        end: now,
        paths: None,
    };
    let histogram = PgAnalyticsRepository::new(pool)
        .reading_hours(&window, "UTC")
        .await?;
    let Some(best) = best_slots(&histogram, 1).into_iter().next() else {
        return Ok(None);
    };
    let Some(weekday) = iso_weekday(best.weekday) else {
        return Ok(None);
    };
    Ok(Some(NextSlot {
        date: next_on(now.date(), weekday).to_string(),
        hour: best.hour,
    }))
}

fn iso_weekday(number: u8) -> Option<Weekday> {
    (1..=7).contains(&number).then(|| {
        let mut day = Weekday::Monday;
        for _ in 1..number {
            day = day.next();
        }
        day
    })
}
