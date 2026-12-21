//! Runs the WebAssembly tools an agent contract declares (plan §58 rung 9, ADR 2026-12-21-wasm-tools).
//!
//! [`WasmiRuntime`] answers the `WasmRuntime` port of `agent-domain`. A module is compiled and checked once, when the
//! contract is assembled; each call then runs it in a fresh instance with:
//!
//! - **fuel**: a hard count of the work it may do, spent in small slices so the clock and the run's cancellation are
//!   looked at between them;
//! - **a wall-clock deadline**, the tool's own `timeout_ms`;
//! - **a memory ceiling**, counting what the module starts with;
//! - **no ambient authority**: no WASI, no clock, no random numbers, no files, no network. The only functions it can
//!   import are the ones the contract names, each a request to a host route made with the calling audience's rights;
//! - **a cap on what it may answer**, and on how many host calls it may make.
//!
//! The calling convention a module follows is described in `agent_domain::wasm`'s module documentation (the crate root of
//! `agent-domain` re-exports its types).

#![forbid(unsafe_code)]
#![deny(missing_docs)]

use std::sync::Arc;
use std::time::Instant;

use agent_domain::{
    HOST_IMPORT_MODULE, HostFunctions, MAX_INPUT_BYTES, ResolvedLimits, WasmAnswer, WasmCall,
    WasmFailure, WasmProgram, WasmRuntime, host_status,
};
use agent_ports::{BoxFuture, CancellationToken};
use tokio::runtime::Handle;
use wasmi::{
    Caller, Config, Engine, Extern, ExternType, Linker, Memory, Module, Store, StoreLimits,
    StoreLimitsBuilder, TypedFunc, TypedResumableCall, ValType,
};

/// Fuel handed to the module at a time. Small enough that a module stuck in a loop is noticed within milliseconds of its
/// deadline; large enough that the pauses cost nothing measurable.
const FUEL_SLICE: u64 = 1_000_000;
const PAGE_BYTES: usize = 65_536;
const TABLE_ELEMENTS: usize = 10_000;

/// The engine: an interpreter, so there is no generated machine code and no way for a module to run natively.
pub struct WasmiRuntime {
    engine: Engine,
}

impl WasmiRuntime {
    /// An engine that meters fuel and refuses a module with a `start` function (which would run before any limit applies
    /// to its first call).
    pub fn new() -> Self {
        let mut config = Config::default();
        config.consume_fuel(true).allow_start_fn(false);
        Self {
            engine: Engine::new(&config),
        }
    }
}

impl Default for WasmiRuntime {
    fn default() -> Self {
        Self::new()
    }
}

impl WasmRuntime for WasmiRuntime {
    fn prepare(
        &self,
        module: &[u8],
        allowed_imports: &[String],
        limits: ResolvedLimits,
    ) -> Result<Arc<dyn WasmProgram>, String> {
        let module = Module::new(&self.engine, module)
            .map_err(|error| format!("is not a valid module: {error}"))?;
        let problems = undeclared_imports(&module, allowed_imports);
        if !problems.is_empty() {
            return Err(problems.join("; "));
        }
        let program = Compiled {
            engine: self.engine.clone(),
            module,
            allowed_imports: allowed_imports.to_vec(),
            limits,
        };
        // Everything that does not need a call is checked now: the exports, their types, and the memory it starts with.
        program
            .instantiate(State::new(
                &program.limits,
                Arc::new(NoHost),
                Handle::try_current().ok(),
                Instant::now(),
                CancellationToken::new(),
            ))
            .map_err(|error| format!("cannot be started: {error}"))?;
        Ok(Arc::new(Program(Arc::new(program))))
    }
}

/// What a module says about itself, read without running any of it: for a review screen to show next to what the contract allows.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Description {
    /// Every import, as `module.name`.
    pub imports: Vec<String>,
    /// Every export, as `name` (functions) or `name (memory)`.
    pub exports: Vec<String>,
}

