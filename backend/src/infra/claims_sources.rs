//! Where a claim's cited pages are read from: the open web (through the hardened link checker) or the author's own
//! posts. Implements the `SourceReader` port for the claim checker.

use std::sync::Arc;

use sqlx::PgPool;

use crate::app::ports::{SourceReader, SourceUnreadable};
use crate::infra::linkcheck::{LinkChecker, LinkOutcome};
use crate::infra::page_text::readable_text;

pub struct SiteSources {
    checker: Arc<LinkChecker>,
    pool: PgPool,
    site_url: String,
}

impl SiteSources {
    pub fn new(checker: Arc<LinkChecker>, pool: PgPool, site_url: String) -> Self {
        Self {
            checker,
            pool,
            site_url,
        }
    }

    async fn own_post(&self, slug: &str) -> Result<String, SourceUnreadable> {
        let row: Option<(String,)> =
            sqlx::query_as("select body_markdown from documents where slug = $1")
                .bind(slug)
                .fetch_optional(&self.pool)
                .await
                .map_err(|error| {
                    tracing::error!(%error, "reading an own post as a source failed");
                    SourceUnreadable("your own post could not be read right now".to_owned())
                })?;
        row.map(|(markdown,)| render::claims::plain_text(&markdown))
            .ok_or_else(|| SourceUnreadable(format!("there is no post called “{slug}”")))
    }
}

impl SourceReader for SiteSources {
    async fn read(&self, address: &str) -> Result<String, SourceUnreadable> {
        if let Some(slug) = own_slug(address, &self.site_url) {
            return self.own_post(&slug).await;
        }
        let page = self
            .checker
            .fetch_readable(address)
            .await
            .map_err(|outcome| SourceUnreadable(describe_outcome(&outcome)))?;
        if !(200..300).contains(&page.status) {
            return Err(SourceUnreadable(describe_status(page.status)));
        }
        let text = readable_text(&page.body);
        if text.is_empty() {
            return Err(SourceUnreadable(
                "the address is not a page with text (it may be a file or need JavaScript)"
                    .to_owned(),
            ));
        }
        Ok(text)
    }
}

/// The slug of one of the author's own posts when `address` names it: a wikilink, a site path, or the site's own URL.
pub fn own_slug(address: &str, site_url: &str) -> Option<String> {
    if let Some(inner) = address
        .strip_prefix("[[")
        .and_then(|rest| rest.strip_suffix("]]"))
    {
        return Some(inner.trim().to_owned()).filter(|slug| !slug.is_empty());
    }
    let site = site_url.trim_end_matches('/');
    let path = if let Some(path) = address.strip_prefix(site).filter(|_| !site.is_empty()) {
        path
    } else if address.starts_with('/') && !address.starts_with("//") {
        address
    } else {
        return None;
    };
    let path = path.split(['?', '#']).next().unwrap_or("");
    let mut segments = path.split('/').filter(|segment| !segment.is_empty());
    match segments.next()? {
        "writing" | "til" => segments.next().map(str::to_owned),
        "wiki" => segments.next_back().map(str::to_owned),
        _ => None,
    }
}

pub(crate) fn describe_status(status: u16) -> String {
    match status {
        401 | 403 => "the page needs a login or refuses automated readers".to_owned(),
        404 | 410 => "the page is gone (404)".to_owned(),
        429 => "the site asked for fewer requests (429)".to_owned(),
        other => format!("the page answered {other}"),
    }
}

pub(crate) fn describe_outcome(outcome: &LinkOutcome) -> String {
    match outcome {
        LinkOutcome::Reached(status) => describe_status(*status),
        LinkOutcome::TimedOut => "the page did not answer in 10 s".to_owned(),
        LinkOutcome::Refused => "the address is not a public web page".to_owned(),
        LinkOutcome::Skipped => {
            "the site's robots.txt asks automated readers to stay away".to_owned()
        }
        LinkOutcome::Unreachable(_) => "the page could not be reached".to_owned(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_the_own_post_behind_a_wikilink_a_path_or_the_sites_own_address() {
        let site = "https://genuine.dev";
        for (address, slug) in [
            ("[[cache-post]]", Some("cache-post")),
            ("/writing/cache-post", Some("cache-post")),
            (
                "https://genuine.dev/writing/cache-post/?utm=1#top",
                Some("cache-post"),
            ),
            ("/til/one-liner", Some("one-liner")),
            ("/wiki/rust/ownership", Some("ownership")),
            ("/topics/rust", None),
            ("https://example.com/writing/cache-post", None),
            ("//cdn.example.com/writing/x", None),
        ] {
            assert_eq!(own_slug(address, site).as_deref(), slug, "{address}");
        }
    }

    #[test]
    fn says_in_words_why_a_page_could_not_be_read() {
        assert!(describe_status(403).contains("login"));
        assert!(describe_outcome(&LinkOutcome::Skipped).contains("robots.txt"));
    }
}
