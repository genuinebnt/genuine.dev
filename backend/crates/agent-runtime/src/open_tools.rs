//! Which tools a step shows the model (docs/AGENT-PLAN.md §60, Decision 4).
//!
//! A tool's description and argument schema are sent again with every model call, so an agent with a hundred tools pays for
//! a hundred of them to use two. The host names the few that are always at hand ([`Tools::with_at_hand`](crate::Tools::with_at_hand)).
//! The rest are only named, in the description of [`OpenTools`], and one is shown in full from the step after the model opened
//! it. That step is itself a model call, and a free key counts calls as well as tokens, so the tools a question clearly is
//! about ("redirect", "glossary", "due date") are open from the start. What is open is read from the conversation, so a
//! resumed run shows what the run showed before.
//!
//! This is about what is shown, never about what is allowed: the policy decides that, and a call to a tool that was only named
//! is judged like any other.

use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Write as _;
use std::sync::{Arc, OnceLock};

use agent_core::stop::GIVE_UP_TOOL;
use agent_core::{
    CallId, EffectClass, Idempotency, Message, Part, Role, Site, ToolDescriptor, ToolErrorClass,
    ToolName,
};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde_json::{Value, json};

use crate::shelf::LOAD_TOOL;

/// The name the model opens tools with.
pub const OPEN_TOOL: &str = "run.open_tools";

/// What opening saves has to be worth the step it takes: fewer bytes of definitions than this are simply shown.
const WORTH_CLOSING_BYTES: usize = 8 * 1024;

/// The field of [`OpenTools`]' answer that lists what it opened.
const OPENED: &str = "opened";

/// A longer text than this is material to work on (a draft, a file), not an ask, and its words say nothing about tools.
const ASK_CHARS: usize = 600;

/// How many tools the words of one ask open: a wrong guess costs its definition in every step.
const GUESSES: usize = 6;

/// What the host keeps at hand; the default closes nothing.
#[derive(Debug, Clone, Default)]
pub struct AtHand {
    /// The tools every step shows in full.
    pub tools: BTreeSet<ToolName>,
    /// Words of tool names that an ask holds whatever it is about, in lower case and in the singular. They tell two tools of one
    /// subject apart, and never open one by themselves.
    pub everyday_words: &'static [&'static str],
}

/// The tools one run may call, split into those every step shows and those a step shows once they are opened.
pub(crate) struct Offer {
    at_hand: Vec<ToolDescriptor>,
    /// Set when there is something to open.
    opener: Option<ToolDescriptor>,
    closed: BTreeMap<String, ToolDescriptor>,
    everyday_words: &'static [&'static str],
}

impl Offer {
    /// Splits what the run is allowed. Everything is at hand when the host named nothing, when the run cannot open a tool, or
    /// when there is too little to close.
    pub(crate) fn new(allowed: Vec<ToolDescriptor>, keep: &AtHand) -> Self {
        let can_open = allowed.iter().any(|tool| tool.name.as_str() == OPEN_TOOL);
        let stays = |tool: &ToolDescriptor| {
            !can_open
                || [OPEN_TOOL, GIVE_UP_TOOL].contains(&tool.name.as_str())
                || keep.tools.contains(&tool.name)
        };
        let (mut at_hand, closed): (Vec<_>, Vec<_>) = if keep.tools.is_empty() {
            (allowed, Vec::new())
        } else {
            allowed.into_iter().partition(stays)
        };
        let worth_it = closed.iter().map(definition_bytes).sum::<usize>() >= WORTH_CLOSING_BYTES;
        let opener = at_hand
            .iter()
            .position(|tool| tool.name.as_str() == OPEN_TOOL)
            .map(|at| at_hand.remove(at))
            .filter(|_| worth_it);
        if opener.is_none() {
            at_hand.extend(closed);
            return Self {
                at_hand,
                opener,
                closed: BTreeMap::new(),
                everyday_words: keep.everyday_words,
            };
        }
        Self {
            at_hand,
            opener,
            closed: closed
                .into_iter()
                .map(|tool| (tool.name.to_string(), tool))
                .collect(),
            everyday_words: keep.everyday_words,
        }
    }

    /// Whether the run may call a tool that changes something, shown or not.
    pub(crate) fn can_change_things(&self) -> bool {
        self.at_hand
            .iter()
            .chain(self.closed.values())
            .any(|allowed| allowed.effect != EffectClass::Read)
    }

