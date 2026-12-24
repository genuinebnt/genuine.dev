//! Fakes for the harness's ports, so the runtime, other apps and the host can be tested without a
//! database, a network or a model.

#![forbid(unsafe_code)]
#![deny(missing_docs)]

pub mod cassette;
pub mod conformance;
pub mod stores;

use std::collections::{BTreeMap, VecDeque};
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};

use agent_core::{Effect, RunId, ToolDescriptor};
use agent_ports::{
    Admission, Admit, ArtifactStore, BoxFuture, ChunkSink, Claim, Clock, Inbound, Inbox, Ledger,
    LedgerError, ModelError, ModelPort, ModelRequest, ModelResponse, PromptSource, Receipt,
    Recorded, RunStore, SkillSource, SourceError, SourceItem, StepRecord, StoreError, Tool,
    ToolContext, ToolError, ToolOutput,
};
use serde_json::Value;

pub use agent_core::tool::testing::descriptor;

/// A clock the test moves by hand.
#[derive(Debug, Default)]
pub struct FakeClock {
    now: AtomicU64,
}

impl FakeClock {
    /// A clock starting at `start_ms`.
    pub fn new(start_ms: u64) -> Self {
        Self {
            now: AtomicU64::new(start_ms),
        }
    }

    /// Moves time forward.
    pub fn advance(&self, ms: u64) {
        self.now.fetch_add(ms, Ordering::SeqCst);
    }
}

impl Clock for FakeClock {
    fn now_ms(&self) -> u64 {
        self.now.load(Ordering::SeqCst)
    }
}

/// A model that answers from a script, one entry per call, and remembers what it was asked.
#[derive(Debug, Default)]
pub struct ScriptedModel {
    script: Mutex<VecDeque<Result<ModelResponse, ModelError>>>,
    requests: Mutex<Vec<ModelRequest>>,
}

impl ScriptedModel {
    /// A model that will give these answers in order.
    pub fn new(script: impl IntoIterator<Item = Result<ModelResponse, ModelError>>) -> Self {
        Self {
            script: Mutex::new(script.into_iter().collect()),
            requests: Mutex::new(Vec::new()),
        }
    }

    /// Every request received so far.
    pub fn requests(&self) -> Vec<ModelRequest> {
        self.requests.lock().map(|r| r.clone()).unwrap_or_default()
    }
}

impl ModelPort for ScriptedModel {
    fn complete<'a>(
        &'a self,
        request: ModelRequest,
        sink: &'a mut dyn ChunkSink,
    ) -> BoxFuture<'a, Result<ModelResponse, ModelError>> {
        Box::pin(async move {
            if let Ok(mut requests) = self.requests.lock() {
                requests.push(request);
            }
            let next = self
                .script
                .lock()
                .ok()
                .and_then(|mut script| script.pop_front());
            match next {
                Some(Ok(response)) => {
                    if !response.text.is_empty() {
                        sink.text(&response.text);
                    }
                    Ok(response)
                }
                Some(Err(error)) => Err(error),
                None => Err(ModelError {
                    class: agent_core::ErrorClass::Unknown,
                    retry_after_ms: None,
                    message: "the scripted model ran out of answers".into(),
                }),
            }
        })
    }
}

/// Skills or prompt segments held in memory, for tests and examples.
#[derive(Debug, Default, Clone)]
pub struct InMemorySource {
    items: Vec<SourceItem>,
    failure: Option<String>,
}

impl InMemorySource {
    /// A source holding `(name, text)` pairs.
    pub fn with<'a>(items: impl IntoIterator<Item = (&'a str, &'a str)>) -> Self {
        Self {
            items: items
                .into_iter()
                .map(|(name, text)| SourceItem {
                    name: name.to_owned(),
                    text: text.to_owned(),
                })
                .collect(),
            failure: None,
        }
    }

    /// A source that cannot be read.
    pub fn failing(reason: &str) -> Self {
        Self {
            items: Vec::new(),
            failure: Some(reason.to_owned()),
        }
    }

    fn read(&self) -> Result<Vec<SourceItem>, SourceError> {
        match &self.failure {
            Some(reason) => Err(SourceError(reason.clone())),
            None => Ok(self.items.clone()),
        }
    }
}

