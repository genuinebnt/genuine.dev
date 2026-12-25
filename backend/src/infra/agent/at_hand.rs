//! The tools every step of the owner's assistant shows in full; the others are named and opened when a task needs them
//! (`agent_runtime::open_tools`).
//!
//! A tool belongs here when it is used so often that sending it with every step costs less than the extra step that opens
//! it. Measured on 2026-12-23 (docs/AI-LIVE-FLOWS.md): a definition takes about 170 tokens and a step about 11,000, so in a
//! task of four steps a tool of ordinary size earns its place when about one task in fifteen uses it.

use agent_core::ToolName;
use agent_runtime::open_tools::{AtHand, OPEN_TOOL};

use super::kill_switches::KillSwitches;

/// Finding and reading, writing into a draft, the blocks, the web, and what the owner asks to be remembered.
const AT_HAND: &[&str] = &[
    "admin.find",
    "admin.read",
    "artifacts.read",
    "docs.append_text",
    "docs.change_diagram",
    "docs.check",
    "docs.insert_block",
    "docs.insert_demo",
    "docs.insert_diagram",
    "docs.outline",
    "docs.passages",
    "docs.read_section",
    "docs.replace_text",
    "docs.set_metadata",
    "docs.start_draft",
    "drafting.offer",
    "editor.describe_directive",
    "memory.remember",
    "site.passages",
    "site.search",
    "skills.load",
    "ui.open_page",
    "ui.snapshot",
    "web.research",
];

/// Words the owner writes whatever they ask for, so they say nothing about which tool it takes.
const EVERYDAY_WORDS: &[&str] = &[
    "add", "change", "create", "delete", "doc", "draft", "editor", "find", "from", "insert",
    "list", "make", "move", "open", "page", "post", "propose", "read", "remove", "replace", "run",
    "section", "send", "set", "site", "start", "text", "the", "update", "view", "word", "write",
];

/// The tools to keep at hand, or none (which shows every tool in every step) while the owner has [`OPEN_TOOL`] switched off
/// or on for only a share of runs: a run that may not open a tool must not have to.
pub fn at_hand(switches: &KillSwitches) -> AtHand {
    if switches.tools_off().contains(OPEN_TOOL) || switches.shares().tools.contains_key(OPEN_TOOL) {
        return AtHand::default();
    }
    AtHand {
        tools: AT_HAND
            .iter()
            .filter_map(|name| ToolName::new(*name).ok())
            .collect(),
        everyday_words: EVERYDAY_WORDS,
    }
}
