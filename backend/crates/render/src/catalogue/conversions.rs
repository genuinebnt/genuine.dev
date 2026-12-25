//! Every kind of block under one id and one name, what it can be turned into and what each turn costs (docs/AGENT-PLAN.md §65.4, C1),
//! plus the values a directive's arguments may take (a callout's tone, a card's colour).
//!
//! It lives beside the directive entries so a new directive is described in one place. The editor reads the matrix from
//! `frontend/lib/editor/catalogue.generated.json`, which a test here regenerates and checks (`UPDATE_GENERATED=1 cargo test -p
//! genuine-render catalogue`), so the editor never keeps a second copy of what converts to what.

use serde::Serialize;

use super::{DIRECTIVES, Scope};
use crate::types::Diagnostic;

/// How a conversion is done: `Shape` is exact and needs no model; `Model` needs wording or structure chosen, so the
/// assistant proposes it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Route {
    Shape,
    Model,
}

/// A kind of block that is no directive of its own: the Markdown forms, and what a `:::mermaid` holds.
#[derive(Debug, Clone, Copy)]
pub struct PlainKind {
    pub id: &'static str,
    /// What it is called, everywhere.
    pub label: &'static str,
    /// One line under the name in a menu.
    pub hint: &'static str,
    /// What it is, for the model that is asked for one.
    pub is: &'static str,
    /// How it is written, in a few words.
    pub written: &'static str,
    /// Other names a person has for it.
    pub called: &'static [&'static str],
    pub group: &'static str,
    /// The directive it is written in.
    pub directive: Option<&'static str>,
}

/// Where the Insert menu lists what every Markdown editor has.
const BASICS: &str = "Blocks";

/// Every kind the registry has no entry for.
pub const PLAIN: &[PlainKind] = &[
    PlainKind {
        id: "prose",
        label: "Paragraph",
        hint: "plain sentences",
        is: "Plain sentences, in one paragraph or more.",
        written: "plain Markdown paragraphs",
        called: &["text", "plain text", "prose", "paragraphs"],
        group: BASICS,
        directive: None,
    },
    PlainKind {
        id: "bullets",
        label: "Bulleted list",
        hint: "points in no order",
        is: "A list of points in no order.",
        written: "a Markdown list with `- ` before each item",
        called: &["bullet list", "bullet points", "bullets", "list"],
        group: BASICS,
        directive: None,
    },
    PlainKind {
        id: "numbers",
        label: "Numbered list",
        hint: "points in order",
        is: "A list whose order matters, a line or two each.",
        written: "a Markdown list with `1. `, `2. ` before the items",
        called: &["ordered list"],
        group: BASICS,
        directive: None,
    },
    PlainKind {
        id: "tasks",
        label: "Task list",
        hint: "items to tick off",
        is: "Things to do, each with a box to tick.",
        written: "a Markdown list with `- [ ] ` before each item",
        called: &["checklist", "to-do list", "todo list"],
        group: BASICS,
        directive: None,
    },
    PlainKind {
        id: "blockquote",
        label: "Quote",
        hint: "words set in from the side",
        is: "Somebody's words set in from the side, with no source of its own.",
        written: "Markdown lines that start with `> `",
        called: &["block quote", "blockquote"],
        group: BASICS,
        directive: None,
    },
    PlainKind {
        id: "table",
        label: "Table",
        hint: "one thing against another",
        is: "A plain table of rows and columns.",
        written: "a Markdown table",
        called: &["markdown table"],
        group: BASICS,
        directive: None,
    },
    PlainKind {
        id: "code",
        label: "Code block",
        hint: "highlighted, with a file name",
        is: "One listing of source code.",
        written: "a Markdown code fence that names its language",
        called: &["code", "code fence"],
        group: "Media",
        directive: None,
    },
    PlainKind {
        id: "sequence",
        label: "Sequence diagram",
        hint: "who says what, in order",
        is: "One still picture of messages: parts along the top, and arrows between them from first to last. Nothing in it plays.",
        written: "`:::mermaid` holding a `sequenceDiagram`",
        called: &["message diagram"],
        group: "Diagrams",
        directive: Some("mermaid"),
    },
    PlainKind {
        id: "states",
        label: "State diagram",
        hint: "a thing that changes state",
        is: "One still picture of the states one thing can be in and what moves it from one to the next.",
        written: "`:::mermaid` holding a `stateDiagram-v2`",
        called: &["state machine"],
        group: "Diagrams",
        directive: Some("mermaid"),
    },
];

