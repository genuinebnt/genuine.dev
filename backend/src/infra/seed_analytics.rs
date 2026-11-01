//! Dev-only seed of representative analytics data so the dashboard looks alive
//! before real traffic exists. Deterministic (fixed-seed LCG) and idempotent —
//! it only runs when `page_views` is empty. Never compiled into release builds.

use sqlx::{PgPool, QueryBuilder};
use time::{Duration, OffsetDateTime};

use crate::error::AppError;

/// Seed ~30 days of page views + request logs if none exist yet.
pub async fn seed_if_empty(pool: &PgPool) -> Result<(), AppError> {
    let existing: i64 = sqlx::query_scalar("select count(*) from page_views")
        .fetch_one(pool)
        .await?;
    if existing > 0 {
        return Ok(());
    }

    let content_paths = content_paths(pool).await?;
    let mut rng = Rng(0x9E37_79B9_7F4A_7C15);
    seed_page_views(pool, &content_paths, &mut rng).await?;
    seed_request_logs(pool, &content_paths, &mut rng).await?;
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
            "project" => Some(format!("/projects/{slug}")),
            _ => None,
        })
        .collect();
    for static_path in ["/", crate::domain::WRITING_PATH, "/projects", "/series"] {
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
            let is_content = path.starts_with(&format!("{}/", crate::domain::WRITING_PATH))
                || path.starts_with("/projects/");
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
            });
        }
    }

    for chunk in rows.chunks(400) {
        let mut qb = QueryBuilder::new(
            "insert into page_views (occurred_at, path, referrer_class, referrer_host, device, country, visitor_hash, read_ms) ",
        );
        qb.push_values(chunk, |mut b, row| {
            b.push_bind(row.occurred_at)
                .push_bind(&row.path)
                .push_bind(&row.referrer_class)
                .push_bind(&row.referrer_host)
                .push_bind(&row.device)
                .push_bind(&row.country)
                .push_bind(&row.visitor_hash)
                .push_bind(row.read_ms);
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
            "insert into request_logs (occurred_at, method, path, status, latency_ms, ip_masked) ",
        );
        qb.push_values(chunk, |mut b, row| {
            b.push_bind(row.occurred_at)
                .push_bind(&row.method)
                .push_bind(&row.path)
                .push_bind(row.status)
                .push_bind(row.latency_ms)
                .push_bind(&row.ip_masked);
        });
        qb.build().execute(pool).await?;
    }
    Ok(())
}

/// Map a public path to the backend API request its SSR render triggers.
fn api_for(content: &str, rng: &mut Rng) -> (&'static str, String, i32) {
    if let Some(slug) = content
        .strip_prefix(crate::domain::WRITING_PATH)
        .and_then(|rest| rest.strip_prefix('/'))
    {
        ("GET", format!("/api/posts/{slug}"), 34)
    } else if let Some(slug) = content.strip_prefix("/projects/") {
        ("GET", format!("/api/projects/{slug}"), 30)
    } else if content == crate::domain::WRITING_PATH {
        ("GET", "/api/posts".to_owned(), 26)
    } else if content == "/projects" {
        ("GET", "/api/projects".to_owned(), 24)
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
