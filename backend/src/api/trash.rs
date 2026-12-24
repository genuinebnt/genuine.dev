//! Library → Trash (`docs/redesign/AdminTools`, section 2): what was deleted in the last 30 days, to put back or erase.

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::JournalNote;
use crate::domain::trash::{KEEP_DAYS, days_left};
use crate::infra::cache::SharedContentRepo;
use crate::infra::storage::LocalDiskStorage;
use crate::infra::trash::{self, PutBack, Restored, Trashed};

/// What a delete route answers: the entry the deleted thing became, or nothing when it was gone already.
#[derive(Serialize)]
pub struct TrashedOut {
    pub trash_id: Option<Uuid>,
}

#[derive(Serialize)]
pub struct EntryOut {
    id: Uuid,
    what: String,
    title: String,
    place: String,
    bytes: Option<i64>,
    comes_back_with: String,
    #[serde(with = "time::serde::rfc3339")]
    deleted_at: OffsetDateTime,
    days_left: i64,
}

#[derive(Serialize)]
pub struct TrashOut {
    items: Vec<EntryOut>,
    keep_days: i64,
}

fn entry_out(entry: Trashed, now: OffsetDateTime) -> EntryOut {
    EntryOut {
        comes_back_with: entry.comes_back_with(),
        days_left: days_left(entry.deleted_at, now),
        id: entry.id,
        what: entry.what,
        title: entry.title,
        place: entry.place,
        bytes: entry.bytes,
        deleted_at: entry.deleted_at,
    }
}

/// `GET /api/admin/trash`.
pub async fn list(_user: AuthUser, State(pool): State<PgPool>) -> Result<Json<TrashOut>, ApiError> {
    let now = OffsetDateTime::now_utc();
    let items = trash::list(&pool).await?;
    Ok(Json(TrashOut {
        items: items
            .into_iter()
            .map(|entry| entry_out(entry, now))
            .collect(),
        keep_days: KEEP_DAYS,
    }))
}

#[derive(Deserialize, Default)]
pub struct RestoreIn {
    /// An Undo: a document goes back exactly as it was, live if it was live, instead of as a draft.
    #[serde(default)]
    as_it_was: bool,
    #[serde(default)]
    journal: Option<JournalNote>,
}

#[derive(Serialize)]
pub struct RestoredOut {
    slug: Option<String>,
    note: Option<String>,
}

/// `POST /api/admin/trash/{id}/restore`.
pub async fn restore(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(id): Path<Uuid>,
    headers: HeaderMap,
    body: Option<Json<RestoreIn>>,
) -> Result<Json<RestoredOut>, ApiError> {
    let RestoreIn { as_it_was, journal } = body.map(|Json(body)| body).unwrap_or_default();
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    let how = match as_it_was {
        true => PutBack::AsItWas,
        false => PutBack::AsDraft,
    };
    let outcome = match trash::restore(&pool, &uploads(), id, how, note.as_ref()).await? {
        Restored::Done(outcome) => outcome,
        Restored::NotThere => return Err(ApiError::NotFound),
        Restored::Refused(reason) => return Err(ApiError::Conflict(reason.to_owned())),
    };
    content_repo.invalidate_all().await;
    Ok(Json(RestoredOut {
        slug: outcome.slug,
        note: outcome.note,
    }))
}

/// `DELETE /api/admin/trash/{id}`: erases one thing now.
pub async fn erase(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if trash::erase(&pool, &uploads(), id).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

/// `DELETE /api/admin/trash`: erases everything in it now.
pub async fn empty(_user: AuthUser, State(pool): State<PgPool>) -> Result<StatusCode, ApiError> {
    let erased = trash::erase_all(&pool, &uploads()).await?;
    tracing::info!(erased, "the owner emptied the Trash");
    Ok(StatusCode::NO_CONTENT)
}

fn uploads() -> LocalDiskStorage {
    LocalDiskStorage::new(crate::config::upload_dir())
}
