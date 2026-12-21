//! A tool whose work is a sandboxed WebAssembly module (plan §58 rung 9, ADR 2026-12-21-wasm-tools, format 1.3).
//!
//! The contract names the module file, pins its SHA-256 like an MCP schema, lists the only host functions it may import
//! (each one a request to a host route, checked like an endpoint tool's) and its limits. This crate only checks and
//! describes; a [`WasmRuntime`] the host supplies compiles and runs the module, so the layering keeps the engine out of the
//! contract crate.
//!
//! # The module's side of the bargain
//!
//! A module exports `memory`, `alloc(len: i32) -> i32` and `run(ptr: i32, len: i32) -> i64`. The host writes the tool's
//! arguments (JSON) at the pointer `alloc` returns and calls `run`; `run` answers `(out_ptr << 32) | out_len`, the UTF-8
//! text of its result, normally JSON. It may import only functions of module `host`, named in the contract's `imports`,
//! each of type `(in_ptr: i32, in_len: i32, out_ptr: i32, out_cap: i32) -> i32`: the arguments (JSON) go in, the host's
//! answer (JSON) is written at `out_ptr` up to `out_cap` bytes, and the result is the number of bytes written or a
//! negative [`host_status`] code. Nothing else is reachable: no clock, no random numbers, no files, no network, so one
//! input gives one output.

use std::sync::Arc;
use std::time::Instant;

use agent_core::{ToolDescriptor, ToolErrorClass};
use agent_ports::{BoxFuture, CancellationToken, Tool, ToolContext, ToolError, ToolOutput};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::bind::{Dispatch, Target, Verb, build_request};

/// The module every import belongs to.
pub const HOST_IMPORT_MODULE: &str = "host";

/// What an import returns when it cannot give the module an answer.
pub mod host_status {
    /// The call was refused or failed; the module is told nothing more.
    pub const REFUSED: i32 = -1;
    /// The answer does not fit in the module's buffer.
    pub const TOO_BIG: i32 = -2;
    /// The module has made as many calls as its limits allow.
    pub const TOO_MANY: i32 = -3;
}

/// The fuel a module has when the contract gives none: a few milliseconds of work.
pub const DEFAULT_FUEL: u64 = 20_000_000;
/// The most fuel a contract may give a module.
pub const MAX_FUEL: u64 = 1_000_000_000;
/// The memory a module may grow to when the contract says nothing: 1 MiB.
pub const DEFAULT_MEMORY_PAGES: u32 = 16;
/// The most memory a contract may give a module: 16 MiB.
pub const MAX_MEMORY_PAGES: u32 = 256;
/// The host calls a module may make in one run when the contract says nothing.
pub const DEFAULT_HOST_CALLS: u32 = 8;
/// The most host calls a contract may allow in one run.
pub const MAX_HOST_CALLS: u32 = 64;
/// The largest module file accepted.
pub const MAX_MODULE_BYTES: usize = 1024 * 1024;
/// The most host functions a module may import.
pub const MAX_IMPORTS: usize = 16;
/// The largest argument text a tool call may hand a module.
pub const MAX_INPUT_BYTES: usize = 256 * 1024;

/// One host function a module may import: a request to a host route, made with the rights of the audience whose run called
/// the tool.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct WasmImport {
    /// The function's name in module `host`.
    pub name: String,
    /// What the request does. A write is allowed only to a tool that proposes, and is stored as a proposal.
    pub verb: Verb,
    /// The path template; `{name}` segments and `query` fill from the arguments the module passes.
    pub path: String,
    /// Arguments sent as query values.
    #[serde(default)]
    pub query: Vec<String>,
}

/// What a module may use up. Each is a ceiling the run is stopped at; the time limit is the tool's `timeout_ms`.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(deny_unknown_fields)]
pub struct WasmLimits {
    /// Work, in the engine's fuel units (about one per simple instruction). [`DEFAULT_FUEL`] when left out.
    #[serde(default)]
    pub fuel: Option<u64>,
    /// Memory, in 64 KiB pages, counting what the module starts with. [`DEFAULT_MEMORY_PAGES`] when left out.
    #[serde(default)]
    pub memory_pages: Option<u32>,
    /// Calls to its imports in one run. [`DEFAULT_HOST_CALLS`] when left out.
    #[serde(default)]
    pub host_calls: Option<u32>,
}

/// [`WasmLimits`] with every default filled in and checked against the format's ceilings.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ResolvedLimits {
    /// Fuel for one run.
    pub fuel: u64,
    /// Memory pages for one run.
    pub memory_pages: u32,
    /// Calls to imports in one run.
    pub host_calls: u32,
}

