//! Site theme: a public read (every visitor needs it before first paint) and a
//! JWT-guarded write.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::SiteSettingsRepository;
use crate::domain::{
    CustomTheme, SiteTheme, TopicColor, validate_custom_themes, validate_topic_colors,
};
use crate::infra::repo::PgSiteSettingsRepository;

/// Settings key holding the `SiteTheme` blob.
const KEY: &str = "site_theme";
/// Settings key holding the owner-defined custom-theme list.
const CUSTOM_KEY: &str = "custom_themes";
/// Settings key holding topic-accent overrides/additions.
const TOPIC_KEY: &str = "topic_colors";

/// The theme every visitor renders with. Falls back to the built-in default so a
/// fresh install serves a sane palette before the owner ever saves one.
pub async fn get(State(pool): State<PgPool>) -> Result<Json<SiteTheme>, ApiError> {
    Ok(Json(load(&pool).await?))
}

/// Shared by the HTTP handler and by SSR-side callers.
pub async fn load(pool: &PgPool) -> Result<SiteTheme, ApiError> {
    let Some(value) = PgSiteSettingsRepository::new(pool.clone()).get(KEY).await? else {
        return Ok(SiteTheme::default());
    };
    // A blob written by an older shape shouldn't break every page; fall back instead,
    // but log it — silently reverting to defaults would otherwise look like the
    // owner's saved theme just vanished.
    Ok(serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!("stored {KEY} did not match SiteTheme shape, using default: {err}");
        SiteTheme::default()
    }))
}

pub async fn put(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(theme): Json<SiteTheme>,
) -> Result<StatusCode, ApiError> {
    // A custom theme is a valid choice too, so load the owner's slugs first.
    let slugs: Vec<String> = load_custom(&pool)
        .await?
        .into_iter()
        .map(|c| c.slug)
        .collect();
    theme.validate_with_custom(&slugs)?;
    let value = serde_json::to_value(&theme)
        .map_err(|_| ApiError::BadRequest("could not encode theme".to_owned()))?;
    PgSiteSettingsRepository::new(pool).put(KEY, &value).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Owner-defined custom themes. Public: a visitor needs them to render a page whose theme
/// is a custom one.
pub async fn get_custom(State(pool): State<PgPool>) -> Result<Json<Vec<CustomTheme>>, ApiError> {
    Ok(Json(load_custom(&pool).await?))
}

pub async fn load_custom(pool: &PgPool) -> Result<Vec<CustomTheme>, ApiError> {
    let Some(value) = PgSiteSettingsRepository::new(pool.clone())
        .get(CUSTOM_KEY)
        .await?
    else {
        return Ok(Vec::new());
    };
    Ok(serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!("stored {CUSTOM_KEY} did not match Vec<CustomTheme> shape: {err}");
        Vec::new()
    }))
}

/// Replace the whole custom-theme list.
pub async fn put_custom(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(themes): Json<Vec<CustomTheme>>,
) -> Result<StatusCode, ApiError> {
    validate_custom_themes(&themes)?;
    let value = serde_json::to_value(&themes)
        .map_err(|_| ApiError::BadRequest("could not encode themes".to_owned()))?;
    PgSiteSettingsRepository::new(pool)
        .put(CUSTOM_KEY, &value)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Topic-accent overrides/additions. Public: a visitor needs them to render a themed
/// `data-topic` post page.
pub async fn get_topic_colors(
    State(pool): State<PgPool>,
) -> Result<Json<Vec<TopicColor>>, ApiError> {
    Ok(Json(load_topic_colors(&pool).await?))
}

pub async fn load_topic_colors(pool: &PgPool) -> Result<Vec<TopicColor>, ApiError> {
    let Some(value) = PgSiteSettingsRepository::new(pool.clone())
        .get(TOPIC_KEY)
        .await?
    else {
        return Ok(Vec::new());
    };
    Ok(serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!("stored {TOPIC_KEY} did not match Vec<TopicColor> shape: {err}");
        Vec::new()
    }))
}

/// Replace the whole topic-colour list.
pub async fn put_topic_colors(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(colors): Json<Vec<TopicColor>>,
) -> Result<StatusCode, ApiError> {
    validate_topic_colors(&colors)?;
    let value = serde_json::to_value(&colors)
        .map_err(|_| ApiError::BadRequest("could not encode topic colours".to_owned()))?;
    PgSiteSettingsRepository::new(pool)
        .put(TOPIC_KEY, &value)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
