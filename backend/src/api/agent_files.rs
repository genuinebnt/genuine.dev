//! The files the owner hands the assistant and the words they say to it. An attached file is private: only the owner can open
//! it, until they let the assistant copy a picture into the media library. A recording is turned into words and dropped.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::Router;
use axum::body::Bytes;
use axum::extract::{DefaultBodyLimit, Multipart, Path, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::ai::{REQUEST_BUDGET, check_ai_rate_limit, load, within_budget};
use super::auth::AuthUser;
use super::journal_note::{JournalNote, NoteOnly};
use super::{ApiError, AppState};
use crate::domain::AiFeature;
use crate::domain::attached_file::{AttachedFile, FileKind, MAX_FILE_BYTES};
use crate::domain::voice_clip::{self, VoiceClip};
use crate::infra::agent::files::{self, FileRow};
use crate::infra::ai::{self, hearing};
use crate::infra::ai_usage::{self, Call};
use crate::infra::cache::SharedSiteSettingsRepo;
use crate::infra::ratelimit::RateLimiter;

const FILES: &str = "/admin/agent/files";
const FILE: &str = "/admin/agent/files/{id}";
const TO_LIBRARY: &str = "/admin/agent/files/{id}/library";
const TRANSCRIBE: &str = "/admin/ai/transcribe";

/// What multipart adds around the file itself.
const MULTIPART_OVERHEAD: usize = 64 * 1024;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route(
            FILES,
            post(attach).layer(DefaultBodyLimit::max(MAX_FILE_BYTES + MULTIPART_OVERHEAD)),
        )
        .route(FILE, get(open).delete(discard))
        .route(TO_LIBRARY, post(to_library))
        .route(
            TRANSCRIBE,
            post(transcribe).layer(DefaultBodyLimit::max(voice_clip::MAX_BYTES)),
        )
}

/// Keeps one file for a message about to be sent. One that is never sent is deleted after a day.
async fn attach(
    _user: AuthUser,
    State(pool): State<PgPool>,
    mut multipart: Multipart,
) -> Result<Json<FileRow>, ApiError> {
    let unreadable =
        |_| ApiError::BadRequest("the file did not arrive whole, or it is over 10 MB".to_owned());
    let field = multipart
        .next_field()
        .await
        .map_err(unreadable)?
        .ok_or_else(|| ApiError::BadRequest("no file in the request".to_owned()))?;
    let name = field.file_name().unwrap_or_default().to_owned();
    let content = field.bytes().await.map_err(unreadable)?;
    let file = AttachedFile::parse(&name, content.to_vec())?;
    Ok(Json(files::store(&pool, &file).await?))
}

/// The file itself, for the owner's own screen.
async fn open(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<Response, ApiError> {
    let (_, media_type, content) = files::read(&pool, id).await?.ok_or(ApiError::NotFound)?;
    Ok((
        [
            (header::CONTENT_TYPE, media_type),
            (header::CACHE_CONTROL, "private, no-store".to_owned()),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff".to_owned()),
        ],
        content,
    )
        .into_response())
}

/// Forgets a file taken off a message before it was sent. One that was sent stays with its conversation.
async fn discard(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    files::discard_unsent(&pool, id).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Serialize)]
struct InLibrary {
    url: String,
}

/// Copies an attached picture into the media library, where a post can show it.
async fn to_library(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(site_settings): State<SharedSiteSettingsRepo>,
    Path(id): Path<Uuid>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<Json<InLibrary>, ApiError> {
    let (note, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    let (name, _, content) = files::read(&pool, id).await?.ok_or(ApiError::NotFound)?;
    if !FileKind::sniff(&content).is_some_and(FileKind::is_picture) {
        return Err(ApiError::BadRequest(format!("{name} is not a picture")));
    }
    let url =
        super::admin::save_image(&pool, &site_settings, &content, &name, note.as_ref()).await?;
    Ok(Json(InLibrary { url }))
}

#[derive(Serialize)]
struct Heard {
    /// What was said; empty when there were no words.
    text: String,
}

/// Turns a recording into words for the owner to check. The recording goes to the model's provider and is neither stored
/// nor logged here.
async fn transcribe(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    recording: Bytes,
) -> Result<Json<Heard>, ApiError> {
    check_ai_rate_limit(&limiter, &headers, "speech", 20, Duration::from_secs(60))?;
    let clip = VoiceClip::parse(recording.to_vec())?;
    ai_usage::admit(&pool, AiFeature::Agent).await?;
    let settings = load(&pool).await?;
    let extras = ai::load_extra_models(&pool).await?;
    let listener = hearing::listener(&settings, &extras).await.ok_or_else(|| {
        ApiError::BadRequest(
            "None of your models can listen. Add one that takes audio in Settings → AI, or use your keyboard's own microphone."
                .to_owned(),
        )
    })?;
    let vocabulary = crate::infra::vocabulary::of_the_site(&pool).await?;
    let call = Call::owners(&pool, AiFeature::Agent, "Speech to text");
    let heard = within_budget(REQUEST_BUDGET, async {
        Ok(hearing::transcribe(&listener, clip, &vocabulary, &call).await?)
    })
    .await?;
    Ok(Json(Heard { text: heard.text }))
}
