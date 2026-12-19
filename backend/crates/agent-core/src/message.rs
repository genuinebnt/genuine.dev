//! The conversation a model sees: messages made of parts. Plain data, so any provider adapter can map it.

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::event::ToolCall;
use crate::ids::CallId;

/// Who said it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum Role {
    /// Instructions the host gives the model.
    System,
    /// The owner.
    User,
    /// The model.
    Assistant,
    /// A tool's result, returned to the model.
    Tool,
}

/// One piece of a message.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "part", rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum Part {
    /// Text.
    Text {
        /// The text.
        text: String,
    },
    /// The model asking for a tool.
    ToolCall {
        /// The call.
        call: ToolCall,
    },
    /// The answer to a tool call.
    ToolResult {
        /// Which call it answers.
        call: CallId,
        /// What came back, or why it did not.
        content: Value,
        /// Whether it is an error the model should react to.
        is_error: bool,
    },
}

/// A message: a role and its parts.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct Message {
    /// Who said it.
    pub role: Role,
    /// What was said.
    pub parts: Vec<Part>,
}

impl Message {
    /// A message with a single text part.
    pub fn text(role: Role, text: impl Into<String>) -> Self {
        Self {
            role,
            parts: vec![Part::Text { text: text.into() }],
        }
    }
}
