//! Site theme configuration.
//!
//! This value is inlined into the pre-paint boot script, so every field is validated
//! on construction ("parse, don't validate"): a theme key must be one we ship, and an
//! accent must be a `#rrggbb` literal. Nothing free-form ever reaches the page.

use serde::{Deserialize, Serialize};

use super::DomainError;
use crate::domain::color::valid_hex;

/// Every palette variant defined in the stylesheet. Used only to stop a custom-theme
/// slug from shadowing one; the site theme is chosen by *family*, not variant.
pub const THEME_KEYS: [&str; 18] = [
    "genuine",
    "genuine-light",
    "dark",
    "light",
    "nord",
    "gruvbox",
    "rose",
    "nord-light",
    "gruvbox-light",
    "rose-light",
    "catppuccin",
    "catppuccin-light",
    "one",
    "one-light",
    "ayu",
    "ayu-light",
    "marginal",
    "marginal-light",
];

/// Theme families the site theme (and page overrides) may reference. The dark/light
/// variant is chosen at render time by `mode`. Must match `THEME_FAMILIES` on the frontend.
pub const FAMILY_KEYS: [&str; 9] = [
    "genuine",
    "default",
    "nord",
    "gruvbox",
    "rose",
    "catppuccin",
    "one",
    "ayu",
    "marginal",
];

/// Light/dark selection.
const MODES: [&str; 3] = ["auto", "dark", "light"];

/// Pages that can override the site theme or accent.
pub const PAGE_KEYS: [&str; 5] = ["home", "writing", "projects", "about", "posts"];

/// Accent sentinel: derive the accent from the post's topic rather than a fixed colour.
const PER_TOPIC: &str = "per-topic";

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
    pub fn validate(&self) -> Result<(), DomainError> {
        if !valid_slug(&self.slug) {
            return Err(DomainError::Validation(format!(
                "invalid or reserved theme slug: {}",
                self.slug
            )));
        }
        if self.name.trim().is_empty() || self.name.len() > 60 {
            return Err(DomainError::Validation("theme name required".to_owned()));
        }
        for (label, colour) in [
            ("background", &self.bg),
            ("surface", &self.surface),
            ("text", &self.text),
            ("accent", &self.accent),
        ] {
            if !valid_hex(colour) {
                return Err(DomainError::Validation(format!(
                    "{label} must be a #rrggbb colour"
                )));
            }
        }
        Ok(())
    }
}

/// Validate a whole custom-theme list and reject duplicate slugs.
pub fn validate_custom_themes(themes: &[CustomTheme]) -> Result<(), DomainError> {
    let mut seen = std::collections::HashSet::new();
    for theme in themes {
        theme.validate()?;
        if !seen.insert(theme.slug.as_str()) {
            return Err(DomainError::Validation(format!(
                "duplicate theme slug: {}",
                theme.slug
            )));
        }
    }
    Ok(())
}

/// A *page override's* accent: either a `#rrggbb` colour or the `per-topic` sentinel
/// (only page overrides carry per-post context — the site-wide default never does, so
/// it's restricted to a plain colour by `valid_site_accent`).
fn valid_accent(value: &str) -> bool {
    value == PER_TOPIC || valid_hex(value)
}

/// The site-wide default accent: a plain colour, or empty for "the theme's own accent"
/// (each family and mode then supplies its own, so a light variant never inherits a
/// dark one's accent). `per-topic` has no meaning without a specific post to derive
/// from, so it's rejected here even though `valid_accent` (page overrides) allows it.
fn valid_site_accent(value: &str) -> bool {
    value.is_empty() || valid_hex(value)
}

