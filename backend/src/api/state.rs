//! Shared router state: DB pool plus cross-cutting services.

use std::sync::Arc;

use axum::extract::FromRef;
use sqlx::PgPool;

use crate::infra::analytics::RequestLogWriter;
use crate::infra::cache::{CachedContentRepository, SharedContentRepo};
use crate::infra::notifications::NotificationHub;
use crate::infra::ratelimit::RateLimiter;
use crate::infra::repo::PgContentRepository;

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub notifications: NotificationHub,
    pub rate_limiter: Arc<RateLimiter>,
    pub request_log: RequestLogWriter,
    pub content_repo: SharedContentRepo,
}

impl AppState {
    pub fn new(pool: PgPool) -> Self {
        let request_log = RequestLogWriter::spawn(pool.clone());
        let content_repo = Arc::new(CachedContentRepository::new(PgContentRepository::new(
            pool.clone(),
        )));
        Self {
            pool,
            notifications: NotificationHub::new(),
            rate_limiter: Arc::new(RateLimiter::new()),
            request_log,
            content_repo,
        }
    }
}

impl FromRef<AppState> for SharedContentRepo {
    fn from_ref(state: &AppState) -> SharedContentRepo {
        state.content_repo.clone()
    }
}

impl FromRef<AppState> for RequestLogWriter {
    fn from_ref(state: &AppState) -> RequestLogWriter {
        state.request_log.clone()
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
