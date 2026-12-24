//! How hard the owner's model thinks about a step of the assistant (Settings > AI > Models).

use agent_core::{EffectClass, Part, Role, ToolCall};
use agent_model_rig::Effort;
use agent_ports::ModelRequest;

use crate::domain::Thinking;

/// What a step may use up on top when it thinks hard. The step that plans a whole post wrote 13,000 tokens in the trial of
/// 2026-12-24 (docs/AI-LIVE-FLOWS.md), and one that is cut off is lost with everything it cost.
const HARD_THINKING_ROOM: u64 = 12_000;

impl Thinking {
    /// The room to leave for it beyond what every model that thinks is given.
    pub(super) fn extra_room(self) -> u64 {
        match self {
            Self::Low | Self::Normal => 0,
            Self::High | Self::Auto => HARD_THINKING_ROOM,
        }
    }

    /// The effort to ask for in `request`; `None` leaves it to the provider.
    pub(super) fn effort(self, request: &ModelRequest) -> Option<Effort> {
        match self {
            Self::Low => Some(Effort::Low),
            Self::Normal => None,
            Self::High => Some(Effort::High),
            Self::Auto => works_on_a_post(request).then_some(Effort::High),
        }
    }
}

/// Whether the run is writing or changing a post, told by what it has called since the owner spoke: a writing skill, a new
/// draft or a change to a document. What it only looks up needs no hard thinking, and neither does the first step, which
/// picks where to look.
fn works_on_a_post(request: &ModelRequest) -> bool {
    let since_asked = request
        .messages
        .iter()
        .rposition(|message| message.role == Role::User)
        .map_or(&request.messages[..], |asked| &request.messages[asked..]);
    let changes_a_post = |call: &ToolCall| {
        call.tool.as_str().starts_with("docs.")
            && request
                .tools
                .iter()
                .any(|tool| tool.name == call.tool && tool.effect == EffectClass::Propose)
    };
    since_asked
        .iter()
        .flat_map(|message| &message.parts)
        .any(|part| {
            matches!(part, Part::ToolCall { call } if call.tool.as_str() == "skills.load" || changes_a_post(call))
        })
}

#[cfg(test)]
mod tests {
    use agent_core::{CallId, Idempotency, Message, Site, ToolDescriptor, ToolName};
    use serde_json::json;

    use super::*;

    fn tool(name: &str, effect: EffectClass) -> ToolDescriptor {
        ToolDescriptor {
            name: ToolName::new(name).expect("a name"),
            description: String::new(),
            input_schema: json!({"type": "object"}),
            effect,
            site: Site::Server,
            timeout_ms: 1_000,
            output_cap_bytes: 1_000,
            idempotency: Idempotency::Natural,
            requires_owner: false,
            owner_when_tainted: false,
        }
    }

    /// A question, the calls it has led to, and what is asked for the next step.
    fn after(calls: &[&str], next_question: Option<&str>) -> Option<Effort> {
        let mut messages = vec![Message::text(Role::User, "make this post richer")];
        messages.extend(calls.iter().map(|name| Message {
            role: Role::Assistant,
            parts: vec![Part::ToolCall {
                call: ToolCall {
                    id: CallId::new(*name).expect("an id"),
                    tool: ToolName::new(*name).expect("a name"),
                    args: json!({}),
                },
            }],
        }));
        messages.extend(next_question.map(|text| Message::text(Role::User, text)));
        Thinking::Auto.effort(&ModelRequest {
            step: 1,
            messages,
            tools: vec![
                tool("docs.outline", EffectClass::Read),
                tool("docs.insert_block", EffectClass::Propose),
                tool("settings.change", EffectClass::Propose),
                tool("skills.load", EffectClass::Read),
            ],
        })
    }

    #[test]
    fn auto_thinks_hard_once_a_post_is_being_worked_on() {
        assert_eq!(after(&["skills.load"], None), Some(Effort::High));
        assert_eq!(
            after(&["docs.outline", "docs.insert_block"], None),
            Some(Effort::High)
        );
    }

    #[test]
    fn auto_leaves_a_question_and_other_changes_as_they_are() {
        assert_eq!(after(&[], None), None);
        assert_eq!(after(&["docs.outline"], None), None);
        assert_eq!(after(&["settings.change"], None), None);
    }

    #[test]
    fn auto_starts_over_with_the_next_question() {
        assert_eq!(
            after(&["docs.insert_block"], Some("how many subscribers?")),
            None
        );
    }
}
