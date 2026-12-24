//! Where AI shows up, and how much it may spend (docs/redesign IMPLEMENTATION §5.11).
//!
//! Stored via `site_settings` under the `ai_features` key. Every AI call names its
//! [`AiFeature`]; the server refuses a call whose feature is off or whose month has
//! reached [`AiFeatures::monthly_cap_cents`], so the switches and the cap hold no
//! matter which client asks.

use std::collections::BTreeSet;

use serde::{Deserialize, Serialize};

use super::DomainError;

/// A place AI is used. Only features that exist are listed: a switch for something
/// that isn't built would promise a behaviour nothing provides.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum AiFeature {
    /// Rewrite, shorten, expand or fix a selection or the whole draft.
    Rewrite,
    /// Write new text at the cursor.
    Continue,
    /// Retired: ⌘K Ask and the editor's AI chat now run as assistant turns (`Agent`). Kept so a stored switch and the old
    /// usage rows still read; it is not in [`AiFeature::ALL`], so nothing lists or gates on it.
    Ask,
    /// Matching by meaning in search and Discover (embedding queries).
    Passages,
    /// Plain-language questions over the Analytics readers data.
    Analytics,
    /// The assistant's wording of the insight cards (Articles, the Library, the admin home). The key stays `brief`
    /// because it was stored first for the Library's "This week" card.
    Brief,
    /// The reading companion on a post: answers, summaries and explanations for any
    /// reader. Opt-in, because unlike every other feature it spends the owner's money
    /// on requests from the public.
    Companion,
    /// Draft replies to reader comments and guestbook notes, for the owner to edit and send.
    Reply,
    /// The assistant (docs/AGENT-PLAN.md): runs that read, propose and prepare on the owner's behalf. Opt-in, because a
    /// run can make many model calls from one request.
    Agent,
    /// Glossary terms suggested from published pages, for the owner to accept.
    Glossary,
}

impl AiFeature {
    pub const ALL: [AiFeature; 9] = [
        AiFeature::Rewrite,
        AiFeature::Continue,
        AiFeature::Passages,
        AiFeature::Analytics,
        AiFeature::Brief,
        AiFeature::Companion,
        AiFeature::Reply,
        AiFeature::Agent,
        AiFeature::Glossary,
    ];

    /// The stable name stored in `ai_calls.feature`.
    pub fn key(self) -> &'static str {
        match self {
            AiFeature::Rewrite => "rewrite",
            AiFeature::Continue => "continue",
            AiFeature::Ask => "ask",
            AiFeature::Passages => "passages",
            AiFeature::Analytics => "analytics",
            AiFeature::Brief => "brief",
            AiFeature::Companion => "companion",
            AiFeature::Reply => "reply",
            AiFeature::Agent => "agent",
            AiFeature::Glossary => "glossary",
        }
    }

    /// Whether the owner has to switch it on: it stays off until then, even for a stored
    /// setting that predates it.
    pub fn opt_in(self) -> bool {
        matches!(self, AiFeature::Companion | AiFeature::Agent)
    }
}

/// The highest cap the form accepts, so a typo can't authorise a four-figure month.
pub const MAX_MONTHLY_CAP_CENTS: u32 = 100_000;

fn default_cap_cents() -> u32 {
    1_000
}

fn default_true() -> bool {
    true
}

/// Questions one visitor may put to the guests' helper in an hour.
pub const DEFAULT_GUEST_PER_HOUR: u32 = 20;
/// The highest hourly allowance the form accepts.
pub const MAX_GUEST_PER_HOUR: u32 = 200;

/// The share of the monthly cap readers may spend through the public helper, in percent.
pub const DEFAULT_GUEST_MONTHLY_PERCENT: u32 = 25;

/// How long the assistant's action journal keeps what it needs to take a change back, in days.
pub const DEFAULT_JOURNAL_KEEP_DAYS: u32 = 30;
pub const MAX_JOURNAL_KEEP_DAYS: u32 = 365;
/// How many changes to site settings the assistant may make in a day.
pub const DEFAULT_SETTING_CHANGES_PER_DAY: u32 = 30;
pub const MAX_SETTING_CHANGES_PER_DAY: u32 = 500;

/// How many searches of outside indexes "Suggest more" may run in a day (references assistant, plan §65.1 R2).
/// Each one opens a page per result, so it is a budget of its own beside the monthly cap on model spend.
pub const DEFAULT_REFERENCE_SEARCHES_PER_DAY: u32 = 20;
pub const MAX_REFERENCE_SEARCHES_PER_DAY: u32 = 200;