impl WasmLimits {
    pub(crate) fn resolve(self) -> ResolvedLimits {
        ResolvedLimits {
            fuel: self.fuel.unwrap_or(DEFAULT_FUEL),
            memory_pages: self.memory_pages.unwrap_or(DEFAULT_MEMORY_PAGES),
            host_calls: self.host_calls.unwrap_or(DEFAULT_HOST_CALLS),
        }
    }

    pub(crate) fn problems(self) -> Vec<String> {
        let mut found = Vec::new();
        let limits = self.resolve();
        if !(1..=MAX_FUEL).contains(&limits.fuel) {
            found.push(format!("limits.fuel must be from 1 to {MAX_FUEL}"));
        }
        if !(1..=MAX_MEMORY_PAGES).contains(&limits.memory_pages) {
            found.push(format!(
                "limits.memory_pages must be from 1 to {MAX_MEMORY_PAGES}"
            ));
        }
        if limits.host_calls > MAX_HOST_CALLS {
            found.push(format!("limits.host_calls may be at most {MAX_HOST_CALLS}"));
        }
        found
    }
}

/// A function the host lets a module call, by name. The host's answer is JSON; a refusal says why in text the module never
/// sees (it is only told [`host_status::REFUSED`]).
pub trait HostFunctions: Send + Sync {
    /// Calls the import `name` with the arguments the module passed.
    fn call(&self, name: &str, args: Value) -> BoxFuture<'_, Result<Value, String>>;
}

/// One run of a prepared module.
pub struct WasmCall {
    /// The tool's arguments.
    pub input: Value,
    /// When the run must be over, whatever fuel is left.
    pub deadline: Instant,
    /// The most bytes of the module's answer to keep; the rest is cut.
    pub output_cap: usize,
    /// Stops the run early when the run it belongs to ends.
    pub cancel: CancellationToken,
    /// What the module's imports reach.
    pub host: Arc<dyn HostFunctions>,
}

/// What a module answered.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct WasmAnswer {
    /// The module's answer, at most [`WasmCall::output_cap`] bytes.
    pub bytes: Vec<u8>,
    /// Whether the module answered with more and the rest was cut.
    pub truncated: bool,
}

/// Why a run did not give an answer.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum WasmFailure {
    /// The module used all its fuel.
    #[error("the module ran out of fuel after {limit} units of work")]
    OutOfFuel {
        /// The limit it had.
        limit: u64,
    },
    /// The wall-clock limit passed before it finished.
    #[error("the module did not finish in time")]
    TimedOut,
    /// The run it belonged to ended first.
    #[error("the module was stopped because the run ended")]
    Cancelled,
    /// The module trapped (an out-of-range access, a division by zero, an unreachable) or broke the calling convention.
    #[error("the module failed: {0}")]
    Failed(String),
}

/// A module that was compiled and checked, ready to run any number of times; each run starts from a fresh instance, so
/// nothing carries over from one call to the next.
pub trait WasmProgram: Send + Sync {
    /// Runs the module once.
    fn run(&self, call: WasmCall) -> BoxFuture<'_, Result<WasmAnswer, WasmFailure>>;
}

/// The engine that runs sandboxed modules, which the host supplies. It is the only place module code executes.
pub trait WasmRuntime: Send + Sync {
    /// Compiles and checks `module`, or says what is wrong: it is not valid WebAssembly, it imports anything other than
    /// the `allowed_imports` of module `host`, it is missing an export of the calling convention, or it starts with more
    /// memory than `limits` allows. Nothing of the module runs here.
    fn prepare(
        &self,
        module: &[u8],
        allowed_imports: &[String],
        limits: ResolvedLimits,
    ) -> Result<Arc<dyn WasmProgram>, String>;
}

/// Which audiences the host lets have sandboxed tools, and the engine that runs them.
#[derive(Clone)]
pub struct WasmHost {
    /// The engine.
    pub runtime: Arc<dyn WasmRuntime>,
    /// The audiences whose tools may be a module. A module is code the assistant or the owner wrote, so a host names the
    /// owner's audience here and leaves visitors out.
    pub audiences: std::collections::BTreeSet<String>,
}

/// The host functions of one tool, built for one audience: each import is a request to its route through the dispatch
/// port, so the route still checks who is asking.
struct Imports {
    audience: String,
    imports: Vec<WasmImport>,
    dispatch: Arc<dyn Dispatch>,
    wrote: Arc<std::sync::atomic::AtomicBool>,
}

