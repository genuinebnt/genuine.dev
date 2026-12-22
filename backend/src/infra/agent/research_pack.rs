//! `research.ask`: the assistant hands a question that needs reading across the published site to a helper run
//! (docs/AGENT-PLAN.md §18, §62 C1) and gets back its answer, not its transcript.
//!
//! The helper is a child run: its own context, the visitors' read-only tools and nothing else (so it cannot start a helper
//! of its own, which keeps the depth at one), and a share of what the asking run has left. What it spends is counted
//! against the asking run, so delegating never buys more budget. It runs on a hub of its own, so visitors' questions
//! cannot crowd it out and it cannot crowd them.

use std::sync::{Arc, OnceLock, RwLock};

use agent_core::{
    Effect, EffectClass, Frame, IdError, Idempotency, RunId, Site, ToolDescriptor, ToolErrorClass,
    ToolName,
};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use agent_runtime::capacity::Class;
use agent_runtime::child::{self, Lost};
use agent_runtime::hub::{Hub, LaunchError};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use super::assistant::{self, Audience};
use super::domains::Roster;
use super::governor::Governor;
use super::run_index;
use crate::infra::ai;

/// How much of what the asking run has left a helper may use.
pub const SHARE_OF_PARENT_PERCENT: u64 = 40;
/// Helper runs that may go at once, across all the owner's runs.
pub const LIVE_HELPERS: usize = 2;
/// The longest answer handed back, in characters. The helper is told to be brief; this keeps one that is not from filling
/// the asking run's context.
const MAX_ANSWER_CHARS: usize = 6_000;
/// Longer than the helper's own wall clock, so its limits end it and not this tool's timeout.
const TOOL_TIMEOUT_MS: u32 = 200_000;
const OUTPUT_CAP_BYTES: u32 = 24 * 1024;

/// Starts helper runs.
pub struct Researcher {
    pool: PgPool,
    hub: Hub,
    /// The visitors' roster: published posts, read-only. A helper never has more than a visitor does. Replaced when the
    /// contracts are reloaded; a helper already running keeps the one it started with.
    helper: RwLock<Roster>,
    governor: Arc<Governor>,
}

impl Researcher {
    pub fn new(pool: PgPool, hub: Hub, helper: Roster, governor: Arc<Governor>) -> Self {
        Self {
            pool,
            hub,
            helper: RwLock::new(helper),
            governor,
        }
    }

    /// Gives helpers that start from now on the visitors' roster built from the reloaded contracts.
    pub fn replace_helper(&self, helper: Roster) {
        *self
            .helper
            .write()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = helper;
    }

    /// The helpers' hub, so a shutdown can wait for them like any other run.
    pub fn hub(&self) -> &Hub {
        &self.hub
    }

