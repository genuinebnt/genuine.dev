//! What a client sees while a run goes on: one frame per line of the stream.

use serde::{Deserialize, Serialize};

use crate::event::Effect;
use crate::ids::RunId;
use crate::run::Run;

/// One piece of a run's live stream. The first frame is always `Started` and the last is `Finished` or `Failed`, so a
/// client that sees the stream end without one knows the connection dropped, not the run.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "t", rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum Frame {
    /// The run exists; the client needs its id to answer or cancel it.
    Started {
        /// The run.
        run: RunId,
        /// The wire contract version the server speaks.
        contract: String,
    },
    /// A piece of the answer.
    Text {
        /// The text.
        text: String,
    },
    /// Something the driver is doing that a client may need to act on: a client tool to run, a call awaiting permission.
    Effect {
        /// What.
        effect: Effect,
    },
    /// The run ended or paused; `run.state` says which.
    Finished {
        /// The run as it stands.
        run: Run,
    },
    /// The run could not be driven (a fault of the host, not an outcome of the run).
    Failed {
        /// A sentence for the owner; details stay in the server log.
        message: String,
    },
}

impl Frame {
    /// The frame as one line of newline-delimited JSON, including the newline.
    pub fn to_line(&self) -> String {
        // A frame is plain data; serialising it cannot fail, but a stream must never panic, so fall back to a
        // frame that says so.
        let mut line = serde_json::to_string(self).unwrap_or_else(|_| {
            r#"{"t":"failed","message":"a frame could not be encoded"}"#.to_owned()
        });
        line.push('\n');
        line
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_text_frame_is_one_json_line() {
        let line = Frame::Text { text: "hi".into() }.to_line();
        assert_eq!(line, "{\"t\":\"text\",\"text\":\"hi\"}\n");
    }

    #[test]
    fn frames_round_trip() {
        let frame = Frame::Failed {
            message: "x".into(),
        };
        let back: Frame = serde_json::from_str(frame.to_line().trim_end()).unwrap_or(Frame::Text {
            text: String::new(),
        });
        assert_eq!(back, frame);
    }
}
