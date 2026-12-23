//! Helper runs (docs/AGENT-PLAN.md §18, §62 C1): a tool of one run hands a task to a second run, which has a context, tools
//! and limits of its own, and gets back its answer. Two kinds exist: one that reads the published site with a visitor's
//! tools (`research.ask`), and one that reads the web and has nothing else (`web.research`). Neither can start a helper,
//! which keeps the depth at one. They share a hub of their own, so visitors' questions cannot crowd them out and they
//! cannot crowd visitors.

use std::sync::{Arc, OnceLock, RwLock};

use agent_core::{Frame, Limits, RunId, ToolErrorClass};
use agent_ports::{CancellationToken, ToolError};
use agent_runtime::capacity::Class;
use agent_runtime::child::{self, Ended, Lost};
use agent_runtime::hub::{Hub, LaunchError};
use sqlx::PgPool;

use super::assistant::{self, Audience, Opening};
use super::docs_pack::failed;
use super::domains::Roster;
use super::governor::Governor;
use super::run_index;
use crate::domain::AiFeature;
use crate::infra::ai;
use crate::infra::ai_usage::Call;

/// Helper runs that may go at once, across all the owner's runs.
pub const LIVE_HELPERS: usize = 3;

/// Which helper.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Helper {
    /// Reads the published posts, with what a visitor may use.
    Site,
    /// Reads the web, with the web tools only.
    Web,
}

/// What the helpers run with; replaced as one when the contracts are reloaded. A helper already running keeps its own.
#[derive(Clone)]
pub struct Rosters {
    pub site: Roster,
    pub web: Roster,
}

/// One task for a helper.
pub struct Task<'a> {
    /// Chosen by the caller, so it can lay something ready for the run before it starts.
    pub id: RunId,
    pub helper: Helper,
    /// The run that asked, when one did.
    pub parent: Option<RunId>,
    pub question: &'a str,
    /// Firing it stops the helper.
    pub cancel: &'a CancellationToken,
}

/// Starts helper runs and follows them to their end.
pub struct Helpers {
    pool: PgPool,
    hub: Hub,
    rosters: RwLock<Rosters>,
    governor: Arc<Governor>,
}

impl Helpers {
    pub fn new(pool: PgPool, rosters: Rosters, governor: Arc<Governor>) -> Self {
        Self {
            pool,
            hub: Hub::with_limit(LIVE_HELPERS),
            rosters: RwLock::new(rosters),
            governor,
        }
    }

    pub fn replace(&self, rosters: Rosters) {
        *self
            .rosters
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = rosters;
    }

    /// The helpers' hub, so a shutdown can wait for them like any other run.
    pub fn hub(&self) -> &Hub {
        &self.hub
    }

    /// Runs `task` to its end. `limited` turns the helper's own limits into this run's, or `None` when there is too little
    /// to work with. `on_frame` sees everything but the text.
    pub async fn run(
        &self,
        task: Task<'_>,
        limited: impl FnOnce(Limits) -> Option<Limits>,
        on_frame: impl FnMut(&Frame),
    ) -> Result<Ended, ToolError> {
        let settings = ai::load_settings(&self.pool).await.map_err(said)?;
        let (audience, roster) = {
            let rosters = self
                .rosters
                .read()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            match task.helper {
                // The owner asked, so the owner's switch and cap apply, whatever roster does the reading.
                Helper::Site => (Audience::Admin, rosters.site.clone()),
                Helper::Web => (Audience::Researcher, rosters.web.clone()),
            }
        };
        let mut helper = assistant::assemble(
            &self.pool,
            &settings,
            audience,
            roster,
            // Whoever asked is waiting for the answer, so the helper is as urgent as that work's own step.
            Class::Interactive,
            &self.governor,
            Call::owners(&self.pool, AiFeature::Agent, "Answer in a conversation")
                .in_run(task.parent.unwrap_or(task.id).0),
        )
        .await
        .map_err(said)?;
        helper.config.limits = limited(helper.config.limits).ok_or_else(|| {
            failed(
                "This run has too little budget left to start a helper. Answer from what you have.",
            )
        })?;

        let id = task.id;
        run_index::register_child(&self.pool, id.0, task.parent.map(|parent| parent.0))
            .await
            .map_err(said)?;
        let watch = self
            .hub
            .launch(
                helper.class,
                helper.runtime.clone(),
                id,
                helper.opening(Opening {
                    prompt: task.question,
                    ..Opening::default()
                }),
                helper.config.clone(),
                |fault| tracing::error!(error = %fault, "a helper run could not be driven"),
            )
            .map_err(|error| match error {
                LaunchError::Refused { .. } => failed(
                    "Every helper is busy. Try again when one has finished, or answer from what you have.",
                ),
                LaunchError::Draining => failed("The server is restarting."),
                LaunchError::Duplicate => failed("a helper run with this id already exists"),
            })?;
        if let Some(tap) = self.hub.watch(id, 0) {
            tokio::spawn(run_index::follow(
                self.pool.clone(),
                run_index::Audience::Child,
                tap,
                id.0,
            ));
        }
        child::follow(&self.hub, id, watch, task.cancel, on_frame)
            .await
            .map_err(|lost| match lost {
                Lost::ParentEnded => failed("stopped with the run that asked"),
                other => failed(other.to_string()),
            })
    }
}

fn said(error: impl std::fmt::Display) -> ToolError {
    ToolError {
        class: ToolErrorClass::Failed,
        message: error.to_string(),
    }
}

/// The helper starter, which exists only once the helpers' rosters have been built from the same contracts the tools that
/// use it are declared in.
#[derive(Default)]
pub struct LateHelpers(OnceLock<Helpers>);

impl LateHelpers {
    /// Hands over the starter. Called once, when the contracts have been read.
    pub fn attach(&self, helpers: Helpers) -> Result<(), &'static str> {
        self.0
            .set(helpers)
            .map_err(|_| "the helper starter was attached twice")
    }

    /// The starter, once attached.
    pub fn get(&self) -> Option<&Helpers> {
        self.0.get()
    }

    /// The starter, or what a tool says without it.
    pub fn ready(&self) -> Result<&Helpers, ToolError> {
        self.get()
            .ok_or_else(|| failed("helpers are not ready yet"))
    }
}
