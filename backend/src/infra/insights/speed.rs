//! The detectors about how fast pages open (docs/redesign/SpeedPage.html, "Worth doing"): the distance is most of the wait, a page
//! asks for things one after another, and today is slow because of the network or because of the server.
//!
//! "Slow" is always against the same kind of visit: a trip against that country's, the server's work against that page's.
//! Otherwise a day with more readers from far away would read as a slow network.

use std::collections::HashMap;

use agent_insights::{Action, Detector, Fact, Finding, Severity, Subject};
use sqlx::PgPool;
use time::{Duration, OffsetDateTime};

use super::pack::InsightInput;
use crate::domain::page_speed::{PageKind, percentile};
use crate::error::AppError;
use crate::infra::page_speed::{self, Visit};

const PAGE: &str = "/admin/analytics/speed";

fn screens() -> Vec<String> {
    vec!["speed".to_owned(), "home".to_owned()]
}

/// What the owner's own moves from page to page are made of, at p50 of the last week.
#[derive(Debug, Clone, PartialEq)]
pub struct OwnMoves {
    pub visits: usize,
    pub network_ms: i64,
    pub server_ms: i64,
    pub total_ms: i64,
}

/// The page whose visits wait for most requests in a row.
#[derive(Debug, Clone, PartialEq)]
pub struct InARow {
    pub page: PageKind,
    pub visits: usize,
    pub trips: i64,
}

/// A stretch of slow visits that goes on until the newest one.
#[derive(Debug, Clone, PartialEq)]
pub struct SlowStretch {
    pub since: OffsetDateTime,
    pub visits: usize,
    pub now_ms: i64,
    pub usual_ms: i64,
}

#[derive(Debug, Clone, Default)]
pub struct SpeedFacts {
    pub own_moves: Option<OwnMoves>,
    pub in_a_row: Option<InARow>,
    pub slow_network: Option<SlowStretch>,
    pub slow_server: Option<SlowStretch>,
    /// Whether most of what the server took too long for was the database.
    pub database_is_slow: bool,
    /// The last deploy that went live.
    pub deployed_at: Option<OffsetDateTime>,
}

/// Fewer visits than this say little about a week.
const WEEK_MIN_VISITS: usize = 20;
/// What a page asks for is the same at every visit, so a few are enough.
const PAGE_MIN_VISITS: usize = 5;

fn middle(values: impl Iterator<Item = f32>) -> Option<f32> {
    percentile(values.collect(), 0.5)
}

fn whole(ms: f32) -> i64 {
    ms.round() as i64
}

fn own_moves(week: &[&Visit]) -> Option<OwnMoves> {
    let moves: Vec<&&Visit> = week
        .iter()
        .filter(|visit| visit.by_owner && !visit.first)
        .collect();
    let of = |value: fn(&Visit) -> f32| middle(moves.iter().map(|visit| value(visit))).map(whole);
    Some(OwnMoves {
        visits: moves.len(),
        network_ms: of(|visit| visit.parts.network)?,
        server_ms: of(|visit| visit.parts.server + visit.parts.database)?,
        total_ms: of(|visit| visit.parts.total())?,
    })
}

fn in_a_row(week: &[&Visit]) -> Option<InARow> {
    let mut by_page: HashMap<&'static str, (PageKind, Vec<f32>)> = HashMap::new();
    for visit in week.iter().filter(|visit| !visit.first) {
        let page = PageKind::of(&visit.path);
        let (_, trips) = by_page
            .entry(page.key)
            .or_insert_with(|| (page, Vec::new()));
        trips.push(f32::from(visit.trips));
    }
    by_page
        .into_values()
        .filter(|(_, trips)| trips.len() >= PAGE_MIN_VISITS)
        .filter_map(|(page, trips)| {
            Some(InARow {
                page,
                visits: trips.len(),
                trips: whole(percentile(trips, 0.5)?),
            })
        })
        .max_by_key(|row| (row.trips, row.visits, row.page.key))
}

