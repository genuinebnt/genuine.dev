//! The site's detectors. Each reads one prepared [`InsightInput`] and writes its sentence from a fixed template, so
//! every insight works with the assistant switched off; a model may only reword it afterwards ([`super::phrase`]).

use agent_insights::{Action, Detector, Fact, Finding, Severity, Subject};
use time::OffsetDateTime;

use super::analytics::{self, AnalyticsFacts};
use super::assistant::{self, AssistantFacts};
use super::calendar::{self, CalendarFacts};
use super::community::{self, CommunityFacts};
use super::contradictions::{self, ClaimFacts};
use super::graph::{self, LinkFacts};
use super::highlights;
use super::operations::{self, OperationsFacts};
use super::owner_clock::OwnerClock;
use super::shape::Shape;
use super::speed::{self, SpeedFacts};
use super::usage::{self, UsageFacts};
use crate::domain::Status;

/// A post or page reduced to what the detectors ask about it.
#[derive(Debug, Clone)]
pub struct DocFact {
    pub slug: String,
    pub title: String,
    pub is_post: bool,
    pub status: Status,
    pub updated_at: OffsetDateTime,
    pub published_at: Option<OffsetDateTime>,
    pub words: usize,
    /// How long it takes to read, as its page says: the words of its prose, where `words` counts code and drawings too.
    pub reading_min: i32,
    /// Its cover picture is gone from the server; a post that never had one draws its own cover.
    pub cover_lost: bool,
    pub has_summary: bool,
    pub images_without_alt: usize,
    /// When a scheduled post goes out.
    pub scheduled_at: Option<OffsetDateTime>,
    /// Whether going live emails subscribers.
    pub notifies: bool,
    pub shape: Shape,
}

/// Everything the detectors read, gathered once per run so each stays a pure function.
#[derive(Debug, Clone, Default)]
pub struct InsightInput {
    pub documents: Vec<DocFact>,
    /// Published posts no other published page links to.
    pub orphans: Vec<String>,
    /// The newest backup that finished well, and whether any run was ever recorded.
    pub last_good_backup: Option<OffsetDateTime>,
    pub backup_runs: usize,
    pub ai_spent_usd: f64,
    /// Zero when no cap is set.
    pub ai_cap_usd: f64,
    pub analytics: AnalyticsFacts,
    pub links: LinkFacts,
    pub operations: OperationsFacts,
    pub community: CommunityFacts,
    pub assistant: AssistantFacts,
    pub calendar: CalendarFacts,
    pub claims: ClaimFacts,
    pub usage: UsageFacts,
    pub speed: SpeedFacts,
    /// The zone and styles every time in a finding is worked out and written in.
    pub clock: OwnerClock,
}

/// Published posts needed before a publishing rhythm means anything.
pub const RHYTHM_MIN_POSTS: usize = 5;

/// Which screens may show a detector's findings. Articles shows everything; the Library card is the writing
/// worklist; the admin home strip is operations and site health, so the two never repeat each other.
pub(super) fn on(screens: &[&str]) -> Vec<String> {
    screens.iter().map(|screen| (*screen).to_owned()).collect()
}

const WRITING: [&str; 2] = ["articles", "library"];
const HEALTH: [&str; 3] = ["articles", "home", "settings"];
/// Reader numbers: the Articles panel and the chip on the Analytics chart.
pub const ANALYTICS: [&str; 2] = ["articles", "analytics"];

/// "today", "yesterday" or "3 days ago": the digit appears only when it is one of the facts.
pub(super) fn edited_ago(days: i64) -> String {
    match days {
        0 => "today".to_owned(),
        1 => "yesterday".to_owned(),
        days => format!("{days} days ago"),
    }
}

pub(super) fn days_between(earlier: OffsetDateTime, later: OffsetDateTime) -> i64 {
    (later - earlier).whole_days().max(0)
}

pub(super) fn posts(input: &InsightInput, status: Status) -> impl Iterator<Item = &DocFact> {
    input
        .documents
        .iter()
        .filter(move |doc| doc.is_post && doc.status == status)
}

/// The post published last, which a card about several posts names so the owner knows where to start.
fn newest<'a>(posts: &[&'a DocFact]) -> Option<&'a DocFact> {
    posts.iter().copied().max_by_key(|doc| doc.published_at)
}

