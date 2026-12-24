//! Closing the site for planned work (Settings → Site notice): readers get the gateway's own page with the owner's words and
//! the time it opens again, and at that time it opens by itself.

use serde::{Deserialize, Serialize};
use time::OffsetDateTime;

use super::DomainError;

const MAX_MESSAGE: usize = 200;

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Maintenance {
    pub closed: bool,
    /// What the page says. Empty gives its own words.
    pub message: String,
    /// The page names this moment and the site opens at it. Without one the owner opens it.
    #[serde(with = "time::serde::rfc3339::option")]
    pub opens_at: Option<OffsetDateTime>,
}

/// What the maintenance page is told.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ClosedSign {
    pub message: String,
    #[serde(with = "time::serde::rfc3339::option")]
    pub opens_at: Option<OffsetDateTime>,
}

impl Maintenance {
    pub const SETTINGS_KEY: &'static str = "maintenance";

    pub fn validate(&self) -> Result<(), DomainError> {
        if self.message.chars().count() > MAX_MESSAGE {
            return Err(DomainError::Validation(format!(
                "what the maintenance page says is limited to {MAX_MESSAGE} characters"
            )));
        }
        Ok(())
    }

    /// The sign on the door at `now`, or `None` while the site is open.
    pub fn sign_at(&self, now: OffsetDateTime) -> Option<ClosedSign> {
        let is_over = self.opens_at.is_some_and(|opens| opens <= now);
        (self.closed && !is_over).then(|| ClosedSign {
            message: self.message.trim().to_owned(),
            opens_at: self.opens_at,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::Duration;

    #[test]
    fn a_closed_site_opens_by_itself_at_its_time() {
        let now = OffsetDateTime::now_utc();
        let closed = Maintenance {
            closed: true,
            message: "  Moving servers ".to_owned(),
            opens_at: Some(now + Duration::hours(1)),
        };
        assert_eq!(closed.sign_at(now).unwrap().message, "Moving servers");
        assert!(closed.sign_at(now + Duration::hours(1)).is_none());
    }

    #[test]
    fn a_site_closed_with_no_time_stays_closed_and_one_never_closed_is_open() {
        let now = OffsetDateTime::now_utc();
        let closed = Maintenance {
            closed: true,
            ..Maintenance::default()
        };
        assert!(closed.sign_at(now + Duration::days(9)).is_some());
        assert!(Maintenance::default().sign_at(now).is_none());
    }
}
