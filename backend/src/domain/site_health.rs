//! The site health board (docs/redesign board 33, M354): what needs care across the published site, worked out from facts
//! about each page. The board's rules live here so they can be tested without a database: which pages count as untouched,
//! how bad each kind of finding is, and what the owner chose to ignore.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use time::{Duration, OffsetDateTime};

use super::DomainError;

/// How long a post may sit before the board asks about it, unless the owner changes it.
pub const DEFAULT_UNTOUCHED_MONTHS: u8 = 12;
const MAX_UNTOUCHED_MONTHS: u8 = 60;
/// An average month, so "12 months" does not drift with the calendar.
const SECONDS_PER_MONTH: i64 = 2_629_800;
const MAX_IGNORED: usize = 2000;
const MAX_SLUG: usize = 120;

/// One thing the board looks for. The order is the order of the rows.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Check {
    BrokenLinks,
    UnreachableLinks,
    OldVersions,
    MissingAlt,
    NotInSearch,
    SeriesGap,
    Untouched,
    NoCover,
    NoBacklinks,
}

pub const ALL_CHECKS: [Check; 9] = [
    Check::BrokenLinks,
    Check::UnreachableLinks,
    Check::OldVersions,
    Check::MissingAlt,
    Check::NotInSearch,
    Check::SeriesGap,
    Check::Untouched,
    Check::NoCover,
    Check::NoBacklinks,
];

/// How much a finding matters. `Info` is hidden until the owner asks: a good post can stand alone.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Severity {
    Error,
    Warning,
    Info,
}

impl Check {
    pub fn severity(self) -> Severity {
        match self {
            Self::BrokenLinks => Severity::Error,
            Self::UnreachableLinks
            | Self::OldVersions
            | Self::MissingAlt
            | Self::NotInSearch
            | Self::SeriesGap
            | Self::Untouched
            | Self::NoCover => Severity::Warning,
            Self::NoBacklinks => Severity::Info,
        }
    }
}

/// A finding the owner chose to leave alone. A series gap is ignored by the series' slug, every other check by the post's.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub struct Ignored {
    pub check: Check,
    pub slug: String,
}

/// What the owner decided: how old is "untouched", and what stays ignored (stored as the `site_health` settings blob).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct SiteHealthSettings {
    pub untouched_months: u8,
    pub ignored: Vec<Ignored>,
}

impl Default for SiteHealthSettings {
    fn default() -> Self {
        Self {
            untouched_months: DEFAULT_UNTOUCHED_MONTHS,
            ignored: Vec::new(),
        }
    }
}

impl SiteHealthSettings {
    pub const SETTINGS_KEY: &'static str = "site_health";

    /// A post last edited before this moment counts as untouched.
    pub fn untouched_before(&self, now: OffsetDateTime) -> OffsetDateTime {
        now - Duration::seconds(i64::from(self.untouched_months) * SECONDS_PER_MONTH)
    }

    /// Whether the owner chose to leave this finding alone.
    pub fn ignores(&self, check: Check, slug: &str) -> bool {
        self.ignored
            .iter()
            .any(|entry| entry.check == check && entry.slug == slug)
    }

    pub fn validate(&self) -> Result<(), DomainError> {
        if !(1..=MAX_UNTOUCHED_MONTHS).contains(&self.untouched_months) {
            return Err(DomainError::Validation(format!(
                "untouched after must be between 1 and {MAX_UNTOUCHED_MONTHS} months"
            )));
        }
        if self.ignored.len() > MAX_IGNORED {
            return Err(DomainError::Validation(format!(
                "at most {MAX_IGNORED} findings can be ignored"
            )));
        }
        if self
            .ignored
            .iter()
            .any(|entry| entry.slug.is_empty() || entry.slug.len() > MAX_SLUG)
        {
            return Err(DomainError::Validation(
                "an ignored finding needs the slug of its page".to_owned(),
            ));
        }
        Ok(())
    }
}

/// A page another page could link from.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct PageRef {
    pub slug: String,
    pub title: String,
}

/// One thing behind a finding, such as a dead address or an old version.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Detail {
    pub text: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
}

