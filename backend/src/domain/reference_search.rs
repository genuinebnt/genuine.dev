//! The optional web-search provider behind "Suggest more" (AGENT-PLAN §65.1, R2): official documentation
//! and talks that no keyless index lists. Off until the owner picks a provider and gives its key.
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
}

impl ReferenceSearchSettings {
    pub const SETTINGS_KEY: &'static str = "reference_search";

    /// The provider and key to search with, or `None` while it is switched off or has no key.
    pub fn active(&self) -> Option<(SearchProviderKind, &str)> {
        let key = self.api_key.as_deref()?.trim();
        (self.provider != SearchProviderKind::Off && !key.is_empty())
            .then_some((self.provider, key))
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
}

impl From<&ReferenceSearchSettings> for ReferenceSearchView {
    fn from(settings: &ReferenceSearchSettings) -> Self {
        Self {
            provider: settings.provider,
            api_key_masked: settings.api_key.as_deref().map(mask_key),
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
}
