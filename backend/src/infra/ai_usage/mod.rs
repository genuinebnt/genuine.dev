//! The AI usage log (`ai_calls`) and the gate every AI call passes first.
//!
//! [`admit`] refuses a call whose feature is switched off or whose month has spent
//! the cap; a [`Call`] writes down each request that leaves. Together they make the
//! Settings → AI switches and cap hold server-side, whatever client asks.

pub mod background;
mod call;
pub mod keep;
pub mod limits;
pub mod log;
pub mod notices;
pub mod report;
pub(crate) mod store;

pub use call::{Call, Held, Outcome, Sent, StartedBy, outcome_of_error, outcome_of_limit};

use std::collections::BTreeMap;

use agent_ports::stores::{ModelCall, Spending};
use serde::Serialize;
use sqlx::PgPool;
use time::{OffsetDateTime, Time};

use crate::app::ports::SiteSettingsRepository;
use crate::domain::{AiFeature, AiFeatures, AiRefusal, MonthSpend};
use crate::error::AppError;
use crate::infra::agent::{stores, threads::in_ms};
use crate::infra::repo::PgSiteSettingsRepository;

/// `site_settings` key the switches and cap live under.
pub const SETTINGS_KEY: &str = "ai_features";

/// Loads the stored switches and cap, or the defaults when none are stored or the
/// stored value no longer parses (logged: a broken value must not stop the editor).
pub async fn load_features(pool: &PgPool) -> AiFeatures {
    let stored = match PgSiteSettingsRepository::new(pool.clone())
        .get(SETTINGS_KEY)
        .await
    {
        Ok(value) => value,
        Err(err) => {
            tracing::warn!("failed to load {SETTINGS_KEY}: {err}");
            None
        }
    };
    stored
        .and_then(|value| {
            serde_json::from_value(value)
                .map_err(|err| tracing::warn!("stored {SETTINGS_KEY} did not parse: {err}"))
                .ok()
        })
        .unwrap_or_default()
}

/// When the current day began (UTC).
fn day_start() -> OffsetDateTime {
    OffsetDateTime::now_utc().replace_time(Time::MIDNIGHT)
}

/// What this calendar month (UTC) has used so far, by `CallKind::key`.
async fn this_month(pool: &PgPool) -> Result<BTreeMap<String, Spending>, AppError> {
    let today = day_start();
    let first = today - time::Duration::days(i64::from(today.day()) - 1);
    Ok(stores::usage(pool).since(in_ms(first)).await?)
}

/// What this calendar month (UTC) has spent so far, in USD.
pub async fn month_spend(pool: &PgPool) -> Result<f64, AppError> {
    Ok(month_by_audience(pool).await?.total_usd)
}

/// The same, with what readers' questions cost apart from the rest: they have a share of the cap of their own.
pub async fn month_by_audience(pool: &PgPool) -> Result<MonthSpend, AppError> {
    let month = this_month(pool).await?;
    let readers = month.get(AiFeature::Companion.key());
    Ok(MonthSpend {
        total_usd: month.values().map(|spent| spent.cost_usd).sum(),
        guests_usd: readers.map_or(0.0, |spent| spent.cost_usd),
    })
}

/// Refuses upkeep calls (a reindex, the connection test) once the cap is spent.
pub async fn admit_upkeep(pool: &PgPool) -> Result<(), AppError> {
    let features = load_features(pool).await;
    if features.within_cap(month_spend(pool).await?) {
        Ok(())
    } else {
        Err(AppError::AiPaused(CAP_REACHED.to_owned()))
    }
}

const GUEST_SHARE_REACHED: &str = "the helper is paused: this month's share for readers is used up";
const CAP_REACHED: &str = "AI is paused: this month's spend reached the cap in Settings → AI";

/// Refuses a call for `feature` when the owner switched it off or the cap is spent.
/// Returns the loaded settings so a caller can read its other options.
pub async fn admit(pool: &PgPool, feature: AiFeature) -> Result<AiFeatures, AppError> {
    let features = load_features(pool).await;
    let spent = month_by_audience(pool).await?;
    features.admit(feature, spent).map_err(|refusal| {
        AppError::AiPaused(match refusal {
            AiRefusal::FeatureOff(_) => {
                "this AI feature is switched off in Settings → AI".to_owned()
            }
            AiRefusal::CapReached => CAP_REACHED.to_owned(),
            AiRefusal::GuestShareReached => GUEST_SHARE_REACHED.to_owned(),
        })
    })?;
    Ok(features)
}

/// `ai_calls.feature` of a reference search; one row per search is the day's tally.
const REFERENCE_SEARCH_KEY: &str = "reference-search";
const WEB_SEARCH_KEY: &str = "web-search";