    /// Whether `tool` is one the run may call and proposes a change, shown or not.
    pub(crate) fn proposes(&self, tool: &ToolName) -> bool {
        self.at_hand
            .iter()
            .chain(self.closed.values())
            .any(|allowed| allowed.name == *tool && allowed.effect == EffectClass::Propose)
    }

    /// What the next model call shows: the tools at hand, then the opened ones in the order they were opened, then the opener
    /// with the names that are still closed. In this order the part of the request before a newly opened tool stays the same,
    /// and a provider's prompt cache keeps it. An open tool leaves the opener's list, because a small model opens whatever it
    /// reads there, also what it can already call.
    pub(crate) fn for_step(&self, messages: &[Message]) -> Vec<ToolDescriptor> {
        let mut shown = self.at_hand.clone();
        let Some(opener) = &self.opener else {
            return shown;
        };
        let mut seen = BTreeSet::new();
        for name in self.needed(messages) {
            if let Some((name, tool)) = self.closed.get_key_value(&name)
                && seen.insert(name)
            {
                shown.push(tool.clone());
            }
        }
        let mut opener = opener.clone();
        let closed = self.closed.keys().filter(|name| !seen.contains(name));
        let _ = write!(
            opener.description,
            "\n{}",
            by_pack(closed.map(String::as_str))
        );
        shown.push(opener);
        shown
    }
    /// The names of the tools the conversation has a use for, in the order it came to them: those an ask is about, those it or a
    /// loaded skill names, those that were opened, and those already called. Names of tools that do not exist may be among them.
    fn needed(&self, messages: &[Message]) -> Vec<String> {
        let mut called: BTreeMap<&CallId, &str> = BTreeMap::new();
        let mut names = Vec::new();
        for message in messages {
            for part in &message.parts {
                match part {
                    Part::Text { text, .. } if message.role == Role::User => {
                        names.extend(named_in(text));
                        names.extend(self.guessed_from(text));
                    }
                    Part::ToolCall { call } => {
                        called.insert(&call.id, call.tool.as_str());
                        names.push(call.tool.to_string());
                    }
                    Part::ToolResult {
                        call,
                        content,
                        is_error: false,
                        ..
                    } => match called.get(call).copied() {
                        Some(OPEN_TOOL) => names.extend(
                            content[OPENED]
                                .as_array()
                                .into_iter()
                                .flatten()
                                .filter_map(Value::as_str)
                                .map(str::to_owned),
                        ),
                        Some(LOAD_TOOL) => {
                            names.extend(content["body"].as_str().into_iter().flat_map(named_in));
                        }
                        _ => {}
                    },
                    Part::Text { .. } | Part::File { .. } | Part::ToolResult { .. } => {}
                }
            }
        }
        names
    }

    /// The closed tools an ask is about, best match first: those whose names share a word with it that is not an everyday
    /// one.
    fn guessed_from(&self, ask: &str) -> Vec<String> {
        if ask.chars().count() > ASK_CHARS {
            return Vec::new();
        }
        let asked: BTreeSet<String> = words(ask).collect();
        let mut matches: Vec<(usize, &String)> = self
            .closed
            .keys()
            .filter_map(|name| {
                let shared: BTreeSet<String> =
                    words(name).filter(|word| asked.contains(word)).collect();
                shared
                    .iter()
                    .any(|word| !self.everyday_words.contains(&word.as_str()))
                    .then_some((shared.len(), name))
            })
            .collect();
        // Stable, so tools that match equally well stay in the order of their names.
        matches.sort_by_key(|(shared, _)| std::cmp::Reverse(*shared));
        matches
            .into_iter()
            .take(GUESSES)
            .map(|(_, name)| name.clone())
            .collect()
    }
}

fn definition_bytes(tool: &ToolDescriptor) -> usize {
    tool.name.as_str().len() + tool.description.len() + tool.input_schema.to_string().len()
}

/// The names in full, those of one pack on one line. In full because a small model copies what it sees: shown `docs: delete`,
/// it asked for `docs:delete`.
fn by_pack<'a>(names: impl Iterator<Item = &'a str>) -> String {
    let mut packs: BTreeMap<&str, Vec<&str>> = BTreeMap::new();
    for name in names {
        packs.entry(split(name).0).or_default().push(name);
    }
    packs
        .into_values()
        .map(|tools| tools.join(", "))
        .collect::<Vec<_>>()
        .join("\n")
}

