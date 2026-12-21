//! The analytics detectors of docs/AGENT-PLAN.md §38: a spike or a fall in views, a post that is fading, a new
//! source of readers, when readers read against when you publish, where a series loses people, where one post
//! loses them, searches that found nothing and addresses that lead nowhere.
//!
//! A personal blog has small counts, so every check names the least data it needs and says nothing below it, reads a
//! robust baseline (the median, and the median's own spread) instead of a mean, and claims a cause only when one
//! source of readers accounts for most of the change.

use agent_insights::{Action, Ask, Detector, Fact, Finding, Severity, Subject};
use time::{Date, Duration, OffsetDateTime, Weekday};

use super::pack::{ANALYTICS, InsightInput, median, open_post};
use crate::domain::{DepthCounts, HourlyViews, best_slots};

/// Views on one UTC day.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DayViews {
    pub day: Date,
    pub views: i64,
}

/// Views one source (a referrer class such as `search`, or a host) sent on one UTC day.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DaySource {
    pub day: Date,
    pub name: String,
    pub views: i64,
}

/// A published post's views over the last four weeks and the four weeks before.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PostTraffic {
    pub slug: String,
    pub title: String,
    pub published_at: OffsetDateTime,
    pub recent: i64,
    pub prior: i64,
}

/// A referrer host that sent readers this week and none before.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewSource {
    pub host: String,
    pub views: i64,
    /// The post it sent most readers to, when that is a post.
    pub landing_title: Option<String>,
}

/// One part of a series and how many views it had.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PartTraffic {
    pub part: i32,
    pub title: String,
    pub views: i64,
}

/// A series with the traffic of each published part, in order.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SeriesTraffic {
    pub slug: String,
    pub name: String,
    pub parts: Vec<PartTraffic>,
}

/// How deep readers got in one post, and the section they went back to most.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PostDepth {
    pub slug: String,
    pub title: String,
    pub views: i64,
    pub depth: DepthCounts,
    pub most_reread_section: Option<String>,
}

/// A search that found nothing and that a reader asked to have suggested as a topic.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EmptySearch {
    pub query: String,
    pub asked: i64,
}

/// An address under the writing path that no post lives at and no redirect covers, which readers still opened.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MissingPage {
    pub path: String,
    pub views: i64,
    /// The host most of them came from, when there is one.
    pub from_host: Option<String>,
}

/// What the analytics detectors read, gathered once per run from rollups and indexes (never a request path).
#[derive(Debug, Clone, Default)]
pub struct AnalyticsFacts {
    /// Days since the first recorded view; zero when nothing was ever recorded.
    pub history_days: i64,
    /// Views per UTC day, the last 60 days, days with none left out.
    pub daily_views: Vec<DayViews>,
    /// Views by referrer class per day, the last 40 days.
    pub day_classes: Vec<DaySource>,
    /// Views by referrer host per day, the last 14 days.
    pub day_hosts: Vec<DaySource>,
    pub posts: Vec<PostTraffic>,
    pub new_sources: Vec<NewSource>,
    /// Views per weekday and hour (UTC), the last 90 days.
    pub reading_hours: Vec<HourlyViews>,
    pub series: Vec<SeriesTraffic>,
    pub depth: Vec<PostDepth>,
    pub empty_searches: Vec<EmptySearch>,
    pub missing_pages: Vec<MissingPage>,
}

/// "Tue 16 Dec": a day as a reader of the chart says it.
pub fn day_label(day: Date) -> String {
    format!(
        "{} {} {}",
        &day.weekday().to_string()[..3],
        day.day(),
        &day.month().to_string()[..3]
    )
}

fn weekday_name(weekday: u8) -> &'static str {
    match weekday {
        1 => "Monday",
        2 => "Tuesday",
        3 => "Wednesday",
        4 => "Thursday",
        5 => "Friday",
        6 => "Saturday",
        _ => "Sunday",
    }
}

fn weekday_number(weekday: Weekday) -> u8 {
    weekday.number_from_monday()
}

fn views_on(daily: &[DayViews], day: Date) -> i64 {
    daily
        .iter()
        .find(|entry| entry.day == day)
        .map_or(0, |entry| entry.views)
}

/// The median and the spread of a robust baseline: the median absolute deviation scaled to a standard deviation, never
/// below what chance alone gives a count (its square root), so a quiet blog is not flagged for ordinary noise.
fn baseline(values: &[f64]) -> (f64, f64) {
    let centre = median(values);
    let deviations: Vec<f64> = values.iter().map(|value| (value - centre).abs()).collect();
    let spread = (1.4826 * median(&deviations)).max(centre.max(1.0).sqrt());
    (centre, spread)
}

/// The largest single source's share of a day, with its name; `None` when no source reaches `MIN_SHARE`.
fn dominant_source(sources: &[DaySource], day: Date) -> Option<(String, i64, i64)> {
    let of_day: Vec<&DaySource> = sources.iter().filter(|source| source.day == day).collect();
    let total: i64 = of_day.iter().map(|source| source.views).sum();
    let top = of_day.iter().max_by_key(|source| source.views)?;
    (total > 0 && top.views as f64 >= SOURCE_SHARE * total as f64 && top.views >= SOURCE_MIN_VIEWS)
        .then(|| (top.name.clone(), top.views, total))
}

/// One source must account for this share of a day before it is named as the reason for the day.
const SOURCE_SHARE: f64 = 0.4;
const SOURCE_MIN_VIEWS: i64 = 10;

/// A day with far more views than the weeks before it.
pub struct TrafficSpike;

/// Days of history a baseline needs before a day can be called unusual.
const SPIKE_BASELINE_DAYS: i64 = 28;
const SPIKE_MIN_HISTORY_DAYS: i64 = 14;
/// How many spreads above the usual a day must be.
const SPIKE_SPREADS: f64 = 5.0;
/// Whatever the spread says, a spike is at least this many times the usual and this many views.
const SPIKE_MIN_RATIO: f64 = 2.0;
const SPIKE_MIN_VIEWS: i64 = 15;
/// How many of the latest complete days are looked at: older ones are history, not news.
const SPIKE_LOOKBACK_DAYS: i64 = 7;

