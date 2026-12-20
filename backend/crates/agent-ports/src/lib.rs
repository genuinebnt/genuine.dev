//! Ports: the traits through which the harness reaches everything outside itself.
//!
//! Internal wiring uses generic traits with native `async fn` (no boxing). Where a trait object is needed
//! (a registry of tools, a router of models), the trait returns a boxed future instead (plan §33, P0 spike).

#![forbid(unsafe_code)]
#![deny(missing_docs)]

use std::future::Future;
use std::pin::Pin;

use agent_core::{
    CallId, Effect, ErrorClass, Event, Message, RunId, ToolCall, ToolDescriptor, ToolErrorClass,
    Usage,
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

/// Receives what a run produces as it happens: streamed text, and every effect the driver carries out, so an
/// adapter can tell a client to run a tool or show a request for permission.
pub trait ChunkSink: Send {
    /// A piece of the answer.
    fn text(&mut self, chunk: &str);

    /// An effect the driver is about to carry out. The default ignores it.
    fn effect(&mut self, _effect: &Effect) {}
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
    /// Whether the result carries text people outside wrote (a reader's comment). Once a run has one, a tool that asks only
    /// when tainted asks.
    pub outside_text: bool,
}

impl ToolOutput {
    /// A plain result with no artifact or proposal.
    pub fn content(content: Value) -> Self {
        Self {
            content,
            new_artifact: false,
            proposal_range: None,
            outside_text: false,
        }
    }

    /// A result that carries text people outside wrote.
    pub fn outside(content: Value) -> Self {
        Self {
            outside_text: true,
            ..Self::content(content)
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

    /// Checks a call the owner is about to be asked to allow, without changing anything. An `InvalidInput` error is
    /// handed to the model as the call's result and the owner is never asked, so they are not shown a change that
    /// could not be made. Any other error class is ignored here and surfaces when the call runs.
    fn preflight<'a>(&'a self, _args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async { Ok(()) })
    }
}

/// One row of a run's log: the unit the store keeps. A row is a state-machine event plus the messages that
/// came with it, written together so a crash can never keep one without the other.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct StepRecord {
    /// Position in the run's log, starting at 0, without gaps.
    pub seq: u64,
    /// When it was recorded, on the driver's clock.
    pub at_ms: u64,
    /// The event's name.
    pub kind: String,
    /// `{"event": ..., "messages": [...]}`; read it back with [`StepRecord::decode`].
    pub payload: Value,
}

impl StepRecord {
    /// A record for an event with no messages.
    pub fn from_event(seq: u64, event: &Event) -> Result<Self, serde_json::Error> {
        Self::with_messages(seq, event, &[])
    }

    /// A record for an event and the messages recorded with it.
    pub fn with_messages(
        seq: u64,
        event: &Event,
        messages: &[Message],
    ) -> Result<Self, serde_json::Error> {
        Ok(Self {
            seq,
            at_ms: event.now_ms(),
            kind: event.kind().to_owned(),
            payload: serde_json::json!({
                "event": serde_json::to_value(event)?,
                "messages": serde_json::to_value(messages)?,
            }),
        })
    }