/// A theme reference is valid when it names a built-in family or a custom slug.
fn valid_theme(value: &str) -> bool {
    FAMILY_KEYS.contains(&value)
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
pub struct PageOverride {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub theme: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub accent: Option<String>,
}

fn default_mode() -> String {
    "auto".to_owned()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SiteTheme {
    /// A theme *family* (or a custom slug). The dark/light variant is chosen by `mode`.
    pub theme: String,
    /// Light/dark selection: `auto` (follow the system), `dark`, or `light`.
    #[serde(default = "default_mode")]
    pub mode: String,
    pub accent: String,
    /// Keyed by page; only the pages the owner customised *for the current family*
    /// appear. Mirrors `family_overrides[theme]` — kept alongside it so every existing
    /// reader (the boot script, SSR page rendering) doesn't need to know about families.
    #[serde(default)]
    pub page_overrides: std::collections::BTreeMap<String, PageOverride>,
    /// A snapshot of `page_overrides` for every family the owner has customised, keyed by
    /// family. Switching families resets `page_overrides` to `[]` (or this snapshot, if
    /// the owner customised that family before) — so overrides come back when you switch
    /// back rather than leaking into a family they were never set for.
    #[serde(default)]
    pub family_overrides:
        std::collections::BTreeMap<String, std::collections::BTreeMap<String, PageOverride>>,
}

impl Default for SiteTheme {
    fn default() -> Self {
        Self {
            theme: "default".to_owned(),
            mode: default_mode(),
            accent: "#00d4a4".to_owned(),
            page_overrides: Default::default(),
            family_overrides: Default::default(),
        }
    }
}

impl SiteTheme {
    /// Reject anything we wouldn't want written into the boot script. Built-in palettes
    /// only; use [`validate_with_custom`](Self::validate_with_custom) when the owner has
    /// defined custom themes.
    pub fn validate(&self) -> Result<(), DomainError> {
        self.validate_with_custom(&[])
    }

    /// As `validate`, but a theme key may also be one of `custom` (owner-defined slugs).
    pub fn validate_with_custom(&self, custom: &[String]) -> Result<(), DomainError> {
        let known = |t: &str| valid_theme(t) || custom.iter().any(|s| s == t);
        if !known(&self.theme) {
            return Err(DomainError::Validation(format!(
                "unknown theme: {}",
                self.theme
            )));
        }
        if !MODES.contains(&self.mode.as_str()) {
            return Err(DomainError::Validation(format!(
                "unknown mode: {}",
                self.mode
            )));
        }
        if !valid_site_accent(&self.accent) {
            return Err(DomainError::Validation(
                "accent must be a #rrggbb colour".to_owned(),
            ));
        }
        let check_overrides = |overrides: &std::collections::BTreeMap<String, PageOverride>| {
            for (page, override_) in overrides {
                if !PAGE_KEYS.contains(&page.as_str()) {
                    return Err(DomainError::Validation(format!("unknown page: {page}")));
                }
                if let Some(theme) = &override_.theme
                    && !known(theme)
                {
                    return Err(DomainError::Validation(format!("unknown theme: {theme}")));
                }
                if let Some(accent) = &override_.accent
                    && !valid_accent(accent)
                {
                    return Err(DomainError::Validation(format!("invalid accent: {accent}")));
                }
            }
            Ok(())
        };
        check_overrides(&self.page_overrides)?;
        for (family, overrides) in &self.family_overrides {
            if !known(family) {
                return Err(DomainError::Validation(format!("unknown theme: {family}")));
            }
            check_overrides(overrides)?;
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
    fn accepts_every_family_and_hex_accents() {
        for key in FAMILY_KEYS {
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
    fn rejects_an_unknown_family_or_a_variant_key() {
        for bad in ["neon", "nord-light"] {
            let theme = SiteTheme {
                theme: bad.to_owned(),
                ..Default::default()
            };
            assert!(theme.validate().is_err(), "{bad} is not a family");
        }
    }

    #[test]
    fn rejects_an_unknown_mode() {
        let theme = SiteTheme {
            mode: "sideways".to_owned(),
            ..Default::default()
        };
        assert!(theme.validate().is_err());
    }

    #[test]
    fn accepts_an_empty_site_accent_as_the_theme_default() {
        assert!(theme_with("").validate().is_ok());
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
    fn a_page_override_may_name_a_family() {
        let mut theme = SiteTheme::default();
        theme.page_overrides.insert(
            "home".to_owned(),
            PageOverride {
                theme: Some("nord".to_owned()),
                accent: None,
            },
        );
        assert!(theme.validate().is_ok());

        theme.page_overrides.insert(
            "about".to_owned(),
            PageOverride {
                theme: Some("nord-light".to_owned()),
                accent: None,
            },
        );
        assert!(theme.validate().is_err(), "a variant key is not a family");
    }

    #[test]
    fn family_overrides_are_a_snapshot_keyed_by_family() {
        let mut theme = SiteTheme::default();
        theme.family_overrides.insert(
            "nord".to_owned(),
            std::collections::BTreeMap::from([(
                "home".to_owned(),
                PageOverride {
                    theme: None,
                    accent: Some("#123456".to_owned()),
                },
            )]),
        );
        assert!(theme.validate().is_ok());

        // A family_overrides key must itself be a known family/custom slug.
        theme.family_overrides.clear();
        theme
            .family_overrides
            .insert("not-a-family".to_owned(), Default::default());
        assert!(theme.validate().is_err());

        // The nested overrides are validated the same way page_overrides are.
        theme.family_overrides.clear();
        theme.family_overrides.insert(
            "nord".to_owned(),
            std::collections::BTreeMap::from([("secret".to_owned(), PageOverride::default())]),
        );
        assert!(theme.validate().is_err());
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
        assert!(custom("nord").validate().is_err(), "built-in name reserved");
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