impl Detector<InsightInput> for TrafficSpike {
    fn id(&self) -> &'static str {
        "traffic_spike"
    }

    fn describes(&self) -> &'static str {
        "A recent day with far more views than your usual days, with the source that brought them."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        let facts = &input.analytics;
        let today = now.date();
        (1..=SPIKE_LOOKBACK_DAYS)
            .filter_map(|ago| {
                let day = today - Duration::days(ago);
                let history = facts.history_days - ago;
                if history < SPIKE_MIN_HISTORY_DAYS {
                    return None;
                }
                let days = SPIKE_BASELINE_DAYS.min(history);
                let usual: Vec<f64> = (1..=days)
                    .map(|back| views_on(&facts.daily_views, day - Duration::days(back)) as f64)
                    .collect();
                let (centre, spread) = baseline(&usual);
                let views = views_on(&facts.daily_views, day);
                let clear = views as f64 > centre + SPIKE_SPREADS * spread
                    && views as f64 >= SPIKE_MIN_RATIO * centre
                    && views >= SPIKE_MIN_VIEWS;
                clear.then(|| self.finding(facts, day, views, centre.round() as i64, days))
            })
            .collect()
    }
}

impl TrafficSpike {
    fn finding(
        &self,
        facts: &AnalyticsFacts,
        day: Date,
        views: i64,
        usual: i64,
        baseline_days: i64,
    ) -> Finding {
        let label = day_label(day);
        let cause = dominant_source(&facts.day_hosts, day)
            .or_else(|| dominant_source(&facts.day_classes, day));
        let mut evidence = vec![
            Fact::new("day", label.clone(), "page_views.occurred_at, UTC"),
            Fact::new("views that day", views, "count of page_views that day"),
            Fact::new(
                "usual views a day",
                usual,
                "median of the days before it, excluding demo rows",
            ),
            Fact::new(
                "days in the baseline",
                baseline_days,
                "calendar days of history used",
            ),
        ];
        let body = match &cause {
            Some((source, from_it, total)) => {
                evidence.push(Fact::new(
                    "main source",
                    source.clone(),
                    "page_views.referrer_host or referrer_class",
                ));
                evidence.push(Fact::new(
                    "views from it",
                    *from_it,
                    "count of that day's page_views from the source",
                ));
                evidence.push(Fact::new(
                    "views that day from every source",
                    *total,
                    "count of that day's page_views",
                ));
                format!("{from_it} of the {total} came from {source}.")
            }
            None => "No single source brought most of them.".to_owned(),
        };
        Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("day", day.to_string()),
            severity: Severity::Note,
            facts: evidence,
            headline: format!("{label}: {views} views, usually {usual}"),
            body,
            action: Some(Action {
                label: "Open analytics".to_owned(),
                href: "/admin/analytics".to_owned(),
            }),
            ask: Some(Ask {
                label: "Explain".to_owned(),
                prompt: format!(
                    "Views on {label} were {views} against a usual {usual}. Using Analytics, explain what is behind it and which post took the traffic."
                ),
            }),
            surfaces: ANALYTICS.iter().map(|s| (*s).to_owned()).collect(),
            value: 0.6,
            confidence: (baseline_days as f32 / SPIKE_BASELINE_DAYS as f32).clamp(0.5, 0.95),
            valid_until: None,
        }
    }
}

/// A week with far fewer views than the weeks before it.
pub struct TrafficDrop;

const DROP_MIN_HISTORY_DAYS: i64 = 35;
/// Weeks (of the four before the last one) whose total is the usual week.
const DROP_BASELINE_WEEKS: i64 = 4;
/// A usual week under this many views is too small for a fall to mean anything.
const DROP_MIN_USUAL_WEEK: f64 = 50.0;
const DROP_BELOW: f64 = 0.5;

fn week_total(daily: &[DayViews], last_day: Date) -> i64 {
    (0..7)
        .map(|back| views_on(daily, last_day - Duration::days(back)))
        .sum()
}

fn source_total(sources: &[DaySource], name: &str, first: Date, last: Date) -> i64 {
    sources
        .iter()
        .filter(|source| source.name == name && source.day >= first && source.day <= last)
        .map(|source| source.views)
        .sum()
}

impl Detector<InsightInput> for TrafficDrop {
    fn id(&self) -> &'static str {
        "traffic_drop"
    }

    fn describes(&self) -> &'static str {
        "The last seven days drew under half the views of your usual week."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        let facts = &input.analytics;
        if facts.history_days < DROP_MIN_HISTORY_DAYS {
            return Vec::new();
        }
        let last = now.date() - Duration::days(1);
        let this_week = week_total(&facts.daily_views, last);
        let usual_weeks: Vec<f64> = (1..=DROP_BASELINE_WEEKS)
            .map(|back| week_total(&facts.daily_views, last - Duration::days(7 * back)) as f64)
            .collect();
        let usual = median(&usual_weeks);
        if usual < DROP_MIN_USUAL_WEEK || this_week as f64 > DROP_BELOW * usual {
            return Vec::new();
        }
        let usual = usual.round() as i64;
        let mut evidence = vec![
            Fact::new(
                "views in the last 7 days",
                this_week,
                "count of page_views, 7 complete days",
            ),
            Fact::new(
                "usual views in a week",
                usual,
                "median of the four weeks before",
            ),
        ];
        let body = match fell_most(facts, last, this_week, usual) {
            Some((source, before, after)) => {
                evidence.push(Fact::new(
                    "source that fell most",
                    source.clone(),
                    "page_views.referrer_class",
                ));
                evidence.push(Fact::new(
                    "its views in a usual week",
                    before,
                    "average of the four weeks before",
                ));
                evidence.push(Fact::new(
                    "its views in the last 7 days",
                    after,
                    "count of page_views, 7 complete days",
                ));
                format!(
                    "Most of the fall is {source}: {before} views in a usual week, {after} in the last."
                )
            }
            None => "No single source explains it.".to_owned(),
        };
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "traffic-drop"),
            severity: Severity::Note,
            facts: evidence,
            headline: format!("{this_week} views in 7 days, usually {usual}"),
            body,
            action: Some(Action {
                label: "Open analytics".to_owned(),
                href: "/admin/analytics".to_owned(),
            }),
            ask: Some(Ask {
                label: "Explain".to_owned(),
                prompt: format!(
                    "Views in the last seven days were {this_week} against a usual {usual}. Using Analytics, explain what changed."
                ),
            }),
            surfaces: ANALYTICS.iter().map(|s| (*s).to_owned()).collect(),
            value: 0.6,
            confidence: 0.8,
            valid_until: None,
        }]
    }
}

