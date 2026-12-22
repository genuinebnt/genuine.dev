//! The assistant as this app assembles it: tools, spec, budget gate and model, behind one call.

use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::Instant;

use agent_core::{Config, DetectorConfig, Message, Policy, Provenance, Role};
use agent_domain::Quota;
use agent_ports::{
    Admission, Admit, BoxFuture, ChunkSink, Clock, ModelError, ModelPort, ModelRequest,
    ModelResponse,
};
use agent_runtime::activity::OwnerActivity;
use agent_runtime::capacity::Class;
use agent_runtime::card_scrub::CardScrubber;
use agent_runtime::hooks::{Audit, Hooks, Scrubber, TracingAudit};
use agent_runtime::limit::Limited;
use agent_runtime::router::Escalating;
use agent_runtime::{Runtime, Tools};
use agent_store_postgres::PgRunStore;
use sqlx::PgPool;

use super::domains::Roster;
use super::governor::Governor;
use super::quota;
use crate::app::ports::AiUsage;
use crate::domain::{AiFeature, AiSettings};
use crate::error::AppError;
use crate::infra::ai::resolve_api_key;
use crate::infra::ai_usage::{self, CallKind};

/// Verbs no tool name may start with: the app never gives the assistant these (docs/AGENT-COMPANION.md §8).
pub const RESERVED_VERBS: &[&str] = &["publish", "schedule", "delete", "send", "deploy"];

/// Whose tools a run has (docs/AGENT-PLAN.md §42.1). A request is the owner's or anyone else's, mapped once, at the edge.
/// The third is nobody's request: the helper that reads the web, kept apart so that nothing of the owner's is within its
/// reach.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Audience {
    /// The signed-in owner.
    Admin,
    /// Anyone else reading the site.
    Guest,
    /// The owner's helper that reads the web (`web.research`).
    Researcher,
}

impl Audience {
    pub const ALL: [Audience; 3] = [Audience::Admin, Audience::Guest, Audience::Researcher];

    /// The switch and monthly cap this audience's runs answer to.
    pub fn feature(self) -> AiFeature {
        match self {
            Audience::Admin | Audience::Researcher => AiFeature::Agent,
            Audience::Guest => AiFeature::Companion,
        }
    }

    /// The name the contracts use for this audience.
    pub fn name(self) -> &'static str {
        match self {
            Audience::Admin => "admin",
            Audience::Guest => "guest",
            Audience::Researcher => "researcher",
        }
    }

    /// The agent, in the `assistant` contract, that serves this audience.
    pub fn agent_name(self) -> &'static str {
        match self {
            Audience::Admin => "assistant",
            Audience::Guest => "reader",
            Audience::Researcher => "researcher",
        }
    }
}

/// Time on a clock that never goes backwards, counted from when the process asked for it, or, for a run carried on after a
/// restart, from where its log stopped.
pub struct MonotonicClock {
    started: Instant,
    before_ms: AtomicU64,
}

impl MonotonicClock {
    fn new() -> Self {
        Self {
            started: Instant::now(),
            before_ms: AtomicU64::new(0),
        }
    }
}

impl Clock for MonotonicClock {
    fn now_ms(&self) -> u64 {
        let here = u64::try_from(self.started.elapsed().as_millis()).unwrap_or(u64::MAX);
        self.before_ms.load(Ordering::Relaxed).saturating_add(here)
    }

    fn carry_on_from(&self, at_ms: u64) {
        self.before_ms.store(at_ms, Ordering::Relaxed);
    }
}

/// Asks the same switch and monthly cap every other AI feature answers to, then the audience's own daily quota, before
/// each model call.
pub struct HostAdmission {
    pool: PgPool,
    feature: AiFeature,
    audience: Audience,
    quota: Quota,
    class: Class,
    activity: Arc<OwnerActivity>,
}

