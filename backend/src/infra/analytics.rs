//! First-party analytics capture (no third-party tracker).
//!
//! An axum middleware times every request and records server metrics into
//! `request_logs` — but off the request hot path: entries are handed to a
//! background writer task over a channel, so analytics never adds latency to, or
//! fails, a response. The frontend page-view beacon (see `api::analytics`) feeds
//! `page_views` separately; the pure header-parsing helpers it needs live here.

use std::time::{Duration, Instant};

use axum::extract::{Request, State};
use axum::http::{HeaderMap, HeaderName};
use axum::middleware::Next;
use axum::response::Response;
use sqlx::PgPool;
use tokio::sync::mpsc::{self, Receiver, Sender};

use crate::infra::page_speed;
use crate::infra::ratelimit::client_ip;
use crate::infra::timing::{server_timing, with_database_time};

/// Retention window; the writer prunes older rows from both capture tables.
const RETENTION_DAYS: i64 = 90;

/// How many captured requests may wait for the database. When it is that far behind, the newest are left out of the
/// statistics rather than held in memory.
const MOST_QUEUED: usize = 4_096;

/// A captured request queued for the background writer.
struct RequestLogEntry {
    method: String,
    path: String,
    status: i16,
    latency_ms: i32,
    ip_masked: Option<String>,
}

/// Cheap, cloneable handle that forwards captured requests to the writer task.
#[derive(Clone)]
pub struct RequestLogWriter {
    tx: Sender<RequestLogEntry>,
}

impl RequestLogWriter {
    /// Starts the background drain task and returns a handle to feed it.
    pub fn spawn(pool: PgPool) -> Self {
        let (tx, rx) = mpsc::channel(MOST_QUEUED);
        tokio::spawn(drain(pool, rx));
        Self { tx }
    }

    fn record(&self, entry: RequestLogEntry) {
        // Fire-and-forget: a full/closed channel must never affect the response.
        let _ = self.tx.try_send(entry);
    }
}

/// Inserts queued entries and prunes stale rows hourly, for the writer's lifetime.
async fn drain(pool: PgPool, mut rx: Receiver<RequestLogEntry>) {
    let mut prune = tokio::time::interval(Duration::from_secs(3600));
    loop {
        tokio::select! {
            maybe = rx.recv() => {
                let Some(entry) = maybe else { break };
                if let Err(err) = insert_request_log(&pool, &entry).await {
                    tracing::warn!("request_log insert failed: {err}");
                }
            }
            _ = prune.tick() => prune_old(&pool).await,
        }
    }
}

async fn insert_request_log(pool: &PgPool, entry: &RequestLogEntry) -> Result<(), sqlx::Error> {
    sqlx::query(
        "insert into request_logs (method, path, status, latency_ms, ip_masked) \
         values ($1, $2, $3, $4, $5)",
    )
    .bind(&entry.method)
    .bind(&entry.path)
    .bind(entry.status)
    .bind(entry.latency_ms)
    .bind(&entry.ip_masked)
    .execute(pool)
    .await
    .map(|_| ())
}

async fn prune_old(pool: &PgPool) {
    if let Err(err) = page_speed::forget_old(pool).await {
        tracing::warn!("pruning page_speed failed: {err}");
    }
    for table in ["request_logs", "page_views"] {
        let sql = match table {
            "request_logs" => {
                "delete from request_logs where occurred_at < now() - make_interval(days => $1)"
            }
            "page_views" => {
                "delete from page_views where occurred_at < now() - make_interval(days => $1)"
            }
            _ => continue,
        };
        if let Err(err) = sqlx::query(sql)
            .bind(RETENTION_DAYS as i32)
            .execute(pool)
            .await
        {
            tracing::warn!("pruning {table} failed: {err}");
        }
    }
}

/// Middleware: times each request, says so on the answer and records its metrics for the dashboard.
pub async fn capture(
    State(writer): State<RequestLogWriter>,
    request: Request,
    next: Next,
) -> Response {
    let method = request.method().as_str().to_owned();
    let path = request.uri().path().to_owned();
    let ip_masked = mask_ip(&client_ip(request.headers()));
    let skip = should_skip(&method, &path);

    let start = Instant::now();
    let (mut response, database) = with_database_time(next.run(request)).await;
    let total = start.elapsed();
    if let Some(timing) = server_timing(total, database) {
        response
            .headers_mut()
            .insert(HeaderName::from_static("server-timing"), timing);
    }

    if !skip {
        writer.record(RequestLogEntry {
            method: method.to_owned(),
            path: path.to_owned(),
            status: response.status().as_u16() as i16,
            latency_ms: total.as_millis().min(i32::MAX as u128) as i32,
            ip_masked: Some(ip_masked),
        });
    }
    response
}

/// Skip preflight, health checks, uploads, and analytics' own traffic (self-noise).
fn should_skip(method: &str, path: &str) -> bool {
    method == "OPTIONS"
        || path == "/healthz"
        || path.starts_with("/uploads")
        || path.starts_with("/api/analytics")
        || path.starts_with("/api/admin/analytics")
        // The token in the path is a bearer secret; it must not land in `request_logs`.
        || path.starts_with("/api/review/")
}

