//! A post's social card: the 1200×630 share image's layout and wording, kept in the
//! document's `metadata.social` (the AuthorTools board's Social card).

use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;

use super::DomainError;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SocialLayout {
    /// Topic and minutes, the title, the domain.
    #[default]
    Title,
    /// The title beside the post's cover image.
    Diagram,
    /// A line from the post, large, with the title under it.
    Quote,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct SocialCard {
    #[serde(default)]
    pub layout: SocialLayout,
    /// Replaces the post's title on the card and in `og:title`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    /// The line the Quote layout shows.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quote: Option<String>,
}

const TITLE_MAX: usize = 120;
const QUOTE_MAX: usize = 280;

impl SocialCard {
    pub const METADATA_KEY: &'static str = "social";

    /// Trims the wording, drops what is blank, and checks it fits the card.
    pub fn normalized(self) -> Result<Self, DomainError> {
        let title = non_blank(self.title);
        let quote = non_blank(self.quote);
        if title
            .as_ref()
            .is_some_and(|t| t.chars().count() > TITLE_MAX)
        {
            return Err(DomainError::Validation(format!(
                "a card title of at most {TITLE_MAX} characters"
            )));
        }
        if quote
            .as_ref()
            .is_some_and(|q| q.chars().count() > QUOTE_MAX)
        {
            return Err(DomainError::Validation(format!(
                "a quote of at most {QUOTE_MAX} characters"
            )));
        }
        if self.layout == SocialLayout::Quote && quote.is_none() {
            return Err(DomainError::Validation(
                "the Quote layout needs a line to quote".to_owned(),
            ));
        }
        Ok(Self {
            layout: self.layout,
            title,
            quote,
        })
    }

    /// The card stored on a document, or the default when there is none or it no
    /// longer parses.
    pub fn from_metadata(metadata: &JsonValue) -> Self {
        metadata
            .get(Self::METADATA_KEY)
            .and_then(|value| serde_json::from_value(value.clone()).ok())
            .unwrap_or_default()
    }
}

fn non_blank(text: Option<String>) -> Option<String> {
    text.map(|t| t.trim().to_owned()).filter(|t| !t.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn blank_wording_is_dropped_and_long_wording_refused() {
        let card = SocialCard {
            layout: SocialLayout::Title,
            title: Some("   ".to_owned()),
            quote: None,
        };
        assert_eq!(card.normalized().unwrap().title, None);
        let long = SocialCard {
            title: Some("t".repeat(121)),
            ..SocialCard::default()
        };
        assert!(long.normalized().is_err());
    }

    #[test]
    fn the_quote_layout_needs_a_quote() {
        let card = SocialCard {
            layout: SocialLayout::Quote,
            ..SocialCard::default()
        };
        assert!(card.normalized().is_err());
    }

    #[test]
    fn a_missing_or_malformed_card_reads_as_the_title_layout() {
        assert_eq!(SocialCard::from_metadata(&json!({})), SocialCard::default());
        assert_eq!(
            SocialCard::from_metadata(&json!({ "social": { "layout": "poster" } })),
            SocialCard::default()
        );
        assert_eq!(
            SocialCard::from_metadata(&json!({ "social": { "layout": "quote", "quote": "x" } }))
                .layout,
            SocialLayout::Quote
        );
    }
}