/// A name's pack, which is what comes before its first full stop, and the rest of it.
fn split(name: &str) -> (&str, &str) {
    name.split_once('.').unwrap_or((name, name))
}

/// A name without the differences a model makes when it writes one down: providers are sent `docs-move_block` for
/// `docs.move_block`, and models also write `docs_move_block`, `docs:move_block` and `docs/move_block`.
pub(crate) fn spelling(name: &str) -> String {
    name.trim()
        .to_lowercase()
        .replace(['.', '-', ':', '/'], "_")
}

/// The words of `text` in lower case and in the singular, so "redirects" and "Redirect" are one word. Words of one or two
/// letters are left out.
fn words(text: &str) -> impl Iterator<Item = String> + '_ {
    text.split(|c: char| !c.is_alphanumeric())
        .filter(|word| word.chars().count() > 2)
        .map(|word| {
            let word = word.to_lowercase();
            if let Some(stem) = word.strip_suffix("ies") {
                return format!("{stem}y");
            }
            word.strip_suffix('s').map(str::to_owned).unwrap_or(word)
        })
}

/// The words of `text` that could be a tool's name: letters, digits, `_` and at least one full stop inside.
fn named_in(text: &str) -> impl Iterator<Item = String> + '_ {
    text.split(|c: char| !(c.is_ascii_alphanumeric() || c == '_' || c == '.'))
        .map(|word| word.trim_matches('.'))
        .filter(|word| word.contains('.'))
        .map(str::to_owned)
}

/// The names [`OpenTools`] can open. The tool is built before the contracts that declare the others are assembled, so they are
/// listed afterwards.
#[derive(Clone, Default)]
pub struct ToolIndex(Arc<OnceLock<BTreeSet<String>>>);

impl ToolIndex {
    /// Lists the tools of the roster the index was made for. Only the first list counts.
    pub fn list(&self, names: BTreeSet<String>) {
        let _ = self.0.set(names);
    }

    /// The tools `asked` stands for, in any spelling: a name, a whole pack, or the end of a name only one tool has.
    fn find(&self, asked: &str) -> Vec<&str> {
        let asked = spelling(asked);
        let Some(names) = self.0.get() else {
            return Vec::new();
        };
        if let Some(name) = names.iter().find(|name| spelling(name) == asked) {
            return vec![name];
        }
        let where_part = |is_asked: &dyn Fn(&str, &str) -> bool| -> Vec<&str> {
            names
                .iter()
                .map(String::as_str)
                .filter(|name| {
                    let (pack, tool) = split(name);
                    is_asked(pack, tool)
                })
                .collect()
        };
        let pack = where_part(&|pack, _| spelling(pack) == asked);
        if !pack.is_empty() {
            return pack;
        }
        let ending = where_part(&|_, tool| spelling(tool) == asked);
        if ending.len() == 1 {
            ending
        } else {
            Vec::new()
        }
    }
}

/// The tool that shows other tools in full. It gives no power: it can only open what the run may call anyway.
pub struct OpenTools {
    index: ToolIndex,
    descriptor: ToolDescriptor,
}

impl OpenTools {
    /// The opener over `index`.
    pub fn new(index: ToolIndex) -> Result<Self, agent_core::IdError> {
        Ok(Self {
            index,
            descriptor: ToolDescriptor {
                name: ToolName::new(OPEN_TOOL)?,
                description: "More tools you have but are not shown in full. Before you use one, open it here with its full name, such as \
                    `docs.delete`; you can call it from your next step. Open everything the task will need in one call. Never tell the \
                    owner a thing cannot be done before you have looked for its tool in this list:"
                    .to_owned(),
                input_schema: json!({
                    "type": "object",
                    "properties": {
                        "names": {
                            "type": "array",
                            "items": { "type": "string" },
                            "minItems": 1,
                            "description": "Names copied from the list"
                        }
                    },
                    "required": ["names"],
                    "additionalProperties": false
                }),
                effect: EffectClass::Read,
                site: Site::Server,
                timeout_ms: 1_000,
                output_cap_bytes: 8 * 1024,
                idempotency: Idempotency::Natural,
                requires_owner: false,
                owner_when_tainted: false,
            },
        })
    }
}