/// Coarsen an IP for storage: enough to spot patterns, not to identify a host.
pub fn mask_ip(ip: &str) -> String {
    if let Some((a, rest)) = ip.split_once('.')
        && let Some((b, _)) = rest.split_once('.')
    {
        return format!("{a}.{b}.x.x");
    }
    if ip.contains(':') {
        let mut groups = ip.split(':');
        let a = groups.next().unwrap_or_default();
        let b = groups.next().unwrap_or_default();
        return format!("{a}:{b}::x");
    }
    "unknown".to_owned()
}

/// Bucket a referrer into a coarse source class + bare host for the sources widget.
pub fn classify_referrer(referrer: Option<&str>) -> (String, Option<String>) {
    let referrer = referrer.map(str::trim).filter(|r| !r.is_empty());
    let Some(host) = referrer.and_then(referrer_host) else {
        return ("direct".to_owned(), None);
    };
    let class = match host.as_str() {
        h if h.contains("google.") => "google",
        h if h.contains("news.ycombinator.com") || h == "hn.algolia.com" => "hacker news",
        h if h.contains("reddit.com") => "reddit",
        h if h == "t.co" || h.contains("twitter.com") || h.contains("x.com") => "x / twitter",
        h if h.contains("github.com") => "github",
        h if h.contains("bing.com") => "bing",
        h if h.contains("duckduckgo.com") => "duckduckgo",
        h if h.contains("linkedin.com") || h == "lnkd.in" => "linkedin",
        _ => "referral",
    };
    (class.to_owned(), Some(host))
}

/// Whether readers from `host` (as [`classify_referrer`] stores it) came from a search.
pub fn is_search_engine(host: &str) -> bool {
    let (class, _) = classify_referrer(Some(host));
    matches!(class.as_str(), "google" | "bing" | "duckduckgo")
}

fn referrer_host(referrer: &str) -> Option<String> {
    let after_scheme = referrer.split("://").nth(1).unwrap_or(referrer);
    let host = after_scheme.split('/').next()?;
    let host = host.rsplit('@').next()?; // drop any userinfo
    let host = host.split(':').next()?; // drop port
    let host = host.trim().trim_start_matches("www.").to_lowercase();
    (!host.is_empty()).then_some(host)
}

/// The visitor's country as Cloudflare resolved it at the edge, a two-letter code. "XX" means it couldn't.
pub fn visitor_country(headers: &HeaderMap) -> Option<&str> {
    headers
        .get("cf-ipcountry")
        .and_then(|value| value.to_str().ok())
        .filter(|code| {
            code.len() == 2
                && code
                    .bytes()
                    .all(|b| b.is_ascii_uppercase() || b.is_ascii_digit())
                && *code != "XX"
        })
}

/// Coarse device class from a User-Agent string.
pub fn classify_device(user_agent: Option<&str>) -> String {
    let ua = user_agent.unwrap_or_default().to_lowercase();
    if ua.contains("ipad") || ua.contains("tablet") {
        "tablet".to_owned()
    } else if ua.contains("mobi") || ua.contains("android") || ua.contains("iphone") {
        "mobile".to_owned()
    } else {
        "desktop".to_owned()
    }
}

/// Non-identifying daily hash (ip + ua + UTC date) so new-vs-returning can be
/// computed within a day without persisting anything that identifies a person.
pub fn visitor_hash(ip: &str, user_agent: &str) -> String {
    use std::hash::{Hash, Hasher};
    let day = time::OffsetDateTime::now_utc().date().to_string();
    let mut hasher = std::collections::hash_map::DefaultHasher::new();
    ip.hash(&mut hasher);
    user_agent.hash(&mut hasher);
    day.hash(&mut hasher);
    format!("{:016x}", hasher.finish())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn masks_ipv4_to_first_two_octets() {
        assert_eq!(mask_ip("49.36.128.5"), "49.36.x.x");
        assert_eq!(mask_ip("unknown"), "unknown");
    }

    #[test]
    fn classifies_referrers_by_host() {
        assert_eq!(classify_referrer(None).0, "direct");
        assert_eq!(classify_referrer(Some("")).0, "direct");
        assert_eq!(
            classify_referrer(Some("https://news.ycombinator.com/item?id=1")).0,
            "hacker news"
        );
        let (class, host) = classify_referrer(Some("https://www.google.com/search?q=x"));
        assert_eq!(class, "google");
        assert_eq!(host.as_deref(), Some("google.com"));
        assert_eq!(
            classify_referrer(Some("https://example.dev/blog")).0,
            "referral"
        );
    }

    #[test]
    fn classifies_devices_from_user_agent() {
        assert_eq!(
            classify_device(Some("Mozilla/5.0 (iPhone; CPU) Mobile")),
            "mobile"
        );
        assert_eq!(classify_device(Some("Mozilla/5.0 (iPad; CPU)")), "tablet");
        assert_eq!(
            classify_device(Some("Mozilla/5.0 (X11; Linux x86_64)")),
            "desktop"
        );
        assert_eq!(classify_device(None), "desktop");
    }
}
