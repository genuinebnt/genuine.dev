//! What a block can be turned into, and what each turn costs: the conversion matrix (docs/AGENT-PLAN.md §65.4, C1), plus the
//! values a directive's arguments may take (a callout's tone, a card's colour).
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

/// One shape a block can have: prose, a list, a directive.
#[derive(Debug, Clone, Copy, Serialize)]
pub struct ShapeSpec {
    pub id: &'static str,
    /// What a menu calls it.
    pub label: &'static str,
    /// The catalogue directive that writes it; `None` for Markdown shapes and for the code project, which the renderer
    /// handles outside the catalogue.
    pub directive: Option<&'static str>,
    /// Made of label-and-text pairs, so it converts exactly to every other such shape.
    pub pairs: bool,
    /// What leaving this shape loses, when it is something.
    pub gives_up: Option<&'static str>,
    /// What arriving in this shape asks of the content, or adds to it.
    pub takes: &'static [&'static str],
}

const fn shape(
    id: &'static str,
    label: &'static str,
    directive: Option<&'static str>,
    pairs: bool,
    gives_up: Option<&'static str>,
    takes: &'static [&'static str],
) -> ShapeSpec {
    ShapeSpec {
        id,
        label,
        directive,
        pairs,
        gives_up,
        takes,
    }
}

const NEEDS_LABEL_AND_TEXT: &str = "each item needs a label and a text";

/// Every shape the matrix knows, in the order a menu lists them.
pub const SHAPES: &[ShapeSpec] = &[
    shape("prose", "Paragraph", None, false, None, &[]),
    shape("bullets", "Bulleted list", None, true, None, &[]),
    shape("numbers", "Numbered list", None, true, None, &[]),
    shape("steps", "Steps", Some("steps"), true, None, &[]),
    shape(
        "stack",
        "Stack",
        Some("stack"),
        true,
        None,
        &[NEEDS_LABEL_AND_TEXT],
    ),
    shape(
        "meta-pills",
        "Meta pills",
        Some("meta-pills"),
        true,
        None,
        &[NEEDS_LABEL_AND_TEXT],
    ),
    shape(
        "icon-cards",
        "Icon cards",
        Some("icon-cards"),
        true,
        Some("drops the icons"),
        &["gives every card the same icon", NEEDS_LABEL_AND_TEXT],
    ),
    shape(
        "timeline",
        "Timeline",
        Some("timeline"),
        true,
        Some("drops the current marker and icons"),
        &["each item must start with a year", NEEDS_LABEL_AND_TEXT],
    ),
    shape(
        "matrix",
        "Matrix",
        Some("matrix"),
        true,
        Some("drops the heading row"),
        &["adds a heading row"],
    ),
    shape(
        "grid",
        "Grid",
        Some("grid"),
        true,
        None,
        &[NEEDS_LABEL_AND_TEXT],
    ),
    shape(
        "signals",
        "Signals",
        Some("signals"),
        true,
        None,
        &[NEEDS_LABEL_AND_TEXT],
    ),
    shape("cards", "Cards", Some("cards"), false, None, &[]),
    shape("callout", "Callout", Some("callout"), false, None, &[]),
    shape("details", "Details", Some("details"), false, None, &[]),
    shape("quote", "Quote", Some("quote"), false, None, &[]),
    shape("code", "Code block", None, false, None, &[]),
    shape("code-project", "Code project", None, false, None, &[]),
];

/// The shape with this id.
pub fn shape_named(id: &str) -> Option<&'static ShapeSpec> {
    SHAPES.iter().find(|shape| shape.id == id)
}

/// Conversions that cannot be done by rearranging the same words: a model chooses the wording, a tone or a colour.
/// `(from, to, what it needs or gives up)`. Lists of pairs also reach `cards` this way.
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
fn pair_note(from: &ShapeSpec, to: &ShapeSpec) -> String {
    from.gives_up
        .into_iter()
        .chain(to.takes.iter().copied())
        .collect::<Vec<_>>()
        .join("; ")
}

/// Code and its project convert exactly: a project of one file with no steps is a fence with a name.
const CODE_CONVERSIONS: &[(&str, &str, &str)] = &[
    (
        "code",
        "code-project",
        "gives the file a name from its language",
    ),
    (
        "code-project",
        "code",
        "needs a single file with no walkthrough",
    ),
];

/// The conversion matrix: every `(from, to)` that is offered, and how.
pub fn conversions() -> Vec<Conversion> {
    let mut found = Vec::new();
    for from in SHAPES.iter().filter(|shape| shape.pairs) {
        for to in SHAPES
            .iter()
            .filter(|shape| shape.pairs && shape.id != from.id)
        {
            found.push(Conversion {
                from: from.id,
                to: to.id,
                route: Route::Shape,
                note: pair_note(from, to),
            });
        }
    }
    for (from, to, note) in CODE_CONVERSIONS {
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

    #[test]
    fn every_shape_names_a_directive_the_catalogue_has() {
        for shape in SHAPES {
            if let Some(directive) = shape.directive {
                assert!(
                    find(directive).is_some(),
                    "shape `{}` names :::{directive}, which is not catalogued",
                    shape.id
                );
            }
        }
    }

    #[test]
    fn every_conversion_joins_two_known_shapes_once() {
        let mut seen = HashSet::new();
        for conversion in conversions() {
            assert!(shape_named(conversion.from).is_some(), "{conversion:?}");
            assert!(shape_named(conversion.to).is_some(), "{conversion:?}");
            assert_ne!(conversion.from, conversion.to);
            assert!(
                seen.insert((conversion.from, conversion.to)),
                "{conversion:?} is listed twice"
            );
        }
    }

    #[test]
    fn pair_shapes_convert_exactly_among_themselves() {
        let pairs: Vec<_> = SHAPES.iter().filter(|shape| shape.pairs).collect();
        let exact = conversions()
            .into_iter()
            .filter(|c| c.route == Route::Shape && pairs.iter().any(|p| p.id == c.from))
            .count();
        assert_eq!(exact, pairs.len() * (pairs.len() - 1));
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
        shapes: &'static [ShapeSpec],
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
            shapes: SHAPES,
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
