//! Demo analytics: about two months of page views and request logs, so the
//! Analytics board and "most read" look alive before real traffic exists.
//! Deterministic (fixed-seed LCG). Every row is written with `is_demo`, so real
//! traffic can always be told apart (ADR-067); `seed_demo` runs it once.

use sqlx::types::Json;
use sqlx::{PgPool, QueryBuilder};
use time::{Duration, OffsetDateTime};

use crate::domain::page_speed::{Parts, Step, StepKind};
use crate::error::AppError;
use crate::infra::page_speed::NewVisit;

/// Writes the demo page views and request logs, dated back from now.
pub async fn seed(pool: &PgPool) -> Result<(), AppError> {
    let content_paths = content_paths(pool).await?;
    let mut rng = Rng(0x9E37_79B9_7F4A_7C15);
    seed_page_views(pool, &content_paths, &mut rng).await?;
    seed_request_logs(pool, &content_paths, &mut rng).await?;
    seed_page_speed(pool, &content_paths, &mut rng).await?;
    Ok(())
}

/// Public content paths (weighted: earlier = more popular) + a few static pages.
async fn content_paths(pool: &PgPool) -> Result<Vec<String>, AppError> {
    let rows: Vec<(String, String)> =
        sqlx::query_as("select kind, slug from documents where status = 'published'")
            .fetch_all(pool)
            .await?;
    let mut paths: Vec<String> = rows
        .into_iter()
        .filter_map(|(kind, slug)| match kind.as_str() {
            "post" => Some(crate::domain::post_path(&slug)),
            _ => None,
        })
        .collect();
    for static_path in ["/", crate::domain::WRITING_PATH, "/series"] {
        paths.push(static_path.to_owned());
    }
    Ok(paths)
}

const REFERRERS: &[(&str, Option<&str>, u32)] = &[
    ("direct", None, 34),
    ("google", Some("google.com"), 27),
    ("hacker news", Some("news.ycombinator.com"), 14),
    ("x / twitter", Some("x.com"), 9),
    ("github", Some("github.com"), 7),
    ("reddit", Some("reddit.com"), 5),
    ("referral", Some("lobste.rs"), 4),
];
/// Deepest quarter reached, weighted so about half of readers finish.
const DEPTHS: &[(i16, u32)] = &[(0, 19), (25, 18), (50, 11), (75, 6), (100, 46)];
const DEVICES: &[(&str, u32)] = &[("desktop", 71), ("mobile", 24), ("tablet", 5)];
const COUNTRIES: &[(&str, u32)] = &[
    ("India", 30),
    ("United States", 26),
    ("United Kingdom", 10),
    ("Germany", 7),
    ("Canada", 5),
    ("France", 4),
    ("Australia", 4),
    ("Netherlands", 3),
    ("Japan", 3),
    ("Brazil", 3),
];

