//! The guestbook: the public wall of approved notes, a reader leaving one, and the owner's moderation.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::domain::GuestbookNote;
use crate::infra::guestbook::{PgGuestbook, StoredNote};
use crate::infra::notifications::{NotificationHub, PgNotificationRepository, insert_notification};
use crate::infra::ratelimit::{RateLimiter, client_ip};

const NOTES_PER_WINDOW: usize = 3;
const WINDOW: Duration = Duration::from_secs(600);

#[derive(Serialize)]
pub struct PublicNoteOut {
    id: Uuid,
    name: String,
    body: String,
    date: String,
}

impl From<StoredNote> for PublicNoteOut {
    fn from(stored: StoredNote) -> Self {
        Self {
            id: stored.id,
            name: stored.name,
            body: stored.body,
            date: stored.created_at.date().to_string(),
        }
    }
}

#[derive(Serialize)]
pub struct OwnerNoteOut {
    #[serde(flatten)]
    note: PublicNoteOut,
    email: Option<String>,
    approved: bool,
    /// The exact moment, so a removed note can be put back at its place.
    #[serde(with = "time::serde::rfc3339")]
    created_at: time::OffsetDateTime,
}

impl From<StoredNote> for OwnerNoteOut {
    fn from(stored: StoredNote) -> Self {
        let email = stored.email.clone();
        let approved = stored.approved;
        let created_at = stored.created_at;
        Self {
            note: stored.into(),
            email,
            approved,
            created_at,
        }
    }
}

#[derive(Deserialize)]
pub struct NoteIn {
    name: String,
    #[serde(default)]
    email: String,
    body: String,
    /// The hidden honeypot field: a person never fills it.
    #[serde(default)]
    website: String,
}

/// Approved notes, newest first.
pub async fn list(State(pool): State<PgPool>) -> Result<Json<Vec<PublicNoteOut>>, ApiError> {
    let notes = PgGuestbook::new(pool).list_approved().await?;
    Ok(Json(notes.into_iter().map(PublicNoteOut::from).collect()))
}

/// A reader leaves a note; it waits for the owner. A filled honeypot is answered like a success
/// so the bot does not learn it was caught.
pub async fn leave(
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    State(hub): State<NotificationHub>,
    headers: HeaderMap,
    Json(req): Json<NoteIn>,
) -> Result<StatusCode, ApiError> {
    if !req.website.trim().is_empty() {
        return Ok(StatusCode::ACCEPTED);
    }
    limiter
        .check(
            &format!("guestbook:{}", client_ip(&headers)),
            NOTES_PER_WINDOW,
            WINDOW,
        )
        .map_err(|retry_after| ApiError::TooManyRequests { retry_after })?;
    let note = GuestbookNote::parse(&req.name, &req.email, &req.body)?;
    PgGuestbook::new(pool.clone()).add(&note).await?;
    let notified = insert_notification(
        &PgNotificationRepository::new(pool),
        &hub,
        "guestbook_note",
        &format!("{} left a guestbook note", note.name()),
        "Waiting for you to read it",
        Some("/admin/guestbook"),
        None,
    )
    .await;
    if let Err(err) = notified {
        tracing::warn!("could not record the guestbook notification: {err}");
    }
    Ok(StatusCode::ACCEPTED)
}

/// Every note, waiting ones first, with the email (JWT-guarded).
pub async fn list_for_owner(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<OwnerNoteOut>>, ApiError> {
    let notes = PgGuestbook::new(pool).list_all().await?;
    Ok(Json(notes.into_iter().map(OwnerNoteOut::from).collect()))
}

pub async fn approve(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if PgGuestbook::new(pool).approve(id).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

/// Hides an approved note again. The Undo of approving one (docs/AGENT-PLAN.md §56); the page has no button for it.
pub async fn unapprove(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if PgGuestbook::new(pool).unapprove(id).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

#[derive(Deserialize)]
pub struct RestoreNoteIn {
    id: Uuid,
    name: String,
    email: Option<String>,
    body: String,
    approved: bool,
    #[serde(with = "time::serde::rfc3339")]
    created_at: time::OffsetDateTime,
}

/// Puts a removed note back as it was. The Undo of removing one; the page has no button for it.
pub async fn restore(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(note): Json<RestoreNoteIn>,
) -> Result<StatusCode, ApiError> {
    let stored = StoredNote {
        id: note.id,
        name: note.name,
        email: note.email,
        body: note.body,
        approved: note.approved,
        created_at: note.created_at,
    };
    if PgGuestbook::new(pool).restore(&stored).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::Conflict(
            "a note with that id is there already".to_owned(),
        ))
    }
}

pub async fn remove(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if PgGuestbook::new(pool).remove(id).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}
