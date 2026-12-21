//! The rules behind the Analytics board: the ranges it can show, how read depth is
//! measured and summarised, and when readers are most likely to be reading.

use serde_json::Value as JsonValue;
use time::{Duration, OffsetDateTime};

/// How far into a page a reader scrolled, in quarters. The beacon reports the
/// deepest quarter reached; anything else is rejected, so stored depths are always
/// one of five values.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum ReadDepth {
    Opened,
    Quarter,
    Half,
    ThreeQuarters,
    End,
}

impl ReadDepth {
    pub fn percent(self) -> i16 {
        match self {
            ReadDepth::Opened => 0,
            ReadDepth::Quarter => 25,
            ReadDepth::Half => 50,
            ReadDepth::ThreeQuarters => 75,
            ReadDepth::End => 100,
        }
    }
}

impl TryFrom<i16> for ReadDepth {
    type Error = ();

    fn try_from(percent: i16) -> Result<Self, Self::Error> {
        match percent {
            0 => Ok(ReadDepth::Opened),
            25 => Ok(ReadDepth::Quarter),
            50 => Ok(ReadDepth::Half),
            75 => Ok(ReadDepth::ThreeQuarters),
            100 => Ok(ReadDepth::End),
            _ => Err(()),
        }
    }
}

/// The paragraph a reader went back to most during one view, as the reader reports it when the view
/// closes: its place among the article's paragraphs and the heading it sits under.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Reread {
    pub paragraph: i16,
    pub section: Option<String>,
}

/// The longest heading text kept; a longer one is cut rather than refused.
const MAX_REREAD_SECTION: usize = 80;
const MAX_REREAD_PARAGRAPH: i16 = 2000;

impl Reread {
    /// `None` for a paragraph number nobody could have read, so a forged report is dropped rather
    /// than stored. Control characters leave the heading text; whitespace folds to one space.
    pub fn parse(paragraph: i16, section: Option<&str>) -> Option<Self> {
        if !(1..=MAX_REREAD_PARAGRAPH).contains(&paragraph) {
            return None;
        }
        let section = section
            .map(|text| text.chars().filter(|c| !c.is_control()).collect::<String>())
            .map(|text| text.split_whitespace().collect::<Vec<_>>().join(" "))
            .map(|text| text.chars().take(MAX_REREAD_SECTION).collect::<String>())
            .filter(|text| !text.is_empty());
        Some(Self { paragraph, section })
    }
}

/// The fewest views that must have gone back to the same paragraph before it is shown as "most
/// re-read": one reader's habit is not a finding about the post.
pub const MIN_REREAD_VIEWS: i64 = 3;

/// Views that reached at least each depth, out of the views whose depth is known.
/// Rows from before depth was measured are left out rather than counted as unread.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct DepthCounts {
    pub measured: i64,
    pub past_quarter: i64,
    pub past_half: i64,
    pub past_three_quarters: i64,
    pub reached_end: i64,
    /// Views that count as a read under Settings → Analytics (depth and time), which is the
    /// whole page by default.
    pub finished: i64,
}

impl DepthCounts {
    /// Share of measured views that reached `count`, in whole percent; `None` with
    /// nothing measured, so the board can say so instead of showing 0%.
    pub fn share(&self, count: i64) -> Option<u8> {
        (self.measured > 0).then(|| ((count as f64 / self.measured as f64) * 100.0).round() as u8)
    }

    pub fn read_to_end(&self) -> Option<u8> {
        self.share(self.finished)
    }

    /// Measured views per deepest quarter reached: 0, 25, 50, 75 and 100 percent.
    pub fn distribution(&self) -> [i64; 5] {
        [
            self.measured - self.past_quarter,
            self.past_quarter - self.past_half,
            self.past_half - self.past_three_quarters,
            self.past_three_quarters - self.reached_end,
            self.reached_end,
        ]
    }
}

/// A referrer with fewer visits than this is never shown in a single post's view:
/// with one or two readers, a named source would point at a person.
pub const MIN_REFERRER_VISITS: i64 = 3;

/// Drops the referrers too small to show without identifying a reader.
pub fn visible_referrers(referrers: Vec<(String, i64)>) -> Vec<(String, i64)> {
    referrers
        .into_iter()
        .filter(|(_, visits)| *visits >= MIN_REFERRER_VISITS)
        .collect()
}

/// The Readers view's ranges: four fixed windows ending now, and "since a date" as that many whole days.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ReaderRange {
    Day,
    Week,
    Month,
    Quarter,
    /// A window of this many days, from a start date the owner picked (`2..=MAX_CUSTOM_DAYS`).
    Days(u16),
}

/// The longest "since a date" window: two years, which is further back than any view is kept useful.
pub const MAX_CUSTOM_DAYS: u16 = 730;

impl ReaderRange {
    pub const ALL: [ReaderRange; 4] = [
        ReaderRange::Day,
        ReaderRange::Week,
        ReaderRange::Month,
        ReaderRange::Quarter,
    ];

