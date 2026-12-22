//! "Edit before allowing" (docs/AGENT-PLAN.md §59): the owner rewords a change on its card, then allows it. Only the words
//! can change. Which draft, which passage and everything else stay as the assistant asked, so an edited yes never allows
//! more than the card showed.

use agent_core::ToolCall;
use agent_ports::OwnerEdit;
use serde_json::Value;

/// The argument that holds the words a tool would write, for the tools whose card offers Edit. The browser's copy of this list
/// is `lib/agent/reworded.ts`.
fn words_argument(tool: &str) -> Option<&'static str> {
    match tool {
        "docs.replace_text" => Some("replacement"),
        "docs.append_text" => Some("markdown"),
        _ => None,
    }
}

/// `call` with the owner's words in place of the assistant's, or why it cannot be.
pub fn reworded(call: &ToolCall, words: &str) -> Result<OwnerEdit, &'static str> {
    let Some(argument) = words_argument(call.tool.as_str()) else {
        return Err("only a change to a draft's words can be edited before it is allowed");
    };
    if words.trim().is_empty() {
        return Err("write the words to put in the draft, or refuse the change");
    }
    let mut args = call.args.clone();
    let Some(slot) = args.get_mut(argument) else {
        return Err("this change has no words to edit");
    };
    *slot = Value::from(words);
    Ok(OwnerEdit {
        args,
        words: words.to_owned(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use agent_core::{CallId, ToolName};
    use serde_json::json;

    fn call(tool: &str, args: Value) -> ToolCall {
        ToolCall {
            id: CallId::new("c1").expect("id"),
            tool: ToolName::new(tool).expect("name"),
            args,
        }
    }

    #[test]
    fn only_the_words_change() {
        let asked = call(
            "docs.replace_text",
            json!({ "slug": "wal", "quote": "old", "replacement": "theirs" }),
        );
        let edit = reworded(&asked, "mine").expect("editable");
        assert_eq!(
            edit.args,
            json!({ "slug": "wal", "quote": "old", "replacement": "mine" })
        );
    }

    #[test]
    fn a_tool_that_writes_no_words_or_an_empty_edit_is_refused() {
        let publish = call(
            "docs.set_status",
            json!({ "slug": "wal", "status": "published" }),
        );
        assert!(reworded(&publish, "draft").is_err());
        let write = call(
            "docs.append_text",
            json!({ "slug": "wal", "markdown": "a" }),
        );
        assert!(reworded(&write, "  \n").is_err());
    }
}
