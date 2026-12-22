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
}

const MAX_SKIPPED_SITES: usize = 100;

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

impl ReferenceSearchSettings {
    pub const SETTINGS_KEY: &'static str = "reference_search";

    /// The provider and key to search with, or `None` while it is switched off or has no key.
    pub fn active(&self) -> Option<(SearchProviderKind, &str)> {
        let key = self.api_key.as_deref()?.trim();
        (self.provider != SearchProviderKind::Off && !key.is_empty())
            .then_some((self.provider, key))
    }

    /// The owner's list of sites as it is kept: one name each, no repeats. An entry that names no site is refused by name.
    pub fn with_skipped_sites(mut self, entries: &[String]) -> Result<Self, DomainError> {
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
        if sites.len() > MAX_SKIPPED_SITES {
            return Err(DomainError::Validation(format!(
                "at most {MAX_SKIPPED_SITES} sites can be skipped"
            )));
        }
        self.skipped_sites = sites;
        Ok(self)
    }

    /// Whether the owner asked for `host` to be left alone.
    pub fn skips(&self, host: &str) -> bool {
        let host = host.trim_end_matches('.').to_lowercase();
        self.skipped_sites.iter().any(|site| {
            host.strip_suffix(site.as_str())
                .is_some_and(|before| before.is_empty() || before.ends_with('.'))
        })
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
}

impl From<&ReferenceSearchSettings> for ReferenceSearchView {
    fn from(settings: &ReferenceSearchSettings) -> Self {
        Self {
            provider: settings.provider,
            api_key_masked: settings.api_key.as_deref().map(mask_key),
            skipped_sites: settings.skipped_sites.clone(),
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
        assert!(kept.skips("example.com") && kept.skips("Docs.example.com"));
        assert!(!kept.skips("notexample.com"));
        assert!(kept.with_skipped_sites(&["not a site".into()]).is_err());
    }
}
