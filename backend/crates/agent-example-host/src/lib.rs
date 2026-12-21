//! A second host for the agent harness: a tiny notes app (plan §33, §36).
//!
//! Everything a host provides is here, in about a hundred lines: a pack with three tools, a spec, the host's caps and
//! the verbs it reserves. `tests/walkthrough.rs` wires them to the runtime and runs an agent end to end, using only
//! public items of the harness crates. Nothing in the harness knows what a note is.

#![forbid(unsafe_code)]
#![deny(missing_docs)]

use std::sync::{Arc, Mutex};

use agent_core::tool::testing::descriptor;
use agent_core::{EffectClass, Limits, Site};
use agent_pack::{HostCaps, PackManifest};
use agent_ports::{Tool, ToolOutput};
use agent_spec::{AgentSpec, Tier};
use agent_testkit::FnTool;
use serde_json::{Value, json};

/// The pack the notes app registers: two reads and one proposal.
pub const PACK_TOML: &str = r#"
name = "notes"
version = 1
description = "Search, read and propose edits to notes"
needs = ["notes_store"]
tools = [
  { name = "notes.search", tier = "T0", effect = "read" },
  { name = "notes.read", tier = "T0", effect = "read" },
  { name = "notes.propose_edit", tier = "T1", effect = "propose" },
]
"#;

/// The agent the notes app defines.
pub const SPEC_TOML: &str = r#"
name = "tidy"
version = 1
role = "tidy"
route = { primary = "balanced" }
packs = ["notes"]
tier_ceiling = "T1"
limits = { steps = 6 }
stop = ["budget", "stagnation", "owner_cancel"]
"#;

/// The skill the notes app registers: instructions only, naming the tools it expects.
pub const SKILL_TEXT: &str = "---\nname: tidy-notes\ndescription: How to tidy a note without changing what it says.\ntools: [notes.read, notes.propose_edit]\n---\n# Tidy notes\n\n## Process\nRead the note, then propose the smallest edit that fixes the mess.\n\n## Verification\nThe proposal changes layout and typos, never meaning.\n";

/// The prompt segments the notes app registers, as `(name, text)`.
pub const PROMPT_SEGMENTS: &[(&str, &str)] = &[
    (
        "base",
        "---\nkind: system\n---\nYou tidy notes for {{owner}}. You can read and propose; you cannot delete.",
    ),
    ("terse", "---\nkind: style\n---\nAnswer in one sentence."),
];

/// The placeholders the notes app fills into its prompts.
pub const PROMPT_PLACEHOLDERS: &[&str] = &["owner"];

/// Verbs no tool name may start with: the host never gives an agent these.
pub const RESERVED_VERBS: &[&str] = &["publish", "delete", "send", "deploy"];

/// The capabilities this host provides to packs.
pub fn provided_capabilities() -> std::collections::BTreeSet<String> {
    ["notes_store".to_owned()].into()
}

/// What this host allows any agent.
pub fn host_caps() -> HostCaps {
    HostCaps {
        max_tier: Tier::T1,
        max_effect: EffectClass::Propose,
        limits: Limits::default(),
    }
}

/// The pack manifest.
pub fn pack_manifest() -> Result<PackManifest, agent_pack::PackError> {
    PackManifest::from_toml(PACK_TOML)
}

/// The agent spec.
pub fn agent_spec() -> Result<AgentSpec, agent_spec::SpecError> {
    AgentSpec::from_toml(SPEC_TOML)
}

/// The proposals the tools collected, shared with whoever wants to look at them.
pub type Proposals = Arc<Mutex<Vec<Value>>>;

/// The tools, and the list their proposals are collected in. A real host would talk to its own store here.
pub fn tools() -> (Vec<Arc<dyn Tool>>, Proposals) {
    let proposals = Arc::new(Mutex::new(Vec::new()));
    let sink = proposals.clone();
    let search: Arc<dyn Tool> = Arc::new(FnTool::new(
        descriptor("notes.search", EffectClass::Read, Site::Server),
        |_| Ok(ToolOutput::content(json!({ "hits": ["groceries"] }))),
    ));
    let read: Arc<dyn Tool> = Arc::new(FnTool::new(
        descriptor("notes.read", EffectClass::Read, Site::Server),
        |_| {
            Ok(ToolOutput::content(
                json!({ "text": "milk, eggs, , bread" }),
            ))
        },
    ));
    let propose: Arc<dyn Tool> = Arc::new(FnTool::new(
        descriptor("notes.propose_edit", EffectClass::Propose, Site::Server),
        move |args| {
            if let Ok(mut list) = sink.lock() {
                list.push(args.clone());
            }
            Ok(ToolOutput {
                content: json!({ "proposed": true }),
                new_artifact: true,
                proposal_range: Some(1),
                outside_text: false,
                spent: Default::default(),
            })
        },
    ));
    (vec![search, read, propose], proposals)
}