impl HostFunctions for Imports {
    fn call(&self, name: &str, args: Value) -> BoxFuture<'_, Result<Value, String>> {
        let name = name.to_owned();
        Box::pin(async move {
            let import = self
                .imports
                .iter()
                .find(|import| import.name == name)
                .ok_or_else(|| format!("`{name}` is not a declared import"))?;
            let request = build_request(
                &self.audience,
                Target::Host,
                import.verb,
                &import.path,
                &import.query,
                args,
            )
            .map_err(|error| error.message)?;
            let response = self.dispatch.send(request).await?;
            if !(200..300).contains(&response.status) {
                return Err(format!("the host answered {}", response.status));
            }
            if import.verb == Verb::Write {
                self.wrote.store(true, std::sync::atomic::Ordering::Relaxed);
            }
            Ok(response.body)
        })
    }
}

/// A sandboxed tool built for one audience.
#[derive(Clone)]
pub(crate) struct WasmTool {
    pub(crate) audience: String,
    pub(crate) descriptor: ToolDescriptor,
    pub(crate) program: Arc<dyn WasmProgram>,
    pub(crate) imports: Vec<WasmImport>,
    pub(crate) dispatch: Arc<dyn Dispatch>,
}

fn failure(class: ToolErrorClass, message: impl Into<String>) -> ToolError {
    ToolError {
        class,
        message: message.into(),
    }
}

/// The result the model reads: the module's JSON, or, when the answer was cut, the text that was kept and a plain
/// notice, shortened until the whole result fits `cap`.
fn content_of(answer: &WasmAnswer, cap: usize) -> Result<Value, ToolError> {
    if !answer.truncated {
        return serde_json::from_slice(&answer.bytes)
            .map_err(|_| failure(ToolErrorClass::Failed, "the module's answer is not JSON"));
    }
    let mut kept = String::from_utf8_lossy(&answer.bytes).into_owned();
    loop {
        let content = serde_json::json!({ "truncated": true, "text": kept });
        if serde_json::to_vec(&content).is_ok_and(|bytes| bytes.len() <= cap) || kept.is_empty() {
            return Ok(content);
        }
        let shorter = kept.len() - kept.len().div_ceil(8).min(kept.len());
        let boundary = (0..=shorter)
            .rev()
            .find(|at| kept.is_char_boundary(*at))
            .unwrap_or(0);
        kept.truncate(boundary);
    }
}

impl Tool for WasmTool {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let wrote = Arc::new(std::sync::atomic::AtomicBool::new(false));
            let cap = self.descriptor.output_cap_bytes as usize;
            let call = WasmCall {
                input: args,
                deadline: Instant::now()
                    + std::time::Duration::from_millis(u64::from(self.descriptor.timeout_ms)),
                output_cap: cap,
                cancel: context.cancel.clone(),
                host: Arc::new(Imports {
                    audience: self.audience.clone(),
                    imports: self.imports.clone(),
                    dispatch: self.dispatch.clone(),
                    wrote: wrote.clone(),
                }),
            };
            let answer = self.program.run(call).await.map_err(|error| {
                let class = match error {
                    WasmFailure::TimedOut => ToolErrorClass::Timeout,
                    WasmFailure::OutOfFuel { .. } => ToolErrorClass::TooLarge,
                    WasmFailure::Cancelled => ToolErrorClass::Unavailable,
                    WasmFailure::Failed(_) => ToolErrorClass::Failed,
                };
                failure(class, error.to_string())
            })?;
            let mut output = ToolOutput::content(content_of(&answer, cap)?);
            output.new_artifact = wrote.load(std::sync::atomic::Ordering::Relaxed);
            Ok(output)
        })
    }
}

/// The SHA-256 of a module file, as 64 lower-case hex digits: what `sha256` in the contract pins.
pub fn module_sha256(module: &[u8]) -> String {
    use sha2::{Digest, Sha256};
    Sha256::digest(module)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// What the contract says about a module, as the assembler reads it.
pub(crate) struct Declared<'a> {
    pub(crate) module: &'a str,
    pub(crate) sha256: &'a str,
    pub(crate) imports: &'a [WasmImport],
    pub(crate) limits: WasmLimits,
}