/// "1 of 41 published posts has no …": the headline of a card that counts posts lacking something.
fn posts_without(missing: usize, published: usize, what: &str) -> String {
    let verb = if missing == 1 { "has" } else { "have" };
    format!("{missing} of {published} published posts {verb} no {what}")
}

/// Names the post to start with: the only one, or the newest of several.
fn start_with(missing: usize, first: &DocFact) -> String {
    let which = if missing == 1 {
        "It is"
    } else {
        "The newest is"
    };
    format!("{which} “{}”.", first.title)
}

pub(super) fn open_post(slug: &str) -> Action {
    Action {
        label: "Open".to_owned(),
        href: format!("/admin/edit/{slug}"),
    }
}

/// The detectors in the order the settings screen lists them.
pub fn detectors() -> Vec<Box<dyn Detector<InsightInput>>> {
    let mut all: Vec<Box<dyn Detector<InsightInput>>> = vec![
        Box::new(StaleDraft),
        Box::new(ReadyToSchedule),
        Box::new(MissingSummary),
        Box::new(MissingCover),
        Box::new(MissingAltText),
        Box::new(OrphanPost),
        Box::new(PublishingGap),
        Box::new(BackupAge),
        Box::new(AiSpend),
    ];
    all.extend(analytics::detectors());
    all.extend(graph::detectors());
    all.extend(operations::detectors());
    all.extend(community::detectors());
    all.extend(assistant::detectors());
    all.extend(calendar::detectors());
    all.extend(contradictions::detectors());
    all.extend(usage::detectors());
    all.extend(speed::detectors());
    all.extend(highlights::detectors());
    all
}

/// A draft with real writing in it that has not been touched for weeks.
pub struct StaleDraft;

const STALE_AFTER_DAYS: i64 = 28;
const STALE_URGENT_DAYS: i64 = 56;
/// Below this a draft is a title and a thought, not something to finish.
const STALE_MIN_WORDS: usize = 150;

impl Detector<InsightInput> for StaleDraft {
    fn id(&self) -> &'static str {
        "stale_draft"
    }

    fn describes(&self) -> &'static str {
        "A draft with real writing in it that nobody has opened for four weeks."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        posts(input, Status::Draft)
            .filter(|doc| doc.words >= STALE_MIN_WORDS)
            .filter_map(|doc| {
                let days = days_between(doc.updated_at, now);
                (days >= STALE_AFTER_DAYS).then(|| Finding {
                    detector: self.id().to_owned(),
                    subject: Subject::new("post", &doc.slug),
                    severity: if days >= STALE_URGENT_DAYS { Severity::Warn } else { Severity::Note },
                    facts: vec![
                        Fact::new("title", doc.title.clone(), "documents.title"),
                        Fact::new("days since last edit", days, "now() - documents.updated_at"),
                        Fact::new("words written", doc.words as u64, "words in documents.body_markdown"),
                    ],
                    headline: format!("“{}” has sat untouched for {days} days", doc.title),
                    body: format!("It has {} words already; finishing it is cheaper than starting something new.", doc.words),
                    action: Some(open_post(&doc.slug)),
                    surfaces: on(&WRITING),
                    value: (days as f32 / 90.0).clamp(0.3, 0.9),
                    confidence: 0.9,
                    valid_until: None,
                    ask: None,
                })
            })
            .collect()
    }
}

/// A recent draft long enough and finished enough (it has a summary) that scheduling it is the next step.
pub struct ReadyToSchedule;

const READY_WITHIN_DAYS: i64 = 14;
const READY_MIN_WORDS: usize = 600;