/// Parses `bytes` as a module and lists its imports and exports; `None` when it is not a valid module. Nothing is instantiated.
pub fn describe(bytes: &[u8]) -> Option<Description> {
    let engine = Engine::default();
    let module = Module::new(&engine, bytes).ok()?;
    let imports = module
        .imports()
        .map(|import| format!("{}.{}", import.module(), import.name()))
        .collect();
    let exports = module
        .exports()
        .map(|export| match export.ty() {
            ExternType::Memory(_) => format!("{} (memory)", export.name()),
            _ => export.name().to_owned(),
        })
        .collect();
    Some(Description { imports, exports })
}

/// Every import the contract did not declare, as sentences.
fn undeclared_imports(module: &Module, allowed: &[String]) -> Vec<String> {
    module
        .imports()
        .filter_map(|import| {
            let name = format!("{}.{}", import.module(), import.name());
            let wanted = matches!(import.ty(), ExternType::Func(func)
                    if func.params() == [ValType::I32; 4] && func.results() == [ValType::I32]);
            let declared = import.module() == HOST_IMPORT_MODULE
                && allowed.iter().any(|allowed| allowed == import.name());
            match (declared, wanted) {
                (true, true) => None,
                (true, false) => Some(format!(
                    "imports `{name}` with a type other than (i32, i32, i32, i32) -> i32"
                )),
                (false, _) => Some(format!(
                    "imports `{name}`, which the contract does not declare"
                )),
            }
        })
        .collect()
}

/// A host that answers nothing, for the start-up check where no call is made.
struct NoHost;

impl HostFunctions for NoHost {
    fn call(
        &self,
        name: &str,
        _args: serde_json::Value,
    ) -> BoxFuture<'_, Result<serde_json::Value, String>> {
        let name = name.to_owned();
        Box::pin(async move { Err(format!("`{name}` is not available here")) })
    }
}

/// What one run's store carries: the memory ceiling, and everything a host function needs.
struct State {
    limits: StoreLimits,
    host: Arc<dyn HostFunctions>,
    runtime: Option<Handle>,
    deadline: Instant,
    cancel: CancellationToken,
    calls_left: u32,
}

impl State {
    fn new(
        limits: &ResolvedLimits,
        host: Arc<dyn HostFunctions>,
        runtime: Option<Handle>,
        deadline: Instant,
        cancel: CancellationToken,
    ) -> Self {
        Self {
            limits: StoreLimitsBuilder::new()
                .memory_size(limits.memory_pages as usize * PAGE_BYTES)
                .memories(1)
                .tables(1)
                .table_elements(TABLE_ELEMENTS)
                .instances(1)
                .trap_on_grow_failure(false)
                .build(),
            host,
            runtime,
            deadline,
            cancel,
            calls_left: limits.host_calls,
        }
    }
}

/// The module's exports a call uses.
struct Instance {
    store: Store<State>,
    memory: Memory,
    alloc: TypedFunc<i32, i32>,
    run: TypedFunc<(i32, i32), i64>,
}

/// A compiled module; cheap to clone so a call can move it onto a blocking thread.
#[derive(Clone)]
struct Program(Arc<Compiled>);

struct Compiled {
    engine: Engine,
    module: Module,
    allowed_imports: Vec<String>,
    limits: ResolvedLimits,
}

impl Compiled {
    fn instantiate(&self, state: State) -> Result<Instance, String> {
        let mut store = Store::new(&self.engine, state);
        store.limiter(|state| &mut state.limits);
        let mut linker = Linker::<State>::new(&self.engine);
        for name in &self.allowed_imports {
            let import = name.clone();
            linker
                .func_wrap(
                    HOST_IMPORT_MODULE,
                    name,
                    move |caller: Caller<'_, State>,
                          input_ptr: i32,
                          input_len: i32,
                          output_ptr: i32,
                          output_cap: i32| {
                        host_call(
                            caller,
                            &import,
                            [input_ptr, input_len, output_ptr, output_cap],
                        )
                    },
                )
                .map_err(|error| error.to_string())?;
        }
        let instance = linker
            .instantiate_and_start(&mut store, &self.module)
            .map_err(|error| error.to_string())?;
        let memory = instance
            .get_memory(&store, "memory")
            .ok_or("does not export its `memory`")?;
        let alloc = instance
            .get_typed_func::<i32, i32>(&store, "alloc")
            .map_err(|error| format!("does not export `alloc(i32) -> i32`: {error}"))?;
        let run = instance
            .get_typed_func::<(i32, i32), i64>(&store, "run")
            .map_err(|error| format!("does not export `run(i32, i32) -> i64`: {error}"))?;
        Ok(Instance {
            store,
            memory,
            alloc,
            run,
        })
    }