async fn seed_page_views(pool: &PgPool, paths: &[String], rng: &mut Rng) -> Result<(), AppError> {
    // Visitors accumulate over time; a minority return (reuse an existing id) while
    // most views are first-timers, landing new-vs-returning near a realistic split.
    let mut visitors: Vec<String> = Vec::new();
    let now = OffsetDateTime::now_utc();

    let mut rows: Vec<PageViewRow> = Vec::new();
    for day in 0..60i64 {
        let weekday_factor = if (day + now.date().to_julian_day() as i64) % 7 < 5 {
            100
        } else {
            62
        };
        let daily = (28 + rng.below(24)) as i64 * weekday_factor / 100;
        for _ in 0..daily {
            let hour = daytime_hour(rng);
            let occurred_at = now
                - Duration::days(day)
                - Duration::hours(24 - hour)
                - Duration::minutes(rng.range(0, 60));
            let (referrer_class, referrer_host, _) =
                REFERRERS[rng.weighted(REFERRERS.iter().map(|r| r.2))];
            let path = weighted_path(paths, rng);
            let is_content = path.starts_with(&format!("{}/", crate::domain::WRITING_PATH));
            rows.push(PageViewRow {
                occurred_at,
                path,
                referrer_class: referrer_class.to_owned(),
                referrer_host: referrer_host.map(str::to_owned),
                device: DEVICES[rng.weighted(DEVICES.iter().map(|d| d.1))]
                    .0
                    .to_owned(),
                country: COUNTRIES[rng.weighted(COUNTRIES.iter().map(|c| c.1))]
                    .0
                    .to_owned(),
                visitor_hash: if !visitors.is_empty() && rng.below(100) < 34 {
                    visitors[rng.below(visitors.len())].clone()
                } else {
                    let id = format!("seedv{:06x}", visitors.len());
                    visitors.push(id.clone());
                    id
                },
                read_ms: if is_content {
                    rng.range(45_000, 320_000) as i32
                } else {
                    rng.range(8_000, 70_000) as i32
                },
                depth: DEPTHS[rng.weighted(DEPTHS.iter().map(|d| d.1))].0,
            });
        }
    }

    for chunk in rows.chunks(400) {
        let mut qb = QueryBuilder::new(
            "insert into page_views (occurred_at, path, referrer_class, referrer_host, device, country, visitor_hash, read_ms, depth, is_demo) ",
        );
        qb.push_values(chunk, |mut b, row| {
            b.push_bind(row.occurred_at)
                .push_bind(&row.path)
                .push_bind(&row.referrer_class)
                .push_bind(&row.referrer_host)
                .push_bind(&row.device)
                .push_bind(&row.country)
                .push_bind(&row.visitor_hash)
                .push_bind(row.read_ms)
                .push_bind(row.depth)
                .push_bind(true);
        });
        qb.build().execute(pool).await?;
    }
    Ok(())
}

async fn seed_request_logs(pool: &PgPool, paths: &[String], rng: &mut Rng) -> Result<(), AppError> {
    let now = OffsetDateTime::now_utc();
    let mut rows: Vec<RequestLogRow> = Vec::new();
    for day in 0..60i64 {
        let daily = 70 + rng.below(70);
        for _ in 0..daily {
            let hour = daytime_hour(rng);
            let occurred_at = now
                - Duration::days(day)
                - Duration::hours(24 - hour)
                - Duration::minutes(rng.range(0, 60));
            // Backend sees API traffic: map a public path to the SSR fetch it triggers.
            let content = weighted_path(paths, rng);
            let (method, path, base_latency) = api_for(&content, rng);
            let status = status_code(rng);
            let latency =
                base_latency + rng.range(0, 40) as i32 + if status >= 500 { 300 } else { 0 };
            rows.push(RequestLogRow {
                occurred_at,
                method: method.to_owned(),
                path,
                status,
                latency_ms: latency,
                ip_masked: format!("{}.{}.x.x", rng.range(2, 220), rng.range(0, 255)),
            });
        }
    }

    for chunk in rows.chunks(400) {
        let mut qb = QueryBuilder::new(
            "insert into request_logs (occurred_at, method, path, status, latency_ms, ip_masked, is_demo) ",
        );
        qb.push_values(chunk, |mut b, row| {
            b.push_bind(row.occurred_at)
                .push_bind(&row.method)
                .push_bind(&row.path)
                .push_bind(row.status)
                .push_bind(row.latency_ms)
                .push_bind(&row.ip_masked)
                .push_bind(true);
        });
        qb.build().execute(pool).await?;
    }
    Ok(())
}

/// Where a demo visitor opens the site from, how often, and the way to the server and back in milliseconds.
const DISTANCES: &[(&str, u32, f32)] = &[
    ("IN", 46, 138.0),
    ("US", 20, 104.0),
    ("DE", 17, 19.0),
    ("JP", 10, 228.0),
    ("BR", 7, 196.0),
];
/// The owner's own pages, with how long the server and the database take and how much there is to draw.
const OWNER_PAGES: &[(&str, f32, f32, f32)] = &[
    ("/admin/posts", 7.0, 16.0, 40.0),
    ("/admin/edit/raft-leader-election", 18.0, 9.0, 75.0),
    ("/admin/health", 190.0, 95.0, 38.0),
    ("/admin/analytics", 14.0, 22.0, 60.0),
];