/// A kind made of label-and-text pairs, which converts exactly to every other such kind.
#[derive(Debug, Clone, Copy)]
struct Pairs {
    id: &'static str,
    /// What leaving this kind loses, when it is something.
    gives_up: Option<&'static str>,
    /// What arriving in this kind asks of the content, or adds to it.
    takes: &'static [&'static str],
}

const fn pairs(
    id: &'static str,
    gives_up: Option<&'static str>,
    takes: &'static [&'static str],
) -> Pairs {
    Pairs {
        id,
        gives_up,
        takes,
    }
}

const NEEDS_LABEL_AND_TEXT: &str = "each item needs a label and a text";

const PAIRS: &[Pairs] = &[
    pairs("bullets", None, &[]),
    pairs("numbers", None, &[]),
    pairs("steps", None, &[]),
    pairs("stack", None, &[NEEDS_LABEL_AND_TEXT]),
    pairs("meta-pills", None, &[NEEDS_LABEL_AND_TEXT]),
    pairs(
        "icon-cards",
        Some("drops the icons"),
        &["gives every card the same icon", NEEDS_LABEL_AND_TEXT],
    ),
    pairs(
        "timeline",
        Some("drops the current marker and icons"),
        &["each item must start with a year", NEEDS_LABEL_AND_TEXT],
    ),
    pairs(
        "matrix",
        Some("drops the heading row"),
        &["adds a heading row"],
    ),
    pairs("grid", None, &[NEEDS_LABEL_AND_TEXT]),
    pairs("signals", None, &[NEEDS_LABEL_AND_TEXT]),
];

/// Blocks nothing is written as from the words of another: a recorded run is an export, a pasted SVG comes from elsewhere, a section
/// label goes over other blocks and a link card needs an address.
const NOT_WRITTEN: &[&str] = &["trace", "safe-svg", "section", "link-card"];

/// A kind of block a post can hold, under the one id and the one name it has everywhere: the menus, the Ask box, what a block turns
/// into and what the model is told.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Kind {
    pub id: &'static str,
    pub label: &'static str,
    pub hint: &'static str,
    /// What it is, in a sentence.
    pub is: &'static str,
    /// The directive that writes it; `None` for what is plain Markdown.
    pub directive: Option<&'static str>,
    /// How it is written in a post, when its directive does not say; `None` for a directive, whose syntax the registry has.
    pub written: Option<&'static str>,
    /// Other names it is asked for by.
    pub called: Vec<&'static str>,
    pub group: &'static str,
    /// Whether another block can become one.
    pub target: bool,
}

/// What people say for a block of the registry beside its name.
const SPOKEN: &[(&str, &[&str])] = &[
    ("details", &["toggle", "spoiler", "collapsed section"]),
    (
        "flow",
        &[
            "flow",
            "flow diagram",
            "flow chart",
            "flowchart",
            "box diagram",
        ],
    ),
    ("diagram", &["still drawing"]),
    (
        "step-by-step",
        &[
            "step by step diagram",
            "step by step animation",
            "stepped drawing",
            "stepped diagram",
            "drawing in steps",
            "diagram in steps",
            "drawing with steps",
            "diagram with steps",
        ],
    ),
    ("mermaid", &["mermaid"]),
    ("chart", &["bar chart", "bar graph", "graph"]),
    ("memory", &["struct layout", "byte layout"]),
    ("explore", &["slider", "interactive sliders"]),
    ("toy", &["toy", "interactive toy"]),
    ("math", &["formula"]),
    ("codebase", &["code walkthrough"]),
    ("steps", &["instructions"]),
    ("matrix", &["matrix", "comparison table"]),
    ("tabs", &["side by side"]),
];

fn spoken_names(directive: &str) -> &'static [&'static str] {
    SPOKEN
        .iter()
        .find(|(name, _)| *name == directive)
        .map_or(&[], |(_, names)| names)
}

/// Every kind of block: the plain ones, then the registry's, in the order a menu lists them.
pub fn kinds() -> Vec<Kind> {
    let plain = PLAIN.iter().map(|kind| Kind {
        id: kind.id,
        label: kind.label,
        hint: kind.hint,
        is: kind.is,
        directive: kind.directive,
        written: Some(kind.written),
        called: kind.called.to_vec(),
        group: kind.group,
        target: true,
    });
    let registered = DIRECTIVES
        .iter()
        .filter(|spec| spec.scope == Scope::Content)
        .filter_map(|spec| {
            let menu = spec.menu?;
            Some(Kind {
                id: spec.name,
                label: menu.label,
                hint: menu.hint,
                is: spec.summary,
                directive: Some(spec.name),
                written: None,
                called: spec
                    .aliases
                    .iter()
                    .chain(spoken_names(spec.name))
                    .copied()
                    .collect(),
                group: menu.group.name(),
                target: !NOT_WRITTEN.contains(&spec.name),
            })
        });
    plain.chain(registered).collect()
}

