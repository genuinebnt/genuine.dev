//! Settings → Settings history: the recent changes to the owner's settings, and Undo for the
//! newest change to each.

use axum::Json;
use axum::extract::{Path, Query, State};
use axum::http::StatusCode;
use serde::Deserialize;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::state::AppState;
use crate::app::ports::SiteSettingsRepository;
use crate::infra::settings_history::{self, Change};

const DEFAULT_LIMIT: i64 = 60;

#[derive(Deserialize)]
pub struct ListQuery {
    limit: Option<i64>,
}

pub async fn list(
    _user: AuthUser,
    State(state): State<AppState>,
    Query(query): Query<ListQuery>,
) -> Result<Json<Vec<Change>>, ApiError> {
    let limit = query.limit.unwrap_or(DEFAULT_LIMIT).clamp(1, 200);
    Ok(Json(settings_history::recent(&state.pool, limit).await?))
}

/// Puts the value a change replaced back. The undo is itself a change, so it can be undone too.
pub async fn undo(
    _user: AuthUser,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let change = settings_history::find(&state.pool, id)
        .await?
        .ok_or(ApiError::NotFound)?;
    if !change.undoable {
        return Err(ApiError::Conflict(
            "a newer change to this setting exists; undo that one first".to_owned(),
        ));
    }
    match &change.before {
        Some(before) => state.site_settings.put(&change.key, before).await?,
        None => {
            state.site_settings.delete(&change.key).await?;
            settings_history::forget(&state.pool, change.id).await?;
        }
    }
    Ok(StatusCode::NO_CONTENT)
}
