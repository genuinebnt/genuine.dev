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
    /// ⌘K Ask: answers grounded in the site, with sources.
    Ask,
    /// Matching by meaning in search and Discover (embedding queries).
    Passages,
    /// Plain-language questions over the Analytics readers data.
    Analytics,
    /// The Library's "This week" card: what to schedule, revisit or write next.
    Brief,
    /// The reading companion on a post: answers, summaries and explanations for any
    /// reader. Opt-in, because unlike every other feature it spends the owner's money
    /// on requests from the public.
    Companion,
}

impl AiFeature {
    pub const ALL: [AiFeature; 7] = [
        AiFeature::Rewrite,
        AiFeature::Continue,
        AiFeature::Ask,
        AiFeature::Passages,
        AiFeature::Analytics,
        AiFeature::Brief,
        AiFeature::Companion,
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
        }
    }

    /// Whether the owner has to switch it on: it stays off until then, even for a stored
    /// setting that predates it.
    pub fn opt_in(self) -> bool {
        self == AiFeature::Companion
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
}

impl Default for AiFeatures {
    fn default() -> Self {
        Self {
            disabled: BTreeSet::new(),
            enabled_opt_in: BTreeSet::new(),
            monthly_cap_cents: default_cap_cents(),
            selection_only: true,
        }
    }
}

/// Why a call may not run right now.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AiRefusal {
    FeatureOff(AiFeature),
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
        Ok(())
    }

    pub fn is_on(&self, feature: AiFeature) -> bool {
        if feature.opt_in() {
            self.enabled_opt_in.contains(&feature)
        } else {
            !self.disabled.contains(&feature)
        }
    }

    /// Whether a call for `feature` may run, given what this month has spent so far.
    pub fn admit(&self, feature: AiFeature, spent_usd: f64) -> Result<(), AiRefusal> {
        if !self.is_on(feature) {
            return Err(AiRefusal::FeatureOff(feature));
        }
        if !self.within_cap(spent_usd) {
            return Err(AiRefusal::CapReached);
        }
        Ok(())
    }

    /// Whether the month's spend so far leaves room for another call.
    pub fn within_cap(&self, spent_usd: f64) -> bool {
        spent_usd * 100.0 < f64::from(self.monthly_cap_cents)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn admits_an_enabled_feature_under_the_cap() {
        let features = AiFeatures::default();
        assert_eq!(features.admit(AiFeature::Rewrite, 9.99), Ok(()));
    }

    #[test]
    fn refuses_a_switched_off_feature_even_with_budget_left() {
        let features = AiFeatures {
            disabled: BTreeSet::from([AiFeature::Ask]),
            ..AiFeatures::default()
        };
        assert_eq!(
            features.admit(AiFeature::Ask, 0.0),
            Err(AiRefusal::FeatureOff(AiFeature::Ask))
        );
    }

    #[test]
    fn an_opt_in_feature_stays_off_until_the_owner_enables_it() {
        let off = AiFeatures::default();
        assert_eq!(
            off.admit(AiFeature::Companion, 0.0),
            Err(AiRefusal::FeatureOff(AiFeature::Companion))
        );
        let on = AiFeatures {
            enabled_opt_in: BTreeSet::from([AiFeature::Companion]),
            ..AiFeatures::default()
        };
        assert_eq!(on.admit(AiFeature::Companion, 0.0), Ok(()));
    }

    #[test]
    fn refuses_once_the_month_reaches_the_cap() {
        let features = AiFeatures::default();
        assert_eq!(
            features.admit(AiFeature::Rewrite, 10.0),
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
            features.admit(AiFeature::Continue, 0.0),
            Err(AiRefusal::CapReached)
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
