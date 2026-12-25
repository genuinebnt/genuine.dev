//! The blocks the owner can ask for by name in a message to the assistant: `/chart` (board `docs/redesign/ChatBlocks.html`). First
//! the ones people think of as drawings, then every other block, each under the one id and name it has everywhere (`kinds`). The message
//! box offers this list (`frontend/lib/agent/askedBlocks.generated.json`), and the assistant is told the same one, so a name always
//! means what the menu said.

use serde::Serialize;

use super::{ArgKind, DirectiveSpec, Kind, PLAIN, find, kinds};

/// A block as the message box offers it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct AskedBlock {
    /// What is typed after the slash.
    pub name: &'static str,
    pub label: &'static str,
    pub hint: &'static str,
    pub keywords: String,
    /// Ways it can look, in the words the owner picks from.
    pub styles: Vec<String>,
    /// The directive that draws it, when it is one with a menu entry of its own.
    pub directive: Option<&'static str>,
    pub icon: &'static str,
    pub tone: Option<&'static str>,
    /// Offered with a drawing, before anything is typed.
    pub drawn: bool,
    /// How it is written in a post, for the assistant; `None` for a directive, which is written under its own name.
    #[serde(skip)]
    pub is: Option<&'static str>,
}

/// The kinds people think of as drawings, in the order the box offers them, each with the ways it can look that its arguments do not
/// already say.
const DRAWN: [(&str, &[&str]); 12] = [
    ("chart", &["Lower is better", "Higher is better"]),
    ("sequence", &[]),
    ("flow", &["Steps the reader plays", "Runs beside the text"]),
    ("step-by-step", &[]),
    ("table", &["Mark the better one"]),
    ("timeline", &[]),
    ("states", &[]),
    ("memory", &[]),
    ("explore", &[]),
    ("math", &[]),
    ("codebase", &[]),
    ("toy", &[]),
];

/// Not something to ask for: a recorded run is picked from a list, and a drawing from elsewhere is pasted.
const PICKED: [&str; 2] = ["trace", "safe-svg"];

/// "side-by-side" as the owner reads it: "Side by side".
fn worded(choice: &str) -> String {
    let words = choice.replace('-', " ");
    let mut letters = words.chars();
    letters
        .next()
        .map(|first| first.to_uppercase().chain(letters).collect())
        .unwrap_or_default()
}

fn styles_of(spec: &DirectiveSpec) -> Vec<String> {
    spec.args
        .iter()
        .flat_map(|arg| match arg.kind {
            ArgKind::Choice(words) => words.iter().map(|word| worded(word)).collect(),
            ArgKind::Flag(word) => vec![worded(word)],
            _ => Vec::new(),
        })
        .collect()
}

/// Every block a message can ask for, in the order the box offers them.
pub fn asked_blocks() -> Vec<AskedBlock> {
    let known = kinds();
    let drawn = DRAWN.iter().filter_map(|(id, styles)| {
        let kind = known.iter().find(|kind| kind.id == *id)?;
        Some(asked(
            kind,
            styles.iter().map(|&style| style.to_owned()).collect(),
            true,
        ))
    });
    let others = known
        .iter()
        .filter(|kind| {
            kind.directive == Some(kind.id)
                && !PICKED.contains(&kind.id)
                && DRAWN.iter().all(|(id, _)| *id != kind.id)
        })
        .map(|kind| {
            asked(
                kind,
                find(kind.id).map(styles_of).unwrap_or_default(),
                false,
            )
        });
    drawn.chain(others).collect()
}

fn asked(kind: &Kind, styles: Vec<String>, drawn: bool) -> AskedBlock {
    let plain = PLAIN.iter().find(|plain| plain.id == kind.id);
    let menu = find(kind.id).and_then(|spec| spec.menu);
    AskedBlock {
        name: kind.id,
        label: kind.label,
        hint: kind.hint,
        keywords: menu.map_or_else(|| kind.called.join(" "), |menu| menu.keywords.to_owned()),
        styles,
        directive: menu.and(kind.directive),
        icon: menu.map_or("", |menu| menu.icon),
        tone: menu.and_then(|menu| menu.tone),
        drawn,
        is: plain.map(|plain| plain.written),
    }
}

/// How the assistant reads a message that asks for blocks: what each name means, and the lines the message box writes under the
/// words for what was filled in (`frontend/lib/agent/blockAsk.ts`).
pub fn asked_guide() -> String {
    let (told, own): (Vec<_>, Vec<_>) = asked_blocks()
        .into_iter()
        .partition(|block| block.is.is_some());
    let told: Vec<_> = told
        .iter()
        .map(|block| format!("/{} is {}", block.name, block.is.unwrap_or_default()))
        .collect();
    let own: Vec<_> = own.iter().map(|block| format!("/{}", block.name)).collect();
    format!(
        "A `/name` in the owner's message asks for that block, about the words it stands with: one block for each, in the order they \
         come, and no others. {}. {} are the blocks of those names.\n\
         Under the message, lines that begin \"Blocks asked for:\" say more about the first, second, … `/name`. `data` is what it shows: \
         quoted words are the numbers or rows themselves, `picture` names the attached picture to read it from, and an @ the part of a \
         post to take it from. `style` is how it should look; `like` an @ means the colours and wording of that block. `where` is its \
         place in the post: `at the cursor`, or `after` or at the `end of` what an @ names, for which you are given the words to put it \
         after. What is not said there is yours to choose. Use every number as it was given, and never repeat these lines in an answer or a post.",
        told.join("; "),
        own.join(", "),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalogue::DIRECTIVES;

    #[test]
    fn the_message_box_offers_what_the_assistant_is_told() {
        let json = serde_json::to_string_pretty(&asked_blocks()).unwrap() + "\n";
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../../frontend/lib/agent/askedBlocks.generated.json");
        if std::env::var_os("UPDATE_GENERATED").is_some() {
            std::fs::write(&path, &json).unwrap();
        }
        assert_eq!(
            std::fs::read_to_string(&path).unwrap_or_default(),
            json,
            "frontend/lib/agent/askedBlocks.generated.json is stale: run `UPDATE_GENERATED=1 cargo test -p genuine-render catalogue`"
        );
    }

    #[test]
    fn the_assistant_is_told_what_every_name_means() {
        let guide = asked_guide();

        for block in asked_blocks() {
            assert!(
                guide.contains(&format!("/{}", block.name)),
                "{}",
                block.name
            );
        }
        assert!(guide.contains("/sequence is `:::mermaid` holding a `sequenceDiagram`"));
    }

    #[test]
    fn a_name_means_one_block_and_every_directive_behind_one_exists() {
        let asked = asked_blocks();
        let names: std::collections::HashSet<_> = asked.iter().map(|block| block.name).collect();

        assert_eq!(names.len(), asked.len());
        for directive in asked.iter().filter_map(|block| block.directive) {
            assert!(
                DIRECTIVES.iter().any(|spec| spec.name == directive),
                "{directive}"
            );
        }
    }
}
