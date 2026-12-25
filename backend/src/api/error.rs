//! Web-layer error. Maps to an HTTP status + JSON body. Domain/infra `AppError`
//! converts into `ApiError::Internal` (logged) via `?`, so handlers stay terse.

use axum::Json;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde_json::json;

use crate::domain::{DomainError, Slug};
use crate::error::AppError;

#[derive(Debug)]
pub enum ApiError {
    NotFound,
    Unauthorized,
    BadRequest(String),
    /// The client hit a limit; `retry_after` is when it can try again.
    TooManyRequests {
        retry_after: std::time::Duration,
    },
    /// The page exists but isn't public: a draft or an unreleased post.
    Forbidden,
    /// The request is fine but clashes with what is happening now, e.g. a deploy is already running.
    Conflict(String),
    /// A save was made on top of a version of the document that has since been replaced from elsewhere.
    EditedElsewhere {
        current: crate::domain::DocumentVersion,
    },
    /// The page was retired on purpose; says when, and where to go instead.
    Gone(GoneNotice),
    /// A wrong passphrase; the form shows how many tries remain.
    LoginRefused {
        attempts_left: u32,
    },
    /// Too many wrong passphrases; the form says when it opens again.
    LoginLocked {
        retry_after: std::time::Duration,
    },
    /// An upstream `AiProvider` call failed. Distinct from `Internal` so the
    /// admin UI can show "the AI provider failed" rather than a generic error.
    AiProvider(String),
    /// The `AiProvider` rate-limited this request — passed through as a real
    /// 429 rather than folded into `AiProvider`'s 502, so the client can tell
    /// "wait and retry" apart from "something is actually broken."
    AiRateLimited(String),
    /// The assistant is carrying all it may right now; the message says what to do and the client is told when to try again.
    AssistantBusy {
        message: String,
        retry_after: std::time::Duration,
    },
    /// A switched-off feature or a spent monthly cap: the owner's own setting, so a
    /// 403 that says which, not a provider failure.
    AiPaused(String),
    /// A dependency the request needs is switched off or saturated; the message says what to do.
    Unavailable(String),
    Internal,
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        // Refusals the client acts on carry more than a message: what the form shows,
        // or when to come back.
        match self {
            ApiError::LoginRefused { attempts_left } => (
                StatusCode::UNAUTHORIZED,
                Json(json!({ "error": "wrong passphrase", "attempts_left": attempts_left })),
            )
                .into_response(),
            ApiError::LoginLocked { retry_after } => too_many_requests("locked", retry_after),
            ApiError::TooManyRequests { retry_after } => too_many_requests(
                "Too many requests at once. Wait a moment and try again.",
                retry_after,
            ),
            ApiError::EditedElsewhere { current } => (
                StatusCode::PRECONDITION_FAILED,
                Json(json!({
                    "error": "This document was saved from somewhere else since you opened it.",
                    "code": "edited_elsewhere",
                    "version": current.to_string(),
                    "saved_at": current.saved_at().unix_timestamp(),
                })),
            )
                .into_response(),
            ApiError::Gone(notice) => (StatusCode::GONE, Json(notice)).into_response(),
            ApiError::NotFound => message(StatusCode::NOT_FOUND, "This could not be found"),
            ApiError::Unauthorized => message(
                StatusCode::UNAUTHORIZED,
                "You are signed out. Sign in again and retry",
            ),
            ApiError::Forbidden => message(StatusCode::FORBIDDEN, "This is not public"),
            ApiError::Conflict(m) => message(StatusCode::CONFLICT, &m),
            ApiError::BadRequest(m) => message(StatusCode::BAD_REQUEST, &m),
            ApiError::AiProvider(m) => message(StatusCode::BAD_GATEWAY, &m),
            ApiError::AiRateLimited(m) => message(StatusCode::TOO_MANY_REQUESTS, &m),
            ApiError::AssistantBusy {
                message,
                retry_after,
            } => too_many_requests(&message, retry_after),
            ApiError::AiPaused(m) => message(StatusCode::FORBIDDEN, &m),
            ApiError::Unavailable(m) => message(StatusCode::SERVICE_UNAVAILABLE, &m),
            ApiError::Internal => message(
                StatusCode::INTERNAL_SERVER_ERROR,
                "Something went wrong on the server. Try again in a moment.",
            ),
        }
    }
}

fn message(status: StatusCode, text: &str) -> Response {
    (status, Json(json!({ "error": sentence(text) }))).into_response()
}