    /// `24h`, `7d`, `30d`, `90d`, or any other `Nd` for a window of N days.
    pub fn parse(value: &str) -> Option<Self> {
        if let Some(range) = Self::ALL.into_iter().find(|range| range.key() == value) {
            return Some(range);
        }
        let days: u16 = value.strip_suffix('d')?.parse().ok()?;
        (2..=MAX_CUSTOM_DAYS)
            .contains(&days)
            .then_some(ReaderRange::Days(days))
    }

    pub fn key(self) -> String {
        match self {
            ReaderRange::Day => "24h".to_owned(),
            ReaderRange::Week => "7d".to_owned(),
            ReaderRange::Month => "30d".to_owned(),
            ReaderRange::Quarter => "90d".to_owned(),
            ReaderRange::Days(days) => format!("{days}d"),
        }
    }

    pub fn span(self) -> Duration {
        match self {
            ReaderRange::Day => Duration::days(1),
            ReaderRange::Week => Duration::days(7),
            ReaderRange::Month => Duration::days(30),
            ReaderRange::Quarter => Duration::days(90),
            ReaderRange::Days(days) => Duration::days(i64::from(days)),
        }
    }

    /// A day has too few points per day for a daily chart, so it is drawn by hour.
    pub fn bucket(self) -> Bucket {
        match self {
            ReaderRange::Day => Bucket::Hour,
            _ => Bucket::Day,
        }
    }
}

/// The step a time series is drawn in; `as_sql` is a `date_trunc` unit.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Bucket {
    Hour,
    Day,
}

impl Bucket {
    pub fn as_sql(self) -> &'static str {
        match self {
            Bucket::Hour => "hour",
            Bucket::Day => "day",
        }
    }
}

/// The Server view's ranges. Each is drawn as 60 points, so the step grows with it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ServerRange {
    Hour,
    SixHours,
    Day,
}

impl ServerRange {
    pub const ALL: [ServerRange; 3] = [ServerRange::Hour, ServerRange::SixHours, ServerRange::Day];
    pub const POINTS: i64 = 60;

    pub fn parse(value: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|range| range.key() == value)
    }

    pub fn key(self) -> &'static str {
        match self {
            ServerRange::Hour => "1h",
            ServerRange::SixHours => "6h",
            ServerRange::Day => "24h",
        }
    }

    pub fn span(self) -> Duration {
        match self {
            ServerRange::Hour => Duration::hours(1),
            ServerRange::SixHours => Duration::hours(6),
            ServerRange::Day => Duration::hours(24),
        }
    }

    pub fn step(self) -> Duration {
        self.span() / Self::POINTS as i32
    }
}

/// Averages timed readings into `steps` equal steps from `start`, for a chart with
/// a fixed number of points. A step with no reading is `None`, drawn as a gap.
pub fn average_by_step(
    readings: &[(OffsetDateTime, f64)],
    start: OffsetDateTime,
    step: Duration,
    steps: usize,
) -> Vec<Option<f64>> {
    let mut sums = vec![(0.0, 0u32); steps];
    for &(at, value) in readings {
        let offset = (at - start) / step;
        if offset < 0.0 {
            continue;
        }
        if let Some((sum, count)) = sums.get_mut(offset as usize) {
            *sum += value;
            *count += 1;
        }
    }
    sums.into_iter()
        .map(|(sum, count)| (count > 0).then(|| sum / f64::from(count)))
        .collect()
}

/// The two-hour window with the most readers, as (weekday Monday = 0, start hour).
/// `grid` is views per weekday (Monday first) and hour. `None` when there were no views.
pub fn best_reading_slot(grid: &[[i64; 24]; 7]) -> Option<(usize, usize)> {
    let mut best: Option<((usize, usize), i64)> = None;
    for (day, hours) in grid.iter().enumerate() {
        // A window starting at 23:00 runs into the next day's midnight hour.
        for start in 0..24 {
            let next = if start == 23 {
                grid[(day + 1) % 7][0]
            } else {
                hours[start + 1]
            };
            let views = hours[start] + next;
            if views > best.map_or(0, |(_, most)| most) {
                best = Some(((day, start), views));
            }
        }
    }
    best.map(|(slot, _)| slot)
}

