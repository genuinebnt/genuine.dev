//! What the owner cut from a document, kept beside it (EditorRoom board, section 3). The editor adds a cutting when a paragraph
//! or block leaves the page, and takes it off again when the words come back; nothing here is ever served to readers.

use axum::Json;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::auth::AuthUser;
use crate::api::{ApiError, parse_slug_or_404};
use crate::infra::cuttings::{self, Cutting, NewCutting};

/// The longest text one cutting holds: a long section with its code. History's versions keep anything larger.
const MAX_CHARS: usize = 60_000;
/// The longest heading, block opening or origin that says where a cutting came from.
const MAX_PLACE_CHARS: usize = 400;

#[derive(Serialize)]
pub struct CuttingOut {
    id: Uuid,
    markdown: String,
    section: String,
    after: String,
    origin: Option<String>,
    #[serde(with = "time::serde::rfc3339")]
    cut_at: OffsetDateTime,
}

impl From<Cutting> for CuttingOut {
    fn from(cutting: Cutting) -> Self {
        Self {
            id: cutting.id,
            markdown: cutting.body_markdown,
            section: cutting.section,
            after: cutting.after_text,
            origin: cutting.origin,
            cut_at: cutting.created_at,
        }
    }
}

pub async fn list(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(slug): Path<String>,
) -> Result<Json<Vec<CuttingOut>>, ApiError> {
    let slug = parse_slug_or_404(&slug)?;
    let kept = cuttings::list(&pool, slug.as_str()).await?;
    Ok(Json(kept.into_iter().map(CuttingOut::from).collect()))
}

#[derive(Deserialize)]
pub struct KeepReq {
    markdown: String,
    #[serde(default)]
    section: String,
    #[serde(default)]
    after: String,
    #[serde(default)]
    origin: Option<String>,
}

pub async fn keep(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path((slug, id)): Path<(String, Uuid)>,
    Json(req): Json<KeepReq>,
) -> Result<StatusCode, ApiError> {
    let slug = parse_slug_or_404(&slug)?;
    if req.markdown.trim().is_empty() {
        return Err(ApiError::BadRequest("a cutting needs its text".to_owned()));
    }
    let too_long = |text: &str, most: usize| text.chars().count() > most;
    if too_long(&req.markdown, MAX_CHARS) {
        return Err(ApiError::BadRequest(format!(
            "a cutting holds at most {MAX_CHARS} characters"
        )));
    }
    if [&req.section, &req.after]
        .into_iter()
        .chain(req.origin.as_ref())
        .any(|text| too_long(text, MAX_PLACE_CHARS))
    {
        return Err(ApiError::BadRequest(format!(
            "where a cutting came from is said in at most {MAX_PLACE_CHARS} characters"
        )));
    }
    let cutting = NewCutting {
        id,
        body_markdown: req.markdown,
        section: req.section,
        after_text: req.after,
        origin: req.origin,
    };
    if cuttings::keep(&pool, slug.as_str(), &cutting).await? {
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
    if cuttings::remove(&pool, slug.as_str(), id).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}
