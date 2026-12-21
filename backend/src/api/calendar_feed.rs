//! The Calendar's private `.ics` feed (board 32, M331): the owner reads and replaces the link, and a phone
//! calendar polls it. The token is the only credential, so every reply is private and a wrong one is a 404.

use axum::Json;
use axum::extract::{Path, State};
use axum::http::header::{CACHE_CONTROL, CONTENT_TYPE};
use axum::http::{HeaderName, HeaderValue};
use axum::response::{IntoResponse, Response};
use serde::Serialize;
use serde_json::json;
use time::OffsetDateTime;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{ContentRepository, SiteSettingsRepository};
use crate::config::site_url;
use crate::domain::calendar_feed::{self, CalendarFeedSettings};
use crate::infra::cache::{SharedContentRepo, SharedSiteSettingsRepo};

#[derive(Serialize)]
pub struct FeedLink {
    /// The address to subscribe to, on the site's own origin.
    url: String,
}

async fn load(settings: &SharedSiteSettingsRepo) -> Result<CalendarFeedSettings, ApiError> {
    Ok(settings
        .get(calendar_feed::SETTINGS_KEY)
        .await?
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default())
}

async fn save(
    settings: &SharedSiteSettingsRepo,
    saved: &CalendarFeedSettings,
) -> Result<(), ApiError> {
    settings
        .put(calendar_feed::SETTINGS_KEY, &json!(saved))
        .await?;
    Ok(())
}

fn link(token: &str) -> FeedLink {
    FeedLink {
        url: format!(
            "{}/api/calendar/{token}.ics",
            site_url().trim_end_matches('/')
        ),
    }
}

/// `GET /api/admin/calendar/feed`: the link, made the first time it is asked for.
pub async fn current_link(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<FeedLink>, ApiError> {
    let mut saved = load(&settings).await?;
    let token = match saved.token.clone() {
        Some(token) => token,
        None => {
            let token = CalendarFeedSettings::fresh_token();
            saved.token = Some(token.clone());
            save(&settings, &saved).await?;
            token
        }
    };
    Ok(Json(link(&token)))
}

/// `POST /api/admin/calendar/feed/token`: a new link; the old one stops working at once.
pub async fn new_link(
    _user: AuthUser,
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<FeedLink>, ApiError> {
    let token = CalendarFeedSettings::fresh_token();
    save(
        &settings,
        &CalendarFeedSettings {
            token: Some(token.clone()),
        },
    )
    .await?;
    Ok(Json(link(&token)))
}

/// `GET /api/calendar/{token}.ics`.
pub async fn feed(
    State(settings): State<SharedSiteSettingsRepo>,
    State(content_repo): State<SharedContentRepo>,
    Path(file): Path<String>,
) -> Result<Response, ApiError> {
    let token = file.strip_suffix(".ics").ok_or(ApiError::NotFound)?;
    if !load(&settings).await?.accepts(token) {
        return Err(ApiError::NotFound);
    }
    let documents = content_repo.list_all().await?;
    let body = calendar_feed::render(
        &calendar_feed::entries(&documents, &site_url()),
        OffsetDateTime::now_utc(),
    );
    let mut response = body.into_response();
    let headers = response.headers_mut();
    headers.insert(
        CONTENT_TYPE,
        HeaderValue::from_static("text/calendar; charset=utf-8"),
    );
    headers.insert(CACHE_CONTROL, HeaderValue::from_static("private, no-store"));
    headers.insert(
        HeaderName::from_static("x-robots-tag"),
        HeaderValue::from_static("noindex, nofollow"),
    );
    Ok(response)
}
