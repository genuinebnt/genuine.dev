//! The blocks the owner can ask for by name in a message to the assistant: `/chart` (board `docs/redesign/ChatBlocks.html`). First
//! the ones people think of as drawings, called what a person calls them; then every other block of the registry under its own
//! name. The message box offers this list (`frontend/lib/agent/askedBlocks.generated.json`), and the assistant is told the same one,
//! so a name always means what the menu said.

use serde::Serialize;

use super::{ArgKind, DIRECTIVES, DirectiveSpec, Picker, Scope};

/// A block as the message box offers it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct AskedBlock {
    /// What is typed after the slash.
    pub name: &'static str,
    pub label: &'static str,
    pub hint: &'static str,
    pub keywords: &'static str,
    /// Ways it can look, in the words the owner picks from.
    pub styles: Vec<String>,
    /// The directive that draws it, when it is one with a menu entry of its own.
    pub directive: Option<&'static str>,
    pub icon: &'static str,
    pub tone: Option<&'static str>,
    /// Offered with a drawing, before anything is typed.
    pub drawn: bool,
    /// What it is in a post, for the assistant.
    #[serde(skip)]
    pub is: Option<&'static str>,
}

struct Drawn {
    name: &'static str,
    label: &'static str,
    hint: &'static str,
    keywords: &'static str,
    styles: &'static [&'static str],
    directive: Option<&'static str>,
    is: &'static str,
}

const DRAWN: [Drawn; 12] = [
    Drawn {
        name: "chart",
        label: "Chart",
        hint: "numbers side by side",
        keywords: "bar graph benchmark",
        styles: &["Lower is better", "Higher is better"],
        directive: Some("chart"),
        is: "`:::chart`",
    },
    Drawn {
        name: "sequence",
        label: "Sequence",
        hint: "who says what, in order",
        keywords: "messages calls",
        styles: &[],
        directive: None,
        is: "`:::mermaid` holding a `sequenceDiagram`",
    },
    Drawn {
        name: "flow",
        label: "Boxes and arrows",
        hint: "what connects to what",
        keywords: "diagram architecture",
        styles: &["Steps the reader plays", "Runs beside the text"],
        directive: Some("flow"),
        is: "`:::flow`",
    },
    Drawn {
        name: "step-by-step",
        label: "Step by step",
        hint: "a drawing the reader plays",
        keywords: "animation animate play steps",
        styles: &["Runs beside the text"],
        directive: Some("diagram-sequence"),
        is: "`:::flow` with `@step` lines, or `:::diagram-sequence` when boxes and arrows cannot show it",
    },
    Drawn {
        name: "table",
        label: "Table",
        hint: "one thing against another",
        keywords: "compare matrix",
        styles: &["Mark the better one"],
        directive: None,
        is: "a Markdown table",
    },
    Drawn {
        name: "timeline",
        label: "Timeline",
        hint: "dates down a line",
        keywords: "history years",
        styles: &[],
        directive: Some("timeline"),
        is: "`:::timeline`",
    },
    Drawn {
        name: "states",
        label: "States",
        hint: "a thing that changes state",
        keywords: "machine mermaid",
        styles: &[],
        directive: None,
        is: "`:::mermaid` holding a `stateDiagram-v2`",
    },
    Drawn {
        name: "memory",
        label: "Memory layout",
        hint: "bytes, fields and padding",
        keywords: "struct padding bytes",
        styles: &[],
        directive: Some("memory"),
        is: "`:::memory`",
    },
    Drawn {
        name: "sliders",
        label: "Sliders",
        hint: "the reader changes a number",
        keywords: "explore interactive",
        styles: &[],
        directive: Some("explore"),
        is: "`:::explore`",
    },
    Drawn {
        name: "equation",
        label: "Equation",
        hint: "a formula on its own line",
        keywords: "math formula latex",
        styles: &[],
        directive: Some("math"),
        is: "`:::math`",
    },
    Drawn {
        name: "code",
        label: "Code walkthrough",
        hint: "a few lines at a time",
        keywords: "codebase explain",
        styles: &["Side by side"],
        directive: Some("codebase"),
        is: "`:::codebase` with steps; side by side, `:::tabs side-by-side`",
    },
    Drawn {
        name: "toy",
        label: "Small toy",
        hint: "something to press and try",
        keywords: "interactive demo",
        styles: &[],
        directive: Some("toy"),
        is: "`:::toy`",
    },
];

/// Whether a block stands in the list under its own name: a recorded run is picked from a list, and a drawing from elsewhere is
/// pasted, so neither is something to ask for.
fn is_asked_by_its_own_name(spec: &DirectiveSpec) -> bool {
    spec.scope == Scope::Content
        && spec
            .menu
            .is_some_and(|menu| menu.picker != Some(Picker::Trace))
        && spec.name != "safe-svg"
        && DRAWN.iter().all(|drawn| drawn.directive != Some(spec.name))
}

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
    let menu_of = |name: Option<&str>| {
        DIRECTIVES
            .iter()
            .find(|spec| Some(spec.name) == name)
            .and_then(|spec| spec.menu)
    };
    let drawn = DRAWN.iter().map(|block| AskedBlock {
        name: block.name,
        label: block.label,
        hint: block.hint,
        keywords: block.keywords,
        styles: block.styles.iter().map(|&style| style.to_owned()).collect(),
        directive: block.directive,
        icon: menu_of(block.directive).map_or("", |menu| menu.icon),
        tone: menu_of(block.directive).and_then(|menu| menu.tone),
        drawn: true,
        is: Some(block.is),
    });
    let others = DIRECTIVES
        .iter()
        .filter(|spec| is_asked_by_its_own_name(spec))
        .filter_map(|spec| {
            let menu = spec.menu?;
            Some(AskedBlock {
                name: spec.name,
                label: menu.label,
                hint: menu.hint,
                keywords: menu.keywords,
                styles: styles_of(spec),
                directive: Some(spec.name),
                icon: menu.icon,
                tone: menu.tone,
                drawn: false,
                is: None,
            })
        });
    drawn.chain(others).collect()
}

/// How the assistant reads a message that asks for blocks: what each name means, and the lines the message box writes under the
/// words for what was filled in (`frontend/lib/agent/blockAsk.ts`).
pub fn asked_guide() -> String {
    let (told, own): (Vec<_>, Vec<_>) = asked_blocks().into_iter().partition(|block| {
        block
            .is
            .is_some_and(|is| is != format!("`:::{}`", block.name))
    });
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