impl SkillSource for InMemorySource {
    fn list(&self) -> BoxFuture<'_, Result<Vec<SourceItem>, SourceError>> {
        Box::pin(async move { self.read() })
    }
}

impl PromptSource for InMemorySource {
    fn list(&self) -> BoxFuture<'_, Result<Vec<SourceItem>, SourceError>> {
        Box::pin(async move { self.read() })
    }
}

/// A ledger in memory with the semantics every backend must share (see [`conformance::ledger_conformance`]).
#[derive(Debug, Default)]
pub struct InMemoryLedger {
    entries: Mutex<BTreeMap<String, Option<Recorded>>>,
}

impl InMemoryLedger {
    /// An empty ledger.
    pub fn new() -> Self {
        Self::default()
    }

    /// Records an intent without a result, as a crash between the intent and the effect's end leaves it.
    pub fn leave_in_doubt(&self, key: &str) {
        if let Ok(mut entries) = self.entries.lock() {
            entries.entry(key.to_owned()).or_insert(None);
        }
    }
}

impl Ledger for InMemoryLedger {
    fn claim<'a>(&'a self, key: &'a str) -> BoxFuture<'a, Result<Claim, LedgerError>> {
        Box::pin(async move {
            let mut entries = self
                .entries
                .lock()
                .map_err(|_| LedgerError("lock poisoned".into()))?;
            Ok(match entries.get(key) {
                None => {
                    entries.insert(key.to_owned(), None);
                    Claim::Fresh
                }
                Some(None) => Claim::InDoubt,
                Some(Some(recorded)) => Claim::Done(recorded.clone()),
            })
        })
    }

    fn finish<'a>(
        &'a self,
        key: &'a str,
        outcome: &'a Recorded,
    ) -> BoxFuture<'a, Result<(), LedgerError>> {
        Box::pin(async move {
            let mut entries = self
                .entries
                .lock()
                .map_err(|_| LedgerError("lock poisoned".into()))?;
            // The first recorded outcome stands: a repeat changes nothing.
            let entry = entries.entry(key.to_owned()).or_insert(None);
            if entry.is_none() {
                *entry = Some(outcome.clone());
            }
            Ok(())
        })
    }
}

/// A run store in memory that enforces the same ordering rules as the real one.
#[derive(Debug, Default)]
pub struct InMemoryRunStore {
    logs: Mutex<BTreeMap<RunId, Vec<StepRecord>>>,
}

impl InMemoryRunStore {
    /// An empty store.
    pub fn new() -> Self {
        Self::default()
    }
}

impl RunStore for InMemoryRunStore {
    async fn append(&self, run: RunId, record: StepRecord) -> Result<(), StoreError> {
        let mut logs = self
            .logs
            .lock()
            .map_err(|_| StoreError::Backend("lock poisoned".into()))?;
        let log = logs.entry(run).or_default();
        let expected = log.len() as u64;
        if record.seq < expected {
            return Err(StoreError::DuplicateSeq {
                run,
                seq: record.seq,
            });
        }
        if record.seq > expected {
            return Err(StoreError::Gap {
                run,
                expected,
                got: record.seq,
            });
        }
        log.push(record);
        Ok(())
    }

    async fn load(&self, run: RunId) -> Result<Vec<StepRecord>, StoreError> {
        let logs = self
            .logs
            .lock()
            .map_err(|_| StoreError::Backend("lock poisoned".into()))?;
        Ok(logs.get(&run).cloned().unwrap_or_default())
    }
}

/// A run log whose process dies between two writes: the first `keeps` records are kept, and every later one is taken over
/// and never written, as when the writer still held it at the crash. A run on it stands still where it waits for one of
/// those; the test cuts it off there and resumes from [`CrashingRunStore::kept`].
#[derive(Debug)]
pub struct CrashingRunStore {
    kept: std::sync::Arc<InMemoryRunStore>,
    keeps: u64,
}

impl CrashingRunStore {
    /// A log that keeps the first `keeps` records of each run.
    pub fn after(keeps: u64) -> Self {
        Self {
            kept: std::sync::Arc::default(),
            keeps,
        }
    }

