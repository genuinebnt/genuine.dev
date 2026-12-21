//! The sandbox as a target of the `Dispatch` port, and the check a module's declared tests run through.

use agent_domain::{Dispatch, ModuleDecl, Request, Response, Target, WasmCall};
use agent_ports::BoxFuture;
use serde_json::Value;

use crate::{Failure, ModuleStore, Outcome, Sandbox, StoreError};

/// Why a call of a pinned module gave no answer.
#[derive(Debug, thiserror::Error)]
pub enum CallError {
    /// The pinned bytes could not be had.
    #[error(transparent)]
    Store(#[from] StoreError),
    /// The module refused or failed.
    #[error(transparent)]
    Run(#[from] Failure),
}

impl CallError {
    /// The status a host reports for it, in the numbering `agent-domain` reads: a module that overran is a timeout, a module
    /// that is not installed is unavailable, and every other fault is the module's own.
    pub fn status(&self) -> u16 {
        match self {
            Self::Store(_) => 503,
            Self::Run(Failure::InputTooLarge { .. }) => 400,
            Self::Run(Failure::OutOfFuel(_)) => 504,
            Self::Run(_) => 500,
        }
    }
}

/// The modules a host has installed, and the sandbox that runs them. Answers `wasm` targets of the dispatch port.
#[derive(Clone)]
pub struct Modules {
    sandbox: Sandbox,
    store: ModuleStore,
}

impl Modules {
    /// Runs modules found in `store`.
    pub fn new(store: ModuleStore) -> Self {
        Self {
            sandbox: Sandbox::new(),
            store,
        }
    }

    /// Runs `call` with `input`. Blocks for as long as the module computes, which its fuel bounds; an async host runs it on a
    /// thread meant for blocking work.
    pub fn call(&self, call: &WasmCall, input: &Value) -> Result<Outcome, CallError> {
        let bytes = self.store.load(&call.sha256)?;
        Ok(self.sandbox.run(
            &bytes,
            &call.export,
            input,
            &call.capabilities,
            &call.limits,
        )?)
    }
}

impl Dispatch for Modules {
    fn send(&self, request: Request) -> BoxFuture<'_, Result<Response, String>> {
        Box::pin(async move {
            let Target::Wasm(call) = request.target else {
                return Err("this port runs sandboxed modules only".to_owned());
            };
            let input = request.body.unwrap_or(Value::Null);
            let this = self.clone();
            let outcome = tokio::task::spawn_blocking(move || this.call(&call, &input))
                .await
                .map_err(|error| format!("the sandbox stopped: {error}"))?;
            Ok(match outcome {
                Ok(done) => Response {
                    status: 200,
                    body: done.value,
                },
                Err(error) => Response {
                    status: error.status(),
                    body: Value::String(error.to_string()),
                },
            })
        })
    }
}

/// One declared test a module did not pass.
#[derive(Debug, Clone, PartialEq)]
pub struct TestFailure {
    /// The test's name, or `module` for a fault found before any test ran.
    pub test: String,
    /// What went wrong, in a sentence.
    pub problem: String,
}

/// Runs the tests a module's contract declares, so a module is offered to the owner only after it answered each as written.
/// A module with no tests fails: nothing unproven is offered.
pub fn verify(modules: &Modules, module: &ModuleDecl) -> Vec<TestFailure> {
    let fault = |test: &str, problem: String| TestFailure {
        test: test.to_owned(),
        problem,
    };
    let capabilities = module.capabilities.iter().cloned().collect();
    let bytes = match modules.store.load(&module.sha256) {
        Ok(bytes) => bytes,
        Err(error) => return vec![fault("module", error.to_string())],
    };
    if let Err(error) = modules.sandbox.inspect(&bytes, &capabilities) {
        return vec![fault("module", error.to_string())];
    }
    if module.tests.is_empty() {
        return vec![fault(
            "module",
            "has no tests; a module is offered only after it answered some as written".to_owned(),
        )];
    }
    module
        .tests
        .iter()
        .filter_map(|test| {
            let export = test.export.as_deref().unwrap_or("run");
            match modules
                .sandbox
                .run(&bytes, export, &test.input, &capabilities, &module.limits)
            {
                Ok(done) if done.value == test.expect => None,
                Ok(done) => Some(fault(
                    &test.name,
                    format!("answered {} where {} was expected", done.value, test.expect),
                )),
                Err(error) => Some(fault(&test.name, error.to_string())),
            }
        })
        .collect()
}
