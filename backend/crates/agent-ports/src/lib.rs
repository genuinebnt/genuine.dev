//! Ports: the traits through which the harness reaches everything outside itself.
//!
//! Internal wiring uses generic traits with native `async fn` (no boxing). Where a trait object is needed
//! (a registry of tools, a router of models), the trait returns a boxed future instead (plan §33, P0 spike).

#![forbid(unsafe_code)]
#![deny(missing_docs)]

pub mod stores;

use std::future::Future;
use std::pin::Pin;

use agent_core::{
    CallId, Effect, ErrorClass, Event, Finding, Message, RunId, ToolCall, ToolDescriptor,
    ToolErrorClass, ToolName, Usage, Verdict, WaitReason,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tokio::sync::mpsc;
pub use tokio_util::sync::CancellationToken;

/// A boxed, sendable future, for the traits that must be usable as trait objects.
pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

/// A source of time, so tests and replays control it.
pub trait Clock: Send + Sync {
    /// Milliseconds since an arbitrary fixed start, never going backwards.
    fn now_ms(&self) -> u64;

    /// Counts on from `at_ms`, the last time in the log of a run that is being resumed. A clock that already counts across
    /// restarts has nothing to do.
    fn carry_on_from(&self, _at_ms: u64) {}
}

/// Receives what a run produces as it happens: streamed text, and every effect the driver carries out, so an
/// adapter can tell a client to run a tool or show a request for permission.
pub trait ChunkSink: Send {
    /// A piece of the answer.
    fn text(&mut self, chunk: &str);

    /// The arguments of a tool call grew while the model writes them. `call` counts the calls of this answer from 0 and
    /// `first` opens one, so a client starts over when an answer is asked for again. The default ignores it.
    fn arguments(&mut self, _tool: &ToolName, _call: u32, _json: &str, _first: bool) {}

    /// An effect the driver is about to carry out. The default ignores it.
    fn effect(&mut self, _effect: &Effect) {}

    /// The check is looking over the proposal of `call`, whose card is not shown yet. The default ignores it.
    fn checking(&mut self, _call: &CallId) {}

    /// The check could not get a proposal fixed, and the card for `call` is about to be shown with these findings still open.
    /// The default ignores it.
    fn checked(&mut self, _call: &CallId, _findings: &[Finding]) {}

    /// A running tool says what it is doing. The default ignores it.
    fn progress(&mut self, _call: &CallId, _note: &str, _done: Option<u32>, _total: Option<u32>) {}

    /// A running tool hands over a result it found early. The default ignores it.
    fn partial(&mut self, _call: &CallId, _content: &Value) {}

    /// The model port is about to make one more call for the same step (a retry, or the next model on the route). False
    /// means the run's ceiling on calls is reached: do not make it. The default allows it.
    fn another_attempt(&mut self) -> bool {
        true
    }

    /// From here on `model` answers. Said only by a port that chooses between models. The default ignores it.
    fn answering(&mut self, _model: &str) {}

    /// Nothing is happening on purpose for about `ms` milliseconds, and `why`. The default ignores it.
    fn waiting(&mut self, _why: WaitReason, _ms: u64) {}

    /// A server tool call ended: whether it returned a result rather than an error, and how long it ran in milliseconds. The
    /// default ignores it.
    fn tool_done(&mut self, _call: &CallId, _ok: bool, _ms: u64) {}

    /// The driver is about to send the model request for step `step`: everything of ours that precedes the provider
    /// (gates, hooks, request assembly) is done. The default ignores it.
    fn model_requested(&mut self, _step: u32) {}

    /// A server tool call is still running, and has been for a while; `note` is the last thing it said. The default
    /// ignores it.
    fn heartbeat(
        &mut self,
        _call: &CallId,
        _note: Option<&str>,
        _done: Option<u32>,
        _total: Option<u32>,
    ) {
    }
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

/// Where the host keeps the pictures and documents messages point at ([`agent_core::Part::File`]). The model adapter
/// reads them for each call, so neither a run's log nor its memory holds their bytes.
pub trait FileSource: Send + Sync {
    /// The bytes of the file `id`, or `None` when it is gone.
    fn read<'a>(&'a self, id: &'a str) -> BoxFuture<'a, Result<Option<Vec<u8>>, String>>;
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
    /// Cancelled when the run is stopped or ends, or when this call runs out of time. A tool that waits on anything
    /// outside this future (a spawned task, a blocking job, a child process) must stop when it fires.
    pub cancel: CancellationToken,
    /// Where the tool says what it is doing, and hands over a result it found early.
    pub progress: Progress,
    /// What the run still has, as it stood when this call started.
    pub budget: BudgetLeft,
}

impl ToolContext {
    /// A context for a call that is not part of a driven run (a test, a bench, a host calling a tool directly): never
    /// cancelled, nobody listening to progress, nothing limited.
    pub fn detached(run: RunId, call: CallId, idempotency_key: String) -> Self {
        Self {
            run,
            call,
            idempotency_key,
            cancel: CancellationToken::new(),
            progress: Progress::silent(),
            budget: BudgetLeft::unlimited(),
        }
    }
}

/// What a run may still use, read at the moment a tool call starts. A tool that can do more or less work (search a
/// little, search wide) reads it to pick.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct BudgetLeft {
    /// Model calls still allowed.
    pub steps: u32,
    /// Tokens still allowed, in and out together.
    pub tokens: u64,
    /// Money still allowed, in millionths of a dollar.
    pub cost_micros: u64,
    /// Milliseconds before the run's wall clock ends it.
    pub wall_ms: u64,
}

impl BudgetLeft {
    /// No limit at all.
    pub fn unlimited() -> Self {
        Self {
            steps: u32::MAX,
            tokens: u64::MAX,
            cost_micros: u64::MAX,
            wall_ms: u64::MAX,
        }
    }
}

/// Something a running tool reports to the run, for the client to show.
#[derive(Debug, Clone, PartialEq)]
pub enum Signal {
    /// What the tool is doing now, with optional counts ("12 of 40 files").
    Progress {
        /// A short phrase in plain words.
        note: String,
        /// How many parts are done.
        done: Option<u32>,
        /// How many parts there are.
        total: Option<u32>,
    },
    /// A result found before the call finished, which the owner can already act on.
    Partial {
        /// The result.
        content: Value,
    },
}

/// How many signals may wait for the driver at once; past that, new ones are dropped, because progress that nobody has
/// read yet is already out of date and the final result does not depend on it.
pub const SIGNAL_BACKLOG: usize = 64;

/// A signal and the call it came from.
#[derive(Debug, Clone, PartialEq)]
pub struct Reported {
    /// The call.
    pub call: CallId,
    /// What it said.
    pub signal: Signal,
}

/// The tool's end of its progress channel.
#[derive(Debug, Clone)]
pub struct Progress {
    call: Option<CallId>,
    sender: Option<mpsc::Sender<Reported>>,
}

impl Progress {
    /// A progress handle nobody listens to.
    pub fn silent() -> Self {
        Self {
            call: None,
            sender: None,
        }
    }

    /// The channel a driver reads: a handle to give out per call with [`Progress::for_call`], and the receiving end.
    pub fn channel() -> (Self, mpsc::Receiver<Reported>) {
        let (sender, receiver) = mpsc::channel(SIGNAL_BACKLOG);
        (
            Self {
                call: None,
                sender: Some(sender),
            },
            receiver,
        )
    }

    /// The handle for one call: what it says is tagged with the call's id.
    #[must_use]
    pub fn for_call(&self, call: CallId) -> Self {
        Self {
            call: Some(call),
            sender: self.sender.clone(),
        }
    }

    /// Says what the tool is doing.
    pub fn note(&self, note: impl Into<String>) {
        self.send(Signal::Progress {
            note: note.into(),
            done: None,
            total: None,
        });
    }

    /// Says what the tool is doing and how far along it is.
    pub fn counted(&self, note: impl Into<String>, done: u32, total: u32) {
        self.send(Signal::Progress {
            note: note.into(),
            done: Some(done),
            total: Some(total),
        });
    }

    /// Hands over a result found early.
    pub fn partial(&self, content: Value) {
        self.send(Signal::Partial { content });
    }

    fn send(&self, signal: Signal) {
        if let (Some(call), Some(sender)) = (&self.call, &self.sender) {
            // A full channel or a driver that has gone away both mean nobody is waiting for this.
            let _ = sender.try_send(Reported {
                call: call.clone(),
                signal,
            });
        }
    }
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
    /// What the call itself used, when it did work of the kind a model step does (a tool that runs a child run). The run
    /// counts it against its own budget, so a parent cannot be made to spend more by delegating.
    #[serde(default)]
    pub spent: Usage,
}

impl ToolOutput {
    /// A plain result with no artifact or proposal.
    pub fn content(content: Value) -> Self {
        Self {
            content,
            new_artifact: false,
            proposal_range: None,
            outside_text: false,
            spent: Usage::default(),
        }
    }

    /// The same result, noting what producing it used.
    #[must_use]
    pub fn spending(self, spent: Usage) -> Self {
        Self { spent, ..self }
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

/// Where a run keeps a value too big to put in front of the model (plan §11, §12). The model gets a handle and a preview and
/// asks for pieces; a handle belongs to the run that made it, and another run's handle finds nothing.
pub trait ArtifactStore: Send + Sync {
    /// Keeps `content` for `run` and returns its handle. `kind` says what it is (`text` or `json`).
    fn put(&self, run: RunId, kind: &str, content: String)
    -> BoxFuture<'_, Result<String, String>>;

    /// The content of `handle` if `run` made it; `None` for a handle that does not exist or belongs to another run.
    fn get<'a>(
        &'a self,
        run: RunId,
        handle: &'a str,
    ) -> BoxFuture<'a, Result<Option<String>, String>>;
}

/// A proposal about to be shown to the owner, for the check to judge.
#[derive(Debug, Clone, Copy)]
pub struct Proposed<'a> {
    /// The run that made it.
    pub run: RunId,
    /// The call, with the tool's name and its arguments.
    pub call: &'a ToolCall,
    /// What the owner last asked for, so the check can tell whether the proposal answers it.
    pub request: &'a str,
}

/// Judges a proposal in a context of its own, never the one that made it (docs/AGENT-PLAN.md §16): rules first, then a model
/// that is ideally another one. A check that cannot decide says `Pass`; it never stops a proposal on its own fault.
pub trait Verifier: Send + Sync {
    /// What the check made of `proposed`.
    fn verify<'a>(&'a self, proposed: Proposed<'a>) -> BoxFuture<'a, Verdict>;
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

    /// What is wrong with a change that could be made: things the owner may still want, so unlike [`Tool::preflight`] they
    /// are only sent back to the model a few times, and shown on the card if they stay. Asked by a run that has a
    /// [`Verifier`], before it, because a certain finding saves the judge's call.
    fn review<'a>(&'a self, _args: &'a Value) -> BoxFuture<'a, Vec<Finding>> {
        Box::pin(async { Vec::new() })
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

    /// Hands a record over and returns what settles once it is kept (or was refused), so the run can start on what follows
    /// while it is written. Records of one run are kept in the order they were handed over. A store that cannot write
    /// behind the run appends first and returns the answer.
    fn submit(&self, run: RunId, record: StepRecord) -> impl Future<Output = Receipt> + Send {
        async move { Receipt::settled(self.append(run, record).await) }
    }

    /// Every record of a run, in order.
    fn load(&self, run: RunId) -> impl Future<Output = Result<Vec<StepRecord>, StoreError>> + Send;
}

/// What [`RunStore::submit`] gives for a record: the way to learn that it was kept.
#[must_use = "a record that was refused is only known by asking its receipt"]
pub struct Receipt(BoxFuture<'static, Result<(), StoreError>>);

impl Receipt {
    /// A receipt that settles when `kept` does.
    pub fn pending(kept: impl Future<Output = Result<(), StoreError>> + Send + 'static) -> Self {
        Self(Box::pin(kept))
    }

    /// The receipt of a record whose fate is known.
    pub fn settled(kept: Result<(), StoreError>) -> Self {
        Self::pending(std::future::ready(kept))
    }

    /// Waits until the record is kept or refused.
    pub async fn kept(self) -> Result<(), StoreError> {
        self.0.await
    }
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
    /// The host's budget refused it; the run stands still, and the driver asks again until it is allowed.
    Denied,
}

/// The host's budget gate.
pub trait Admission: Send + Sync {
    /// Decides whether step `step` of `run` may call the model.
    fn admit(&self, run: RunId, step: u32) -> impl Future<Output = Admit> + Send;
}

/// A call the owner reworded before allowing it.
#[derive(Debug, Clone, PartialEq)]
pub struct OwnerEdit {
    /// The arguments the tool runs with, in place of the model's.
    pub args: Value,
    /// The words the owner wrote, which the model is told so it goes on from what was really done.
    pub words: String,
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
        /// What the owner changed before saying yes.
        edited: Option<OwnerEdit>,
    },
    /// The client's own check of a card found the proposal cannot work (a diagram its parser cannot read). The model hears
    /// what is wrong, as it does from the [`Verifier`], instead of the owner refusing a card they could never accept.
    TurnedBack {
        /// The call that was waiting.
        call: CallId,
        /// What is wrong with it.
        findings: Vec<Finding>,
    },
    /// A client-site tool finished.
    ClientToolResult {
        /// The call it answers.
        call: CallId,
        /// What came back.
        result: Result<ToolOutput, ToolError>,
    },
    /// The owner pressed Pause: what is running finishes, nothing new starts.
    Pause,
    /// The owner pressed Resume on a paused run.
    Resume,
    /// The owner pressed Stop.
    Cancel,
    /// The owner typed another message while the run was working. The driver holds it and adds it to the
    /// conversation at the next step boundary, never between a tool call and its result.
    Say(String),
}

/// The stream of outside events for one run. When it ends the client is gone, which cancels the run.
pub trait Inbox: Send {
    /// The next outside event, or `None` once no more can come.
    fn next(&mut self) -> impl Future<Output = Option<Inbound>> + Send;

    /// Resolves when the run may start its next model call. A host that gives a run's place to somebody in a hurry holds
    /// the run here, at a step boundary; most never do.
    fn turn(&self) -> BoxFuture<'static, ()> {
        Box::pin(std::future::ready(()))
    }
}

impl<T: RunStore + ?Sized> RunStore for std::sync::Arc<T> {
    fn append(
        &self,
        run: RunId,
        record: StepRecord,
    ) -> impl Future<Output = Result<(), StoreError>> + Send {
        (**self).append(run, record)
    }

    fn submit(&self, run: RunId, record: StepRecord) -> impl Future<Output = Receipt> + Send {
        (**self).submit(run, record)
    }

    fn load(&self, run: RunId) -> impl Future<Output = Result<Vec<StepRecord>, StoreError>> + Send {
        (**self).load(run)
    }
}