/// Conversions a model writes that people reach for, with what each needs or gives up: `(from, to, note)`. Any other two kinds convert
/// the same way, so the pairs with nothing to add are not listed.
const MODEL_CONVERSIONS: &[(&str, &str, &str)] = &[
    ("prose", "callout", "needs a tone and a title"),
    ("prose", "details", "needs a summary line"),
    ("prose", "quote", "needs an attribution"),
    ("prose", "steps", "needs a title for each step"),
    ("prose", "bullets", "splits the paragraph into points"),
    (
        "bullets",
        "cards",
        "needs a colour and a responsibility for each",
    ),
    (
        "numbers",
        "cards",
        "needs a colour and a responsibility for each",
    ),
    ("cards", "bullets", "drops the colour and tags"),
    ("cards", "matrix", "drops the colour and tags"),
    ("callout", "details", "needs a summary line"),
    ("callout", "prose", "drops the tone"),
    ("details", "callout", "needs a tone"),
    ("details", "prose", "drops the summary line"),
    ("quote", "prose", "drops the attribution"),
    (
        "sequence",
        "step-by-step",
        "the reader plays the messages one at a time",
    ),
    (
        "sequence",
        "flow",
        "says who talks to whom, not in which order",
    ),
    ("sequence", "table", "gives each message a row"),
    (
        "states",
        "step-by-step",
        "the reader plays one way through the states",
    ),
    ("states", "flow", "the site lays it out, for a phone too"),
    ("mermaid", "flow", "the site lays it out, for a phone too"),
    ("mermaid", "step-by-step", "needs an order to play it in"),
    ("flow", "step-by-step", "needs an order to play it in"),
    ("flow", "sequence", "needs the order of the messages"),
    (
        "diagram",
        "flow",
        "the site lays it out, so what was placed by hand moves",
    ),
    (
        "diagram",
        "step-by-step",
        "shows its parts one after another",
    ),
    ("step-by-step", "flow", "one still drawing of all the steps"),
    (
        "step-by-step",
        "steps",
        "keeps the captions, without the drawing",
    ),
    ("chart", "table", "gives the numbers as text"),
    ("table", "chart", "needs a column of numbers"),
];

/// One entry of the matrix.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Conversion {
    pub from: &'static str,
    pub to: &'static str,
    pub route: Route,
    /// What is lost or added, as a phrase for the card. Empty when nothing is.
    pub note: String,
}

/// What converting `from` to `to` exactly loses or asks of the content: what leaving the first costs, then what the second needs.
fn pair_note(from: &Pairs, to: &Pairs) -> String {
    from.gives_up
        .into_iter()
        .chain(to.takes.iter().copied())
        .collect::<Vec<_>>()
        .join("; ")
}

/// Kinds that hold the same thing in another frame: a project of one file with no steps is a fence with a name, and a matrix is a table.
const FRAME_CONVERSIONS: &[(&str, &str, &str)] = &[
    (
        "code",
        "codebase",
        "gives the file a name from its language",
    ),
    (
        "codebase",
        "code",
        "needs a single file with no walkthrough",
    ),
    ("table", "matrix", ""),
    ("matrix", "table", ""),
];

/// The conversions that are exact or have something to say; every other pair of kinds is the model's to write.
pub fn conversions() -> Vec<Conversion> {
    let mut found = Vec::new();
    for from in PAIRS {
        for to in PAIRS.iter().filter(|kind| kind.id != from.id) {
            found.push(Conversion {
                from: from.id,
                to: to.id,
                route: Route::Shape,
                note: pair_note(from, to),
            });
        }
    }
    for (from, to, note) in FRAME_CONVERSIONS {
        found.push(Conversion {
            from,
            to,
            route: Route::Shape,
            note: (*note).to_owned(),
        });
    }
    for (from, to, note) in MODEL_CONVERSIONS {
        found.push(Conversion {
            from,
            to,
            route: Route::Model,
            note: (*note).to_owned(),
        });
    }
    found
}

/// The values one argument of a directive may take; anything else is a colour or tone the site does not have.
#[derive(Debug, Clone, Copy, Serialize)]
pub struct ArgumentChoices {
    pub directive: &'static str,
    pub argument: &'static str,
    pub values: &'static [&'static str],
    /// A bare word that is not one of the values is read as the start of a title, so it is only wrong when a quoted
    /// title follows it (`:::callout critical "Heads up"`).
    pub or_title: bool,
}

