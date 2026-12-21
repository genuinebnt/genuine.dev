//! Site identity: brand text, logo/favicon, social links, and the comments
//! feature flag. Grouped into one settings blob (mirrors `SiteTheme`) since
//! they're all "who/what this site is" facts an owner edits together.

use serde::{Deserialize, Serialize};

use super::DomainError;

fn default_brand() -> String {
    "Genuine's blog".to_owned()
}

fn default_true() -> bool {
    true
}

fn default_tagline() -> String {
    "I build systems and write about how they break.".to_owned()
}

/// Longest tagline the footer headline is designed for.
const MAX_TAGLINE_CHARS: usize = 140;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SiteProfile {
    /// Shown in the nav brand, the hero typewriter animation, and page
    /// metadata (title/OG/twitter) — the one hardcoded brand string
    /// this settings blob exists to replace.
    #[serde(default = "default_brand")]
    pub brand: String,
    /// One sentence about the site; the footer headline. Its last word gets the RGB treatment.
    #[serde(default = "default_tagline")]
    pub tagline: String,
    #[serde(default)]
    pub logo_url: Option<String>,
    #[serde(default)]
    pub favicon_url: Option<String>,
    #[serde(default)]
    pub github_url: Option<String>,
    #[serde(default)]
    pub github_enabled: bool,
    #[serde(default)]
    pub linkedin_url: Option<String>,
    #[serde(default)]
    pub linkedin_enabled: bool,
    #[serde(default)]
    pub twitter_url: Option<String>,
    #[serde(default)]
    pub twitter_enabled: bool,
    /// Server-enforced too (`create_comment` re-checks this), not just a
    /// frontend affordance — disabling here must actually stop writes.
    #[serde(default = "default_true")]
    pub comments_enabled: bool,
    /// A new comment waits for the owner's approval before readers see it (board 31, M248).
    #[serde(default = "default_true")]
    pub comments_hold: bool,
    /// `owner/name` of the GitHub repository whose Discussions the Library lists.
    #[serde(default)]
    pub discussions_repo: Option<String>,
}

impl Default for SiteProfile {
    fn default() -> Self {
        Self {
            brand: default_brand(),
            tagline: default_tagline(),
            logo_url: None,
            favicon_url: None,
            github_url: None,
            github_enabled: false,
            linkedin_url: None,
            linkedin_enabled: false,
            twitter_url: None,
            twitter_enabled: false,
            comments_enabled: true,
            comments_hold: true,
            discussions_repo: None,
        }
    }
}

fn valid_optional_url(value: &Option<String>) -> bool {
    match value {
        None => true,
        Some(url) => {
            url.len() <= 512 && (url.starts_with("https://") || url.starts_with("http://"))
        }
    }
}

impl SiteProfile {
    /// Where the profile lives in `site_settings`.
    pub const SETTINGS_KEY: &'static str = "site_profile";

    pub fn validate(&self) -> Result<(), DomainError> {
        let brand = self.brand.trim();
        if brand.is_empty() || brand.chars().count() > 64 {
            return Err(DomainError::Validation(
                "brand must be 1-64 characters".to_owned(),
            ));
        }
        if self.tagline.trim().chars().count() > MAX_TAGLINE_CHARS {
            return Err(DomainError::Validation(format!(
                "tagline must be at most {MAX_TAGLINE_CHARS} characters"
            )));
        }
        for (label, url) in [
            ("logo_url", &self.logo_url),
            ("favicon_url", &self.favicon_url),
            ("github_url", &self.github_url),
            ("linkedin_url", &self.linkedin_url),
            ("twitter_url", &self.twitter_url),
        ] {
            if !valid_optional_url(url) {
                return Err(DomainError::Validation(format!(
                    "{label} must be an http(s) URL under 512 characters"
                )));
            }
        }
        if let Some(repo) = &self.discussions_repo
            && !is_repository_slug(repo)
        {
            return Err(DomainError::Validation(
                "discussions repository must look like owner/name".to_owned(),
            ));
        }
        Ok(())
    }
}

/// `owner/name` as GitHub spells it: letters, digits, `-`, `_` and `.` on both sides of one slash.
fn is_repository_slug(value: &str) -> bool {
    let part_ok = |part: &str| {
        !part.is_empty()
            && part.len() <= 100
            && part
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
    };
    value
        .split_once('/')
        .is_some_and(|(owner, name)| part_ok(owner) && part_ok(name))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_is_valid() {
        assert!(SiteProfile::default().validate().is_ok());
    }

    #[test]
    fn rejects_a_tagline_longer_than_the_footer_headline_holds() {
        let p = SiteProfile {
            tagline: "x".repeat(MAX_TAGLINE_CHARS + 1),
            ..Default::default()
        };
        assert!(p.validate().is_err());
    }

    #[test]
    fn accepts_owner_slash_name_and_rejects_anything_else_for_the_discussions_repo() {
        let with = |repo: &str| SiteProfile {
            discussions_repo: Some(repo.to_owned()),
            ..Default::default()
        };
        assert!(with("genuinebnt/genuine.dev").validate().is_ok());
        for bad in [
            "genuine.dev",
            "a/b/c",
            "/name",
            "owner/",
            "own er/name",
            "https://github.com/a/b",
        ] {
            assert!(with(bad).validate().is_err(), "{bad} should be rejected");
        }
    }

    #[test]
    fn rejects_an_empty_brand() {
        let p = SiteProfile {
            brand: "   ".to_owned(),
            ..Default::default()
        };
        assert!(p.validate().is_err());
    }

    #[test]
    fn rejects_a_non_http_social_url() {
        let p = SiteProfile {
            github_url: Some("javascript:alert(1)".to_owned()),
            ..Default::default()
        };
        assert!(p.validate().is_err());
    }

    #[test]
    fn accepts_https_social_urls() {
        let p = SiteProfile {
            github_url: Some("https://github.com/example".to_owned()),
            github_enabled: true,
            linkedin_url: Some("https://linkedin.com/in/example".to_owned()),
            linkedin_enabled: true,
            twitter_url: Some("https://twitter.com/example".to_owned()),
            twitter_enabled: true,
            ..Default::default()
        };
        assert!(p.validate().is_ok());
    }

    #[test]
    fn none_urls_are_valid() {
        assert!(SiteProfile::default().validate().is_ok());
    }
}
