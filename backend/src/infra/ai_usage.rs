//! The AI usage log (`ai_calls`) and the gate every AI call passes first.
//!
//! [`admit`] refuses a call whose feature is switched off or whose month has spent
//! the cap; [`record`] logs what a finished call used. Together they make the
//! Settings → AI switches and cap hold server-side, whatever client asks.

use serde::Serialize;
use sqlx::{FromRow, PgPool};

use crate::app::ports::{AiUsage, SiteSettingsRepository};
use crate::domain::{AiFeature, AiFeatures, AiRefusal};
use crate::error::AppError;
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

/// What this calendar month (UTC) has spent so far, in USD.
pub async fn month_spend(pool: &PgPool) -> Result<f64, AppError> {
    let spent: Option<f64> = sqlx::query_scalar(
        "select sum(cost_usd) from ai_calls where created_at >= date_trunc('month', now())",
    )
    .fetch_one(pool)
    .await?;
    Ok(spent.unwrap_or(0.0))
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

const CAP_REACHED: &str = "AI is paused: this month's spend reached the cap in Settings → AI";

/// Refuses a call for `feature` when the owner switched it off or the cap is spent.
/// Returns the loaded settings so a caller can read its other options.
pub async fn admit(pool: &PgPool, feature: AiFeature) -> Result<AiFeatures, AppError> {
    let features = load_features(pool).await;
    let spent = month_spend(pool).await?;
    features.admit(feature, spent).map_err(|refusal| {
        AppError::AiPaused(match refusal {
            AiRefusal::FeatureOff(_) => {
                "this AI feature is switched off in Settings → AI".to_owned()
            }
            AiRefusal::CapReached => CAP_REACHED.to_owned(),
        })
    })?;
    Ok(features)
}

/// What a logged call was for: a switchable feature, or upkeep that only the
/// cap governs (embedding pages on save or reindex, the connection test).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CallKind {
    Feature(AiFeature),
    Embeddings,
    ConnectionTest,
}

impl CallKind {
    fn key(self) -> &'static str {
        match self {
            CallKind::Feature(feature) => feature.key(),
            CallKind::Embeddings => "embeddings",
            CallKind::ConnectionTest => "test",
        }
    }
}

/// Logs a finished call. A failed write is logged, never surfaced: the caller's
/// result is already paid for and must still reach them.
pub async fn record(pool: &PgPool, kind: CallKind, label: &str, usage: &AiUsage) {
    let result = sqlx::query(
        "insert into ai_calls (feature, label, input_tokens, output_tokens, cost_usd) \
         values ($1, $2, $3, $4, $5)",
    )
    .bind(kind.key())
    .bind(truncate_label(label))
    .bind(i64::try_from(usage.input_tokens).unwrap_or(i64::MAX))
    .bind(i64::try_from(usage.output_tokens).unwrap_or(i64::MAX))
    .bind(usage.cost_usd)
    .execute(pool)
    .await;
    if let Err(err) = result {
        tracing::warn!(error = %err, "failed to record an AI call");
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

/// Calls per feature this month, for the Usage panel.
#[derive(Debug, Serialize, FromRow)]
pub struct FeatureCount {
    pub feature: String,
    pub calls: i64,
    pub tokens: i64,
}

/// One row of the Recent calls list.
#[derive(Debug, Serialize, FromRow)]
pub struct RecentCall {
    #[serde(with = "time::serde::rfc3339")]
    pub at: time::OffsetDateTime,
    pub feature: String,
    pub label: String,
    pub cost_usd: Option<f64>,
}

#[derive(Debug, Serialize)]
pub struct UsageSummary {
    pub month_spend_usd: f64,
    pub by_feature: Vec<FeatureCount>,
    pub recent: Vec<RecentCall>,
}

pub async fn summary(pool: &PgPool) -> Result<UsageSummary, AppError> {
    let by_feature = sqlx::query_as::<_, FeatureCount>(
        "select feature, count(*) as calls, \
                coalesce(sum(input_tokens + output_tokens), 0)::bigint as tokens \
         from ai_calls where created_at >= date_trunc('month', now()) \
         group by feature order by count(*) desc",
    )
    .fetch_all(pool)
    .await?;
    let recent = sqlx::query_as::<_, RecentCall>(
        "select created_at as at, feature, label, cost_usd from ai_calls \
         order by created_at desc limit 8",
    )
    .fetch_all(pool)
    .await?;
    Ok(UsageSummary {
        month_spend_usd: month_spend(pool).await?,
        by_feature,
        recent,
    })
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