impl Detector<InsightInput> for ReadyToSchedule {
    fn id(&self) -> &'static str {
        "ready_draft"
    }

    fn describes(&self) -> &'static str {
        "A recent draft with a summary, long enough to publish."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        posts(input, Status::Draft)
            .filter(|doc| doc.has_summary && doc.words >= READY_MIN_WORDS)
            .filter_map(|doc| {
                let days = days_between(doc.updated_at, now);
                (days <= READY_WITHIN_DAYS).then(|| Finding {
                    detector: self.id().to_owned(),
                    subject: Subject::new("post", &doc.slug),
                    severity: Severity::Note,
                    facts: vec![
                        Fact::new("title", doc.title.clone(), "documents.title"),
                        Fact::new(
                            "words written",
                            doc.words as u64,
                            "words in documents.body_markdown",
                        ),
                        Fact::new("days since last edit", days, "now() - documents.updated_at"),
                    ],
                    headline: format!("“{}” looks ready to schedule", doc.title),
                    body: format!(
                        "{} words and a summary, last edited {}.",
                        doc.words,
                        edited_ago(days)
                    ),
                    action: Some(open_post(&doc.slug)),
                    surfaces: on(&WRITING),
                    value: 0.7,
                    confidence: 0.8,
                    valid_until: None,
                    ask: None,
                })
            })
            .collect()
    }
}

/// Published posts with no summary: search results and previews fall back to a cut of the body.
pub struct MissingSummary;

impl Detector<InsightInput> for MissingSummary {
    fn id(&self) -> &'static str {
        "missing_summary"
    }

    fn describes(&self) -> &'static str {
        "Published posts that have no summary for cards, search and link previews."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let published: Vec<&DocFact> = posts(input, Status::Published).collect();
        let bare: Vec<&DocFact> = published
            .iter()
            .copied()
            .filter(|doc| !doc.has_summary)
            .collect();
        let missing = bare.len();
        let Some(first) = newest(&bare) else {
            return Vec::new();
        };
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "summaries"),
            severity: Severity::Note,
            facts: vec![
                Fact::new(
                    "posts without a summary",
                    missing as u64,
                    "published posts where summary is empty",
                ),
                Fact::new("published posts", published.len() as u64, "published posts"),
                Fact::new("newest of them", first.title.clone(), "documents.title"),
            ],
            headline: posts_without(missing, published.len(), "summary"),
            body: format!(
                "Cards, search results and link previews show a cut of the body instead. {}",
                start_with(missing, first)
            ),
            action: Some(Action {
                label: "Open the post".to_owned(),
                ..open_post(&first.slug)
            }),
            surfaces: on(&WRITING),
            value: (missing as f32 / published.len() as f32).clamp(0.2, 0.7),
            confidence: 1.0,
            valid_until: None,
            ask: None,
        }]
    }
}

/// Published posts whose cover a reader does not see. A post with no picture of its own draws a cover, so that is not one.
pub struct MissingCover;

impl Detector<InsightInput> for MissingCover {
    fn id(&self) -> &'static str {
        "missing_cover"
    }

    fn describes(&self) -> &'static str {
        "Published posts whose cover picture is gone, so readers see no cover. Covers the site draws itself are fine."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let published = posts(input, Status::Published).count();
        let bare: Vec<&DocFact> = posts(input, Status::Published)
            .filter(|doc| doc.cover_lost)
            .collect();
        let Some(first) = newest(&bare) else {
            return Vec::new();
        };
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "covers"),
            severity: Severity::Note,
            facts: vec![
                Fact::new(
                    "posts whose cover is gone",
                    bare.len() as u64,
                    "published posts whose cover_image is not in the uploads folder",
                ),
                Fact::new("published posts", published as u64, "published posts"),
                Fact::new("newest of them", first.title.clone(), "documents.title"),
            ],
            headline: posts_without(bare.len(), published, "cover"),
            body: format!(
                "The picture is gone from the server, so readers see a broken image. {}",
                start_with(bare.len(), first)
            ),
            action: Some(Action {
                label: "Open site health".to_owned(),
                href: "/admin/health?open=no_cover".to_owned(),
            }),
            surfaces: on(&WRITING),
            value: 0.6,
            confidence: 1.0,
            valid_until: None,
            ask: None,
        }]
    }
}

/// Images in published posts without alt text.
pub struct MissingAltText;

