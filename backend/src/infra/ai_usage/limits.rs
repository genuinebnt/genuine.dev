//! The limits of the provider's key, stored under [`AiKeyLimits::SETTINGS_KEY`]: read for the meters in Analytics → AI, set in
//! Settings → AI, and corrected by the provider's own refusals.

use jiff::tz::TimeZone;
use jiff::{Timestamp, ToSpan};
use sqlx::PgPool;
use time::OffsetDateTime;

use crate::app::ports::SiteSettingsRepository;
use crate::domain::{AiKeyLimits, AiProviderKind, KeyLimits};
use crate::error::AppError;
use crate::infra::repo::PgSiteSettingsRepository;

/// The day a key's daily limit counts over.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct KeyDay {
    pub started: OffsetDateTime,
    pub ends: OffsetDateTime,
}

/// The day of `provider`'s keys that `now` falls in. Google starts a new one at midnight in California; the others name no
/// zone, so theirs is taken as UTC.
pub fn key_day(provider: AiProviderKind, now: OffsetDateTime) -> KeyDay {
    let zone = match provider {
        AiProviderKind::Gemini => TimeZone::get("America/Los_Angeles").unwrap_or(TimeZone::UTC),
        AiProviderKind::Anthropic
        | AiProviderKind::OpenAi
        | AiProviderKind::OpenRouter
        | AiProviderKind::OpenAiCompatible => TimeZone::UTC,
    };
    let whole = |at: Option<jiff::ZonedDateTime>| {
        at.and_then(|at| OffsetDateTime::from_unix_timestamp(at.timestamp().as_second()).ok())
            .unwrap_or(now)
    };
    let started = Timestamp::from_second(now.unix_timestamp())
        .ok()
        .and_then(|at| at.to_zoned_datetime(zone).start_of_day().ok());
    let ends = started
        .as_ref()
        .and_then(|midnight| midnight.checked_add(1.day()).ok());
    KeyDay {
        started: whole(started),
        ends: whole(ends),
    }
}

/// What is stored; nothing stored, or something unreadable, is no word from anyone.
pub async fn load(pool: &PgPool) -> AiKeyLimits {
    match PgSiteSettingsRepository::new(pool.clone())
        .get(AiKeyLimits::SETTINGS_KEY)
        .await
    {
        Ok(value) => value
            .and_then(|value| serde_json::from_value(value).ok())
            .unwrap_or_default(),
        Err(error) => {
            tracing::warn!(%error, "the key's limits could not be read");
            AiKeyLimits::default()
        }
    }
}

/// Keeps the owner's own numbers, leaving what refusals named.
pub async fn save(pool: &PgPool, chat: KeyLimits, embeddings: KeyLimits) -> Result<(), AppError> {
    let limits = AiKeyLimits {
        chat,
        embeddings,
        ..load(pool).await
    };
    limits.validate()?;
    store(pool, &limits).await
}

async fn store(pool: &PgPool, limits: &AiKeyLimits) -> Result<(), AppError> {
    let value = serde_json::to_value(limits)
        .map_err(|_| AppError::Validation("the limits could not be stored".to_owned()))?;
    PgSiteSettingsRepository::new(pool.clone())
        .put(AiKeyLimits::SETTINGS_KEY, &value)
        .await
}

/// Reads the limits a refusal names for `model` and keeps them when they are news.
pub(super) async fn learn(pool: &PgPool, model: &str, refusal: &str) {
    let named = KeyLimits::named_in(refusal);
    if named == KeyLimits::default() {
        return;
    }
    let mut limits = load(pool).await;
    if limits.learn(model, named)
        && let Err(error) = store(pool, &limits).await
    {
        tracing::warn!(%error, "a limit the provider named could not be kept");
    }
}

#[cfg(test)]
mod tests {
    use time::macros::datetime;

    use super::*;

    #[test]
    fn a_google_key_starts_its_day_at_midnight_in_california() {
        let winter = key_day(AiProviderKind::Gemini, datetime!(2026-12-23 07:59 UTC));
        assert_eq!(winter.started, datetime!(2026-12-22 08:00 UTC));
        assert_eq!(winter.ends, datetime!(2026-12-23 08:00 UTC));
        let summer = key_day(AiProviderKind::Gemini, datetime!(2026-07-01 12:00 UTC));
        assert_eq!(summer.started, datetime!(2026-07-01 07:00 UTC));
        let other = key_day(AiProviderKind::OpenAi, datetime!(2026-12-23 07:59 UTC));
        assert_eq!(other.ends, datetime!(2026-12-24 00:00 UTC));
    }
}