/// The referrer class whose weekly views fell by at least half of the whole fall, with its usual week and this one.
fn fell_most(
    facts: &AnalyticsFacts,
    last: Date,
    this_week: i64,
    usual: i64,
) -> Option<(String, i64, i64)> {
    let this_first = last - Duration::days(6);
    let before_first = last - Duration::days(7 * (DROP_BASELINE_WEEKS + 1) - 1);
    let before_last = last - Duration::days(7);
    let mut names: Vec<&str> = facts
        .day_classes
        .iter()
        .map(|source| source.name.as_str())
        .collect();
    names.sort_unstable();
    names.dedup();
    let total_fall = (usual - this_week) as f64;
    names
        .into_iter()
        .filter_map(|name| {
            let before = source_total(&facts.day_classes, name, before_first, before_last)
                / DROP_BASELINE_WEEKS;
            let after = source_total(&facts.day_classes, name, this_first, last);
            let fall = (before - after) as f64;
            (fall >= 0.5 * total_fall).then(|| (name.to_owned(), before, after, fall))
        })
        .max_by(|a, b| a.3.total_cmp(&b.3))
        .map(|(name, before, after, _)| (name, before, after))
}

/// A post whose views fell by half against the four weeks before while the rest of the site held.
pub struct PostDecay;

const DECAY_WINDOW_DAYS: i64 = 28;
/// Views in the earlier window a post needs before its fall means anything.
const DECAY_MIN_PRIOR: i64 = 30;
const DECAY_BELOW: f64 = 0.5;
/// If the whole site fell about as much, the post is not the story.
const DECAY_SITE_HELD: f64 = 0.7;
const DECAY_SHOWN: usize = 3;

impl Detector<InsightInput> for PostDecay {
    fn id(&self) -> &'static str {
        "post_decay"
    }

    fn describes(&self) -> &'static str {
        "A post whose views over four weeks fell by half against the four weeks before, while the site held."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        let facts = &input.analytics;
        if facts.history_days < 2 * DECAY_WINDOW_DAYS {
            return Vec::new();
        }
        let last = now.date() - Duration::days(1);
        let recent: i64 = (0..DECAY_WINDOW_DAYS)
            .map(|back| views_on(&facts.daily_views, last - Duration::days(back)))
            .sum();
        let prior: i64 = (DECAY_WINDOW_DAYS..2 * DECAY_WINDOW_DAYS)
            .map(|back| views_on(&facts.daily_views, last - Duration::days(back)))
            .sum();
        if prior > 0 && (recent as f64) < DECAY_SITE_HELD * prior as f64 {
            return Vec::new();
        }
        let live_for = Duration::days(2 * DECAY_WINDOW_DAYS);
        let mut fading: Vec<&PostTraffic> = facts
            .posts
            .iter()
            .filter(|post| now - post.published_at >= live_for)
            .filter(|post| {
                post.prior >= DECAY_MIN_PRIOR
                    && (post.recent as f64) <= DECAY_BELOW * post.prior as f64
            })
            .collect();
        fading.sort_by_key(|post| std::cmp::Reverse(post.prior - post.recent));
        fading
            .into_iter()
            .take(DECAY_SHOWN)
            .map(|post| {
                Finding {
                    detector: self.id().to_owned(),
                    subject: Subject::new("post", &post.slug),
                    severity: Severity::Note,
                    facts: vec![
                        Fact::new("title", post.title.clone(), "documents.title"),
                        Fact::new(
                            "views in the last 28 days",
                            post.recent,
                            "count of page_views for the post, 28 complete days",
                        ),
                        Fact::new(
                            "views in the 28 days before",
                            post.prior,
                            "count of page_views for the post, the 28 days before those",
                        ),
                        Fact::new(
                            "site views in the last 28 days",
                            recent,
                            "count of all page_views, 28 complete days",
                        ),
                        Fact::new(
                            "site views in the 28 days before",
                            prior,
                            "count of all page_views, the 28 days before those",
                        ),
                    ],
                    headline: format!("“{}” is read half as much as it was", post.title),
                    body: format!(
                        "{} views in 28 days, down from {}, while the rest of the site held.",
                        post.recent, post.prior
                    ),
                    action: Some(open_post(&post.slug)),
                    ask: Some(Ask {
                        label: "Suggest a refresh".to_owned(),
                        prompt: format!(
                            "“{}” went from {} views to {} over four weeks. Read it and propose what to update or link to bring readers back.",
                            post.title, post.prior, post.recent
                        ),
                    }),
                    surfaces: ANALYTICS.iter().map(|s| (*s).to_owned()).collect(),
                    value: 0.5,
                    confidence: (post.prior as f32 / 100.0).clamp(0.5, 0.9),
                    valid_until: None,
                }
            })
            .collect()
    }
}

/// A site that sent its first readers this week.
pub struct NewReferrer;

const NEW_SOURCE_MIN_VIEWS: i64 = 5;
const NEW_SOURCE_MIN_HISTORY_DAYS: i64 = 30;

