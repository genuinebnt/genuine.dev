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

/// A `#rrggbb` colour.
fn valid_hex(value: &str) -> bool {
    value
        .strip_prefix('#')
        .is_some_and(|hex| hex.len() == 6 && hex.chars().all(|c| c.is_ascii_hexdigit()))
}

/// A slug for a custom theme: lowercase, hyphenated, and not a built-in key.
fn valid_slug(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 31
        && value.starts_with(|c: char| c.is_ascii_lowercase())
        && value
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
        && !THEME_KEYS.contains(&value)
}

/// An owner-defined palette. Only four colours are stored; the rest are derived on the
/// frontend. Validated because the four colours are interpolated into a `<style>` block.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct CustomTheme {
    pub slug: String,
    pub name: String,
    pub bg: String,
    pub surface: String,
    pub text: String,
    pub accent: String,
}

impl CustomTheme {
    pub fn validate(&self) -> Result<(), AppError> {
        if !valid_slug(&self.slug) {
            return Err(AppError::Validation(format!(
                "invalid or reserved theme slug: {}",
                self.slug
            )));
        }
        if self.name.trim().is_empty() || self.name.len() > 60 {
            return Err(AppError::Validation("theme name required".to_owned()));
        }
        for (label, colour) in [
            ("background", &self.bg),
            ("surface", &self.surface),
            ("text", &self.text),
            ("accent", &self.accent),
        ] {
            if !valid_hex(colour) {
                return Err(AppError::Validation(format!(
                    "{label} must be a #rrggbb colour"
                )));
            }
        }
        Ok(())
    }
}

/// Validate a whole custom-theme list and reject duplicate slugs.
pub fn validate_custom_themes(themes: &[CustomTheme]) -> Result<(), AppError> {
    let mut seen = std::collections::HashSet::new();
    for theme in themes {
        theme.validate()?;
        if !seen.insert(theme.slug.as_str()) {
            return Err(AppError::Validation(format!(
                "duplicate theme slug: {}",
                theme.slug
            )));
        }
    }
    Ok(())
}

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
    /// Reject anything we wouldn't want written into the boot script. Built-in palettes
    /// only; use [`validate_with_custom`](Self::validate_with_custom) when the owner has
    /// defined custom themes.
    pub fn validate(&self) -> Result<(), AppError> {
        self.validate_with_custom(&[])
    }

    /// As `validate`, but a theme key may also be one of `custom` (owner-defined slugs).
    pub fn validate_with_custom(&self, custom: &[String]) -> Result<(), AppError> {
        let known = |t: &str| valid_theme(t) || custom.iter().any(|s| s == t);
        if !known(&self.theme) && self.theme != AUTO {
            return Err(AppError::Validation(format!("unknown theme: {}", self.theme)));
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
                && !known(theme)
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

    fn custom(slug: &str) -> CustomTheme {
        CustomTheme {
            slug: slug.to_owned(),
            name: "Ocean".to_owned(),
            bg: "#0a1929".to_owned(),
            surface: "#0f2438".to_owned(),
            text: "#dbe7f3".to_owned(),
            accent: "#2ec4b6".to_owned(),
        }
    }

    #[test]
    fn a_custom_slug_is_a_valid_theme_only_when_declared() {
        let theme = SiteTheme {
            theme: "ocean".to_owned(),
            ..Default::default()
        };
        assert!(theme.validate().is_err(), "unknown custom slug rejected");
        assert!(
            theme.validate_with_custom(&["ocean".to_owned()]).is_ok(),
            "declared custom slug accepted"
        );
    }

    #[test]
    fn custom_theme_rejects_a_reserved_slug_or_bad_colour() {
        assert!(custom("ocean").validate().is_ok());
        assert!(custom("dracula").validate().is_err(), "built-in name reserved");
        assert!(custom("Ocean").validate().is_err(), "must be lowercase");
        let mut bad = custom("ocean");
        bad.accent = "red".to_owned();
        assert!(bad.validate().is_err(), "accent must be hex");
    }

    #[test]
    fn custom_theme_list_rejects_duplicate_slugs() {
        assert!(validate_custom_themes(&[custom("ocean"), custom("reef")]).is_ok());
        assert!(validate_custom_themes(&[custom("ocean"), custom("ocean")]).is_err());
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
