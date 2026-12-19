//! The assistant as this app assembles it: tools, spec, budget gate and model, behind one call.

use std::sync::Arc;
use std::time::Instant;

use agent_core::{Config, DetectorConfig, Message, Policy, Role};
use agent_model_rig::RigModel;
use agent_ports::{
    Admission, Admit, BoxFuture, ChunkSink, Clock, ModelError, ModelPort, ModelRequest,
    ModelResponse,
};
use agent_runtime::hooks::{Hooks, Scrubber};
use agent_runtime::{Runtime, Tools};
use agent_store_postgres::PgRunStore;
use sqlx::PgPool;

use super::admin_pack::AdminDispatch;
use super::domains::AgentDomains;
use crate::app::ports::AiUsage;
use crate::domain::{AiFeature, AiSettings};
use crate::error::AppError;
use crate::infra::ai::resolve_api_key;
use crate::infra::ai_usage::{self, CallKind};

/// Verbs no tool name may start with: the app never gives the assistant these (docs/AGENT-COMPANION.md §8).
pub const RESERVED_VERBS: &[&str] = &["publish", "schedule", "delete", "send", "deploy"];

/// Who is asking (docs/AGENT-PLAN.md §42.1). There is one signed-in owner and everyone else, so there are two audiences;
/// a request is mapped to one of them once, at the edge.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Audience {
    /// The signed-in owner.
    Admin,
    /// Anyone else reading the site.
    Guest,
}

impl Audience {
    /// The switch and monthly cap this audience's runs answer to.
    pub fn feature(self) -> AiFeature {
        match self {
            Audience::Admin => AiFeature::Agent,
            Audience::Guest => AiFeature::Companion,
        }
    }

    /// The name the contracts use for this audience.
    pub fn name(self) -> &'static str {
        match self {
            Audience::Admin => "admin",
            Audience::Guest => "guest",
        }
    }

    /// The agent, in the `assistant` contract, that serves this audience.
    pub fn agent_name(self) -> &'static str {
        match self {
            Audience::Admin => "assistant",
            Audience::Guest => "reader",
        }
    }
}

/// Time on a clock that never goes backwards, counted from when the process asked for it.
pub struct MonotonicClock(Instant);

impl MonotonicClock {
    fn new() -> Self {
        Self(Instant::now())
    }
}

impl Clock for MonotonicClock {
    fn now_ms(&self) -> u64 {
        u64::try_from(self.0.elapsed().as_millis()).unwrap_or(u64::MAX)
    }
}

/// Asks the same switch and monthly cap every other AI feature answers to, before each model call.
pub struct HostAdmission {
    pool: PgPool,
    feature: AiFeature,
}

impl Admission for HostAdmission {
    async fn admit(&self, _run: agent_core::RunId, _step: u32) -> Admit {
        match ai_usage::admit(&self.pool, self.feature).await {
            Ok(_) => Admit::Allowed,
            Err(_) => Admit::Denied,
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
    Runtime<MeteredModel<RigModel>, Arc<PgRunStore>, HostAdmission, MonotonicClock>;

/// Everything one run needs.
pub struct Assistant {
    /// The driver, with its model, store, gate and tools.
    pub runtime: Arc<AssistantRuntime>,
    /// The role, limits, policy and registry the run is held to.
    pub config: Config,
    system_prompt: String,
}

impl Assistant {
    /// The messages that open a run: the audience's system prompt, the `notes` the owner asked it to keep in mind, then the
    /// `earlier` questions and answers of its thread, then the `prompt`.
    pub fn opening(
        &self,
        notes: Option<&str>,
        earlier: &[(String, String)],
        prompt: &str,
    ) -> Vec<Message> {
        let mut messages = vec![Message::text(Role::System, self.system_prompt.as_str())];
        if let Some(notes) = notes {
            messages.push(Message::text(Role::System, notes));
        }
        for (question, answer) in earlier {
            messages.push(Message::text(Role::User, question.as_str()));
            messages.push(Message::text(Role::Assistant, answer.as_str()));
        }
        messages.push(Message::text(Role::User, prompt));
        messages
    }
}

fn config_error(what: &str, error: impl std::fmt::Display) -> AppError {
    AppError::Config(format!("the assistant's {what} is invalid: {error}"))
}

/// Builds the assistant for `audience` from the contracts and the provider settings.
/// `admin` reads the admin endpoints as the owner; a guest's helper is given one that refuses.
pub async fn assemble(
    pool: &PgPool,
    settings: &AiSettings,
    domains: &AgentDomains,
    audience: Audience,
    admin: Arc<dyn AdminDispatch>,
) -> Result<Assistant, AppError> {
    let model = super::model_from_settings(settings).await?;
    let roster = domains.roster(pool, admin, audience)?;
    let tools = Tools::new(roster.tools, RESERVED_VERBS)
        .map_err(|error| config_error("tools", error))?
        .with_ledger(Arc::new(super::ledger(pool.clone())))
        // The provider key is the secret this host holds; no tool result may carry it to the model or the log (plan §24).
        .with_hooks(Hooks::new().with(Arc::new(Scrubber::new(resolve_api_key(settings)))));
    roster
        .packs
        .check_against(tools.registry())
        .map_err(|error| config_error("packs", error))?;
    let compiled = roster.agent;

    let config = Config {
        role: compiled.role.clone(),
        limits: compiled.limits,
        policy: Policy::new().with_role(compiled.role.clone(), compiled.role_policy.clone()),
        registry: tools.registry().clone(),
        detectors: DetectorConfig::default(),
        untrusted_context: false,
    };
    let runtime = Runtime {
        model: MeteredModel {
            inner: model,
            pool: pool.clone(),
            feature: audience.feature(),
        },
        store: Arc::new(super::run_store(pool.clone())),
        admission: HostAdmission {
            pool: pool.clone(),
            feature: audience.feature(),
        },
        clock: MonotonicClock::new(),
        tools,
    };
    Ok(Assistant {
        runtime: Arc::new(runtime),
        config,
        system_prompt: roster.system_prompt,
    })
}
