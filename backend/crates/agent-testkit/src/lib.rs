//! Fakes for the harness's ports, so the runtime, other apps and the host can be tested without a
//! database, a network or a model.

#![forbid(unsafe_code)]
#![deny(missing_docs)]

use std::collections::{BTreeMap, VecDeque};
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};

use agent_core::{RunId, ToolDescriptor};
use agent_ports::{
    BoxFuture, ChunkSink, Clock, ModelError, ModelPort, ModelRequest, ModelResponse, RunStore,
    StepRecord, StoreError, Tool, ToolContext, ToolError, ToolOutput,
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

#[cfg(test)]
mod tests {
    use agent_core::{EffectClass, ErrorClass, Event, Site, Usage};
    use agent_ports::NullSink;
    use serde_json::json;
    use uuid::Uuid;

    use super::*;

    fn run_id() -> RunId {
        RunId(Uuid::nil())
    }

    fn record(seq: u64) -> StepRecord {
        StepRecord::from_event(seq, &Event::Tick { now_ms: seq }).expect("serialises")
    }

    #[tokio::test]
    async fn the_store_appends_in_order_and_loads_back() {
        let store = InMemoryRunStore::new();
        store.append(run_id(), record(0)).await.expect("first");
        store.append(run_id(), record(1)).await.expect("second");
        let loaded = store.load(run_id()).await.expect("loads");
        assert_eq!(loaded.iter().map(|r| r.seq).collect::<Vec<_>>(), vec![0, 1]);
    }

    #[tokio::test]
    async fn the_store_refuses_a_duplicate_sequence_number() {
        let store = InMemoryRunStore::new();
        store.append(run_id(), record(0)).await.expect("first");
        assert_eq!(
            store.append(run_id(), record(0)).await,
            Err(StoreError::DuplicateSeq {
                run: run_id(),
                seq: 0
            })
        );
    }

    #[tokio::test]
    async fn the_store_refuses_a_gap() {
        let store = InMemoryRunStore::new();
        assert_eq!(
            store.append(run_id(), record(2)).await,
            Err(StoreError::Gap {
                run: run_id(),
                expected: 0,
                got: 2
            })
        );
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
        let context = ToolContext {
            run: run_id(),
            call: agent_core::CallId::new("c1").expect("id"),
            idempotency_key: "k".into(),
        };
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
