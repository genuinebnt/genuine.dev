//! Analytics: the public first-party page-view beacon (writes `page_views`) plus
//! the admin query endpoints that assemble the dashboard payload from both capture
//! tables. The beacon is rate-limited and stores no IP; the query endpoints are
//! JWT-guarded via the `AuthUser` extractor.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Query, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{
    AnalyticsRepository, ContentRepository, ContentStat, RequestMetrics, StatusBucket,
};
use crate::infra::analytics::{classify_device, classify_referrer, visitor_hash};
use crate::infra::cache::SharedContentRepo;
use crate::infra::ratelimit::{RateLimiter, client_ip};
use crate::infra::repo::PgAnalyticsRepository;

fn analytics_repo(pool: &PgPool) -> PgAnalyticsRepository {
    PgAnalyticsRepository::new(pool.clone())
}

#[derive(Deserialize)]
pub struct Beacon {
    path: String,
    #[serde(default)]
    referrer: Option<String>,
    #[serde(default)]
    read_ms: Option<i32>,
}

/// Records a single page view. Best-effort: always answers `204` so a failed
/// insert never surfaces to the visitor.
pub async fn collect(
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(beacon): Json<Beacon>,
) -> StatusCode {
    let ip = client_ip(&headers);
    if limiter
        .check(&format!("beacon:{ip}"), 120, Duration::from_secs(60))
        .is_err()
    {
        return StatusCode::TOO_MANY_REQUESTS;
    }

    let Some(path) = normalize_path(&beacon.path) else {
        return StatusCode::NO_CONTENT;
    };
    let user_agent = headers
        .get("user-agent")
        .and_then(|value| value.to_str().ok());
    let (referrer_class, referrer_host) = classify_referrer(beacon.referrer.as_deref());
    let device = classify_device(user_agent);
    let visitor = visitor_hash(&ip, user_agent.unwrap_or_default());
    // Guard against nonsense read times (negative, or over six hours).
    let read_ms = beacon
        .read_ms
        .filter(|&ms| (0..6 * 60 * 60 * 1000).contains(&ms));
    // Cloudflare resolves this at the edge and adds it to every proxied request —
    // no separate geolocation lookup/database needed. `None` off Cloudflare (e.g.
    // hitting the origin directly) or for a country Cloudflare reports as unknown ("XX").
    let country = headers
        .get("cf-ipcountry")
        .and_then(|v| v.to_str().ok())
        .filter(|c| !c.is_empty() && *c != "XX");

    if let Err(err) = analytics_repo(&pool)
        .insert_page_view(
            &path,
            &referrer_class,
            referrer_host.as_deref(),
            &device,
            &visitor,
            read_ms,
            country,
        )
        .await
    {
        tracing::warn!(error = %err, path = %path, "failed to record page view");
    }

    StatusCode::NO_CONTENT
}

/// Accept only internal paths; strip query/fragment and cap the length.
fn normalize_path(raw: &str) -> Option<String> {
    let path = raw.split(['?', '#']).next().unwrap_or(raw).trim();
    if !path.starts_with('/') || path.len() > 512 {
        return None;
    }
    let trimmed = path.trim_end_matches('/');
    Some(if trimmed.is_empty() {
        "/".to_owned()
    } else {
        trimmed.to_owned()
    })
}

// ── Admin dashboard query endpoints (JWT-guarded) ────────────────────────────────

#[derive(Deserialize)]
pub struct RangeQuery {
    range: Option<String>,
    from: Option<String>,
    to: Option<String>,
    compare: Option<String>,
}

/// A resolved current window, an optional comparison window, and display metadata.
struct Window {
    start: OffsetDateTime,
    end: OffsetDateTime,
    compare: Option<(OffsetDateTime, OffsetDateTime)>,
    label: String,
    days: String,
    compare_label: Option<String>,
    hourly: bool,
}

const MONTHS: [&str; 12] = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

fn parse_date(value: &str) -> Option<OffsetDateTime> {
    let mut parts = value.split('-');
    let year: i32 = parts.next()?.parse().ok()?;
    let month: u8 = parts.next()?.parse().ok()?;
    let day: u8 = parts.next()?.parse().ok()?;
    let date =
        time::Date::from_calendar_date(year, time::Month::try_from(month).ok()?, day).ok()?;
    Some(date.midnight().assume_utc())
}

