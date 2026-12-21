//! What a new post starts with and how the editor saves it (Settings → Writing defaults,
//! docs/redesign board 27, M213).

use serde::{Deserialize, Serialize};

use super::DomainError;

const MAX_TOPIC_KEY: usize = 60;
const MAX_TEMPLATE: usize = 4000;

/// How long after the last keystroke a draft that exists on the server saves itself.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum Autosave {
    #[default]
    #[serde(rename = "2.5")]
    Quick,
    #[serde(rename = "5")]
    Relaxed,
    #[serde(rename = "10")]
    Slow,
}

/// Which dictionary the editor underlines with. `Off` keeps the browser's spellcheck out of the editor, as it
/// always was.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum SpellcheckLanguage {
    #[default]
    #[serde(rename = "off")]
    Off,
    #[serde(rename = "en-US")]
    EnglishUs,
    #[serde(rename = "en-GB")]
    EnglishUk,
    #[serde(rename = "en-IN")]
    EnglishIndia,
    #[serde(rename = "de")]
    German,
    #[serde(rename = "fr")]
    French,
    #[serde(rename = "es")]
    Spanish,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct WritingDefaults {
    /// A topic key; a new post starts in it unless it is the next part of a series.
    pub default_topic: Option<String>,
    /// Markdown a new post's body starts with. Empty starts blank.
    pub new_post_template: String,
    pub autosave: Autosave,
    /// Straight quotes become curly as the owner types.
    pub smart_quotes: bool,
    pub spellcheck_language: SpellcheckLanguage,
}

impl WritingDefaults {
    pub const SETTINGS_KEY: &'static str = "writing_defaults";

    pub fn validate(&self) -> Result<(), DomainError> {
        if let Some(key) = &self.default_topic
            && (key.is_empty()
                || key.len() > MAX_TOPIC_KEY
                || !key
                    .chars()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-'))
        {
            return Err(DomainError::Validation(
                "a topic key is lowercase letters, digits and dashes".to_owned(),
            ));
        }
        if self.new_post_template.chars().count() > MAX_TEMPLATE {
            return Err(DomainError::Validation(format!(
                "the template is limited to {MAX_TEMPLATE} characters"
            )));
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_empty_saved_blob_starts_a_blank_post_and_saves_as_it_always_did() {
        let saved: WritingDefaults = serde_json::from_value(serde_json::json!({})).unwrap();
        assert_eq!(saved, WritingDefaults::default());
        assert_eq!(saved.autosave, Autosave::Quick);
    }

    #[test]
    fn a_blob_saved_before_these_settings_keeps_straight_quotes_and_no_spellcheck() {
        let saved: WritingDefaults =
            serde_json::from_value(serde_json::json!({ "autosave": "5" })).unwrap();
        assert!(!saved.smart_quotes);
        assert_eq!(saved.spellcheck_language, SpellcheckLanguage::Off);
    }

    #[test]
    fn a_language_the_editor_does_not_offer_is_refused() {
        let unknown = serde_json::json!({ "spellcheck_language": "xx-YY" });
        assert!(serde_json::from_value::<WritingDefaults>(unknown).is_err());
        let british = serde_json::json!({ "spellcheck_language": "en-GB" });
        let saved: WritingDefaults = serde_json::from_value(british).unwrap();
        assert_eq!(saved.spellcheck_language, SpellcheckLanguage::EnglishUk);
    }

    #[test]
    fn a_topic_key_must_look_like_one() {
        let with_topic = |key: &str| WritingDefaults {
            default_topic: Some(key.to_owned()),
            ..Default::default()
        };
        assert!(with_topic("rust").validate().is_ok());
        assert!(with_topic("Lock Free").validate().is_err());
        assert!(with_topic("").validate().is_err());
    }

    #[test]
    fn a_template_over_the_limit_is_refused() {
        let long = WritingDefaults {
            new_post_template: "x".repeat(MAX_TEMPLATE + 1),
            ..Default::default()
        };
        assert!(long.validate().is_err());
    }
}
