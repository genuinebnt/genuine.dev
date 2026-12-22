//! The registry as the outside world reads it (docs/AGENT-PLAN.md §34.0, §34.0.1): a JSON manifest for the editor, one
//! `propose_block` schema with an entry per directive, `describe` for the assistant's `describe_directive`, and the one
//! function that turns a schema-valid proposal into directive Markdown. Everything is derived from `DIRECTIVES`, so a new
//! entry reaches the slash menu, the model's schema and the fallbacks with nothing else edited.

use serde::Serialize;
use serde_json::{Map, Value, json};

use super::{ArgKind, ArgSpec, DIRECTIVES, DirectiveSpec, Fallback, Menu, Scope, ai_actions, find};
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
        ArgKind::Word | ArgKind::Quoted => json!({ "type": "string" }),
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
                "description": spec.summary,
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
        "`:::{}` — {}\nUse it for: {}\nSyntax: {}\n",
        spec.name, spec.summary, spec.when_to_use, spec.syntax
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
    let markdown = format!("{opening}\n{}\n:::", body.trim_matches('\n'));
    let (_, problems) = directive::parse(&markdown);
    match problems.first() {
        Some(problem) => Err(format!(
            "the block does not close properly: {}",
            problem.message
        )),
        None => Ok(markdown),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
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
        assert!(err("callout", json!({}), "x\n:::\n:::").contains("does not close"));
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
            if matches!(spec.name, "diagram" | "diagram-sequence" | "safe-svg") {
                assert!(!spec.a11y.is_empty(), "{} needs an a11y note", spec.name);
            }
            assert!(spec.since >= 1);
        }
    }
}
