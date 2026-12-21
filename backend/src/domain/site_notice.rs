//! A bar above every public page, with an end date, and the switch that makes the owner's own
//! writes wait while a deploy runs (Settings → Site notice, docs/redesign board 27, M214).

use serde::{Deserialize, Serialize};
use time::OffsetDateTime;

use super::DomainError;

const MAX_MESSAGE: usize = 200;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum NoticeTone {
    #[default]
    Info,
    Warning,
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct SiteNotice {
    pub enabled: bool,
    pub message: String,
    pub tone: NoticeTone,
    /// After this moment the bar is gone without anyone switching it off.
    #[serde(with = "time::serde::rfc3339::option")]
    pub ends_at: Option<OffsetDateTime>,
    /// While the deploy agent reports a deploy running, admin writes are refused with a plain
    /// message instead of racing the swap. Readers are never affected.
    pub read_only_during_deploy: bool,
}

/// What a reader's browser is told: only a notice that is showing, never the owner's switches.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct PublicNotice {
    pub message: String,
    pub tone: NoticeTone,
    #[serde(with = "time::serde::rfc3339::option")]
    pub ends_at: Option<OffsetDateTime>,
}

impl SiteNotice {
    pub const SETTINGS_KEY: &'static str = "site_notice";

    pub fn validate(&self) -> Result<(), DomainError> {
        if self.message.chars().count() > MAX_MESSAGE {
            return Err(DomainError::Validation(format!(
                "the notice is limited to {MAX_MESSAGE} characters"
            )));
        }
        if self.enabled && self.message.trim().is_empty() {
            return Err(DomainError::Validation(
                "write what the notice says before switching it on".to_owned(),
            ));
        }
        Ok(())
    }

    /// The notice readers see at `now`, or `None` while it is off, empty or past its end date.
    pub fn showing_at(&self, now: OffsetDateTime) -> Option<PublicNotice> {
        let message = self.message.trim();
        if !self.enabled || message.is_empty() || self.ends_at.is_some_and(|end| end <= now) {
            return None;
        }
        Some(PublicNotice {
            message: message.to_owned(),
            tone: self.tone,
            ends_at: self.ends_at,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::Duration;

    fn on(message: &str, ends_at: Option<OffsetDateTime>) -> SiteNotice {
        SiteNotice {
            enabled: true,
            message: message.to_owned(),
            ends_at,
            ..SiteNotice::default()
        }
    }

    #[test]
    fn nothing_shows_until_the_owner_switches_a_notice_on() {
        assert!(
            SiteNotice::default()
                .showing_at(OffsetDateTime::now_utc())
                .is_none()
        );
    }

    #[test]
    fn a_notice_goes_away_by_itself_at_its_end_date() {
        let now = OffsetDateTime::now_utc();
        let notice = on("Moving servers tonight", Some(now + Duration::hours(1)));
        assert!(notice.showing_at(now).is_some());
        assert!(notice.showing_at(now + Duration::hours(1)).is_none());
    }

    #[test]
    fn a_notice_with_no_end_date_stays_until_switched_off() {
        let now = OffsetDateTime::now_utc();
        assert!(
            on("Hello", None)
                .showing_at(now + Duration::days(400))
                .is_some()
        );
    }

    #[test]
    fn readers_are_told_the_message_and_never_the_switches() {
        let shown = on("  Moving servers  ", None)
            .showing_at(OffsetDateTime::now_utc())
            .unwrap();
        let json = serde_json::to_value(shown).unwrap();
        assert_eq!(json["message"], "Moving servers");
        assert!(json.get("read_only_during_deploy").is_none());
        assert!(json.get("enabled").is_none());
    }

    #[test]
    fn an_empty_or_overlong_message_is_refused_when_switched_on() {
        assert!(on("   ", None).validate().is_err());
        assert!(on(&"x".repeat(201), None).validate().is_err());
        assert!(on("fine", None).validate().is_ok());
        assert!(SiteNotice::default().validate().is_ok());
    }
}