/// What the checks need to know about one published page.
#[derive(Debug, Clone)]
pub struct PageFacts {
    pub slug: String,
    pub title: String,
    /// Cover, untouched and backlink checks only judge posts: a wiki chapter or a page has no use for a cover.
    pub is_post: bool,
    pub updated_at: OffsetDateTime,
    /// Its cover picture is gone from the server. A post with no picture draws its own cover, so it is not counted.
    pub cover_lost: bool,
    /// Distinct external links the last link check found dead.
    pub broken_links: Vec<Detail>,
    /// Links whose server never answered, or that we refused to fetch: told apart from a dead one.
    pub unreachable_links: Vec<Detail>,
    /// Crates its code blocks pin to a release line crates.io has moved past.
    pub old_versions: Vec<Detail>,
    pub in_search: bool,
    pub views_30d: i64,
    pub images_without_alt: usize,
    /// Posts to link from when nothing links in; `None` when something already does.
    pub no_inbound_links: Option<Vec<PageRef>>,
}

/// One part of a series, published or not.
#[derive(Debug, Clone)]
pub struct SeriesPartFacts {
    pub part: i32,
    pub published: bool,
}

#[derive(Debug, Clone)]
pub struct SeriesFacts {
    pub slug: String,
    pub name: String,
    pub parts: Vec<SeriesPartFacts>,
}

/// One page or series a check names.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Item {
    pub slug: String,
    pub title: String,
    /// Broken links or images without alt text, for the checks that count something.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub count: Option<usize>,
    /// Whole months since the last edit, for the untouched check.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub months_untouched: Option<u32>,
    /// Series parts that are not published although a later part is.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub missing_parts: Vec<i32>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub link_from: Vec<PageRef>,
    /// Views in the last 30 days, for the untouched check: an old post people still read matters more.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub views_30d: Option<i64>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub details: Vec<Detail>,
}

impl Item {
    fn new(slug: &str, title: &str) -> Self {
        Self {
            slug: slug.to_owned(),
            title: title.to_owned(),
            count: None,
            months_untouched: None,
            missing_parts: Vec::new(),
            link_from: Vec::new(),
            views_30d: None,
            details: Vec::new(),
        }
    }

    /// The page with what was found on it, or nothing when that is nothing.
    fn listing(page: &PageFacts, details: &[Detail]) -> Option<Self> {
        (!details.is_empty()).then(|| Self {
            count: Some(details.len()),
            details: details.to_vec(),
            ..Self::new(&page.slug, &page.title)
        })
    }
}

/// One row of the board: a check, how much it matters, and the pages it names (apart from the ones the owner ignored).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Finding {
    pub check: Check,
    pub severity: Severity,
    pub items: Vec<Item>,
    pub ignored: Vec<Item>,
}

/// The pages whose last edit is older than the threshold, oldest first.
fn untouched(pages: &[PageFacts], settings: &SiteHealthSettings, now: OffsetDateTime) -> Vec<Item> {
    let limit = settings.untouched_before(now);
    let mut old: Vec<(&PageFacts, u32)> = pages
        .iter()
        .filter(|page| page.is_post && page.updated_at < limit)
        .map(|page| {
            let seconds = (now - page.updated_at).whole_seconds();
            (
                page,
                u32::try_from(seconds / SECONDS_PER_MONTH).unwrap_or(u32::MAX),
            )
        })
        .collect();
    old.sort_by_key(|(page, _)| page.updated_at);
    old.into_iter()
        .map(|(page, months)| Item {
            months_untouched: Some(months),
            views_30d: Some(page.views_30d),
            ..Item::new(&page.slug, &page.title)
        })
        .collect()
}

/// Series that skip a part: a later part is public while an earlier one is not, so a reader hits "Part 4" with no Part 3.
fn series_gaps(series: &[SeriesFacts]) -> Vec<Item> {
    series
        .iter()
        .filter_map(|entry| {
            let last_published = entry
                .parts
                .iter()
                .filter(|p| p.published)
                .map(|p| p.part)
                .max()?;
            let missing: Vec<i32> = entry
                .parts
                .iter()
                .filter(|p| !p.published && p.part < last_published)
                .map(|p| p.part)
                .collect();
            (!missing.is_empty()).then(|| Item {
                missing_parts: missing,
                ..Item::new(&entry.slug, &entry.name)
            })
        })
        .collect()
}

