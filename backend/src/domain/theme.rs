//! The site's appearance: the theme family and accent every visitor starts on, chosen
//! apart for light and for dark, the families the header lets readers switch to, and
//! whether accent words animate (Settings → Appearance, docs/redesign `SettingsMore`).
//!
//! This value is inlined into the pre-paint boot script, so every field is validated
//! on construction: a family must be one the stylesheet ships.

use serde::{Deserialize, Serialize};

use super::DomainError;
use super::color::valid_hex;

/// Theme families the stylesheet defines, each with a dark and a light variant chosen
/// at render time by the visitor's system or header setting. Must match
/// `THEME_FAMILIES` on the frontend.
pub const FAMILY_KEYS: [&str; 7] = [
    "genuine",
    "nord",
    "gruvbox",
    "rose",
    "catppuccin",
    "one",
    "marginal",
];

/// Accents the stylesheet names, each with a dark and a light value. Must match `ACCENT_PRESETS` on the frontend.
pub const ACCENT_KEYS: [&str; 9] = [
    "red", "teal", "orange", "blue", "purple", "yellow", "copper", "rose", "sky",
];

fn every_family() -> Vec<String> {
    FAMILY_KEYS.iter().map(|key| (*key).to_owned()).collect()
}

fn default_true() -> bool {
    true
}

/// The mode the site opens in for a visitor who has not picked one.
#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum DefaultMode {
    /// Whatever the visitor's device is set to.
    #[default]
    System,
    Light,
    Dark,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(try_from = "StoredSiteTheme")]
pub struct SiteTheme {
    pub default_mode: DefaultMode,
    /// The family a first-time visitor sees in dark mode.
    pub dark_theme: String,
    /// The accent that goes with it: a named one, a `#rrggbb`, or `None` for the theme's own.
    pub dark_accent: Option<String>,
    /// The family a first-time visitor sees in light mode.
    pub light_theme: String,
    pub light_accent: Option<String>,
    /// The families the header's picker offers, in catalogue order.
    pub reader_families: Vec<String>,
    /// Whether the multicolour accent words (`.rgb`) animate.
    pub accent_words: bool,
}

/// What can be in the database, the settings history or a backup: a blob saved before light and dark
/// were set apart has one `theme`, which stands for both. Its `mode`, where it has one, was a retired
/// setting and is not read as the default mode.
#[derive(Deserialize)]
struct StoredSiteTheme {
    #[serde(default)]
    default_mode: DefaultMode,
    theme: Option<String>,
    dark_theme: Option<String>,
    dark_accent: Option<String>,
    light_theme: Option<String>,
    light_accent: Option<String>,
    #[serde(default = "every_family")]
    reader_families: Vec<String>,
    #[serde(default = "default_true")]
    accent_words: bool,
}

impl TryFrom<StoredSiteTheme> for SiteTheme {
    type Error = DomainError;

    fn try_from(stored: StoredSiteTheme) -> Result<Self, DomainError> {
        let missing = |mode: &str| DomainError::Validation(format!("missing {mode}_theme"));
        Ok(Self {
            default_mode: stored.default_mode,
            dark_theme: stored
                .dark_theme
                .or_else(|| stored.theme.clone())
                .ok_or_else(|| missing("dark"))?,
            dark_accent: stored.dark_accent,
            light_theme: stored
                .light_theme
                .or(stored.theme)
                .ok_or_else(|| missing("light"))?,
            light_accent: stored.light_accent,
            reader_families: stored.reader_families,
            accent_words: stored.accent_words,
        })
    }
}

impl Default for SiteTheme {
    fn default() -> Self {
        Self {
            default_mode: DefaultMode::System,
            dark_theme: "genuine".to_owned(),
            dark_accent: None,
            light_theme: "genuine".to_owned(),
            light_accent: None,
            reader_families: every_family(),
            accent_words: true,
        }
    }
}

impl SiteTheme {
    /// A stored theme that names a family the site no longer ships (the retired Default and Ayu
    /// palettes) reads as the default family instead of failing, so the stored value is never
    /// the reason a page cannot render. The stored blob is left as it is until the owner saves.
    pub fn without_retired_families(mut self) -> Self {
        self.reader_families
            .retain(|family| FAMILY_KEYS.contains(&family.as_str()));
        for theme in [&mut self.dark_theme, &mut self.light_theme] {
            if !FAMILY_KEYS.contains(&theme.as_str()) {
                *theme = "genuine".to_owned();
            }
            if !self.reader_families.contains(theme) {
                self.reader_families.push(theme.clone());
            }
        }
        self
    }

