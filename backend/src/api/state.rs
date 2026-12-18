//! Shared router state: DB pool plus cross-cutting services.

use std::sync::Arc;

use axum::extract::FromRef;
use sqlx::PgPool;

use agent_runtime::hub::Hub as AgentHub;

use crate::infra::ai::reindex::Reindexer;
use crate::infra::analytics::RequestLogWriter;
use crate::infra::analytics_live::LiveHub;
use crate::infra::cache::{
    CachedContentRepository, CachedSiteSettingsRepository, SharedContentRepo,
    SharedSiteSettingsRepo,
};
use crate::infra::deploy_agent::DeployAgentClient;
use crate::infra::deploy_dispatch::GithubDeployTrigger;
use crate::infra::github_publish::GithubPublisher;
use crate::infra::linkcheck::LinkChecker;
use crate::infra::login_guard::LoginGuard;
use crate::infra::notifications::NotificationHub;
use crate::infra::ratelimit::RateLimiter;
use crate::infra::repo::{PgContentRepository, PgSiteSettingsRepository};
use crate::infra::runner::RunnerClient;
use crate::infra::system_metrics::SystemMetrics;

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub notifications: NotificationHub,
    pub live_analytics: LiveHub,
    pub rate_limiter: Arc<RateLimiter>,
    pub login_guard: Arc<LoginGuard>,
    pub request_log: RequestLogWriter,
    pub content_repo: SharedContentRepo,
    pub site_settings: SharedSiteSettingsRepo,
    pub system_metrics: SystemMetrics,
    pub reindexer: Reindexer,
    pub link_checker: Arc<LinkChecker>,
    /// `None` when `RUNNER_URL`/`RUNNER_TOKEN` are unset: code blocks then cannot run.
    pub code_runner: Option<RunnerClient>,
    pub github_publisher: GithubPublisher,
    /// `None` when `DEPLOY_AGENT_TOKEN` is unset: the Deploy panel then says the agent is not set up.
    pub deploy_agent: Option<DeployAgentClient>,
    pub deploy_dispatch: Option<GithubDeployTrigger>,
    /// The assistant's runs that are live in this process.
    pub agent_hub: AgentHub,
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
        let github_publisher = GithubPublisher::new(pool.clone(), content_repo.clone());
        Self {
            pool,
            notifications: NotificationHub::new(),
            live_analytics: LiveHub::new(),
            rate_limiter: Arc::new(RateLimiter::new()),
            login_guard: Arc::new(LoginGuard::new()),
            request_log,
            content_repo,
            site_settings,
            system_metrics: SystemMetrics::spawn(),
            reindexer: Reindexer::default(),
            link_checker: Arc::new(LinkChecker::new(crate::config::site_url())),
            code_runner: RunnerClient::from_env(),
            github_publisher,
            deploy_agent: DeployAgentClient::from_env(),
            deploy_dispatch: GithubDeployTrigger::from_env(),
            agent_hub: AgentHub::new(),
        }
    }
}

impl FromRef<AppState> for AgentHub {
    fn from_ref(state: &AppState) -> AgentHub {
        state.agent_hub.clone()
    }
}

impl FromRef<AppState> for Arc<LoginGuard> {
    fn from_ref(state: &AppState) -> Arc<LoginGuard> {
        state.login_guard.clone()
    }
}

impl FromRef<AppState> for Arc<LinkChecker> {
    fn from_ref(state: &AppState) -> Arc<LinkChecker> {
        state.link_checker.clone()
    }
}

impl FromRef<AppState> for Option<RunnerClient> {
    fn from_ref(state: &AppState) -> Option<RunnerClient> {
        state.code_runner.clone()
    }
}

impl FromRef<AppState> for SystemMetrics {
    fn from_ref(state: &AppState) -> SystemMetrics {
        state.system_metrics.clone()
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

impl FromRef<AppState> for LiveHub {
    fn from_ref(state: &AppState) -> LiveHub {
        state.live_analytics.clone()
    }
}

impl FromRef<AppState> for Reindexer {
    fn from_ref(state: &AppState) -> Reindexer {
        state.reindexer.clone()
    }
}

impl FromRef<AppState> for GithubPublisher {
    fn from_ref(state: &AppState) -> GithubPublisher {
        state.github_publisher.clone()
    }
}

impl FromRef<AppState> for Option<DeployAgentClient> {
    fn from_ref(state: &AppState) -> Option<DeployAgentClient> {
        state.deploy_agent.clone()
    }
}

impl FromRef<AppState> for Option<GithubDeployTrigger> {
    fn from_ref(state: &AppState) -> Option<GithubDeployTrigger> {
        state.deploy_dispatch.clone()
    }
}