/// The fixed vocabularies of directive arguments, which a layout proposal is checked against.
pub const CHOICES: &[ArgumentChoices] = &[
    ArgumentChoices {
        directive: "callout",
        argument: "tone",
        values: &["note", "info", "tip", "warn", "danger", "success"],
        or_title: true,
    },
    ArgumentChoices {
        directive: "card",
        argument: "colour",
        values: &["blue", "teal", "green", "purple", "amber", "pink"],
        or_title: false,
    },
];

/// The words after `:::name` on an opening line, or `None` when the line opens another block.
fn opening_arguments<'a>(line: &'a str, name: &str) -> Option<&'a str> {
    let rest = line.trim_start().strip_prefix(":::")?.strip_prefix(name)?;
    (rest.is_empty() || rest.starts_with(char::is_whitespace)).then_some(rest.trim())
}

/// Colours and tones in `markdown` that the site does not have: a layout proposal may use only what the catalogue lists.
pub fn choice_problems(markdown: &str) -> Vec<Diagnostic> {
    let mut found = Vec::new();
    for (index, line) in markdown.lines().enumerate() {
        for choices in CHOICES {
            let Some(arguments) = opening_arguments(line, choices.directive) else {
                continue;
            };
            let word = arguments.split_whitespace().next().unwrap_or_default();
            let bare = !word.is_empty() && !word.starts_with('"');
            let titled = arguments.contains('"');
            if bare && (titled || !choices.or_title) && !choices.values.contains(&word) {
                found.push(Diagnostic {
                    line: index + 1,
                    message: format!(
                        "`{word}` is not a {} for :::{} (use {})",
                        choices.argument,
                        choices.directive,
                        choices.values.join(", ")
                    ),
                });
            }
        }
    }
    found
}

