//! What the first-party analytics leaves out (Settings → Analytics and comments, docs/redesign
//! board 27, M215). Closed choices only, so nothing needs validating.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct AnalyticsRules {
    /// A browser signed in as the owner sends no page-view beacons, so the owner's own reading
    /// does not count as readers.
    pub skip_owner_visits: bool,
}

impl AnalyticsRules {
    pub const SETTINGS_KEY: &'static str = "analytics_rules";
}

impl Default for AnalyticsRules {
    /// Counts everyone, as the tracker did before the owner could choose.
    fn default() -> Self {
        Self {
            skip_owner_visits: false,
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
    fn an_empty_saved_blob_keeps_the_default() {
        let rules: AnalyticsRules = serde_json::from_value(serde_json::json!({})).unwrap();
        assert_eq!(rules, AnalyticsRules::default());
    }
}