impl Detector<InsightInput> for MissingAltText {
    fn id(&self) -> &'static str {
        "missing_alt"
    }

    fn describes(&self) -> &'static str {
        "Images in published posts that have no alt text for screen readers."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let affected: Vec<&DocFact> = posts(input, Status::Published)
            .filter(|doc| doc.images_without_alt > 0)
            .collect();
        let images: usize = affected.iter().map(|doc| doc.images_without_alt).sum();
        if images == 0 {
            return Vec::new();
        }
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "alt-text"),
            severity: Severity::Warn,
            facts: vec![
                Fact::new(
                    "images without alt text",
                    images as u64,
                    "img tags with an empty or missing alt in published posts",
                ),
                Fact::new(
                    "posts affected",
                    affected.len() as u64,
                    "published posts with at least one such image",
                ),
            ],
            headline: format!(
                "{images} images across {} posts have no alt text",
                affected.len()
            ),
            body: "Screen readers skip them, and search engines cannot tell what they show."
                .to_owned(),
            action: Some(Action {
                label: "Open site health".to_owned(),
                href: "/admin/health?open=missing_alt".to_owned(),
            }),
            surfaces: on(&HEALTH),
            value: 0.6,
            confidence: 1.0,
            valid_until: None,
            ask: None,
        }]
    }
}

/// Published posts nothing else on the site links to.
pub struct OrphanPost;

impl Detector<InsightInput> for OrphanPost {
    fn id(&self) -> &'static str {
        "orphan_post"
    }

    fn describes(&self) -> &'static str {
        "Published posts that no other published page links to."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let count = input.orphans.len();
        let published = posts(input, Status::Published).count();
        // With only a few posts "nobody links here" is the normal state of a young site.
        if count == 0 || published < RHYTHM_MIN_POSTS {
            return Vec::new();
        }
        let Some(first) = input.orphans.first() else {
            return Vec::new();
        };
        let first_title = input
            .documents
            .iter()
            .find(|doc| &doc.slug == first)
            .map_or(first.as_str(), |doc| doc.title.as_str());
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "orphans"),
            severity: Severity::Note,
            facts: vec![
                Fact::new(
                    "posts nothing links to",
                    count as u64,
                    "published posts with no inbound link from another published page",
                ),
                Fact::new("newest of them", first_title.to_owned(), "documents.title"),
            ],
            headline: format!("{count} published posts have no link pointing at them"),
            body: format!(
                "The newest is “{first_title}”; a link from a related post puts it back in the reading paths."
            ),
            action: Some(Action {
                label: "Open site health".to_owned(),
                href: "/admin/health?open=no_backlinks".to_owned(),
            }),
            surfaces: on(&WRITING),
            value: (count as f32 / published as f32).clamp(0.2, 0.6),
            confidence: 0.9,
            valid_until: None,
            ask: None,
        }]
    }
}

/// The blog has gone quiet for much longer than its own rhythm, with nothing scheduled.
pub struct PublishingGap;

/// The most recent gaps that set the rhythm.
const RHYTHM_WINDOW: usize = 10;
/// Whatever the rhythm, a fortnight is never a gap worth pointing out.
const GAP_FLOOR_DAYS: f64 = 14.0;

impl Detector<InsightInput> for PublishingGap {
    fn id(&self) -> &'static str {
        "publishing_gap"
    }

    fn describes(&self) -> &'static str {
        "No post for much longer than your usual rhythm, with nothing scheduled."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        let mut dates: Vec<OffsetDateTime> = posts(input, Status::Published)
            .filter_map(|doc| doc.published_at)
            .collect();
        dates.sort();
        if dates.len() < RHYTHM_MIN_POSTS || posts(input, Status::Scheduled).next().is_some() {
            return Vec::new();
        }
        let gaps: Vec<f64> = dates
            .windows(2)
            .map(|pair| (pair[1] - pair[0]).as_seconds_f64() / 86_400.0)
            .collect();
        let recent = &gaps[gaps.len().saturating_sub(RHYTHM_WINDOW)..];
        let median = median(recent);
        let Some(last) = dates.last() else {
            return Vec::new();
        };
        let quiet = (now - *last).as_seconds_f64() / 86_400.0;
        if quiet <= (2.0 * median).max(GAP_FLOOR_DAYS) {
            return Vec::new();
        }
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "rhythm"),
            severity: Severity::Note,
            facts: vec![
                Fact::new(
                    "days since the last post",
                    quiet.floor() as u64,
                    "now() - the newest published_at",
                ),
                Fact::new(
                    "usual days between posts",
                    median.round() as u64,
                    "median of the last gaps between published posts",
                ),
                Fact::new(
                    "gaps measured",
                    recent.len() as u64,
                    "published posts, in pairs",
                ),
            ],
            headline: format!("It has been {} days since your last post", quiet.floor()),
            body: format!(
                "You usually publish about every {} days, and nothing is scheduled.",
                median.round()
            ),
            action: Some(Action {
                label: "Start a draft".to_owned(),
                href: "/admin/new".to_owned(),
            }),
            surfaces: on(&WRITING),
            value: 0.55,
            // A rhythm drawn from four gaps is a guess; ten is a habit.
            confidence: (recent.len() as f32 / RHYTHM_WINDOW as f32).clamp(0.4, 1.0),
            valid_until: None,
            ask: None,
        }]
    }
}

