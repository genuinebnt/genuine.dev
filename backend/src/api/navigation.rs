//! Header navigation: a public read (every visitor's header renders from it) and a
//! JWT-guarded write.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::SiteSettingsRepository;
use crate::domain::NavigationSettings;
use crate::infra::cache::SharedSiteSettingsRepo;

/// Settings key holding the `NavigationSettings` blob.
const KEY: &str = "navigation";

pub async fn get(
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<NavigationSettings>, ApiError> {
    let Some(value) = settings.get(KEY).await? else {
        return Ok(Json(NavigationSettings::default()));
    };
    // A blob of an older shape shouldn't break every header; log and fall back.
    Ok(Json(serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!("stored {KEY} did not match NavigationSettings, using default: {err}");
        NavigationSettings::default()
    })))
}

pub async fn put(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
    Json(navigation): Json<NavigationSettings>,
) -> Result<StatusCode, ApiError> {
    navigation.validate()?;
    let value = serde_json::to_value(&navigation)
        .map_err(|_| ApiError::BadRequest("could not encode navigation".to_owned()))?;
    settings.put(KEY, &value).await?;
    Ok(StatusCode::NO_CONTENT)
}
