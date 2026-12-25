//! The registry as the outside world reads it (docs/AGENT-PLAN.md §34.0, §34.0.1): a JSON manifest for the editor, one
//! `propose_block` schema with an entry per directive, `describe` for the assistant's `describe_directive`, and the one
//! function that turns a schema-valid proposal into directive Markdown. Everything is derived from `DIRECTIVES`, so a new
//! entry reaches the slash menu, the model's schema and the fallbacks with nothing else edited.

use serde::Serialize;
use serde_json::{Map, Value, json};

use super::{
    ArgKind, ArgSpec, DIRECTIVES, DirectiveSpec, Fallback, Menu, Scope, ai_actions, called, find,
};
use crate::directive;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Entry<'a> {
    name: &'a str,
    aliases: &'a [&'a str],
    content: bool,
    summary: &'a str,
    when_to_use: &'a str,
    syntax: &'a str,
    children: &'a [&'a str],
    example: &'a str,
    since: u32,
    fallback: Fallback,
    args: &'a [ArgSpec],
    a11y: &'a str,
    animates: bool,
    menu: Option<Menu>,
    /// What the block's own AI menu offers, derived from the entry (`ai_actions`).
    ai_actions: Vec<String>,
}

/// Every directive as data, in catalogue order: what `frontend/lib/editor/directives.generated.json` holds.
pub fn manifest() -> Value {
    let entries: Vec<Entry> = DIRECTIVES
        .iter()
        .map(|spec| Entry {
            name: spec.name,
            aliases: spec.aliases,
            content: spec.scope == Scope::Content,
            summary: spec.summary,
            when_to_use: spec.when_to_use,
            syntax: spec.syntax,
            children: spec.children,
            example: spec.example,
            since: spec.since,
            fallback: spec.fallback,
            args: spec.args,
            a11y: spec.a11y,
            animates: spec.animates,
            menu: spec.menu,
            ai_actions: ai_actions(spec)
                .iter()
                .map(|action| action.name())
                .collect(),
        })
        .collect();
    json!({ "directives": entries })
}

fn arg_schema(arg: &ArgSpec) -> Value {
    match arg.kind {
        ArgKind::Word | ArgKind::Quoted | ArgKind::Text => json!({ "type": "string" }),
        ArgKind::Number => json!({ "type": "integer", "minimum": 0 }),
        ArgKind::Choice(options) => json!({ "type": "string", "enum": options }),
        ArgKind::Flag(_) => json!({ "type": "boolean" }),
    }
}

/// The JSON Schema of one proposed block: a `oneOf` with a case per content directive, each with exactly that directive's
/// arguments, so a model that fills it in cannot write an argument the directive does not take.
pub fn block_schema() -> Value {
    let cases: Vec<Value> = DIRECTIVES
        .iter()
        .filter(|spec| spec.scope == Scope::Content)
        .map(|spec| {
            let properties: Map<String, Value> = spec.args.iter().map(|arg| (arg.name.to_owned(), arg_schema(arg))).collect();
            let required: Vec<&str> = spec.args.iter().filter(|arg| arg.required).map(|arg| arg.name).collect();
            json!({
                "type": "object",
                "title": spec.name,
                "description": format!("{}. {}", spec.menu.map_or(spec.name, |menu| menu.label), spec.summary),
                "properties": {
                    "directive": { "const": spec.name },
                    "args": { "type": "object", "properties": properties, "required": required, "additionalProperties": false },
                    "body": { "type": "string", "description": format!("The block's inner text, exactly as the syntax describes: {}", spec.syntax) },
                },
                "required": ["directive", "args", "body"],
                "additionalProperties": false,
            })
        })
        .collect();
    json!({ "oneOf": cases })
}

/// The entry for `name`, written out for the assistant: what it is for, how it is written, its arguments, what it needs for
/// access and a working example. `None` for a name the registry does not have, which the caller says plainly.
pub fn describe(name: &str) -> Option<String> {
    let spec = find(name)?;
    Some(describe_spec(spec))
}

