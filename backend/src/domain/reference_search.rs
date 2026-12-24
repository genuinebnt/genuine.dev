//! The optional web-search provider behind the assistant's web research (AGENT-PLAN §54) and "Suggest more" (§65.1, R2).
//! Off until the owner picks a provider and gives its key; without one both use the indexes that need no key.
//!
//! Stored in `site_settings`. Like the model key, the real key is never sent back to a client: the
//! view carries a masked copy.

use serde::{Deserialize, Serialize};

use super::DomainError;
use super::ai_settings::mask_key;

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "snake_case")]
pub enum SearchProviderKind {
    #[default]
    Off,
    Brave,
    Tavily,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ReferenceSearchSettings {
    #[serde(default)]
    pub provider: SearchProviderKind,
    #[serde(default)]
    pub api_key: Option<String>,
    /// Sites the assistant's research never opens, by host; a site covers its subdomains.
    #[serde(default)]
    pub skipped_sites: Vec<String>,
    /// When there are any, the only sites the assistant's research opens. A site in both lists is left alone.
    #[serde(default)]
    pub allowed_sites: Vec<String>,
}

const MAX_SITES: usize = 100;

/// `https://www.Example.com/page` and `example.com` both name the site `example.com`; `None` when it names none.
fn site_name(entry: &str) -> Option<String> {
    let entry = entry.trim().to_lowercase();
    let rest = entry
        .split_once("://")
        .map_or(entry.as_str(), |(_, rest)| rest);
    let host = rest.split(['/', '?', '#', ':']).next()?;
    let host = host.strip_prefix("www.").unwrap_or(host).trim_matches('.');
    (host.contains('.') && !host.contains(char::is_whitespace)).then(|| host.to_owned())
}

/// The owner's list of sites as it is kept: one name each, no repeats. An entry that names no site is refused by name.
fn site_names(entries: &[String]) -> Result<Vec<String>, DomainError> {
    let mut sites: Vec<String> = Vec::new();
    for entry in entries.iter().filter(|entry| !entry.trim().is_empty()) {
        let site = site_name(entry).ok_or_else(|| {
            DomainError::Validation(format!(
                "“{}” is not a site such as example.com",
                entry.trim()
            ))
        })?;
        if !sites.contains(&site) {
            sites.push(site);
        }
    }
    if sites.len() > MAX_SITES {
        return Err(DomainError::Validation(format!(
            "a list holds at most {MAX_SITES} sites"
        )));
    }
    Ok(sites)
}

/// Whether `host` is one of `sites` or a subdomain of one.
fn names(sites: &[String], host: &str) -> bool {
    sites.iter().any(|site| {
        host.strip_suffix(site.as_str())
            .is_some_and(|before| before.is_empty() || before.ends_with('.'))
    })
}

impl ReferenceSearchSettings {
    pub const SETTINGS_KEY: &'static str = "reference_search";

    /// The provider and key to search with, or `None` while it is switched off or has no key.
    pub fn active(&self) -> Option<(SearchProviderKind, &str)> {
        let key = self.api_key.as_deref()?.trim();
        (self.provider != SearchProviderKind::Off && !key.is_empty())
            .then_some((self.provider, key))
    }

    /// These settings with `entries` as the sites research never opens.
    pub fn with_skipped_sites(self, entries: &[String]) -> Result<Self, DomainError> {
        Ok(Self {
            skipped_sites: site_names(entries)?,
            ..self
        })
    }

    /// These settings with `entries` as the only sites research opens; none lifts the limit.
    pub fn with_allowed_sites(self, entries: &[String]) -> Result<Self, DomainError> {
        Ok(Self {
            allowed_sites: site_names(entries)?,
            ..self
        })
    }

    /// Whether the owner's lists let research open `host`.
    pub fn may_open(&self, host: &str) -> bool {
        let host = host.trim_end_matches('.').to_lowercase();
        (self.allowed_sites.is_empty() || names(&self.allowed_sites, &host))
            && !names(&self.skipped_sites, &host)
    }

    pub fn validate(&self) -> Result<(), DomainError> {
        if self.provider != SearchProviderKind::Off && self.active().is_none() {
            return Err(DomainError::Validation(
                "a search provider needs its API key; choose Off to switch searching the web off"
                    .into(),
            ));
        }
        Ok(())
    }
}

/// What a client sees on `GET`: which provider and the last four characters of its key.
#[derive(Debug, Clone, Serialize)]
pub struct ReferenceSearchView {
    pub provider: SearchProviderKind,
    pub api_key_masked: Option<String>,
    pub skipped_sites: Vec<String>,
    pub allowed_sites: Vec<String>,
}

impl From<&ReferenceSearchSettings> for ReferenceSearchView {
    fn from(settings: &ReferenceSearchSettings) -> Self {
        Self {
            provider: settings.provider,
            api_key_masked: settings.api_key.as_deref().map(mask_key),
            skipped_sites: settings.skipped_sites.clone(),
            allowed_sites: settings.allowed_sites.clone(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn settings(provider: SearchProviderKind, key: Option<&str>) -> ReferenceSearchSettings {
        ReferenceSearchSettings {
            provider,
            api_key: key.map(str::to_owned),
            skipped_sites: Vec::new(),
            allowed_sites: Vec::new(),
        }
    }

    #[test]
    fn a_provider_without_a_key_is_refused_and_off_needs_none() {
        assert!(
            settings(SearchProviderKind::Brave, None)
                .validate()
                .is_err()
        );
        assert!(
            settings(SearchProviderKind::Tavily, Some("  "))
                .validate()
                .is_err()
        );
        assert!(settings(SearchProviderKind::Off, None).validate().is_ok());
    }

    #[test]
    fn only_a_chosen_provider_with_a_key_is_active() {
        assert!(
            settings(SearchProviderKind::Off, Some("k"))
                .active()
                .is_none()
        );
        assert_eq!(
            settings(SearchProviderKind::Brave, Some(" key ")).active(),
            Some((SearchProviderKind::Brave, "key"))
        );
    }

    #[test]
    fn the_view_never_carries_the_key() {
        let view = ReferenceSearchView::from(&settings(
            SearchProviderKind::Brave,
            Some("BSA-secret-1234"),
        ));
        let json = serde_json::to_string(&view).unwrap();
        assert!(!json.contains("secret"));
        assert!(json.contains("1234"));
    }

    #[test]
    fn a_skipped_site_covers_its_subdomains_and_not_a_name_that_only_ends_alike() {
        let kept = settings(SearchProviderKind::Off, None)
            .with_skipped_sites(&[
                "https://www.Example.com/a".into(),
                "example.com".into(),
                " ".into(),
            ])
            .expect("sites");
        assert_eq!(kept.skipped_sites, ["example.com"]);
        assert!(!kept.may_open("example.com") && !kept.may_open("Docs.example.com"));
        assert!(kept.may_open("notexample.com"));
        assert!(kept.with_skipped_sites(&["not a site".into()]).is_err());
    }

    #[test]
    fn a_list_of_allowed_sites_closes_every_other_and_a_skipped_one_stays_closed() {
        let kept = settings(SearchProviderKind::Off, None)
            .with_allowed_sites(&["docs.rs".into(), "example.com".into()])
            .and_then(|kept| kept.with_skipped_sites(&["old.example.com".into()]))
            .expect("sites");
        assert!(kept.may_open("docs.rs") && kept.may_open("blog.example.com"));
        assert!(!kept.may_open("wikipedia.org"));
        assert!(!kept.may_open("old.example.com"));
    }
}
