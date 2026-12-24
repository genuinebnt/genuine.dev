//! What the runner tells its caller, one JSON object per line.

use serde::{Deserialize, Serialize};

use crate::language::Language;
use crate::project::Project;

/// What to run. The API fills it from a published post, never from a reader's keystrokes.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunRequest {
    pub language: Language,
    /// A single block's source. Empty for a project, which carries its files in `project`.
    pub code: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub project: Option<Project>,
    /// What the container does with the source; running it unless the API asks for a check or a timing.
    #[serde(default, skip_serializing_if = "Task::is_run")]
    pub task: Task,
}

/// What a container does with the source it is given. `Test` takes a block or a project in a language with a test
/// runner in its standard library; the rest are for a single Rust block: the assistant checks a snippet for the owner
/// before a post shows it, and times one to give a performance claim some evidence (docs/AGENT-PLAN.md §31, §61).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Task {
    #[default]
    Run,
    /// `rustc` up to type checking: errors and warnings as JSON on stderr, nothing is linked or run.
    Check,
    /// The same through `clippy-driver`.
    Clippy,
    /// `rustfmt --check`: prints the differences, exit 1 when the code is not formatted.
    Format,
    /// Runs the program in Miri, an interpreter that stops at undefined behaviour, a data race or a leak.
    Miri,
    /// An optimised build run several times with the clock around each run.
    Bench,
    /// The tests the source holds, by the language's own runner: `rustc --test`, `unittest`, `node --test`.
    Test,
}

impl Task {
    pub fn is_run(&self) -> bool {
        *self == Task::Run
    }
}

/// One line of the NDJSON response. `Finished` or `Failed` always comes last.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "event", rename_all = "snake_case")]
pub enum RunEvent {
    Stdout {
        text: String,
    },
    Stderr {
        text: String,
    },
    Finished {
        /// `None` when the process was killed (timeout, output cap) rather than exiting.
        exit_code: Option<i32>,
        timed_out: bool,
        /// Output stopped at the cap and the program was killed.
        output_truncated: bool,
        duration_ms: u64,
    },
    /// The sandbox itself could not run the code (image missing, Docker down).
    Failed {
        message: String,
    },
}

impl RunEvent {
    /// The wire form: JSON plus the newline that ends the record.
    pub fn to_line(&self) -> Vec<u8> {
        let mut line = serde_json::to_vec(self).unwrap_or_default();
        line.push(b'\n');
        line
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn events_are_tagged_and_newline_terminated() {
        let line = RunEvent::Stdout {
            text: "hi\n".into(),
        }
        .to_line();
        assert_eq!(line, b"{\"event\":\"stdout\",\"text\":\"hi\\n\"}\n");
    }
}
