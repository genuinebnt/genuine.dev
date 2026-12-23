//! A finished run played again from its own log, under the rules of today (docs/AGENT-PLAN.md §14). The model's answers and
//! the tools' results are the recorded ones, so it costs nothing and touches nothing; what is new is everything the code
//! decides: which calls are allowed, which ask the owner, whose arguments are accepted, and when the run is stopped.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use agent_core::event::Event;
use agent_core::{
    CallId, Config, DenyReason, Effect, ErrorClass, Message, Part, RunId, Site, ToolErrorClass,
    ToolName, ToolOutcome,
};
use agent_ports::{
    BoxFuture, ChunkSink, Inbound, Inbox, ModelError, ModelPort, ModelRequest, ModelResponse,
    OwnerEdit, RunStore, StepRecord, Tool,
};
use agent_runtime::hidden_text::HiddenText;
use agent_runtime::hooks::Hooks;
use agent_runtime::{Runtime, Tools};
use agent_testkit::cassette::Cassette;
use agent_testkit::{FakeClock, InMemoryRunStore, ScriptedAdmission, ScriptedModel};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::sync::mpsc;
use uuid::Uuid;

use super::assistant::RESERVED_VERBS;
use super::failure_causes::FailureCause;
use super::run_index::ending_of;

/// The run asked its model for more than the recording holds: today it goes on where it used to stop.
pub const FURTHER: &str = "further";

/// What became of one tool call.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Fate {
    Ran,
    Failed(ToolErrorClass),
    Refused(DenyReason),
    /// Nothing: the run ended first, or it was still waiting for the owner.
    Open,
}

/// One tool call of a run and how the code treated it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Treated {
    pub tool: ToolName,
    /// Whether the owner was asked first.
    pub asked: bool,
    pub fate: Fate,
}

/// The way a run went, as far as the code decided it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Course {
    pub calls: Vec<Treated>,
    /// `finished`, `stopped`, [`FURTHER`], or the key of a [`FailureCause`].
    pub ends: String,
}

#[derive(Debug, thiserror::Error)]
pub enum ReplayError {
    #[error("the log of this run cannot be read back: {0}")]
    Unreadable(#[from] serde_json::Error),
    #[error("the run could not be played: {0}")]
    Driver(String),
}

/// A run's log, ready to be played.
pub struct Recording {
    opening: Vec<Message>,
    cassette: Cassette,
    answers: BTreeMap<CallId, (bool, Option<Value>)>,
}

impl Recording {
    pub fn from_log(records: &[StepRecord]) -> Result<Self, ReplayError> {
        let mut opening = Vec::new();
        let mut answers = BTreeMap::new();
        for record in records {
            match record.decode()? {
                (Event::Start { .. }, messages) => opening = messages,
                (
                    Event::OwnerDecision {
                        call,
                        approve,
                        edited,
                        ..
                    },
                    _,
                ) => {
                    answers.insert(call, (approve, edited));
                }
                _ => {}
            }
        }
        Ok(Self {
            opening,
            cassette: Cassette::from_log(records)?,
            answers,
        })
    }

