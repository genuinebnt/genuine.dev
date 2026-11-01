//! Newsletter: JSON subscribe + HTML confirm/unsubscribe (clicked from emails).

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, State};
use axum::http::HeaderMap;
use axum::response::Html;
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::SubscriberRepository;
use crate::infra::ratelimit::{RateLimiter, client_ip};
use crate::infra::subscribers::PgSubscriberRepository;

#[derive(Deserialize)]
pub struct SubscribeReq {
    email: String,
    /// Honeypot — hidden in the UI, so a non-empty value means a bot.
    #[serde(default)]
    website: String,
}

pub async fn subscribe(
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(body): Json<SubscribeReq>,
) -> Result<Json<Value>, ApiError> {
    let confirm_msg = json!({ "message": "Check your email to confirm." });
    // Honeypot filled → silently drop (don't reveal the trap to the bot).
    if !body.website.trim().is_empty() {
        return Ok(Json(confirm_msg));
    }
    if !limiter.allow(
        &format!("subscribe:{}", client_ip(&headers)),
        5,
        Duration::from_secs(60),
    ) {
        return Err(ApiError::TooManyRequests);
    }
    let email = body.email.trim().to_lowercase();
    if !email.contains('@') || email.len() < 3 {
        return Err(ApiError::BadRequest("enter a valid email".to_owned()));
    }
    // subscribe() writes the row and the confirmation email's outbox entry in
    // one transaction; the outbox worker delivers it. Nothing is sent from the
    // request path any more, so a slow or refused mail server no longer blocks
    // this response or strands the subscriber.
    let (_token, already) = PgSubscriberRepository::new(pool).subscribe(&email).await?;
    if already {
        return Ok(Json(json!({ "message": "You're already subscribed." })));
    }
    Ok(Json(confirm_msg))
}

fn message_page(msg: &str) -> Html<String> {
    Html(format!(
        "<!doctype html><meta charset=utf-8><body style=\"background:#0d0f12;color:#e2e6ee;\
         font-family:monospace;padding:60px;text-align:center\"><p>{msg}</p>\
         <a style=\"color:#00d4a4\" href=\"/\">← home</a></body>"
    ))
}

pub async fn confirm(State(pool): State<PgPool>, Path(token): Path<String>) -> Html<String> {
    let ok = PgSubscriberRepository::new(pool)
        .confirm(&token)
        .await
        .unwrap_or(false);
    message_page(if ok {
        "Subscription confirmed — thanks!"
    } else {
        "Invalid or expired link."
    })
}

pub async fn unsubscribe(State(pool): State<PgPool>, Path(token): Path<String>) -> Html<String> {
    let ok = PgSubscriberRepository::new(pool)
        .unsubscribe(&token)
        .await
        .unwrap_or(false);
    message_page(if ok {
        "You've been unsubscribed."
    } else {
        "Invalid link."
    })
}

/// Confirmed subscribers, for the Settings rail and the Newsletter section.
pub async fn stats(_user: AuthUser, State(pool): State<PgPool>) -> Result<Json<Value>, ApiError> {
    let confirmed = PgSubscriberRepository::new(pool).count_confirmed().await?;
    Ok(Json(json!({ "confirmed": confirmed })))
}
