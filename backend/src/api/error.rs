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
    TooManyRequests,
    /// An upstream `AiProvider` call failed. Distinct from `Internal` so the
    /// admin UI can show "the AI provider failed" rather than a generic error.
    AiProvider(String),
    /// The `AiProvider` rate-limited this request — passed through as a real
    /// 429 rather than folded into `AiProvider`'s 502, so the client can tell
    /// "wait and retry" apart from "something is actually broken."
    AiRateLimited(String),
    Internal,
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, message) = match self {
            ApiError::NotFound => (StatusCode::NOT_FOUND, "not found".to_owned()),
            ApiError::Unauthorized => (StatusCode::UNAUTHORIZED, "unauthorized".to_owned()),
            ApiError::BadRequest(m) => (StatusCode::BAD_REQUEST, m),
            ApiError::TooManyRequests => (
                StatusCode::TOO_MANY_REQUESTS,
                "too many requests — slow down".to_owned(),
            ),
            ApiError::AiProvider(m) => (StatusCode::BAD_GATEWAY, m),
            ApiError::AiRateLimited(m) => (StatusCode::TOO_MANY_REQUESTS, m),
            ApiError::Internal => (
                StatusCode::INTERNAL_SERVER_ERROR,
                "internal error".to_owned(),
            ),
        };
        (status, Json(json!({ "error": message }))).into_response()
    }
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
            _ => {
                tracing::error!(error = %err, "internal error");
                ApiError::Internal
            }
        }
    }
}