/// A post's topic: its `topic`, or else its first tag, lowercased. Mirrors the
/// frontend's `deriveTopic`, which colours the same post on every page.
pub fn post_topic(metadata: &JsonValue) -> Option<String> {
    let topic = metadata.get("topic").and_then(JsonValue::as_str);
    let first_tag = || {
        metadata
            .get("tags")
            .and_then(JsonValue::as_array)
            .and_then(|tags| tags.first())
            .and_then(JsonValue::as_str)
    };
    topic
        .or_else(first_tag)
        .map(str::to_lowercase)
        .filter(|topic| !topic.is_empty())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn reader_range_keeps_the_four_fixed_windows_and_reads_a_day_count() {
        assert_eq!(ReaderRange::parse("30d"), Some(ReaderRange::Month));
        assert_eq!(ReaderRange::parse("24h"), Some(ReaderRange::Day));
        assert_eq!(ReaderRange::parse("45d"), Some(ReaderRange::Days(45)));
        assert_eq!(ReaderRange::Days(45).key(), "45d");
        assert_eq!(ReaderRange::Days(45).span(), Duration::days(45));
    }

    #[test]
    fn reader_range_refuses_a_window_that_is_too_short_too_long_or_not_a_count() {
        for refused in ["1d", "0d", "731d", "d", "-5d", "5w", ""] {
            assert_eq!(ReaderRange::parse(refused), None, "{refused}");
        }
    }

    #[test]
    fn read_depth_accepts_only_whole_quarters() {
        assert_eq!(ReadDepth::try_from(75), Ok(ReadDepth::ThreeQuarters));
        assert!(ReadDepth::try_from(60).is_err());
        assert!(ReadDepth::try_from(-25).is_err());
    }

    #[test]
    fn depth_share_is_unknown_when_nothing_was_measured() {
        assert_eq!(DepthCounts::default().read_to_end(), None);
    }

    #[test]
    fn depth_share_rounds_to_whole_percent() {
        let counts = DepthCounts {
            measured: 3,
            finished: 1,
            ..DepthCounts::default()
        };
        assert_eq!(counts.read_to_end(), Some(33));
    }

    #[test]
    fn ranges_parse_their_own_keys_and_nothing_else() {
        for range in ReaderRange::ALL {
            assert_eq!(ReaderRange::parse(&range.key()), Some(range));
        }
        assert_eq!(ReaderRange::parse("1y"), None);
        assert_eq!(ServerRange::parse("6h"), Some(ServerRange::SixHours));
    }

    #[test]
    fn server_ranges_always_draw_sixty_points() {
        assert_eq!(ServerRange::Hour.step(), Duration::minutes(1));
        assert_eq!(ServerRange::Day.step(), Duration::minutes(24));
    }

    #[test]
    fn best_slot_finds_the_busiest_two_hours() {
        let mut grid = [[0; 24]; 7];
        grid[1][9] = 5;
        grid[1][10] = 6;
        grid[4][20] = 8;
        assert_eq!(best_reading_slot(&grid), Some((1, 9)));
    }

    #[test]
    fn best_slot_wraps_from_sunday_night_into_monday() {
        let mut grid = [[0; 24]; 7];
        grid[6][23] = 4;
        grid[0][0] = 4;
        grid[3][12] = 7;
        assert_eq!(best_reading_slot(&grid), Some((6, 23)));
    }

    #[test]
    fn best_slot_is_none_without_views() {
        assert_eq!(best_reading_slot(&[[0; 24]; 7]), None);
    }

    #[test]
    fn averages_land_in_their_step_and_empty_steps_are_gaps() {
        let start = OffsetDateTime::UNIX_EPOCH;
        let minute = Duration::minutes(1);
        let readings = [
            (start, 10.0),
            (start + Duration::seconds(30), 20.0),
            (start + Duration::minutes(2), 5.0),
            (start + Duration::minutes(9), 99.0),
        ];
        assert_eq!(
            average_by_step(&readings, start, minute, 3),
            vec![Some(15.0), None, Some(5.0)]
        );
    }

    #[test]
    fn depth_distribution_splits_measured_views_by_deepest_quarter() {
        let depth = DepthCounts {
            measured: 10,
            past_quarter: 8,
            past_half: 6,
            past_three_quarters: 5,
            reached_end: 2,
            finished: 2,
        };
        assert_eq!(depth.distribution(), [2, 2, 1, 3, 2]);
    }

    #[test]
    fn referrers_below_the_privacy_floor_are_hidden() {
        let shown = visible_referrers(vec![
            ("news.ycombinator.com".into(), 9),
            ("lobste.rs".into(), 3),
            ("a-friends-blog.example".into(), 2),
        ]);
        assert_eq!(shown.len(), 2);
        assert!(
            shown
                .iter()
                .all(|(_, visits)| *visits >= MIN_REFERRER_VISITS)
        );
    }

    #[test]
    fn post_topic_falls_back_to_the_first_tag() {
        assert_eq!(post_topic(&json!({ "topic": "Rust" })), Some("rust".into()));
        assert_eq!(
            post_topic(&json!({ "tags": ["Security", "web"] })),
            Some("security".into())
        );
        assert_eq!(post_topic(&json!({})), None);
    }

    #[test]
    fn a_reread_outside_the_article_is_dropped() {
        assert!(Reread::parse(0, None).is_none());
        assert!(Reread::parse(2001, None).is_none());
        assert_eq!(
            Reread::parse(14, Some("  Tagged\n pointers \u{7} "))
                .unwrap()
                .section
                .as_deref(),
            Some("Tagged pointers")
        );
        assert_eq!(Reread::parse(3, Some("   ")).unwrap().section, None);
        assert_eq!(
            Reread::parse(3, Some(&"x".repeat(200)))
                .unwrap()
                .section
                .unwrap()
                .chars()
                .count(),
            80
        );
    }
}