impl Tool for OpenTools {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        _context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let asked: Vec<&str> = args["names"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(Value::as_str)
                // A small model writes several names into one string now and then.
                .flat_map(|names| names.split(','))
                .map(str::trim)
                .filter(|name| !name.is_empty())
                .collect();
            let mut opened: Vec<&str> = Vec::new();
            let mut unknown = Vec::new();
            for name in asked {
                let found = self.index.find(name);
                if found.is_empty() {
                    unknown.push(name);
                }
                for tool in found {
                    if !opened.contains(&tool) {
                        opened.push(tool);
                    }
                }
            }
            if opened.is_empty() {
                return Err(ToolError {
                    class: ToolErrorClass::InvalidInput,
                    message: format!(
                        "no tool is called {}; copy the names from the list in {OPEN_TOOL}",
                        unknown.join(", ")
                    ),
                });
            }
            let mut answer = json!({ OPENED: opened });
            if !unknown.is_empty() {
                answer["unknown"] = json!(unknown);
            }
            Ok(ToolOutput::content(answer))
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use agent_core::{Provenance, ToolCall};

    fn name(text: &str) -> ToolName {
        ToolName::new(text).expect("a tool name")
    }

    fn tool(text: &str) -> ToolDescriptor {
        let mut tool = OpenTools::new(ToolIndex::default())
            .expect("the opener")
            .descriptor;
        if text != OPEN_TOOL {
            tool.name = name(text);
            tool.description = "x".repeat(WORTH_CLOSING_BYTES);
        }
        tool
    }

    fn keep(tools: &[&str]) -> AtHand {
        AtHand {
            tools: tools.iter().map(|text| name(text)).collect(),
            everyday_words: &["delete", "doc", "set"],
        }
    }

    fn offer(always: &[&str]) -> Offer {
        let allowed = [OPEN_TOOL, "docs.check", "docs.delete", "docs.move_block"];
        Offer::new(allowed.into_iter().map(tool).collect(), &keep(always))
    }

    fn shown(offer: &Offer, messages: &[Message]) -> Vec<String> {
        offer
            .for_step(messages)
            .iter()
            .map(|tool| tool.name.to_string())
            .collect()
    }

    fn call(tool: &str) -> Message {
        Message {
            role: Role::Assistant,
            parts: vec![Part::ToolCall {
                call: ToolCall {
                    id: CallId::new("c1").expect("an id"),
                    tool: name(tool),
                    args: json!({}),
                },
            }],
        }
    }

    fn answer(content: Value, is_error: bool) -> Message {
        Message {
            role: Role::Tool,
            parts: vec![Part::ToolResult {
                call: CallId::new("c1").expect("an id"),
                content,
                is_error,
                provenance: None,
            }],
        }
    }

    #[test]
    fn a_closed_tool_is_named_and_not_shown_until_it_is_opened() {
        let offer = offer(&["docs.check"]);

        let listed = |messages: &[Message]| {
            let shown = offer.for_step(messages);
            let opener = shown.last().expect("the opener is shown");
            let (_, names) = opener.description.rsplit_once('\n').expect("a list");
            names.to_owned()
        };
        assert_eq!(shown(&offer, &[]), ["docs.check", OPEN_TOOL]);
        assert_eq!(listed(&[]), "docs.delete, docs.move_block");
        let opened = [
            call(OPEN_TOOL),
            answer(json!({ "opened": ["docs.move_block"] }), false),
        ];
        assert_eq!(
            shown(&offer, &opened),
            ["docs.check", "docs.move_block", OPEN_TOOL]
        );
        assert_eq!(listed(&opened), "docs.delete");
    }

    #[test]
    fn a_tool_that_was_called_without_being_opened_is_shown_from_then_on() {
        let tried = [
            call("docs.delete"),
            answer(json!("`slug` is required"), true),
        ];

        assert_eq!(
            shown(&offer(&["docs.check"]), &tried),
            ["docs.check", "docs.delete", OPEN_TOOL]
        );
    }

    #[test]
    fn a_question_or_a_skill_that_names_a_tool_opens_it() {
        let asked = Message::sourced(
            Role::User,
            Provenance::Owner,
            "Use docs.move_block, then stop.",
        );
        let prompt = Message::sourced(Role::System, Provenance::System, "docs.delete exists.");
        assert_eq!(
            shown(&offer(&["docs.check"]), &[prompt, asked]),
            ["docs.check", "docs.move_block", OPEN_TOOL]
        );

        let read = [
            call(LOAD_TOOL),
            answer(json!({ "body": "Finish with `docs.delete`." }), false),
        ];
        assert_eq!(
            shown(&offer(&["docs.check"]), &read),
            ["docs.check", "docs.delete", OPEN_TOOL]
        );
    }

    #[test]
    fn an_ask_opens_the_tools_it_is_about_and_a_long_text_does_not() {
        let named = |names: &[&str], text: &str| {
            let mut allowed = vec![tool(OPEN_TOOL), tool("docs.check")];
            allowed.extend(names.iter().copied().map(tool));
            let offer = Offer::new(allowed, &keep(&["docs.check"]));
            let mut tools = shown(
                &offer,
                &[Message::sourced(Role::User, Provenance::Owner, text)],
            );
            tools.retain(|tool| ![OPEN_TOOL, "docs.check"].contains(&tool.as_str()));
            tools
        };
        let tools = [
            "calendar.set_due",
            "docs.delete",
            "lookup.advisories",
            "redirects.delete",
            "redirects.set",
        ];

        assert_eq!(
            named(&tools, "Set the due date to Friday"),
            ["calendar.set_due"]
        );
        assert_eq!(
            named(&tools, "Set a Redirect from /a to /b"),
            ["redirects.set", "redirects.delete"]
        );
        assert_eq!(
            named(&tools, "Has it a security advisory?"),
            ["lookup.advisories"]
        );
        assert!(named(&tools, "Delete this doc").is_empty());
        let draft = format!("Redirects are due. {}", "x".repeat(ASK_CHARS));
        assert!(named(&tools, &draft).is_empty());
    }

    #[test]
    fn everything_is_shown_when_nothing_is_kept_at_hand_or_the_run_cannot_open_tools() {
        assert_eq!(
            shown(&offer(&[]), &[]),
            ["docs.check", "docs.delete", "docs.move_block"]
        );

        let without_opener = Offer::new(
            vec![tool("docs.check"), tool("docs.delete")],
            &keep(&["docs.check"]),
        );
        assert_eq!(shown(&without_opener, &[]), ["docs.check", "docs.delete"]);
    }

    #[test]
    fn a_few_small_tools_are_not_worth_closing() {
        let mut small = tool("docs.delete");
        small.description = "Deletes a document.".to_owned();

        let offer = Offer::new(
            vec![tool(OPEN_TOOL), tool("docs.check"), small],
            &keep(&["docs.check"]),
        );

        assert_eq!(shown(&offer, &[]), ["docs.check", "docs.delete"]);
    }

    fn index() -> ToolIndex {
        let index = ToolIndex::default();
        index.list(
            [
                "docs.delete",
                "docs.move_block",
                "ideas.delete",
                "run.notes.set",
            ]
            .map(str::to_owned)
            .into(),
        );
        index
    }

    fn found(asked: &str) -> Vec<String> {
        index().find(asked).into_iter().map(str::to_owned).collect()
    }

    #[test]
    fn a_tool_is_found_by_its_name_in_any_spelling_its_pack_or_an_ending_only_it_has() {
        for asked in [
            "docs.move_block",
            "docs-move_block",
            "docs:move_block",
            "docs_move_block",
        ] {
            assert_eq!(found(asked), ["docs.move_block"], "{asked}");
        }
        assert_eq!(found("docs"), ["docs.delete", "docs.move_block"]);
        assert_eq!(found("notes.set"), ["run.notes.set"]);
        assert_eq!(found("move_block"), ["docs.move_block"]);
        assert!(found("delete").is_empty(), "two tools end that way");
        assert!(found("docs.destroy").is_empty());
    }

    #[tokio::test]
    async fn names_written_into_one_string_are_opened_one_by_one() {
        let opener = OpenTools::new(index()).expect("the opener");
        let answer = opener
            .call(
                ToolContext::detached(
                    agent_core::RunId(uuid::Uuid::nil()),
                    CallId::new("c1").expect("a call id"),
                    "k1".to_owned(),
                ),
                json!({ "names": ["docs.delete, run.notes.set"] }),
            )
            .await
            .expect("both are tools");
        assert_eq!(
            answer.content[OPENED],
            json!(["docs.delete", "run.notes.set"])
        );
    }
}
