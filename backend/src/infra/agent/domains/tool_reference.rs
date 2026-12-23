//! `docs/AGENT-TOOLS.md`: every tool of the assistant and every `:::` block, written from the contracts and the renderer's
//! registry so the page cannot fall behind them (docs/AGENT-PLAN.md §50). The test fails when it has; `just agent-docs`
//! writes it again.

use std::collections::BTreeMap;
use std::fmt::Write as _;

use agent_core::{EffectClass, ToolDescriptor};
use render::catalogue::{ArgKind, DIRECTIVES, DirectiveSpec, Scope};

use super::super::assistant::Audience;
use super::super::chat_mode::AUTO_APPLIED;
use super::Roster;
use super::tests::roster;

const PATH: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../docs/AGENT-TOOLS.md");

/// The first sentence, on one line, with nothing that would end a table cell. A full stop inside a name (`docs.read`,
/// `e.g.`) does not end one.
fn first_sentence(text: &str) -> String {
    let line = text.split_whitespace().collect::<Vec<_>>().join(" ");
    let end = line
        .match_indices(". ")
        .map(|(at, _)| at)
        .find(|at| line[at + 2..].starts_with(char::is_uppercase) && !line[..*at].ends_with("e.g"))
        .unwrap_or(line.trim_end_matches('.').len());
    line[..end].replace('|', "\\|").replace('<', "&lt;")
}

/// When the owner is asked, as the policy decides it.
fn asks(tool: &ToolDescriptor) -> &'static str {
    if AUTO_APPLIED.contains(&tool.name.as_str()) {
        "every time, except in Auto"
    } else if tool.requires_owner {
        "every time"
    } else if tool.owner_when_tainted || tool.effect == EffectClass::External {
        "after outside text"
    } else {
        "no"
    }
}

fn names(roster: &Roster) -> Vec<String> {
    roster
        .tools
        .iter()
        .map(|tool| tool.descriptor().name.to_string())
        .collect()
}

fn tools_section(page: &mut String) {
    let (owner, readers) = (roster(Audience::Admin), names(&roster(Audience::Guest)));
    let mut packs: BTreeMap<String, BTreeMap<String, ToolDescriptor>> = BTreeMap::new();
    for tool in &owner.tools {
        let descriptor = tool.descriptor().clone();
        let name = descriptor.name.to_string();
        let pack = name
            .split_once('.')
            .map_or(name.as_str(), |(pack, _)| pack)
            .to_owned();
        packs.entry(pack).or_default().insert(name, descriptor);
    }
    let count: usize = packs.values().map(BTreeMap::len).sum();
    let _ = write!(
        page,
        "## Tools\n\n{count} tools in {} packs. A pack or a single tool can be switched off in Settings, Packs and agents. None publishes, \
         deletes or sends without a yes. \"After outside text\" means: alone, unless the run has read words the owner did not \
         write. With \"Turn on and tell me\" switched on in Settings, AI, changes to preferences are made without a card and listed with \
         Undo.\n",
        packs.len()
    );
    for (pack, tools) in &packs {
        let _ = write!(
            page,
            "\n### `{pack}`\n\n| Tool | What it does | Asks you | Readers' helper |\n|---|---|---|---|\n"
        );
        for (name, tool) in tools {
            let _ = writeln!(
                page,
                "| `{name}` | {} | {} | {} |",
                first_sentence(&tool.description),
                asks(tool),
                if readers.contains(name) { "yes" } else { "" },
            );
        }
    }
}

fn argument(name: &str, kind: ArgKind, required: bool) -> String {
    let kind = match kind {
        ArgKind::Word => "a word".to_owned(),
        ArgKind::Number => "a number".to_owned(),
        ArgKind::Quoted => "quoted words".to_owned(),
        ArgKind::Choice(words) => words.join(", "),
        ArgKind::Flag(word) => format!("the word {word}, or nothing"),
        ArgKind::Text => "the rest of the line".to_owned(),
    };
    let must = if required { "" } else { ", optional" };
    format!("{name} ({kind}{must})")
}

fn blocks_section(page: &mut String) {
    let offered: Vec<&DirectiveSpec> = DIRECTIVES
        .iter()
        .filter(|spec| spec.scope == Scope::Content)
        .collect();
    let _ = write!(
        page,
        "\n## Blocks\n\n{} blocks a post can hold. The form and an example of each are in the editor's Insert menu, and the \
         assistant reads them with `editor.describe_directive`.\n\n| Block | What it is | Arguments | Holds |\n|---|---|---|---|\n",
        offered.len()
    );
    for spec in offered {
        let arguments: Vec<String> = spec
            .args
            .iter()
            .map(|arg| argument(arg.name, arg.kind, arg.required))
            .collect();
        let children: Vec<String> = spec
            .children
            .iter()
            .map(|child| format!("`{child}`"))
            .collect();
        let _ = writeln!(
            page,
            "| `:::{}` | {} | {} | {} |",
            spec.name,
            first_sentence(spec.summary),
            arguments.join("; ").replace('|', "\\|"),
            children.join(", "),
        );
    }
}

fn page() -> String {
    let mut page = "# What the assistant can use\n\nWritten by a test from the code: do not edit it by hand, run `just \
         agent-docs`. How to work with the assistant is in [AGENT-GUIDE.md](AGENT-GUIDE.md).\n\n"
        .to_owned();
    tools_section(&mut page);
    blocks_section(&mut page);
    page
}

#[tokio::test]
async fn the_written_reference_matches_the_tools_and_blocks() {
    let page = page();
    if std::env::var_os("UPDATE_DOCS").is_some() {
        std::fs::write(PATH, page).expect("writes the page");
        return;
    }
    let written = std::fs::read_to_string(PATH).expect("docs/AGENT-TOOLS.md");
    assert!(
        written == page,
        "docs/AGENT-TOOLS.md is behind the code: run `just agent-docs`"
    );
}
