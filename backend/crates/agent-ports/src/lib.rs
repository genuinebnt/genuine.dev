//! Ports: the traits through which the harness reaches everything outside itself.
//!
//! Internal wiring uses generic traits with native `async fn` (no boxing). Where a trait object is needed
//! (a registry of tools, a router of models), the trait returns a boxed future instead (plan §33, P0 spike).

#![forbid(unsafe_code)]
#![deny(missing_docs)]

use std::future::Future;
use std::pin::Pin;

use agent_core::{
    CallId, ErrorClass, Event, Message, RunId, ToolCall, ToolDescriptor, ToolErrorClass, Usage,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;

/// A boxed, sendable future, for the traits that must be usable as trait objects.
pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

/// A source of time, so tests and replays control it.
pub trait Clock: Send + Sync {
    /// Milliseconds since an arbitrary fixed start, never going backwards.
    fn now_ms(&self) -> u64;
}

/// Receives streamed text as the model produces it.
pub trait ChunkSink: Send {
    /// A piece of the answer.
    fn text(&mut self, chunk: &str);
}

/// A sink that discards everything.
#[derive(Debug, Default, Clone, Copy)]
pub struct NullSink;

impl ChunkSink for NullSink {
    fn text(&mut self, _chunk: &str) {}
}

/// What the model is asked for.
#[derive(Debug, Clone, PartialEq)]
pub struct ModelRequest {
    /// Which step of the run this is.
    pub step: u32,
    /// The conversation so far, system prompt first.
    pub messages: Vec<Message>,
    /// The tools it may call.
    pub tools: Vec<ToolDescriptor>,
}

/// What the model answered.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ModelResponse {
    /// The text of the answer (may be empty when it only calls tools).
    pub text: String,
    /// The tools it asked for.
    pub calls: Vec<ToolCall>,
    /// What the step cost.
    pub usage: Usage,
}

/// A model call that failed.
#[derive(Debug, Clone, PartialEq, thiserror::Error)]
#[error("model call failed ({class:?}): {message}")]
pub struct ModelError {
    /// What kind of failure, which decides whether to retry.
    pub class: ErrorClass,
    /// A hint from the provider, in milliseconds, for how long to wait.
    pub retry_after_ms: Option<u64>,
    /// A description for the trace (never shown to the owner as is).
    pub message: String,
}

/// A model provider.
pub trait ModelPort: Send + Sync {
    /// Asks the model for its next step, streaming text into `sink`.
    fn complete<'a>(
        &'a self,
        request: ModelRequest,
        sink: &'a mut dyn ChunkSink,
    ) -> BoxFuture<'a, Result<ModelResponse, ModelError>>;
}

/// What a tool call knows about where it runs.
#[derive(Debug, Clone)]
pub struct ToolContext {
    /// The run.
    pub run: RunId,
    /// The call.
    pub call: CallId,
    /// A key that makes a retry of this call safe for effectful tools.
    pub idempotency_key: String,
}

/// What a tool returned.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ToolOutput {
    /// The result the model reads.
    pub content: Value,
    /// Whether the call produced a new artifact.
    pub new_artifact: bool,
    /// If it made a proposal, a key for the text range it targeted.
    pub proposal_range: Option<u64>,
}

impl ToolOutput {
    /// A plain result with no artifact or proposal.
    pub fn content(content: Value) -> Self {
        Self {
            content,
            new_artifact: false,
            proposal_range: None,
        }
    }
}

/// A tool call that failed.
#[derive(Debug, Clone, PartialEq, thiserror::Error)]
#[error("tool failed ({class:?}): {message}")]
pub struct ToolError {
    /// What kind of failure.
    pub class: ToolErrorClass,
    /// A description for the trace.
    pub message: String,
}

/// One tool. The host implements it; the descriptor says what it may be.
pub trait Tool: Send + Sync {
    /// What the tool is.
    fn descriptor(&self) -> &ToolDescriptor;

    /// Runs the tool.
    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>>;
}

/// One row of a run's log: the unit the store keeps.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StepRecord {
    /// Position in the run's log, starting at 0, without gaps.
    pub seq: u64,
    /// When it was recorded, on the driver's clock.
    pub at_ms: u64,
    /// What sort of row it is (an event name, a model response, a tool result).
    pub kind: String,
    /// The row's content.
    pub payload: Value,
}

impl StepRecord {
    /// A record for a state-machine event.
    pub fn from_event(seq: u64, event: &Event) -> Result<Self, serde_json::Error> {
        Ok(Self {
            seq,
            at_ms: event.now_ms(),
            kind: event.kind().to_owned(),
            payload: serde_json::to_value(event)?,
        })
    }
}

/// Why a store operation failed.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum StoreError {
    /// A record with that sequence number already exists for the run.
    #[error("run {run} already has a record at seq {seq}")]
    DuplicateSeq {
        /// The run.
        run: RunId,
        /// The sequence number that was taken.
        seq: u64,
    },
    /// The next record skipped a sequence number.
    #[error("run {run} expected seq {expected} but got {got}")]
    Gap {
        /// The run.
        run: RunId,
        /// The sequence number that was due.
        expected: u64,
        /// The one that arrived.
        got: u64,
    },
    /// The storage itself failed.
    #[error("storage failed: {0}")]
    Backend(String),
}

/// The append-only log of runs.
pub trait RunStore: Send + Sync {
    /// Appends a record. The sequence number must be exactly the next one, so a duplicate or a gap is an
    /// error, not silent corruption.
    fn append(
        &self,
        run: RunId,
        record: StepRecord,
    ) -> impl Future<Output = Result<(), StoreError>> + Send;

    /// Every record of a run, in order.
    fn load(&self, run: RunId) -> impl Future<Output = Result<Vec<StepRecord>, StoreError>> + Send;
}