fn fmt_day(dt: OffsetDateTime) -> String {
    format!("{} {}", MONTHS[dt.month() as usize - 1], dt.day())
}

fn resolve_window(q: &RangeQuery) -> Window {
    let now = OffsetDateTime::now_utc();

    // Custom from/to takes precedence when both parse.
    if let (Some(from), Some(to)) = (
        q.from.as_deref().and_then(parse_date),
        q.to.as_deref().and_then(parse_date),
    ) {
        let end = to + time::Duration::days(1);
        let span = end - from;
        return finish_window(from, end, span, q.compare.as_deref(), now);
    }

    let range = q.range.as_deref().unwrap_or("30d");
    let span = match range {
        "1h" => time::Duration::hours(1),
        "6h" => time::Duration::hours(6),
        "1d" => time::Duration::days(1),
        "7d" => time::Duration::days(7),
        "90d" => time::Duration::days(90),
        _ => time::Duration::days(30),
    };
    finish_window(now - span, now, span, q.compare.as_deref(), now)
}

fn finish_window(
    start: OffsetDateTime,
    end: OffsetDateTime,
    span: time::Duration,
    compare: Option<&str>,
    now: OffsetDateTime,
) -> Window {
    let compare_kind = compare.unwrap_or("prev_period");
    let (compare, compare_label) = match compare_kind {
        "none" => (None, None),
        "prev_week" => (
            Some((
                start - time::Duration::days(7),
                end - time::Duration::days(7),
            )),
            Some("vs previous week".to_owned()),
        ),
        "prev_month" => (
            Some((
                start - time::Duration::days(30),
                end - time::Duration::days(30),
            )),
            Some("vs previous month".to_owned()),
        ),
        "yoy" => (
            Some((
                start - time::Duration::days(365),
                end - time::Duration::days(365),
            )),
            Some("vs year over year".to_owned()),
        ),
        _ => (
            Some((start - span, start)),
            Some("vs previous period".to_owned()),
        ),
    };

    let hourly = span <= time::Duration::days(2);
    let days = if hourly {
        format!("{}h window", span.whole_hours().max(1))
    } else {
        format!("{}d window", span.whole_days().max(1))
    };
    let label = if hourly {
        format!("last {}", days.trim_end_matches(" window"))
    } else {
        let last = end - time::Duration::seconds(1);
        format!("{} – {}, {}", fmt_day(start), fmt_day(last), now.year())
    };
    Window {
        start,
        end,
        compare,
        label,
        days,
        compare_label,
        hourly,
    }
}

fn pct_delta(current: f64, previous: f64) -> Option<f64> {
    if previous.abs() < f64::EPSILON {
        return None;
    }
    Some((current - previous) / previous * 100.0)
}

#[derive(Serialize)]
struct Delta {
    pct: f64,
    /// Whether the raw metric rose or fell; the frontend colors it by `good_up`.
    direction: &'static str,
}

impl Delta {
    fn of(current: f64, previous: Option<f64>) -> Option<Delta> {
        let pct = pct_delta(current, previous?)?;
        Some(Delta {
            pct: pct.abs(),
            direction: if pct >= 0.0 { "up" } else { "down" },
        })
    }
}

#[derive(Serialize)]
struct Card {
    key: &'static str,
    label: &'static str,
    value: f64,
    unit: &'static str,
    decimals: u8,
    tone: &'static str,
    /// True when a rising value is good (requests, uptime) vs bad (latency, errors).
    good_up: bool,
    delta: Option<Delta>,
    note: Option<String>,
    spark: Vec<f64>,
}

#[derive(Serialize)]
struct StatusPoint {
    label: String,
    /// Bucket date (YYYY-MM-DD) so the chart's drag-to-zoom can build a window.
    iso: String,
    s2: i64,
    s3: i64,
    s4: i64,
    s5: i64,
    total: i64,
}

#[derive(Serialize)]
struct Ranked {
    label: String,
    sub: Option<String>,
    value: i64,
}

