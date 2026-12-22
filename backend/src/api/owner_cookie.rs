//! Where the owner's sign-in lives in a browser: a cookie page scripts cannot read, honoured only for requests this
//! site's own pages make.
//!
//! A browser attaches a cookie by itself, so unlike a token a page has to add, the cookie alone does not prove who asked.
//! `SameSite=Strict` keeps it off requests from other sites, but the apps on neighbouring subdomains count as the same
//! site, so `asked_by_our_pages` also checks where the request came from.

use axum::http::header::{AUTHORIZATION, ORIGIN};
use axum::http::{HeaderMap, HeaderValue, Method};

use crate::api::ApiError;
use crate::api::cookies::{self, NewCookie, SameSite, site_is_https};

/// `__Host-` makes the browser refuse a cookie of this name set by another subdomain or over plain http, so a neighbour
/// cannot plant its own. The prefix needs `Secure`, which a site served over http cannot have.
fn name() -> &'static str {
    if site_is_https() {
        "__Host-owner"
    } else {
        "owner"
    }
}

/// The cookie that signs a browser in for `seconds`.
pub(crate) fn sign_in(token: &str, seconds: i64) -> Result<HeaderValue, ApiError> {
    NewCookie {
        name: name(),
        value: token,
        path: "/",
        max_age: seconds,
        same_site: SameSite::Strict,
    }
    .header()
}

/// The owner's token on a request: a bearer header (the assistant's in-process calls, scripts) or else the cookie, which
/// counts only when one of this site's pages sent it.
pub(crate) fn token<'a>(method: &Method, headers: &'a HeaderMap) -> Option<&'a str> {
    if let Some(header) = headers.get(AUTHORIZATION) {
        return header.to_str().ok()?.strip_prefix("Bearer ");
    }
    if !asked_by_our_pages(method, headers, &site_origin()) {
        return None;
    }
    cookies::read(headers, name())
}

fn site_origin() -> String {
    url::Url::parse(&crate::config::site_url())
        .map(|url| url.origin().ascii_serialization())
        .unwrap_or_default()
}

/// Browsers write both headers themselves; a page cannot forge them. `Origin` comes with every write, every request to
/// another origin and every WebSocket, `Sec-Fetch-Site` with nearly everything over https.
fn asked_by_our_pages(method: &Method, headers: &HeaderMap, site: &str) -> bool {
    let header = |name: &str| headers.get(name).and_then(|value| value.to_str().ok());
    let fetched_from = header("sec-fetch-site");
    if fetched_from == Some("same-origin") {
        return true;
    }
    match headers.get(ORIGIN) {
        Some(origin) => origin.as_bytes() == site.as_bytes(),
        // An address typed in, or a browser too old to say. Neither can change anything.
        None => method.is_safe() && matches!(fetched_from, None | Some("none")),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SITE: &str = "https://blog.example";

    fn asked(method: Method, from: &[(&'static str, &'static str)]) -> bool {
        let headers = from
            .iter()
            .map(|(name, value)| {
                (
                    axum::http::HeaderName::from_static(name),
                    HeaderValue::from_static(value),
                )
            })
            .collect();
        asked_by_our_pages(&method, &headers, SITE)
    }

    #[test]
    fn our_own_pages_may_read_and_write() {
        for method in [Method::GET, Method::POST] {
            assert!(asked(method.clone(), &[("sec-fetch-site", "same-origin")]));
            assert!(asked(method, &[("origin", SITE)]));
        }
    }

    #[test]
    fn other_sites_and_neighbouring_subdomains_may_do_neither() {
        for method in [Method::GET, Method::POST] {
            for from in [
                &[
                    ("sec-fetch-site", "same-site"),
                    ("origin", "https://anneal.example"),
                ][..],
                &[
                    ("sec-fetch-site", "cross-site"),
                    ("origin", "https://evil.example"),
                ][..],
                &[("sec-fetch-site", "cross-site"), ("origin", "null")][..],
                &[("sec-fetch-site", "same-site")][..],
                &[("sec-fetch-site", "cross-site")][..],
                &[("origin", "https://evil.example")][..],
                &[("origin", "https://blog.example.evil.example")][..],
            ] {
                assert!(!asked(method.clone(), from), "{method} {from:?}");
            }
        }
    }

    #[test]
    fn a_request_that_does_not_say_where_it_came_from_may_only_read() {
        assert!(asked(Method::GET, &[]));
        assert!(asked(Method::GET, &[("sec-fetch-site", "none")]));
        assert!(!asked(Method::POST, &[]));
        assert!(!asked(Method::DELETE, &[("sec-fetch-site", "none")]));
    }

    #[test]
    fn a_bearer_header_is_never_topped_up_by_the_cookie() {
        let mut headers = HeaderMap::new();
        headers.insert("sec-fetch-site", HeaderValue::from_static("same-origin"));
        let cookie = format!("{}=cookie-token", name());
        headers.insert("cookie", HeaderValue::from_str(&cookie).unwrap());
        assert_eq!(token(&Method::GET, &headers), Some("cookie-token"));

        headers.insert(AUTHORIZATION, HeaderValue::from_static("Bearer other"));
        assert_eq!(token(&Method::GET, &headers), Some("other"));
        headers.insert(AUTHORIZATION, HeaderValue::from_static("Basic xyz"));
        assert_eq!(token(&Method::GET, &headers), None);
    }
}
