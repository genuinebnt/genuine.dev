//! Draft review links: a private URL that shows one document to people without an
//! account, for a fixed time, optionally letting them comment on a passage.

use serde::{Deserialize, Serialize};
use time::{Duration, OffsetDateTime};

use super::DomainError;

/// How long a review link stays open, as the AuthorTools board offers it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ReviewExpiry {
    #[serde(rename = "1d")]
    OneDay,
    #[serde(rename = "7d")]
    SevenDays,
    #[serde(rename = "30d")]
    ThirtyDays,
}

impl ReviewExpiry {
    pub fn closes_at(self, from: OffsetDateTime) -> OffsetDateTime {
        let days = match self {
            ReviewExpiry::OneDay => 1,
            ReviewExpiry::SevenDays => 7,
            ReviewExpiry::ThirtyDays => 30,
        };
        from + Duration::days(days)
    }
}

/// What a reviewer may do with the draft.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ReviewAccess {
    Read,
    Comment,
}

/// A link's state at a given moment: the owner can revoke it early, and it closes on
/// its own at `expires_at`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ReviewLinkState {
    Open,
    Expired,
    Revoked,
}

impl ReviewLinkState {
    pub fn at(
        now: OffsetDateTime,
        expires_at: OffsetDateTime,
        revoked_at: Option<OffsetDateTime>,
    ) -> Self {
        if revoked_at.is_some() {
            ReviewLinkState::Revoked
        } else if now >= expires_at {
            ReviewLinkState::Expired
        } else {
            ReviewLinkState::Open
        }
    }
}

const NAME_MAX: usize = 40;
const BODY_MAX: usize = 2000;
const ANCHOR_MAX: usize = 300;

/// A reviewer's comment, checked before it is stored: who (a name, no account), what
/// it is about (the quoted passage, empty for the whole draft) and what it says.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReviewComment {
    pub author: String,
    pub anchor: String,
    pub body: String,
}

impl ReviewComment {
    pub fn new(author: &str, anchor: &str, body: &str) -> Result<Self, DomainError> {
        let author = author.trim();
        let anchor = anchor.trim();
        let body = body.trim();
        if author.is_empty() || author.chars().count() > NAME_MAX {
            return Err(DomainError::Validation(format!(
                "a name of 1 to {NAME_MAX} characters"
            )));
        }
        if body.is_empty() || body.chars().count() > BODY_MAX {
            return Err(DomainError::Validation(format!(
                "a comment of 1 to {BODY_MAX} characters"
            )));
        }
        if anchor.chars().count() > ANCHOR_MAX {
            return Err(DomainError::Validation(format!(
                "a quoted passage of at most {ANCHOR_MAX} characters"
            )));
        }
        Ok(Self {
            author: author.to_owned(),
            anchor: anchor.to_owned(),
            body: body.to_owned(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(day: i64) -> OffsetDateTime {
        OffsetDateTime::UNIX_EPOCH + Duration::days(day)
    }

    #[test]
    fn a_link_is_open_until_it_expires_and_closed_from_that_moment() {
        let expires = ReviewExpiry::SevenDays.closes_at(at(0));
        assert_eq!(
            ReviewLinkState::at(at(6), expires, None),
            ReviewLinkState::Open
        );
        assert_eq!(
            ReviewLinkState::at(at(7), expires, None),
            ReviewLinkState::Expired
        );
    }

    #[test]
    fn a_revoked_link_is_closed_even_before_it_expires() {
        let expires = ReviewExpiry::ThirtyDays.closes_at(at(0));
        assert_eq!(
            ReviewLinkState::at(at(1), expires, Some(at(1))),
            ReviewLinkState::Revoked
        );
    }

    #[test]
    fn a_comment_needs_a_name_and_a_body_within_their_limits() {
        assert!(ReviewComment::new("Maya", "some thread", "Why not wait-free?").is_ok());
        assert!(
            ReviewComment::new("  ", "", "text").is_err(),
            "name required"
        );
        assert!(
            ReviewComment::new("Maya", "", " ").is_err(),
            "body required"
        );
        assert!(ReviewComment::new(&"m".repeat(41), "", "text").is_err());
        assert!(ReviewComment::new("Maya", &"q".repeat(301), "text").is_err());
    }

    #[test]
    fn a_comment_on_the_whole_draft_has_an_empty_anchor() {
        let comment = ReviewComment::new("Maya", "", "Reads well.").unwrap();
        assert_eq!(comment.anchor, "");
    }
}