/// Demo visits for Analytics → Speed: mostly fast, with a slow tail, and a page that asks for three things in a row.
async fn seed_page_speed(pool: &PgPool, paths: &[String], rng: &mut Rng) -> Result<(), AppError> {
    let now = OffsetDateTime::now_utc();
    let mut rows: Vec<(OffsetDateTime, NewVisit)> = Vec::new();
    for day in 0..60i64 {
        for _ in 0..20 + rng.below(16) {
            let at = now - Duration::days(day) - Duration::minutes(rng.range(0, 24 * 60));
            rows.push((at, demo_visit(paths, rng)));
        }
    }
    for chunk in rows.chunks(400) {
        let mut qb = QueryBuilder::new(
            "insert into page_speed (occurred_at, path, first_page, by_owner, phone, country, connecting_ms, network_ms, \
                 server_ms, database_ms, code_ms, drawing_ms, trips, trip_ms, press_ms, frames_kept, shift, steps, is_demo) ",
        );
        qb.push_values(chunk, |mut b, (at, visit)| {
            b.push_bind(at)
                .push_bind(&visit.path)
                .push_bind(visit.first)
                .push_bind(visit.by_owner)
                .push_bind(visit.phone)
                .push_bind(&visit.country)
                .push_bind(visit.parts.connecting)
                .push_bind(visit.parts.network)
                .push_bind(visit.parts.server)
                .push_bind(visit.parts.database)
                .push_bind(visit.parts.code)
                .push_bind(visit.parts.drawing)
                .push_bind(visit.trips)
                .push_bind(visit.trip_ms)
                .push_bind(visit.press_ms)
                .push_bind(visit.frames_kept)
                .push_bind(visit.shift)
                .push_bind(Json(&visit.steps))
                .push_bind(true);
        });
        qb.build().execute(pool).await?;
    }
    Ok(())
}

fn demo_visit(paths: &[String], rng: &mut Rng) -> NewVisit {
    let by_owner = rng.below(100) < 35;
    let (path, server, database, draws) = if by_owner {
        let (path, server, database, draws) = OWNER_PAGES[rng.weighted([5, 4, 1, 2].into_iter())];
        (path.to_owned(), server, database, draws)
    } else {
        (weighted_path(paths, rng), 10.0, 4.0, 45.0)
    };
    let (country, _, distance) = if by_owner {
        DISTANCES[0]
    } else {
        DISTANCES[rng.weighted(DISTANCES.iter().map(|d| d.1))]
    };
    let first = rng.below(100) < if by_owner { 20 } else { 60 };
    let phone = rng.below(100) < 45;
    // Six in a hundred meet a bad connection, and a phone's is a little slower than a computer's.
    let mut about = |value: f32| value * (0.75 + rng.below(60) as f32 / 100.0);
    let mut trip = about(distance) * if phone { 1.25 } else { 1.0 };
    let (server, database, code, drawing) = (
        about(server),
        about(database),
        about(draws),
        about(draws * 1.3),
    );
    if rng.below(100) < 6 {
        trip *= 2.0 + rng.below(20) as f32 / 10.0;
    }
    let slower = if phone { 1.9 } else { 1.0 } * if first { 3.5 } else { 1.0 };
    let trips: i16 = match (first, path.as_str()) {
        (true, _) | (false, "/admin/health") => 3,
        (false, _) => 1,
    };

    let mut steps = Vec::new();
    let mut at = 0.0;
    let mut step = |kind, took: f32| {
        steps.push(Step(kind, at, took));
        at += took;
    };
    let mut parts = Parts {
        code: code * slower,
        drawing: drawing * slower,
        ..Parts::default()
    };
    if first {
        parts.connecting = trip * 1.6;
        step(StepKind::Connecting, parts.connecting);
    }
    for number in 0..trips {
        let kind = match (first, number) {
            (true, 0) => StepKind::Page,
            (true, 1) => StepKind::Files,
            _ => StepKind::Asked,
        };
        // A file is served from close by and asks nothing of the server.
        let way = if kind == StepKind::Files {
            trip * 0.3
        } else {
            trip
        };
        step(kind, way / 2.0);
        if kind != StepKind::Files {
            step(StepKind::Server, server);
            step(StepKind::Database, database);
            parts.server += server;
            parts.database += database;
        }
        step(StepKind::Downloading, way / 2.0);
        parts.network += way;
    }
    step(StepKind::Code, parts.code);
    step(StepKind::Drawing, parts.drawing);
    NewVisit {
        path,
        first,
        by_owner,
        phone,
        country: Some(country.to_owned()),
        parts,
        trips,
        trip_ms: Some(trip),
        press_ms: Some(if phone { 88.0 } else { 56.0 }),
        frames_kept: Some(0.97),
        shift: Some(0.01),
        steps,
    }
}

