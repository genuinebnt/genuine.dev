//! Shared router state: DB pool plus cross-cutting services.

use std::sync::Arc;

use axum::extract::FromRef;
use sqlx::PgPool;

use crate::infra::notifications::NotificationHub;
use crate::infra::ratelimit::RateLimiter;

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub notifications: NotificationHub,
    pub rate_limiter: Arc<RateLimiter>,
}

impl AppState {
    pub fn new(pool: PgPool) -> Self {
        Self {
            pool,
            notifications: NotificationHub::new(),
            rate_limiter: Arc::new(RateLimiter::new()),
        }
    }
}

impl FromRef<AppState> for Arc<RateLimiter> {
    fn from_ref(state: &AppState) -> Arc<RateLimiter> {
        state.rate_limiter.clone()
    }
}

impl FromRef<AppState> for PgPool {
    fn from_ref(state: &AppState) -> PgPool {
        state.pool.clone()
    }
}

impl FromRef<AppState> for NotificationHub {
    fn from_ref(state: &AppState) -> NotificationHub {
        state.notifications.clone()
    }
}
