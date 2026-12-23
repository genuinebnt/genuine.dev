//! The figures of Analytics → Speed: what people felt, where the time went at each percentile, and which pages, countries and
//! devices are slowest. Worked out in memory from the visits of the range, because the parts at a percentile belong to the visits
//! around it, which SQL cannot say of six columns at once.

use std::collections::BTreeMap;

use serde::Serialize;
use sqlx::PgPool;
use time::OffsetDateTime;

use super::{USUAL_OVER, Visit, first_at, since, steps_of};
use crate::cpu;
use crate::domain::page_speed::{Felt, PageKind, Part, Parts, Step, Usual, parts_at, percentile};
use crate::error::AppError;
use crate::infra::ai_usage::report::{Range, steps};

/// The percentiles the page offers, in the order it shows them.
const PERCENTILES: [f32; 4] = [0.5, 0.9, 0.95, 0.99];
const USUAL: f32 = 0.5;
/// "1 in 20".
const SLOW: f32 = 0.95;

/// Which visits the page looks at. An absent filter lets every visit through.
#[derive(Debug, Clone, Default)]
pub struct Narrow {
    pub by_owner: Option<bool>,
    pub phone: Option<bool>,
    /// A [`PageKind`]'s key.
    pub page: Option<String>,
    /// A country code; empty for visits whose country is not known.
    pub country: Option<String>,
}

impl Narrow {
    fn lets(&self, visit: &Visit) -> bool {
        self.by_owner.is_none_or(|owner| owner == visit.by_owner) && self.lets_but_who(visit)
    }

    fn lets_but_who(&self, visit: &Visit) -> bool {
        self.phone.is_none_or(|phone| phone == visit.phone)
            && self
                .page
                .as_deref()
                .is_none_or(|page| page == PageKind::of(&visit.path).key)
            && self
                .country
                .as_deref()
                .is_none_or(|country| country == visit.country.as_deref().unwrap_or_default())
    }
}

/// What the page asks for.
#[derive(Debug, Clone)]
pub struct Asked {
    pub range: Range,
    pub narrow: Narrow,
    /// The owner's IANA zone: days and hours are theirs.
    pub zone: String,
}

/// How many pages each group opened, whatever the "who" filter says.
#[derive(Debug, Default, PartialEq, Serialize)]
pub struct Opened {
    pub everyone: usize,
    pub owner: usize,
    pub readers: usize,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct HeldUp {
    pub part: Part,
    pub visits: usize,
}

#[derive(Debug, Default, PartialEq, Serialize)]
pub struct FeltFigures {
    pub fast: usize,
    pub fine: usize,
    pub slow: usize,
    /// What held up those that were not fast, the most frequent first.
    pub held_up: Vec<HeldUp>,
}

/// How the open page behaved, at p50. `None` where no browser said.
#[derive(Debug, Default, Serialize)]
pub struct OnceOpen {
    pub press_ms: Option<f32>,
    pub frames_kept: Option<f32>,
    pub shift: Option<f32>,
}

/// The parts at each of [`PERCENTILES`]; `None` when there was no such visit.
type AtPercentiles = [Option<Parts>; 4];

fn at_percentiles<'a>(visits: impl Iterator<Item = &'a Visit>) -> AtPercentiles {
    let parts: Vec<Parts> = visits.map(|visit| visit.parts).collect();
    PERCENTILES.map(|share| parts_at(&parts, share))
}

#[derive(Debug, Serialize)]
pub struct WhereItGoes {
    pub first: AtPercentiles,
    pub next: AtPercentiles,
}

#[derive(Debug, Serialize)]
pub struct Tile {
    pub usual: Option<f32>,
    /// The same over as long a time before. `None` when nothing was measured then.
    pub previous: Option<f32>,
    /// One in 20 waits this long or longer.
    pub slow: Option<f32>,
    pub spark: Vec<Option<f32>>,
}

#[derive(Debug, Serialize)]
pub struct Tiles {
    pub network: Tile,
    pub server: Tile,
    pub database: Tile,
    pub drawing: Tile,
}

/// One bar of the chart.
#[derive(Debug, Serialize)]
pub struct Bar {
    pub visits: usize,
    pub parts: AtPercentiles,
    pub p50: Option<f32>,
    pub p95: Option<f32>,
    pub p99: Option<f32>,
}