fn describe_spec(spec: &DirectiveSpec) -> String {
    let mut text = format!(
        "`:::{}`{} — {}\nUse it for: {}\nSyntax: {}\n",
        spec.name,
        called(spec),
        spec.summary,
        spec.when_to_use,
        spec.syntax
    );
    if !spec.args.is_empty() {
        let args: Vec<String> = spec
            .args
            .iter()
            .map(|arg| {
                let kind = match arg.kind {
                    ArgKind::Word => "a word".to_owned(),
                    ArgKind::Number => "a number".to_owned(),
                    ArgKind::Quoted => "a quoted string".to_owned(),
                    ArgKind::Text => "words".to_owned(),
                    ArgKind::Choice(options) => format!("one of {}", options.join(", ")),
                    ArgKind::Flag(word) => format!("the word `{word}`"),
                };
                format!(
                    "{} ({}{})",
                    arg.name,
                    kind,
                    if arg.required { ", required" } else { "" }
                )
            })
            .collect();
        text.push_str(&format!("Arguments, in order: {}\n", args.join("; ")));
    }
    if !spec.children.is_empty() {
        text.push_str(&format!(
            "Children: {}\n",
            spec.children
                .iter()
                .map(|child| format!("`:::{child}`"))
                .collect::<Vec<_>>()
                .join(", ")
        ));
    }
    if !spec.a11y.is_empty() {
        text.push_str(&format!("Accessibility: {}\n", spec.a11y));
    }
    text.push_str(&format!("Example:\n{}\n", spec.example));
    text
}

