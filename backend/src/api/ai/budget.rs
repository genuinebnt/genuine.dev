//! Where AI shows up, the monthly cap, and what's been spent: the Settings → AI
//! switches, Budget and Usage panels, plus the model's connection test.

use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::Json;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::{check_ai_rate_limit, load};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{AiMessage, AiRequest, Role, SiteSettingsRepository};
use crate::domain::{AiFeature, AiFeatures};
use crate::infra::ai;
use crate::infra::ai_usage::{self, CallKind, UsageSummary};
use crate::infra::ratelimit::RateLimiter;
use crate::infra::repo::PgSiteSettingsRepository;

/// One switch, as the page lists it.
#[derive(Serialize, Deserialize)]
pub struct FeatureSwitch {
    feature: AiFeature,
    on: bool,
}

/// The switches in a fixed order, the cap and the drafts option.
#[derive(Serialize, Deserialize)]
pub struct AiFeaturesView {
    features: Vec<FeatureSwitch>,
    monthly_cap_cents: u32,
    selection_only: bool,
}

impl From<&AiFeatures> for AiFeaturesView {
    fn from(settings: &AiFeatures) -> Self {
        Self {
            features: AiFeature::ALL
                .into_iter()
                .map(|feature| FeatureSwitch {
                    feature,
                    on: settings.is_on(feature),
                })
                .collect(),
            monthly_cap_cents: settings.monthly_cap_cents,
            selection_only: settings.selection_only,
        }
    }
}

impl From<AiFeaturesView> for AiFeatures {
    fn from(view: AiFeaturesView) -> Self {
        let (switches_on, switches_off): (Vec<_>, Vec<_>) =
            view.features.into_iter().partition(|switch| switch.on);
        Self {
            disabled: switches_off
                .into_iter()
                .map(|switch| switch.feature)
                .filter(|feature| !feature.opt_in())
                .collect(),
            enabled_opt_in: switches_on
                .into_iter()
                .map(|switch| switch.feature)
                .filter(|feature| feature.opt_in())
                .collect(),
            monthly_cap_cents: view.monthly_cap_cents,
            selection_only: view.selection_only,
        }
    }
}

pub async fn get_features(_user: AuthUser, State(pool): State<PgPool>) -> Json<AiFeaturesView> {
    Json((&ai_usage::load_features(&pool).await).into())
}

pub async fn put_features(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(view): Json<AiFeaturesView>,
) -> Result<StatusCode, ApiError> {
    let features = AiFeatures::from(view);
    features.validate()?;
    let value = serde_json::to_value(&features)
        .map_err(|_| ApiError::BadRequest("could not encode AI features".to_owned()))?;
    PgSiteSettingsRepository::new(pool)
        .put(ai_usage::SETTINGS_KEY, &value)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

pub async fn usage(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<UsageSummary>, ApiError> {
    Ok(Json(ai_usage::summary(&pool).await?))
}

#[derive(Serialize)]
pub struct ConnectionTest {
    latency_ms: u128,
}

/// Sends the configured model the smallest possible request, so the Model panel
/// can say "connected" with a real round-trip time, or show the provider's error.
pub async fn test_connection(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
) -> Result<Json<ConnectionTest>, ApiError> {
    check_ai_rate_limit(&limiter, &headers, "test", 10, Duration::from_secs(60))?;
    ai_usage::admit_upkeep(&pool).await?;
    let settings = load(&pool).await?;
    let started = Instant::now();
    let completed = ai::complete(
        &settings,
        AiRequest {
            messages: vec![AiMessage {
                role: Role::User,
                content: "Reply with the single word: ok".to_owned(),
            }],
            max_tokens: 4,
        },
    )
    .await?;
    let latency_ms = started.elapsed().as_millis();
    ai_usage::record(
        &pool,
        CallKind::ConnectionTest,
        &settings.model,
        &completed.usage,
    )
    .await;
    Ok(Json(ConnectionTest { latency_ms }))
}
