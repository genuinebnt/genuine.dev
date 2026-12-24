//! Shared router state: DB pool plus cross-cutting services.

use std::sync::Arc;
use std::time::Duration;

use axum::extract::FromRef;
use sqlx::PgPool;

use agent_runtime::capacity::Capacity;
use agent_runtime::hub::{FrameLog, Hub as AgentHub};
use agent_runtime::stall::StallMonitor;

use crate::api::agent_waiting::WaitingBell;
use crate::api::discussions::{Comments, SharedComments};
use crate::api::glossary::KeptGlossary;
use crate::infra::agent::domains::AgentDomains;
use crate::infra::agent::frame_log::PgFrameLog;
use crate::infra::agent::stores::Stores;
use crate::infra::ai::reindex::Reindexer;
use crate::infra::analytics::RequestLogWriter;
use crate::infra::analytics_live::LiveHub;
use crate::infra::books::BookShelf;
use crate::infra::cache::{
    CachedContentRepository, CachedSiteSettingsRepository, SharedContentRepo,
    SharedSiteSettingsRepo,
};
use crate::infra::db;
use crate::infra::deploy_agent::DeployAgentClient;
use crate::infra::drafting::worker::Drafting;
use crate::infra::edge_copies::EdgeCopies;
use crate::infra::gateway_notes::GatewayNotes;
use crate::infra::github_app::Github;
use crate::infra::github_publish::GithubPublisher;
use crate::infra::jobs::Jobs;
use crate::infra::linkcheck::LinkChecker;
use crate::infra::login_guard::LoginGuard;
use crate::infra::notifications::NotificationHub;
use crate::infra::outline::KeptOutlines;
use crate::infra::passkeys::Challenges;
use crate::infra::ratelimit::RateLimiter;
use crate::infra::repo::{PgContentRepository, PgSiteSettingsRepository};
use crate::infra::runner::RunnerClient;
use crate::infra::search_index::KeptSearchIndex;
use crate::infra::system_metrics::SystemMetrics;

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    /// The connections assistant runs use, so they can never hold the ones pages need.
    pub run_pool: RunPool,
    /// What the assistant keeps.
    pub stores: Stores,
    /// The same stores over the runs' connections.
    pub run_stores: Stores,
    pub notifications: NotificationHub,
    pub live_analytics: LiveHub,
    pub rate_limiter: Arc<RateLimiter>,
    pub login_guard: Arc<LoginGuard>,
    /// Open passkey ceremonies: one-time challenges the browser must sign.
    pub passkey_challenges: Arc<Challenges>,
    pub request_log: RequestLogWriter,
    pub content_repo: SharedContentRepo,
    pub site_settings: SharedSiteSettingsRepo,
    pub system_metrics: SystemMetrics,
    pub reindexer: Reindexer,
    pub jobs: Jobs,
    pub drafting: Drafting,
    /// EPUB books already made, for the next reader who asks.
    pub books: BookShelf,
    /// What ⌘K searches in the browser, until a published page changes.
    pub search_index: KeptSearchIndex,
    pub glossary: KeptGlossary,
    pub outlines: KeptOutlines,
    pub link_checker: Arc<LinkChecker>,
    /// `None` when `RUNNER_URL`/`RUNNER_TOKEN` are unset: code blocks then cannot run.
    pub code_runner: Option<RunnerClient>,
    pub github_publisher: GithubPublisher,
    /// Comments under posts, kept in GitHub Discussions.
    pub comments: SharedComments,
    /// `None` when `DEPLOY_AGENT_TOKEN` is unset: the Deploy panel then says the agent is not set up.
    pub deploy_agent: Option<DeployAgentClient>,
    /// The owner's assistant runs that are live in this process.
    pub agent_hub: AgentHub,
    /// Rung when a message is left to be started later.
    pub waiting_bell: WaitingBell,
    /// The guests' helper runs, counted apart so visitors can never use up the owner's share.
    pub guest_hub: GuestHub,
    /// What the assistants may use, read from the JSON contracts once at boot.
    pub agent_domains: Arc<AgentDomains>,
    /// How long the async workers have gone without running a task, for the Capacity page.
    pub stall_monitor: StallMonitor,
    /// Copies of the public pages kept near the readers. None are until `server::run` says where.
    pub edge_copies: EdgeCopies,
    /// What the gateway goes by when it answers for this server.
    pub gateway_notes: GatewayNotes,
}

