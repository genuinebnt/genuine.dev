//! What the site's feeds carry (Settings → Feeds, docs/redesign board 27, M211). Closed choices
//! only, so nothing needs validating.

use serde::{Deserialize, Serialize};

/// Whether a feed item is the summary or the whole post.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FeedContent {
    #[default]
    Summary,
    Full,
}

/// How many of the newest items a feed lists.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
pub enum FeedItems {
    #[serde(rename = "20")]
    Twenty,
    #[serde(rename = "50")]
    Fifty,
    #[serde(rename = "100")]
    Hundred,
    #[default]
    #[serde(rename = "all")]
    All,
}

impl FeedItems {
    /// `None` means no limit.
    pub fn limit(self) -> Option<usize> {
        match self {
            FeedItems::Twenty => Some(20),
            FeedItems::Fifty => Some(50),
            FeedItems::Hundred => Some(100),
            FeedItems::All => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct FeedSettings {
    pub content: FeedContent,
    pub items: FeedItems,
    /// Per-topic and per-series feeds exist; off, only the site-wide and TIL feeds do.
    pub topic_feeds: bool,
}

impl FeedSettings {
    pub const SETTINGS_KEY: &'static str = "feed_settings";
}

impl Default for FeedSettings {
    /// What the feeds carried before the owner could choose.
    fn default() -> Self {
        Self {
            content: FeedContent::Summary,
            items: FeedItems::All,
            topic_feeds: true,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn an_empty_saved_blob_keeps_what_the_feeds_always_carried() {
        let saved: FeedSettings = serde_json::from_value(json!({})).unwrap();
        assert_eq!(saved, FeedSettings::default());
    }

    #[test]
    fn the_item_limit_is_written_as_the_number_the_owner_picked() {
        let saved: FeedSettings = serde_json::from_value(json!({ "items": "50" })).unwrap();
        assert_eq!(saved.items.limit(), Some(50));
        assert_eq!(FeedItems::All.limit(), None);
    }
}
