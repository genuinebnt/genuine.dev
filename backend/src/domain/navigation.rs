//! The site header: which areas it offers (owner settings) and what a reader's
//! progress through them is made of.
//!
//! The server knows what is published; only the reader's browser knows what they
//! have read. So [`NavSummary`] lists the published slugs per area, in reading
//! order, and the header intersects them with the reader's local history.

use std::collections::{BTreeMap, HashSet};

use serde::{Deserialize, Serialize};
use time::{Duration, OffsetDateTime};

use super::document::{Document, metadata_topic};
use super::error::DomainError;

/// Longest label an owner can give an area; the header pill has room for this much.
const MAX_AREA_LABEL_CHARS: usize = 24;

/// A top-level area of the public site, as the header presents it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Area {
    Writing,
    Series,
    Wiki,
    /// The graph and Discover, as tabs of one area.
    Explore,
}

impl Area {
    pub const ALL: [Area; 4] = [Area::Writing, Area::Series, Area::Wiki, Area::Explore];
}

/// One area as the owner configured it. Order is the position in the list.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AreaSetting {
    pub area: Area,
    pub enabled: bool,
    /// Overrides the default name; empty keeps it.
    #[serde(default)]
    pub label: String,
}

/// Optional header controls. Each one defaults to what the board shows.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct HeaderWidgets {
    pub search: bool,
    pub theme: bool,
    pub reading: bool,
    pub clock: bool,
    pub pomodoro: bool,
}

impl Default for HeaderWidgets {
    fn default() -> Self {
        Self {
            search: true,
            theme: true,
            reading: true,
            clock: true,
            pomodoro: true,
        }
    }
}

/// The header's areas and widgets, a site setting every visitor renders with.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct NavigationSettings {
    pub areas: Vec<AreaSetting>,
    #[serde(default)]
    pub widgets: HeaderWidgets,
}

impl Default for NavigationSettings {
    fn default() -> Self {
        Self {
            areas: Area::ALL
                .into_iter()
                .map(|area| AreaSetting {
                    area,
                    enabled: true,
                    label: String::new(),
                })
                .collect(),
            widgets: HeaderWidgets::default(),
        }
    }
}

impl NavigationSettings {
    /// Every area appears exactly once (the list *is* the order), and labels fit the pill.
    pub fn validate(&self) -> Result<(), DomainError> {
        let mut seen = HashSet::new();
        for setting in &self.areas {
            if !seen.insert(setting.area) {
                return Err(DomainError::Validation(format!(
                    "area {:?} is listed twice",
                    setting.area
                )));
            }
            let label = setting.label.trim();
            if label.chars().count() > MAX_AREA_LABEL_CHARS || label.chars().any(char::is_control) {
                return Err(DomainError::Validation(format!(
                    "area label must be at most {MAX_AREA_LABEL_CHARS} printable characters"
                )));
            }
        }
        if seen.len() != Area::ALL.len() {
            return Err(DomainError::Validation(
                "every area must be listed (disable one instead of removing it)".to_owned(),
            ));
        }
        Ok(())
    }
}

