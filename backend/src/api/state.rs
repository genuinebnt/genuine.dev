//! Shared router state: DB pool plus cross-cutting services.

use std::sync::Arc;

use axum::extract::FromRef;
use sqlx::PgPool;

use crate::infra::analytics::RequestLogWriter;
use crate::infra::cache::{
    CachedContentRepository, CachedSiteSettingsRepository, SharedContentRepo,
    SharedSiteSettingsRepo,
};
use crate::infra::docker::DockerClient;
use crate::infra::login_guard::LoginGuard;
use crate::infra::notifications::NotificationHub;
use crate::infra::ratelimit::RateLimiter;
use crate::infra::repo::{PgContentRepository, PgSiteSettingsRepository};
use crate::infra::system_metrics::SystemMetrics;

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub notifications: NotificationHub,
    pub rate_limiter: Arc<RateLimiter>,
    pub login_guard: Arc<LoginGuard>,
    pub request_log: RequestLogWriter,
    pub content_repo: SharedContentRepo,
    pub site_settings: SharedSiteSettingsRepo,
    pub system_metrics: SystemMetrics,
    /// `None` when the Docker socket isn't mounted into this container.
    pub docker: Option<DockerClient>,
}

impl AppState {
    pub fn new(pool: PgPool) -> Self {
        let request_log = RequestLogWriter::spawn(pool.clone());
        let content_repo = Arc::new(CachedContentRepository::new(PgContentRepository::new(
            pool.clone(),
        )));
        let site_settings = Arc::new(CachedSiteSettingsRepository::new(
            PgSiteSettingsRepository::new(pool.clone()),
        ));
        Self {
            pool,
            notifications: NotificationHub::new(),
            rate_limiter: Arc::new(RateLimiter::new()),
            login_guard: Arc::new(LoginGuard::new()),
            request_log,
            content_repo,
            site_settings,
            system_metrics: SystemMetrics::spawn(),
            docker: DockerClient::from_env(),
        }
    }
}

impl FromRef<AppState> for Arc<LoginGuard> {
    fn from_ref(state: &AppState) -> Arc<LoginGuard> {
        state.login_guard.clone()
    }
}

impl FromRef<AppState> for SystemMetrics {
    fn from_ref(state: &AppState) -> SystemMetrics {
        state.system_metrics.clone()
    }
}

impl FromRef<AppState> for Option<DockerClient> {
    fn from_ref(state: &AppState) -> Option<DockerClient> {
        state.docker.clone()
    }
}

impl FromRef<AppState> for SharedContentRepo {
    fn from_ref(state: &AppState) -> SharedContentRepo {
        state.content_repo.clone()
    }
}

impl FromRef<AppState> for SharedSiteSettingsRepo {
    fn from_ref(state: &AppState) -> SharedSiteSettingsRepo {
        state.site_settings.clone()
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
