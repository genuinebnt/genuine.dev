//! Runs a small WebAssembly tool the assistant may have written (docs/AGENT-PLAN.md §58 rung 9, docs/AGENT-WASM.md).
//!
//! A module is pure computation: JSON in, JSON out. It has no network, no files, no clock and no way to start anything. It
//! is given only the host functions its contract names (and the host granted), a fuel budget that ends any loop, a memory
//! cap, and caps on what goes in and what comes out. Anything it imports beyond that stops it before its first instruction.
//!
//! * [`Sandbox`] runs one call of one module's bytes.
//! * [`ModuleStore`] finds those bytes by the hash a contract pinned, and refuses a file whose bytes hash otherwise.
//! * [`Modules`] answers the `Dispatch` port of `agent-domain` for `wasm` targets, so a contract's tool reaches the sandbox
//!   the way it reaches any other target; [`verify`] runs a module's declared tests.
//!
//! The app's API never links this crate: the runner service does, and the API reaches it over its own authenticated route.

mod dispatch;
mod sandbox;
mod store;

pub use dispatch::{CallError, Modules, TestFailure, verify};
pub use sandbox::{Failure, Outcome, Sandbox};
pub use store::{ModuleStore, StoreError, sha256_hex};
