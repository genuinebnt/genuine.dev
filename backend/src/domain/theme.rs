//! Site theme configuration.
//!
//! This value is inlined into the pre-paint boot script, so every field is validated
//! on construction ("parse, don't validate"): a theme key must be one we ship, and an
//! accent must be a `#rrggbb` literal. Nothing free-form ever reaches the page.

use serde::{Deserialize, Serialize};

use crate::error::AppError;

/// Palettes defined in the stylesheet. A key outside this set would leave the page
/// with `data-theme` pointing at a palette that doesn't exist.
pub const THEME_KEYS: [&str; 13] = [
    "dark",
    "light",
    "midnight",
    "sepia",
    "matrix",
    "nord",
    "gruvbox",
    "dracula",
    "rose",
    "nord-light",
    "gruvbox-light",
    "dracula-light",
    "rose-light",
];

/// Pages that can override the site theme or accent.
pub const PAGE_KEYS: [&str; 5] = ["home", "writing", "projects", "about", "posts"];

/// Accent sentinel: derive the accent from the post's topic rather than a fixed colour.
const PER_TOPIC: &str = "per-topic";

/// Theme sentinel: follow the visitor's `prefers-color-scheme` instead of a fixed
/// palette. Valid as the site default only — a page override must name a real palette.
const AUTO: &str = "auto";

/// An accent: either a `#rrggbb` colour or the `per-topic` sentinel.
fn valid_accent(value: &str) -> bool {
    if value == PER_TOPIC {
        return true;
    }
    let Some(hex) = value.strip_prefix('#') else {
        return false;
    };
    hex.len() == 6 && hex.chars().all(|c| c.is_ascii_hexdigit())
}

fn valid_theme(value: &str) -> bool {
    THEME_KEYS.contains(&value)
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
pub struct PageOverride {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub theme: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub accent: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SiteTheme {
    pub theme: String,
    pub accent: String,
    /// Keyed by page; only the pages the owner customised appear.
    #[serde(default)]
    pub page_overrides: std::collections::BTreeMap<String, PageOverride>,
}

impl Default for SiteTheme {
    fn default() -> Self {
        Self {
            // A fresh install follows the visitor's system preference until the owner
            // picks a palette, which is what the pre-database behaviour did.
            theme: AUTO.to_owned(),
            accent: "#00d4a4".to_owned(),
            page_overrides: Default::default(),
        }
    }
}

impl SiteTheme {
    /// Reject anything we wouldn't want written into the boot script.
    pub fn validate(&self) -> Result<(), AppError> {
        if !valid_theme(&self.theme) && self.theme != AUTO {
            return Err(AppError::Validation(format!(
                "unknown theme: {}",
                self.theme
            )));
        }
        if !valid_accent(&self.accent) || self.accent == PER_TOPIC {
            return Err(AppError::Validation(
                "accent must be a #rrggbb colour".to_owned(),
            ));
        }
        for (page, override_) in &self.page_overrides {
            if !PAGE_KEYS.contains(&page.as_str()) {
                return Err(AppError::Validation(format!("unknown page: {page}")));
            }
            if let Some(theme) = &override_.theme
                && !valid_theme(theme)
            {
                return Err(AppError::Validation(format!("unknown theme: {theme}")));
            }
            if let Some(accent) = &override_.accent
                && !valid_accent(accent)
            {
                return Err(AppError::Validation(format!("invalid accent: {accent}")));
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn theme_with(accent: &str) -> SiteTheme {
        SiteTheme {
            accent: accent.to_owned(),
            ..Default::default()
        }
    }

    #[test]
    fn accepts_the_shipped_palettes_and_hex_accents() {
        for key in THEME_KEYS {
            let theme = SiteTheme {
                theme: key.to_owned(),
                ..Default::default()
            };
            assert!(theme.validate().is_ok(), "{key} should be valid");
        }
        assert!(theme_with("#ff0000").validate().is_ok());
        assert!(theme_with("#AbCdEf").validate().is_ok());
    }

    #[test]
    fn rejects_an_unknown_palette() {
        let theme = SiteTheme {
            theme: "neon".to_owned(),
            ..Default::default()
        };
        assert!(theme.validate().is_err());
    }

    #[test]
    fn rejects_accents_that_are_not_plain_hex_colours() {
        // The accent is interpolated into the boot script and into CSS custom
        // properties; anything but #rrggbb is a script/style injection vector.
        for hostile in [
            "red",
            "#fff",
            "#00d4a4;}</style><script>alert(1)</script>",
            "url(javascript:alert(1))",
            "#gggggg",
            "per-topic", // valid for a page override, never for the site accent
        ] {
            assert!(
                theme_with(hostile).validate().is_err(),
                "should reject {hostile}"
            );
        }
    }

    #[test]
    fn per_topic_is_allowed_only_as_a_page_override_accent() {
        let mut theme = SiteTheme::default();
        theme.page_overrides.insert(
            "posts".to_owned(),
            PageOverride {
                theme: None,
                accent: Some("per-topic".to_owned()),
            },
        );
        assert!(theme.validate().is_ok());
    }

    #[test]
    fn auto_is_allowed_as_the_site_theme_but_not_as_a_page_override() {
        let mut theme = SiteTheme {
            theme: "auto".to_owned(),
            ..Default::default()
        };
        assert!(
            theme.validate().is_ok(),
            "site default may follow the system"
        );

        theme.page_overrides.insert(
            "home".to_owned(),
            PageOverride {
                theme: Some("auto".to_owned()),
                accent: None,
            },
        );
        assert!(
            theme.validate().is_err(),
            "a page override must name a real palette"
        );
    }

    #[test]
    fn rejects_an_unknown_page_key() {
        let mut theme = SiteTheme::default();
        theme
            .page_overrides
            .insert("secret".to_owned(), PageOverride::default());
        assert!(theme.validate().is_err());
    }
}
