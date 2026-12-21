//! What the first-party analytics leaves out, what counts as a read, and whether the Readers view
//! listens live (Settings → Analytics and comments, docs/redesign board 27, M215). Closed choices
//! only, so nothing needs validating.

use serde::{Deserialize, Serialize};

/// How far down a page a view must get to count as a read.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ReadDepthRule {
    #[serde(rename = "50")]
    Half,
    #[serde(rename = "75")]
    ThreeQuarters,
    #[serde(rename = "100")]
    End,
}

/// How long a view must stay open to count as a read.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum ReadSecondsRule {
    #[serde(rename = "0")]
    Any,
    #[serde(rename = "10")]
    Ten,
    #[serde(rename = "30")]
    Thirty,
    #[serde(rename = "60")]
    Sixty,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct AnalyticsRules {
    /// A browser signed in as the owner sends no page-view beacons, so the owner's own reading
    /// does not count as readers.
    pub skip_owner_visits: bool,
    /// A view is a read once it got this far and stayed this long. The "read to end" figures
    /// are computed in SQL from this blob, so every screen that shows them agrees.
    pub read_depth: ReadDepthRule,
    pub read_seconds: ReadSecondsRule,
    /// Whether the Readers view opens its live socket; off, the page shows only what it fetched.
    pub live_view: bool,
}

impl AnalyticsRules {
    pub const SETTINGS_KEY: &'static str = "analytics_rules";
}

impl Default for AnalyticsRules {
    /// Counts everyone, as the tracker did before the owner could choose.
    fn default() -> Self {
        Self {
            skip_owner_visits: false,
            read_depth: ReadDepthRule::End,
            read_seconds: ReadSecondsRule::Any,
            live_view: true,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_everyone_until_the_owner_says_otherwise() {
        assert!(!AnalyticsRules::default().skip_owner_visits);
    }

    #[test]
    fn a_read_is_still_the_end_of_the_page_until_the_owner_says_otherwise() {
        let rules = AnalyticsRules::default();
        assert_eq!(rules.read_depth, ReadDepthRule::End);
        assert_eq!(rules.read_seconds, ReadSecondsRule::Any);
        assert!(rules.live_view);
    }

    #[test]
    fn read_thresholds_are_stored_as_the_numbers_the_sql_compares() {
        let value = serde_json::to_value(AnalyticsRules {
            read_depth: ReadDepthRule::ThreeQuarters,
            read_seconds: ReadSecondsRule::Thirty,
            ..AnalyticsRules::default()
        })
        .unwrap();
        assert_eq!(value["read_depth"], "75");
        assert_eq!(value["read_seconds"], "30");
    }

    #[test]
    fn an_empty_saved_blob_keeps_the_default() {
        let rules: AnalyticsRules = serde_json::from_value(serde_json::json!({})).unwrap();
        assert_eq!(rules, AnalyticsRules::default());
    }
}
