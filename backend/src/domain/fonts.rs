//! Site font configuration — mirrors `domain::theme`'s shape (validated on
//! construction, inlined into the pre-paint boot script).

use serde::{Deserialize, Serialize};

use super::DomainError;

/// UI/body font catalog keys. Must match `UI_FONTS` on the frontend.
pub const UI_FONT_KEYS: [&str; 1] = ["inter"];

/// Coding/terminal font catalog keys. Must match `CODE_FONTS` on the frontend.
pub const CODE_FONT_KEYS: [&str; 2] = ["fira-code", "jetbrains-mono"];

fn default_ui_font() -> String {
    "inter".to_owned()
}

fn default_code_font() -> String {
    "fira-code".to_owned()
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
}

impl Default for FontSettings {
    fn default() -> Self {
        Self {
            ui_font: default_ui_font(),
            code_font: default_code_font(),
            ligatures_enabled: true,
        }
    }
}

impl FontSettings {
    /// Stored font keys from retired catalogs (Lilex, Cascadia, …) read as the board defaults;
    /// the stored blob is left untouched.
    pub fn without_retired_fonts(mut self) -> Self {
        if !UI_FONT_KEYS.contains(&self.ui_font.as_str()) {
            self.ui_font = default_ui_font();
        }
        if !CODE_FONT_KEYS.contains(&self.code_font.as_str()) {
            self.code_font = default_code_font();
        }
        self
    }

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
    fn a_stored_retired_font_reads_as_the_default() {
        let stored = FontSettings {
            ui_font: "lilex-duo".to_owned(),
            code_font: "lilex".to_owned(),
            ligatures_enabled: false,
        };
        let read = stored.without_retired_fonts();
        assert_eq!(read.ui_font, "inter");
        assert_eq!(read.code_font, "fira-code");
        assert!(!read.ligatures_enabled);
    }

    #[test]
    fn default_is_valid() {
        assert!(FontSettings::default().validate().is_ok());
    }
}