#[derive(Serialize)]
struct Portion {
    label: String,
    value: i64,
    pct: f64,
}

#[derive(Serialize)]
struct ContentRow {
    rank: usize,
    title: String,
    path: String,
    views: i64,
    avg_time: String,
    trend: Option<Delta>,
}

#[derive(Serialize)]
struct Heatmap {
    /// 7 rows Mon..Sun, each 24 levels (0..=4) relative to the busiest cell.
    rows: Vec<Vec<u8>>,
    /// Same shape as `rows`, carrying the raw visit counts the levels were derived from,
    /// so the UI can label cells and name the busiest slot rather than only shade them.
    counts: Vec<Vec<i64>>,
    peak: i64,
}

#[derive(Serialize)]
struct WindowMeta {
    label: String,
    days: String,
    compare_label: Option<String>,
}

/// Latency percentiles (ms) over the window, for the Overview latency widget.
#[derive(Serialize)]
struct LatencyBreakdown {
    p50: f64,
    p90: f64,
    p95: f64,
    p99: f64,
    avg: f64,
}

#[derive(Serialize)]
pub struct Dashboard {
    window: WindowMeta,
    cards: Vec<Card>,
    status_series: Vec<StatusPoint>,
    top_paths: Vec<Ranked>,
    heatmap: Heatmap,
    new_returning: Vec<Portion>,
    top_content: Vec<ContentRow>,
    sources: Vec<Portion>,
    devices: Vec<Portion>,
    referrers: Vec<Ranked>,
    countries: Vec<Portion>,
    latency: LatencyBreakdown,
    methods: Vec<Portion>,
}

/// Assemble the full dashboard payload for the current + comparison windows.
pub async fn dashboard(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Query(query): Query<RangeQuery>,
) -> Result<Json<Dashboard>, ApiError> {
    let window = resolve_window(&query);
    let (start, end) = (window.start, window.end);
    let trunc = if window.hourly { "hour" } else { "day" };
    let repo = analytics_repo(&pool);

    // Every query below reads an independent slice of the same window — no
    // result feeds into another's query — so they run concurrently instead
    // of as ~13 round trips taken one at a time.
    let compare_metrics = async {
        match window.compare {
            Some((cs, ce)) => Ok(Some(repo.request_metrics(cs, ce).await?)),
            None => Ok(None),
        }
    };
    let content_compare = async {
        match window.compare {
            Some((cs, ce)) => repo.path_view_counts(cs, ce).await,
            None => Ok(Vec::new()),
        }
    };

    let (
        current,
        compare,
        series,
        titles,
        heatmap_raw,
        top_paths_raw,
        new_vs_returning,
        content_compare,
        top_content_raw,
        sources_raw,
        devices_raw,
        referrers_raw,
        countries_raw,
        methods_raw,
    ) = tokio::try_join!(
        repo.request_metrics(start, end),
        compare_metrics,
        repo.status_timeseries(start, end, trunc),
        title_map(&content_repo),
        repo.traffic_heatmap(start, end),
        repo.top_paths(start, end, 8),
        repo.new_vs_returning(start, end),
        content_compare,
        repo.top_content(start, end, 10),
        repo.traffic_sources(start, end),
        repo.device_breakdown(start, end),
        repo.top_referrers(start, end),
        repo.top_countries(start, end),
        repo.method_breakdown(start, end),
    )?;

    let cards = build_cards(&current, compare.as_ref(), &series);
    let status_series = build_series(&series, window.hourly);
    let heatmap = build_heatmap(heatmap_raw);
    let top_paths = top_paths_raw
        .into_iter()
        .map(|(path, views)| Ranked {
            label: title_for(&titles, &path),
            sub: Some(path),
            value: views,
        })
        .collect();
    let new_returning = portions(
        {
            let (new, ret) = new_vs_returning;
            vec![
                ("New visitors".to_owned(), new),
                ("Returning".to_owned(), ret),
            ]
        },
        false,
    );
    let top_content = build_content(top_content_raw, &content_compare, &titles);

    Ok(Json(Dashboard {
        window: WindowMeta {
            label: window.label,
            days: window.days,
            compare_label: window.compare_label,
        },
        cards,
        status_series,
        top_paths,
        heatmap,
        new_returning,
        top_content,
        sources: portions(sources_raw, true),
        devices: portions(devices_raw, false),
        referrers: referrers_raw
            .into_iter()
            .map(|(host, value)| Ranked {
                label: host,
                sub: None,
                value,
            })
            .collect(),
        countries: portions(countries_raw, true),
        latency: LatencyBreakdown {
            p50: current.p50_ms.round(),
            p90: current.p90_ms.round(),
            p95: current.p95_ms.round(),
            p99: current.p99_ms.round(),
            avg: current.avg_latency.round(),
        },
        methods: portions(methods_raw, false),
    }))
}

