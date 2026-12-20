//! What a first-time reader sees before they touch Aa, and how much the site moves
//! (Settings → Reading and motion, docs/redesign board 27, M205 and M206). Every
//! field is a closed choice, so a stored or posted value that is not one of them is
//! refused when it is parsed and nothing needs a separate validation pass.

use serde::{Deserialize, Serialize};

/// Body text size a reader starts at. Readers who pick their own size keep it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum TextSize {
    Small,
    Default,
    Large,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum LineSpacing {
    Compact,
    Default,
    Relaxed,
}

/// Where footnotes show.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum FootnotePlacement {
    Side,
    Hover,
    End,
}

/// A code setting left to the device (`Auto`: phones wrap and hide line numbers) or forced.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum CodeChoice {
    Auto,
    On,
    Off,
}

/// How much the site moves for everyone. A reader's own reduce-motion switch still wins.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum MotionLevel {
    Full,
    /// Same motion at half the duration.
    Calm,
    Off,
}

/// The moments that can be switched off on their own. A moment joins this list when it ships.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Moments {
    /// The ring and check when a reader finishes an article.
    pub finish: bool,
    /// Cover art that loops.
    pub covers: bool,
}

/// A blob saved before a field existed keeps what it has and takes the default for the rest.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct SiteReading {
    pub text_size: TextSize,
    pub line_spacing: LineSpacing,
    pub footnotes: FootnotePlacement,
    pub code_lines: CodeChoice,
    pub code_wrap: CodeChoice,
    pub motion: MotionLevel,
    pub moments: Moments,
    /// Single-key shortcuts (`/`, `g h` and the like) for readers who are not signed in. Some people type into the page.
    pub reader_shortcuts: bool,
}

impl SiteReading {
    pub const SETTINGS_KEY: &'static str = "site_reading";
}

impl Default for SiteReading {
    /// What the site did before the owner could choose: nothing set, everything moving.
    fn default() -> Self {
        Self {
            text_size: TextSize::Default,
            line_spacing: LineSpacing::Default,
            footnotes: FootnotePlacement::Side,
            code_lines: CodeChoice::Auto,
            code_wrap: CodeChoice::Auto,
            motion: MotionLevel::Full,
            moments: Moments {
                finish: true,
                covers: true,
            },
            reader_shortcuts: true,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_blob_saved_before_a_field_existed_keeps_its_choices_and_defaults_the_rest() {
        let old = serde_json::json!({ "text_size": "large" });
        let reading: SiteReading = serde_json::from_value(old).unwrap();
        assert_eq!(reading.text_size, TextSize::Large);
        assert!(reading.reader_shortcuts);
    }

    #[test]
    fn rejects_a_text_size_the_site_does_not_have() {
        let mut value = serde_json::to_value(SiteReading::default()).unwrap();
        value["text_size"] = "huge".into();
        assert!(serde_json::from_value::<SiteReading>(value).is_err());
    }

    #[test]
    fn choices_serialise_as_the_words_the_reader_stores() {
        let value = serde_json::to_value(SiteReading::default()).unwrap();
        assert_eq!(value["text_size"], "default");
        assert_eq!(value["footnotes"], "side");
        assert_eq!(value["motion"], "full");
    }
}