/// The Markdown for a block proposed as `{directive, args, body}`. Arguments are written in the order the entry lists
/// them; one the entry does not have, a missing required one or a value outside a choice is an error, so a model's answer
/// either becomes a valid opening line or is refused with the reason.
pub fn block_markdown(name: &str, args: &Map<String, Value>, body: &str) -> Result<String, String> {
    let spec = find(name)
        .filter(|spec| spec.scope == Scope::Content)
        .ok_or_else(|| format!("`:::{name}` is not a directive this site has"))?;
    if let Some(unknown) = args
        .keys()
        .find(|key| !spec.args.iter().any(|arg| arg.name == key.as_str()))
    {
        return Err(format!(
            "`:::{}` takes no argument called `{unknown}`",
            spec.name
        ));
    }
    let mut opening = format!(":::{}", spec.name);
    for arg in spec.args {
        let value = args.get(arg.name).filter(|value| !value.is_null());
        let Some(value) = value else {
            if arg.required {
                return Err(format!(
                    "`:::{}` needs the argument `{}`",
                    spec.name, arg.name
                ));
            }
            continue;
        };
        let written = match (arg.kind, value) {
            (ArgKind::Word, Value::String(word))
                if !word.contains(char::is_whitespace) && !word.is_empty() =>
            {
                word.clone()
            }
            (ArgKind::Quoted, Value::String(text)) => {
                format!("\"{}\"", text.replace('"', "'").replace('\n', " "))
            }
            (ArgKind::Text, Value::String(text)) if !text.trim().is_empty() => {
                text.replace('\n', " ").trim().to_owned()
            }
            (ArgKind::Number, Value::Number(number)) if number.is_u64() => number.to_string(),
            (ArgKind::Choice(options), Value::String(word)) if options.contains(&word.as_str()) => {
                word.clone()
            }
            (ArgKind::Flag(word), Value::Bool(on)) => {
                if *on {
                    word.to_owned()
                } else {
                    continue;
                }
            }
            _ => {
                return Err(format!(
                    "`{}` is not a valid value for `{}` on `:::{}`",
                    value, arg.name, spec.name
                ));
            }
        };
        opening.push(' ');
        opening.push_str(&written);
    }
    let closed = |inside: &str| {
        let markdown = format!("{opening}\n{}\n:::", inside.trim_matches('\n'));
        let (_, problems) = directive::parse(&markdown);
        problems.is_empty().then_some(markdown)
    };
    // A model writes the block's own lines too, although it is asked for the inside alone.
    let whole = body
        .trim()
        .strip_suffix(":::")
        .and_then(|inside| inside.split_once('\n'))
        .filter(|(first, _)| {
            first
                .strip_prefix(":::")
                .and_then(|rest| rest.split_whitespace().next())
                == Some(spec.name)
        });
    let body = whole.map_or(body, |(_, inside)| inside);
    closed(body)
        .or_else(|| closed(body.trim().strip_suffix(":::")?))
        .ok_or_else(|| {
            format!(
                "`body` is only what goes inside the block: the site writes the line that opens `:::{}` and the `:::` that \
                 closes it. A `:::` inside `body` only opens or closes a smaller block in it",
                spec.name
            )
        })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalogue::ToldBy;
    use crate::{MarkdownRenderer, NoLinkTargets, Renderer};

    fn generated_path() -> std::path::PathBuf {
        std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../../frontend/lib/editor/directives.generated.json")
    }

    #[test]
    fn the_editors_manifest_is_the_registry() {
        let json = serde_json::to_string_pretty(&manifest()).unwrap() + "\n";
        let path = generated_path();
        if std::env::var_os("UPDATE_GENERATED").is_some() {
            std::fs::write(&path, &json).unwrap();
        }
        assert_eq!(
            std::fs::read_to_string(&path).unwrap_or_default(),
            json,
            "frontend/lib/editor/directives.generated.json is stale: run `UPDATE_GENERATED=1 cargo test -p genuine-render catalogue`"
        );
    }

    /// Everything a writer can type for a directive: its names, its arguments and the choices each takes.
    fn forms() -> std::collections::BTreeSet<String> {
        let mut forms = std::collections::BTreeSet::new();
        for spec in DIRECTIVES {
            for name in std::iter::once(&spec.name).chain(spec.aliases) {
                forms.insert(format!(":::{name}"));
                for arg in spec.args {
                    let form = format!(":::{name} {}", arg.name);
                    if let ArgKind::Choice(options) = arg.kind {
                        forms.extend(options.iter().map(|option| format!("{form}={option}")));
                    }
                    forms.insert(form);
                }
            }
        }
        forms
    }

    #[test]
    fn a_body_written_with_its_own_opening_and_closing_lines_is_still_one_block() {
        let args = serde_json::json!({ "title": "Reach" });
        let written = |body: &str| block_markdown("chart", args.as_object().unwrap(), body);
        let rows = "Level | Ticks\nLevel 0 | 7";
        let alone = written(rows).unwrap();

        assert_eq!(written(&format!("{rows}\n:::")).unwrap(), alone);
        assert_eq!(
            written(&format!(":::chart \"Reach\"\n{rows}\n:::\n")).unwrap(),
            alone
        );
        let refused = written(&format!("{rows}\n:::@about a chart")).unwrap_err();
        assert!(refused.contains("only what goes inside"), "{refused}");
    }

    #[test]
    fn a_form_a_document_may_hold_is_never_dropped_without_a_repair() {
        let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("tests/fixtures/forms_in_documents.txt");
        let kept = std::fs::read_to_string(&path).unwrap_or_default();
        let kept: std::collections::BTreeSet<String> = kept.lines().map(str::to_owned).collect();
        let now = forms();
        let dropped: Vec<&String> = kept.difference(&now).collect();
        assert!(
            dropped.is_empty(),
            "posts written before may still hold {dropped:?}. Keep reading each, or rewrite it where it is stored and test \
             that with a post that has it; only then take its line out of tests/fixtures/forms_in_documents.txt"
        );
        if std::env::var_os("UPDATE_GENERATED").is_some() {
            let lines: String = now.iter().map(|form| format!("{form}\n")).collect();
            std::fs::write(&path, lines).unwrap();
        } else {
            assert!(
                kept == now,
                "a new form is not written down: run `UPDATE_GENERATED=1 cargo test -p genuine-render catalogue`"
            );
        }
    }

    #[test]
    fn every_content_directive_has_a_schema_case_with_its_own_arguments() {
        let schema = block_schema();
        let cases = schema["oneOf"].as_array().unwrap();
        let content = DIRECTIVES
            .iter()
            .filter(|spec| spec.scope == Scope::Content)
            .count();
        assert_eq!(cases.len(), content);
        let callout = cases
            .iter()
            .find(|case| case["title"] == "callout")
            .unwrap();
        assert_eq!(
            callout["properties"]["args"]["properties"]["tone"]["enum"][2],
            "tip"
        );
        assert_eq!(callout["properties"]["args"]["additionalProperties"], false);
        let accordion = cases
            .iter()
            .find(|case| case["title"] == "accordion")
            .unwrap();
        assert_eq!(
            accordion["properties"]["args"]["required"],
            json!(["phase", "title"])
        );
    }

    #[test]
    fn a_valid_proposal_becomes_a_block_the_renderer_accepts() {
        let args = json!({ "tone": "tip", "title": "Cache \"warm\"" });
        let markdown =
            block_markdown("callout", args.as_object().unwrap(), "Warm it first.").unwrap();
        assert_eq!(
            markdown,
            ":::callout tip \"Cache 'warm'\"\nWarm it first.\n:::"
        );
        assert!(
            MarkdownRenderer::new()
                .render(&markdown, &NoLinkTargets)
                .diagnostics
                .is_empty()
        );
        let accordion = json!({ "phase": 2, "title": "Build", "open": true });
        assert_eq!(
            block_markdown(
                "accordion",
                accordion.as_object().unwrap(),
                ":::decision Pick\nWhy.\n:::"
            )
            .unwrap(),
            ":::accordion 2 \"Build\" open\n:::decision Pick\nWhy.\n:::\n:::"
        );
    }

    #[test]
    fn an_invented_argument_a_bad_choice_or_a_missing_required_one_is_refused_with_the_reason() {
        let err = |name: &str, args: Value, body: &str| {
            block_markdown(name, args.as_object().unwrap(), body).unwrap_err()
        };
        assert!(err("callout", json!({ "tone": "purple" }), "x").contains("not a valid value"));
        assert!(err("callout", json!({ "colour": "red" }), "x").contains("takes no argument"));
        assert!(err("aside", json!({ "emoji": "🦀" }), "x").contains("needs the argument `name`"));
        assert!(err("eyebrow", json!({}), "x").contains("not a directive this site has"));
        assert!(err("callout", json!({}), "x\n:::\n:::").contains("only what goes inside"));
    }

    #[test]
    fn describe_names_arguments_children_and_an_example_and_is_silent_on_an_unknown_name() {
        let text = describe("tabs").unwrap();
        assert!(
            text.contains("Children: `:::tab`, `:::concept`") && text.contains("Example:\n:::tabs")
        );
        assert!(
            describe("accordion")
                .unwrap()
                .contains("phase (a number, required)")
        );
        assert!(describe("nope").is_none());
    }

    #[test]
    fn every_directive_with_a_figure_or_motion_says_what_it_needs() {
        for spec in DIRECTIVES {
            if spec.told_by != ToldBy::Words {
                assert!(!spec.a11y.is_empty(), "{} needs an a11y note", spec.name);
            }
            assert!(spec.since >= 1);
        }
    }

    /// The arguments of an opening line, by name, as a model would give them to `block_markdown`.
    fn named(spec: &DirectiveSpec, line: &str) -> Map<String, Value> {
        let args = directive::Args::parse(line, 1, &mut Vec::new());
        let mut at = 0;
        let mut out = Map::new();
        for arg in spec.args {
            let value = match arg.kind {
                ArgKind::Quoted => args.quoted(at).map(|text| json!(text)),
                ArgKind::Word => args.word(at).map(|word| json!(word)),
                ArgKind::Number => args
                    .word(at)
                    .and_then(|word| word.parse::<u64>().ok())
                    .map(|n| json!(n)),
                ArgKind::Choice(options) => args
                    .word(at)
                    .filter(|word| options.contains(word))
                    .map(|word| json!(word)),
                ArgKind::Flag(flag) => args
                    .word(at)
                    .filter(|word| *word == flag)
                    .map(|_| json!(true)),
                ArgKind::Text => (at < args.len()).then(|| json!(args.rest(at))),
            };
            if let Some(value) = value {
                out.insert(arg.name.to_owned(), value);
                at += if matches!(arg.kind, ArgKind::Text) {
                    args.len() - at
                } else {
                    1
                };
            }
        }
        assert_eq!(
            at,
            args.len(),
            "`:::{}` has words on its opening line that no argument can write: {line}",
            spec.name
        );
        out
    }

    #[test]
    fn every_content_block_can_be_written_from_data_the_way_its_example_is() {
        for case in crate::catalogue::eval_cases() {
            let spec = find(case.directive).expect("a case names a directive");
            let (first, rest) = case
                .recorded
                .split_once('\n')
                .expect("an opening line and more");
            let line = first
                .trim_start_matches(':')
                .strip_prefix(spec.name)
                .expect("opens itself")
                .trim();
            let body = rest
                .strip_suffix(":::")
                .expect("closed")
                .trim_end_matches('\n');

            let written = block_markdown(spec.name, &named(spec, line), body)
                .expect("the arguments are accepted");

            assert_eq!(
                crate::catalogue::judge(spec.name, &written),
                Vec::<String>::new(),
                "{written}"
            );
            assert_eq!(
                crate::html::MarkdownRenderer::new()
                    .render(&written, &crate::types::NoLinkTargets)
                    .html,
                crate::html::MarkdownRenderer::new()
                    .render(case.recorded, &crate::types::NoLinkTargets)
                    .html,
                "{written}"
            );
        }
    }
}
