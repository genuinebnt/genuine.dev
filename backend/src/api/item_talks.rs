//! What was said about an item of a post in the editor, kept so that its versions are still there tomorrow (AskOnItem board).
//! The editor writes a talk after each turn and reads all of them when it opens a post; nothing here is ever served to readers.

use axum::Json;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

use crate::api::auth::AuthUser;
use crate::api::{ApiError, parse_slug_or_404};
use crate::infra::item_talks::{self, ItemTalk};

/// The longest talk as JSON: some ten versions of a large drawing.
const MAX_BYTES: usize = 1_000_000;

#[derive(Serialize)]
pub struct ItemTalkOut {
    id: Uuid,
    talk: Value,
}

pub async fn list(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(slug): Path<String>,
) -> Result<Json<Vec<ItemTalkOut>>, ApiError> {
    let slug = parse_slug_or_404(&slug)?;
    let kept = item_talks::list(&pool, slug.as_str()).await?;
    Ok(Json(
        kept.into_iter()
            .map(|ItemTalk { id, talk }| ItemTalkOut { id, talk })
            .collect(),
    ))
}

#[derive(Deserialize)]
pub struct KeepReq {
    talk: Value,
}

pub async fn keep(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path((slug, id)): Path<(String, Uuid)>,
    Json(KeepReq { talk }): Json<KeepReq>,
) -> Result<StatusCode, ApiError> {
    let slug = parse_slug_or_404(&slug)?;
    if !talk.is_object() {
        return Err(ApiError::BadRequest("a talk is an object".to_owned()));
    }
    if talk.to_string().len() > MAX_BYTES {
        return Err(ApiError::BadRequest(format!(
            "a talk holds at most {MAX_BYTES} bytes"
        )));
    }
    if item_talks::keep(&pool, slug.as_str(), &ItemTalk { id, talk }).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

pub async fn remove(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path((slug, id)): Path<(String, Uuid)>,
) -> Result<StatusCode, ApiError> {
    let slug = parse_slug_or_404(&slug)?;
    if item_talks::remove(&pool, slug.as_str(), id).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}
