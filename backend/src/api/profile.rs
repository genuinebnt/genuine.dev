//! Site identity: a public read (nav brand, hero animation, page metadata all
//! need it before first paint) and a JWT-guarded write. Same shape as `theme.rs`.

use axum::Json;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, Noted};
use crate::app::ports::SiteSettingsRepository;
use crate::domain::SiteProfile;
use crate::infra::cache::SharedSiteSettingsRepo;

const KEY: &str = SiteProfile::SETTINGS_KEY;

pub async fn get(
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<SiteProfile>, ApiError> {
    Ok(Json(load(&settings).await?))
}

pub async fn load(settings: &SharedSiteSettingsRepo) -> Result<SiteProfile, ApiError> {
    let Some(value) = settings.get(KEY).await? else {
        return Ok(SiteProfile::default());
    };
    Ok(serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!("stored {KEY} did not match SiteProfile shape, using default: {err}");
        SiteProfile::default()
    }))
}

pub async fn put(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
    headers: HeaderMap,
    Json(Noted {
        body: profile,
        journal,
    }): Json<Noted<SiteProfile>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    profile.validate()?;
    let value = serde_json::to_value(&profile)
        .map_err(|_| ApiError::BadRequest("could not encode site profile".to_owned()))?;
    settings.put_noted(KEY, &value, note.as_ref()).await?;
    Ok(StatusCode::NO_CONTENT)
}
