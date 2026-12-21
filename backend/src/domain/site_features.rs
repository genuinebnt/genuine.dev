//! Which optional parts of the site are switched on, and the words the site uses for its sections
//! (Settings → Features and words, docs/redesign board 29, M297 and M298).
//!
//! Comments, the wiki and Ask already have a home of their own (Settings → Analytics and comments,
//! Navigation, AI) and stay there; this holds the features that had no switch at all.

use serde::{Deserialize, Serialize};

use super::DomainError;

/// Optional features, all on by default so a site that never opens the page behaves as before.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct SiteFeatures {
    /// The public wall of notes at /guestbook and the form that fills it.
    pub guestbook: bool,
    /// The short notes at /til, their feed and their place in search.
    pub til: bool,
    /// /glossary and the dotted terms inside posts.
    pub glossary: bool,
    /// The sign-up form in the footer and on a finished post, and the /newsletter pages.
    pub newsletter: bool,
    /// The Run button under runnable code. The sandbox still has to be set up on the server.
    pub code_runner: bool,
}

impl SiteFeatures {
    pub const SETTINGS_KEY: &'static str = "site_features";
}

impl Default for SiteFeatures {
    fn default() -> Self {
        Self {
            guestbook: true,
            til: true,
            glossary: true,
            newsletter: true,
            code_runner: true,
        }
    }
}

const MAX_WORD: usize = 24;

/// The names of the sections as readers see them: navigation, page titles, breadcrumbs, emails.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct SiteWords {
    pub writing: String,
    pub til: String,
    pub guestbook: String,
}

impl SiteWords {
    pub const SETTINGS_KEY: &'static str = "site_words";

    /// Each word must be there, short and on one line.
    pub fn validate(&self) -> Result<(), DomainError> {
        for (name, word) in [
            ("Articles", &self.writing),
            ("Notes", &self.til),
            ("Guestbook", &self.guestbook),
        ] {
            let trimmed = word.trim();
            if trimmed.is_empty() {
                return Err(DomainError::Validation(format!(
                    "the word for {name} cannot be empty"
                )));
            }
            if trimmed.chars().count() > MAX_WORD || trimmed.chars().any(char::is_control) {
                return Err(DomainError::Validation(format!(
                    "the word for {name} must be one line of at most {MAX_WORD} characters"
                )));
            }
        }
        Ok(())
    }
}

impl Default for SiteWords {
    fn default() -> Self {
        Self {
            writing: "Articles".to_owned(),
            til: "TIL".to_owned(),
            guestbook: "Guestbook".to_owned(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_site_that_never_opened_the_page_keeps_every_feature() {
        let features: SiteFeatures = serde_json::from_str("{}").unwrap();
        assert_eq!(features, SiteFeatures::default());
        assert!(
            features.guestbook
                && features.til
                && features.glossary
                && features.newsletter
                && features.code_runner
        );
    }

    #[test]
    fn a_saved_switch_leaves_the_others_on() {
        let features: SiteFeatures = serde_json::from_str(r#"{"guestbook":false}"#).unwrap();
        assert!(!features.guestbook);
        assert!(features.til && features.newsletter);
    }

    #[test]
    fn rejects_an_empty_word() {
        let words = SiteWords {
            til: "  ".to_owned(),
            ..SiteWords::default()
        };
        assert!(words.validate().is_err());
    }

    #[test]
    fn rejects_a_word_with_a_line_break_or_too_long() {
        let broken = SiteWords {
            writing: "Two\nlines".to_owned(),
            ..SiteWords::default()
        };
        let long = SiteWords {
            guestbook: "x".repeat(25),
            ..SiteWords::default()
        };
        assert!(broken.validate().is_err());
        assert!(long.validate().is_err());
    }

    #[test]
    fn accepts_the_board_examples() {
        let words = SiteWords {
            writing: "Articles".to_owned(),
            til: "Notes".to_owned(),
            guestbook: "Say hi".to_owned(),
        };
        assert!(words.validate().is_ok());
    }
}