    /// Plays the run with `tools` as they are declared now, under the rules `shape` makes of them.
    pub async fn play(
        &self,
        tools: &[Arc<dyn Tool>],
        shape: impl FnOnce(&Tools) -> Config,
    ) -> Result<Course, ReplayError> {
        let recorded = tools
            .iter()
            .map(|tool| self.cassette.tool(tool.descriptor().clone()))
            .collect();
        let tools = Tools::new(recorded, RESERVED_VERBS)
            .map_err(|error| ReplayError::Driver(error.to_string()))?
            .with_hooks(Hooks::new().with(Arc::new(HiddenText)));
        let config = shape(&tools);
        let runtime = Runtime {
            model: Remembered {
                script: self.cassette.model(),
                left: self.cassette.model_calls().into(),
                ran_out: AtomicBool::new(false),
            },
            store: InMemoryRunStore::new(),
            admission: ScriptedAdmission::default(),
            clock: FakeClock::new(0),
            tools,
        };
        let run = RunId(Uuid::now_v7());
        let (shows, shown) = mpsc::unbounded_channel();
        let mut screen = Screen {
            asked: BTreeSet::new(),
            shows,
        };
        let mut owner = Owner {
            shown,
            recording: self,
            turned_back: BTreeSet::new(),
        };
        let finished = runtime
            .start(run, self.opening.clone(), &config, &mut owner, &mut screen)
            .await
            .map_err(|error| ReplayError::Driver(error.to_string()))?;
        let records = runtime
            .store
            .load(run)
            .await
            .map_err(|error| ReplayError::Driver(error.to_string()))?;
        let ends = if runtime.model.ran_out.load(Ordering::SeqCst) {
            FURTHER.to_owned()
        } else {
            ending_key(&finished.run.state)
        };
        let mut course = course(&records, ends)?;
        for (call, treated) in course.0.iter().zip(&mut course.1.calls) {
            // A card nobody answered leaves no trace in the log.
            treated.asked |= screen.asked.contains(call) && !owner.turned_back.contains(call);
        }
        Ok(course.1)
    }
}

/// How a run ended, in the words [`Course::ends`] uses.
pub fn ending_key(state: &agent_core::RunState) -> String {
    FailureCause::of(state).map_or_else(|| ending_of(state).to_owned(), FailureCause::key)
}

/// The course of a run that already happened. `ends` is its [`ending_key`].
pub fn recorded(records: &[StepRecord], ends: String) -> Result<Course, ReplayError> {
    Ok(course(records, ends)?.1)
}

fn course(records: &[StepRecord], ends: String) -> Result<(Vec<CallId>, Course), ReplayError> {
    let mut order = Vec::new();
    let mut treated: BTreeMap<CallId, Treated> = BTreeMap::new();
    for record in records {
        let (event, messages) = record.decode()?;
        match event {
            Event::ModelFinished { calls, .. } => {
                for call in calls {
                    order.push(call.id.clone());
                    treated.insert(
                        call.id,
                        Treated {
                            tool: call.tool,
                            asked: false,
                            fate: Fate::Open,
                        },
                    );
                }
            }
            Event::OwnerDecision { call, .. } => {
                if let Some(treated) = treated.get_mut(&call) {
                    treated.asked = true;
                }
            }
            Event::ToolResult { call, outcome, .. } => {
                if let Some(treated) = treated.get_mut(&call) {
                    treated.fate = match outcome {
                        ToolOutcome::Ok { .. } => Fate::Ran,
                        ToolOutcome::Err { class, .. } => Fate::Failed(class),
                    };
                }
            }
            _ => {}
        }
        for (call, reason) in refusals(&messages) {
            if let Some(treated) = treated.get_mut(&call) {
                treated.fate = Fate::Refused(reason);
            }
        }
    }
    let calls = order
        .iter()
        .filter_map(|call| treated.get(call).cloned())
        .collect();
    Ok((order, Course { calls, ends }))
}

/// The driver tells the model of a refused call as `{"denied": reason}`, and records it with the step that led to it.
fn refusals(messages: &[Message]) -> impl Iterator<Item = (CallId, DenyReason)> {
    messages
        .iter()
        .flat_map(|message| &message.parts)
        .filter_map(|part| match part {
            Part::ToolResult { call, content, .. } => {
                let reason = serde_json::from_value(content.get("denied")?.clone()).ok()?;
                Some((call.clone(), reason))
            }
            _ => None,
        })
}

/// The recorded model, which says when it is asked for more than was recorded.
struct Remembered {
    script: ScriptedModel,
    left: std::sync::atomic::AtomicUsize,
    ran_out: AtomicBool,
}

impl ModelPort for Remembered {
    fn complete<'a>(
        &'a self,
        request: ModelRequest,
        sink: &'a mut dyn ChunkSink,
    ) -> BoxFuture<'a, Result<ModelResponse, ModelError>> {
        let left = self
            .left
            .try_update(Ordering::SeqCst, Ordering::SeqCst, |left| {
                left.checked_sub(1)
            });
        if left.is_ok() {
            return self.script.complete(request, sink);
        }
        self.ran_out.store(true, Ordering::SeqCst);
        Box::pin(async {
            Err(ModelError {
                // The one class the driver never tries again.
                class: ErrorClass::Refused,
                retry_after_ms: None,
                message: "the recording ends here".to_owned(),
            })
        })
    }
}

struct Screen {
    asked: BTreeSet<CallId>,
    shows: mpsc::UnboundedSender<Effect>,
}

impl ChunkSink for Screen {
    fn text(&mut self, _: &str) {}

    fn effect(&mut self, effect: &Effect) {
        if let Effect::RequestOwner { call } = effect {
            self.asked.insert(call.id.clone());
        }
        // The other end lives as long as the run does.
        let _ = self.shows.send(effect.clone());
    }
}

/// The owner and the browser of the recorded run. Asked something they were never asked then, they stop the run.
struct Owner<'a> {
    shown: mpsc::UnboundedReceiver<Effect>,
    recording: &'a Recording,
    /// Calls sent back for correction before the owner saw a card for them, as in the recording: by the tool's own check, the
    /// checks of the draft or the browser's. None of those runs in a replay, so the calls get here.
    turned_back: BTreeSet<CallId>,
}

impl Recording {
    fn was_turned_back(&self, call: &CallId) -> bool {
        !self.answers.contains_key(call)
            && matches!(self.cassette.result(call), Err(error) if error.class == ToolErrorClass::InvalidInput)
    }
}

impl Inbox for Owner<'_> {
    async fn next(&mut self) -> Option<Inbound> {
        loop {
            match self.shown.recv().await? {
                Effect::RequestOwner { call } if self.recording.was_turned_back(&call.id) => {
                    self.turned_back.insert(call.id.clone());
                    return Some(Inbound::TurnedBack {
                        call: call.id,
                        findings: Vec::new(),
                    });
                }
                Effect::RequestOwner { call } => {
                    return Some(match self.recording.answers.get(&call.id) {
                        Some((approve, edited)) => Inbound::OwnerDecision {
                            call: call.id,
                            approve: *approve,
                            // The words only tell the model what was done, and the model here is the recording.
                            edited: edited.clone().map(|args| OwnerEdit {
                                args,
                                words: String::new(),
                            }),
                        },
                        None => Inbound::Cancel,
                    });
                }
                Effect::RunTool {
                    call,
                    site: Site::Client,
                } => {
                    let result = self.recording.cassette.result(&call.id);
                    return Some(Inbound::ClientToolResult {
                        call: call.id,
                        result,
                    });
                }
                _ => {}
            }
        }
    }
}
