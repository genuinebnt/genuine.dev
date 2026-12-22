//! Rewriting text wherever it sits in a conversation or a result, for the hooks that mask something.

use agent_core::{Message, Part, ToolCall};
use serde_json::Value;

/// `value` with every string rewritten by `mask`; `None` when `mask` changed none of them.
pub(crate) fn value(value: &Value, mask: &mut dyn FnMut(&str) -> Option<String>) -> Option<Value> {
    match value {
        Value::String(text) => mask(text).map(Value::String),
        Value::Array(items) => {
            let changed: Vec<Option<Value>> =
                items.iter().map(|item| self::value(item, mask)).collect();
            changed.iter().any(Option::is_some).then(|| {
                changed
                    .into_iter()
                    .zip(items)
                    .map(|(new, old)| new.unwrap_or_else(|| old.clone()))
                    .collect()
            })
        }
        Value::Object(fields) => {
            let changed: Vec<Option<Value>> = fields
                .values()
                .map(|item| self::value(item, mask))
                .collect();
            changed.iter().any(Option::is_some).then(|| {
                fields
                    .iter()
                    .zip(changed)
                    .map(|((key, old), new)| (key.clone(), new.unwrap_or_else(|| old.clone())))
                    .collect()
            })
        }
        Value::Null | Value::Bool(_) | Value::Number(_) => None,
    }
}

/// The conversation with every text, tool result and tool argument rewritten by `mask`; `None` when nothing changed.
pub(crate) fn messages(
    messages: &[Message],
    mask: &mut dyn FnMut(&str) -> Option<String>,
) -> Option<Vec<Message>> {
    let mut any = false;
    let rewritten = messages
        .iter()
        .map(|message| Message {
            role: message.role,
            parts: message
                .parts
                .iter()
                .map(|part| {
                    let new = self::part(part, mask);
                    any |= new.is_some();
                    new.unwrap_or_else(|| part.clone())
                })
                .collect(),
        })
        .collect();
    any.then_some(rewritten)
}

fn part(part: &Part, mask: &mut dyn FnMut(&str) -> Option<String>) -> Option<Part> {
    match part {
        Part::Text { text, provenance } => mask(text).map(|text| Part::Text {
            text,
            provenance: *provenance,
        }),
        Part::ToolResult {
            call,
            content,
            is_error,
            provenance,
        } => value(content, mask).map(|content| Part::ToolResult {
            call: call.clone(),
            content,
            is_error: *is_error,
            provenance: *provenance,
        }),
        Part::ToolCall { call } => value(&call.args, mask).map(|args| Part::ToolCall {
            call: ToolCall {
                args,
                ..call.clone()
            },
        }),
        Part::File { .. } => None,
    }
}
