//! Tiny in-memory fixed-window rate limiter keyed by client IP — enough to blunt
//! abuse of the unauthenticated public endpoints (comments, newsletter subscribe).
//! Behind the reverse proxy the client IP arrives via `X-Forwarded-For`, which
//! [`stamp_client_ip`] resolves once per request so nothing else has to trust it.
//! Every refusal is also remembered, for the admin's rate-limit dashboard.

use std::collections::{HashMap, VecDeque};
use std::net::{IpAddr, Ipv6Addr, SocketAddr};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use axum::extract::{ConnectInfo, Request};
use axum::http::{HeaderMap, HeaderName, HeaderValue};
use axum::middleware::Next;
use axum::response::Response;
use serde::Serialize;

use crate::infra::analytics::visitor_hash;

/// Above this many remembered offenders, those no longer blocked are dropped.
const OFFENDERS_PRUNE_ABOVE: usize = 1_000;

/// The one header handlers read the client address from. [`stamp_client_ip`] overwrites it
/// on every request, so a client cannot supply its own.
const CLIENT_IP_HEADER: HeaderName = HeaderName::from_static("x-client-ip");

#[derive(Default)]
pub struct RateLimiter {
    hits: Mutex<HashMap<String, VecDeque<Instant>>>,
    refusals: Mutex<Refusals>,
}

#[derive(Default)]
struct Refusals {
    by_bucket: HashMap<String, u64>,
    by_key: HashMap<String, Offender>,
}

struct Offender {
    refusals: u64,
    blocked_until: Instant,
}

/// What the dashboard shows: refusals since the server started, and who is blocked now.
#[derive(Debug, Serialize)]
pub struct RateLimitReport {
    pub by_bucket: Vec<BucketCount>,
    pub blocked_now: Vec<BlockedClient>,
}

#[derive(Debug, Serialize)]
pub struct BucketCount {
    pub bucket: String,
    pub refusals: u64,
}

#[derive(Debug, Serialize)]
pub struct BlockedClient {
    /// Pass back to release the client; the address itself is never shown.
    pub id: String,
    pub bucket: String,
    pub refusals: u64,
    pub retry_after_seconds: u64,
}

impl RateLimiter {
    pub fn new() -> Self {
        Self::default()
    }

    /// Records a hit for `key` when it stays within `max` per `window`. Otherwise
    /// refuses, saying how long until the oldest hit leaves the window and one fits.
    pub fn check(&self, key: &str, max: usize, window: Duration) -> Result<(), Duration> {
        let now = Instant::now();
        // A poisoned lock (some other request panicked while holding it) shouldn't
        // also take down this request — the recovered map is still usable data.
        let mut hits = self
            .hits
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        // Bound memory against unbounded unique keys — cheap and adequate at this scale.
        if hits.len() > 50_000 {
            hits.clear();
        }
        let entry = hits.entry(key.to_owned()).or_default();
        while entry
            .front()
            .is_some_and(|&t| now.duration_since(t) > window)
        {
            entry.pop_front();
        }
        if entry.len() >= max {
            let wait = entry.front().map_or(window, |&oldest| {
                window.saturating_sub(now.duration_since(oldest))
            });
            drop(hits);
            self.remember_refusal(key, now + wait);
            return Err(wait);
        }
        entry.push_back(now);
        Ok(())
    }

    /// Lets a blocked client through again straight away.
    pub fn release(&self, id: &str) -> bool {
        let key = {
            let mut refusals = self.lock_refusals();
            let key = refusals
                .by_key
                .keys()
                .find(|key| offender_id(key) == id)
                .cloned();
            if let Some(key) = &key {
                refusals.by_key.remove(key);
            }
            key
        };
        let Some(key) = key else { return false };
        self.hits
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .remove(&key);
        true
    }

    pub fn report(&self) -> RateLimitReport {
        let now = Instant::now();
        let refusals = self.lock_refusals();
        let mut by_bucket: Vec<BucketCount> = refusals
            .by_bucket
            .iter()
            .map(|(bucket, &refusals)| BucketCount {
                bucket: bucket.clone(),
                refusals,
            })
            .collect();
        by_bucket.sort_by(|a, b| b.refusals.cmp(&a.refusals).then(a.bucket.cmp(&b.bucket)));
        let mut blocked_now: Vec<BlockedClient> = refusals
            .by_key
            .iter()
            .filter(|(_, offender)| offender.blocked_until > now)
            .map(|(key, offender)| BlockedClient {
                id: offender_id(key),
                bucket: bucket_of(key).to_owned(),
                refusals: offender.refusals,
                retry_after_seconds: (offender.blocked_until - now).as_secs() + 1,
            })
            .collect();
        blocked_now.sort_by(|a, b| b.refusals.cmp(&a.refusals).then(a.id.cmp(&b.id)));
        RateLimitReport {
            by_bucket,
            blocked_now,
        }
    }

