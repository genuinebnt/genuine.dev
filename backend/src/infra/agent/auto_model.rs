//! Which of the assistant's work the light model is not left to do, while the owner has it start each answer (ADR
//! 2026-12-25-light-model-for-small-work).

use std::collections::BTreeSet;

use agent_core::{EffectClass, ToolCall};
use agent_ports::ModelRequest;
use agent_runtime::starts_small::LargeWork;
use serde_json::Value;

use super::{blocks_pack, drafts_pack};
use crate::app::writing::{holds_program, is_program};
use crate::domain::SmallJob;

/// The most words one change of the light model holds.
const SMALL_CHANGE_CHARS: usize = 4_000;
/// Writing an article, and running programs: every tool of these is large work.
const LARGE_DOMAINS: [&str; 2] = ["drafting.", "code."];

/// What is large work: an article, a program, a change of many words, and any change at all once the light model has `lost` them.
pub fn large_work(lost: &BTreeSet<SmallJob>) -> LargeWork {
    let no_changes = lost.contains(&SmallJob::Change);
    Box::new(move |request, call| is_large(request, call, no_changes))
}

fn is_large(request: &ModelRequest, call: &ToolCall, no_changes: bool) -> bool {
    let name = call.tool.as_str();
    if [drafts_pack::START_DRAFT, blocks_pack::INSERT_DEMO].contains(&name)
        || LARGE_DOMAINS.iter().any(|domain| name.starts_with(domain))
    {
        return true;
    }
    let changes = request
        .tools
        .iter()
        .any(|tool| tool.name == call.tool && tool.effect != EffectClass::Read);
    if !changes {
        return false;
    }
    let words = words_in(&call.args);
    no_changes
        || words.iter().map(|text| text.chars().count()).sum::<usize>() > SMALL_CHANGE_CHARS
        || words
            .iter()
            .any(|text| is_program(text) || holds_program(text))
}

/// Every piece of text in a call's arguments.
fn words_in(args: &Value) -> Vec<&str> {
    match args {
        Value::String(text) => vec![text],
        Value::Array(items) => items.iter().flat_map(words_in).collect(),
        Value::Object(fields) => fields.values().flat_map(words_in).collect(),
        _ => Vec::new(),
    }
}

#[cfg(test)]
mod tests {
    use agent_core::{CallId, Idempotency, Site, ToolDescriptor, ToolName};
    use serde_json::json;

    use super::*;

    fn asked(name: &str, effect: EffectClass, args: Value, lost: &[SmallJob]) -> bool {
        let tool = ToolName::new(name).expect("a tool's name");
        let request = ModelRequest {
            step: 1,
            messages: Vec::new(),
            tools: vec![ToolDescriptor {
                name: tool.clone(),
                description: String::new(),
                input_schema: json!({}),
                effect,
                site: Site::Server,
                timeout_ms: 1_000,
                output_cap_bytes: 1_000,
                idempotency: Idempotency::Natural,
                requires_owner: true,
                owner_when_tainted: false,
            }],
        };
        let call = ToolCall {
            id: CallId::new("1").expect("an id"),
            tool,
            args,
        };
        large_work(&lost.iter().copied().collect())(&request, &call)
    }

    #[test]
    fn a_change_is_large_when_it_holds_a_program_or_many_words() {
        let replace = |words: &str| {
            let args = json!({ "slug": "a-post", "replacement": words });
            asked("docs.replace_text", EffectClass::Propose, args, &[])
        };
        assert!(!replace("Fewer words."));
        assert!(!replace("```mermaid\ngraph LR\n```"));
        assert!(replace("Run it:\n\n```rust\nfn main() {}\n```"));
        assert!(replace(&"word ".repeat(1_000)));
        let wrap = json!({ "slug": "a-post", "directive": "codebase" });
        assert!(asked(
            "docs.wrap_in_directive",
            EffectClass::Propose,
            wrap,
            &[]
        ));
    }

    #[test]
    fn an_article_is_large_and_reading_never_is() {
        let nothing = json!({});
        assert!(asked(
            "docs.start_draft",
            EffectClass::Propose,
            nothing.clone(),
            &[]
        ));
        assert!(asked("drafting.offer", EffectClass::Read, nothing, &[]));
        let long = json!({ "query": "```rust\nfn main() {}\n```" });
        assert!(!asked(
            "site.search",
            EffectClass::Read,
            long,
            &[SmallJob::Change]
        ));
    }

    #[test]
    fn once_changes_are_lost_every_change_is_large() {
        let args = json!({ "slug": "a-post", "replacement": "Fewer." });
        let change = |lost| {
            asked(
                "docs.replace_text",
                EffectClass::Propose,
                args.clone(),
                lost,
            )
        };
        assert!(!change(&[SmallJob::Question]));
        assert!(change(&[SmallJob::Change]));
    }
}