fn import_problems(
    decl: &crate::ToolDecl,
    imports: &[WasmImport],
    open: &std::collections::BTreeSet<String>,
    host: &crate::HostBindings,
) -> Vec<String> {
    use agent_core::EffectClass;
    let mut found = Vec::new();
    if imports.len() > MAX_IMPORTS {
        found.push(format!(
            "a module may import at most {MAX_IMPORTS} functions"
        ));
    }
    let mut seen = std::collections::BTreeSet::new();
    for import in imports {
        let name = &import.name;
        if name.is_empty()
            || !name
                .chars()
                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_')
        {
            found.push(format!(
                "import `{name}` must be lower-case letters, digits and `_`"
            ));
        }
        if !seen.insert(name.as_str()) {
            found.push(format!("import `{name}` is declared twice"));
        }
        if let Some(problem) = crate::bind::path_problem(&import.path) {
            found.push(format!("import `{name}`: path `{}` {problem}", import.path));
            continue;
        }
        let grants = match (decl.effect, import.verb) {
            (EffectClass::Propose, Verb::Write) => &host.writes,
            (EffectClass::Read | EffectClass::Propose, Verb::Read) => &host.reads,
            (_, Verb::Write) => {
                found.push(format!("import `{name}`: a reading tool cannot write"));
                continue;
            }
            (EffectClass::External, _) => continue,
        };
        let refused = crate::uncovered(grants, &import.path, open);
        if !refused.is_empty() {
            found.push(format!(
                "import `{name}`: path `{}` is not one the host lets tools {} for {}",
                import.path,
                if import.verb == Verb::Write {
                    "write to"
                } else {
                    "read"
                },
                crate::names(&refused)
            ));
        }
    }
    found
}

/// Checks one `wasm` tool and has the runtime compile it. Every problem found is added to `problems`; the tool comes back
/// only when there were none.
pub(crate) fn build(
    decl: &crate::ToolDecl,
    declared: &Declared<'_>,
    modules: &std::collections::BTreeMap<String, Arc<[u8]>>,
    open: &std::collections::BTreeSet<String>,
    host: &crate::HostBindings,
    descriptor: ToolDescriptor,
    problems: &mut Vec<String>,
) -> Option<WasmTool> {
    use agent_core::EffectClass;
    let before = problems.len();
    let name = &decl.name;
    let Some(wasm) = &host.wasm else {
        problems.push(format!(
            "{name}: the host runs no sandboxed tools, so a `wasm` binding is refused"
        ));
        return None;
    };
    if !matches!(decl.effect, EffectClass::Read | EffectClass::Propose) {
        problems.push(format!(
            "{name}: a sandboxed tool may only read or propose, never reach outside"
        ));
    }
    for audience in open.iter().filter(|a| !wasm.audiences.contains(*a)) {
        problems.push(format!(
            "{name}: open to `{audience}`, which the host does not let have sandboxed tools"
        ));
    }
    problems.extend(
        declared
            .limits
            .problems()
            .into_iter()
            .map(|p| format!("{name}: {p}")),
    );
    problems.extend(
        import_problems(decl, declared.imports, open, host)
            .into_iter()
            .map(|p| format!("{name}: {p}")),
    );
    let pin_is_hex = declared.sha256.len() == 64
        && declared
            .sha256
            .chars()
            .all(|c| c.is_ascii_digit() || ('a'..='f').contains(&c));
    if !pin_is_hex {
        problems.push(format!("{name}: sha256 must be 64 lower-case hex digits"));
    }
    let Some(bytes) = modules.get(declared.module) else {
        problems.push(format!(
            "{name}: module `{}` was not read; load the contract with `DomainContract::load`",
            declared.module
        ));
        return None;
    };
    if bytes.len() > MAX_MODULE_BYTES {
        problems.push(format!(
            "{name}: module `{}` is {} bytes; the most allowed is {MAX_MODULE_BYTES}",
            declared.module,
            bytes.len()
        ));
    }
    let actual = module_sha256(bytes);
    if pin_is_hex && actual != declared.sha256 {
        problems.push(format!(
            "{name}: module `{}` hashes to {actual}, not the {} pinned; the owner reviewed a different file",
            declared.module, declared.sha256
        ));
    }
    if problems.len() > before {
        return None;
    }
    let allowed: Vec<String> = declared.imports.iter().map(|i| i.name.clone()).collect();
    match wasm
        .runtime
        .prepare(bytes, &allowed, declared.limits.resolve())
    {
        Ok(program) => Some(WasmTool {
            audience: String::new(),
            descriptor,
            program,
            imports: declared.imports.to_vec(),
            dispatch: host.dispatch.clone(),
        }),
        Err(why) => {
            problems.push(format!("{name}: module `{}` {why}", declared.module));
            None
        }
    }
}
