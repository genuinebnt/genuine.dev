//! The Calendar detectors (docs/AGENT-PLAN.md §38): a ghost slot where your rhythm says a post is due and nothing is
//! scheduled, and a scheduled post that lands beside the weekly digest. Both only prepare; nothing is scheduled by them.

use agent_insights::{Action, Ask, Detector, Fact, Finding, Severity, Subject};
use sqlx::PgPool;
use time::format_description::well_known::Rfc3339;
use time::{Duration, OffsetDateTime, UtcOffset};

use super::pack::{DocFact, InsightInput, RHYTHM_MIN_POSTS, median, posts};
use crate::domain::{DigestSettings, Status, best_slots};
use crate::error::AppError;

/// What the calendar detectors read besides the documents.
#[derive(Debug, Clone, Default)]
pub struct CalendarFacts {
    /// When the next digest goes out, when the digest is on.
    pub next_digest: Option<OffsetDateTime>,
}

const CALENDAR: [&str; 2] = ["articles", "calendar"];

/// A post is due this many days before the rhythm says, so the ghost slot is there to plan with.
const DUE_AHEAD_DAYS: f64 = 5.0;
/// Past twice the usual gap the louder publishing-gap check takes over.
const GAP_TAKEOVER_FACTOR: f64 = 2.0;
const GAP_FLOOR_DAYS: f64 = 14.0;
const RHYTHM_WINDOW: usize = 10;
const SCHEDULED_HORIZON_DAYS: i64 = 14;
/// The hour a slot takes while there is too little reading to rank hours by.
const DEFAULT_HOUR: u8 = 9;
/// A draft this long is worth suggesting for a slot.
const SUGGEST_MIN_WORDS: usize = 300;

/// The slot's UTC minute, which is what makes it the same finding from one run to the next.
fn slot_id(at: OffsetDateTime) -> String {
    let at = at.to_offset(UtcOffset::UTC);
    format!("{}T{:02}:{:02}", at.date(), at.hour(), at.minute())
}

/// The calendar opened on the week and day of one moment.
fn show_on_calendar(label: &str, at: OffsetDateTime) -> Action {
    let at = at.to_offset(UtcOffset::UTC).format(&Rfc3339);
    Action {
        label: label.to_owned(),
        href: at.map_or_else(
            |_| "/admin/calendar".to_owned(),
            |at| format!("/admin/calendar?at={at}"),
        ),
    }
}

/// The draft most worth putting in a slot: one with a summary first, then the most recently touched.
fn suggestion(input: &InsightInput) -> Option<&DocFact> {
    let mut drafts: Vec<&DocFact> = posts(input, Status::Draft)
        .filter(|doc| doc.words >= SUGGEST_MIN_WORDS)
        .collect();
    drafts.sort_by_key(|doc| {
        (
            std::cmp::Reverse(doc.has_summary),
            std::cmp::Reverse(doc.updated_at),
        )
    });
    drafts.into_iter().next()
}

/// The rhythm's next post has no slot on the calendar.
pub struct CalendarGap;

