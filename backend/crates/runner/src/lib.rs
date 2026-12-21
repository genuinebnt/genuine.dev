//! Sandboxed code execution for the blog's runnable code blocks.
//!
//! The API never touches Docker. It asks this service, which owns the Docker socket, to run a
//! published block in a container with no network, a read-only root, and hard CPU, memory,
//! process, time and output limits.

pub mod budget;
pub mod event;
pub mod execute;
pub mod language;
pub mod project;
pub mod sandbox;
pub mod service;
mod utf8;

pub use event::{RunEvent, RunRequest, Task};
pub use language::Language;
pub use project::{Project, ProjectFile};