pub(super) fn median(values: &[f64]) -> f64 {
    let mut sorted = values.to_vec();
    sorted.sort_by(f64::total_cmp);
    match sorted.len() {
        0 => 0.0,
        len if len % 2 == 1 => sorted[len / 2],
        len => (sorted[len / 2 - 1] + sorted[len / 2]) / 2.0,
    }
}

/// The newest good backup is old, or there has never been one.
pub struct BackupAge;

const BACKUP_WARN_DAYS: i64 = 2;
const BACKUP_ACT_DAYS: i64 = 7;

impl Detector<InsightInput> for BackupAge {
    fn id(&self) -> &'static str {
        "backup_age"
    }

    fn describes(&self) -> &'static str {
        "The newest good backup is more than two days old, or none exists."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        let action = Some(Action {
            label: "Open backups".to_owned(),
            href: "/admin/analytics/server#backups".to_owned(),
        });
        let Some(last) = input.last_good_backup else {
            return vec![Finding {
                detector: self.id().to_owned(),
                subject: Subject::new("site", "backup"),
                severity: Severity::Warn,
                facts: vec![Fact::new(
                    "backup runs recorded",
                    input.backup_runs as u64,
                    "backup_runs",
                )],
                headline: "No database backup has been recorded".to_owned(),
                body: if input.backup_runs == 0 {
                    "The server has not reported one; it needs the nightly job and OPS_TOKEN set."
                } else {
                    "Every backup the server reported has failed."
                }
                .to_owned(),
                action,
                surfaces: on(&HEALTH),
                value: 0.9,
                confidence: 1.0,
                valid_until: None,
                ask: None,
            }];
        };
        let days = days_between(last, now);
        if days <= BACKUP_WARN_DAYS {
            return Vec::new();
        }
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "backup"),
            severity: if days > BACKUP_ACT_DAYS {
                Severity::Act
            } else {
                Severity::Warn
            },
            facts: vec![Fact::new(
                "days since the last good backup",
                days,
                "now() - the newest backup_runs.finished_at where ok",
            )],
            headline: format!("The last good database backup is {days} days old"),
            body: "Everything written since then would be lost if the server failed today."
                .to_owned(),
            action,
            surfaces: on(&HEALTH),
            value: 0.9,
            confidence: 1.0,
            valid_until: None,
            ask: None,
        }]
    }
}

/// This month's AI spend is heading past the cap in Settings → AI.
pub struct AiSpend;

const SPEND_WARN_SHARE: f64 = 0.8;
/// Under a quarter of the cap a forecast is noise.
const SPEND_FORECAST_MIN_SHARE: f64 = 0.25;

fn dollars(amount: f64) -> String {
    format!("{amount:.2}")
}