/// Map a public path to the backend API request its SSR render triggers.
fn api_for(content: &str, rng: &mut Rng) -> (&'static str, String, i32) {
    if let Some(slug) = content
        .strip_prefix(crate::domain::WRITING_PATH)
        .and_then(|rest| rest.strip_prefix('/'))
    {
        ("GET", format!("/api/posts/{slug}"), 34)
    } else if content == crate::domain::WRITING_PATH {
        ("GET", "/api/posts".to_owned(), 26)
    } else if rng.below(8) == 0 {
        ("GET", "/api/search".to_owned(), 40)
    } else {
        ("GET", "/api/posts".to_owned(), 22)
    }
}

/// Mostly 2xx with a realistic long tail of 3xx/4xx and the rare 5xx.
fn status_code(rng: &mut Rng) -> i16 {
    match rng.below(1000) {
        0..=914 => 200,
        915..=955 => 304,
        956..=985 => 404,
        986..=996 => 429,
        _ => 500,
    }
}

/// Bias hour-of-day toward working hours (rough bell around midday UTC).
fn daytime_hour(rng: &mut Rng) -> i64 {
    let a = rng.range(0, 24);
    let b = rng.range(6, 22);
    (a + b) / 2
}

/// Earlier paths are more popular (quadratic bias toward the front of the list).
fn weighted_path(paths: &[String], rng: &mut Rng) -> String {
    let n = paths.len();
    let pick = rng.below(n * n);
    let idx = n - 1 - integer_sqrt(pick).min(n - 1);
    paths[idx].clone()
}

fn integer_sqrt(n: usize) -> usize {
    (n as f64).sqrt() as usize
}

struct PageViewRow {
    occurred_at: OffsetDateTime,
    path: String,
    referrer_class: String,
    referrer_host: Option<String>,
    device: String,
    country: String,
    visitor_hash: String,
    read_ms: i32,
    depth: i16,
}

struct RequestLogRow {
    occurred_at: OffsetDateTime,
    method: String,
    path: String,
    status: i16,
    latency_ms: i32,
    ip_masked: String,
}

/// Tiny deterministic LCG — reproducible seed data without a `rand` dependency.
struct Rng(u64);

impl Rng {
    fn next_u64(&mut self) -> u64 {
        self.0 = self
            .0
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1442695040888963407);
        self.0
    }
    fn below(&mut self, n: usize) -> usize {
        (self.next_u64() >> 33) as usize % n.max(1)
    }
    fn range(&mut self, lo: i64, hi: i64) -> i64 {
        lo + (self.next_u64() % (hi - lo).max(1) as u64) as i64
    }
    /// Index into a weight sequence, proportional to each weight.
    fn weighted(&mut self, weights: impl Iterator<Item = u32>) -> usize {
        let weights: Vec<u32> = weights.collect();
        let total: u32 = weights.iter().sum();
        let mut pick = (self.next_u64() % total.max(1) as u64) as u32;
        for (i, &w) in weights.iter().enumerate() {
            if pick < w {
                return i;
            }
            pick -= w;
        }
        weights.len() - 1
    }
}