impl Detector<InsightInput> for CalendarGap {
    fn id(&self) -> &'static str {
        "calendar_gap"
    }

    fn describes(&self) -> &'static str {
        "Your usual rhythm says a post is due within five days and nothing is scheduled; shown as a ghost slot."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        let mut dates: Vec<OffsetDateTime> = posts(input, Status::Published)
            .filter_map(|doc| doc.published_at)
            .collect();
        dates.sort();
        if dates.len() < RHYTHM_MIN_POSTS {
            return Vec::new();
        }
        let scheduled_soon = input.documents.iter().any(|doc| {
            doc.status == Status::Scheduled
                && doc
                    .scheduled_at
                    .is_some_and(|at| at <= now + Duration::days(SCHEDULED_HORIZON_DAYS))
        });
        if scheduled_soon {
            return Vec::new();
        }
        let gaps: Vec<f64> = dates
            .windows(2)
            .map(|pair| (pair[1] - pair[0]).as_seconds_f64() / 86_400.0)
            .collect();
        let usual = median(&gaps[gaps.len().saturating_sub(RHYTHM_WINDOW)..]);
        let Some(last) = dates.last().copied() else {
            return Vec::new();
        };
        let quiet = (now - last).as_seconds_f64() / 86_400.0;
        if quiet < usual - DUE_AHEAD_DAYS
            || quiet > (GAP_TAKEOVER_FACTOR * usual).max(GAP_FLOOR_DAYS)
        {
            return Vec::new();
        }
        let due = last + Duration::seconds_f64(usual * 86_400.0);
        let (weekday, hour) = best_slots(&input.analytics.reading_hours, 1)
            .first()
            .map_or((input.clock.wall(due).weekday(), DEFAULT_HOUR), |slot| {
                (slot.weekday, slot.hour)
            });
        let at = input
            .clock
            .next_on(due.max(now + Duration::hours(1)), weekday, hour);
        let label = input.clock.when(at);
        let mut facts = vec![
            Fact::new(
                "slot",
                label.clone(),
                "next busiest reading hour after the post is due",
            ),
            Fact::new(
                "usual days between posts",
                usual.round() as u64,
                "median of the last gaps between published posts",
            ),
            Fact::new(
                "days since the last post",
                quiet.floor() as u64,
                "now() - the newest documents.published_at",
            ),
        ];
        let (body, ask) = match suggestion(input) {
            Some(doc) => {
                facts.push(Fact::new(
                    "suggested draft",
                    doc.title.clone(),
                    "documents.title",
                ));
                (
                    format!("“{}” is the draft closest to ready for it.", doc.title),
                    Some(Ask {
                        label: "Prepare the schedule".to_owned(),
                        prompt: format!(
                            "Prepare scheduling “{}” for {label} ({}): check its summary, cover and links, and list what is missing. Do not schedule it.",
                            doc.title,
                            input.clock.zone_name()
                        ),
                    }),
                )
            }
            None => ("No draft is long enough to fill it yet.".to_owned(), None),
        };
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("slot", slot_id(at)),
            severity: Severity::Note,
            facts,
            headline: format!("A post is due around {label}"),
            body,
            action: Some(show_on_calendar("Show the slot", at)),
            ask,
            surfaces: CALENDAR.iter().map(|screen| (*screen).to_owned()).collect(),
            value: 0.5,
            confidence: (gaps.len().min(RHYTHM_WINDOW) as f32 / RHYTHM_WINDOW as f32)
                .clamp(0.4, 0.9),
            valid_until: Some(at),
        }]
    }
}

/// A scheduled post that emails subscribers within hours of the weekly digest.
pub struct EmailClash;

const CLASH_WITHIN_HOURS: i64 = 3;

impl Detector<InsightInput> for EmailClash {
    fn id(&self) -> &'static str {
        "email_clash"
    }

    fn describes(&self) -> &'static str {
        "A scheduled post that emails subscribers within three hours of the digest."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let Some(digest) = input.calendar.next_digest else {
            return Vec::new();
        };
        input
            .documents
            .iter()
            .filter(|doc| doc.is_post && doc.status == Status::Scheduled && doc.notifies)
            .filter_map(|doc| doc.scheduled_at.map(|at| (doc, at)))
            .filter(|(_, at)| (*at - digest).abs() <= Duration::hours(CLASH_WITHIN_HOURS))
            .map(|(doc, at)| Finding {
                detector: self.id().to_owned(),
                subject: Subject::new("post", &doc.slug),
                severity: Severity::Note,
                facts: vec![
                    Fact::new("title", doc.title.clone(), "documents.title"),
                    Fact::new(
                        "post goes out",
                        input.clock.when(at),
                        "the post's scheduled time",
                    ),
                    Fact::new(
                        "digest goes out",
                        input.clock.when(digest),
                        "the weekly digest slot",
                    ),
                ],
                headline: format!("“{}” goes out beside the digest", doc.title),
                body: format!(
                    "Subscribers get the post at {} and the digest at {}; move one by a few hours.",
                    input.clock.when(at),
                    input.clock.when(digest)
                ),
                action: Some(show_on_calendar("Show the post", at)),
                ask: None,
                surfaces: CALENDAR.iter().map(|screen| (*screen).to_owned()).collect(),
                value: 0.45,
                confidence: 0.9,
                valid_until: Some(at),
            })
            .collect()
    }
}

/// The calendar detectors, in the order the settings screen lists them.
pub fn detectors() -> Vec<Box<dyn Detector<InsightInput>>> {
    vec![Box::new(CalendarGap), Box::new(EmailClash)]
}

/// Reads when the next digest goes out, when the digest is on.
pub async fn gather(pool: &PgPool, now: OffsetDateTime) -> Result<CalendarFacts, AppError> {
    let settings: DigestSettings = crate::infra::digest::load_settings(pool).await?;
    Ok(CalendarFacts {
        next_digest: settings.enabled.then(|| settings.cadence.next_slot(now)),
    })
}