/// Published content per header area.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct NavSummary {
    /// Every published post, newest first.
    pub writing: Vec<String>,
    /// When each of `writing` went out, in Unix seconds: a reader's own browser counts what came out since they were last here.
    pub published: Vec<i64>,
    /// Every series with its parts in reading order, series sorted by name.
    pub series: Vec<SeriesSlugs>,
    /// Every wiki book with its pages in reading order.
    pub wiki: Vec<BookSlugs>,
    /// Posts published in the last seven days.
    pub new_this_week: usize,
    /// Distinct topics the published posts belong to (the Topics tab's count).
    pub topics: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct BookSlugs {
    pub book: String,
    pub pages: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct SeriesSlugs {
    pub slug: String,
    pub name: String,
    pub slugs: Vec<String>,
}

/// How many of `posts` went live in the `window` before `now` (future-dated ones excluded).
pub fn published_within(posts: &[Document], now: OffsetDateTime, window: Duration) -> usize {
    let since = now - window;
    posts
        .iter()
        .filter(|d| d.published_at().is_some_and(|at| at > since && at <= now))
        .count()
}

impl NavSummary {
    /// `posts` and `wiki` are published documents of those kinds; `now` anchors "this week".
    pub fn build(posts: &[Document], wiki: &[Document], now: OffsetDateTime) -> Self {
        let mut newest_first: Vec<&Document> = posts.iter().collect();
        newest_first.sort_by_key(|d| std::cmp::Reverse(d.published_at()));

        let mut series: BTreeMap<(&str, &str), Vec<(i32, &str)>> = BTreeMap::new();
        for post in posts {
            if let Some(placement) = &post.series {
                series
                    .entry((placement.name.as_str(), placement.slug.as_str()))
                    .or_default()
                    .push((placement.part, post.slug.as_str()));
            }
        }

        Self {
            writing: newest_first.iter().map(|d| d.slug.clone()).collect(),
            published: newest_first
                .iter()
                .filter_map(|d| d.published_at())
                .map(OffsetDateTime::unix_timestamp)
                .collect(),
            series: series
                .into_iter()
                .map(|((name, slug), mut parts)| {
                    parts.sort();
                    SeriesSlugs {
                        slug: slug.to_owned(),
                        name: name.to_owned(),
                        slugs: parts.into_iter().map(|(_, slug)| slug.to_owned()).collect(),
                    }
                })
                .collect(),
            wiki: super::shelve(wiki)
                .into_iter()
                .map(|book| BookSlugs {
                    pages: book.pages.iter().map(|page| page.slug.clone()).collect(),
                    book: book.slug,
                })
                .collect(),
            new_this_week: published_within(posts, now, Duration::days(7)),
            topics: posts
                .iter()
                .map(|d| metadata_topic(&d.metadata))
                .filter(|topic| !topic.is_empty())
                .collect::<HashSet<_>>()
                .len(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::{Kind, Lifecycle};
    use uuid::Uuid;

    fn post(slug: &str, days_ago: i64, part_of_db: Option<i32>) -> Document {
        Document {
            id: Uuid::now_v7(),
            slug: slug.to_owned(),
            kind: Kind::Post,
            title: slug.to_owned(),
            summary: None,
            body_markdown: String::new(),
            body_html: String::new(),
            reading_min: 1,
            lifecycle: Lifecycle::Published {
                at: now() - Duration::days(days_ago),
            },
            cover_image: None,
            series: part_of_db.map(|part| crate::domain::SeriesPlacement {
                slug: "db".to_owned(),
                name: "db".to_owned(),
                part,
                label: None,
            }),
            metadata: serde_json::json!({}),
            updated_at: now(),
        }
    }

    fn now() -> OffsetDateTime {
        OffsetDateTime::from_unix_timestamp(1_800_000_000).expect("valid timestamp")
    }

    #[test]
    fn groups_series_parts_in_reading_order_regardless_of_publish_order() {
        let posts = [
            post("db-3", 1, Some(3)),
            post("db-1", 30, Some(1)),
            post("db-2", 9, Some(2)),
            post("standalone", 2, None),
        ];
        let summary = NavSummary::build(&posts, &[], now());
        assert_eq!(
            summary.series,
            [SeriesSlugs {
                slug: "db".into(),
                name: "db".into(),
                slugs: vec!["db-1".into(), "db-2".into(), "db-3".into()],
            }]
        );
        assert_eq!(summary.writing, ["db-3", "standalone", "db-2", "db-1"]);
        let days_ago = [1, 2, 9, 30].map(|days| (now() - Duration::days(days)).unix_timestamp());
        assert_eq!(summary.published, days_ago);
    }

    #[test]
    fn the_default_navigation_is_valid() {
        assert_eq!(NavigationSettings::default().validate(), Ok(()));
    }

    #[test]
    fn rejects_a_duplicated_or_missing_area() {
        let mut duplicated = NavigationSettings::default();
        duplicated.areas[1].area = Area::Writing;
        assert!(duplicated.validate().is_err());

        let mut missing = NavigationSettings::default();
        missing.areas.pop();
        assert!(missing.validate().is_err());
    }

    #[test]
    fn rejects_a_label_too_long_for_the_pill() {
        let mut settings = NavigationSettings::default();
        settings.areas[0].label = "x".repeat(MAX_AREA_LABEL_CHARS + 1);
        assert!(settings.validate().is_err());
    }

    #[test]
    fn counts_each_topic_once_and_ignores_untopiced_posts() {
        let mut rust_a = post("a", 1, None);
        rust_a.metadata = serde_json::json!({ "topic": "rust" });
        let mut rust_b = post("b", 2, None);
        rust_b.metadata = serde_json::json!({ "topic": " Rust " });
        let mut tagged = post("c", 3, None);
        tagged.metadata = serde_json::json!({ "tags": ["databases"] });
        let untopiced = post("d", 4, None);
        let summary = NavSummary::build(&[rust_a, rust_b, tagged, untopiced], &[], now());
        assert_eq!(summary.topics, 2);
    }

    #[test]
    fn counts_only_the_last_seven_days_as_new() {
        let posts = [
            post("today", 0, None),
            post("six", 6, None),
            post("eight", 8, None),
        ];
        assert_eq!(NavSummary::build(&posts, &[], now()).new_this_week, 2);
    }
}
