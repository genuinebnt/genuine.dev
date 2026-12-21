//! The extra models the assistant can use beside the main one: read and replace the list (AGENT-PLAN §67).

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use serde::Deserialize;
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::SiteSettingsRepository;
use crate::domain::{AiProviderKind, ExtraModel, ExtraModelView, ModelTier, validate_extra_models};
use crate::infra::ai::{EXTRA_MODELS_KEY, load_extra_models};
use crate::infra::repo::PgSiteSettingsRepository;

pub async fn get_extra_models(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<ExtraModelView>>, ApiError> {
    let models = load_extra_models(&pool).await?;
    Ok(Json(models.iter().map(ExtraModelView::from).collect()))
}

#[derive(Deserialize)]
pub struct ExtraModelUpdate {
    route: String,
    provider: AiProviderKind,
    #[serde(default)]
    model: Option<String>,
    tier: ModelTier,
    /// Omitted keeps the key stored under this route; an empty string clears it; a value sets it.
    #[serde(default)]
    api_key: Option<String>,
    #[serde(default)]
    base_url: Option<String>,
}

/// Replaces the whole list. A route that is already stored keeps its key unless a new one is sent.
pub async fn put_extra_models(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(updates): Json<Vec<ExtraModelUpdate>>,
) -> Result<StatusCode, ApiError> {
    let stored = load_extra_models(&pool).await?;
    let models: Vec<ExtraModel> = updates
        .into_iter()
        .map(|update| {
            let api_key = match update.api_key {
                Some(key) if !key.trim().is_empty() => Some(key),
                Some(_) => None,
                None => stored
                    .iter()
                    .find(|old| old.route == update.route)
                    .and_then(|old| old.api_key.clone()),
            };
            ExtraModel {
                route: update.route,
                provider: update.provider,
                model: update
                    .model
                    .map(|name| name.trim().to_owned())
                    .filter(|name| !name.is_empty()),
                tier: update.tier,
                api_key,
                base_url: update.base_url,
            }
        })
        .collect();
    validate_extra_models(&models)?;
    let value = serde_json::to_value(&models)
        .map_err(|_| ApiError::BadRequest("could not encode the models".to_owned()))?;
    PgSiteSettingsRepository::new(pool)
        .put(EXTRA_MODELS_KEY, &value)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