fn build_cards(
    current: &RequestMetrics,
    compare: Option<&RequestMetrics>,
    series: &[StatusBucket],
) -> Vec<Card> {
    let count = current.count.max(0) as f64;
    let err_rate = if count > 0.0 {
        current.error_count as f64 / count * 100.0
    } else {
        0.0
    };
    let uptime = if count > 0.0 {
        (1.0 - current.server_error_count as f64 / count) * 100.0
    } else {
        100.0
    };

    let (cmp_count, cmp_p95, cmp_err, cmp_uptime) = match compare {
        Some(c) => {
            let cc = c.count.max(0) as f64;
            (
                Some(cc),
                Some(c.p95_ms),
                Some(if cc > 0.0 {
                    c.error_count as f64 / cc * 100.0
                } else {
                    0.0
                }),
                Some(if cc > 0.0 {
                    (1.0 - c.server_error_count as f64 / cc) * 100.0
                } else {
                    100.0
                }),
            )
        }
        None => (None, None, None, None),
    };

    let tail = &series[series.len().saturating_sub(14)..];
    let spark_total: Vec<f64> = tail
        .iter()
        .map(|b| (b.s2 + b.s3 + b.s4 + b.s5) as f64)
        .collect();
    let spark_latency: Vec<f64> = tail.iter().map(|b| b.avg_latency).collect();
    let spark_err: Vec<f64> = tail
        .iter()
        .map(|b| {
            let t = (b.s2 + b.s3 + b.s4 + b.s5) as f64;
            if t > 0.0 {
                (b.s4 + b.s5) as f64 / t * 100.0
            } else {
                0.0
            }
        })
        .collect();
    let spark_uptime: Vec<f64> = tail
        .iter()
        .map(|b| {
            let t = (b.s2 + b.s3 + b.s4 + b.s5) as f64;
            if t > 0.0 {
                (1.0 - b.s5 as f64 / t) * 100.0
            } else {
                100.0
            }
        })
        .collect();

    vec![
        Card {
            key: "requests",
            label: "REQUESTS",
            value: count,
            unit: "",
            decimals: 0,
            tone: "acc",
            good_up: true,
            delta: Delta::of(count, cmp_count),
            note: None,
            spark: spark_total,
        },
        Card {
            key: "latency",
            label: "P95 LATENCY",
            value: current.p95_ms.round(),
            unit: "ms",
            decimals: 0,
            tone: "blue",
            good_up: false,
            delta: Delta::of(current.p95_ms, cmp_p95),
            note: None,
            spark: spark_latency,
        },
        Card {
            key: "errors",
            label: "ERROR RATE",
            value: err_rate,
            unit: "%",
            decimals: 2,
            tone: "warn",
            good_up: false,
            delta: Delta::of(err_rate, cmp_err),
            note: None,
            spark: spark_err,
        },
        Card {
            key: "uptime",
            label: "UPTIME",
            value: uptime,
            unit: "%",
            decimals: 2,
            tone: "green",
            good_up: true,
            delta: Delta::of(uptime, cmp_uptime),
            note: Some(format!(
                "{} server error{}",
                current.server_error_count,
                if current.server_error_count == 1 {
                    ""
                } else {
                    "s"
                }
            )),
            spark: spark_uptime,
        },
    ]
}

