//! A source "Suggest more" may offer for a post (AGENT-PLAN §65.1, R2), and how it was checked.

use serde::Serialize;

use super::ReferenceKind;

/// How a suggestion's page was found to be what the index said it is.
#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum Verification {
    /// The page was fetched and its own title matches the record's.
    Checked,
    /// The page answered 401, 402 or 403: it needs a subscription (or turns away programs), so its title could
    /// not be read. Offered, but said so, and only added on purpose.
    Paywalled,
}

/// One work an index returned. Titles and authors are the index's own words, never a model's.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct Suggested {
    pub title: String,
    pub author: String,
    pub url: String,
    pub year: Option<i64>,
    /// Which index it came from, so the card can say what was searched.
    pub source: &'static str,
    /// What the reference list files it under: a paper, an article (documentation), a video (a talk).
    pub kind: ReferenceKind,
    /// The index's own summary (an RFC's abstract, a documentation page's first lines), when it has one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub summary: Option<String>,
    /// Set once the page was opened; a suggestion that is not verified is never shown.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub verification: Option<Verification>,
}
