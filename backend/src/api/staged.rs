//! Edits the assistant staged for a live post. The editor reads them when it opens the post, shows each as a rewrite card and
//! removes it once the owner applies or dismisses the card; the assistant's `docs.replace_text` adds one instead of saving.

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::auth::AuthUser;
use crate::api::{ApiError, parse_slug_or_404};
use crate::app::ports::ContentRepository;
use crate::infra::agent::staged::{self, Staged};
use crate::infra::cache::SharedContentRepo;

/// The longest quote or replacement one staged edit holds, as the save route's body is bounded in practice.
const MAX_CHARS: usize = 20_000;

#[derive(Serialize)]
pub struct StagedOut {
    id: Uuid,
    quote: String,
    replacement: String,
    #[serde(with = "time::serde::rfc3339")]
    staged_at: OffsetDateTime,
}

impl From<Staged> for StagedOut {
    fn from(edit: Staged) -> Self {
        Self {
            id: edit.id,
            quote: edit.quote,
            replacement: edit.replacement,
            staged_at: edit.created_at,
        }
    }
}

pub async fn list(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(slug): Path<String>,
) -> Result<Json<Vec<StagedOut>>, ApiError> {
    let edits = staged::list(&pool, &slug).await?;
    Ok(Json(edits.into_iter().map(StagedOut::from).collect()))
}

#[derive(Deserialize)]
pub struct StageReq {
    quote: String,
    replacement: String,
}

pub async fn add(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    Json(req): Json<StageReq>,
) -> Result<(StatusCode, Json<StagedOut>), ApiError> {
    if req.quote.is_empty() || req.quote == req.replacement {
        return Err(ApiError::BadRequest(
            "an edit needs words to replace, and different words to put in".to_owned(),
        ));
    }
    if req.quote.chars().count() > MAX_CHARS || req.replacement.chars().count() > MAX_CHARS {
        return Err(ApiError::BadRequest(format!(
            "an edit holds at most {MAX_CHARS} characters"
        )));
    }
    let parsed = parse_slug_or_404(&slug)?;
    if content_repo.get_by_slug(&parsed).await?.is_none() {
        return Err(ApiError::NotFound);
    }
    let run = headers
        .get(crate::infra::agent::ASSISTANT_RUN_HEADER)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| Uuid::parse_str(value.trim()).ok());
    let edit = staged::add(&pool, &slug, &req.quote, &req.replacement, run).await?;
    Ok((StatusCode::CREATED, Json(edit.into())))
}

pub async fn remove(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path((slug, id)): Path<(String, Uuid)>,
) -> Result<StatusCode, ApiError> {
    if !staged::remove(&pool, &slug, id).await? {
        return Err(ApiError::NotFound);
    }
    Ok(StatusCode::NO_CONTENT)
}
