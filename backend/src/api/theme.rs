//! Site theme: a public read (every visitor needs it before first paint) and a
//! JWT-guarded write.

use axum::Json;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, Noted};
use crate::app::ports::SiteSettingsRepository;
use crate::domain::{FontSettings, SiteLayout, SiteTheme};
use crate::infra::cache::SharedSiteSettingsRepo;

/// Settings key holding the `SiteTheme` blob.
const KEY: &str = "site_theme";
/// Settings key holding the `SiteLayout` blob.
const LAYOUT_KEY: &str = "site_layout";
/// Settings key holding the `FontSettings` blob.
const FONTS_KEY: &str = "site_fonts";

/// The theme every visitor renders with. Falls back to the built-in default so a
/// fresh install serves a sane palette before the owner ever saves one.
pub async fn get(
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<SiteTheme>, ApiError> {
    Ok(Json(load(&settings).await?))
}

/// Shared by the HTTP handler and by SSR-side callers.
pub async fn load(settings: &SharedSiteSettingsRepo) -> Result<SiteTheme, ApiError> {
    let Some(value) = settings.get(KEY).await? else {
        return Ok(SiteTheme::default());
    };
    // A blob written by an older shape shouldn't break every page; fall back instead,
    // but log it — silently reverting to defaults would otherwise look like the
    // owner's saved theme just vanished.
    let stored: SiteTheme = serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!("stored {KEY} did not match SiteTheme shape, using default: {err}");
        SiteTheme::default()
    });
    Ok(stored.without_retired_families())
}

pub async fn put(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
    headers: HeaderMap,
    Json(Noted {
        body: theme,
        journal,
    }): Json<Noted<SiteTheme>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    theme.validate()?;
    let value = serde_json::to_value(&theme)
        .map_err(|_| ApiError::BadRequest("could not encode theme".to_owned()))?;
    settings.put_noted(KEY, &value, note.as_ref()).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// The fonts every visitor renders with. Public: needed before first paint,
/// same reasoning as `get`.
pub async fn get_fonts(
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<FontSettings>, ApiError> {
    Ok(Json(load_fonts(&settings).await?))
}

pub async fn load_fonts(settings: &SharedSiteSettingsRepo) -> Result<FontSettings, ApiError> {
    let Some(value) = settings.get(FONTS_KEY).await? else {
        return Ok(FontSettings::default());
    };
    Ok(serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!("stored {FONTS_KEY} did not match FontSettings shape, using default: {err}");
        FontSettings::default()
    }))
}

pub async fn put_fonts(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
    headers: HeaderMap,
    Json(Noted {
        body: fonts,
        journal,
    }): Json<Noted<FontSettings>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    fonts.validate()?;
    let value = serde_json::to_value(&fonts)
        .map_err(|_| ApiError::BadRequest("could not encode font settings".to_owned()))?;
    settings.put_noted(FONTS_KEY, &value, note.as_ref()).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// The page widths every visitor renders with. Public: needed before first paint,
/// same reasoning as `get`.
pub async fn get_layout(
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<SiteLayout>, ApiError> {
    Ok(Json(load_layout(&settings).await?))
}

pub async fn load_layout(settings: &SharedSiteSettingsRepo) -> Result<SiteLayout, ApiError> {
    let Some(value) = settings.get(LAYOUT_KEY).await? else {
        return Ok(SiteLayout::default());
    };
    Ok(serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!("stored {LAYOUT_KEY} did not match SiteLayout shape, using default: {err}");
        SiteLayout::default()
    }))
}

pub async fn put_layout(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
    headers: HeaderMap,
    Json(Noted {
        body: layout,
        journal,
    }): Json<Noted<SiteLayout>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    layout.validate()?;
    let value = serde_json::to_value(&layout)
        .map_err(|_| ApiError::BadRequest("could not encode layout".to_owned()))?;
    settings
        .put_noted(LAYOUT_KEY, &value, note.as_ref())
        .await?;
    Ok(StatusCode::NO_CONTENT)
}
