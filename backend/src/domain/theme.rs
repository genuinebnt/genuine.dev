//! The site's appearance: the theme family every visitor starts on, the families the
//! header lets readers switch to, and whether accent words animate (Settings →
//! Appearance, docs/redesign `SettingsMore`).
//!
//! This value is inlined into the pre-paint boot script, so every field is validated
//! on construction: a family must be one the stylesheet ships.

use serde::{Deserialize, Serialize};

use super::DomainError;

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

fn every_family() -> Vec<String> {
    FAMILY_KEYS.iter().map(|key| (*key).to_owned()).collect()
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct SiteTheme {
    /// The family a first-time visitor sees.
    pub theme: String,
    /// The families the header's picker offers, in catalogue order.
    #[serde(default = "every_family")]
    pub reader_families: Vec<String>,
    /// Whether the multicolour accent words (`.rgb`) animate.
    #[serde(default = "default_true")]
    pub accent_words: bool,
}

impl Default for SiteTheme {
    fn default() -> Self {
        Self {
            theme: "genuine".to_owned(),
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
        if !FAMILY_KEYS.contains(&self.theme.as_str()) {
            self.theme = Self::default().theme;
        }
        if !self.reader_families.contains(&self.theme) {
            self.reader_families.push(self.theme.clone());
        }
        self
    }

    pub fn validate(&self) -> Result<(), DomainError> {
        if !FAMILY_KEYS.contains(&self.theme.as_str()) {
            return Err(DomainError::Validation(format!(
                "unknown theme: {}",
                self.theme
            )));
        }
        for family in &self.reader_families {
            if !FAMILY_KEYS.contains(&family.as_str()) {
                return Err(DomainError::Validation(format!("unknown theme: {family}")));
            }
        }
        // The default is where every visitor starts, so a reader must be able to
        // come back to it from the picker.
        if !self.reader_families.contains(&self.theme) {
            return Err(DomainError::Validation(
                "readers must be able to pick the default theme".to_owned(),
            ));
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
    fn rejects_an_unknown_family_or_a_variant_key() {
        for theme in ["paper", "genuine-light"] {
            let site = SiteTheme {
                theme: theme.to_owned(),
                ..SiteTheme::default()
            };
            assert!(site.validate().is_err(), "{theme} is not a family");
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
    fn the_default_family_must_stay_pickable() {
        let site = SiteTheme {
            theme: "nord".to_owned(),
            reader_families: vec!["genuine".to_owned()],
            ..SiteTheme::default()
        };
        assert!(site.validate().is_err());
    }

    #[test]
    fn a_stored_retired_family_reads_as_the_default() {
        let site = SiteTheme {
            theme: "ayu".to_owned(),
            reader_families: vec!["ayu".to_owned(), "default".to_owned(), "nord".to_owned()],
            accent_words: true,
        }
        .without_retired_families();
        assert_eq!(site.theme, "genuine");
        assert_eq!(site.reader_families, ["nord", "genuine"]);
        assert!(site.validate().is_ok());
    }

    #[test]
    fn a_stored_theme_from_before_the_picker_list_reads_with_every_family() {
        let site: SiteTheme = serde_json::from_str(
            r##"{"theme":"nord","mode":"dark","accent":"#00d4a4","page_overrides":{}}"##,
        )
        .unwrap();
        assert_eq!(site.theme, "nord");
        assert_eq!(site.reader_families.len(), FAMILY_KEYS.len());
        assert!(site.accent_words);
    }
}
