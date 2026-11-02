//! "What changed" notes: the owner adds and removes them on a published document; readers
//! get them with the document (`content::get_doc`).

use axum::Json;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::ContentRepository;
use crate::domain::{ChangeNote, Document, DomainError, Status};
use crate::infra::cache::SharedContentRepo;
use crate::infra::changes::{PgDocumentChanges, StoredChange};

/// One note as the reader and the editor see it.
#[derive(Serialize)]
pub struct ChangeOut {
    id: Uuid,
    /// `YYYY-MM-DD`, the day it shows under.
    date: String,
    note: String,
    /// When it was written, to tell whether a reader read the page before it.
    #[serde(with = "time::serde::rfc3339")]
    at: OffsetDateTime,
}

impl From<StoredChange> for ChangeOut {
    fn from(change: StoredChange) -> Self {
        Self {
            id: change.id,
            date: change.noted_on.to_string(),
            note: change.note,
            at: change.created_at,
        }
    }
}

#[derive(Deserialize)]
pub struct ChangeIn {
    note: String,
}

async fn document(content: &SharedContentRepo, slug: &str) -> Result<Document, ApiError> {
    let slug = crate::api::parse_slug_or_404(slug)?;
    content.get_by_slug(&slug).await?.ok_or(ApiError::NotFound)
}

pub async fn list(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content): State<SharedContentRepo>,
    Path(slug): Path<String>,
) -> Result<Json<Vec<ChangeOut>>, ApiError> {
    let doc = document(&content, &slug).await?;
    let changes = PgDocumentChanges::new(pool).list(doc.id).await?;
    Ok(Json(changes.into_iter().map(ChangeOut::from).collect()))
}

pub async fn add(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content): State<SharedContentRepo>,
    Path(slug): Path<String>,
    Json(req): Json<ChangeIn>,
) -> Result<Json<ChangeOut>, ApiError> {
    let doc = document(&content, &slug).await?;
    // Before publication there is no reader to tell, and the first entry of the list is
    // always "Published." on the publication day.
    if doc.status() != Status::Published {
        return Err(
            DomainError::Validation("change notes are for published documents".to_owned()).into(),
        );
    }
    let note = ChangeNote::parse(&req.note)?;
    let change = PgDocumentChanges::new(pool)
        .add(doc.id, &note, OffsetDateTime::now_utc())
        .await?;
    Ok(Json(change.into()))
}

pub async fn remove(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content): State<SharedContentRepo>,
    Path((slug, id)): Path<(String, Uuid)>,
) -> Result<StatusCode, ApiError> {
    let doc = document(&content, &slug).await?;
    if PgDocumentChanges::new(pool).remove(doc.id, id).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}