impl Detector<InsightInput> for NewReferrer {
    fn id(&self) -> &'static str {
        "new_referrer"
    }

    fn describes(&self) -> &'static str {
        "A site that sent readers for the first time this week, and the post they landed on."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let facts = &input.analytics;
        if facts.history_days < NEW_SOURCE_MIN_HISTORY_DAYS {
            return Vec::new();
        }
        facts
            .new_sources
            .iter()
            .filter(|source| source.views >= NEW_SOURCE_MIN_VIEWS)
            .map(|source| {
                let mut evidence = vec![
                    Fact::new("source", source.host.clone(), "page_views.referrer_host"),
                    Fact::new(
                        "views this week",
                        source.views,
                        "count of page_views, 7 complete days",
                    ),
                ];
                let body = match &source.landing_title {
                    Some(title) => {
                        evidence.push(Fact::new(
                            "landing post",
                            title.clone(),
                            "the post most of them opened",
                        ));
                        format!("Most of them opened “{title}”; no earlier view named this site.")
                    }
                    None => "No earlier view named this site.".to_owned(),
                };
                Finding {
                    detector: self.id().to_owned(),
                    subject: Subject::new("source", &source.host),
                    severity: Severity::Note,
                    facts: evidence,
                    headline: format!(
                        "{} sent {} readers for the first time",
                        source.host, source.views
                    ),
                    body,
                    action: Some(Action {
                        label: "Open analytics".to_owned(),
                        href: "/admin/analytics".to_owned(),
                    }),
                    ask: None,
                    surfaces: ANALYTICS.iter().map(|s| (*s).to_owned()).collect(),
                    value: 0.4,
                    confidence: 0.85,
                    valid_until: None,
                }
            })
            .collect()
    }
}

/// Readers read most on days other than the ones you publish on.
pub struct BestSlot;

/// The latest posts whose weekdays say when you publish.
const SLOT_RECENT_POSTS: usize = 10;
const SLOT_MIN_POSTS: usize = 5;
/// Fewer than this share of recent posts on the busiest reading weekdays is a mismatch.
const SLOT_MATCH_SHARE: f64 = 0.25;
/// Weekdays of the busiest slots compared.
const SLOT_COUNT: usize = 2;

fn hour_label(hour: u8) -> String {
    format!("{hour:02}:00")
}

impl Detector<InsightInput> for BestSlot {
    fn id(&self) -> &'static str {
        "best_slot"
    }

    fn describes(&self) -> &'static str {
        "Readers read most on weekdays you rarely publish on."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let best = best_slots(&input.analytics.reading_hours, SLOT_COUNT);
        if best.is_empty() {
            return Vec::new();
        }
        let mut dates: Vec<OffsetDateTime> = input
            .documents
            .iter()
            .filter(|doc| doc.is_post)
            .filter_map(|doc| doc.published_at)
            .collect();
        dates.sort_by(|a, b| b.cmp(a));
        dates.truncate(SLOT_RECENT_POSTS);
        if dates.len() < SLOT_MIN_POSTS {
            return Vec::new();
        }
        let on_best = dates
            .iter()
            .filter(|date| {
                best.iter()
                    .any(|slot| slot.weekday == weekday_number(date.weekday()))
            })
            .count();
        if on_best as f64 >= SLOT_MATCH_SHARE * dates.len() as f64 {
            return Vec::new();
        }
        let top = best[0];
        let days = best
            .iter()
            .map(|slot| weekday_name(slot.weekday))
            .collect::<Vec<_>>()
            .join(" and ");
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "best-slot"),
            severity: Severity::Note,
            facts: vec![
                Fact::new(
                    "busiest reading weekdays",
                    days.clone(),
                    "page_views by weekday and hour, UTC, 90 days",
                ),
                Fact::new(
                    "busiest hour (UTC)",
                    hour_label(top.hour),
                    "page_views by hour on the busiest weekday",
                ),
                Fact::new(
                    "busier than a typical hour, percent",
                    top.lift_percent,
                    "views in that hour against the mean of the hours readers were active in",
                ),
                Fact::new(
                    "recent posts published on those weekdays",
                    on_best as u64,
                    "documents.published_at of the latest posts",
                ),
                Fact::new(
                    "recent posts counted",
                    dates.len() as u64,
                    "documents.published_at of the latest posts",
                ),
            ],
            headline: format!("Readers read most on {days}"),
            body: format!(
                "{on_best} of your last {} posts went out on those days; the busiest hour is {} UTC.",
                dates.len(),
                hour_label(top.hour)
            ),
            action: Some(Action {
                label: "Open the calendar".to_owned(),
                href: "/admin/calendar".to_owned(),
            }),
            ask: None,
            surfaces: ["articles", "analytics", "calendar"]
                .map(str::to_owned)
                .to_vec(),
            value: 0.4,
            confidence: 0.7,
            valid_until: None,
        }]
    }
}

/// A part of a series that far fewer readers open than the part before it.
pub struct SeriesDropOff;

const SERIES_MIN_PREVIOUS: i64 = 30;
const SERIES_BELOW: f64 = 0.5;