    /// What is left after the crash.
    pub fn kept(&self) -> std::sync::Arc<InMemoryRunStore> {
        self.kept.clone()
    }
}

impl RunStore for CrashingRunStore {
    async fn append(&self, run: RunId, record: StepRecord) -> Result<(), StoreError> {
        self.submit(run, record).await.kept().await
    }

    async fn submit(&self, run: RunId, record: StepRecord) -> Receipt {
        if record.seq >= self.keeps {
            return Receipt::pending(std::future::pending());
        }
        Receipt::settled(self.kept.append(run, record).await)
    }

    async fn load(&self, run: RunId) -> Result<Vec<StepRecord>, StoreError> {
        self.kept.load(run).await
    }
}

/// Artifacts kept in memory, each tagged with the run that made it, as the real store does.
#[derive(Debug, Default)]
pub struct InMemoryArtifacts {
    kept: Mutex<BTreeMap<String, (RunId, String)>>,
}

impl ArtifactStore for InMemoryArtifacts {
    fn put(
        &self,
        run: RunId,
        _kind: &str,
        content: String,
    ) -> BoxFuture<'_, Result<String, String>> {
        Box::pin(async move {
            let mut kept = self.kept.lock().map_err(|_| "lock poisoned".to_owned())?;
            let handle = format!("art_{}", kept.len() + 1);
            kept.insert(handle.clone(), (run, content));
            Ok(handle)
        })
    }

    fn get<'a>(
        &'a self,
        run: RunId,
        handle: &'a str,
    ) -> BoxFuture<'a, Result<Option<String>, String>> {
        Box::pin(async move {
            let kept = self.kept.lock().map_err(|_| "lock poisoned".to_owned())?;
            Ok(kept
                .get(handle)
                .filter(|(owner, _)| *owner == run)
                .map(|(_, content)| content.clone()))
        })
    }
}

/// A tool whose answer is a function of its arguments.
pub struct FnTool<F> {
    descriptor: ToolDescriptor,
    behaviour: F,
}

impl<F> FnTool<F>
where
    F: Fn(&Value) -> Result<ToolOutput, ToolError> + Send + Sync,
{
    /// Wraps a closure as a tool.
    pub fn new(descriptor: ToolDescriptor, behaviour: F) -> Self {
        Self {
            descriptor,
            behaviour,
        }
    }
}

impl<F> Tool for FnTool<F>
where
    F: Fn(&Value) -> Result<ToolOutput, ToolError> + Send + Sync,
{
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        _context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move { (self.behaviour)(&args) })
    }
}

/// A budget gate that answers from a script and allows everything once the script runs out.
#[derive(Debug, Default)]
pub struct ScriptedAdmission {
    answers: Mutex<VecDeque<Admit>>,
}

impl ScriptedAdmission {
    /// A gate that gives these answers first.
    pub fn new(answers: impl IntoIterator<Item = Admit>) -> Self {
        Self {
            answers: Mutex::new(answers.into_iter().collect()),
        }
    }
}

impl Admission for ScriptedAdmission {
    async fn admit(&self, _run: RunId, _step: u32) -> Admit {
        self.answers
            .lock()
            .ok()
            .and_then(|mut answers| answers.pop_front())
            .unwrap_or(Admit::Allowed)
    }
}

/// An inbox that delivers a script. After the script it either stays silent forever (a client that is
/// connected but quiet) or reports that it is closed (a client that went away).
#[derive(Debug)]
pub struct ScriptedInbox {
    events: VecDeque<Inbound>,
    closes_after: bool,
}

impl ScriptedInbox {
    /// Delivers `events`, then stays silent.
    pub fn then_silent(events: impl IntoIterator<Item = Inbound>) -> Self {
        Self {
            events: events.into_iter().collect(),
            closes_after: false,
        }
    }

    /// Delivers `events`, then closes.
    pub fn then_closed(events: impl IntoIterator<Item = Inbound>) -> Self {
        Self {
            events: events.into_iter().collect(),
            closes_after: true,
        }
    }
}

impl Inbox for ScriptedInbox {
    async fn next(&mut self) -> Option<Inbound> {
        if let Some(event) = self.events.pop_front() {
            return Some(event);
        }
        if self.closes_after {
            return None;
        }
        std::future::pending().await
    }
}