impl Admission for HostAdmission {
    async fn admit(&self, _run: agent_core::RunId, _step: u32) -> Admit {
        // Work nobody is waiting for holds still while the owner types, here at a step boundary where it is safe to stop.
        if self.class == Class::Background {
            self.activity.wait_until_quiet().await;
        }
        if ai_usage::admit(&self.pool, self.feature).await.is_err() {
            return Admit::Denied;
        }
        if quota::admit_step(&self.pool, self.audience, &self.quota).await {
            Admit::Allowed
        } else {
            Admit::Denied
        }
    }
}

/// Writes every model call into the AI usage log as it happens, so the cap sees a run's spend while the run is going.
pub struct MeteredModel<M> {
    inner: M,
    pool: PgPool,
    feature: AiFeature,
}

impl<M: ModelPort> ModelPort for MeteredModel<M> {
    fn complete<'a>(
        &'a self,
        request: ModelRequest,
        sink: &'a mut dyn ChunkSink,
    ) -> BoxFuture<'a, Result<ModelResponse, ModelError>> {
        Box::pin(async move {
            let step = request.step;
            let response = self.inner.complete(request, sink).await?;
            let usage = AiUsage {
                input_tokens: response.usage.input_tokens,
                output_tokens: response.usage.output_tokens,
                // Millionths of a dollar fit a float exactly far beyond any real cost.
                cost_usd: Some(response.usage.cost_micros as f64 / 1_000_000.0),
                cache_read_tokens: response.usage.cache_read_tokens,
                cache_write_tokens: response.usage.cache_write_tokens,
            };
            ai_usage::record(
                &self.pool,
                CallKind::Feature(self.feature),
                &format!("assistant step {step}"),
                &usage,
            )
            .await;
            Ok(response)
        })
    }
}

/// The runtime type the app drives.
pub type AssistantRuntime =
    Runtime<MeteredModel<Limited<Escalating>>, Arc<PgRunStore>, HostAdmission, MonotonicClock>;

/// Everything one run needs.
pub struct Assistant {
    /// The driver, with its model, store, gate and tools.
    pub runtime: Arc<AssistantRuntime>,
    /// The role, limits, policy and registry the run is held to.
    pub config: Config,
    /// What the run is for, which decides how much of the host it may take.
    pub class: Class,
    system_prompt: String,
}

impl Assistant {
    /// The messages that open a run: the audience's system prompt, the `notes` the owner asked it to keep in mind, the
    /// `earlier` questions and answers of its thread, then the `prompt`, with the `open_work` the owner has in front of them
    /// (a draft in the editor) ahead of it in the same message: background for this turn, never stored in the thread.
    /// `asker` marks who wrote the questions (`None` when the model wrote it, as a helper's task is).
    pub fn opening(
        &self,
        asker: Option<Provenance>,
        notes: Option<&str>,
        open_work: Option<&str>,
        earlier: &[(String, String)],
        prompt: &str,
    ) -> Vec<Message> {
        let said_by = |text: &str| match asker {
            Some(provenance) => Message::sourced(Role::User, provenance, text),
            None => Message::text(Role::User, text),
        };
        let mut messages = vec![Message::sourced(
            Role::System,
            Provenance::System,
            self.system_prompt.as_str(),
        )];
        if let Some(notes) = notes {
            messages.push(Message::sourced(Role::System, Provenance::System, notes));
        }
        for (question, answer) in earlier {
            messages.push(said_by(question));
            messages.push(Message::text(Role::Assistant, answer.as_str()));
        }
        // In the question's own message: every system message becomes part of the preamble (agent-model-rig), where a long
        // thread's earlier answers would outweigh it, and "this draft" must mean the one that is open now.
        let question = question_with(open_work, prompt);
        messages.push(said_by(&question));
        messages
    }
}

/// The question as the model reads it: with what the owner has open ahead of it, when there is something.
fn question_with(open_work: Option<&str>, prompt: &str) -> String {
    match open_work.filter(|work| !work.trim().is_empty()) {
        Some(work) => format!(
            "The owner has this open in front of them right now (background for the question below; \"this draft\" means it; do not repeat it back):\n---\n{}\n---\n\nQuestion: {prompt}",
            work.trim()
        ),
        None => prompt.to_owned(),
    }
}

