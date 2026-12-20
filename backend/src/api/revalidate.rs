//! Conditional GET for public responses that change rarely: a strong `ETag` from the body, `304` when
//! the reader's copy still matches, and how long a copy may be reused without asking at all.
//!
//! Applied per route as a layer, so a handler stays a plain "build the body" function.

use axum::body::{Body, to_bytes};
use axum::extract::Request;
use axum::http::{HeaderValue, Method, StatusCode, header};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use sha2::{Digest, Sha256};

/// Far larger than any feed or index; a body past it is a bug, not something to hash.
const MAX_BODY_BYTES: usize = 16 * 1024 * 1024;

/// Always ask again (a `304` costs no body); for data a publish must show at once, like the search index.
const REVALIDATE_EVERY_TIME: &str = "no-cache";
/// Feed readers poll; five minutes of reuse keeps them off the origin, and a stale copy may be served for an hour while it refetches.
const FEEDS: &str = "public, max-age=300, stale-while-revalidate=3600";

/// Layer for routes whose response must be checked on every use.
pub(crate) async fn always(request: Request, next: Next) -> Response {
    validated(request, next, REVALIDATE_EVERY_TIME).await
}

/// Layer for feeds and the sitemap.
pub(crate) async fn feeds(request: Request, next: Next) -> Response {
    validated(request, next, FEEDS).await
}

async fn validated(request: Request, next: Next, cache_control: &'static str) -> Response {
    let cacheable = matches!(*request.method(), Method::GET | Method::HEAD);
    let if_none_match = request.headers().get(header::IF_NONE_MATCH).cloned();
    let response = next.run(request).await;
    if !cacheable || response.status() != StatusCode::OK {
        return response;
    }

    let (mut parts, body) = response.into_parts();
    let Ok(bytes) = to_bytes(body, MAX_BODY_BYTES).await else {
        return StatusCode::INTERNAL_SERVER_ERROR.into_response();
    };
    let etag = entity_tag(&bytes);
    parts.headers.insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static(cache_control),
    );
    if let Ok(value) = HeaderValue::from_str(&etag) {
        parts.headers.insert(header::ETAG, value);
    }

    if if_none_match.is_some_and(|sent| matches_entity_tag(&sent, &etag)) {
        // A 304 carries the validators but not the entity's own headers.
        parts.headers.remove(header::CONTENT_LENGTH);
        parts.headers.remove(header::CONTENT_TYPE);
        parts.status = StatusCode::NOT_MODIFIED;
        return Response::from_parts(parts, Body::empty());
    }
    Response::from_parts(parts, Body::from(bytes))
}

/// A quoted strong tag from the first 16 bytes of the body's SHA-256.
fn entity_tag(body: &[u8]) -> String {
    let digest = Sha256::digest(body);
    let hex: String = digest
        .iter()
        .take(16)
        .map(|byte| format!("{byte:02x}"))
        .collect();
    format!("\"{hex}\"")
}

/// Whether an `If-None-Match` value (`*`, or tags separated by commas, weak ones included) names `etag`.
fn matches_entity_tag(if_none_match: &HeaderValue, etag: &str) -> bool {
    let Ok(sent) = if_none_match.to_str() else {
        return false;
    };
    sent.split(',')
        .map(str::trim)
        .any(|tag| tag == "*" || tag.strip_prefix("W/").unwrap_or(tag) == etag)
}

#[cfg(test)]
mod tests {
    use axum::Router;
    use axum::body::Body;
    use axum::http::{Request, StatusCode, header};
    use axum::middleware::from_fn;
    use axum::routing::get;
    use tower::ServiceExt;

    use super::*;

    fn app() -> Router {
        Router::new()
            .route(
                "/feed",
                get(|| async { "<rss/>" }).route_layer(from_fn(feeds)),
            )
            .route(
                "/missing",
                get(|| async { StatusCode::NOT_FOUND }).route_layer(from_fn(feeds)),
            )
    }

    async fn get_with(path: &str, if_none_match: Option<&str>) -> Response {
        let mut request = Request::builder().uri(path);
        if let Some(tag) = if_none_match {
            request = request.header(header::IF_NONE_MATCH, tag);
        }
        app()
            .oneshot(request.body(Body::empty()).unwrap())
            .await
            .unwrap()
    }

    #[tokio::test]
    async fn first_fetch_carries_a_tag_and_a_freshness_window() {
        let response = get_with("/feed", None).await;

        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(response.headers()[header::CACHE_CONTROL], FEEDS);
        assert_eq!(
            response.headers()[header::ETAG],
            entity_tag(b"<rss/>").as_str()
        );
    }

    #[tokio::test]
    async fn matching_tag_gets_not_modified_without_a_body() {
        let tag = entity_tag(b"<rss/>");

        let response = get_with("/feed", Some(&format!("\"other\", W/{tag}"))).await;

        assert_eq!(response.status(), StatusCode::NOT_MODIFIED);
        assert!(
            to_bytes(response.into_body(), 1024)
                .await
                .unwrap()
                .is_empty()
        );
    }

    #[tokio::test]
    async fn changed_body_gets_the_full_response_again() {
        let response = get_with("/feed", Some("\"stale\"")).await;

        assert_eq!(response.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn errors_are_left_uncached() {
        let response = get_with("/missing", None).await;

        assert_eq!(response.status(), StatusCode::NOT_FOUND);
        assert!(response.headers().get(header::CACHE_CONTROL).is_none());
    }
}