    pub fn validate(&self) -> Result<(), DomainError> {
        for family in &self.reader_families {
            if !FAMILY_KEYS.contains(&family.as_str()) {
                return Err(DomainError::Validation(format!("unknown theme: {family}")));
            }
        }
        for theme in [&self.dark_theme, &self.light_theme] {
            if !FAMILY_KEYS.contains(&theme.as_str()) {
                return Err(DomainError::Validation(format!("unknown theme: {theme}")));
            }
            // The defaults are where every visitor starts, so a reader must be able to
            // come back to them from the picker.
            if !self.reader_families.contains(theme) {
                return Err(DomainError::Validation(
                    "readers must be able to pick the default themes".to_owned(),
                ));
            }
        }
        for accent in [&self.dark_accent, &self.light_accent]
            .into_iter()
            .flatten()
        {
            if !ACCENT_KEYS.contains(&accent.as_str()) && !valid_hex(accent) {
                return Err(DomainError::Validation(format!("unknown accent: {accent}")));
            }
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_default_is_valid() {
        assert!(SiteTheme::default().validate().is_ok());
    }

    #[test]
    fn rejects_an_unknown_family_or_a_variant_key_in_either_mode() {
        for theme in ["paper", "genuine-light"] {
            let dark = SiteTheme {
                dark_theme: theme.to_owned(),
                ..SiteTheme::default()
            };
            let light = SiteTheme {
                light_theme: theme.to_owned(),
                ..SiteTheme::default()
            };
            assert!(dark.validate().is_err(), "{theme} is not a family");
            assert!(light.validate().is_err(), "{theme} is not a family");
        }
    }

    #[test]
    fn an_accent_is_a_named_one_or_a_hex_colour() {
        let with = |accent: &str| SiteTheme {
            light_accent: Some(accent.to_owned()),
            ..SiteTheme::default()
        };
        assert!(with("teal").validate().is_ok());
        assert!(with("#336699").validate().is_ok());
        for accent in ["", "crimson", "#369", "red;}"] {
            assert!(with(accent).validate().is_err(), "{accent:?}");
        }
    }

    #[test]
    fn rejects_an_unknown_family_among_the_reader_picks() {
        let site = SiteTheme {
            reader_families: vec!["genuine".to_owned(), "solarized".to_owned()],
            ..SiteTheme::default()
        };
        assert!(site.validate().is_err());
    }

    #[test]
    fn both_default_families_must_stay_pickable() {
        let site = SiteTheme {
            light_theme: "nord".to_owned(),
            reader_families: vec!["genuine".to_owned()],
            ..SiteTheme::default()
        };
        assert!(site.validate().is_err());
    }

    #[test]
    fn a_stored_retired_family_reads_as_the_default() {
        let site = SiteTheme {
            dark_theme: "ayu".to_owned(),
            light_theme: "nord".to_owned(),
            reader_families: vec!["ayu".to_owned(), "default".to_owned()],
            ..SiteTheme::default()
        }
        .without_retired_families();
        assert_eq!(site.dark_theme, "genuine");
        assert_eq!(site.light_theme, "nord");
        assert_eq!(site.reader_families, ["genuine", "nord"]);
        assert!(site.validate().is_ok());
    }

    #[test]
    fn a_theme_stored_before_light_and_dark_were_apart_stands_for_both() {
        let site: SiteTheme = serde_json::from_str(
            r##"{"theme":"nord","mode":"dark","accent":"#00d4a4","page_overrides":{}}"##,
        )
        .unwrap();
        assert_eq!(site.dark_theme, "nord");
        assert_eq!(site.light_theme, "nord");
        assert_eq!((&site.dark_accent, &site.light_accent), (&None, &None));
        assert_eq!(site.default_mode, DefaultMode::System);
        assert_eq!(site.reader_families.len(), FAMILY_KEYS.len());
        assert!(site.accent_words);
    }

    #[test]
    fn a_value_with_no_theme_at_all_is_refused() {
        assert!(serde_json::from_str::<SiteTheme>(r#"{"accent_words":false}"#).is_err());
    }
}