fn config_error(what: &str, error: impl std::fmt::Display) -> AppError {
    AppError::Config(format!("the assistant's {what} is invalid: {error}"))
}

/// How many proposals in a row the verifier turns back before an agent that may move up a size asks the next one for its next step.
const ESCALATE_AFTER_REJECTIONS: usize = 2;

/// The model that judges proposals, on the route the owner gave the `verifier` agent (its contract's own otherwise), and
/// metered like every other call. None when the critic is switched off, no route is left, or the model cannot be built: the
/// rules still run, and the proposal is never held up by a fault in the critic.
fn critic_model(
    pool: &PgPool,
    models: &agent_runtime::router::Models,
    roster: &Roster,
    chosen: &super::route_choice::Choices,
    offered: &[&str],
    routes_off: &std::collections::BTreeSet<String>,
) -> Option<Arc<dyn ModelPort>> {
    let (own_primary, own_fallback) = roster.critic_route.as_ref()?;
    let (primary, fallback) = super::route_choice::effective(
        super::verify::AGENT,
        own_primary,
        own_fallback,
        chosen,
        offered,
    );
    let (primary, fallback) =
        super::route_choice::without_switched_off(primary, fallback, routes_off)?;
    let chain = models.chain(&primary, &fallback).ok()?;
    Some(Arc::new(MeteredModel {
        inner: chain,
        pool: pool.clone(),
        feature: AiFeature::Agent,
    }))
}

/// The route names of the owner's main model and of the small one.
const MAIN_ROUTE: &str = "balanced";
pub const SMALL_ROUTE: &str = "fast";

/// `only` as a run's whole route, refused when it names the small model and there is none apart from the main one, so
/// "Use small model" never quietly asks the model that just failed.
fn one_route(models: &agent_runtime::router::Models, only: &str) -> Result<String, AppError> {
    let same_as_main = models
        .get(only)
        .zip(models.get(MAIN_ROUTE))
        .is_some_and(|(model, main)| Arc::ptr_eq(&model, &main));
    if only == SMALL_ROUTE && same_as_main {
        return Err(AppError::Validation(
            "No small model is set up. Add one in Settings → AI.".to_owned(),
        ));
    }
    Ok(only.to_owned())
}