impl Detector<InsightInput> for AiSpend {
    fn id(&self) -> &'static str {
        "ai_spend"
    }

    fn describes(&self) -> &'static str {
        "This month's AI spend is close to, or on course to pass, the monthly cap."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        let (spent, cap) = (input.ai_spent_usd, input.ai_cap_usd);
        if cap <= 0.0 || spent <= 0.0 {
            return Vec::new();
        }
        let day = f64::from(now.day());
        let month_days = f64::from(now.month().length(now.year()));
        let forecast = spent / day * month_days;
        let share = spent / cap;
        let (severity, headline, body) = if share >= 1.0 {
            (
                Severity::Act,
                format!(
                    "AI is paused: ${} spent of the ${} cap",
                    dollars(spent),
                    dollars(cap)
                ),
                "Raise the cap in Settings → AI, or it resumes next month.".to_owned(),
            )
        } else if share >= SPEND_WARN_SHARE {
            (
                Severity::Warn,
                format!(
                    "${} of the ${} AI cap is spent",
                    dollars(spent),
                    dollars(cap)
                ),
                "At this pace the cap is reached before the month ends.".to_owned(),
            )
        } else if share >= SPEND_FORECAST_MIN_SHARE && forecast >= cap {
            (
                Severity::Note,
                format!(
                    "AI spend is on course for ${} against a ${} cap",
                    dollars(forecast),
                    dollars(cap)
                ),
                format!("${} is spent so far this month.", dollars(spent)),
            )
        } else {
            return Vec::new();
        };
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("site", "ai-spend"),
            severity,
            facts: vec![
                Fact::new(
                    "spent this month (USD)",
                    dollars(spent),
                    "sum of ai_calls.cost_usd since the first of the month",
                ),
                Fact::new("monthly cap (USD)", dollars(cap), "Settings → AI"),
                Fact::new(
                    "forecast for the month (USD)",
                    dollars(forecast),
                    "spent so far ÷ days elapsed × days in the month",
                ),
            ],
            headline,
            body,
            action: Some(Action {
                label: "Open AI settings".to_owned(),
                href: "/admin/settings/ai".to_owned(),
            }),
            surfaces: on(&["articles", "home", "settings", "ai"]),
            value: 0.8,
            confidence: if now.day() < 5 { 0.6 } else { 0.9 },
            valid_until: None,
            ask: None,
        }]
    }
}

#[cfg(test)]
pub(super) mod tests {
    use time::Duration;
    use time::macros::datetime;

    use super::*;

    pub const NOW: OffsetDateTime = datetime!(2026-12-21 10:00 UTC);

    pub fn doc(slug: &str, status: Status) -> DocFact {
        DocFact {
            slug: slug.to_owned(),
            title: format!("Title of {slug}"),
            is_post: true,
            status,
            updated_at: NOW,
            published_at: (status == Status::Published).then_some(NOW),
            words: 800,
            reading_min: 4,
            cover_lost: false,
            has_summary: true,
            images_without_alt: 0,
            scheduled_at: None,
            notifies: true,
            shape: Shape::default(),
        }
    }

    pub fn input(documents: Vec<DocFact>) -> InsightInput {
        InsightInput {
            documents,
            orphans: Vec::new(),
            last_good_backup: Some(NOW),
            backup_runs: 3,
            ai_spent_usd: 0.0,
            ai_cap_usd: 5.0,
            ..InsightInput::default()
        }
    }