/// What a stretch is judged against has at least this many visits.
const USUAL_MIN_VISITS: usize = 5;
/// This much slower than usual is slow, and by at least this much: twice 3 ms bothers nobody.
const SLOW_TIMES: f32 = 2.0;
const SLOW_BY_MS: f32 = 100.0;
/// A stretch is over once this many visits in a row were as usual; one slow visit among good ones is not a stretch.
const ENDS_AFTER: usize = 3;
const STRETCH_MIN_VISITS: usize = 8;

/// The newest visits, as far back as they stayed slow against the usual of their own kind. `visits` come newest first.
fn slow_stretch<'a>(
    visits: &'a [Visit],
    now: OffsetDateTime,
    kind_and_ms: impl Fn(&'a Visit) -> Option<(&'a str, f32)>,
) -> Option<SlowStretch> {
    let today = now - Duration::DAY;
    let mut earlier: HashMap<&str, Vec<f32>> = HashMap::new();
    for visit in visits.iter().filter(|visit| visit.at < today) {
        if let Some((kind, ms)) = kind_and_ms(visit) {
            earlier.entry(kind).or_default().push(ms);
        }
    }
    let usual: HashMap<&str, f32> = earlier
        .into_iter()
        .filter(|(_, values)| values.len() >= USUAL_MIN_VISITS)
        .filter_map(|(kind, values)| Some((kind, percentile(values, 0.5)?)))
        .collect();

    let mut slow: Vec<(OffsetDateTime, f32, f32)> = Vec::new();
    let mut as_usual = 0;
    for visit in visits.iter().take_while(|visit| visit.at >= today) {
        let Some((ms, usual_ms)) =
            kind_and_ms(visit).and_then(|(kind, ms)| Some((ms, *usual.get(kind)?)))
        else {
            continue;
        };
        if ms >= usual_ms * SLOW_TIMES && ms - usual_ms >= SLOW_BY_MS {
            slow.push((visit.at, ms, usual_ms));
            as_usual = 0;
        } else {
            as_usual += 1;
            if as_usual == ENDS_AFTER {
                break;
            }
        }
    }
    if slow.len() < STRETCH_MIN_VISITS {
        return None;
    }
    Some(SlowStretch {
        since: slow.last()?.0,
        visits: slow.len(),
        now_ms: whole(middle(slow.iter().map(|(_, ms, _)| *ms))?),
        usual_ms: whole(middle(slow.iter().map(|(_, _, usual_ms)| *usual_ms))?),
    })
}

fn facts(visits: &[Visit], now: OffsetDateTime) -> SpeedFacts {
    let week: Vec<&Visit> = visits
        .iter()
        .filter(|visit| visit.at >= now - Duration::WEEK)
        .collect();
    let slow_server = slow_stretch(visits, now, |visit| {
        Some((
            PageKind::of(&visit.path).key,
            visit.parts.server + visit.parts.database,
        ))
    });
    let database_is_slow = slow_server.as_ref().is_some_and(|stretch| {
        let slow = visits.iter().filter(|visit| visit.at >= stretch.since);
        let share = middle(slow.map(|visit| {
            visit.parts.database / (visit.parts.server + visit.parts.database).max(1.0)
        }));
        share.is_some_and(|share| share > 0.5)
    });
    SpeedFacts {
        own_moves: own_moves(&week),
        in_a_row: in_a_row(&week),
        slow_network: slow_stretch(visits, now, |visit| {
            Some((visit.country.as_deref()?, visit.trip_ms?))
        }),
        slow_server,
        database_is_slow,
        deployed_at: None,
    }
}