/// One row of "Slowest first".
#[derive(Debug, Serialize)]
pub struct Row {
    pub key: String,
    pub name: String,
    pub visits: usize,
    pub parts: AtPercentiles,
    pub slow: Option<f32>,
}

#[derive(Debug, Serialize)]
pub struct Rows {
    pub page: Vec<Row>,
    pub country: Vec<Row>,
    pub device: Vec<Row>,
}

#[derive(Debug, Serialize)]
pub struct Trip {
    pub country: String,
    pub ms: f32,
}

#[derive(Debug, Serialize)]
pub struct Report {
    pub range: &'static str,
    #[serde(with = "time::serde::rfc3339::option")]
    pub first_at: Option<OffsetDateTime>,
    pub step: &'static str,
    #[serde(serialize_with = "rfc3339_each")]
    pub steps: Vec<OffsetDateTime>,
    pub opened: Opened,
    pub felt: FeltFigures,
    pub once_open: OnceOpen,
    pub where_it_goes: WhereItGoes,
    pub tiles: Tiles,
    pub bars: Vec<Bar>,
    pub rows: Rows,
    /// The way to the server and back once, at p50, the longest first.
    pub trips: Vec<Trip>,
}

fn rfc3339_each<S: serde::Serializer>(
    moments: &[OffsetDateTime],
    serializer: S,
) -> Result<S::Ok, S::Error> {
    use serde::ser::Error;
    use time::format_description::well_known::Rfc3339;
    let written: Result<Vec<String>, _> = moments.iter().map(|at| at.format(&Rfc3339)).collect();
    written.map_err(S::Error::custom)?.serialize(serializer)
}

/// `GET /admin/analytics/speed`
pub async fn report(pool: &PgPool, asked: &Asked) -> Result<Report, AppError> {
    let starts = steps(pool, asked.range, &asked.zone).await?;
    let start = starts
        .first()
        .copied()
        .unwrap_or_else(OffsetDateTime::now_utc);
    let now = OffsetDateTime::now_utc();
    let before = start - (now - start);
    let (visits, first_at) =
        tokio::try_join!(since(pool, before.min(now - USUAL_OVER)), first_at(pool))?;
    let asked = asked.clone();
    Ok(cpu::run(move || figures(&visits, &asked, starts, before, first_at)).await?)
}

fn figures(
    visits: &[Visit],
    asked: &Asked,
    starts: Vec<OffsetDateTime>,
    before: OffsetDateTime,
    first_at: Option<OffsetDateTime>,
) -> Report {
    let start = starts.first().copied().unwrap_or(before);
    let usual = Usual::of(visits.iter().map(|visit| (visit.first, &visit.parts)));
    let narrow = &asked.narrow;
    let shown: Vec<&Visit> = visits
        .iter()
        .filter(|visit| visit.at >= start && narrow.lets(visit))
        .collect();
    let previous: Vec<&Visit> = visits
        .iter()
        .filter(|visit| visit.at >= before && visit.at < start && narrow.lets(visit))
        .collect();
    let mut by_step: Vec<Vec<&Visit>> = vec![Vec::new(); starts.len()];
    for visit in &shown {
        let step = starts.partition_point(|begins| *begins <= visit.at);
        if let Some(bar) = step.checked_sub(1).and_then(|step| by_step.get_mut(step)) {
            bar.push(visit);
        }
    }
    let tile = |of: fn(&Parts) -> f32| {
        let values = |visits: &[&Visit]| {
            visits
                .iter()
                .map(|visit| of(&visit.parts))
                .collect::<Vec<_>>()
        };
        Tile {
            usual: percentile(values(&shown), USUAL),
            previous: percentile(values(&previous), USUAL),
            slow: percentile(values(&shown), SLOW),
            spark: by_step
                .iter()
                .map(|bar| percentile(values(bar), USUAL))
                .collect(),
        }
    };
    let middle = |of: fn(&Visit) -> Option<f32>| {
        percentile(shown.iter().filter_map(|visit| of(visit)).collect(), USUAL)
    };
    Report {
        range: asked.range.key(),
        first_at,
        step: asked.range.step(),
        opened: opened(
            visits
                .iter()
                .filter(|visit| visit.at >= start && narrow.lets_but_who(visit)),
        ),
        felt: felt(&shown, &usual),
        once_open: OnceOpen {
            press_ms: middle(|visit| visit.press_ms),
            frames_kept: middle(|visit| visit.frames_kept),
            shift: middle(|visit| visit.shift),
        },
        where_it_goes: WhereItGoes {
            first: at_percentiles(shown.iter().copied().filter(|visit| visit.first)),
            next: at_percentiles(shown.iter().copied().filter(|visit| !visit.first)),
        },
        tiles: Tiles {
            network: tile(|parts| parts.connecting + parts.network),
            server: tile(|parts| parts.server),
            database: tile(|parts| parts.database),
            drawing: tile(|parts| parts.drawing),
        },
        bars: by_step.iter().map(|bar| bar_of(bar)).collect(),
        rows: Rows {
            page: rows(&shown, |visit| {
                let kind = PageKind::of(&visit.path);
                (kind.key.to_owned(), kind.name.to_owned())
            }),
            country: rows(&shown, |visit| {
                let code = visit.country.clone().unwrap_or_default();
                (code.clone(), code)
            }),
            device: rows(&shown, |visit| {
                let (key, name) = if visit.phone {
                    ("phone", "Phone")
                } else {
                    ("computer", "Computer")
                };
                (key.to_owned(), name.to_owned())
            }),
        },
        trips: trips(&shown),
        steps: starts,
    }
}