/// How many of the owner's runs may be live at once. Runs mostly wait on the provider, but each holds a conversation in
/// memory and the server is 2 vCPU with 4 GB (plan §62 B8).
const OWNER_LIVE_RUNS: usize = 4;
/// How many guest runs may be live at once, across all visitors.
const GUEST_LIVE_RUNS: usize = 6;
/// How many visitors may wait for a guest slot at once; the next one is told to try again.
const GUEST_QUEUE_DEPTH: usize = 8;
/// How long a visitor waits for a slot before the helper says it is busy. Short, because they are watching a spinner.
const GUEST_QUEUE_PATIENCE: Duration = Duration::from_secs(15);
/// How often the visitor at the front of the line looks for a free slot.
const GUEST_QUEUE_POLL: Duration = Duration::from_millis(250);
/// What the owner's runs' frames may weigh together (plan §37.4: 96 MB for runs in an API held to 256 MB, split by audience).
const OWNER_RUN_MEMORY_BYTES: usize = 64 * 1024 * 1024;
/// What the guests' runs' frames may weigh together.
const GUEST_RUN_MEMORY_BYTES: usize = 32 * 1024 * 1024;

/// The owner's classes: the owner's own questions may use every slot, work they review fewer, and background work one, so
/// one slot is always free for the next question.
fn owner_capacity() -> Capacity {
    Capacity {
        total: OWNER_LIVE_RUNS,
        per_class: [OWNER_LIVE_RUNS, 3, 2, 1],
        reserved_for_interactive: 1,
        memory_bytes: OWNER_RUN_MEMORY_BYTES,
    }
}

/// The hub for guest runs; a type of its own so a handler cannot take the owner's hub by mistake.
#[derive(Clone)]
pub struct GuestHub(pub AgentHub);

/// The connections of assistant runs; a type of its own so a handler says which of the two it takes.
#[derive(Clone)]
pub struct RunPool(pub PgPool);

impl AppState {
    pub fn new(pool: PgPool) -> Self {
        let runs = db::for_runs(&pool);
        let request_log = RequestLogWriter::spawn(pool.clone());
        let content_repo = Arc::new(CachedContentRepository::new(PgContentRepository::new(
            pool.clone(),
        )));
        let site_settings = Arc::new(CachedSiteSettingsRepository::new(
            PgSiteSettingsRepository::new(pool.clone()),
        ));
        let jobs = Jobs::new(pool.clone());
        let github_publisher = GithubPublisher::new(pool.clone(), content_repo.clone());
        // The contracts are embedded in the binary and a test builds them, so a failure here is a broken build.
        let agent_domains = Arc::new(
            AgentDomains::load(&runs, &crate::config::agent_domain_settings())
                .expect("the built-in agent contracts are accepted"),
        );
        let drafting = Drafting::new(runs.clone(), agent_domains.clone());
        let decisions = agent_domains.governor().decisions().clone();
        let frame_log: Arc<dyn FrameLog> = Arc::new(PgFrameLog::spawn(runs.clone()));
        Self {
            stores: Stores::postgres(&pool),
            run_stores: Stores::postgres(&runs),
            pool,
            run_pool: RunPool(runs),
            notifications: NotificationHub::new(),
            live_analytics: LiveHub::new(),
            rate_limiter: Arc::new(RateLimiter::new()),
            login_guard: Arc::new(LoginGuard::new()),
            passkey_challenges: Arc::new(Challenges::default()),
            request_log,
            content_repo,
            site_settings,
            system_metrics: SystemMetrics::spawn(),
            reindexer: Reindexer::default(),
            jobs,
            drafting,
            books: BookShelf::default(),
            search_index: KeptSearchIndex::default(),
            glossary: KeptGlossary::default(),
            outlines: KeptOutlines::default(),
            link_checker: Arc::new(LinkChecker::new(crate::config::site_url())),
            code_runner: RunnerClient::from_env(),
            github_publisher,
            comments: Arc::new(Comments::new(
                Github::new(
                    crate::config::github_api_url(),
                    crate::config::github_web_url(),
                )
                .expect("the GitHub client needs no configuration that can be wrong"),
            )),
            deploy_agent: DeployAgentClient::from_env(),
            agent_hub: AgentHub::with_capacity(owner_capacity(), decisions.clone())
                .with_frame_log(frame_log.clone()),
            waiting_bell: WaitingBell::default(),
            guest_hub: GuestHub(
                AgentHub::with_capacity(
                    Capacity {
                        memory_bytes: GUEST_RUN_MEMORY_BYTES,
                        ..Capacity::flat(GUEST_LIVE_RUNS)
                    },
                    decisions,
                )
                .with_waiting_room(GUEST_QUEUE_DEPTH, GUEST_QUEUE_PATIENCE, GUEST_QUEUE_POLL)
                .with_frame_log(frame_log),
            ),
            agent_domains,
            stall_monitor: StallMonitor::spawn(),
            edge_copies: EdgeCopies::default(),
            gateway_notes: GatewayNotes::in_folder(crate::config::gateway_notes_dir()),
        }
    }

