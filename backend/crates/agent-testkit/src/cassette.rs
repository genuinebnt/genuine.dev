//! A cassette is a run's log played back: the model's answers and the tools' results, in the order they happened, so a
//! run that went wrong in production can be driven again in a test with no provider and no network (plan §44, §62 C5).
//!
//! Replaying gives the same answers for the same calls, so it reproduces the driver's decisions (what ran, what was
//! refused, why it stopped), not the model's. A model call that failed and was tried again inside the driver left only
//! its last failure in the log, so a run with a retried provider fault replays as a run that failed once.

use std::collections::BTreeMap;
use std::sync::Arc;

use agent_core::event::Event;
use agent_core::{CallId, Idempotency, Part, ToolDescriptor, ToolErrorClass, ToolOutcome};
use agent_ports::{
    BoxFuture, ModelError, ModelResponse, StepRecord, Tool, ToolContext, ToolError, ToolOutput,
};
use serde_json::Value;

use crate::ScriptedModel;

/// What a run's log recorded of the world outside the driver.
#[derive(Debug, Clone)]
pub struct Cassette {
    answers: Vec<Result<ModelResponse, ModelError>>,
    results: BTreeMap<CallId, Result<ToolOutput, ToolError>>,
}

impl Cassette {
    /// Reads a cassette from a run's step log.
    pub fn from_log(records: &[StepRecord]) -> Result<Self, serde_json::Error> {
        let mut answers = Vec::new();
        let mut results = BTreeMap::new();
        for record in records {
            let (event, messages) = record.decode()?;
            let parts = || messages.iter().flat_map(|message| &message.parts);
            match event {
                Event::ModelFinished { usage, calls, .. } => {
                    let text = parts()
                        .filter_map(|part| match part {
                            Part::Text { text, .. } => Some(text.as_str()),
                            _ => None,
                        })
                        .collect::<Vec<_>>()
                        .join("");
                    answers.push(Ok(ModelResponse { text, calls, usage }));
                }
                Event::ModelFailed { class, .. } => answers.push(Err(ModelError {
                    class,
                    retry_after_ms: None,
                    message: format!("replayed from the log: {class:?}"),
                })),
                Event::ToolResult { call, outcome, .. } => {
                    let content = parts()
                        .find_map(|part| match part {
                            Part::ToolResult {
                                call: id, content, ..
                            } if *id == call => Some(content.clone()),
                            _ => None,
                        })
                        .unwrap_or(Value::Null);
                    results.insert(call, result_of(outcome, content));
                }
                _ => {}
            }
        }
        Ok(Self { answers, results })
    }

    /// A model that gives the recorded answers in order.
    pub fn model(&self) -> ScriptedModel {
        ScriptedModel::new(self.answers.clone())
    }

    /// A tool that answers each call as [`Cassette::result`] does.
    pub fn tool(&self, descriptor: ToolDescriptor) -> Arc<dyn Tool> {
        // A recorded result already holds every try the run made, so it is given once and never tried again.
        let descriptor = ToolDescriptor {
            idempotency: Idempotency::Keyed,
            ..descriptor
        };
        Arc::new(Replayed {
            descriptor,
            results: self.results.clone(),
        })
    }

    /// What a call got in the recorded run. One the run never made fails as `Unavailable`, which shows a replay that has
    /// drifted from the log.
    pub fn result(&self, call: &CallId) -> Result<ToolOutput, ToolError> {
        recorded_result(&self.results, call)
    }

    /// How many model answers the log holds.
    pub fn model_calls(&self) -> usize {
        self.answers.len()
    }
}

fn recorded_result(
    results: &BTreeMap<CallId, Result<ToolOutput, ToolError>>,
    call: &CallId,
) -> Result<ToolOutput, ToolError> {
    results.get(call).cloned().unwrap_or_else(|| {
        Err(ToolError {
            class: ToolErrorClass::Unavailable,
            message: format!("the recorded run never made call {}", call.as_str()),
        })
    })
}

fn result_of(outcome: ToolOutcome, content: Value) -> Result<ToolOutput, ToolError> {
    match outcome {
        ToolOutcome::Ok {
            new_artifact,
            proposal_range,
            outside_text,
            spent,
            ..
        } => Ok(ToolOutput {
            content,
            new_artifact,
            proposal_range,
            outside_text,
            spent,
        }),
        ToolOutcome::Err { class, .. } => Err(ToolError {
            class,
            message: content
                .get("message")
                .and_then(Value::as_str)
                .unwrap_or("replayed from the log")
                .to_owned(),
        }),
    }
}

struct Replayed {
    descriptor: ToolDescriptor,
    results: BTreeMap<CallId, Result<ToolOutput, ToolError>>,
}

impl Tool for Replayed {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        _args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move { recorded_result(&self.results, &context.call) })
    }
}