/// Builds the assistant for `audience` from its roster (what the contracts give that audience) and the provider settings.
/// Its runs are of `class`, and share `governor`'s limit on model calls and its view of whether the owner is typing.
pub async fn assemble(
    pool: &PgPool,
    settings: &AiSettings,
    audience: Audience,
    roster: Roster,
    class: Class,
    governor: &Governor,
) -> Result<Assistant, AppError> {
    let route = &roster.agent.route;
    let extras = crate::infra::ai::load_extra_models(pool).await?;
    let models = super::models_from_settings(
        settings,
        &extras,
        Arc::new(super::files::PgFiles(pool.clone())),
    )
    .await?
    .guarded(governor.breakers().clone());
    // The owner may have chosen another model, and a fallback, for their own agents; visitors' agents keep what their contract says.
    let chosen = match audience {
        Audience::Admin | Audience::Researcher => super::route_choice::load(pool).await,
        Audience::Guest => Default::default(),
    };
    let offered: Vec<&str> = models.names().collect();
    // A model on for only a share of runs is decided once, here, when the run's assistant is built.
    let routes_off = roster
        .switches
        .routes_off_for(uuid::Uuid::new_v4().as_u128());
    let (primary, fallback) = match roster.only_route {
        Some(only) => (one_route(&models, only)?, Vec::new()),
        None => super::route_choice::effective(
            &roster.agent.name,
            &route.primary,
            &route.fallback,
            &chosen,
            &offered,
        ),
    };
    // A model the owner switched off is skipped for everyone's agents, visitors' included.
    let (primary, fallback) =
        super::route_choice::without_switched_off(primary, fallback, &routes_off).ok_or_else(
            || {
                config_error(
                    "model route",
                    "every model this agent may use is switched off in Settings > AI",
                )
            },
        )?;
    let usual = models
        .chain(&primary, &fallback)
        .map_err(|error| config_error("model route", error))?;
    // An agent the owner allowed to move up a size asks the next one for a step when its tools have failed twice in a row.
    let stronger = if chosen.escalate.contains(&roster.agent.name) {
        let sizes = extras
            .iter()
            .map(|extra| (extra.route.clone(), extra.tier))
            .collect();
        super::route_choice::one_size_up(&primary, &sizes)
            .filter(|route| !routes_off.contains(*route))
            .and_then(|route| models.chain(route, &[]).ok())
    } else {
        None
    };
    let model = Escalating::new(usual, stronger, ESCALATE_AFTER_REJECTIONS);
    let checker = match audience {
        Audience::Admin => Some(Arc::new(super::verify::Checker::new(critic_model(
            pool,
            &models,
            &roster,
            &chosen,
            &offered,
            &routes_off,
        ))) as Arc<dyn agent_ports::Verifier>),
        // Neither can propose anything, so there is nothing to check.
        Audience::Guest | Audience::Researcher => None,
    };
    let mut tools = Tools::new(roster.tools, RESERVED_VERBS)
        .map_err(|error| config_error("tools", error))?
        .with_ledger(Arc::new(super::ledger(pool.clone())))
        // The provider key is the secret this host holds; no tool result may carry it to the model or the log (plan §24).
        .with_hooks(
            Hooks::new()
                .with(Arc::new(Scrubber::new(
                    resolve_api_key(settings).into_iter().chain(
                        extras
                            .iter()
                            .filter_map(crate::infra::ai::resolve_extra_key),
                    ),
                )))
                // A card number in a note, a comment or the owner's own message has no business reaching a provider.
                .with(Arc::new(CardScrubber))
                // Last, so it records what was delivered: names and sizes only, under the log target `audit`.
                .with(Arc::new(Audit::new(Arc::new(TracingAudit)))),
        );
    if let Some(checker) = checker {
        tools = tools.with_verifier(checker);
    }
    roster
        .packs
        .check_against(tools.registry())
        .map_err(|error| config_error("packs", error))?;
    let quota = roster.quota;
    let compiled = roster.agent;
    // The owner's own agents may have been given other limits in Settings; the others keep what their contract says.
    let limits = match audience {
        Audience::Admin => super::run_limits::load(pool).await.over(compiled.limits),
        Audience::Guest | Audience::Researcher => compiled.limits,
    };

    let config = Config {
        role: compiled.role.clone(),
        limits,
        policy: Policy::new().with_role(compiled.role.clone(), compiled.role_policy.clone()),
        registry: tools.registry().clone(),
        detectors: DetectorConfig::default(),
        untrusted_context: false,
    };
    let runtime = Runtime {
        model: MeteredModel {
            inner: Limited::new(model, governor.model_limit().clone(), class),
            pool: pool.clone(),
            feature: audience.feature(),
        },
        store: Arc::new(super::run_store(pool.clone())),
        admission: HostAdmission {
            pool: pool.clone(),
            feature: audience.feature(),
            audience,
            quota,
            class,
            activity: governor.activity().clone(),
        },
        clock: MonotonicClock::new(),
        tools,
    };
    Ok(Assistant {
        runtime: Arc::new(runtime),
        config,
        class,
        system_prompt: roster.system_prompt,
    })
}

#[cfg(test)]
mod question_tests {
    use super::question_with;

    #[test]
    fn what_is_open_comes_ahead_of_the_question_in_the_same_message() {
        let text = question_with(Some("  # Rust vectors\n\nbody  "), "What is wrong with it?");
        assert!(text.contains("---\n# Rust vectors\n\nbody\n---"));
        assert!(text.ends_with("Question: What is wrong with it?"));
    }

    #[test]
    fn nothing_open_leaves_the_question_alone() {
        assert_eq!(question_with(None, "hi"), "hi");
        assert_eq!(question_with(Some("  \n "), "hi"), "hi");
    }
}
