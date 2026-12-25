//! What a client sees while a run goes on: one frame per line of the stream.

use serde::{Deserialize, Serialize};

use crate::event::Effect;
use crate::ids::{CallId, RunId, ToolName};
use crate::run::Run;
use crate::verdict::Finding;

/// Why a run is waiting before it goes on.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum WaitReason {
    /// A model call failed before it said anything and is about to be tried again.
    Retrying,
    /// The provider asked for calls to slow down.
    RateLimited,
    /// The provider failed so often that it is left alone for a while before one call tries it again.
    CircuitOpen,
}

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
    /// The model is writing the arguments of a call that proposes a change, before the call exists: a client may show the words
    /// as they come. Nothing has been checked or allowed yet, so it is only ever something to look at.
    Composing {
        /// The tool it is about to call.
        tool: ToolName,
        /// Which call of this answer, from 0.
        call: u32,
        /// The next piece of the arguments' JSON.
        json: String,
        /// The first piece of the call. A client drops what it had for `call`: the answer may be a second try.
        #[serde(default, skip_serializing_if = "std::ops::Not::not")]
        first: bool,
    },
    /// Something the driver is doing that a client may need to act on: a client tool to run, a call awaiting permission.
    Effect {
        /// What.
        effect: Effect,
    },
    /// A running server tool says what it is doing.
    Progress {
        /// The call.
        call: CallId,
        /// A short phrase in plain words.
        note: String,
        /// How many parts are done.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        done: Option<u32>,
        /// How many parts there are.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        total: Option<u32>,
    },
    /// A running server tool found part of its result early, which the client may show as a card at once.
    Partial {
        /// The call.
        call: CallId,
        /// The result so far.
        content: serde_json::Value,
    },
    /// A server tool call is still running. Sent every few seconds while it is, so a client tells slow from stuck by the
    /// age of the last frame for the call.
    Heartbeat {
        /// The call.
        call: CallId,
        /// The last thing the tool said.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        note: Option<String>,
        /// How many parts are done.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        done: Option<u32>,
        /// How many parts there are.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        total: Option<u32>,
    },
    /// A server tool call ended, whether it worked or not, and how long it took, so a client can show the step as done.
    ToolDone {
        /// The call.
        call: CallId,
        /// Whether the tool returned a result rather than an error.
        ok: bool,
        /// How long it ran, in milliseconds.
        ms: u64,
    },
    /// The check is looking over a proposal, which has no card yet. Sent so the wait is never silent.
    Checking {
        /// The call whose proposal it is.
        call: CallId,
    },
    /// The check found problems with a proposal it could not get fixed, so the card that follows carries them.
    Checked {
        /// The call the card is for.
        call: CallId,
        /// What is still wrong.
        findings: Vec<Finding>,
    },
    /// Nothing is happening on purpose: the run waits before it tries a model again. Sent so the wait is never silent.
    Waiting {
        /// Why it waits.
        why: WaitReason,
        /// About how long, in milliseconds.
        ms: u64,
    },
    /// From here on this model answers. Sent only when the host chooses between models by itself.
    Answering {
        /// The model's name, as the settings hold it.
        model: String,
    },
    /// The run ended or paused; `run.state` says which.
    Finished {
        /// The run as it stands.
        run: Box<Run>,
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
