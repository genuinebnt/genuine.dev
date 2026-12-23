//! Which answers Cloudflare may keep near the readers (docs/EDGE-COPIES.md). Kept is what is named here, and everything else
//! says that it is not to be kept anywhere.

use axum::extract::{MatchedPath, Request, State};
use axum::http::{HeaderName, HeaderValue, Method, StatusCode, header};
use axum::middleware::Next;
use axum::response::Response;

use crate::api::owner_cookie;
use crate::infra::edge_copies::EdgeCopies;

/// Read by Cloudflare alone, and not passed on to browsers.
const FOR_CLOUDFLARE: HeaderName = HeaderName::from_static("cloudflare-cdn-cache-control");
/// An hour, because a few things change by themselves (what is popular, how long ago something was). Then a day in which the old
/// copy is shown while a new one is fetched. The pages say the same (`frontend/lib/edgeCopies.ts`).
const KEEP: HeaderValue =
    HeaderValue::from_static("public, max-age=3600, stale-while-revalidate=86400");

/// The same for every reader, and changed only by what `announce-public-changes` announces. Not among them: what a reader
/// writes themselves (reactions, comments), what counts (search), and the site's status.
const KEPT: &[&str] = &[
    "/feed.xml",
    "/feed.atom",
    "/feed.json",
    "/changelog.xml",
    "/sitemap.xml",
    "/til.xml",
    "/til.atom",
    "/til.json",
    "/topics/{file}",
    "/series/{file}",
    "/api/posts",
    "/api/posts/{slug}",
    "/api/til",
    "/api/til/{slug}",
    "/api/pages/{slug}",
    "/api/wiki",
    "/api/wiki/{slug}",
    "/api/series",
    "/api/series/{slug}",
    "/api/topics",
    "/api/tags/descriptions",
    "/api/nav",
    "/api/navigation",
    "/api/footer",
    "/api/glossary",
    "/api/graph",
    "/api/search/index",
];

/// Says of each answer whether it may be kept.
pub(crate) async fn mark(
    State(copies): State<EdgeCopies>,
    request: Request,
    next: Next,
) -> Response {
    let keep = copies.kept()
        && request.method() == Method::GET
        // The owner's answer can hold more than a visitor may see.
        && owner_cookie::token(request.method(), request.headers()).is_none()
        && request
            .extensions()
            .get::<MatchedPath>()
            .is_some_and(|path| KEPT.contains(&path.as_str()));
    let mut response = next.run(request).await;
    if response.status().is_server_error() {
        // The page this was for may have been made without it, and kept.
        copies.out_of_date();
    }
    if keep && response.status() == StatusCode::OK {
        response.headers_mut().insert(FOR_CLOUDFLARE, KEEP);
    }
    response
        .headers_mut()
        .entry(header::CACHE_CONTROL)
        .or_insert(HeaderValue::from_static("no-store"));
    response
}

#[cfg(test)]
mod tests {
    use axum::Router;
    use axum::body::Body;
    use axum::routing::get;
    use tower::ServiceExt;

    use super::*;

    async fn answer(copies: EdgeCopies, path: &str, headers: &[(&str, &str)]) -> Response {
        let router: Router = Router::new()
            .route("/api/posts", get(|| async { "posts" }))
            .route("/api/posts/{slug}", get(|| async { StatusCode::NOT_FOUND }))
            .route("/api/admin/docs", get(|| async { "drafts" }))
            .route_layer(axum::middleware::from_fn_with_state(copies, mark));
        let request = headers
            .iter()
            .fold(Request::get(path), |request, (name, value)| {
                request.header(*name, *value)
            });
        router
            .oneshot(request.body(Body::empty()).expect("a request"))
            .await
            .expect("an answer")
    }

    fn is_kept(response: &Response) -> bool {
        response.headers().contains_key(FOR_CLOUDFLARE)
    }

    #[tokio::test]
    async fn keeps_what_every_visitor_gets_alike() {
        assert!(is_kept(
            &answer(EdgeCopies::somewhere(), "/api/posts", &[]).await
        ));
    }

    #[tokio::test]
    async fn keeps_nothing_made_for_the_signed_in_owner() {
        for signed_in in [
            ("authorization", "Bearer t"),
            ("cookie", "owner=t; __Host-owner=t"),
        ] {
            let response = answer(EdgeCopies::somewhere(), "/api/posts", &[signed_in]).await;
            assert!(!is_kept(&response), "{signed_in:?}");
            assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
        }
    }

    #[tokio::test]
    async fn keeps_no_admin_answer_and_no_failed_one() {
        for path in ["/api/admin/docs", "/api/posts/not-there"] {
            let response = answer(EdgeCopies::somewhere(), path, &[]).await;
            assert!(!is_kept(&response), "{path}");
            assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
        }
    }

    #[tokio::test]
    async fn keeps_nothing_while_nobody_clears_it() {
        assert!(!is_kept(
            &answer(EdgeCopies::default(), "/api/posts", &[]).await
        ));
    }
}
