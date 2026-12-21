//! The executor: one call of one module under fuel, memory and size limits.
//!
//! The ABI a module follows, so a tool can be written in any language that targets WebAssembly:
//!
//! * it exports its linear `memory`;
//! * it exports `alloc(len: i32) -> i32`, which returns where the host may write `len` bytes of input;
//! * it exports the tool's function, `(ptr: i32, len: i32) -> i64`, which reads the JSON arguments at `ptr` and returns the
//!   place of its JSON answer as `(answer_ptr << 32) | answer_len`;
//! * it imports only functions of the module `host` that its contract lists as capabilities: `host.log(ptr, len)` (`log`).

use std::collections::BTreeSet;

use agent_domain::WasmLimits;
use serde_json::Value;
use wasmi::{
    Caller, Config, Engine, Error, Extern, Linker, Memory, Module, ResourceLimiter, Store,
    StoreLimits, StoreLimitsBuilder, TrapCode,
};

/// The sandbox's own ceiling on a module's size, whatever a contract says: a tool is small.
const MAX_MODULE_BYTES: usize = 1024 * 1024;
/// The import module name every host function lives under.
const HOST_MODULE: &str = "host";
/// The most log lines one call keeps, and the longest one.
const MAX_LOG_LINES: usize = 16;
const MAX_LOG_BYTES: usize = 256;

/// Why a call did not give an answer. Every variant is a refusal the model can read; none of them is the host's failure.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum Failure {
    /// The bytes are not a valid module, or are over the sandbox's size ceiling.
    #[error("the module is not usable: {0}")]
    BadModule(String),
    /// The module imports something its contract did not give it.
    #[error("the module imports `{module}.{name}`, which its contract does not allow")]
    ForbiddenImport {
        /// The import's module.
        module: String,
        /// The import's name.
        name: String,
    },
    /// The arguments are longer than the module's limit.
    #[error("the arguments are {len} bytes; the module takes at most {max}")]
    InputTooLarge {
        /// Their length.
        len: usize,
        /// The limit.
        max: u32,
    },
    /// The module did not follow the calling convention.
    #[error("the module does not follow the calling convention: {0}")]
    Convention(String),
    /// The fuel ran out: the module computed for longer than its limit allows.
    #[error("the module used up its fuel of {0}")]
    OutOfFuel(u64),
    /// The module trapped, or asked for more memory than its limit.
    #[error("the module stopped: {0}")]
    Trapped(String),
    /// The answer is longer than the module's limit.
    #[error("the module's answer is {len} bytes; its limit is {max}")]
    OutputTooLarge {
        /// Its length.
        len: usize,
        /// The limit.
        max: u32,
    },
    /// The answer is not JSON.
    #[error("the module's answer is not JSON: {0}")]
    BadAnswer(String),
}

/// What a finished call produced.
#[derive(Debug, Clone, PartialEq)]
pub struct Outcome {
    /// The module's JSON answer.
    pub value: Value,
    /// Fuel the call used, which tests and the owner's screen can compare with the limit.
    pub fuel_used: u64,
    /// What the module logged, if its contract gave it `log`.
    pub logs: Vec<String>,
}

/// What a call keeps in the store while it runs.
struct CallState {
    limits: StoreLimits,
    logs: Vec<String>,
    log_allowed: bool,
}

impl CallState {
    fn limiter(&mut self) -> &mut dyn ResourceLimiter {
        &mut self.limits
    }
}

/// An executor. One is shared by every call: it holds only the compiled-engine settings.
#[derive(Clone)]
pub struct Sandbox {
    engine: Engine,
}

impl Default for Sandbox {
    fn default() -> Self {
        Self::new()
    }
}

impl Sandbox {
    /// An executor with fuel metering on and no start function. The crate is built without 64-bit memory and SIMD, and
    /// more than one memory is refused, since a pure tool needs none of them.
    pub fn new() -> Self {
        let mut config = Config::default();
        config
            .consume_fuel(true)
            .wasm_multi_memory(false)
            // A start function runs before the contract's limits are known to the module, so the module's own entry is
            // the only code that runs.
            .allow_start_fn(false);
        Self {
            engine: Engine::new(&config),
        }
    }

    /// Checks `bytes` is a module this sandbox accepts for `capabilities`: valid, small, and importing nothing else. Runs
    /// no module code.
    pub fn inspect(&self, bytes: &[u8], capabilities: &BTreeSet<String>) -> Result<(), Failure> {
        self.compile(bytes, capabilities).map(|_| ())
    }

    fn compile(&self, bytes: &[u8], capabilities: &BTreeSet<String>) -> Result<Module, Failure> {
        if bytes.len() > MAX_MODULE_BYTES {
            return Err(Failure::BadModule(format!(
                "{} bytes is over the sandbox's {MAX_MODULE_BYTES}",
                bytes.len()
            )));
        }
        let module = Module::new(&self.engine, bytes)
            .map_err(|error| Failure::BadModule(error.to_string()))?;
        for import in module.imports() {
            let allowed = import.module() == HOST_MODULE
                && import.name() == "log"
                && capabilities.contains("log");
            if !allowed {
                return Err(Failure::ForbiddenImport {
                    module: import.module().to_owned(),
                    name: import.name().to_owned(),
                });
            }
        }
        Ok(module)
    }