    async fn ask(&self, parent: &ToolContext, question: &str) -> Result<ToolOutput, ToolError> {
        let settings = ai::load_settings(&self.pool).await.map_err(failed)?;
        let roster = self
            .helper
            .read()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .clone();
        let mut helper = assistant::assemble(
            &self.pool,
            &settings,
            Audience::Admin,
            roster,
            // The asking run is waiting for the answer, so the helper is as urgent as that run's own step.
            Class::Interactive,
            &self.governor,
        )
        .await
        .map_err(failed)?;
        helper.config.limits = child::slice(
            helper.config.limits,
            parent.budget,
            SHARE_OF_PARENT_PERCENT,
        )
        .ok_or_else(|| {
            failed(
                "This run has too little budget left to start a helper. Answer from what you have.",
            )
        })?;

        let id = RunId(Uuid::now_v7());
        run_index::register_child(&self.pool, id.0, parent.run.0)
            .await
            .map_err(failed)?;
        let watch = self
            .hub
            .launch(
                helper.class,
                helper.runtime.clone(),
                id,
                helper.opening(None, None, None, &[], question),
                helper.config.clone(),
                |fault| tracing::error!(error = %fault, "a helper run could not be driven"),
            )
            .map_err(|error| match error {
                LaunchError::Refused { .. } => failed(
                    "Two helpers are already working. Try again when one has finished, or answer from what you have.",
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

        let mut opened: Vec<String> = Vec::new();
        let ended = child::follow(&self.hub, id, watch, &parent.cancel, |frame| {
            if let Frame::Effect {
                effect: Effect::RunTool { call, .. },
            } = frame
            {
                parent.progress.note(helper_doing(call.tool.as_str()));
                // A long search is worth showing as it goes: each post the helper opens is a line the owner can already read.
                if let Some(post) = call.args.get("slug").and_then(Value::as_str)
                    && !opened.iter().any(|seen| seen == post)
                {
                    opened.push(post.to_owned());
                    parent
                        .progress
                        .partial(partial_card("Read so far", &opened));
                }
            }
        })
        .await
        .map_err(|lost| match lost {
            Lost::ParentEnded => failed("stopped with the run that asked"),
            other => failed(other.to_string()),
        })?;

        let complete = ended.state == agent_core::RunState::Done;
        let answer: String = ended.answer.chars().take(MAX_ANSWER_CHARS).collect();
        Ok(ToolOutput::content(json!({
            "answer": answer,
            "complete": complete,
            "helper_run": id.0,
        }))
        .spending(ended.usage))
    }
}

/// What the helper is doing with `tool`, in the words the run card shows.
fn helper_doing(tool: &str) -> &'static str {
    match tool {
        "docs.get" | "docs.rendered" | "docs.outline" => "the helper is reading a post",
        "docs.search" | "docs.passages" | "site.search" | "site.passages" => {
            "the helper is searching"
        }
        "docs.list" | "site.list_recent" => "the helper is listing posts",
        _ => "the helper is looking further",
    }
}

/// A result found early, in the shape the chat shows as a card: a title and lines (docs/AGENT-PLAN.md §53 C4).
fn partial_card(title: &str, lines: &[String]) -> Value {
    json!({
        "title": title,
        "items": lines.iter().map(|line| json!({ "label": line })).collect::<Vec<_>>(),
    })
}

/// The helper starter, which exists only once the visitors' roster has been built from the same contracts this tool is
/// declared in.
#[derive(Default)]
pub struct LateResearcher(OnceLock<Researcher>);

impl LateResearcher {
    /// Hands over the starter. Called once, when the contracts have been read.
    pub fn attach(&self, researcher: Researcher) -> Result<(), &'static str> {
        self.0
            .set(researcher)
            .map_err(|_| "the helper starter was attached twice")
    }

    /// The starter, once attached.
    pub fn get(&self) -> Option<&Researcher> {
        self.0.get()
    }
}

fn failed(error: impl std::fmt::Display) -> ToolError {
    ToolError {
        class: ToolErrorClass::Failed,
        message: error.to_string(),
    }
}

#[derive(Deserialize)]
struct AskArgs {
    question: String,
}

struct Ask {
    descriptor: ToolDescriptor,
    researcher: Arc<LateResearcher>,
}

impl Tool for Ask {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: AskArgs = serde_json::from_value(args).map_err(|error| ToolError {
                class: ToolErrorClass::InvalidInput,
                message: error.to_string(),
            })?;
            let question = args.question.trim();
            if question.is_empty() {
                return Err(ToolError {
                    class: ToolErrorClass::InvalidInput,
                    message: "question must not be empty".to_owned(),
                });
            }
            let researcher = self
                .researcher
                .get()
                .ok_or_else(|| failed("helpers are not ready yet"))?;
            researcher.ask(&context, question).await
        })
    }
}

/// The pack's tools, ready to register.
pub fn tools(researcher: Arc<LateResearcher>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(Ask {
        descriptor: ToolDescriptor {
            name: ToolName::new("research.ask")?,
            description: "Hands a question that needs reading across the published posts to a helper, which looks through \
                          the site and sends back only its answer. Use it when answering would take several searches and \
                          reads you would rather not fill this conversation with. The helper cannot see drafts, settings \
                          or anything private, and has a small budget of its own, taken from yours."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "question": {
                        "type": "string",
                        "description": "What to find out, with enough context to answer without this conversation."
                    }
                },
                "required": ["question"]
            }),
            effect: EffectClass::Read,
            site: Site::Server,
            timeout_ms: TOOL_TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Natural,
            requires_owner: false,
            owner_when_tainted: false,
        },
        researcher,
    })])
}