fn build_series(series: &[StatusBucket], hourly: bool) -> Vec<StatusPoint> {
    series
        .iter()
        .map(|b| StatusPoint {
            label: if hourly {
                format!("{:02}:00", b.bucket.hour())
            } else {
                format!("{:02}/{:02}", b.bucket.month() as u8, b.bucket.day())
            },
            iso: format!(
                "{:04}-{:02}-{:02}",
                b.bucket.year(),
                b.bucket.month() as u8,
                b.bucket.day()
            ),
            s2: b.s2,
            s3: b.s3,
            s4: b.s4,
            s5: b.s5,
            total: b.s2 + b.s3 + b.s4 + b.s5,
        })
        .collect()
}

fn build_heatmap(cells: Vec<(i32, i32, i64)>) -> Heatmap {
    // Reorder Postgres dow (0=Sun) into Mon..Sun rows.
    let mut grid = [[0i64; 24]; 7];
    let mut peak = 0i64;
    for (dow, hour, count) in cells {
        let row = ((dow + 6) % 7) as usize; // Sun(0)->6, Mon(1)->0, ...
        let col = hour.clamp(0, 23) as usize;
        grid[row][col] = count;
        peak = peak.max(count);
    }
    let rows = grid
        .iter()
        .map(|row| row.iter().map(|&c| level(c, peak)).collect())
        .collect();
    let counts = grid.iter().map(|row| row.to_vec()).collect();
    Heatmap { rows, counts, peak }
}

fn level(count: i64, peak: i64) -> u8 {
    if peak <= 0 || count == 0 {
        return 0;
    }
    let ratio = count as f64 / peak as f64;
    match ratio {
        r if r > 0.75 => 4,
        r if r > 0.5 => 3,
        r if r > 0.25 => 2,
        _ => 1,
    }
}

fn portions(rows: Vec<(String, i64)>, capitalize: bool) -> Vec<Portion> {
    let total: i64 = rows.iter().map(|(_, v)| v).sum();
    rows.into_iter()
        .map(|(label, value)| Portion {
            label: if capitalize {
                title_case(&label)
            } else {
                label
            },
            value,
            pct: if total > 0 {
                value as f64 / total as f64 * 100.0
            } else {
                0.0
            },
        })
        .collect()
}

fn build_content(
    rows: Vec<ContentStat>,
    compare: &[(String, i64)],
    titles: &std::collections::HashMap<String, String>,
) -> Vec<ContentRow> {
    rows.into_iter()
        .enumerate()
        .map(|(i, row)| {
            let prev = compare
                .iter()
                .find(|(p, _)| p == &row.path)
                .map(|(_, v)| *v as f64);
            ContentRow {
                rank: i + 1,
                title: title_for(titles, &row.path),
                path: row.path,
                views: row.views,
                avg_time: fmt_duration(row.avg_read_ms),
                trend: Delta::of(row.views as f64, prev),
            }
        })
        .collect()
}

fn fmt_duration(ms: f64) -> String {
    let secs = (ms / 1000.0).round() as i64;
    format!("{}m {:02}s", secs / 60, secs % 60)
}

fn title_case(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for (i, word) in s.split(' ').enumerate() {
        if i > 0 {
            out.push(' ');
        }
        let mut chars = word.chars();
        if let Some(first) = chars.next() {
            out.extend(first.to_uppercase());
            out.push_str(chars.as_str());
        }
    }
    out
}

/// Path → title, for labeling raw paths in the top-paths/top-content rankings.
/// Built from the already-injected, already-cached `content_repo` rather than
/// a query straight against `documents` — this is exactly the read
/// `ContentRepository` exists to serve, so a second, repo-bypassing query
/// here would just be a second source of truth for the same data.
async fn title_map(
    content_repo: &SharedContentRepo,
) -> Result<std::collections::HashMap<String, String>, crate::error::AppError> {
    let mut map = std::collections::HashMap::new();
    for doc in content_repo.list_published_posts().await? {
        map.insert(crate::domain::post_path(&doc.slug), doc.title);
    }
    for doc in content_repo.list_published_by_kind("project").await? {
        map.insert(format!("/projects/{}", doc.slug), doc.title);
    }
    Ok(map)
}