    /// The event and messages of a stored record.
    pub fn decode(&self) -> Result<(Event, Vec<Message>), serde_json::Error> {
        #[derive(Deserialize)]
        struct Payload {
            event: Event,
            messages: Vec<Message>,
        }
        let payload: Payload = serde_json::from_value(self.payload.clone())?;
        Ok((payload.event, payload.messages))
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

/// One named text a host keeps: a `SKILL.md` or a prompt segment, exactly as written.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SourceItem {
    /// The name the host registers it under (a file name, a row key).
    pub name: String,
    /// The text, unparsed. `agent-spec` reads and checks it.
    pub text: String,
}

/// A source could not be read.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("the source could not be read: {0}")]
pub struct SourceError(pub String);

/// Where a host keeps its skills (files in the repository, rows in a database). The library ships none.
pub trait SkillSource: Send + Sync {
    /// Every skill the host has, as written.
    fn list(&self) -> BoxFuture<'_, Result<Vec<SourceItem>, SourceError>>;
}

/// Where a host keeps its prompt segments, versioned and possibly edited by the owner. The library ships none.
pub trait PromptSource: Send + Sync {
    /// Every segment the host has, as written.
    fn list(&self) -> BoxFuture<'_, Result<Vec<SourceItem>, SourceError>>;
}

/// What a call with an effect came to, as the ledger keeps it so a retry can answer without running the effect again.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "result", rename_all = "snake_case")]
pub enum Recorded {
    /// The tool returned.
    Ok {
        /// What it returned.
        output: ToolOutput,
    },
    /// The tool failed.
    Err {
        /// What kind of failure.
        class: ToolErrorClass,
        /// The description for the trace.
        message: String,
    },
}

impl From<&Result<ToolOutput, ToolError>> for Recorded {
    fn from(result: &Result<ToolOutput, ToolError>) -> Self {
        match result {
            Ok(output) => Recorded::Ok {
                output: output.clone(),
            },
            Err(error) => Recorded::Err {
                class: error.class,
                message: error.message.clone(),
            },
        }
    }
}

impl From<Recorded> for Result<ToolOutput, ToolError> {
    fn from(recorded: Recorded) -> Self {
        match recorded {
            Recorded::Ok { output } => Ok(output),
            Recorded::Err { class, message } => Err(ToolError { class, message }),
        }
    }
}

/// What the ledger knew about a call when the driver asked to run it.
#[derive(Debug, Clone, PartialEq)]
pub enum Claim {
    /// Nobody has tried it: the intent is now recorded and the effect may run.
    Fresh,
    /// It already finished: answer with what it came to and do not run it.
    Done(Recorded),
    /// An earlier attempt recorded the intent and never the result, so the effect may or may not have happened.
    InDoubt,
}

/// Why a ledger operation failed.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("the ledger failed: {0}")]
pub struct LedgerError(pub String);

/// The side-effect ledger (plan §22): intent is written before an effect and the outcome after, so a retry, a resume or
/// a replay never does the effect twice. Reads are not ledgered.
pub trait Ledger: Send + Sync {
    /// Records the intent to run `key` if it is new, and says what is known: [`Claim::Fresh`] to the one caller that
    /// recorded it, and what happened since to every caller after.
    fn claim<'a>(&'a self, key: &'a str) -> BoxFuture<'a, Result<Claim, LedgerError>>;

    /// Records what `key` came to. Recording it again changes nothing.
    fn finish<'a>(
        &'a self,
        key: &'a str,
        outcome: &'a Recorded,
    ) -> BoxFuture<'a, Result<(), LedgerError>>;
}

/// The answer to "may this model call go ahead?", asked before every model call (plan §13).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Admit {
    /// Go ahead.
    Allowed,
    /// The host's budget refused it; the run pauses until the budget is raised.
    Denied,
}

/// The host's budget gate.
pub trait Admission: Send + Sync {
    /// Decides whether step `step` of `run` may call the model.
    fn admit(&self, run: RunId, step: u32) -> impl Future<Output = Admit> + Send;
}

/// Something that happens to a run from outside it.
#[derive(Debug, Clone, PartialEq)]
pub enum Inbound {
    /// The owner answered a request for permission.
    OwnerDecision {
        /// The call that was waiting.
        call: CallId,
        /// Whether the answer was yes.
        approve: bool,
    },
    /// A client-site tool finished.
    ClientToolResult {
        /// The call it answers.
        call: CallId,
        /// What came back.
        result: Result<ToolOutput, ToolError>,
    },
    /// The budget was raised, so a paused run may continue.
    BudgetRaised,
    /// The owner pressed Stop.
    Cancel,
}

/// The stream of outside events for one run. When it ends the client is gone, which cancels the run.
pub trait Inbox: Send {
    /// The next outside event, or `None` once no more can come.
    fn next(&mut self) -> impl Future<Output = Option<Inbound>> + Send;
}

impl<T: RunStore + ?Sized> RunStore for std::sync::Arc<T> {
    fn append(
        &self,
        run: RunId,
        record: StepRecord,
    ) -> impl Future<Output = Result<(), StoreError>> + Send {
        (**self).append(run, record)
    }

    fn load(&self, run: RunId) -> impl Future<Output = Result<Vec<StepRecord>, StoreError>> + Send {
        (**self).load(run)
    }
}