/// Directives in `markdown` that are built for one page of the site (the home page, `/now`), which a post must not use.
pub fn page_only_directives(markdown: &str) -> Vec<&'static str> {
    let mut found: Vec<&'static str> = Vec::new();
    for spec in DIRECTIVES.iter().filter(|spec| spec.scope == Scope::Page) {
        if markdown
            .lines()
            .any(|line| opening_arguments(line, spec.name).is_some())
            && !found.contains(&spec.name)
        {
            found.push(spec.name);
        }
    }
    found
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalogue::find;
    use std::collections::HashSet;
    use std::path::PathBuf;

    fn kind_named(id: &str) -> Option<Kind> {
        kinds().into_iter().find(|kind| kind.id == id)
    }

    #[test]
    fn every_kind_has_an_id_a_name_and_a_definition_and_a_directive_the_registry_has() {
        for kind in kinds() {
            assert!(!kind.hint.is_empty() && kind.is.ends_with('.'), "{kind:?}");
            if let Some(directive) = kind.directive {
                assert!(find(directive).is_some(), "{kind:?}");
            }
        }
        for id in PAIRS
            .iter()
            .map(|kind| kind.id)
            .chain(NOT_WRITTEN.iter().copied())
        {
            assert!(kind_named(id).is_some(), "{id}");
        }
    }

    #[test]
    fn no_two_kinds_can_be_mistaken_for_each_other_by_name() {
        let mut ids = HashSet::new();
        let mut names = std::collections::HashMap::new();
        for kind in kinds() {
            assert!(ids.insert(kind.id), "two kinds are `{}`", kind.id);
            // "Diagram sequence" and "Sequence diagram" are the same words, so they are the same name to a reader.
            let mut words: Vec<_> = kind
                .label
                .to_lowercase()
                .split([' ', '-'])
                .map(str::to_owned)
                .collect();
            words.sort();
            let other = names.insert(words, kind.label);
            assert!(other.is_none(), "“{}” and {other:?}", kind.label);
        }
        let mut said = HashSet::new();
        for kind in kinds() {
            for name in kind.called {
                assert!(!ids.contains(name) || name == kind.id, "{name} is a kind");
                assert!(said.insert(name), "two kinds are called {name}");
            }
        }
        for (directive, _) in SPOKEN {
            assert!(ids.contains(directive), "{directive}");
        }
    }

    #[test]
    fn every_conversion_joins_two_known_kinds_once() {
        let mut seen = HashSet::new();
        for conversion in conversions() {
            assert!(kind_named(conversion.from).is_some(), "{conversion:?}");
            assert!(
                kind_named(conversion.to).is_some_and(|kind| kind.target),
                "{conversion:?}"
            );
            assert_ne!(conversion.from, conversion.to);
            assert!(
                seen.insert((conversion.from, conversion.to)),
                "{conversion:?} is listed twice"
            );
        }
    }

    #[test]
    fn a_conversion_names_what_it_gives_up_and_what_it_asks() {
        let note = |from, to| {
            conversions()
                .into_iter()
                .find(|c| c.from == from && c.to == to)
                .unwrap()
                .note
        };
        assert_eq!(
            note("icon-cards", "matrix"),
            "drops the icons; adds a heading row"
        );
        assert_eq!(note("bullets", "matrix"), "adds a heading row");
        assert_eq!(
            note("matrix", "timeline"),
            "drops the heading row; each item must start with a year; each item needs a label and a text"
        );
        assert_eq!(note("bullets", "numbers"), "");
    }

    #[test]
    fn prose_and_blocks_that_choose_wording_go_through_the_model() {
        for conversion in conversions().into_iter().filter(|c| c.from == "prose") {
            assert_eq!(conversion.route, Route::Model, "{conversion:?}");
        }
    }

    #[test]
    fn every_choice_is_written_in_its_directives_syntax() {
        for choices in CHOICES {
            let syntax = find(choices.directive)
                .map(|spec| spec.syntax)
                .or_else(|| {
                    DIRECTIVES
                        .iter()
                        .find(|spec| spec.children.contains(&choices.directive))
                        .map(|spec| spec.syntax)
                })
                .unwrap_or_else(|| panic!("no directive `{}`", choices.directive));
            for value in choices.values {
                assert!(
                    syntax.contains(value),
                    "`{value}` is not in the syntax of :::{}",
                    choices.directive
                );
            }
        }
    }

    #[test]
    fn an_invented_card_colour_or_callout_tone_is_reported_and_a_real_one_is_not() {
        let found = choice_problems(
            ":::cards\n:::card chartreuse \"A\" \"b\"\n:::\n:::\n:::callout critical \"Heads up\"\nx\n:::",
        );
        assert_eq!(found.len(), 2, "{found:?}");
        assert_eq!(found[0].line, 2);
        assert!(found[1].message.contains("`critical` is not a tone"));
        assert!(
            choice_problems(":::card blue \"A\" \"b\"\n:::callout tip \"T\"\nx\n:::").is_empty()
        );
    }

    #[test]
    fn a_callout_with_a_bare_title_is_not_an_invented_tone() {
        assert!(choice_problems(":::callout Gotcha\nx\n:::").is_empty());
        assert!(choice_problems(":::callout \"Gotcha\"\nx\n:::").is_empty());
    }

    #[test]
    fn a_page_only_directive_is_found_and_a_content_one_is_not() {
        assert_eq!(
            page_only_directives(":::now-chips\na\n:::\n:::callout tip \"T\"\nx\n:::"),
            vec!["now-chips"]
        );
        assert!(page_only_directives(":::callout tip \"T\"\nx\n:::").is_empty());
    }

    #[derive(Serialize)]
    struct DirectiveFacts {
        name: &'static str,
        aliases: &'static [&'static str],
        children: &'static [&'static str],
        content: bool,
    }

    #[derive(Serialize)]
    struct Generated {
        directives: Vec<DirectiveFacts>,
        kinds: Vec<Kind>,
        conversions: Vec<Conversion>,
        choices: &'static [ArgumentChoices],
    }

    /// The file the editor imports, from this catalogue.
    fn generated_path() -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../../frontend/lib/editor/catalogue.generated.json")
    }

    #[test]
    fn the_editors_copy_of_the_matrix_is_what_the_catalogue_says() {
        let generated = Generated {
            directives: DIRECTIVES
                .iter()
                .map(|spec| DirectiveFacts {
                    name: spec.name,
                    aliases: spec.aliases,
                    children: spec.children,
                    content: spec.scope == crate::catalogue::Scope::Content,
                })
                .collect(),
            kinds: kinds(),
            conversions: conversions(),
            choices: CHOICES,
        };
        let json = serde_json::to_string_pretty(&generated).unwrap() + "\n";
        let path = generated_path();
        if std::env::var_os("UPDATE_GENERATED").is_some() {
            std::fs::write(&path, &json).unwrap();
        }
        let on_disk = std::fs::read_to_string(&path).unwrap_or_default();
        assert_eq!(
            on_disk, json,
            "frontend/lib/editor/catalogue.generated.json is stale: run `UPDATE_GENERATED=1 cargo test -p genuine-render catalogue`"
        );
    }
}