fn opened<'a>(visits: impl Iterator<Item = &'a Visit>) -> Opened {
    visits.fold(Opened::default(), |mut counts, visit| {
        counts.everyone += 1;
        if visit.by_owner {
            counts.owner += 1;
        } else {
            counts.readers += 1;
        }
        counts
    })
}

fn felt(visits: &[&Visit], usual: &Usual) -> FeltFigures {
    let mut figures = FeltFigures::default();
    let mut blamed = [0usize; Part::ALL.len()];
    for visit in visits {
        match Felt::of(visit.first, visit.parts.total()) {
            Felt::Fast => {
                figures.fast += 1;
                continue;
            }
            Felt::Fine => figures.fine += 1,
            Felt::Slow => figures.slow += 1,
        }
        blamed[usual.held_up_by(visit.first, &visit.parts) as usize] += 1;
    }
    figures.held_up = Part::ALL
        .into_iter()
        .map(|part| HeldUp {
            part,
            visits: blamed[part as usize],
        })
        .filter(|held| held.visits > 0)
        .collect();
    figures
        .held_up
        .sort_by_key(|held| std::cmp::Reverse(held.visits));
    figures
}

fn bar_of(visits: &[&Visit]) -> Bar {
    let totals = || visits.iter().map(|visit| visit.parts.total()).collect();
    Bar {
        visits: visits.len(),
        parts: at_percentiles(visits.iter().copied()),
        p50: percentile(totals(), 0.5),
        p95: percentile(totals(), 0.95),
        p99: percentile(totals(), 0.99),
    }
}

/// The visits grouped, the slowest group first.
fn rows(visits: &[&Visit], group: impl Fn(&Visit) -> (String, String)) -> Vec<Row> {
    let mut groups: BTreeMap<(String, String), Vec<&Visit>> = BTreeMap::new();
    for visit in visits {
        groups.entry(group(visit)).or_default().push(visit);
    }
    let mut rows: Vec<Row> = groups
        .into_iter()
        .map(|((key, name), visits)| Row {
            key,
            name,
            visits: visits.len(),
            parts: at_percentiles(visits.iter().copied()),
            slow: percentile(
                visits.iter().map(|visit| visit.parts.total()).collect(),
                SLOW,
            ),
        })
        .collect();
    let usual = |row: &Row| row.parts[0].map_or(0.0, |parts| parts.total());
    rows.sort_by(|a, b| usual(b).total_cmp(&usual(a)));
    rows
}