/// How many searches the assistant's web research may run in a day. A search provider's free tier is about a thousand a month.
pub const DEFAULT_WEB_SEARCHES_PER_DAY: u32 = 40;
pub const MAX_WEB_SEARCHES_PER_DAY: u32 = 500;

fn default_web_searches_per_day() -> u32 {
    DEFAULT_WEB_SEARCHES_PER_DAY
}

fn default_reference_searches_per_day() -> u32 {
    DEFAULT_REFERENCE_SEARCHES_PER_DAY
}

fn default_journal_keep_days() -> u32 {
    DEFAULT_JOURNAL_KEEP_DAYS
}

fn default_setting_changes_per_day() -> u32 {
    DEFAULT_SETTING_CHANGES_PER_DAY
}

fn default_guest_per_hour() -> u32 {
    DEFAULT_GUEST_PER_HOUR
}

fn default_guest_monthly_percent() -> u32 {
    DEFAULT_GUEST_MONTHLY_PERCENT
}

/// What the month has cost so far, in US dollars.
#[derive(Debug, Clone, Copy, Default, PartialEq)]
pub struct MonthSpend {
    /// Everything, readers included.
    pub total_usd: f64,
    /// What readers' questions cost ([`AiFeature::Companion`]).
    pub guests_usd: f64,
}

/// How far the month's spending has come, where the owner should hear of it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SpendMark {
    /// Four fifths of the cap are gone.
    Near,
    /// The cap is reached and AI is paused.
    Reached,
}

/// The share of the cap at which the owner is told, while there is still time to raise it.
const NEAR_CAP_SHARE: f64 = 0.8;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AiFeatures {
    /// Features switched off. Stored as the exceptions so a feature added later is on
    /// by default, like the ones before it.
    #[serde(default)]
    pub disabled: BTreeSet<AiFeature>,
    /// Opt-in features the owner switched on (see [`AiFeature::opt_in`]).
    #[serde(default)]
    pub enabled_opt_in: BTreeSet<AiFeature>,
    /// AI pauses once the month's spend reaches this; the site keeps working.
    #[serde(default = "default_cap_cents")]
    pub monthly_cap_cents: u32,
    /// Selection edits send only the selected block, not the surrounding draft.
    #[serde(default = "default_true")]
    pub selection_only: bool,
    /// An ask about a figure or a code block may still send the section it stands in: what a figure should show is
    /// in the text around it. The owner allows it in the ask box or in Settings → AI.
    #[serde(default)]
    pub section_with_block: bool,
    /// How many questions one visitor may ask the guests' helper per hour (Settings → AI → Audiences).
    #[serde(default = "default_guest_per_hour")]
    pub guest_per_ip_per_hour: u32,
    /// How much of the monthly cap readers may spend, in percent: once it is gone the public helper rests until next month and
    /// the owner's own features go on.
    #[serde(default = "default_guest_monthly_percent")]
    pub guest_monthly_percent: u32,
    /// How many days a change the assistant made can be taken back. After that the journal keeps one summary line.
    #[serde(default = "default_journal_keep_days")]
    pub journal_keep_days: u32,
    /// The most changes to site settings (theme, fonts, header, the checker's dictionary…) the assistant may make in a day.
    #[serde(default = "default_setting_changes_per_day")]
    pub setting_changes_per_day: u32,
    /// "Turn on and tell me": a change to a site setting is made without the Allow card, and told in the What changed
    /// list with Undo. Off by default. A run that has read what visitors wrote still asks first.
    #[serde(default)]
    pub settings_without_card: bool,
    /// The most "Suggest more" searches of outside indexes in a UTC day.
    #[serde(default = "default_reference_searches_per_day")]
    pub reference_searches_per_day: u32,
    /// The most web searches the assistant's research may run in a UTC day.
    #[serde(default = "default_web_searches_per_day")]
    pub web_searches_per_day: u32,
    /// Published pages are read for glossary terms on Mondays only, instead of soon after each changes.
    #[serde(default)]
    pub glossary_weekly: bool,
}

impl Default for AiFeatures {
    fn default() -> Self {
        Self {
            disabled: BTreeSet::new(),
            enabled_opt_in: BTreeSet::new(),
            monthly_cap_cents: default_cap_cents(),
            selection_only: true,
            section_with_block: false,
            guest_per_ip_per_hour: DEFAULT_GUEST_PER_HOUR,
            guest_monthly_percent: DEFAULT_GUEST_MONTHLY_PERCENT,
            journal_keep_days: DEFAULT_JOURNAL_KEEP_DAYS,
            setting_changes_per_day: DEFAULT_SETTING_CHANGES_PER_DAY,
            settings_without_card: false,
            reference_searches_per_day: DEFAULT_REFERENCE_SEARCHES_PER_DAY,
            web_searches_per_day: DEFAULT_WEB_SEARCHES_PER_DAY,
            glossary_weekly: false,
        }
    }
}

