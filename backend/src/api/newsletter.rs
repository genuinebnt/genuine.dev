//! Newsletter: JSON subscribe, confirm and unsubscribe. The pages emails link to
//! are frontend routes that call these.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::app::ports::{ConfirmOutcome, SubscriberRepository};
use crate::infra::ratelimit::{RateLimiter, client_ip};
use crate::infra::subscribers::PgSubscriberRepository;

#[derive(Deserialize)]
pub struct SubscribeReq {
    email: String,
    /// Honeypot — hidden in the UI, so a non-empty value means a bot.
    #[serde(default)]
    website: String,
}

/// Where a subscribe request left the address.
#[derive(Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum SubscribeOut {
    /// A confirmation link was queued (again, if the address was already pending).
    CheckEmail,
    AlreadySubscribed,
}

pub async fn subscribe(
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(body): Json<SubscribeReq>,
) -> Result<Json<SubscribeOut>, ApiError> {
    // Honeypot filled → silently drop (don't reveal the trap to the bot).
    if !body.website.trim().is_empty() {
        return Ok(Json(SubscribeOut::CheckEmail));
    }
    limiter
        .check(
            &format!("subscribe:{}", client_ip(&headers)),
            5,
            Duration::from_secs(60),
        )
        .map_err(|retry_after| ApiError::TooManyRequests { retry_after })?;
    let email = body.email.trim().to_lowercase();
    if !email.contains('@') || email.len() < 3 {
        return Err(ApiError::BadRequest("enter a valid email".to_owned()));
    }
    // subscribe() writes the row and the confirmation email's outbox entry in
    // one transaction; the outbox worker delivers it. Nothing is sent from the
    // request path any more, so a slow or refused mail server no longer blocks
    // this response or strands the subscriber.
    let (_token, already) = PgSubscriberRepository::new(pool).subscribe(&email).await?;
    Ok(Json(if already {
        SubscribeOut::AlreadySubscribed
    } else {
        SubscribeOut::CheckEmail
    }))
}

/// What a confirmation link led to, for the page that asked.
#[derive(Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum ConfirmOut {
    Confirmed,
    /// Carries the address so the page can offer to send a fresh link.
    Expired {
        email: String,
    },
    Unknown,
}

/// Called by the frontend page the confirmation email links to, on the reader's
/// click rather than on load, so a mail scanner opening the link confirms nothing.
pub async fn confirm(
    State(pool): State<PgPool>,
    Path(token): Path<String>,
) -> Result<Json<ConfirmOut>, ApiError> {
    Ok(Json(
        match PgSubscriberRepository::new(pool).confirm(&token).await? {
            ConfirmOutcome::Confirmed => ConfirmOut::Confirmed,
            ConfirmOutcome::Expired { email } => ConfirmOut::Expired { email },
            ConfirmOutcome::Unknown => ConfirmOut::Unknown,
        },
    ))
}

pub async fn unsubscribe(
    State(pool): State<PgPool>,
    Path(token): Path<String>,
) -> Result<StatusCode, ApiError> {
    if PgSubscriberRepository::new(pool)
        .unsubscribe(&token)
        .await?
    {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}