    fn execute(&self, call: WasmCall, runtime: Handle) -> Result<WasmAnswer, WasmFailure> {
        let input = serde_json::to_vec(&call.input)
            .map_err(|error| WasmFailure::Failed(error.to_string()))?;
        if input.len() > MAX_INPUT_BYTES {
            return Err(WasmFailure::Failed(format!(
                "the arguments are {} bytes; a module takes at most {MAX_INPUT_BYTES}",
                input.len()
            )));
        }
        let mut instance = self
            .instantiate(State::new(
                &self.limits,
                call.host.clone(),
                Some(runtime),
                call.deadline,
                call.cancel.clone(),
            ))
            .map_err(WasmFailure::Failed)?;
        let mut budget = Budget {
            left: self.limits.fuel,
            limit: self.limits.fuel,
        };
        let input_ptr = budget.call(
            &mut instance.store,
            &instance.alloc,
            i32::try_from(input.len()).unwrap_or(i32::MAX),
        )?;
        instance
            .memory
            .write(&mut instance.store, pointer(input_ptr)?, &input)
            .map_err(|_| {
                WasmFailure::Failed("`alloc` gave a place outside the module's memory".into())
            })?;
        let packed = budget.call(
            &mut instance.store,
            &instance.run,
            (input_ptr, i32::try_from(input.len()).unwrap_or(i32::MAX)),
        )?;
        read_answer(&instance, packed, call.output_cap)
    }
}

impl WasmProgram for Program {
    fn run(&self, call: WasmCall) -> BoxFuture<'_, Result<WasmAnswer, WasmFailure>> {
        let this = self.0.clone();
        Box::pin(async move {
            let runtime = Handle::current();
            tokio::task::spawn_blocking(move || this.execute(call, runtime))
                .await
                .map_err(|error| {
                    WasmFailure::Failed(format!("the module's thread failed: {error}"))
                })?
        })
    }
}

fn pointer(raw: i32) -> Result<usize, WasmFailure> {
    usize::try_from(raw)
        .map_err(|_| WasmFailure::Failed("the module gave a negative pointer".into()))
}

/// The module's answer: `(out_ptr << 32) | out_len`, read out of its memory and cut at the cap.
fn read_answer(instance: &Instance, packed: i64, cap: usize) -> Result<WasmAnswer, WasmFailure> {
    let packed = packed as u64;
    let start = (packed >> 32) as usize;
    let length = (packed & 0xFFFF_FFFF) as usize;
    let kept = length.min(cap);
    let mut bytes = vec![0; kept];
    instance
        .memory
        .read(&instance.store, start, &mut bytes)
        .map_err(|_| WasmFailure::Failed("its answer lies outside its memory".into()))?;
    Ok(WasmAnswer {
        bytes,
        truncated: length > cap,
    })
}

/// The fuel a run may still spend, handed to the module in slices.
struct Budget {
    left: u64,
    limit: u64,
}