#[cfg(test)]
mod tests {
    use time::macros::datetime;

    use super::*;
    use crate::domain::HourlyViews;
    use crate::infra::insights::shape::Shape;

    // A Monday.
    const NOW: OffsetDateTime = datetime!(2026-12-21 10:00 UTC);

    fn doc(slug: &str, status: Status) -> DocFact {
        DocFact {
            slug: slug.into(),
            title: format!("Title of {slug}"),
            is_post: true,
            status,
            updated_at: NOW - Duration::days(2),
            published_at: None,
            scheduled_at: None,
            notifies: true,
            words: 900,
            reading_min: 4,
            cover_lost: false,
            has_summary: true,
            images_without_alt: 0,
            shape: Shape::default(),
        }
    }

    /// Eight weekly posts, the last one `last_days_ago` days ago.
    fn weekly(last_days_ago: i64) -> Vec<DocFact> {
        (0..8)
            .map(|week| {
                let mut post = doc(&format!("w{week}"), Status::Published);
                post.published_at = Some(NOW - Duration::days(last_days_ago + 7 * (7 - week)));
                post
            })
            .collect()
    }

    fn input(documents: Vec<DocFact>) -> InsightInput {
        InsightInput {
            documents,
            ..InsightInput::default()
        }
    }

    #[test]
    fn a_post_due_in_a_few_days_gets_a_ghost_slot_with_the_closest_draft() {
        let mut documents = weekly(4);
        documents.push(doc("raft", Status::Draft));
        let mut data = input(documents);
        data.analytics.reading_hours = vec![
            HourlyViews {
                weekday: 2,
                hour: 18,
                views: 400,
            },
            HourlyViews {
                weekday: 4,
                hour: 9,
                views: 100,
            },
        ];
        let found = CalendarGap.detect(&data, NOW);
        assert_eq!(found.len(), 1);
        // Due on Thursday the 24th, so the busiest hour (Tuesday 18:00) is the one after it, not the Tuesday before.
        assert_eq!(found[0].subject.id, "2026-12-29T18:00");
        assert!(
            found[0]
                .facts
                .iter()
                .any(|fact| fact.name == "suggested draft")
        );
        assert!(found[0].ask.is_some());
    }

    #[test]
    fn nothing_is_drawn_when_a_post_is_scheduled_or_the_rhythm_is_not_due() {
        let mut scheduled = weekly(4);
        let mut next = doc("next", Status::Scheduled);
        next.scheduled_at = Some(NOW + Duration::days(3));
        scheduled.push(next);
        assert!(CalendarGap.detect(&input(scheduled), NOW).is_empty());
        assert!(CalendarGap.detect(&input(weekly(0)), NOW).is_empty());
        // Far past the usual gap, the publishing-gap check speaks instead.
        assert!(CalendarGap.detect(&input(weekly(40)), NOW).is_empty());
    }

    #[test]
    fn a_young_blog_has_no_rhythm_to_draw() {
        assert!(
            CalendarGap
                .detect(&input(weekly(4)[..3].to_vec()), NOW)
                .is_empty()
        );
    }

    #[test]
    fn a_post_beside_the_digest_is_a_clash_only_when_it_emails() {
        let digest = datetime!(2026-12-28 09:00 UTC);
        let mut clash = doc("clash", Status::Scheduled);
        clash.scheduled_at = Some(datetime!(2026-12-28 10:30 UTC));
        let mut quiet = doc("quiet", Status::Scheduled);
        quiet.scheduled_at = Some(datetime!(2026-12-28 10:30 UTC));
        quiet.notifies = false;
        let mut far = doc("far", Status::Scheduled);
        far.scheduled_at = Some(datetime!(2026-12-29 10:30 UTC));
        let mut data = input(vec![clash, quiet, far]);
        data.calendar.next_digest = Some(digest);
        let found = EmailClash.detect(&data, NOW);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].subject.id, "clash");
        data.calendar.next_digest = None;
        assert!(EmailClash.detect(&data, NOW).is_empty());
    }

    #[test]
    fn every_sentence_uses_only_numbers_and_names_its_facts_contain() {
        let mut documents = weekly(4);
        documents.push(doc("raft", Status::Draft));
        let mut clash = doc("clash", Status::Scheduled);
        clash.scheduled_at = Some(datetime!(2026-12-28 10:30 UTC));
        documents.push(clash);
        let mut data = input(documents);
        data.calendar.next_digest = Some(datetime!(2026-12-28 09:00 UTC));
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
}