    /// Calls `export` of the module in `bytes` with `input`, under `limits`, giving it the host functions in `capabilities`.
    pub fn run(
        &self,
        bytes: &[u8],
        export: &str,
        input: &Value,
        capabilities: &BTreeSet<String>,
        limits: &WasmLimits,
    ) -> Result<Outcome, Failure> {
        let module = self.compile(bytes, capabilities)?;
        let arguments =
            serde_json::to_vec(input).map_err(|error| Failure::BadAnswer(error.to_string()))?;
        if arguments.len() > limits.input_bytes as usize {
            return Err(Failure::InputTooLarge {
                len: arguments.len(),
                max: limits.input_bytes,
            });
        }

        let memory_bytes = u64::from(limits.memory_kib) * 1024;
        let mut store = Store::new(
            &self.engine,
            CallState {
                limits: StoreLimitsBuilder::new()
                    .memory_size(usize::try_from(memory_bytes).unwrap_or(usize::MAX))
                    .memories(1)
                    .tables(1)
                    .table_elements(10_000)
                    .instances(1)
                    // A refused growth traps instead of returning -1, so a module cannot keep running on a lie it told itself.
                    .trap_on_grow_failure(true)
                    .build(),
                logs: Vec::new(),
                log_allowed: capabilities.contains("log"),
            },
        );
        store.limiter(CallState::limiter);
        store
            .set_fuel(limits.fuel)
            .map_err(|error| Failure::Convention(error.to_string()))?;

        let mut linker = Linker::new(&self.engine);
        if capabilities.contains("log") {
            linker
                .func_wrap(
                    HOST_MODULE,
                    "log",
                    |mut caller: Caller<'_, CallState>, ptr: i32, len: i32| {
                        if !caller.data().log_allowed || caller.data().logs.len() >= MAX_LOG_LINES {
                            return;
                        }
                        let Some(memory) =
                            caller.get_export("memory").and_then(Extern::into_memory)
                        else {
                            return;
                        };
                        if let Some(text) = read_text(&memory, &caller, ptr, len, MAX_LOG_BYTES) {
                            caller.data_mut().logs.push(text);
                        }
                    },
                )
                .map_err(|error| Failure::Convention(error.to_string()))?;
        }
        let instance = linker
            .instantiate_and_start(&mut store, &module)
            .map_err(|error| trapped(&error, limits.fuel))?;

        let memory = instance
            .get_memory(&store, "memory")
            .ok_or_else(|| Failure::Convention("it does not export `memory`".into()))?;
        let alloc = instance
            .get_typed_func::<i32, i32>(&store, "alloc")
            .map_err(|_| Failure::Convention("it does not export `alloc(i32) -> i32`".into()))?;
        let function = instance
            .get_typed_func::<(i32, i32), i64>(&store, export)
            .map_err(|_| {
                Failure::Convention(format!("it does not export `{export}(i32, i32) -> i64`"))
            })?;

        let len = i32::try_from(arguments.len()).map_err(|_| Failure::InputTooLarge {
            len: arguments.len(),
            max: limits.input_bytes,
        })?;
        let at = alloc
            .call(&mut store, len)
            .map_err(|error| trapped(&error, limits.fuel))?;
        let start = usize::try_from(at)
            .map_err(|_| Failure::Convention("`alloc` returned a negative address".into()))?;
        memory
            .write(&mut store, start, &arguments)
            .map_err(|_| Failure::Convention("`alloc` returned room outside its memory".into()))?;

        let packed = function
            .call(&mut store, (at, len))
            .map_err(|error| trapped(&error, limits.fuel))?;
        // The answer's place is two unsigned halves; reinterpreting the packed value keeps a negative i64 from reading as a
        // negative address.
        let packed = u64::from_ne_bytes(packed.to_ne_bytes());
        let answer_len = usize::try_from(packed & 0xFFFF_FFFF).unwrap_or(usize::MAX);
        let answer_at = usize::try_from(packed >> 32).unwrap_or(usize::MAX);
        if answer_len > limits.output_bytes as usize {
            return Err(Failure::OutputTooLarge {
                len: answer_len,
                max: limits.output_bytes,
            });
        }
        let mut answer = vec![0_u8; answer_len];
        memory.read(&store, answer_at, &mut answer).map_err(|_| {
            Failure::Convention("the answer lies outside the module's memory".into())
        })?;
        let value = serde_json::from_slice(&answer)
            .map_err(|error| Failure::BadAnswer(error.to_string()))?;
        let remaining = store.get_fuel().unwrap_or(0);
        Ok(Outcome {
            value,
            fuel_used: limits.fuel.saturating_sub(remaining),
            logs: std::mem::take(&mut store.data_mut().logs),
        })
    }
}

fn read_text(
    memory: &Memory,
    caller: &Caller<'_, CallState>,
    ptr: i32,
    len: i32,
    cap: usize,
) -> Option<String> {
    let start = usize::try_from(ptr).ok()?;
    let len = usize::try_from(len).ok()?.min(cap);
    let mut bytes = vec![0_u8; len];
    memory.read(caller, start, &mut bytes).ok()?;
    Some(String::from_utf8_lossy(&bytes).into_owned())
}

/// Tells fuel running out from every other way a module can stop, since the model should be told which.
fn trapped(error: &Error, fuel: u64) -> Failure {
    if error.as_trap_code() == Some(TrapCode::OutOfFuel) {
        Failure::OutOfFuel(fuel)
    } else {
        Failure::Trapped(error.to_string())
    }
}