pub async fn gather(pool: &PgPool, now: OffsetDateTime) -> Result<SpeedFacts, AppError> {
    let (visits, deployed_at) = tokio::try_join!(
        page_speed::since(pool, now - page_speed::USUAL_OVER),
        async {
            Ok(sqlx::query_scalar(
                "select finished_at from deploys where ok and not rolled_back and finished_at is not null \
                 order by finished_at desc limit 1",
            )
            .fetch_optional(pool)
            .await?)
        }
    )?;
    let facts = crate::cpu::run(move || facts(&visits, now)).await?;
    Ok(SpeedFacts {
        deployed_at,
        ..facts
    })
}

/// Most of what the owner waits for is the way there and back.
pub struct DistanceDominates;

/// Under this nobody notices the distance.
const FAR_MS: i64 = 100;

impl Detector<InsightInput> for DistanceDominates {
    fn id(&self) -> &'static str {
        "speed_distance"
    }

    fn describes(&self) -> &'static str {
        "More than half of what the owner waits for between two pages is the way to the server and back."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let Some(moves) = &input.speed.own_moves else {
            return Vec::new();
        };
        if moves.visits < WEEK_MIN_VISITS
            || moves.network_ms < FAR_MS
            || moves.network_ms * 2 < moves.total_ms
        {
            return Vec::new();
        }
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("speed", "distance"),
            severity: Severity::Note,
            facts: vec![
                Fact::new(
                    "your moves from page to page",
                    moves.visits as i64,
                    "the last 7 days",
                ),
                Fact::new(
                    "ms on the way",
                    moves.network_ms,
                    "p50, what the browser waited less what the server took",
                ),
                Fact::new(
                    "ms at the server",
                    moves.server_ms,
                    "p50, the server's own clock",
                ),
            ],
            headline: "Distance is most of what you wait for".to_owned(),
            body: format!(
                "When you go from page to page, {} ms is the way to the server and back and {} ms is the server.",
                moves.network_ms, moves.server_ms
            ),
            action: Some(Action {
                label: "See your visits".to_owned(),
                href: format!("{PAGE}?view=log&who=owner"),
            }),
            ask: None,
            surfaces: screens(),
            value: 0.5,
            confidence: 0.9,
            valid_until: None,
        }]
    }
}

/// A page that asks, waits, and asks again.
pub struct AsksInARow;

const MANY_TRIPS: i64 = 3;

impl Detector<InsightInput> for AsksInARow {
    fn id(&self) -> &'static str {
        "speed_in_a_row"
    }

    fn describes(&self) -> &'static str {
        "Every visit to one page waits for three or more requests that each start after the last has answered."
    }

    fn detect(&self, input: &InsightInput, _now: OffsetDateTime) -> Vec<Finding> {
        let Some(row) = &input.speed.in_a_row else {
            return Vec::new();
        };
        if row.trips < MANY_TRIPS {
            return Vec::new();
        }
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("speed-page", row.page.key),
            severity: Severity::Note,
            facts: vec![
                Fact::new("page", row.page.name, "its address"),
                Fact::new(
                    "visits",
                    row.visits as i64,
                    "the last 7 days, arriving left out",
                ),
                Fact::new(
                    "requests in a row",
                    row.trips,
                    "p50, each began after the one before had answered",
                ),
            ],
            headline: format!(
                "{} waits for {} requests in a row",
                row.page.name, row.trips
            ),
            body: format!(
                "Each starts when the one before has answered, so a visit pays the distance {} times. Asked together they would cost one trip.",
                row.trips
            ),
            action: Some(Action {
                label: "See its visits".to_owned(),
                href: format!("{PAGE}?view=log&page={}", row.page.key),
            }),
            ask: None,
            surfaces: screens(),
            value: 0.45,
            confidence: 0.8,
            valid_until: None,
        }]
    }
}

/// How long a card about now stays true without a newer look.
const STANDS_FOR: Duration = Duration::hours(3);

/// Today is slow, and it is not the site.
pub struct NetworkSlow;

