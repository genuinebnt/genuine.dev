//! Home's featured articles: a public read (Home renders the lead from it) and JWT-guarded
//! writes: the whole ordered list from Settings, or one article's switch (also applied by the
//! editor's save).

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::Deserialize;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, Noted};
use crate::app::ports::{ChangeNote, SiteSettingsRepository};
use crate::domain::FeaturedPosts;
use crate::infra::cache::SharedSiteSettingsRepo;

const KEY: &str = FeaturedPosts::SETTINGS_KEY;

pub async fn get(
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<FeaturedPosts>, ApiError> {
    Ok(Json(load(&settings).await?))
}

pub(crate) async fn load(settings: &SharedSiteSettingsRepo) -> Result<FeaturedPosts, ApiError> {
    let Some(value) = settings.get(KEY).await? else {
        return Ok(FeaturedPosts::default());
    };
    Ok(serde_json::from_value(value).unwrap_or_else(|err| {
        tracing::warn!("stored {KEY} did not match FeaturedPosts shape, using empty: {err}");
        FeaturedPosts::default()
    }))
}

pub(crate) async fn store(
    settings: &SharedSiteSettingsRepo,
    posts: &FeaturedPosts,
    note: Option<&ChangeNote>,
) -> Result<(), ApiError> {
    posts.validate()?;
    let value = serde_json::to_value(posts)
        .map_err(|_| ApiError::BadRequest("could not encode featured articles".to_owned()))?;
    settings.put_noted(KEY, &value, note).await?;
    Ok(())
}

/// Applies the editor's "Feature on home" switch to the stored list.
pub(crate) async fn set_featured(
    settings: &SharedSiteSettingsRepo,
    slug: &str,
    featured: bool,
) -> Result<FeaturedPosts, ApiError> {
    let mut posts = load(settings).await?;
    posts.set_featured(slug, featured);
    store(settings, &posts, None).await?;
    Ok(posts)
}

/// Replaces the whole list: the order is the Settings page's drag order.
pub async fn put(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
    headers: HeaderMap,
    Json(Noted {
        body: posts,
        journal,
    }): Json<Noted<FeaturedPosts>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    store(&settings, &posts, note.as_ref()).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct FeatureReq {
    featured: bool,
}

/// The editor's "Feature on home" switch: adds the article at the end or removes it, leaving
/// the order of the others alone.
pub async fn put_one(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
    Path(slug): Path<String>,
    Json(req): Json<FeatureReq>,
) -> Result<Json<FeaturedPosts>, ApiError> {
    Ok(Json(set_featured(&settings, &slug, req.featured).await?))
}