    /// The same state for the routes an assistant's tools call: they query on the runs' connections. The caches stay
    /// shared, so a change made here is seen by pages at once.
    pub fn for_runs(&self) -> Self {
        Self {
            pool: self.run_pool.0.clone(),
            stores: self.run_stores.clone(),
            ..self.clone()
        }
    }
}

impl FromRef<AppState> for Stores {
    fn from_ref(state: &AppState) -> Stores {
        state.stores.clone()
    }
}

impl FromRef<AppState> for BookShelf {
    fn from_ref(state: &AppState) -> BookShelf {
        state.books.clone()
    }
}

impl FromRef<AppState> for AgentHub {
    fn from_ref(state: &AppState) -> AgentHub {
        state.agent_hub.clone()
    }
}

impl FromRef<AppState> for WaitingBell {
    fn from_ref(state: &AppState) -> WaitingBell {
        state.waiting_bell.clone()
    }
}

impl FromRef<AppState> for EdgeCopies {
    fn from_ref(state: &AppState) -> EdgeCopies {
        state.edge_copies.clone()
    }
}

impl FromRef<AppState> for StallMonitor {
    fn from_ref(state: &AppState) -> StallMonitor {
        state.stall_monitor.clone()
    }
}

impl FromRef<AppState> for GuestHub {
    fn from_ref(state: &AppState) -> GuestHub {
        state.guest_hub.clone()
    }
}

impl FromRef<AppState> for Arc<AgentDomains> {
    fn from_ref(state: &AppState) -> Arc<AgentDomains> {
        state.agent_domains.clone()
    }
}

impl FromRef<AppState> for Arc<Challenges> {
    fn from_ref(state: &AppState) -> Arc<Challenges> {
        state.passkey_challenges.clone()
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

impl FromRef<AppState> for KeptOutlines {
    fn from_ref(state: &AppState) -> KeptOutlines {
        state.outlines.clone()
    }
}

impl FromRef<AppState> for KeptGlossary {
    fn from_ref(state: &AppState) -> KeptGlossary {
        state.glossary.clone()
    }
}

impl FromRef<AppState> for KeptSearchIndex {
    fn from_ref(state: &AppState) -> KeptSearchIndex {
        state.search_index.clone()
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

impl FromRef<AppState> for RunPool {
    fn from_ref(state: &AppState) -> RunPool {
        state.run_pool.clone()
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

impl FromRef<AppState> for SharedComments {
    fn from_ref(state: &AppState) -> SharedComments {
        state.comments.clone()
    }
}

impl FromRef<AppState> for Option<DeployAgentClient> {
    fn from_ref(state: &AppState) -> Option<DeployAgentClient> {
        state.deploy_agent.clone()
    }
}