/// `ai_calls.feature` of a generated picture; one row per picture is the day's tally.
const IMAGE_KEY: &str = "image";

/// How many pictures have been generated since midnight UTC.
pub async fn images_today(pool: &PgPool) -> Result<u32, AppError> {
    calls_today(pool, IMAGE_KEY).await
}

/// How many reference searches have run since midnight UTC.
pub async fn reference_searches_today(pool: &PgPool) -> Result<u32, AppError> {
    calls_today(pool, REFERENCE_SEARCH_KEY).await
}

async fn calls_today(pool: &PgPool, key: &str) -> Result<u32, AppError> {
    let today = stores::usage(pool).since(in_ms(day_start())).await?;
    let answered = today.get(key).map_or(0, |spent| spent.answered);
    Ok(u32::try_from(answered).unwrap_or(u32::MAX))
}

/// Takes one search of the assistant's web research from today's limit, or refuses when it is spent. Written down before it
/// runs, like a reference search.
pub async fn take_web_search(pool: &PgPool) -> Result<(), AppError> {
    let limit = load_features(pool).await.web_searches_per_day;
    if calls_today(pool, WEB_SEARCH_KEY).await? >= limit {
        return Err(AppError::AiPaused(format!(
            "all {limit} web searches for today are used; it opens again at midnight UTC, or raise the limit in Settings → AI"
        )));
    }
    count(pool, CallKind::WebSearch).await;
    Ok(())
}

/// Where today's reference searches stand, for the card that says "budget 2 of 20 searches today".
#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
pub struct SearchBudget {
    pub used: u32,
    pub limit: u32,
}

/// Takes one search from today's budget, or refuses when it is spent. The search is written down
/// before it runs, so a request that fails halfway still counts: it already opened other sites.
pub async fn take_reference_search(pool: &PgPool) -> Result<SearchBudget, AppError> {
    let features = load_features(pool).await;
    let used = reference_searches_today(pool).await?;
    if !features.within_search_budget(used) {
        return Err(AppError::AiPaused(format!(
            "all {} reference searches for today are used; it opens again at midnight UTC, or raise the limit in Settings → AI",
            features.reference_searches_per_day
        )));
    }
    count(pool, CallKind::ReferenceSearch).await;
    Ok(SearchBudget {
        used: used + 1,
        limit: features.reference_searches_per_day,
    })
}

/// What a logged call was for: a switchable feature, or upkeep that only the
/// cap governs (embedding pages on save or reindex, the connection test).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CallKind {
    Feature(AiFeature),
    Embeddings,
    ConnectionTest,
    /// A "Suggest more" search of outside indexes: no tokens, counted against the daily search budget.
    ReferenceSearch,
    /// A search of the web by the assistant's research: no tokens, counted against its daily limit.
    WebSearch,
    /// One generated picture: no tokens, counted against the daily picture cap.
    Image,
}

impl CallKind {
    fn key(self) -> &'static str {
        match self {
            CallKind::Feature(feature) => feature.key(),
            CallKind::Embeddings => "embeddings",
            CallKind::ConnectionTest => "test",
            CallKind::ReferenceSearch => REFERENCE_SEARCH_KEY,
            CallKind::WebSearch => WEB_SEARCH_KEY,
            CallKind::Image => IMAGE_KEY,
        }
    }
}

/// Writes down one search of a day's budget: it goes to no model, so it has no tokens. A failed write is logged, never
/// surfaced.
async fn count(pool: &PgPool, kind: CallKind) {
    let search = ModelCall {
        started_by: Some(StartedBy::Owner.key().to_owned()),
        ..ModelCall::new(kind.key(), "Search", Outcome::Ok)
    };
    if let Err(error) = stores::usage(pool).record(search).await {
        tracing::warn!(%error, "a search could not be counted");
    }
}

const MAX_LABEL_CHARS: usize = 80;

fn truncate_label(label: &str) -> String {
    let flat = label.split_whitespace().collect::<Vec<_>>().join(" ");
    if flat.chars().count() <= MAX_LABEL_CHARS {
        return flat;
    }
    let cut: String = flat.chars().take(MAX_LABEL_CHARS - 1).collect();
    format!("{cut}…")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_long_label_is_cut_with_an_ellipsis_and_flattened() {
        let label = truncate_label(&format!("ask · \"{}\"\nmore", "x".repeat(200)));
        assert_eq!(label.chars().count(), MAX_LABEL_CHARS);
        assert!(label.ends_with('…'));
        assert!(!label.contains('\n'));
    }
}