/// An error's words as a sentence of its own, which is how every screen shows them: rules in the domain are worded to follow
/// another ("a title needs a letter or digit"). A name from the code at the start (`max_tokens`) keeps its spelling.
fn sentence(text: &str) -> String {
    let text = text.trim();
    let first_word = text.split_whitespace().next().unwrap_or_default();
    let is_word = first_word
        .trim_end_matches([',', '\'', ':'])
        .chars()
        .all(|c| c.is_alphabetic() || matches!(c, '\'' | '’' | '-'));
    let mut letters = text.chars();
    let mut said = match letters.next() {
        Some(first) if is_word => first.to_uppercase().chain(letters).collect(),
        _ => text.to_owned(),
    };
    if said.ends_with(|c: char| c.is_alphanumeric() || matches!(c, ')' | '"' | '”' | '`' | '\''))
    {
        said.push('.');
    }
    said
}

/// A 429 that says when to come back, in the header and in the body.
fn too_many_requests(message: &str, retry_after: std::time::Duration) -> Response {
    let seconds = retry_after.as_secs().max(1);
    (
        StatusCode::TOO_MANY_REQUESTS,
        [(axum::http::header::RETRY_AFTER, seconds.to_string())],
        Json(json!({ "error": message, "retry_after_secs": seconds })),
    )
        .into_response()
}

/// What a retired page's 410 tells the reader.
#[derive(Debug, serde::Serialize)]
pub struct GoneNotice {
    pub title: String,
    pub retired_on: String,
    pub note: Option<String>,
    pub see: Option<crate::domain::RetirementLink>,
}

/// A domain validation failure reaching the web edge directly (not wrapped in
/// `AppError` first) — a caller's fault either way, so it maps the same as
/// `AppError::Validation`.
impl From<DomainError> for ApiError {
    fn from(err: DomainError) -> Self {
        match err {
            DomainError::Validation(message) => ApiError::BadRequest(message),
        }
    }
}

/// Parses a raw path/query slug for a read, treating anything unparsable as a
/// plain miss rather than a validation error — a malformed slug can't match
/// any stored row either way, so it isn't the caller's fault to be told about,
/// it's just another 404. Used at every read boundary that takes a slug
/// straight off the URL (`admin::get`/`delete`, `content::*`, `ai::settings`).
pub fn parse_slug_or_404(raw: &str) -> Result<Slug, ApiError> {
    Slug::parse(raw).map_err(|_| ApiError::NotFound)
}

impl ApiError {
    /// What went wrong in words, for a place that keeps it instead of answering with it.
    pub fn words(&self) -> String {
        match self {
            ApiError::Conflict(m)
            | ApiError::BadRequest(m)
            | ApiError::AiProvider(m)
            | ApiError::AiRateLimited(m)
            | ApiError::AiPaused(m)
            | ApiError::Unavailable(m)
            | ApiError::AssistantBusy { message: m, .. } => m.clone(),
            ApiError::NotFound => "What it was about is gone.".to_owned(),
            _ => "Something went wrong on the server.".to_owned(),
        }
    }
}

impl From<AppError> for ApiError {
    fn from(err: AppError) -> Self {
        match err {
            // A rejected input is the caller's fault: answer 4xx and don't log it as
            // an internal error.
            AppError::Validation(message) => ApiError::BadRequest(message),
            AppError::Ai(message) => {
                tracing::warn!(error = %message, "AI provider call failed");
                ApiError::AiProvider(message)
            }
            // Expected/transient, not a bug — info, not warn/error.
            AppError::AiRateLimited(message) => {
                tracing::info!(error = %message, "AI provider rate-limited a request");
                ApiError::AiRateLimited(message)
            }
            AppError::AiPaused(message) => ApiError::AiPaused(message),
            AppError::Busy(message) => ApiError::Unavailable(message),
            AppError::EditedElsewhere { current } => ApiError::EditedElsewhere { current },
            _ => {
                tracing::error!(error = %err, "internal error");
                ApiError::Internal
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::DocumentVersion;

    #[tokio::test]
    async fn a_save_on_a_replaced_version_is_a_typed_precondition_failure() {
        let current = DocumentVersion::parse("1766000000123456").unwrap();
        let response = ApiError::EditedElsewhere { current }.into_response();
        assert_eq!(response.status(), StatusCode::PRECONDITION_FAILED);
        let body = axum::body::to_bytes(response.into_body(), usize::MAX)
            .await
            .unwrap();
        let body: serde_json::Value = serde_json::from_slice(&body).unwrap();
        assert_eq!(body["code"], "edited_elsewhere");
        assert_eq!(body["version"], "1766000000123456");
        assert_eq!(body["saved_at"], 1_766_000_000);
    }

    #[test]
    fn an_error_is_said_as_a_whole_sentence() {
        assert_eq!(
            sentence("a title needs a letter or digit"),
            "A title needs a letter or digit."
        );
        assert_eq!(sentence("Already said well."), "Already said well.");
        assert_eq!(sentence("which one?"), "Which one?");
    }

    #[test]
    fn a_name_from_the_code_keeps_its_spelling() {
        assert_eq!(sentence("max_tokens is too low"), "max_tokens is too low.");
        assert_eq!(sentence("`dark` is not a theme"), "`dark` is not a theme.");
    }
}
