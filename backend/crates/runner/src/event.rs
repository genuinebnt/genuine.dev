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