/// Every check, in board order, each with its findings split by what the owner chose to ignore.
pub fn evaluate(
    pages: &[PageFacts],
    series: &[SeriesFacts],
    settings: &SiteHealthSettings,
    now: OffsetDateTime,
) -> Vec<Finding> {
    let mut found: BTreeMap<Check, Vec<Item>> = ALL_CHECKS
        .iter()
        .map(|check| (*check, Vec::new()))
        .collect();
    let per_page = |keep: &dyn Fn(&PageFacts) -> Option<Item>| -> Vec<Item> {
        pages.iter().filter_map(keep).collect()
    };

    found.insert(
        Check::BrokenLinks,
        per_page(&|page| Item::listing(page, &page.broken_links)),
    );
    found.insert(
        Check::UnreachableLinks,
        per_page(&|page| Item::listing(page, &page.unreachable_links)),
    );
    found.insert(
        Check::OldVersions,
        per_page(&|page| Item::listing(page, &page.old_versions)),
    );
    found.insert(
        Check::NotInSearch,
        per_page(&|page| (!page.in_search).then(|| Item::new(&page.slug, &page.title))),
    );
    found.insert(
        Check::MissingAlt,
        per_page(&|page| {
            (page.images_without_alt > 0).then(|| Item {
                count: Some(page.images_without_alt),
                ..Item::new(&page.slug, &page.title)
            })
        }),
    );
    found.insert(Check::SeriesGap, series_gaps(series));
    found.insert(Check::Untouched, untouched(pages, settings, now));
    found.insert(
        Check::NoCover,
        per_page(&|page| {
            (page.is_post && page.cover_lost).then(|| Item::new(&page.slug, &page.title))
        }),
    );
    found.insert(
        Check::NoBacklinks,
        per_page(&|page| {
            let link_from = page.no_inbound_links.as_ref()?;
            page.is_post.then(|| Item {
                link_from: link_from.clone(),
                ..Item::new(&page.slug, &page.title)
            })
        }),
    );

    found
        .into_iter()
        .map(|(check, items)| {
            let (ignored_items, items) = items
                .into_iter()
                .partition(|item| settings.ignores(check, &item.slug));
            Finding {
                check,
                severity: check.severity(),
                items,
                ignored: ignored_items,
            }
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn now() -> OffsetDateTime {
        OffsetDateTime::from_unix_timestamp(1_800_000_000).expect("a valid timestamp")
    }

    fn months_ago(months: i64) -> OffsetDateTime {
        now() - Duration::seconds(months * SECONDS_PER_MONTH)
    }

    fn page(slug: &str) -> PageFacts {
        PageFacts {
            slug: slug.to_owned(),
            title: slug.to_uppercase(),
            is_post: true,
            updated_at: now(),
            cover_lost: false,
            broken_links: Vec::new(),
            unreachable_links: Vec::new(),
            old_versions: Vec::new(),
            in_search: true,
            views_30d: 0,
            images_without_alt: 0,
            no_inbound_links: None,
        }
    }

    fn details(texts: &[&str]) -> Vec<Detail> {
        texts
            .iter()
            .map(|text| Detail {
                text: (*text).to_owned(),
                url: None,
            })
            .collect()
    }

    fn finding(findings: &[Finding], check: Check) -> &Finding {
        findings
            .iter()
            .find(|f| f.check == check)
            .expect("every check has a row")
    }

    fn slugs(items: &[Item]) -> Vec<&str> {
        items.iter().map(|item| item.slug.as_str()).collect()
    }

    #[test]
    fn a_clean_site_has_a_row_for_every_check_and_nothing_in_them() {
        let findings = evaluate(&[page("a")], &[], &SiteHealthSettings::default(), now());
        assert_eq!(findings.len(), ALL_CHECKS.len());
        assert!(
            findings
                .iter()
                .all(|f| f.items.is_empty() && f.ignored.is_empty())
        );
    }

    #[test]
    fn untouched_follows_the_threshold_and_lists_the_oldest_first() {
        let mut old = page("old");
        old.updated_at = months_ago(20);
        let mut older = page("older");
        older.updated_at = months_ago(30);
        let mut recent = page("recent");
        recent.updated_at = months_ago(11);
        let pages = [old, recent, older];

        let default = evaluate(&pages, &[], &SiteHealthSettings::default(), now());
        assert_eq!(
            slugs(&finding(&default, Check::Untouched).items),
            ["older", "old"]
        );
        assert_eq!(
            finding(&default, Check::Untouched).items[0].months_untouched,
            Some(30)
        );

        let strict = SiteHealthSettings {
            untouched_months: 6,
            ..Default::default()
        };
        let strict = evaluate(&pages, &[], &strict, now());
        assert_eq!(finding(&strict, Check::Untouched).items.len(), 3);
    }

    #[test]
    fn only_posts_are_judged_for_age_cover_and_backlinks() {
        let mut chapter = page("chapter");
        chapter.is_post = false;
        chapter.updated_at = months_ago(40);
        chapter.cover_lost = true;
        chapter.no_inbound_links = Some(Vec::new());
        let findings = evaluate(&[chapter], &[], &SiteHealthSettings::default(), now());
        for check in [Check::Untouched, Check::NoCover, Check::NoBacklinks] {
            assert!(finding(&findings, check).items.is_empty(), "{check:?}");
        }
    }

    #[test]
    fn broken_links_and_missing_alt_count_what_each_page_has() {
        let mut broken = page("broken");
        broken.broken_links = details(&["404", "404", "410"]);
        broken.images_without_alt = 2;
        let findings = evaluate(&[broken], &[], &SiteHealthSettings::default(), now());
        assert_eq!(
            finding(&findings, Check::BrokenLinks).items[0].count,
            Some(3)
        );
        assert_eq!(
            finding(&findings, Check::MissingAlt).items[0].count,
            Some(2)
        );
    }

    #[test]
    fn any_published_page_is_listed_for_links_versions_and_search() {
        let mut chapter = page("chapter");
        chapter.is_post = false;
        chapter.unreachable_links = details(&["timed out"]);
        chapter.old_versions = details(&["tokio 1.38, crates.io has 1.47.1"]);
        chapter.in_search = false;
        let findings = evaluate(&[chapter], &[], &SiteHealthSettings::default(), now());
        for check in [
            Check::UnreachableLinks,
            Check::OldVersions,
            Check::NotInSearch,
        ] {
            assert_eq!(slugs(&finding(&findings, check).items), ["chapter"]);
        }
        assert_eq!(
            finding(&findings, Check::OldVersions).items[0].details[0].text,
            "tokio 1.38, crates.io has 1.47.1"
        );
    }

    #[test]
    fn a_post_nothing_links_to_carries_the_posts_to_link_from() {
        let mut lonely = page("lonely");
        lonely.no_inbound_links = Some(vec![PageRef {
            slug: "kin".into(),
            title: "Kin".into(),
        }]);
        let findings = evaluate(&[lonely], &[], &SiteHealthSettings::default(), now());
        let row = finding(&findings, Check::NoBacklinks);
        assert_eq!(row.severity, Severity::Info);
        assert_eq!(row.items[0].link_from[0].slug, "kin");
    }

    #[test]
    fn a_series_gap_is_an_unpublished_part_before_a_published_one() {
        let part = |part, published| SeriesPartFacts { part, published };
        let gappy = SeriesFacts {
            slug: "raft".into(),
            name: "Raft".into(),
            parts: vec![
                part(1, true),
                part(2, true),
                part(3, false),
                part(4, true),
                part(5, false),
            ],
        };
        let upcoming = SeriesFacts {
            slug: "sql".into(),
            name: "SQL".into(),
            parts: vec![part(1, true), part(2, false)],
        };
        let unstarted = SeriesFacts {
            slug: "new".into(),
            name: "New".into(),
            parts: vec![part(1, false)],
        };
        let findings = evaluate(
            &[],
            &[gappy, upcoming, unstarted],
            &SiteHealthSettings::default(),
            now(),
        );
        let row = finding(&findings, Check::SeriesGap);
        assert_eq!(slugs(&row.items), ["raft"]);
        assert_eq!(row.items[0].missing_parts, [3]);
    }

    #[test]
    fn an_ignored_finding_moves_aside_and_only_for_its_own_check() {
        let mut both = page("both");
        both.broken_links = details(&["404"]);
        both.images_without_alt = 1;
        let settings = SiteHealthSettings {
            ignored: vec![Ignored {
                check: Check::MissingAlt,
                slug: "both".into(),
            }],
            ..Default::default()
        };
        let findings = evaluate(&[both], &[], &settings, now());
        let alt = finding(&findings, Check::MissingAlt);
        assert!(alt.items.is_empty());
        assert_eq!(slugs(&alt.ignored), ["both"]);
        assert_eq!(
            slugs(&finding(&findings, Check::BrokenLinks).items),
            ["both"]
        );
    }

    #[test]
    fn rows_come_in_board_order_with_errors_first() {
        let findings = evaluate(&[], &[], &SiteHealthSettings::default(), now());
        assert_eq!(findings[0].severity, Severity::Error);
        assert_eq!(findings.last().map(|f| f.severity), Some(Severity::Info));
    }

    #[test]
    fn settings_refuse_a_threshold_outside_one_to_sixty_months() {
        for months in [0, 61] {
            let settings = SiteHealthSettings {
                untouched_months: months,
                ..Default::default()
            };
            assert!(settings.validate().is_err(), "{months}");
        }
        assert!(SiteHealthSettings::default().validate().is_ok());
    }

    #[test]
    fn settings_written_before_a_field_existed_still_parse() {
        let parsed: SiteHealthSettings =
            serde_json::from_str("{}").expect("an empty blob is the default");
        assert_eq!(parsed, SiteHealthSettings::default());
    }
}
