//! Site theme: a public read (every visitor needs it before first paint) and a
//! JWT-guarded write.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::domain::SiteTheme;
use crate::infra::repo;

/// Settings key holding the `SiteTheme` blob.
const KEY: &str = "site_theme";

/// The theme every visitor renders with. Falls back to the built-in default so a
/// fresh install serves a sane palette before the owner ever saves one.
pub async fn get(State(pool): State<PgPool>) -> Result<Json<SiteTheme>, ApiError> {
    Ok(Json(load(&pool).await?))
}

/// Shared by the HTTP handler and by SSR-side callers.
pub async fn load(pool: &PgPool) -> Result<SiteTheme, ApiError> {
    let Some(value) = repo::get_setting(pool, KEY).await? else {
        return Ok(SiteTheme::default());
    };
    // A blob written by an older shape shouldn't break every page; fall back instead.
    Ok(serde_json::from_value(value).unwrap_or_default())
}

pub async fn put(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(theme): Json<SiteTheme>,
) -> Result<StatusCode, ApiError> {
    theme.validate()?;
    let value = serde_json::to_value(&theme)
        .map_err(|_| ApiError::BadRequest("could not encode theme".to_owned()))?;
    repo::put_setting(&pool, KEY, &value).await?;
    Ok(StatusCode::NO_CONTENT)
}
