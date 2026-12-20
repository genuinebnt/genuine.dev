//! Reading and motion defaults: a public read (the first paint needs them) and a
//! JWT-guarded write. Same shape as `profile.rs`.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::SiteSettingsRepository;
use crate::domain::SiteReading;
use crate::infra::cache::SharedSiteSettingsRepo;

const KEY: &str = SiteReading::SETTINGS_KEY;

pub async fn get(
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<SiteReading>, ApiError> {
    Ok(Json(load(&settings).await?))
}

pub async fn load(settings: &SharedSiteSettingsRepo) -> Result<SiteReading, ApiError> {
    let Some(value) = settings.get(KEY).await? else {
        return Ok(SiteReading::default());
    };
    Ok(serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!("stored {KEY} did not match SiteReading shape, using default: {err}");
        SiteReading::default()
    }))
}

pub async fn put(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
    Json(reading): Json<SiteReading>,
) -> Result<StatusCode, ApiError> {
    let value = serde_json::to_value(reading)
        .map_err(|_| ApiError::BadRequest("could not encode reading settings".to_owned()))?;
    settings.put(KEY, &value).await?;
    Ok(StatusCode::NO_CONTENT)
}