impl Detector<InsightInput> for NetworkSlow {
    fn id(&self) -> &'static str {
        "speed_network_now"
    }

    fn describes(&self) -> &'static str {
        "The way to the server takes at least twice as long as it does for the same countries on other days."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        let Some(slow) = &input.speed.slow_network else {
            return Vec::new();
        };
        // The slow server has a card of its own, and then this one would send the owner the wrong way.
        if input.speed.slow_server.is_some() {
            return Vec::new();
        }
        let since = input.clock.time_of(slow.since);
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("speed-network", slow.since.date().to_string()),
            severity: Severity::Warn,
            facts: stretch_facts(
                slow,
                &since,
                "ms for one trip",
                "each against its own country's usual",
            ),
            headline: format!("The network is slow since {since}, the server is not"),
            body: format!(
                "One trip to the server takes {} ms, usually {} ms. The server answers as fast as ever, so there is nothing to fix here.",
                slow.now_ms, slow.usual_ms
            ),
            action: Some(today_in_the_log()),
            ask: None,
            surfaces: screens(),
            value: 0.7,
            confidence: 0.85,
            valid_until: Some(now + STANDS_FOR),
        }]
    }
}

fn today_in_the_log() -> Action {
    Action {
        label: "See today’s visits".to_owned(),
        href: format!("{PAGE}?view=log&range=24h&shown=not_fast"),
    }
}

fn stretch_facts(slow: &SlowStretch, since: &str, what: &str, how: &str) -> Vec<Fact> {
    vec![
        Fact::new("since", since, "the first slow visit of the stretch"),
        Fact::new("slow visits", slow.visits as i64, "since then"),
        Fact::new(what, slow.now_ms, "p50 since then"),
        Fact::new(format!("usual {what}"), slow.usual_ms, how),
    ]
}

/// Today is slow, and it is the site.
pub struct ServerSlow;

/// A deploy this shortly before a stretch began is worth naming.
const AFTER_A_DEPLOY: Duration = Duration::minutes(30);

impl Detector<InsightInput> for ServerSlow {
    fn id(&self) -> &'static str {
        "speed_server_now"
    }

    fn describes(&self) -> &'static str {
        "The server takes at least twice as long as it does for the same pages on other days."
    }

    fn detect(&self, input: &InsightInput, now: OffsetDateTime) -> Vec<Finding> {
        let speed = &input.speed;
        let Some(slow) = &speed.slow_server else {
            return Vec::new();
        };
        let since = input.clock.time_of(slow.since);
        let part = if speed.database_is_slow {
            "database"
        } else {
            "server"
        };
        let mut facts = stretch_facts(
            slow,
            &since,
            "ms at the server",
            "each against its own page's usual",
        );
        let mut body = format!(
            "A page waits {} ms for it, usually {} ms.",
            slow.now_ms, slow.usual_ms
        );
        if let Some(deployed_at) = speed.deployed_at
            && (Duration::ZERO..=AFTER_A_DEPLOY).contains(&(slow.since - deployed_at))
        {
            let at = input.clock.time_of(deployed_at);
            body.push_str(&format!(" The last deploy was at about {at}."));
            facts.push(Fact::new("the last deploy", at, "when it went live"));
        }
        vec![Finding {
            detector: self.id().to_owned(),
            subject: Subject::new("speed-server", slow.since.date().to_string()),
            severity: Severity::Warn,
            facts,
            headline: format!("The {part} is slow since {since}"),
            body,
            action: Some(today_in_the_log()),
            ask: None,
            surfaces: screens(),
            value: 0.9,
            confidence: 0.85,
            valid_until: Some(now + STANDS_FOR),
        }]
    }
}

pub fn detectors() -> Vec<Box<dyn Detector<InsightInput>>> {
    vec![
        Box::new(DistanceDominates),
        Box::new(AsksInARow),
        Box::new(NetworkSlow),
        Box::new(ServerSlow),
    ]
}

#[cfg(test)]
mod tests {
    use time::macros::datetime;