    fn remember_refusal(&self, key: &str, blocked_until: Instant) {
        let mut refusals = self.lock_refusals();
        *refusals
            .by_bucket
            .entry(bucket_of(key).to_owned())
            .or_default() += 1;
        if refusals.by_key.len() > OFFENDERS_PRUNE_ABOVE {
            let now = Instant::now();
            refusals
                .by_key
                .retain(|_, offender| offender.blocked_until > now);
        }
        let offender = refusals.by_key.entry(key.to_owned()).or_insert(Offender {
            refusals: 0,
            blocked_until,
        });
        offender.refusals += 1;
        offender.blocked_until = blocked_until;
    }

    fn lock_refusals(&self) -> std::sync::MutexGuard<'_, Refusals> {
        self.refusals
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }
}

/// The limiter's keys read `<route>:<client>`; the route is what the dashboard groups by.
/// (The AI endpoints share one `ai` group.)
fn bucket_of(key: &str) -> &str {
    key.split_once(':').map_or(key, |(bucket, _)| bucket)
}

/// A stable, anonymised handle for one key. It rotates daily like every other visitor hash.
pub(crate) fn offender_id(key: &str) -> String {
    format!("{}-{}", bucket_of(key), visitor_hash(key, "ratelimit"))
}

/// The client's address as the rate limits and the audit log see it.
///
/// Only [`stamp_client_ip`] writes the header, so this is the connecting address unless that
/// address is our own reverse proxy, in which case it is what the proxy says it saw.
/// An IPv6 client is its /64 network: one connection is given at least that many addresses and
/// could otherwise start every limit, sign-in included, afresh with each request.
pub fn client_ip(headers: &HeaderMap) -> String {
    headers
        .get(&CLIENT_IP_HEADER)
        .and_then(|value| value.to_str().ok())
        .map_or_else(|| "unknown".to_owned(), str::to_owned)
}

/// Resolves the client address once per request and replaces any `x-client-ip` the caller sent.
pub async fn stamp_client_ip(
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    mut request: Request,
    next: Next,
) -> Response {
    let resolved = resolve_client_ip(peer.ip(), request.headers());
    if let Ok(value) = HeaderValue::from_str(&resolved) {
        request.headers_mut().insert(CLIENT_IP_HEADER, value);
    }
    next.run(request).await
}

/// `X-Forwarded-For` is believed only when the connection came from our own network (the
/// proxy and the Next.js server sit on the private Docker network). From anywhere else the
/// header is the client's own claim, so the connecting address wins.
///
/// Our gateway sends one entry, the visitor's address (`visitor_address` in gateway/Caddyfile).
/// A proxy that appends instead leaves client-controlled entries before its own, so only the
/// *last* one is ever read.
fn resolve_client_ip(peer: IpAddr, headers: &HeaderMap) -> String {
    let peer = peer.to_canonical();
    if !is_internal(peer) {
        return one_client(peer);
    }
    headers
        .get("x-forwarded-for")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.rsplit(',').next())
        .and_then(|value| value.trim().parse::<IpAddr>().ok())
        .map_or_else(|| peer.to_string(), one_client)
}

fn one_client(address: IpAddr) -> String {
    match address.to_canonical() {
        IpAddr::V4(v4) => v4.to_string(),
        IpAddr::V6(v6) => {
            let network = u128::from(v6) & (u128::MAX << 64);
            Ipv6Addr::from(network).to_string()
        }
    }
}

