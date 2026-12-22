//! Reading and writing cookies. Every cookie this API sets is out of page scripts' reach (`HttpOnly`) and, on an
//! `https` site, never sent in the clear.

use axum::http::header::COOKIE;
use axum::http::{HeaderMap, HeaderValue};

use crate::api::ApiError;

/// Which requests a browser sends the cookie with.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum SameSite {
    /// Also when a link on another site leads here, which a sign-in that returns from GitHub needs.
    Lax,
    /// Only for requests this site's own pages make.
    Strict,
}

pub(crate) struct NewCookie<'a> {
    pub(crate) name: &'a str,
    pub(crate) value: &'a str,
    pub(crate) path: &'a str,
    /// Seconds to keep it; 0 removes it.
    pub(crate) max_age: i64,
    pub(crate) same_site: SameSite,
}

impl NewCookie<'_> {
    pub(crate) fn header(&self) -> Result<HeaderValue, ApiError> {
        let Self {
            name,
            value,
            path,
            max_age,
            same_site,
        } = self;
        let secure = if site_is_https() { "; Secure" } else { "" };
        HeaderValue::from_str(&format!(
            "{name}={value}; Path={path}; Max-Age={max_age}; HttpOnly; SameSite={same_site:?}{secure}"
        ))
        .map_err(|_| ApiError::Internal)
    }
}

pub(crate) fn site_is_https() -> bool {
    crate::config::site_url().starts_with("https://")
}

pub(crate) fn read<'a>(headers: &'a HeaderMap, name: &str) -> Option<&'a str> {
    headers
        .get_all(COOKIE)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|line| line.split(';'))
        .filter_map(|pair| pair.trim().split_once('='))
        .find(|(key, _)| *key == name)
        .map(|(_, value)| value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_one_cookie_out_of_several() {
        let mut headers = HeaderMap::new();
        headers.insert(
            COOKIE,
            HeaderValue::from_static("a=1; gh_reader=sealed:v1:x+y/z=; b=2"),
        );

        assert_eq!(read(&headers, "gh_reader"), Some("sealed:v1:x+y/z="));
        assert_eq!(read(&headers, "missing"), None);
    }
}
