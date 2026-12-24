//! Error tracking at the web edge: the middleware that notices 5xx responses and panics,
//! the browser's crash beacon, and the admin list. Storage and privacy live in
//! `infra::errors`.

use std::panic::AssertUnwindSafe;
use std::sync::Arc;

use axum::Json;
use axum::extract::{MatchedPath, Query, Request, State};
use axum::http::{HeaderMap, StatusCode};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use futures_util::FutureExt;
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::PgPool;

use crate::api::auth::AuthUser;
use crate::api::{ApiError, AppState};
use crate::infra::errors::{self, ErrorGroup, ErrorReport, ErrorSource};
use crate::infra::notifications::NotificationHub;
use crate::infra::ratelimit::{RateLimiter, client_ip};

/// Groups on one page of the admin list.
const PAGE: i64 = 10;
/// Beacons per client per minute: enough for a crash loop's first reports, not a flood.
const BEACONS_PER_MINUTE: usize = 10;
/// The beacon is tiny by design; anything bigger is not a crash report.
pub const BEACON_BODY_LIMIT: usize = 8 * 1024;
const STACK_LINES_KEPT: usize = 3;

/// Records every 5xx the API answers and every panic a handler throws, then (for a panic)
/// answers 500 itself. 503 is skipped: it is the app saying "off or busy" on purpose.
pub async fn capture(State(state): State<AppState>, request: Request, next: Next) -> Response {
    let place = request
        .extensions()
        .get::<MatchedPath>()
        .map_or_else(|| "(no route)".to_owned(), |path| path.as_str().to_owned());
    let method = request.method().to_string();

    match AssertUnwindSafe(next.run(request)).catch_unwind().await {
        Ok(response) => {
            let status = response.status();
            if status.is_server_error() && status != StatusCode::SERVICE_UNAVAILABLE {
                let report = ErrorReport {
                    source: ErrorSource::Server,
                    place: format!("{method} {place}"),
                    message: format!("answered {}", status.as_u16()),
                    sample: json!({ "status": status.as_u16() }),
                };
                store(&state, report);
            }
            response
        }
        Err(payload) => {
            let report = ErrorReport {
                source: ErrorSource::Panic,
                place: format!("{method} {place}"),
                message: panic_message(payload.as_ref()),
                sample: json!({}),
            };
            tracing::error!(place = %report.place, message = %report.message, "handler panicked");
            store(&state, report);
            ApiError::Internal.into_response()
        }
    }
}

fn panic_message(payload: &(dyn std::any::Any + Send)) -> String {
    payload
        .downcast_ref::<&str>()
        .map(|text| (*text).to_owned())
        .or_else(|| payload.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| "panic with a non-text payload".to_owned())
}

/// Stores off the request path: an error report must never slow or fail the response.
fn store(state: &AppState, report: ErrorReport) {
    let (pool, hub) = (state.pool.clone(), state.notifications.clone());
    tokio::spawn(async move {
        if let Err(err) = errors::record(&pool, &hub, report).await {
            tracing::warn!("could not record an error event: {err}");
        }
    });
}

#[derive(Deserialize)]
pub struct BrowserError {
    message: String,
    /// The page the reader was on; only its path is kept.
    page: String,
    /// `render` (React boundary), `window` (uncaught) or `promise` (unhandled rejection).
    kind: Option<String>,
    stack: Option<String>,
}

/// `POST /api/errors`: the browser's crash beacon. No cookies are read and no address,
/// agent or query string is stored; the client address is only the rate-limit key.
pub async fn browser_beacon(
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(error): Json<BrowserError>,
) -> Result<StatusCode, ApiError> {
    limiter
        .check(
            &format!("error-beacon:{}", client_ip(&headers)),
            BEACONS_PER_MINUTE,
            std::time::Duration::from_secs(60),
        )
        .map_err(|retry_after| ApiError::TooManyRequests { retry_after })?;
    if error.message.trim().is_empty() {
        return Err(ApiError::BadRequest("message is required".into()));
    }
    let report = ErrorReport {
        source: ErrorSource::Browser,
        place: page_path(&error.page),
        message: error.message,
        sample: json!({
            "kind": error.kind.unwrap_or_else(|| "window".into()),
            "stack": top_of_stack(error.stack.as_deref()),
        }),
    };
    errors::record(&pool, &hub, report).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// A page address reduced to its path: no origin, query or fragment.
fn page_path(page: &str) -> String {
    let path = url::Url::parse(page)
        .map(|url| url.path().to_owned())
        .unwrap_or_else(|_| page.split(['?', '#']).next().unwrap_or("").to_owned());
    if path.is_empty() {
        "/".to_owned()
    } else {
        path
    }
}

/// The first few stack lines, scrubbed: enough to find the component, not a data dump.
fn top_of_stack(stack: Option<&str>) -> String {
    stack
        .unwrap_or("")
        .lines()
        .take(STACK_LINES_KEPT)
        .map(|line| crate::infra::errors::scrub(line.trim()))
        .collect::<Vec<_>>()
        .join("\n")
}

#[derive(Deserialize)]
pub struct ListQuery {
    #[serde(default)]
    offset: i64,
}

#[derive(Serialize)]
pub struct ListOut {
    groups: Vec<ErrorGroup>,
    /// How many there are in all, of which this is one page.
    total: i64,
    page_size: i64,
}

/// `GET /api/admin/errors`: one page of the groups, most recently seen first.
pub async fn list(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<ListQuery>,
) -> Result<Json<ListOut>, ApiError> {
    let (groups, total) = errors::recent(&pool, PAGE, query.offset.max(0)).await?;
    Ok(Json(ListOut {
        groups,
        total,
        page_size: PAGE,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn page_path_drops_origin_query_and_fragment() {
        assert_eq!(
            page_path("https://blog.example/writing/raft?utm=1#top"),
            "/writing/raft"
        );
        assert_eq!(page_path("/wiki?view=recent"), "/wiki");
    }

    #[test]
    fn stack_is_cut_to_a_few_scrubbed_lines() {
        let stack = "Error: boom\n at A (/_next/a.js:1:2?v=9)\n at B\n at C\n at D";
        let kept = top_of_stack(Some(stack));
        assert_eq!(kept.lines().count(), STACK_LINES_KEPT);
        assert!(!kept.contains("v=9"));
    }
}