    use super::*;
    use crate::domain::page_speed::Parts;

    const NOW: OffsetDateTime = datetime!(2026-12-23 11:00 UTC);

    fn visit(hours_ago: i64, country: &str, trip_ms: f32, server: f32) -> Visit {
        Visit {
            id: 0,
            at: NOW - Duration::hours(hours_ago),
            path: "/admin/health".to_owned(),
            first: false,
            by_owner: true,
            phone: false,
            country: Some(country.to_owned()),
            parts: Parts {
                network: trip_ms * 3.0,
                server: server / 4.0,
                database: server * 3.0 / 4.0,
                ..Parts::default()
            },
            trips: 3,
            trip_ms: Some(trip_ms),
            press_ms: None,
            frames_kept: None,
            shift: None,
        }
    }

    /// Ten days of usual visits, then `today`, newest first.
    fn after_usual_days(today: impl Iterator<Item = Visit>) -> Vec<Visit> {
        let usual = (30..240).step_by(6).flat_map(|hours| {
            [
                visit(hours, "IN", 150.0, 12.0),
                visit(hours, "BR", 230.0, 12.0),
            ]
        });
        today.chain(usual).collect()
    }

    fn cards(speed: SpeedFacts) -> Vec<Finding> {
        let input = InsightInput {
            speed,
            ..InsightInput::default()
        };
        let found: Vec<Finding> = detectors()
            .iter()
            .flat_map(|detector| detector.detect(&input, NOW))
            .collect();
        for finding in &found {
            let text = format!("{} {}", finding.headline, finding.body);
            assert!(agent_insights::verify(&text, &finding.facts), "{text}");
        }
        found
    }

    #[test]
    fn a_usual_week_far_away_names_the_distance_and_the_page_that_pays_it_most_often() {
        let visits = after_usual_days((0..10).map(|hours| visit(hours, "IN", 150.0, 12.0)));
        let headlines: Vec<String> = cards(facts(&visits, NOW))
            .into_iter()
            .map(|card| card.headline)
            .collect();
        assert_eq!(
            headlines,
            [
                "Distance is most of what you wait for",
                "Site health waits for 3 requests in a row"
            ]
        );
    }

    #[test]
    fn readers_from_farther_away_are_not_a_slow_network() {
        let visits = after_usual_days((0..12).map(|hours| visit(hours, "BR", 230.0, 12.0)));
        assert_eq!(facts(&visits, NOW).slow_network, None);
    }

    #[test]
    fn a_slow_network_says_since_when_and_that_the_server_is_fine() {
        let today =
            (0..20).map(|hours| visit(hours, "IN", if hours < 9 { 480.0 } else { 150.0 }, 12.0));
        let card = cards(facts(&after_usual_days(today), NOW)).pop().unwrap();
        assert_eq!(
            card.headline,
            "The network is slow since 03:00 UTC, the server is not"
        );
    }

    #[test]
    fn a_slow_database_is_blamed_with_the_deploy_before_it() {
        let today =
            (0..20).map(|hours| visit(hours, "IN", 150.0, if hours < 9 { 400.0 } else { 12.0 }));
        let speed = SpeedFacts {
            deployed_at: Some(datetime!(2026-12-23 02:56 UTC)),
            ..facts(&after_usual_days(today), NOW)
        };
        let card = cards(speed).pop().unwrap();
        assert_eq!(card.headline, "The database is slow since 03:00 UTC");
        assert!(
            card.body
                .ends_with("The last deploy was at about 02:55 UTC."),
            "{}",
            card.body
        );
    }

    #[test]
    fn one_slow_visit_among_good_ones_is_no_stretch() {
        let today = (0..20).map(|hours| {
            visit(
                hours,
                "IN",
                if hours % 5 == 0 { 900.0 } else { 150.0 },
                12.0,
            )
        });
        assert_eq!(facts(&after_usual_days(today), NOW).slow_network, None);
    }
}
