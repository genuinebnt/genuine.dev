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

/// Where the words of a part came from, which is how much they may be trusted (docs/AGENT-PLAN.md §63 H8). A part with none
/// stated is the model's own words, or a record written before this existed.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum Provenance {
    /// The host: its instructions to the model and what its own tools returned.
    System,
    /// The owner, typing to the assistant.
    Owner,
    /// A visitor, typing to the reading helper.
    Guest,
    /// Text people outside wrote, which came back inside a tool's result (a comment, a guestbook note, a web page).
    Outside,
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
        /// Where it came from.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        provenance: Option<Provenance>,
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
        /// Where it came from: `Outside` when it carries text people outside wrote.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        provenance: Option<Provenance>,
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
    /// A message with a single text part, its source not stated.
    pub fn text(role: Role, text: impl Into<String>) -> Self {
        Self {
            role,
            parts: vec![Part::Text {
                text: text.into(),
                provenance: None,
            }],
        }
    }

    /// A message with a single text part whose source is known.
    pub fn sourced(role: Role, provenance: Provenance, text: impl Into<String>) -> Self {
        Self {
            role,
            parts: vec![Part::Text {
                text: text.into(),
                provenance: Some(provenance),
            }],
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn a_part_logged_before_provenance_existed_still_reads_and_says_nothing_new_when_written_back()
    {
        let old = json!({ "role": "user", "parts": [{ "part": "text", "text": "hi" }] });

        let message: Message = serde_json::from_value(old.clone()).expect("an old record reads");

        assert_eq!(message, Message::text(Role::User, "hi"));
        assert_eq!(serde_json::to_value(&message).expect("writes"), old);
    }

    #[test]
    fn a_stated_source_is_written_by_name() {
        let message = Message::sourced(Role::User, Provenance::Guest, "hi");

        assert_eq!(
            serde_json::to_value(&message).expect("writes")["parts"][0]["provenance"],
            "guest"
        );
    }
}