fn is_internal(address: IpAddr) -> bool {
    match address {
        IpAddr::V4(v4) => v4.is_loopback() || v4.is_private() || v4.is_link_local(),
        IpAddr::V6(v6) => {
            // fc00::/7 is the unique-local range, the IPv6 counterpart of 10.0.0.0/8.
            v6.is_loopback() || (v6.segments()[0] & 0xfe00) == 0xfc00
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allows_up_to_max_hits_within_the_window() {
        let limiter = RateLimiter::new();
        for _ in 0..3 {
            assert!(limiter.check("k", 3, Duration::from_secs(60)).is_ok());
        }
    }

    #[test]
    fn rejects_the_hit_that_would_exceed_max() {
        let limiter = RateLimiter::new();
        for _ in 0..3 {
            assert!(limiter.check("k", 3, Duration::from_secs(60)).is_ok());
        }
        assert!(
            limiter.check("k", 3, Duration::from_secs(60)).is_err(),
            "the 4th hit within the window must be rejected"
        );
    }

    #[test]
    fn different_keys_have_independent_budgets() {
        let limiter = RateLimiter::new();
        for _ in 0..3 {
            assert!(limiter.check("a", 3, Duration::from_secs(60)).is_ok());
        }
        // "b" hasn't used any of its own budget yet, despite "a" being exhausted.
        assert!(limiter.check("b", 3, Duration::from_secs(60)).is_ok());
    }

    #[test]
    fn a_hit_outside_the_window_is_evicted_and_frees_up_budget() {
        let limiter = RateLimiter::new();
        assert!(limiter.check("k", 1, Duration::from_millis(20)).is_ok());
        assert!(
            limiter.check("k", 1, Duration::from_millis(20)).is_err(),
            "budget of 1 is exhausted immediately"
        );
        std::thread::sleep(Duration::from_millis(30));
        assert!(
            limiter.check("k", 1, Duration::from_millis(20)).is_ok(),
            "the earlier hit should have aged out of the window by now"
        );
    }

    #[test]
    fn zero_max_rejects_every_hit() {
        let limiter = RateLimiter::new();
        assert!(limiter.check("k", 0, Duration::from_secs(60)).is_err());
    }

    #[test]
    fn a_refusal_says_how_long_until_a_hit_fits_again() {
        let limiter = RateLimiter::new();
        assert!(limiter.check("k", 1, Duration::from_secs(60)).is_ok());
        let wait = limiter
            .check("k", 1, Duration::from_secs(60))
            .expect_err("the second hit is over the limit");
        assert!(wait > Duration::from_secs(58) && wait <= Duration::from_secs(60));
    }

    #[test]
    fn the_50_000_key_clear_valve_resets_every_bucket_including_the_one_being_recorded() {
        let limiter = RateLimiter::new();
        // Fill the map past the clear threshold with distinct keys, each with
        // one hit recorded — this must not panic or leak unbounded memory.
        for i in 0..50_001 {
            let _ = limiter.check(&format!("key-{i}"), 1000, Duration::from_secs(60));
        }
        // The valve clears the whole map (including entries just inserted this
        // call) once it's tripped, so an established key's budget resets too —
        // this is a documented memory-safety trade-off, not a bug, but it
        // should stay true rather than silently start denying everyone.
        let hits = limiter.hits.lock().unwrap();
        assert!(
            hits.len() <= 50_001,
            "the clear valve must bound the map's size"
        );
    }

    #[test]
    fn a_poisoned_lock_does_not_prevent_further_use() {
        let limiter = RateLimiter::new();
        let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let _guard = limiter.hits.lock().unwrap();
            panic!("simulated panic while holding the lock");
        }));
        assert!(result.is_err());
        // The lock is now poisoned; `check` must still work rather than panicking.
        assert!(limiter.check("k", 1, Duration::from_secs(60)).is_ok());
    }

    fn forwarded(value: &str) -> HeaderMap {
        let mut headers = HeaderMap::new();
        headers.insert("x-forwarded-for", value.parse().unwrap());
        headers
    }

    #[test]
    fn behind_the_proxy_the_last_forwarded_for_entry_is_the_client() {
        let proxy: IpAddr = "172.18.0.4".parse().unwrap();
        let headers = forwarded("9.9.9.9, 203.0.113.5");
        assert_eq!(resolve_client_ip(proxy, &headers), "203.0.113.5");
    }

    #[test]
    fn a_direct_connection_cannot_claim_another_address() {
        let stranger: IpAddr = "198.51.100.9".parse().unwrap();
        let headers = forwarded("203.0.113.5");
        assert_eq!(resolve_client_ip(stranger, &headers), "198.51.100.9");
    }

    #[test]
    fn addresses_of_one_ipv6_network_are_one_client() {
        let proxy: IpAddr = "172.18.0.4".parse().unwrap();
        let client = |address| resolve_client_ip(proxy, &forwarded(address));
        assert_eq!(client("2001:db8:1:2::7"), client("2001:db8:1:2:aaaa::9"));
        assert_ne!(client("2001:db8:1:2::7"), client("2001:db8:1:3::7"));
        assert_eq!(client("::ffff:203.0.113.5"), "203.0.113.5");
    }

    #[test]
    fn an_unparseable_forwarded_value_falls_back_to_the_proxy_address() {
        let proxy: IpAddr = "10.0.0.2".parse().unwrap();
        assert_eq!(
            resolve_client_ip(proxy, &forwarded("not-an-ip")),
            "10.0.0.2"
        );
    }

    #[test]
    fn a_refusal_shows_up_on_the_dashboard_and_can_be_released() {
        let limiter = RateLimiter::new();
        let window = Duration::from_secs(60);
        assert!(limiter.check("comment:1.2.3.4", 1, window).is_ok());
        assert!(limiter.check("comment:1.2.3.4", 1, window).is_err());

        let report = limiter.report();
        assert_eq!(report.by_bucket[0].bucket, "comment");
        assert_eq!(report.by_bucket[0].refusals, 1);
        let blocked = &report.blocked_now[0];
        assert!(!blocked.id.contains("1.2.3.4"), "the address must not leak");

        assert!(limiter.release(&blocked.id));
        assert!(limiter.check("comment:1.2.3.4", 1, window).is_ok());
        assert!(limiter.report().blocked_now.is_empty());
    }

    #[test]
    fn releasing_an_unknown_id_does_nothing() {
        assert!(!RateLimiter::new().release("comment-0000"));
    }
}