impl Budget {
    /// Calls `func`, topping up its fuel a slice at a time and stopping it when the budget, the deadline or the run's
    /// cancellation says so.
    fn call<Params, Results>(
        &mut self,
        store: &mut Store<State>,
        func: &TypedFunc<Params, Results>,
        params: Params,
    ) -> Result<Results, WasmFailure>
    where
        Params: wasmi::WasmParams,
        Results: wasmi::WasmResults,
    {
        self.grant(store, 0)?;
        let mut step = func.call_resumable(&mut *store, params);
        loop {
            match step {
                Ok(TypedResumableCall::Finished(results)) => {
                    // What this call did not spend stays available to the next one.
                    self.left += store.get_fuel().unwrap_or(0);
                    store.set_fuel(0).ok();
                    return Ok(results);
                }
                Ok(TypedResumableCall::OutOfFuel(paused)) => {
                    self.left += store.get_fuel().unwrap_or(0);
                    self.grant(store, paused.required_fuel())?;
                    step = paused.resume(&mut *store);
                }
                Ok(TypedResumableCall::HostTrap(paused)) => {
                    return Err(stopped(store, paused.host_error().to_string()));
                }
                Err(error) => return Err(stopped(store, error.to_string())),
            }
        }
    }

    /// Sets the store's fuel to the next slice (at least `required`), or says why the run must end.
    fn grant(&mut self, store: &mut Store<State>, required: u64) -> Result<(), WasmFailure> {
        if store.data().cancel.is_cancelled() {
            return Err(WasmFailure::Cancelled);
        }
        if Instant::now() >= store.data().deadline {
            return Err(WasmFailure::TimedOut);
        }
        let slice = FUEL_SLICE.max(required).min(self.left);
        if self.left == 0 || slice < required {
            return Err(WasmFailure::OutOfFuel { limit: self.limit });
        }
        self.left -= slice;
        store
            .set_fuel(slice)
            .map_err(|error| WasmFailure::Failed(error.to_string()))
    }
}

/// Why a call that trapped ended: the run's own limits explain a trap raised by a host function.
fn stopped(store: &Store<State>, trap: String) -> WasmFailure {
    if store.data().cancel.is_cancelled() {
        WasmFailure::Cancelled
    } else if Instant::now() >= store.data().deadline {
        WasmFailure::TimedOut
    } else {
        WasmFailure::Failed(trap)
    }
}

/// One call of an import: read the arguments out of the module's memory, ask the host, write its answer back.
fn host_call(
    mut caller: Caller<'_, State>,
    name: &str,
    [input_ptr, input_len, output_ptr, output_cap]: [i32; 4],
) -> i32 {
    let state = caller.data_mut();
    if state.calls_left == 0 {
        return host_status::TOO_MANY;
    }
    state.calls_left -= 1;
    let (host, runtime, deadline, cancel) = (
        state.host.clone(),
        state.runtime.clone(),
        state.deadline,
        state.cancel.clone(),
    );
    let Some(Extern::Memory(memory)) = caller.get_export("memory") else {
        return host_status::REFUSED;
    };
    let (Ok(input_ptr), Ok(input_len), Ok(output_ptr), Ok(output_cap)) = (
        usize::try_from(input_ptr),
        usize::try_from(input_len),
        usize::try_from(output_ptr),
        usize::try_from(output_cap),
    ) else {
        return host_status::REFUSED;
    };
    if input_len > MAX_INPUT_BYTES {
        return host_status::REFUSED;
    }
    let mut arguments = vec![0; input_len];
    if memory.read(&caller, input_ptr, &mut arguments).is_err() {
        return host_status::REFUSED;
    }
    let Ok(arguments) = serde_json::from_slice(&arguments) else {
        return host_status::REFUSED;
    };
    let Some(runtime) = runtime else {
        return host_status::REFUSED;
    };
    let answer = runtime.block_on(async {
        let remaining = deadline.saturating_duration_since(Instant::now());
        tokio::select! {
            () = cancel.cancelled() => None,
            result = tokio::time::timeout(remaining, host.call(name, arguments)) => result.ok(),
        }
    });
    let Some(Ok(answer)) = answer else {
        return host_status::REFUSED;
    };
    let Ok(answer) = serde_json::to_vec(&answer) else {
        return host_status::REFUSED;
    };
    if answer.len() > output_cap {
        return host_status::TOO_BIG;
    }
    match (
        memory.write(&mut caller, output_ptr, &answer),
        i32::try_from(answer.len()),
    ) {
        (Ok(()), Ok(length)) => length,
        _ => host_status::REFUSED,
    }
}