fn title_for(titles: &std::collections::HashMap<String, String>, path: &str) -> String {
    if let Some(title) = titles.get(path) {
        return title.clone();
    }
    match path {
        "/" => "Home".to_owned(),
        crate::domain::WRITING_PATH => "Writing".to_owned(),
        "/projects" => "Projects".to_owned(),
        "/about" => "About".to_owned(),
        "/series" => "Series".to_owned(),
        other => other.to_owned(),
    }
}

#[derive(Deserialize)]
pub struct LogQuery {
    range: Option<String>,
    from: Option<String>,
    to: Option<String>,
    #[serde(default)]
    compare: Option<String>,
    limit: Option<i64>,
}

#[derive(Serialize)]
pub struct LogOut {
    time: String,
    method: String,
    path: String,
    status: i16,
    latency_ms: i32,
    ip: Option<String>,
}

/// Recent request-log rows for the Logs tab (newest first). Frontend filters by
/// status chip + search over this window.
pub async fn logs(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<LogQuery>,
) -> Result<Json<Vec<LogOut>>, ApiError> {
    let window = resolve_window(&RangeQuery {
        range: query.range,
        from: query.from,
        to: query.to,
        compare: query.compare,
    });
    let limit = query.limit.unwrap_or(100).clamp(1, 500);
    let rows = analytics_repo(&pool)
        .recent_logs(window.start, window.end, limit)
        .await?;
    let out = rows
        .into_iter()
        .map(|r| LogOut {
            time: format!(
                "{:02}:{:02}:{:02}",
                r.occurred_at.hour(),
                r.occurred_at.minute(),
                r.occurred_at.second()
            ),
            method: r.method,
            path: r.path,
            status: r.status,
            latency_ms: r.latency_ms,
            ip: r.ip_masked,
        })
        .collect();
    Ok(Json(out))
}

#[derive(Serialize)]
pub struct Component {
    label: &'static str,
    ok: bool,
    detail: &'static str,
}

#[derive(Serialize)]
pub struct Health {
    components: Vec<Component>,
}

/// Real component status for the strip — the actual stack, not fictional services.
pub async fn health(_user: AuthUser, State(pool): State<PgPool>) -> Json<Health> {
    let db_ok = analytics_repo(&pool).ping().await;
    let mailer_ok = std::env::var("SMTP_HOST").is_ok();
    Json(Health {
        components: vec![
            Component {
                label: "api",
                ok: true,
                detail: "operational",
            },
            Component {
                label: "postgres",
                ok: db_ok,
                detail: if db_ok { "operational" } else { "unreachable" },
            },
            Component {
                label: "mailer",
                ok: mailer_ok,
                detail: if mailer_ok {
                    "configured"
                } else {
                    "log-only (dev)"
                },
            },
        ],
    })
}

/// Host-level CPU/memory/disk/network for the dashboard's System tab.
/// Reads a live background collector (`infra::system_metrics`), not the DB.
pub async fn system(
    _user: AuthUser,
    State(system_metrics): State<crate::infra::system_metrics::SystemMetrics>,
) -> Result<Json<crate::infra::system_metrics::SystemMetricsResponse>, ApiError> {
    system_metrics
        .current()
        .await
        .map(Json)
        .ok_or(ApiError::NotFound)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn heatmap_maps_postgres_sunday_to_the_last_row() {
        // Postgres `dow` is 0=Sunday; the grid rows read Mon..Sun.
        let heatmap = build_heatmap(vec![(0, 5, 7), (1, 5, 3)]);

        assert_eq!(heatmap.counts[6][5], 7, "Sunday belongs in the last row");
        assert_eq!(heatmap.counts[0][5], 3, "Monday belongs in the first row");
    }

    #[test]
    fn heatmap_counts_agree_with_the_levels_they_produced() {
        let heatmap = build_heatmap(vec![(1, 0, 100), (2, 3, 20), (3, 4, 0)]);

        assert_eq!(heatmap.peak, 100);
        assert_eq!(heatmap.counts[0][0], 100);
        assert_eq!(heatmap.rows[0][0], 4, "the busiest cell is the darkest");
        assert_eq!(
            heatmap.rows[1][3], 1,
            "20% of peak lands in the lightest shade"
        );
        assert_eq!(heatmap.rows[2][4], 0, "no visits means no shading");
    }
}