fn trips(visits: &[&Visit]) -> Vec<Trip> {
    let mut by_country: BTreeMap<&str, Vec<f32>> = BTreeMap::new();
    for visit in visits {
        if let Some(ms) = visit.trip_ms {
            by_country
                .entry(visit.country.as_deref().unwrap_or_default())
                .or_default()
                .push(ms);
        }
    }
    let mut trips: Vec<Trip> = by_country
        .into_iter()
        .filter_map(|(country, values)| {
            Some(Trip {
                country: country.to_owned(),
                ms: percentile(values, USUAL)?,
            })
        })
        .collect();
    trips.sort_by(|a, b| b.ms.total_cmp(&a.ms));
    trips
}

/// Which visits the log shows by how they felt.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, serde::Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Shown {
    #[default]
    All,
    NotFast,
    Slow,
}

#[derive(Debug, Clone)]
pub struct LogAsked {
    pub asked: Asked,
    pub shown: Shown,
    /// Only those this part held up.
    pub held_up_by: Option<Part>,
    /// Only those older than this visit.
    pub before: Option<i64>,
}

/// One opened page in the log.
#[derive(Debug, Serialize)]
pub struct Line {
    pub id: i64,
    #[serde(with = "time::serde::rfc3339")]
    pub at: OffsetDateTime,
    pub path: String,
    pub page: &'static str,
    pub country: String,
    pub phone: bool,
    pub first: bool,
    pub parts: Parts,
    pub total: f32,
    pub trips: i16,
    pub felt: Felt,
    pub held_up_by: Part,
    /// What that part usually takes on such a visit.
    pub usual_ms: f32,
    /// `None` once the steps are no longer kept.
    pub steps: Option<Vec<Step>>,
}

#[derive(Debug, Serialize)]
pub struct Log {
    pub lines: Vec<Line>,
    pub more: bool,
}

const LINES: usize = 25;

/// `GET /admin/analytics/speed/log`
pub async fn log(pool: &PgPool, asked: &LogAsked) -> Result<Log, AppError> {
    let starts = steps(pool, asked.asked.range, &asked.asked.zone).await?;
    let now = OffsetDateTime::now_utc();
    let start = starts.first().copied().unwrap_or(now);
    let visits = since(pool, start.min(now - USUAL_OVER)).await?;
    let filter = asked.clone();
    let mut log = cpu::run(move || lines(visits, &filter, start)).await?;
    let ids: Vec<i64> = log.lines.iter().map(|line| line.id).collect();
    let mut steps: BTreeMap<i64, Vec<Step>> = steps_of(pool, &ids).await?.into_iter().collect();
    for line in &mut log.lines {
        line.steps = steps.remove(&line.id);
    }
    Ok(log)
}

fn lines(visits: Vec<Visit>, asked: &LogAsked, start: OffsetDateTime) -> Log {
    let usual = Usual::of(visits.iter().map(|visit| (visit.first, &visit.parts)));
    // The newest come first, so what follows the last line shown is older.
    let from = asked
        .before
        .and_then(|id| visits.iter().position(|visit| visit.id == id))
        .map_or(0, |last| last + 1);
    let mut matching = visits
        .into_iter()
        .skip(from)
        .take_while(|visit| visit.at >= start)
        .filter(|visit| asked.asked.narrow.lets(visit))
        .map(|visit| line_of(visit, &usual))
        .filter(|line| match asked.shown {
            Shown::All => true,
            Shown::NotFast => line.felt != Felt::Fast,
            Shown::Slow => line.felt == Felt::Slow,
        })
        .filter(|line| {
            asked
                .held_up_by
                .is_none_or(|part| line.felt != Felt::Fast && line.held_up_by == part)
        });
    let lines: Vec<Line> = matching.by_ref().take(LINES).collect();
    Log {
        lines,
        more: matching.next().is_some(),
    }
}

fn line_of(visit: Visit, usual: &Usual) -> Line {
    let total = visit.parts.total();
    let held_up_by = usual.held_up_by(visit.first, &visit.parts);
    Line {
        id: visit.id,
        at: visit.at,
        page: PageKind::of(&visit.path).name,
        path: visit.path,
        country: visit.country.unwrap_or_default(),
        phone: visit.phone,
        first: visit.first,
        parts: visit.parts,
        total,
        trips: visit.trips,
        felt: Felt::of(visit.first, total),
        held_up_by,
        usual_ms: usual.for_visit(visit.first).get(held_up_by),
        steps: None,
    }
}