    #[test]
    fn a_long_untouched_draft_is_raised_with_its_days() {
        let mut stale = doc("raft", Status::Draft);
        stale.updated_at = NOW - Duration::days(41);
        let found = StaleDraft.detect(&input(vec![stale]), NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].severity, Severity::Note);
        assert!(found[0].headline.contains("41 days"));
    }

    #[test]
    fn a_recent_long_draft_with_a_summary_is_ready_and_an_old_one_is_not() {
        let mut ready = doc("ready", Status::Draft);
        ready.updated_at = NOW - Duration::days(2);
        let mut old = doc("old", Status::Draft);
        old.updated_at = NOW - Duration::days(30);
        let mut bare = doc("bare", Status::Draft);
        bare.has_summary = false;
        let found = ReadyToSchedule.detect(&input(vec![ready, old, bare]), NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].subject.id, "ready");
        assert!(found[0].surfaces.contains(&"library".to_owned()));
    }

    #[test]
    fn a_stub_draft_or_a_recent_one_is_left_alone() {
        let mut stub = doc("stub", Status::Draft);
        stub.updated_at = NOW - Duration::days(90);
        stub.words = 20;
        let mut recent = doc("recent", Status::Draft);
        recent.updated_at = NOW - Duration::days(3);
        assert!(
            StaleDraft
                .detect(&input(vec![stub, recent]), NOW)
                .is_empty()
        );
    }

    #[test]
    fn a_cover_counts_as_missing_only_when_a_published_posts_picture_is_gone() {
        let drawn = doc("drawn", Status::Published);
        assert!(
            MissingCover
                .detect(&input(vec![drawn.clone()]), NOW)
                .is_empty()
        );

        let mut gone = doc("gone", Status::Published);
        gone.cover_lost = true;
        let mut draft = doc("draft", Status::Draft);
        draft.cover_lost = true;
        let found = MissingCover.detect(&input(vec![gone, drawn, draft]), NOW);
        assert_eq!(found[0].headline, "1 of 2 published posts has no cover");
        assert!(found[0].body.ends_with("It is “Title of gone”."));
    }

    #[test]
    fn missing_summaries_open_the_newest_post_without_one() {
        let bare = |slug: &str, days: i64| {
            let mut post = doc(slug, Status::Published);
            post.has_summary = false;
            post.published_at = Some(NOW - Duration::days(days));
            post
        };
        let found = MissingSummary.detect(
            &input(vec![
                bare("old", 9),
                bare("new", 2),
                doc("ok", Status::Published),
            ]),
            NOW,
        );
        assert_eq!(found[0].headline, "2 of 3 published posts have no summary");
        assert_eq!(
            found[0].action.as_ref().map(|action| action.href.as_str()),
            Some("/admin/edit/new")
        );
    }

    #[test]
    fn a_young_site_has_no_publishing_rhythm_to_break() {
        let mut posts = Vec::new();
        for day in [60, 50, 40] {
            let mut post = doc(&format!("p{day}"), Status::Published);
            post.published_at = Some(NOW - Duration::days(day));
            posts.push(post);
        }
        assert!(PublishingGap.detect(&input(posts), NOW).is_empty());
    }

    #[test]
    fn a_silence_far_past_the_usual_gap_is_raised_unless_something_is_scheduled() {
        let weekly = |extra: Vec<DocFact>| {
            let mut posts = extra;
            for week in 0..8 {
                let mut post = doc(&format!("w{week}"), Status::Published);
                post.published_at = Some(NOW - Duration::days(60 + 7 * (8 - week)));
                posts.push(post);
            }
            posts
        };
        let found = PublishingGap.detect(&input(weekly(Vec::new())), NOW);
        assert_eq!(found.len(), 1);
        assert!(found[0].headline.contains("days since your last post"));
        assert!(
            PublishingGap
                .detect(&input(weekly(vec![doc("next", Status::Scheduled)])), NOW)
                .is_empty()
        );
    }

    #[test]
    fn a_backup_is_a_warning_after_two_days_and_urgent_after_a_week() {
        let mut data = input(Vec::new());
        data.last_good_backup = Some(NOW - Duration::days(1));
        assert!(BackupAge.detect(&data, NOW).is_empty());
        data.last_good_backup = Some(NOW - Duration::days(4));
        assert_eq!(BackupAge.detect(&data, NOW)[0].severity, Severity::Warn);
        data.last_good_backup = Some(NOW - Duration::days(9));
        assert_eq!(BackupAge.detect(&data, NOW)[0].severity, Severity::Act);
        data.last_good_backup = None;
        assert_eq!(
            BackupAge.detect(&data, NOW)[0].headline,
            "No database backup has been recorded"
        );
    }

    #[test]
    fn spend_is_quiet_until_it_nears_the_cap() {
        let mut data = input(Vec::new());
        data.ai_spent_usd = 0.4;
        assert!(AiSpend.detect(&data, NOW).is_empty());
        data.ai_spent_usd = 4.2;
        assert_eq!(AiSpend.detect(&data, NOW)[0].severity, Severity::Warn);
        data.ai_spent_usd = 5.0;
        assert_eq!(AiSpend.detect(&data, NOW)[0].severity, Severity::Act);
        data.ai_cap_usd = 0.0;
        assert!(AiSpend.detect(&data, NOW).is_empty());
    }

    #[test]
    fn every_detector_sentence_uses_only_its_own_facts() {
        let mut stale = doc("raft", Status::Draft);
        stale.updated_at = NOW - Duration::days(41);
        let mut bare = doc("bare", Status::Published);
        bare.cover_lost = true;
        bare.has_summary = false;
        bare.images_without_alt = 2;
        let mut data = input(vec![stale, bare]);
        data.last_good_backup = Some(NOW - Duration::days(9));
        data.ai_spent_usd = 4.2;
        for detector in detectors() {
            for finding in detector.detect(&data, NOW) {
                let text = format!("{} {}", finding.headline, finding.body);
                assert!(
                    agent_insights::verify(&text, &finding.facts),
                    "{}: {text}",
                    finding.detector
                );
            }
        }
    }
}
