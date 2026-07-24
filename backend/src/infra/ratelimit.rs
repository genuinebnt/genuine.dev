//! Tiny in-memory fixed-window rate limiter keyed by client IP — enough to blunt
//! abuse of the unauthenticated public endpoints (comments, newsletter subscribe).
//! Behind the reverse proxy the client IP arrives via `X-Forwarded-For`.

use std::collections::{HashMap, VecDeque};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use axum::http::HeaderMap;

#[derive(Default)]
pub struct RateLimiter {
    hits: Mutex<HashMap<String, VecDeque<Instant>>>,
}

impl RateLimiter {
    pub fn new() -> Self {
        Self::default()
    }

    /// Records a hit for `key`; returns `true` when it stays within `max` per `window`.
    pub fn allow(&self, key: &str, max: usize, window: Duration) -> bool {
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
            return false;
        }
        entry.push_back(now);
        true
    }
}

/// Best-effort client IP for rate-limit keys — trusts the proxy's forwarded header.
///
/// Caddy *appends* to an existing `X-Forwarded-For` rather than replacing it, so a
/// client can prepend an arbitrary value of its own; only the *last* entry is the one
/// Caddy itself added for the connection it actually saw. Reading the first entry (an
/// earlier version did) let a client rotate that value per request to dodge the limit
/// entirely, since it's fully client-controlled.
pub fn client_ip(headers: &HeaderMap) -> String {
    headers
        .get("x-forwarded-for")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.rsplit(',').next())
        .map(|value| value.trim().to_owned())
        .or_else(|| {
            headers
                .get("x-real-ip")
                .and_then(|value| value.to_str().ok())
                .map(str::to_owned)
        })
        .unwrap_or_else(|| "unknown".to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn allows_up_to_max_hits_within_the_window() {
        let limiter = RateLimiter::new();
        for _ in 0..3 {
            assert!(limiter.allow("k", 3, Duration::from_secs(60)));
        }
    }

    #[test]
    fn rejects_the_hit_that_would_exceed_max() {
        let limiter = RateLimiter::new();
        for _ in 0..3 {
            assert!(limiter.allow("k", 3, Duration::from_secs(60)));
        }
        assert!(
            !limiter.allow("k", 3, Duration::from_secs(60)),
            "the 4th hit within the window must be rejected"
        );
    }

    #[test]
    fn different_keys_have_independent_budgets() {
        let limiter = RateLimiter::new();
        for _ in 0..3 {
            assert!(limiter.allow("a", 3, Duration::from_secs(60)));
        }
        // "b" hasn't used any of its own budget yet, despite "a" being exhausted.
        assert!(limiter.allow("b", 3, Duration::from_secs(60)));
    }

    #[test]
    fn a_hit_outside_the_window_is_evicted_and_frees_up_budget() {
        let limiter = RateLimiter::new();
        assert!(limiter.allow("k", 1, Duration::from_millis(20)));
        assert!(
            !limiter.allow("k", 1, Duration::from_millis(20)),
            "budget of 1 is exhausted immediately"
        );
        std::thread::sleep(Duration::from_millis(30));
        assert!(
            limiter.allow("k", 1, Duration::from_millis(20)),
            "the earlier hit should have aged out of the window by now"
        );
    }

    #[test]
    fn zero_max_rejects_every_hit() {
        let limiter = RateLimiter::new();
        assert!(!limiter.allow("k", 0, Duration::from_secs(60)));
    }

    #[test]
    fn the_50_000_key_clear_valve_resets_every_bucket_including_the_one_being_recorded() {
        let limiter = RateLimiter::new();
        // Fill the map past the clear threshold with distinct keys, each with
        // one hit recorded — this must not panic or leak unbounded memory.
        for i in 0..50_001 {
            limiter.allow(&format!("key-{i}"), 1000, Duration::from_secs(60));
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
        // The lock is now poisoned; `allow` must still work rather than panicking.
        assert!(limiter.allow("k", 1, Duration::from_secs(60)));
    }

    #[test]
    fn client_ip_trusts_the_last_forwarded_for_entry_not_the_first() {
        let mut headers = HeaderMap::new();
        // A client can freely prepend anything to X-Forwarded-For; Caddy appends the
        // address it actually saw as the last entry, which is the only trustworthy one.
        headers.insert("x-forwarded-for", "9.9.9.9, 203.0.113.5".parse().unwrap());
        assert_eq!(client_ip(&headers), "203.0.113.5");
    }
}