impl Detector<InsightInput> for SeriesDropOff {
    fn id(&self) -> &'static str {
        "series_dropoff"
    }

    fn describes(&self) -> &'static str {
        "A series part opened by under half as many readers as the part before it."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        input
            .analytics
            .series
            .iter()
            .filter_map(|series| {
                series.parts.windows(2).find_map(|pair| {
                    let (before, after) = (&pair[0], &pair[1]);
                    (before.views >= SERIES_MIN_PREVIOUS
                        && (after.views as f64) < SERIES_BELOW * before.views as f64)
                        .then_some((series, before, after))
                })
            })
            .map(|(series, before, after)| Finding {
                detector: self.id().to_owned(),
                subject: Subject::new("series", &series.slug),
                severity: Severity::Note,
                facts: vec![
                    Fact::new("series", series.name.clone(), "series.name"),
                    Fact::new("earlier part", before.part, "documents.series_part"),
                    Fact::new(
                        "views of the earlier part",
                        before.views,
                        "count of page_views for the part",
                    ),
                    Fact::new("later part", after.part, "documents.series_part"),
                    Fact::new(
                        "views of the later part",
                        after.views,
                        "count of page_views for the part",
                    ),
                    Fact::new("later part title", after.title.clone(), "documents.title"),
                ],
                headline: format!(
                    "Readers drop between part {} and part {} of {}",
                    before.part, after.part, series.name
                ),
                body: format!(
                    "Part {} had {} views and part {} only {}.",
                    before.part, before.views, after.part, after.views
                ),
                action: Some(Action {
                    label: "Open the series".to_owned(),
                    href: format!("/admin/series/{}", series.slug),
                }),
                ask: Some(Ask {
                    label: "Suggest a bridge".to_owned(),
                    prompt: format!(
                        "Part {} of the series “{}” has {} views and part {} only {}. Read both and propose how part {} could end so more readers continue.",
                        before.part, series.name, before.views, after.part, after.views, before.part
                    ),
                }),
                surfaces: ANALYTICS.iter().map(|s| (*s).to_owned()).collect(),
                value: 0.5,
                confidence: (before.views as f32 / 100.0).clamp(0.5, 0.9),
                valid_until: None,
            })
            .collect()
    }
}

/// A post where a large share of readers stop between two points of the page.
pub struct ScrollDropOff;

/// Scroll depth is only recorded for views that sent a closing report, so a few dozen is the least worth reading.
const DEPTH_MIN_MEASURED: i64 = 30;
/// Percentage points of measured readers lost between two checkpoints.
const DEPTH_LOSS_POINTS: f64 = 35.0;
const DEPTH_SHOWN: usize = 2;

const CHECKPOINTS: [&str; 5] = [
    "the top",
    "a quarter",
    "half way",
    "three quarters",
    "the end",
];

/// Share of measured readers that got to each checkpoint, in percent.
fn reach(depth: &DepthCounts) -> [f64; 5] {
    let measured = depth.measured as f64;
    [
        100.0,
        depth.past_quarter as f64 / measured * 100.0,
        depth.past_half as f64 / measured * 100.0,
        depth.past_three_quarters as f64 / measured * 100.0,
        depth.reached_end as f64 / measured * 100.0,
    ]
}

impl Detector<InsightInput> for ScrollDropOff {
    fn id(&self) -> &'static str {
        "scroll_dropoff"
    }

    fn describes(&self) -> &'static str {
        "A post where over a third of readers stop between two points of the page."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let mut found: Vec<(f64, Finding)> = input
            .analytics
            .depth
            .iter()
            .filter(|post| post.depth.measured >= DEPTH_MIN_MEASURED)
            .filter_map(|post| {
                let reached = reach(&post.depth);
                let (index, loss) = (0..4)
                    .map(|index| (index, reached[index] - reached[index + 1]))
                    .max_by(|a, b| a.1.total_cmp(&b.1))?;
                (loss >= DEPTH_LOSS_POINTS).then(|| (loss, self.finding(post, index, loss)))
            })
            .collect();
        found.sort_by(|a, b| b.0.total_cmp(&a.0));
        found
            .into_iter()
            .take(DEPTH_SHOWN)
            .map(|(_, finding)| finding)
            .collect()
    }
}

impl ScrollDropOff {
    fn finding(&self, post: &PostDepth, index: usize, loss: f64) -> Finding {
        let (from, to) = (CHECKPOINTS[index], CHECKPOINTS[index + 1]);
        let loss = loss.round() as i64;
        let mut evidence = vec![
            Fact::new("title", post.title.clone(), "documents.title"),
            Fact::new(
                "readers measured",
                post.depth.measured,
                "page_views with a recorded depth",
            ),
            Fact::new(
                "share lost, percent",
                loss,
                "readers past one checkpoint minus readers past the next",
            ),
        ];
        let mut body = format!("{loss}% of measured readers stop between {from} and {to}.");
        if let Some(section) = &post.most_reread_section {
            evidence.push(Fact::new(
                "most re-read section",
                section.clone(),
                "page_views.reread_section",
            ));
            body.push_str(&format!(
                " The section readers go back to most is “{section}”."
            ));
        }
        Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("post", &post.slug),
            severity: Severity::Note,
            facts: evidence,
            headline: format!("Readers leave “{}” between {from} and {to}", post.title),
            body,
            action: Some(open_post(&post.slug)),
            ask: Some(Ask {
                label: "Suggest a fix".to_owned(),
                prompt: format!(
                    "{loss}% of measured readers of “{}” stop between {from} and {to}. Read that stretch and propose what would keep them reading.",
                    post.title
                ),
            }),
            surfaces: ANALYTICS.iter().map(|s| (*s).to_owned()).collect(),
            value: 0.45,
            confidence: (post.depth.measured as f32 / 150.0).clamp(0.4, 0.9),
            valid_until: None,
        }
    }
}

/// Searches that found nothing and that more than one reader asked to have suggested as a topic.
pub struct EmptySearches;

const EMPTY_SEARCH_MIN_ASKED: i64 = 2;
const EMPTY_SEARCH_SHOWN: usize = 3;

