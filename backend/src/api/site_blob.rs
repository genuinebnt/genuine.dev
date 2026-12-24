//! Owner-wide settings stored as one JSON blob under one key in `site_settings`: a read, a
//! JWT-guarded write, and a loader for code that needs the value. A blob that no longer parses
//! (a field was renamed) falls back to its default and is logged, so a bad row never takes a page down.

use axum::Json;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use serde::Serialize;
use serde::de::DeserializeOwned;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, Noted};
use crate::app::ports::SiteSettingsRepository;
use crate::domain::analytics_rules::AnalyticsRules;
use crate::domain::feed_settings::FeedSettings;
use crate::domain::festivals::FestivalSettings;
use crate::domain::home_layout::HomeLayout;
use crate::domain::maintenance::Maintenance;
use crate::domain::media_settings::MediaSettings;
use crate::domain::owner_alerts::OwnerAlerts;
use crate::domain::post_recipes::PostRecipes;
use crate::domain::search_settings::SearchSettings;
use crate::domain::site_features::{SiteFeatures, SiteWords};
use crate::domain::site_health::SiteHealthSettings;
use crate::domain::site_notice::SiteNotice;
use crate::domain::time_settings::TimeSettings;
use crate::domain::writing_defaults::WritingDefaults;
use crate::domain::{DomainError, ReferenceSearchSettings, SiteReading};
use crate::infra::cache::SharedSiteSettingsRepo;

/// A settings blob: its key, its default and the rules a saved value must keep.
pub trait SiteBlob: Serialize + DeserializeOwned + Default + Send + Sync + 'static {
    const KEY: &'static str;

    /// Rules the type cannot say itself. Closed-choice blobs need none.
    fn validate(&self) -> Result<(), DomainError> {
        Ok(())
    }
}

impl SiteBlob for SiteReading {
    const KEY: &'static str = SiteReading::SETTINGS_KEY;
}

impl SiteBlob for FestivalSettings {
    const KEY: &'static str = FestivalSettings::SETTINGS_KEY;
}

impl SiteBlob for HomeLayout {
    const KEY: &'static str = HomeLayout::SETTINGS_KEY;

    fn validate(&self) -> Result<(), DomainError> {
        HomeLayout::validate(self)
    }
}

impl SiteBlob for AnalyticsRules {
    const KEY: &'static str = AnalyticsRules::SETTINGS_KEY;
}

impl SiteBlob for FeedSettings {
    const KEY: &'static str = FeedSettings::SETTINGS_KEY;
}

impl SiteBlob for MediaSettings {
    const KEY: &'static str = MediaSettings::SETTINGS_KEY;
}

impl SiteBlob for SiteFeatures {
    const KEY: &'static str = SiteFeatures::SETTINGS_KEY;
}

impl SiteBlob for SiteWords {
    const KEY: &'static str = SiteWords::SETTINGS_KEY;

    fn validate(&self) -> Result<(), DomainError> {
        SiteWords::validate(self)
    }
}

impl SiteBlob for SearchSettings {
    const KEY: &'static str = SearchSettings::SETTINGS_KEY;

    fn validate(&self) -> Result<(), DomainError> {
        SearchSettings::validate(self)
    }
}

impl SiteBlob for TimeSettings {
    const KEY: &'static str = TimeSettings::SETTINGS_KEY;

    fn validate(&self) -> Result<(), DomainError> {
        TimeSettings::validate(self)
    }
}

impl SiteBlob for SiteNotice {
    const KEY: &'static str = SiteNotice::SETTINGS_KEY;

    fn validate(&self) -> Result<(), DomainError> {
        SiteNotice::validate(self)
    }
}

impl SiteBlob for Maintenance {
    const KEY: &'static str = Maintenance::SETTINGS_KEY;

    fn validate(&self) -> Result<(), DomainError> {
        Maintenance::validate(self)
    }
}

impl SiteBlob for PostRecipes {
    const KEY: &'static str = PostRecipes::SETTINGS_KEY;

    fn validate(&self) -> Result<(), DomainError> {
        PostRecipes::validate(self)
    }
}

impl SiteBlob for WritingDefaults {
    const KEY: &'static str = WritingDefaults::SETTINGS_KEY;

    fn validate(&self) -> Result<(), DomainError> {
        WritingDefaults::validate(self)
    }
}

impl SiteBlob for SiteHealthSettings {
    const KEY: &'static str = SiteHealthSettings::SETTINGS_KEY;

    fn validate(&self) -> Result<(), DomainError> {
        SiteHealthSettings::validate(self)
    }
}

impl SiteBlob for OwnerAlerts {
    const KEY: &'static str = OwnerAlerts::SETTINGS_KEY;

    fn validate(&self) -> Result<(), DomainError> {
        OwnerAlerts::validate(self)
    }
}

/// Stored here so it is loaded like the rest, but never served through the generic `get`: the key is masked by
/// its own handlers in `api::references`.
impl SiteBlob for ReferenceSearchSettings {
    const KEY: &'static str = ReferenceSearchSettings::SETTINGS_KEY;

    fn validate(&self) -> Result<(), DomainError> {
        ReferenceSearchSettings::validate(self)
    }
}

pub async fn load<T: SiteBlob>(settings: &SharedSiteSettingsRepo) -> Result<T, ApiError> {
    let Some(value) = settings.get(T::KEY).await? else {
        return Ok(T::default());
    };
    Ok(serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!("stored {} did not parse, using the default: {err}", T::KEY);
        T::default()
    }))
}

pub async fn get<T: SiteBlob>(
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<T>, ApiError> {
    Ok(Json(load::<T>(&settings).await?))
}

/// Refuses with a plain 404 when the owner has switched `feature` off, so a switched-off part of the
/// site answers like a page that was never there.
pub async fn require_feature(
    settings: &SharedSiteSettingsRepo,
    feature: fn(&SiteFeatures) -> bool,
) -> Result<(), ApiError> {
    if feature(&load::<SiteFeatures>(settings).await?) {
        Ok(())
    } else {
        Err(ApiError::NotFound)
    }
}

/// The owner-only read, for a blob readers never see.
pub async fn get_for_owner<T: SiteBlob>(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<T>, ApiError> {
    Ok(Json(load::<T>(&settings).await?))
}

pub async fn put<T: SiteBlob>(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
    headers: HeaderMap,
    Json(Noted {
        body: blob,
        journal,
    }): Json<Noted<T>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    blob.validate()?;
    let value = serde_json::to_value(&blob)
        .map_err(|_| ApiError::BadRequest(format!("could not encode {}", T::KEY)))?;
    settings.put_noted(T::KEY, &value, note.as_ref()).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Writes the default back over what the owner saved, so the next read is the default.
pub async fn reset<T: SiteBlob>(settings: &SharedSiteSettingsRepo) -> Result<(), ApiError> {
    let value = serde_json::to_value(T::default())
        .map_err(|_| ApiError::BadRequest(format!("could not encode {}", T::KEY)))?;
    settings.put(T::KEY, &value).await?;
    Ok(())
}
