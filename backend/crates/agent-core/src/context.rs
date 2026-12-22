//! Keeping one model request within its size budget (docs/AGENT-PLAN.md §11). A pure function of the run's record, so a
//! replay assembles the same request.

use serde_json::{Value, json};

use crate::message::{Message, Part, Role};

/// A tool result this small costs less than the note that would replace it.
const KEEP_BELOW_BYTES: usize = 1_000;

fn part_bytes(part: &Part) -> usize {
    match part {
        Part::Text { text, .. } => text.len(),
        // Only the reference: providers count a picture by its own measure, and nothing here could shorten one.
        Part::File { file, .. } => file.name.len(),
        Part::ToolCall { call } => call.args.to_string().len(),
        Part::ToolResult { content, .. } => content.to_string().len(),
    }
}

fn note(content: &Value, bytes: usize) -> Value {
    let mut note = json!({
        "left_out": "An earlier result, removed to keep the conversation within its limit. Call the tool again if you need it.",
        "bytes": bytes,
    });
    // A result already stored as an artifact stays readable through its handle.
    if let Some(handle) = content.get("handle") {
        note["handle"] = handle.clone();
    }
    note
}

/// The conversation with its oldest large tool results replaced by a note, when it is larger than `budget` bytes; `None`
/// when it already fits. Instructions, what the owner and the model said and the newest results are never touched.
///
/// It frees a quarter of the budget more than it must, in steps of a quarter, so that the same results stay removed
/// for several steps and the provider's prompt cache is not lost on every one.
pub fn fit_to_budget(messages: &[Message], budget: usize) -> Option<Vec<Message>> {
    let size: usize = messages
        .iter()
        .flat_map(|message| &message.parts)
        .map(part_bytes)
        .sum();
    if size <= budget {
        return None;
    }
    let step = (budget / 4).max(1);
    let need = (size - (budget - step)).div_ceil(step) * step;
    let newest = messages
        .iter()
        .rposition(|message| message.role == Role::Tool);
    let mut freed = 0;
    let mut fitted = messages.to_vec();
    for (at, message) in fitted.iter_mut().enumerate() {
        if freed >= need || Some(at) == newest {
            break;
        }
        for part in &mut message.parts {
            let Part::ToolResult { content, .. } = part else {
                continue;
            };
            let bytes = content.to_string().len();
            if bytes < KEEP_BELOW_BYTES || freed >= need {
                continue;
            }
            let replacement = note(content, bytes);
            freed += bytes.saturating_sub(replacement.to_string().len());
            *content = replacement;
        }
    }
    Some(fitted)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ids::CallId;

    fn result(bytes: usize) -> Message {
        Message {
            role: Role::Tool,
            parts: vec![Part::ToolResult {
                call: CallId::new("call").expect("an id"),
                content: json!("x".repeat(bytes)),
                is_error: false,
                provenance: None,
            }],
        }
    }

    fn size(messages: &[Message]) -> usize {
        messages
            .iter()
            .flat_map(|message| &message.parts)
            .map(part_bytes)
            .sum()
    }

    #[test]
    fn a_conversation_within_the_budget_is_left_alone() {
        let messages = vec![Message::text(Role::User, "hi"), result(100)];

        assert_eq!(fit_to_budget(&messages, 10_000), None);
    }

    #[test]
    fn the_oldest_results_go_first_and_what_was_said_and_the_newest_result_stay() {
        let messages = vec![
            Message::text(Role::System, "rules"),
            Message::text(Role::User, "the goal"),
            result(4_000),
            result(4_000),
            result(4_000),
        ];

        let fitted = fit_to_budget(&messages, 10_000).expect("over the budget");

        assert!(size(&fitted) <= 10_000);
        assert_eq!(&fitted[..2], &messages[..2]);
        assert_eq!(fitted[4], messages[4]);
        assert_ne!(fitted[2], messages[2]);
    }

    #[test]
    fn a_stored_results_handle_survives_its_removal() {
        let mut stored = result(10);
        if let Part::ToolResult { content, .. } = &mut stored.parts[0] {
            *content = json!({"handle": "art_1", "preview": "y".repeat(3_000)});
        }
        let messages = vec![stored, result(3_000)];

        let fitted = fit_to_budget(&messages, 4_000).expect("over the budget");

        let Part::ToolResult { content, .. } = &fitted[0].parts[0] else {
            panic!("still a result");
        };
        assert_eq!(content["handle"], "art_1");
    }
}