/// Why a call may not run right now.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AiRefusal {
    FeatureOff(AiFeature),
    CapReached,
    /// Readers have spent their share of the month; the owner's features still run.
    GuestShareReached,
}

/// Whether a feature can be used right now, for the controls that offer it. Ordered by
/// what the owner must do first: no key is fixed before a switch, a switch before waiting
/// for next month.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum AiAvailability {
    Ready,
    NoKey,
    SwitchedOff,
    CapReached,
}

impl AiFeatures {
    pub fn validate(&self) -> Result<(), DomainError> {
        if self.monthly_cap_cents > MAX_MONTHLY_CAP_CENTS {
            return Err(DomainError::Validation(format!(
                "the monthly cap can be at most ${}",
                MAX_MONTHLY_CAP_CENTS / 100
            )));
        }
        if !(1..=MAX_GUEST_PER_HOUR).contains(&self.guest_per_ip_per_hour) {
            return Err(DomainError::Validation(format!(
                "guests may ask between 1 and {MAX_GUEST_PER_HOUR} questions an hour"
            )));
        }
        if !(1..=100).contains(&self.guest_monthly_percent) {
            return Err(DomainError::Validation(
                "readers can have between 1 and 100 percent of the monthly cap".to_owned(),
            ));
        }
        if !(7..=MAX_JOURNAL_KEEP_DAYS).contains(&self.journal_keep_days) {
            return Err(DomainError::Validation(format!(
                "changes can be kept for between 7 and {MAX_JOURNAL_KEEP_DAYS} days"
            )));
        }
        if !(1..=MAX_SETTING_CHANGES_PER_DAY).contains(&self.setting_changes_per_day) {
            return Err(DomainError::Validation(format!(
                "the assistant may make between 1 and {MAX_SETTING_CHANGES_PER_DAY} setting changes a day"
            )));
        }
        if !(1..=MAX_REFERENCE_SEARCHES_PER_DAY).contains(&self.reference_searches_per_day) {
            return Err(DomainError::Validation(format!(
                "reference searches can be limited to between 1 and {MAX_REFERENCE_SEARCHES_PER_DAY} a day"
            )));
        }
        if !(1..=MAX_WEB_SEARCHES_PER_DAY).contains(&self.web_searches_per_day) {
            return Err(DomainError::Validation(format!(
                "web searches can be limited to between 1 and {MAX_WEB_SEARCHES_PER_DAY} a day"
            )));
        }
        Ok(())
    }

    /// Whether another reference search may run today, given how many already have.
    pub fn within_search_budget(&self, searches_today: u32) -> bool {
        searches_today < self.reference_searches_per_day
    }

    pub fn is_on(&self, feature: AiFeature) -> bool {
        if feature.opt_in() {
            self.enabled_opt_in.contains(&feature)
        } else {
            !self.disabled.contains(&feature)
        }
    }

    /// Whether a call for `feature` may run, given what this month has spent so far.
    pub fn admit(&self, feature: AiFeature, spent: MonthSpend) -> Result<(), AiRefusal> {
        if !self.is_on(feature) {
            return Err(AiRefusal::FeatureOff(feature));
        }
        if !self.within_cap(spent.total_usd) {
            return Err(AiRefusal::CapReached);
        }
        if feature == AiFeature::Companion && !self.within_guest_share(spent.guests_usd) {
            return Err(AiRefusal::GuestShareReached);
        }
        Ok(())
    }

    /// What a control offering `feature` should do: `key_present` is whether a model key
    /// resolves, `spent` what the month has cost so far.
    pub fn availability(
        &self,
        feature: AiFeature,
        key_present: bool,
        spent: MonthSpend,
    ) -> AiAvailability {
        if !key_present {
            return AiAvailability::NoKey;
        }
        match self.admit(feature, spent) {
            Ok(()) => AiAvailability::Ready,
            Err(AiRefusal::FeatureOff(_)) => AiAvailability::SwitchedOff,
            Err(AiRefusal::CapReached | AiRefusal::GuestShareReached) => AiAvailability::CapReached,
        }
    }

    /// Whether the month's spend so far leaves room for another call.
    pub fn within_cap(&self, spent_usd: f64) -> bool {
        spent_usd * 100.0 < f64::from(self.monthly_cap_cents)
    }

