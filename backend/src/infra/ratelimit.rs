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
pub fn client_ip(headers: &HeaderMap) -> String {
    headers
        .get("x-forwarded-for")
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.split(',').next())
        .map(|value| value.trim().to_owned())
        .or_else(|| {
            headers
                .get("x-real-ip")
                .and_then(|value| value.to_str().ok())
                .map(str::to_owned)
        })
        .unwrap_or_else(|| "unknown".to_owned())
}
