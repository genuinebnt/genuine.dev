//! What the jobs that run by themselves may send. The owner can hold them until the key's next day, so what is left of a free
//! key goes to answers, and can have the glossary read pages on Mondays only.

use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;

use super::{admit, limits, load_features};
use crate::app::ports::SiteSettingsRepository;
use crate::domain::AiFeature;
use crate::error::AppError;
use crate::infra::ai;
use crate::infra::insights::owner_clock;
use crate::infra::repo::PgSiteSettingsRepository;

const HOLD_KEY: &str = "ai_background_hold";
const MONDAY: u8 = 1;

#[derive(Serialize, Deserialize)]
struct Hold {
    #[serde(with = "time::serde::rfc3339")]
    until: OffsetDateTime,
}

/// When the hold ends; `None` when nothing is held.
pub async fn held_until(pool: &PgPool) -> Result<Option<OffsetDateTime>, AppError> {
    Ok(PgSiteSettingsRepository::new(pool.clone())
        .get(HOLD_KEY)
        .await?
        .and_then(|value| serde_json::from_value::<Hold>(value).ok())
        .map(|hold| hold.until)
        .filter(|until| *until > OffsetDateTime::now_utc()))
}

/// Holds the background jobs until the key's next day, or lets them go on. Returns when the hold ends.
pub async fn hold(pool: &PgPool, held: bool) -> Result<Option<OffsetDateTime>, AppError> {
    let now = OffsetDateTime::now_utc();
    let until = if held {
        limits::key_day(ai::load_settings(pool).await?.provider, now).ends
    } else {
        now
    };
    let value = serde_json::to_value(Hold { until })
        .map_err(|_| AppError::Validation("the hold could not be stored".to_owned()))?;
    PgSiteSettingsRepository::new(pool.clone())
        .put(HOLD_KEY, &value)
        .await?;
    Ok(held.then_some(until))
}

/// [`admit`] for a job nobody asked for just now: it also waits out a hold and, for the glossary, for the day it runs on.
pub async fn admit_by_itself(pool: &PgPool, feature: AiFeature) -> Result<(), AppError> {
    admit(pool, feature).await?;
    if held_until(pool).await?.is_some() {
        return Err(AppError::AiPaused(
            "background work waits for the key's next day".to_owned(),
        ));
    }
    if feature == AiFeature::Glossary && load_features(pool).await.glossary_weekly {
        let today = owner_clock::load(pool)
            .await?
            .wall(OffsetDateTime::now_utc());
        if today.weekday() != MONDAY {
            return Err(AppError::AiPaused(
                "the glossary reads pages on Mondays".to_owned(),
            ));
        }
    }
    Ok(())
}
