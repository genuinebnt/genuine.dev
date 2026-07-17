//! AI settings — admin-only both directions (unlike `theme.rs`'s public `GET`,
//! nothing here is needed to render a public page). `GET` masks the stored API
//! key; `PUT` only overwrites it when a real new value is submitted.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use serde::Deserialize;
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::domain::{AiProviderKind, AiSettings, AiSettingsView};
use crate::infra::repo;

const KEY: &str = "ai_settings";

async fn load(pool: &PgPool) -> Result<AiSettings, ApiError> {
    let Some(value) = repo::get_setting(pool, KEY).await? else {
        return Ok(AiSettings::default_unconfigured());
    };
    Ok(serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!("stored {KEY} did not match AiSettings shape, using default: {err}");
        AiSettings::default_unconfigured()
    }))
}

pub async fn get_settings(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<AiSettingsView>, ApiError> {
    let settings = load(&pool).await?;
    Ok(Json((&settings).into()))
}

#[derive(Deserialize)]
pub struct AiSettingsUpdate {
    provider: AiProviderKind,
    model: String,
    /// `None`/omitted → keep the currently stored key untouched. `Some("")` →
    /// clear it. `Some(key)` → set it. A save that only changes `provider`/`model`
    /// never has to resend the real key, so it never has to leave the client again.
    #[serde(default)]
    api_key: Option<String>,
    #[serde(default)]
    base_url: Option<String>,
}

pub async fn put_settings(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<AiSettingsUpdate>,
) -> Result<StatusCode, ApiError> {
    let api_key = match req.api_key {
        Some(key) if !key.trim().is_empty() => Some(key),
        Some(_) => None,
        None => load(&pool).await?.api_key,
    };

    let settings = AiSettings {
        provider: req.provider,
        model: req.model,
        api_key,
        base_url: req.base_url,
    };
    settings.validate()?;

    let value = serde_json::to_value(&settings)
        .map_err(|_| ApiError::BadRequest("could not encode AI settings".to_owned()))?;
    repo::put_setting(&pool, KEY, &value).await?;
    Ok(StatusCode::NO_CONTENT)
}
