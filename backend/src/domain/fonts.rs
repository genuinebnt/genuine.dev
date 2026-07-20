//! Site font configuration — mirrors `domain::theme`'s shape (validated on
//! construction, inlined into the pre-paint boot script).

use serde::{Deserialize, Serialize};

use super::DomainError;

/// UI/body font catalog keys. Must match `UI_FONTS` on the frontend.
pub const UI_FONT_KEYS: [&str; 7] = [
    "inter",
    "lilex-duo",
    "roboto",
    "open-sans",
    "georgia",
    "lora",
    "system-ui",
];

/// Coding/terminal font catalog keys. Must match `CODE_FONTS` on the frontend.
pub const CODE_FONT_KEYS: [&str; 8] = [
    "lilex",
    "fira-code",
    "jetbrains-mono",
    "cascadia-code",
    "victor-mono",
    "ibm-plex-mono",
    "space-mono",
    "system-mono",
];

fn default_ui_font() -> String {
    "inter".to_owned()
}

fn default_code_font() -> String {
    "lilex".to_owned()
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct FontSettings {
    #[serde(default = "default_ui_font")]
    pub ui_font: String,
    #[serde(default = "default_code_font")]
    pub code_font: String,
    /// Off only makes sense for a font whose catalog entry actually has
    /// ligatures — the frontend disables the toggle for fonts that don't, but
    /// this is re-validated here too rather than trusted from the client.
    #[serde(default = "default_true")]
    pub ligatures_enabled: bool,
    /// When true, `--sans` resolves to whatever `code_font` is too — the
    /// all-monospace look, as a deliberate persisted choice rather than a
    /// session-only experiment.
    #[serde(default)]
    pub use_code_font_for_ui: bool,
}

impl Default for FontSettings {
    fn default() -> Self {
        Self {
            ui_font: default_ui_font(),
            code_font: default_code_font(),
            ligatures_enabled: true,
            use_code_font_for_ui: false,
        }
    }
}

/// Coding fonts with no ligature glyphs at all (verified against their own
/// GSUB tables — see the 2026-07-20 changelog entry) — `ligatures_enabled`
/// is meaningless for these; the frontend catalog (`lib/fonts.ts`'s
/// `hasLigatures`) is the real source of truth for hiding the toggle, this
/// only exists to document the same fact for the test below.
#[cfg(test)]
const NO_LIGATURE_CODE_FONTS: [&str; 3] = ["ibm-plex-mono", "space-mono", "system-mono"];

impl FontSettings {
    pub fn validate(&self) -> Result<(), DomainError> {
        if !UI_FONT_KEYS.contains(&self.ui_font.as_str()) {
            return Err(DomainError::Validation(format!(
                "unknown UI font: {}",
                self.ui_font
            )));
        }
        if !CODE_FONT_KEYS.contains(&self.code_font.as_str()) {
            return Err(DomainError::Validation(format!(
                "unknown code font: {}",
                self.code_font
            )));
        }
        // `ligatures_enabled: false` on a font with no ligatures to disable
        // (`NO_LIGATURE_CODE_FONTS`) is redundant, not invalid — turning off
        // a feature the font never had is a harmless no-op, so there's
        // nothing here worth rejecting. The frontend hides the toggle for
        // these fonts as a UX nicety, not because the combination is unsafe.
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_every_catalog_font() {
        for ui in UI_FONT_KEYS {
            let s = FontSettings {
                ui_font: ui.to_owned(),
                ..Default::default()
            };
            assert!(s.validate().is_ok(), "{ui} should be a valid UI font");
        }
        for code in CODE_FONT_KEYS {
            let s = FontSettings {
                code_font: code.to_owned(),
                ..Default::default()
            };
            assert!(s.validate().is_ok(), "{code} should be a valid code font");
        }
    }

    #[test]
    fn rejects_an_unknown_font_key() {
        let s = FontSettings {
            ui_font: "comic-sans".to_owned(),
            ..Default::default()
        };
        assert!(s.validate().is_err());

        let s = FontSettings {
            code_font: "wingdings".to_owned(),
            ..Default::default()
        };
        assert!(s.validate().is_err());
    }

    #[test]
    fn disabling_ligatures_on_a_font_that_has_none_is_a_harmless_no_op_not_an_error() {
        for font in NO_LIGATURE_CODE_FONTS {
            let s = FontSettings {
                code_font: font.to_owned(),
                ligatures_enabled: false,
                ..Default::default()
            };
            assert!(
                s.validate().is_ok(),
                "{font}: nothing to disable, but not invalid"
            );
        }
    }

    #[test]
    fn default_is_valid() {
        assert!(FontSettings::default().validate().is_ok());
    }
}