/// A sink that remembers the text and the effects it was shown.
#[derive(Debug, Default)]
pub struct RecordingSink {
    /// All streamed text, joined.
    pub text: String,
    /// Every effect, in order.
    pub effects: Vec<Effect>,
    /// The calls whose cards were shown with findings still open, and what they were.
    pub checked: Vec<(agent_core::CallId, Vec<agent_core::Finding>)>,
    /// Every wait on purpose the run announced, in order.
    pub waits: Vec<agent_core::WaitReason>,
    /// The arguments shown while they were written, by the tool and which call of its answer; a first piece starts again.
    pub arguments: std::collections::BTreeMap<(String, u32), String>,
}

impl ChunkSink for RecordingSink {
    fn text(&mut self, chunk: &str) {
        self.text.push_str(chunk);
    }

    fn effect(&mut self, effect: &Effect) {
        self.effects.push(effect.clone());
    }

    fn arguments(&mut self, tool: &agent_core::ToolName, call: u32, json: &str, first: bool) {
        let written = self
            .arguments
            .entry((tool.as_str().to_owned(), call))
            .or_default();
        if first {
            written.clear();
        }
        written.push_str(json);
    }

    fn waiting(&mut self, why: agent_core::WaitReason, _ms: u64) {
        self.waits.push(why);
    }

    fn checked(&mut self, call: &agent_core::CallId, findings: &[agent_core::Finding]) {
        self.checked.push((call.clone(), findings.to_vec()));
    }
}

#[cfg(test)]
mod tests {
    use agent_core::{EffectClass, ErrorClass, Site, Usage};
    use agent_ports::NullSink;
    use serde_json::json;
    use uuid::Uuid;

    use super::*;

    fn run_id() -> RunId {
        RunId(Uuid::nil())
    }

    #[tokio::test]
    async fn the_in_memory_store_passes_the_run_store_conformance_suite() {
        conformance::run_store_conformance(&InMemoryRunStore::new()).await;
    }

    #[tokio::test]
    async fn the_in_memory_ledger_passes_the_ledger_conformance_suite() {
        conformance::ledger_conformance(&InMemoryLedger::new()).await;
    }

    #[tokio::test]
    async fn the_scripted_model_streams_text_and_records_requests() {
        struct Collect(String);
        impl ChunkSink for Collect {
            fn text(&mut self, chunk: &str) {
                self.0.push_str(chunk);
            }
        }
        let response = ModelResponse {
            text: "hello".into(),
            calls: vec![],
            usage: Usage::default(),
        };
        let model = ScriptedModel::new([Ok(response.clone())]);
        let mut sink = Collect(String::new());
        let request = ModelRequest {
            step: 1,
            messages: vec![],
            tools: vec![],
        };
        assert_eq!(model.complete(request, &mut sink).await, Ok(response));
        assert_eq!(sink.0, "hello");
        assert_eq!(model.requests().len(), 1);
    }

    #[tokio::test]
    async fn an_exhausted_script_is_an_error_not_a_hang() {
        let model = ScriptedModel::new([]);
        let request = ModelRequest {
            step: 1,
            messages: vec![],
            tools: vec![],
        };
        let error = model
            .complete(request, &mut NullSink)
            .await
            .expect_err("no answers left");
        assert_eq!(error.class, ErrorClass::Unknown);
    }

    #[tokio::test]
    async fn a_closure_tool_answers_from_its_arguments() {
        let tool = FnTool::new(
            descriptor("echo", EffectClass::Read, Site::Server),
            |args| Ok(ToolOutput::content(args.clone())),
        );
        let context = ToolContext::detached(
            run_id(),
            agent_core::CallId::new("c1").expect("id"),
            "k".into(),
        );
        let output = tool.call(context, json!({"a": 1})).await.expect("ok");
        assert_eq!(output.content, json!({"a": 1}));
    }

    #[test]
    fn the_fake_clock_only_moves_when_told() {
        let clock = FakeClock::new(10);
        assert_eq!(clock.now_ms(), 10);
        clock.advance(5);
        assert_eq!(clock.now_ms(), 15);
    }
}