    /// The mark the month's spend has passed, if any. A cap of nothing is how AI is kept off, so it is never news.
    pub fn spend_mark(&self, spent_usd: f64) -> Option<SpendMark> {
        if self.monthly_cap_cents == 0 {
            None
        } else if !self.within_cap(spent_usd) {
            Some(SpendMark::Reached)
        } else if !self.within_cap(spent_usd / NEAR_CAP_SHARE) {
            Some(SpendMark::Near)
        } else {
            None
        }
    }

    /// Whether readers' spend so far leaves room in their share of the cap.
    fn within_guest_share(&self, guests_usd: f64) -> bool {
        let share_cents =
            f64::from(self.monthly_cap_cents) * f64::from(self.guest_monthly_percent) / 100.0;
        guests_usd * 100.0 < share_cents
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn spending_is_worth_a_word_from_four_fifths_of_the_cap_and_never_without_one() {
        let ten_dollars = AiFeatures {
            monthly_cap_cents: 1_000,
            ..AiFeatures::default()
        };
        let off = AiFeatures {
            monthly_cap_cents: 0,
            ..AiFeatures::default()
        };

        assert_eq!(ten_dollars.spend_mark(7.99), None);
        assert_eq!(ten_dollars.spend_mark(8.0), Some(SpendMark::Near));
        assert_eq!(ten_dollars.spend_mark(10.0), Some(SpendMark::Reached));
        assert_eq!(off.spend_mark(0.0), None);
    }

    /// A month in which only the owner's features cost anything.
    fn spent(total_usd: f64) -> MonthSpend {
        MonthSpend {
            total_usd,
            guests_usd: 0.0,
        }
    }

    #[test]
    fn readers_stop_at_their_share_of_the_month_while_the_owner_goes_on() {
        let features = AiFeatures {
            enabled_opt_in: BTreeSet::from([AiFeature::Companion, AiFeature::Agent]),
            monthly_cap_cents: 1_000,
            guest_monthly_percent: 25,
            ..AiFeatures::default()
        };
        let under = MonthSpend {
            total_usd: 5.0,
            guests_usd: 2.49,
        };
        let at = MonthSpend {
            total_usd: 5.0,
            guests_usd: 2.5,
        };
        assert_eq!(features.admit(AiFeature::Companion, under), Ok(()));
        assert_eq!(
            features.admit(AiFeature::Companion, at),
            Err(AiRefusal::GuestShareReached)
        );
        assert_eq!(features.admit(AiFeature::Agent, at), Ok(()));
        assert_eq!(
            features.availability(AiFeature::Companion, true, at),
            AiAvailability::CapReached
        );
    }

    #[test]
    fn readers_share_must_be_a_real_percentage_and_older_settings_get_the_default() {
        for percent in [0, 101] {
            let features = AiFeatures {
                guest_monthly_percent: percent,
                ..AiFeatures::default()
            };
            assert!(features.validate().is_err(), "{percent}");
        }
        let stored: AiFeatures =
            serde_json::from_value(serde_json::json!({ "monthly_cap_cents": 500 }))
                .expect("old shape");
        assert_eq!(stored.guest_monthly_percent, DEFAULT_GUEST_MONTHLY_PERCENT);
    }

    #[test]
    fn the_guest_allowance_must_be_a_real_hourly_number() {
        for hourly in [0, MAX_GUEST_PER_HOUR + 1] {
            let features = AiFeatures {
                guest_per_ip_per_hour: hourly,
                ..AiFeatures::default()
            };
            assert!(features.validate().is_err(), "{hourly}");
        }
        assert!(AiFeatures::default().validate().is_ok());
    }

    #[test]
    fn the_journal_and_setting_limits_must_be_real_numbers_and_default_sanely() {
        let defaults = AiFeatures::default();
        assert_eq!(defaults.journal_keep_days, 30);
        assert!(!defaults.settings_without_card);
        for keep in [6, MAX_JOURNAL_KEEP_DAYS + 1] {
            assert!(
                AiFeatures {
                    journal_keep_days: keep,
                    ..AiFeatures::default()
                }
                .validate()
                .is_err()
            );
        }
        for per_day in [0, MAX_SETTING_CHANGES_PER_DAY + 1] {
            assert!(
                AiFeatures {
                    setting_changes_per_day: per_day,
                    ..AiFeatures::default()
                }
                .validate()
                .is_err()
            );
        }
    }

    #[test]
    fn the_daily_search_budget_defaults_to_twenty_and_stops_at_the_limit() {
        let features = AiFeatures::default();
        assert_eq!(features.reference_searches_per_day, 20);
        assert!(features.within_search_budget(0));
        assert!(features.within_search_budget(19));
        assert!(!features.within_search_budget(20));
        let stored: AiFeatures =
            serde_json::from_value(serde_json::json!({ "monthly_cap_cents": 500 }))
                .expect("old shape");
        assert_eq!(stored.reference_searches_per_day, 20);
    }

    #[test]
    fn the_daily_search_limit_must_be_a_real_number() {
        for per_day in [0, MAX_REFERENCE_SEARCHES_PER_DAY + 1] {
            let features = AiFeatures {
                reference_searches_per_day: per_day,
                ..AiFeatures::default()
            };
            assert!(features.validate().is_err(), "{per_day}");
        }
    }

    #[test]
    fn settings_stored_before_the_guest_allowance_existed_get_the_default() {
        let stored = serde_json::json!({ "monthly_cap_cents": 500 });
        let features: AiFeatures = serde_json::from_value(stored).expect("old shape");
        assert_eq!(features.guest_per_ip_per_hour, DEFAULT_GUEST_PER_HOUR);
    }

    #[test]
    fn admits_an_enabled_feature_under_the_cap() {
        let features = AiFeatures::default();
        assert_eq!(features.admit(AiFeature::Rewrite, spent(9.99)), Ok(()));
    }

    #[test]
    fn refuses_a_switched_off_feature_even_with_budget_left() {
        let features = AiFeatures {
            disabled: BTreeSet::from([AiFeature::Ask]),
            ..AiFeatures::default()
        };
        assert_eq!(
            features.admit(AiFeature::Ask, spent(0.0)),
            Err(AiRefusal::FeatureOff(AiFeature::Ask))
        );
    }

    #[test]
    fn an_opt_in_feature_stays_off_until_the_owner_enables_it() {
        let off = AiFeatures::default();
        assert_eq!(
            off.admit(AiFeature::Companion, spent(0.0)),
            Err(AiRefusal::FeatureOff(AiFeature::Companion))
        );
        let on = AiFeatures {
            enabled_opt_in: BTreeSet::from([AiFeature::Companion]),
            ..AiFeatures::default()
        };
        assert_eq!(on.admit(AiFeature::Companion, spent(0.0)), Ok(()));
    }

    #[test]
    fn the_assistant_stays_off_until_the_owner_enables_it() {
        assert_eq!(
            AiFeatures::default().admit(AiFeature::Agent, spent(0.0)),
            Err(AiRefusal::FeatureOff(AiFeature::Agent))
        );
        let on = AiFeatures {
            enabled_opt_in: BTreeSet::from([AiFeature::Agent]),
            ..AiFeatures::default()
        };
        assert_eq!(on.admit(AiFeature::Agent, spent(0.0)), Ok(()));
    }

    #[test]
    fn refuses_once_the_month_reaches_the_cap() {
        let features = AiFeatures::default();
        assert_eq!(
            features.admit(AiFeature::Rewrite, spent(10.0)),
            Err(AiRefusal::CapReached)
        );
    }

    #[test]
    fn a_zero_cap_pauses_every_feature() {
        let features = AiFeatures {
            monthly_cap_cents: 0,
            ..AiFeatures::default()
        };
        assert_eq!(
            features.admit(AiFeature::Continue, spent(0.0)),
            Err(AiRefusal::CapReached)
        );
    }

    #[test]
    fn availability_names_the_first_thing_to_fix() {
        let off = AiFeatures {
            disabled: BTreeSet::from([AiFeature::Ask]),
            monthly_cap_cents: 0,
            ..AiFeatures::default()
        };
        assert_eq!(
            off.availability(AiFeature::Ask, false, spent(0.0)),
            AiAvailability::NoKey
        );
        assert_eq!(
            off.availability(AiFeature::Ask, true, spent(0.0)),
            AiAvailability::SwitchedOff
        );
        assert_eq!(
            off.availability(AiFeature::Rewrite, true, spent(0.0)),
            AiAvailability::CapReached
        );
        let open = AiFeatures::default();
        assert_eq!(
            open.availability(AiFeature::Rewrite, true, spent(0.5)),
            AiAvailability::Ready
        );
    }

    #[test]
    fn rejects_a_cap_above_the_ceiling() {
        let features = AiFeatures {
            monthly_cap_cents: MAX_MONTHLY_CAP_CENTS + 1,
            ..AiFeatures::default()
        };
        assert!(features.validate().is_err());
    }

    #[test]
    fn a_stored_value_without_new_fields_reads_as_defaults() {
        let features: AiFeatures = serde_json::from_str("{}").unwrap();
        assert_eq!(features, AiFeatures::default());
    }
}
