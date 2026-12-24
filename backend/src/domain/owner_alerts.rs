//! Which events reach the owner, and how (Settings → Notifications, docs/redesign
//! board 27, M208). Every notification the app raises has a `kind`; the kinds the
//! owner can route are grouped into a few events, and a kind that belongs to no
//! event (a site that is down, a restore drill that failed) always reaches the tray.

use serde::{Deserialize, Serialize};

use super::DomainError;
use super::guestbook::is_plausible_email;

/// Where one event goes. `Email` and `Digest` also keep the tray item, so a mail that never arrives loses nothing.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Channel {
    Tray,
    Email,
    /// Collected into one email on Monday morning instead of one for each event.
    Digest,
    Off,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct OwnerAlerts {
    /// A guestbook note or a review comment.
    pub comment: Channel,
    /// Something the assistant or a job left for the owner to decide, or that failed and needs a retry.
    pub job: Channel,
    pub deploy_failed: Channel,
    pub new_subscriber: Channel,
    /// A new error group in the error log.
    pub errors: Channel,
    /// Findings the insights engine raised that are worth acting on (warn or act), as one grouped notification a run.
    pub insights: Channel,
    /// Where `Email` goes. Required once any event is set to `Email`.
    pub email: Option<String>,
}

impl OwnerAlerts {
    pub const SETTINGS_KEY: &'static str = "owner_alerts";

    /// What happened before the owner could route anything: everything in the tray.
    pub fn validate(&self) -> Result<(), DomainError> {
        if let Some(address) = &self.email
            && !is_plausible_email(address)
        {
            return Err(DomainError::Validation(
                "that does not look like an email address".to_owned(),
            ));
        }
        if self.email.is_none()
            && self
                .channels()
                .iter()
                .any(|c| matches!(c, Channel::Email | Channel::Digest))
        {
            return Err(DomainError::Validation(
                "add the address that email and digest notifications go to".to_owned(),
            ));
        }
        Ok(())
    }

    /// Where a notification of this `kind` goes.
    pub fn channel_for(&self, kind: &str) -> Channel {
        match kind {
            "guestbook_note" | "review_comment" => self.comment,
            "topic_suggestion"
            | "reembed_failed"
            | "review_link_expiring"
            | "agent_waiting"
            | "agent_run_failed"
            | "agent_readers_failed"
            | "ai_budget_near"
            | "ai_budget_reached"
            | "workflow_notice"
            | "workflow_disabled" => self.job,
            "deploy_failed" => self.deploy_failed,
            "new_subscriber" => self.new_subscriber,
            "error_new" => self.errors,
            "insights_new" => self.insights,
            _ => Channel::Tray,
        }
    }

    fn channels(&self) -> [Channel; 6] {
        [
            self.comment,
            self.job,
            self.deploy_failed,
            self.new_subscriber,
            self.errors,
            self.insights,
        ]
    }
}

impl Default for OwnerAlerts {
    fn default() -> Self {
        Self {
            comment: Channel::Tray,
            job: Channel::Tray,
            deploy_failed: Channel::Tray,
            new_subscriber: Channel::Tray,
            errors: Channel::Tray,
            insights: Channel::Tray,
            email: None,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_kind_that_belongs_to_no_event_always_reaches_the_tray() {
        let silent = OwnerAlerts {
            comment: Channel::Off,
            job: Channel::Off,
            deploy_failed: Channel::Off,
            new_subscriber: Channel::Off,
            errors: Channel::Off,
            insights: Channel::Off,
            email: None,
        };
        assert_eq!(silent.channel_for("site_down"), Channel::Tray);
        assert_eq!(silent.channel_for("restore_drill_failed"), Channel::Tray);
    }

    #[test]
    fn new_insights_follow_their_own_event() {
        let alerts = OwnerAlerts {
            insights: Channel::Digest,
            ..OwnerAlerts::default()
        };
        assert_eq!(alerts.channel_for("insights_new"), Channel::Digest);
        assert_eq!(alerts.channel_for("error_new"), Channel::Tray);
    }

    #[test]
    fn the_digest_needs_an_address_like_email_does() {
        let digest = OwnerAlerts {
            errors: Channel::Digest,
            ..OwnerAlerts::default()
        };
        assert!(digest.validate().is_err());
        let with_address = OwnerAlerts {
            email: Some("me@example.com".to_owned()),
            ..digest
        };
        assert!(with_address.validate().is_ok());
    }

    #[test]
    fn routes_each_kind_to_its_event() {
        let alerts = OwnerAlerts {
            comment: Channel::Off,
            deploy_failed: Channel::Email,
            ..OwnerAlerts::default()
        };
        assert_eq!(alerts.channel_for("guestbook_note"), Channel::Off);
        assert_eq!(alerts.channel_for("review_comment"), Channel::Off);
        assert_eq!(alerts.channel_for("deploy_failed"), Channel::Email);
        assert_eq!(alerts.channel_for("topic_suggestion"), Channel::Tray);
    }

    #[test]
    fn what_the_assistant_leaves_for_the_owner_follows_the_jobs_setting() {
        let alerts = OwnerAlerts {
            job: Channel::Off,
            ..OwnerAlerts::default()
        };
        assert_eq!(alerts.channel_for("agent_waiting"), Channel::Off);
        assert_eq!(alerts.channel_for("agent_run_failed"), Channel::Off);
    }

    #[test]
    fn email_needs_an_address_to_go_to() {
        let alerts = OwnerAlerts {
            errors: Channel::Email,
            ..OwnerAlerts::default()
        };
        assert!(alerts.validate().is_err());
        let with_address = OwnerAlerts {
            email: Some("owner@example.com".to_owned()),
            ..alerts
        };
        assert!(with_address.validate().is_ok());
    }

    #[test]
    fn refuses_an_address_that_is_not_one_even_when_unused() {
        let alerts = OwnerAlerts {
            email: Some("not an address".to_owned()),
            ..OwnerAlerts::default()
        };
        assert!(alerts.validate().is_err());
    }

    #[test]
    fn a_blob_saved_with_fewer_events_defaults_the_rest_to_the_tray() {
        let saved = serde_json::json!({ "comment": "off" });
        let alerts: OwnerAlerts = serde_json::from_value(saved).unwrap();
        assert_eq!(alerts.comment, Channel::Off);
        assert_eq!(alerts.job, Channel::Tray);
    }
}
