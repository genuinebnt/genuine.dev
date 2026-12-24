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
use crate::api::journal_note::{JournalNote, NoteOnly, Noted};
use crate::api::site_blob;
use crate::domain::GuestbookNote;
use crate::infra::cache::SharedSiteSettingsRepo;
use crate::infra::guestbook::{PgGuestbook, StoredNote};
use crate::infra::notifications::{
    NotificationHub, PgNotificationRepository, insert_notification_about, settle_and_refresh,
};
use crate::infra::ratelimit::{RateLimiter, client_ip};

const NOTES_PER_WINDOW: usize = 3;
const WINDOW: Duration = Duration::from_secs(600);

#[derive(Serialize)]
pub struct ReplyOut {
    body: String,
    date: String,
}

#[derive(Serialize)]
pub struct PublicNoteOut {
    id: Uuid,
    name: String,
    body: String,
    date: String,
    reply: Option<ReplyOut>,
}

impl From<StoredNote> for PublicNoteOut {
    fn from(stored: StoredNote) -> Self {
        Self {
            id: stored.id,
            name: stored.name,
            body: stored.body,
            date: stored.created_at.date().to_string(),
            reply: stored
                .reply
                .zip(stored.replied_at)
                .map(|(body, at)| ReplyOut {
                    body,
                    date: at.date().to_string(),
                }),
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
    /// The exact moment of the reply, so Undo can put it back as it was.
    #[serde(with = "time::serde::rfc3339::option")]
    replied_at: Option<time::OffsetDateTime>,
}

impl From<StoredNote> for OwnerNoteOut {
    fn from(stored: StoredNote) -> Self {
        let email = stored.email.clone();
        let approved = stored.approved;
        let created_at = stored.created_at;
        let replied_at = stored.replied_at;
        Self {
            note: stored.into(),
            email,
            approved,
            created_at,
            replied_at,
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
    State(settings): State<SharedSiteSettingsRepo>,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    State(hub): State<NotificationHub>,
    headers: HeaderMap,
    Json(req): Json<NoteIn>,
) -> Result<StatusCode, ApiError> {
    site_blob::require_feature(&settings, |features| features.guestbook).await?;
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
    let id = PgGuestbook::new(pool.clone()).add(&note).await?;
    let notified = insert_notification_about(
        &PgNotificationRepository::new(pool),
        &hub,
        id,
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
    State(hub): State<NotificationHub>,
    Path(id): Path<Uuid>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<StatusCode, ApiError> {
    let (journal, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    if PgGuestbook::new(pool.clone())
        .approve(id, journal.as_ref())
        .await?
    {
        settle_and_refresh(pool, &hub).await;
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
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<StatusCode, ApiError> {
    let (journal, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    if PgGuestbook::new(pool)
        .unapprove(id, journal.as_ref())
        .await?
    {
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
    #[serde(default)]
    reply: Option<String>,
    #[serde(default, with = "time::serde::rfc3339::option")]
    replied_at: Option<time::OffsetDateTime>,
}

/// Puts a removed note back as it was. The Undo of removing one; the page has no button for it.
pub async fn restore(
    _user: AuthUser,
    State(pool): State<PgPool>,
    headers: HeaderMap,
    Json(Noted {
        body: note,
        journal,
    }): Json<Noted<RestoreNoteIn>>,
) -> Result<StatusCode, ApiError> {
    let (journal, _) = JournalNote::resolve(journal, &headers)?;
    let stored = StoredNote {
        id: note.id,
        name: note.name,
        email: note.email,
        body: note.body,
        approved: note.approved,
        created_at: note.created_at,
        reply: note.reply,
        replied_at: note.replied_at,
    };
    if PgGuestbook::new(pool)
        .restore(&stored, journal.as_ref())
        .await?
    {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::Conflict(
            "a note with that id is there already".to_owned(),
        ))
    }
}

#[derive(Deserialize)]
pub struct ReplyIn {
    reply: String,
}

/// Answers a note in public, under it on the guestbook; an empty reply takes the answer back.
pub async fn reply(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
    Json(request): Json<ReplyIn>,
) -> Result<StatusCode, ApiError> {
    let reply = crate::domain::parse_guestbook_reply(&request.reply)?;
    if PgGuestbook::new(pool)
        .set_reply(id, reply.as_deref())
        .await?
    {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

pub async fn remove(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
    Path(id): Path<Uuid>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<StatusCode, ApiError> {
    let (journal, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    if PgGuestbook::new(pool.clone())
        .remove(id, journal.as_ref())
        .await?
    {
        settle_and_refresh(pool, &hub).await;
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}