impl Detector<InsightInput> for EmptySearches {
    fn id(&self) -> &'static str {
        "empty_searches"
    }

    fn describes(&self) -> &'static str {
        "Searches that found nothing and that readers asked to have suggested as a topic more than once."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let mut asked: Vec<&EmptySearch> = input
            .analytics
            .empty_searches
            .iter()
            .filter(|search| search.asked >= EMPTY_SEARCH_MIN_ASKED)
            .collect();
        asked.sort_by_key(|search| std::cmp::Reverse(search.asked));
        asked
            .into_iter()
            .take(EMPTY_SEARCH_SHOWN)
            .map(|search| Finding {
                detector: self.id().to_owned(),
                subject: Subject::new("search", &search.query),
                severity: Severity::Note,
                facts: vec![
                    Fact::new("search", search.query.clone(), "search_suggestions.query"),
                    Fact::new(
                        "times readers asked for it",
                        search.asked,
                        "search_suggestions.asked",
                    ),
                ],
                headline: format!("{} readers searched “{}” and found nothing", search.asked, search.query),
                body: "They asked for it as a topic; nothing on the site answers it yet.".to_owned(),
                action: Some(Action {
                    label: "Start a draft".to_owned(),
                    href: "/admin/new".to_owned(),
                }),
                ask: Some(Ask {
                    label: "Outline it".to_owned(),
                    prompt: format!(
                        "Readers searched for “{}” and found nothing. From my notes and posts, outline a post that would answer it.",
                        search.query
                    ),
                }),
                surfaces: ANALYTICS.iter().map(|s| (*s).to_owned()).collect(),
                value: 0.45,
                confidence: (search.asked as f32 / 5.0).clamp(0.4, 0.9),
                valid_until: None,
            })
            .collect()
    }
}

/// Readers keep opening an address that leads nowhere.
pub struct MissingPages;

const MISSING_MIN_VIEWS: i64 = 3;
const MISSING_SHOWN: usize = 3;

impl Detector<InsightInput> for MissingPages {
    fn id(&self) -> &'static str {
        "missing_pages"
    }

    fn describes(&self) -> &'static str {
        "An address under /writing that no post lives at and no redirect covers, opened several times in two weeks."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let mut pages: Vec<&MissingPage> = input
            .analytics
            .missing_pages
            .iter()
            .filter(|page| page.views >= MISSING_MIN_VIEWS)
            .collect();
        pages.sort_by_key(|page| std::cmp::Reverse(page.views));
        pages
            .into_iter()
            .take(MISSING_SHOWN)
            .map(|page| {
                let mut evidence = vec![
                    Fact::new("address", page.path.clone(), "page_views.path"),
                    Fact::new(
                        "times opened in 14 days",
                        page.views,
                        "count of page_views for the address",
                    ),
                ];
                let body = match &page.from_host {
                    Some(host) => {
                        evidence.push(Fact::new(
                            "most came from",
                            host.clone(),
                            "page_views.referrer_host",
                        ));
                        format!(
                            "Most came from {host}; a redirect to the post it meant keeps them."
                        )
                    }
                    None => "A redirect to the post it meant keeps these readers.".to_owned(),
                };
                Finding {
                    detector: self.id().to_owned(),
                    subject: Subject::new("path", &page.path),
                    severity: Severity::Warn,
                    facts: evidence,
                    headline: format!(
                        "{} was opened {} times and leads nowhere",
                        page.path, page.views
                    ),
                    body,
                    action: Some(Action {
                        label: "Add a redirect".to_owned(),
                        href: "/admin/settings/redirects".to_owned(),
                    }),
                    ask: None,
                    surfaces: ANALYTICS.iter().map(|s| (*s).to_owned()).collect(),
                    value: 0.6,
                    confidence: 0.85,
                    valid_until: None,
                }
            })
            .collect()
    }
}

/// The analytics detectors, in the order the settings screen lists them.
pub fn detectors() -> Vec<Box<dyn Detector<InsightInput>>> {
    vec![
        Box::new(TrafficSpike),
        Box::new(TrafficDrop),
        Box::new(PostDecay),
        Box::new(NewReferrer),
        Box::new(BestSlot),
        Box::new(SeriesDropOff),
        Box::new(ScrollDropOff),
        Box::new(EmptySearches),
        Box::new(MissingPages),
    ]
}

#[cfg(test)]
// Fixtures start from the empty default and set the one field a test is about.
#[allow(clippy::field_reassign_with_default)]
mod tests {
    use time::macros::{date, datetime};

    use super::*;
    use crate::infra::insights::pack::DocFact;

    const NOW: OffsetDateTime = datetime!(2026-12-21 10:00 UTC);

    fn quiet_days(count: i64, views: i64) -> Vec<DayViews> {
        (1..=count)
            .map(|back| DayViews {
                day: NOW.date() - Duration::days(back),
                views,
            })
            .collect()
    }

    fn with(facts: AnalyticsFacts) -> InsightInput {
        InsightInput {
            analytics: facts,
            ..InsightInput::default()
        }
    }

    fn set_day(daily: &mut [DayViews], ago: i64, views: i64) {
        let day = NOW.date() - Duration::days(ago);
        daily
            .iter_mut()
            .find(|entry| entry.day == day)
            .unwrap()
            .views = views;
    }

    fn history(days: i64, daily: Vec<DayViews>) -> AnalyticsFacts {
        AnalyticsFacts {
            history_days: days,
            daily_views: daily,
            ..AnalyticsFacts::default()
        }
    }

