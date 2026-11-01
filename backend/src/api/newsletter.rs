//! Newsletter: JSON subscribe + HTML confirm/unsubscribe (clicked from emails).

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::Html;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{Email, Mailer, SubscriberRepository};
use crate::infra::email_templates::{self, RenderedEmail, Scheme};
use crate::infra::mailer::{AppMailer, test_recipient};
use crate::infra::newsletter;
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

/// RFC 8058 one-click unsubscribe: the POST a mail client sends from its own
/// unsubscribe button, using the `List-Unsubscribe` header's URL.
pub async fn unsubscribe_one_click(
    State(pool): State<PgPool>,
    Path(token): Path<String>,
) -> StatusCode {
    match PgSubscriberRepository::new(pool).unsubscribe(&token).await {
        Ok(_) => StatusCode::OK,
        Err(err) => {
            tracing::warn!("one-click unsubscribe failed: {err}");
            StatusCode::INTERNAL_SERVER_ERROR
        }
    }
}

/// The "<Topic> posts only" link: narrows a subscription to one topic, or back to
/// everything with `all`.
pub async fn topics(
    State(pool): State<PgPool>,
    Path((token, topic)): Path<(String, String)>,
) -> Html<String> {
    let valid = !topic.is_empty()
        && topic.len() <= 40
        && topic
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
    if !valid {
        return message_page("Invalid link.");
    }
    let only = (topic != "all").then_some(topic.as_str());
    let ok = PgSubscriberRepository::new(pool)
        .set_topics(&token, only)
        .await
        .unwrap_or(false);
    if !ok {
        return message_page("Invalid link.");
    }
    match only {
        Some(topic) => Html(format!(
            "<!doctype html><meta charset=utf-8><body style=\"background:#0d0f12;color:#e2e6ee;\
             font-family:monospace;padding:60px;text-align:center\"><p>You'll only get {label} posts now.</p>\
             <a style=\"color:#00d4a4\" href=\"/newsletter/topics/{token}/all\">Get every post again</a></body>",
            label = email_templates::topic_label(topic),
        )),
        None => message_page("You'll get every post again."),
    }
}

#[derive(Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
pub enum Template {
    NewPost,
    Confirm,
}

#[derive(Deserialize)]
pub struct TemplateQuery {
    template: Template,
}

/// A rendering for the Settings preview: one per scheme, since the preview shows a
/// light and a dark mail client side by side.
#[derive(Serialize)]
pub struct Preview {
    subject: String,
    preheader: String,
    light: String,
    dark: String,
    /// Where "Send test" goes, or `None` when it can't send.
    test_to: Option<String>,
}

/// Placeholder recipient shown in previews; never sent to.
const SAMPLE_ADDRESS: &str = "you@example.com";
/// Previews and tests carry a token no subscriber has, so their links lead nowhere.
const SAMPLE_TOKEN: &str = "preview";

async fn render(
    pool: &PgPool,
    template: Template,
    scheme: Scheme,
) -> Result<RenderedEmail, ApiError> {
    let site = newsletter::site(pool).await?;
    match template {
        Template::Confirm => Ok(email_templates::confirm(
            &site,
            SAMPLE_ADDRESS,
            SAMPLE_TOKEN,
            scheme,
        )),
        Template::NewPost => {
            let post = match newsletter::latest_post_slug(pool).await? {
                Some(slug) => newsletter::post_mail(pool, &slug).await?,
                None => None,
            }
            .ok_or_else(|| {
                ApiError::BadRequest("publish a post to preview this email".to_owned())
            })?;
            Ok(email_templates::new_post(
                &site,
                &post,
                SAMPLE_TOKEN,
                scheme,
            ))
        }
    }
}

/// The email a template sends, rendered with the latest post, in both schemes.
pub async fn preview(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<TemplateQuery>,
) -> Result<Json<Preview>, ApiError> {
    let light = render(&pool, query.template, Scheme::Light).await?;
    let dark = render(&pool, query.template, Scheme::Dark).await?;
    Ok(Json(Preview {
        subject: light.subject,
        preheader: light.preheader,
        light: light.html,
        dark: dark.html,
        test_to: test_recipient(),
    }))
}

/// Sends a template, exactly as subscribers get it, to the owner's own address.
pub async fn send_test(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(query): Json<TemplateQuery>,
) -> Result<Json<Value>, ApiError> {
    let to = test_recipient()
        .ok_or_else(|| ApiError::BadRequest("set MAIL_FROM to send a test".to_owned()))?;
    let rendered = render(&pool, query.template, Scheme::Auto).await?;
    let email = Email {
        to: to.clone(),
        subject: format!("[Test] {}", rendered.subject),
        text: rendered.text,
        html: Some(rendered.html),
        unsubscribe_url: None,
    };
    AppMailer::from_env().send(&email).await?;
    Ok(Json(json!({ "sent_to": to })))
}

/// Confirmed subscribers, for the Settings rail and the Newsletter section.
pub async fn stats(_user: AuthUser, State(pool): State<PgPool>) -> Result<Json<Value>, ApiError> {
    let confirmed = PgSubscriberRepository::new(pool).count_confirmed().await?;
    Ok(Json(json!({ "confirmed": confirmed })))
}
