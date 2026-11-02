//! The newsletter digest: when it goes out and which posts a subscriber's digest lists.

use serde::{Deserialize, Serialize};
use time::{Date, Duration, OffsetDateTime};

/// How often the digest is sent.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DigestCadence {
    #[default]
    Weekly,
    Monthly,
}

/// Every digest goes out at this hour, UTC: slots are fixed anchors, not "N days after the last one",
/// so a restart or a late tick can't drift the schedule or send one twice.
const SEND_HOUR: i64 = 9;

fn at_send_hour(date: Date) -> OffsetDateTime {
    date.midnight().assume_utc() + Duration::hours(SEND_HOUR)
}

fn first_of_month(date: Date) -> Date {
    date - Duration::days(i64::from(date.day()) - 1)
}

impl DigestCadence {
    /// The send time at or before `now`: the Monday (weekly) or the 1st (monthly) at 09:00 UTC.
    pub fn latest_slot(self, now: OffsetDateTime) -> OffsetDateTime {
        let today = now.date();
        let anchor = match self {
            Self::Weekly => at_send_hour(
                today - Duration::days(i64::from(today.weekday().number_days_from_monday())),
            ),
            Self::Monthly => at_send_hour(first_of_month(today)),
        };
        if anchor <= now {
            anchor
        } else {
            self.previous_slot(anchor)
        }
    }

    /// The send time before `slot`; also where `slot`'s digest starts looking for posts.
    pub fn previous_slot(self, slot: OffsetDateTime) -> OffsetDateTime {
        match self {
            Self::Weekly => slot - Duration::days(7),
            Self::Monthly => at_send_hour(first_of_month(slot.date() - Duration::days(1))),
        }
    }

    /// The first send time after `now`.
    pub fn next_slot(self, now: OffsetDateTime) -> OffsetDateTime {
        let latest = self.latest_slot(now);
        match self {
            Self::Weekly => latest + Duration::days(7),
            // Any day 32 days on is in the following month.
            Self::Monthly => at_send_hour(first_of_month((latest + Duration::days(32)).date())),
        }
    }

    /// How the digest names its period: "This week", "This month".
    pub fn period(self) -> &'static str {
        match self {
            Self::Weekly => "week",
            Self::Monthly => "month",
        }
    }
}

/// The owner's digest switch. Off by default: nobody gets one until the owner offers it.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct DigestSettings {
    #[serde(default)]
    pub enabled: bool,
    #[serde(default)]
    pub cadence: DigestCadence,
}

impl DigestSettings {
    pub const SETTINGS_KEY: &'static str = "newsletter_digest";
}

/// What a post is, as far as digest selection goes.
pub struct DigestPost<'a> {
    pub topic: Option<&'a str>,
    pub series_slug: Option<&'a str>,
}

/// What a digest subscriber asked to receive: the same choices that narrow per-post emails.
pub struct DigestPreferences {
    /// Subscribed to the whole newsletter, rather than only following series.
    pub all_posts: bool,
    /// Narrowed to these topics; `None` is every topic.
    pub topics: Option<Vec<String>>,
    pub followed_series: Vec<String>,
}

impl DigestPreferences {
    /// Mirrors who a single post is emailed to, so choosing the digest changes when mail
    /// arrives and never what it covers. A post with no topic is never filtered out by topic.
    pub fn wants(&self, post: &DigestPost<'_>) -> bool {
        let follows_series = post
            .series_slug
            .is_some_and(|slug| self.followed_series.iter().any(|followed| followed == slug));
        let topic_matches = match (&self.topics, post.topic) {
            (Some(topics), Some(topic)) => topics.iter().any(|t| t == topic),
            _ => true,
        };
        follows_series || (self.all_posts && topic_matches)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::macros::datetime;

    #[test]
    fn weekly_slot_is_the_monday_morning_at_or_before_now() {
        let wednesday = datetime!(2026-11-04 15:30 UTC);
        assert_eq!(
            DigestCadence::Weekly.latest_slot(wednesday),
            datetime!(2026-11-02 09:00 UTC)
        );
    }

    #[test]
    fn weekly_slot_before_nine_on_monday_is_last_monday() {
        let early = datetime!(2026-11-02 08:59 UTC);
        assert_eq!(
            DigestCadence::Weekly.latest_slot(early),
            datetime!(2026-10-26 09:00 UTC)
        );
    }

    #[test]
    fn monthly_slot_crosses_the_year_backwards_and_forwards() {
        let new_year_morning = datetime!(2027-01-01 08:00 UTC);
        let slot = DigestCadence::Monthly.latest_slot(new_year_morning);
        assert_eq!(slot, datetime!(2026-12-01 09:00 UTC));
        assert_eq!(
            DigestCadence::Monthly.next_slot(new_year_morning),
            datetime!(2027-01-01 09:00 UTC)
        );
        assert_eq!(
            DigestCadence::Monthly.previous_slot(datetime!(2027-01-01 09:00 UTC)),
            slot
        );
    }

    #[test]
    fn next_slot_is_strictly_after_now() {
        let at_slot = datetime!(2026-11-02 09:00 UTC);
        assert_eq!(
            DigestCadence::Weekly.next_slot(at_slot),
            datetime!(2026-11-09 09:00 UTC)
        );
    }

    fn preferences(all_posts: bool, topics: Option<&[&str]>, series: &[&str]) -> DigestPreferences {
        DigestPreferences {
            all_posts,
            topics: topics.map(|t| t.iter().map(|s| (*s).to_owned()).collect()),
            followed_series: series.iter().map(|s| (*s).to_owned()).collect(),
        }
    }

    #[test]
    fn topic_narrowing_skips_other_topics_but_keeps_untopiced_posts() {
        let rust_only = preferences(true, Some(&["rust"]), &[]);
        let post = |topic| DigestPost {
            topic,
            series_slug: None,
        };
        assert!(rust_only.wants(&post(Some("rust"))));
        assert!(!rust_only.wants(&post(Some("security"))));
        assert!(rust_only.wants(&post(None)));
    }

    #[test]
    fn series_follower_gets_that_series_only() {
        let follower = preferences(false, None, &["lock-free"]);
        let part = DigestPost {
            topic: Some("rust"),
            series_slug: Some("lock-free"),
        };
        let other = DigestPost {
            topic: Some("rust"),
            series_slug: Some("raft"),
        };
        assert!(follower.wants(&part));
        assert!(!follower.wants(&other));
    }
}