    #[test]
    fn a_day_far_above_a_steady_baseline_is_a_spike_with_its_source() {
        let mut daily = quiet_days(40, 18);
        set_day(&mut daily, 3, 212);
        let mut facts = history(40, daily);
        facts.day_hosts = vec![
            DaySource {
                day: NOW.date() - Duration::days(3),
                name: "news.ycombinator.com".into(),
                views: 140,
            },
            DaySource {
                day: NOW.date() - Duration::days(3),
                name: "google.com".into(),
                views: 30,
            },
        ];
        let found = TrafficSpike.detect(&with(facts), NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].subject.kind, "day");
        assert!(found[0].headline.contains("212 views, usually 18"));
        assert!(
            found[0]
                .body
                .contains("140 of the 170 came from news.ycombinator.com")
        );
    }

    #[test]
    fn a_spike_with_no_dominant_source_claims_no_cause() {
        let mut daily = quiet_days(40, 18);
        set_day(&mut daily, 2, 90);
        let mut facts = history(40, daily);
        let day = NOW.date() - Duration::days(2);
        facts.day_hosts = ["a.dev", "b.dev", "c.dev", "d.dev"]
            .map(|name| DaySource {
                day,
                name: name.into(),
                views: 20,
            })
            .to_vec();
        let found = TrafficSpike.detect(&with(facts), NOW);
        assert_eq!(found[0].body, "No single source brought most of them.");
    }

    #[test]
    fn ordinary_noise_and_tiny_numbers_are_not_a_spike() {
        let mut daily = quiet_days(40, 2);
        set_day(&mut daily, 2, 9);
        assert!(
            TrafficSpike
                .detect(&with(history(40, daily)), NOW)
                .is_empty()
        );
        let mut busy = quiet_days(40, 100);
        for (index, entry) in busy.iter_mut().enumerate() {
            entry.views += (index as i64 % 5) * 6;
        }
        set_day(&mut busy, 2, 140);
        assert!(
            TrafficSpike
                .detect(&with(history(40, busy)), NOW)
                .is_empty()
        );
    }

    #[test]
    fn a_young_history_is_not_judged() {
        let mut daily = quiet_days(10, 18);
        set_day(&mut daily, 2, 300);
        assert!(
            TrafficSpike
                .detect(&with(history(10, daily)), NOW)
                .is_empty()
        );
    }

    #[test]
    fn a_week_under_half_the_usual_names_the_class_that_fell() {
        let mut daily = quiet_days(60, 20);
        for ago in 1..=7 {
            set_day(&mut daily, ago, 6);
        }
        let mut facts = history(60, daily);
        let mut classes = Vec::new();
        for ago in 1..=35 {
            let day = NOW.date() - Duration::days(ago);
            let search = if ago <= 7 { 1 } else { 12 };
            classes.push(DaySource {
                day,
                name: "search".into(),
                views: search,
            });
            classes.push(DaySource {
                day,
                name: "direct".into(),
                views: if ago <= 7 { 5 } else { 8 },
            });
        }
        facts.day_classes = classes;
        let found = TrafficDrop.detect(&with(facts), NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].headline, "42 views in 7 days, usually 140");
        assert!(found[0].body.contains("Most of the fall is search"));
    }

    #[test]
    fn a_small_blog_or_a_short_history_gets_no_drop() {
        let mut daily = quiet_days(60, 3);
        for ago in 1..=7 {
            set_day(&mut daily, ago, 0);
        }
        assert!(
            TrafficDrop
                .detect(&with(history(60, daily)), NOW)
                .is_empty()
        );
        let mut young = quiet_days(20, 40);
        for ago in 1..=7 {
            set_day(&mut young, ago, 2);
        }
        assert!(
            TrafficDrop
                .detect(&with(history(20, young)), NOW)
                .is_empty()
        );
    }

    fn post(slug: &str, recent: i64, prior: i64, age_days: i64) -> PostTraffic {
        PostTraffic {
            slug: slug.into(),
            title: format!("Title of {slug}"),
            published_at: NOW - Duration::days(age_days),
            recent,
            prior,
        }
    }

    #[test]
    fn a_fading_post_is_named_only_while_the_site_holds() {
        let mut facts = history(80, quiet_days(60, 20));
        facts.posts = vec![
            post("raft", 12, 80, 200),
            post("young", 1, 90, 30),
            post("steady", 70, 80, 200),
        ];
        let found = PostDecay.detect(&with(facts.clone()), NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].subject.id, "raft");
        // A site that fell as much is not a post problem.
        let mut falling = quiet_days(60, 20);
        for entry in falling
            .iter_mut()
            .filter(|entry| (NOW.date() - entry.day).whole_days() <= 28)
        {
            entry.views = 8;
        }
        facts.daily_views = falling;
        assert!(PostDecay.detect(&with(facts), NOW).is_empty());
    }

    #[test]
    fn a_post_with_few_earlier_views_is_not_called_fading() {
        let mut facts = history(80, quiet_days(60, 20));
        facts.posts = vec![post("quiet", 0, 12, 200)];
        assert!(PostDecay.detect(&with(facts), NOW).is_empty());
    }

    #[test]
    fn a_new_source_needs_a_real_history_and_a_few_readers() {
        let source = |views| NewSource {
            host: "lobste.rs".into(),
            views,
            landing_title: Some("Raft".into()),
        };
        let mut facts = history(60, Vec::new());
        facts.new_sources = vec![source(14)];
        let found = NewReferrer.detect(&with(facts.clone()), NOW);
        assert_eq!(
            found[0].headline,
            "lobste.rs sent 14 readers for the first time"
        );
        facts.new_sources = vec![source(2)];
        assert!(NewReferrer.detect(&with(facts.clone()), NOW).is_empty());
        facts.new_sources = vec![source(14)];
        facts.history_days = 12;
        assert!(NewReferrer.detect(&with(facts), NOW).is_empty());
    }

    fn published(slug: &str, at: OffsetDateTime) -> DocFact {
        DocFact {
            slug: slug.into(),
            title: slug.into(),
            is_post: true,
            status: crate::domain::Status::Published,
            updated_at: at,
            published_at: Some(at),
            words: 800,
            has_cover: true,
            has_summary: true,
            images_without_alt: 0,
            scheduled_at: None,
            notifies: true,
            shape: crate::infra::insights::shape::Shape::default(),
        }
    }

    #[test]
    fn publishing_away_from_the_reading_days_is_pointed_out_once() {
        let mut data = InsightInput::default();
        // Fridays are when posts go out; readers come on Tuesdays and Thursdays.
        data.documents = (0..8)
            .map(|week| {
                published(
                    &format!("p{week}"),
                    datetime!(2026-12-18 09:00 UTC) - Duration::days(7 * week),
                )
            })
            .collect();
        data.analytics.reading_hours = vec![
            HourlyViews {
                weekday: 2,
                hour: 18,
                views: 160,
            },
            HourlyViews {
                weekday: 4,
                hour: 18,
                views: 120,
            },
            HourlyViews {
                weekday: 5,
                hour: 9,
                views: 20,
            },
            HourlyViews {
                weekday: 1,
                hour: 9,
                views: 10,
            },
        ];
        let found = BestSlot.detect(&data, NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(
            found[0].headline,
            "Readers read most on Tuesday and Thursday"
        );
        assert!(found[0].surfaces.contains(&"calendar".to_owned()));
        // Posts that already go out on those days leave nothing to say.
        data.documents = (0..8)
            .map(|week| {
                published(
                    &format!("p{week}"),
                    datetime!(2026-12-15 09:00 UTC) - Duration::days(7 * week),
                )
            })
            .collect();
        assert!(BestSlot.detect(&data, NOW).is_empty());
    }

    #[test]
    fn too_few_views_or_posts_give_no_slot_advice() {
        let mut data = InsightInput::default();
        data.documents = vec![published("a", NOW), published("b", NOW)];
        data.analytics.reading_hours = vec![HourlyViews {
            weekday: 2,
            hour: 18,
            views: 900,
        }];
        assert!(BestSlot.detect(&data, NOW).is_empty());
    }

    fn part(part: i32, views: i64) -> PartTraffic {
        PartTraffic {
            part,
            title: format!("Part {part}"),
            views,
        }
    }

    #[test]
    fn a_series_names_the_first_part_where_readers_halve() {
        let mut facts = AnalyticsFacts::default();
        facts.series = vec![
            SeriesTraffic {
                slug: "raft".into(),
                name: "Raft".into(),
                parts: vec![part(1, 120), part(2, 100), part(3, 31), part(4, 9)],
            },
            SeriesTraffic {
                slug: "small".into(),
                name: "Small".into(),
                parts: vec![part(1, 20), part(2, 2)],
            },
        ];
        let found = SeriesDropOff.detect(&with(facts), NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(
            found[0].headline,
            "Readers drop between part 2 and part 3 of Raft"
        );
    }

    fn depth(
        slug: &str,
        measured: i64,
        quarter: i64,
        half: i64,
        three: i64,
        end: i64,
        reread: Option<&str>,
    ) -> PostDepth {
        PostDepth {
            slug: slug.into(),
            title: format!("Title of {slug}"),
            views: measured,
            depth: DepthCounts {
                measured,
                past_quarter: quarter,
                past_half: half,
                past_three_quarters: three,
                reached_end: end,
                finished: end,
            },
            most_reread_section: reread.map(str::to_owned),
        }
    }

    #[test]
    fn a_steep_loss_between_two_checkpoints_is_named_with_the_reread_section() {
        let mut facts = AnalyticsFacts::default();
        facts.depth = vec![
            depth("leaky", 100, 90, 40, 35, 30, Some("Log compaction")),
            depth("smooth", 100, 80, 65, 50, 40, None),
            depth("thin", 10, 9, 1, 1, 1, None),
        ];
        let found = ScrollDropOff.detect(&with(facts), NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].subject.id, "leaky");
        assert!(found[0].headline.contains("a quarter and half way"));
        assert!(found[0].body.contains("“Log compaction”"));
    }

    #[test]
    fn only_searches_asked_twice_or_more_are_raised_most_asked_first() {
        let mut facts = AnalyticsFacts::default();
        facts.empty_searches = vec![
            EmptySearch {
                query: "paxos".into(),
                asked: 2,
            },
            EmptySearch {
                query: "crdt".into(),
                asked: 5,
            },
            EmptySearch {
                query: "once".into(),
                asked: 1,
            },
        ];
        let found = EmptySearches.detect(&with(facts), NOW);
        let names: Vec<&str> = found.iter().map(|f| f.subject.id.as_str()).collect();
        assert_eq!(names, ["crdt", "paxos"]);
    }

    #[test]
    fn a_dead_address_needs_several_visits_and_offers_the_redirects_page() {
        let mut facts = AnalyticsFacts::default();
        facts.missing_pages = vec![
            MissingPage {
                path: "/writing/old-name".into(),
                views: 12,
                from_host: Some("lobste.rs".into()),
            },
            MissingPage {
                path: "/writing/typo".into(),
                views: 1,
                from_host: None,
            },
        ];
        let found = MissingPages.detect(&with(facts), NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(
            found[0].action.as_ref().unwrap().href,
            "/admin/settings/redirects"
        );
        assert!(found[0].body.contains("lobste.rs"));
    }

    #[test]
    fn every_sentence_uses_only_numbers_and_names_its_facts_contain() {
        let mut daily = quiet_days(60, 20);
        set_day(&mut daily, 3, 212);
        let mut facts = history(60, daily);
        facts.day_hosts = vec![DaySource {
            day: NOW.date() - Duration::days(3),
            name: "lobste.rs".into(),
            views: 150,
        }];
        facts.posts = vec![post("raft", 12, 80, 200)];
        facts.new_sources = vec![NewSource {
            host: "lobste.rs".into(),
            views: 14,
            landing_title: Some("Raft".into()),
        }];
        facts.series = vec![SeriesTraffic {
            slug: "s".into(),
            name: "S".into(),
            parts: vec![part(1, 100), part(2, 20)],
        }];
        facts.depth = vec![depth("leaky", 100, 90, 40, 35, 30, Some("Log compaction"))];
        facts.empty_searches = vec![EmptySearch {
            query: "crdt".into(),
            asked: 5,
        }];
        facts.missing_pages = vec![MissingPage {
            path: "/writing/old".into(),
            views: 12,
            from_host: Some("lobste.rs".into()),
        }];
        let data = with(facts);
        for detector in detectors() {
            for finding in detector.detect(&data, NOW) {
                for text in [&finding.headline, &finding.body] {
                    assert!(
                        agent_insights::verify(text, &finding.facts),
                        "{}: {text}",
                        detector.id()
                    );
                }
            }
        }
    }

    #[test]
    fn day_labels_read_like_the_chart() {
        assert_eq!(day_label(date!(2026 - 12 - 16)), "Wed 16 Dec");
    }
}
