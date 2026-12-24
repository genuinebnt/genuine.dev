//! Settings → Sample content: show or hide the built-in demo posts, wiki and activity.

use axum::Json;
use axum::extract::State;
use axum::http::HeaderMap;
use serde::Deserialize;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::featured;
use crate::api::journal_note::{JournalNote, Noted};
use crate::api::state::AppState;
use crate::app::ports::ChangeNote;
use crate::infra::seed_control::{self, SeedImpact, SeedOverview};

pub async fn get(
    _user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<SeedOverview>, ApiError> {
    Ok(Json(seed_control::overview(&state.pool).await?))
}

/// What hiding would remove and keep. A GET so it is neither audited as a change nor able to change anything.
pub async fn preview_hide(
    _user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<SeedImpact>, ApiError> {
    Ok(Json(seed_control::preview_hide(&state.pool).await?))
}

#[derive(Deserialize)]
pub struct ChoiceRequest {
    enabled: bool,
}

pub async fn put(
    _user: AuthUser,
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(Noted { body, journal }): Json<Noted<ChoiceRequest>>,
) -> Result<Json<SeedOverview>, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    if body.enabled {
        show(&state, note.as_ref()).await?;
    } else {
        hide(&state, note.as_ref()).await?;
    }
    state.content_repo.invalidate_all().await;
    Ok(Json(seed_control::overview(&state.pool).await?))
}

async fn hide(state: &AppState, note: Option<&ChangeNote>) -> Result<(), ApiError> {
    let removed = seed_control::hide(&state.pool, note).await?;
    let mut featured_list = featured::load(&state.site_settings).await?;
    let (gone, kept): (Vec<String>, Vec<String>) = featured_list
        .slugs
        .into_iter()
        .partition(|slug| removed.removed_slugs.contains(slug));
    featured_list.slugs = kept;
    featured::store(&state.site_settings, &featured_list, None).await?;
    let mut choice = seed_control::choice(&state.pool).await?;
    choice.featured_removed = gone;
    seed_control::record_choice(&state.pool, &choice, None).await?;
    Ok(())
}

async fn show(state: &AppState, note: Option<&ChangeNote>) -> Result<(), ApiError> {
    let mut choice = seed_control::choice(&state.pool).await?;
    choice.enabled = true;
    choice.decided = true;
    seed_control::record_choice(&state.pool, &choice, note).await?;
    seed_control::apply_choice(&state.pool).await?;

    let mut featured_list = featured::load(&state.site_settings).await?;
    for slug in std::mem::take(&mut choice.featured_removed) {
        let mut candidate = featured_list.clone();
        candidate.slugs.push(slug.clone());
        let exists = seed_control::document_exists(&state.pool, &slug).await?;
        if exists && !featured_list.slugs.contains(&slug) && candidate.validate().is_ok() {
            featured_list = candidate;
        }
    }
    featured::store(&state.site_settings, &featured_list, None).await?;
    seed_control::record_choice(&state.pool, &choice, None).await?;
    Ok(())
}
