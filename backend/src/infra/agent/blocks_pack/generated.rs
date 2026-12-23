//! The operations that add something the server writes: a directive block from its arguments as data
//! (`render::catalogue`), a runnable demo's fences, a diagram from nodes and edges (`render::diagram`) and a stepped
//! animation of a diagram
//! (`render::svg::choreo`). The model never types a coordinate or an opening line, so these cannot be malformed
//! (docs/AGENT-PLAN.md §34 W9, W14, W15).

use std::borrow::Cow;

use agent_ports::ToolError;
use render::diagram::{self, Severity, StepSpec};
use render::svg::choreo;
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::{Map, Value, json};

use super::super::docs_pack::invalid;
use super::refusal;
use crate::domain::block_ops::{self, Edit};

/// A change and what the model should be told about it.
pub(super) type Proposed = (Edit, Vec<String>);

fn parse<T: DeserializeOwned>(args: &Value) -> Result<T, ToolError> {
    T::deserialize(args).map_err(|error| invalid(error.to_string()))
}

#[derive(Deserialize)]
struct BlockArgs {
    after: String,
    directive: String,
    #[serde(default)]
    args: Map<String, Value>,
    body: String,
}

/// A directive block after the block that holds `after`.
pub(super) fn block(body: &str, args: &Value) -> Result<Proposed, ToolError> {
    let args: BlockArgs = parse(args)?;
    let block = render::catalogue::block_markdown(&args.directive, &args.args, &args.body)
        .map_err(invalid)?;
    let edit = block_ops::insert_after(body, &args.after, &block).map_err(refusal)?;
    Ok((edit, Vec::new()))
}

/// The languages the sandbox runs, as a fence names them.
const DEMO_LANGUAGES: [&str; 5] = ["rust", "python", "javascript", "go", "shell"];

#[derive(Deserialize)]
struct DemoArgs {
    after: String,
    language: String,
    code: String,
    #[serde(default)]
    output: String,
}

/// A fence long enough to hold `content`, whatever backticks it has.
fn fenced(info: &str, content: &str) -> String {
    let longest = content
        .lines()
        .map(|line| line.trim_start().chars().take_while(|c| *c == '`').count())
        .max()
        .unwrap_or(0);
    let fence = "`".repeat(longest.saturating_add(1).max(3));
    format!("{fence}{info}\n{}\n{fence}", content.trim_end())
}

/// A `run="true"` fence after the block that holds `after`, followed by what it prints when that is given. Whether it
/// runs and prints that is the preflight's check, not this function's.
pub(super) fn demo(body: &str, args: &Value) -> Result<Proposed, ToolError> {
    let args: DemoArgs = parse(args)?;
    if !DEMO_LANGUAGES.contains(&args.language.as_str()) {
        return Err(invalid(format!(
            "`language` is one of {}",
            DEMO_LANGUAGES.join(", ")
        )));
    }
    if args.code.trim().is_empty() {
        return Err(invalid("`code` is empty"));
    }
    let mut block = fenced(&format!("{} run=\"true\"", args.language), &args.code);
    if !args.output.trim().is_empty() {
        block.push_str("\n\n");
        block.push_str(&fenced("output", &args.output));
    }
    let edit = block_ops::insert_after(body, &args.after, &block).map_err(refusal)?;
    Ok((edit, Vec::new()))
}

#[derive(Deserialize)]
struct DiagramArgs {
    after: String,
    #[serde(default)]
    caption: String,
    #[serde(flatten)]
    spec: diagram::Spec,
}

/// A `:::flow` of the nodes and edges, after the block that holds `after`. It is drawn once here to find what is wrong with it.
pub(super) fn drawing(body: &str, args: &Value) -> Result<Proposed, ToolError> {
    let mut args: DiagramArgs = parse(args)?;
    if !args.caption.trim().is_empty() {
        args.spec.title = Some(args.caption);
    }
    // The caption is the drawing's text alternative, so a drawing is never added without one.
    if args
        .spec
        .title
        .as_deref()
        .is_none_or(|title| title.trim().is_empty())
    {
        return Err(invalid(
            "give the diagram a `caption` that says what it shows, for a reader who cannot see it",
        ));
    }
    let compiled = diagram::compile(&args.spec).map_err(|error| invalid(error.to_string()))?;
    let (errors, warnings): (Vec<_>, Vec<_>) = compiled
        .problems
        .into_iter()
        .partition(|problem| problem.severity == Severity::Error);
    if !errors.is_empty() {
        let messages: Vec<String> = errors.into_iter().map(|problem| problem.message).collect();
        return Err(invalid(messages.join("; ")));
    }
    let block = diagram::recipe::block(&args.spec);
    let edit = block_ops::insert_after(body, &args.after, &block).map_err(refusal)?;
    Ok((
        edit,
        warnings
            .into_iter()
            .map(|problem| problem.message)
            .collect(),
    ))
}

#[derive(Deserialize)]
struct ChangeArgs {
    quote: String,
    edits: Vec<diagram::edit::Edit>,
}

/// The `:::flow` that holds `quote` with `edits` made in it. All of them or none: half an answer can say something the whole did not.
pub(super) fn changed_drawing(body: &str, args: &Value) -> Result<Proposed, ToolError> {
    let args: ChangeArgs = parse(args)?;
    let (_, _, held) = block_ops::block_with(body, &args.quote).map_err(refusal)?;
    if !held.trim_start().starts_with(":::flow") {
        return Err(invalid(
            "the block at `quote` is not a `:::flow`. Change the source of any other figure with docs.replace_text",
        ));
    }
    let before =
        diagram::recipe::from_markdown(held).map_err(|problems| invalid(problems.join("; ")))?;
    let (after, outcomes) = diagram::edit::apply(&before, &args.edits);
    let refused: Vec<String> = outcomes
        .into_iter()
        .filter_map(|outcome| match outcome {
            diagram::edit::Outcome::Refused(reason) => Some(reason),
            diagram::edit::Outcome::Done(_) => None,
        })
        .collect();
    if !refused.is_empty() {
        return Err(invalid(refused.join("; ")));
    }
    let known: Vec<String> = messages(&diagram::compile(&before)).collect();
    let compiled = diagram::compile(&after);
    let new: Vec<String> = messages(&compiled)
        .filter(|message| !known.contains(message))
        .collect();
    compiled.map_err(|error| invalid(error.to_string()))?;
    let edit = Edit {
        quote: held.to_owned(),
        replacement: diagram::recipe::block(&after),
    };
    Ok((edit, new))
}

fn messages(
    compiled: &Result<diagram::Compiled, diagram::SpecError>,
) -> impl Iterator<Item = String> {
    compiled
        .iter()
        .flat_map(|drawn| &drawn.problems)
        .map(|problem| problem.message.clone())
}

#[derive(Deserialize)]
struct AnimationArgs {
    quote: String,
    #[serde(flatten)]
    spec: choreo::Spec,
}

/// The drawing that holds `quote`, told in steps. A `:::flow` whose steps only light its parts keeps its recipe and gets `@step`
/// lines, so it stays a short list the owner can change; anything else becomes a `:::diagram-sequence`.
pub(super) fn animation(body: &str, args: &Value) -> Result<Proposed, ToolError> {
    let args: AnimationArgs = parse(args)?;
    let (_, _, held) = block_ops::block_with(body, &args.quote).map_err(refusal)?;
    if held.trim_start().starts_with(":::flow") && only_lights(&args.spec) {
        let edit = Edit {
            quote: held.to_owned(),
            replacement: told_in_steps(held, &args.spec)?,
        };
        return Ok((edit, Vec::new()));
    }
    let svg = drawn_svg(held)?;
    let compiled =
        choreo::compile(&svg, &args.spec).map_err(|error| invalid(error.problems.join("; ")))?;
    let edit = Edit {
        quote: held.to_owned(),
        replacement: compiled.block,
    };
    Ok((edit, compiled.warnings))
}

fn only_lights(spec: &choreo::Spec) -> bool {
    spec.steps
        .iter()
        .all(|step| matches!(step.action, choreo::Action::Show | choreo::Action::Dim))
}

/// The `:::flow` in `block` with one `@step` for each step; a step that starts with the one before joins it.
fn told_in_steps(block: &str, steps: &choreo::Spec) -> Result<String, ToolError> {
    let mut spec =
        diagram::recipe::from_markdown(block).map_err(|problems| invalid(problems.join("; ")))?;
    let mut told: Vec<StepSpec> = Vec::new();
    for step in &steps.steps {
        // What is dimmed is what the step does not light.
        let lights = step.action == choreo::Action::Show;
        let parts = step
            .targets
            .iter()
            .filter(|_| lights)
            .map(|target| {
                diagram::part_drawn_as(&spec, target)
                    .ok_or_else(|| invalid(format!("`{target}` is not in the drawing")))
            })
            .collect::<Result<Vec<_>, _>>()?;
        let text = step.caption.clone().unwrap_or_default();
        match told.last_mut().filter(|_| step.with_previous || !lights) {
            Some(before) => {
                before.parts.extend(parts);
                if before.text.is_empty() {
                    before.text = text;
                }
            }
            None => told.push(StepSpec { parts, text }),
        }
    }
    spec.steps = told;
    diagram::compile(&spec).map_err(|error| invalid(error.to_string()))?;
    Ok(diagram::recipe::block(&spec))
}

/// The picture a `:::flow` or a `:::diagram` shows.
fn drawn_svg(block: &str) -> Result<Cow<'_, str>, ToolError> {
    let not_a_drawing =
        || invalid("the block at `quote` is not a `:::flow` or a `:::diagram` with a drawing");
    match block.split_whitespace().next() {
        Some(":::flow") => {
            let spec = diagram::recipe::from_markdown(block)
                .map_err(|problems| invalid(problems.join("; ")))?;
            let compiled = diagram::compile(&spec).map_err(|error| invalid(error.to_string()))?;
            Ok(Cow::Owned(compiled.svg))
        }
        Some(":::diagram") => {
            let start = block.find("<svg").ok_or_else(not_a_drawing)?;
            let end = block.rfind("</svg>").ok_or_else(not_a_drawing)? + "</svg>".len();
            block
                .get(start..end)
                .map(Cow::Borrowed)
                .ok_or_else(not_a_drawing)
        }
        _ => Err(not_a_drawing()),
    }
}

/// The tools' argument schemas, beside the types that read them.
pub(super) fn block_properties(slug: &Value, after: &Value) -> Value {
    let block = render::catalogue::block_schema();
    let names: Vec<&Value> = block["oneOf"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|case| &case["properties"]["directive"]["const"])
        .collect();
    json!({
        "slug": slug, "after": after,
        "directive": { "type": "string", "enum": names },
        "args": { "type": "object", "description": "The directive's arguments by name, such as {\"tone\": \"warn\", \"title\": \"Heads up\"}; editor.describe_directive lists them" },
        "body": { "type": "string", "description": "The block's inner text, as editor.describe_directive shows it" }
    })
}

pub(super) fn demo_properties(slug: &Value, after: &Value) -> Value {
    json!({
        "slug": slug, "after": after,
        "language": { "type": "string", "enum": DEMO_LANGUAGES },
        "code": { "type": "string", "description": "The whole program; only the standard library, no network" },
        "output": { "type": "string", "description": "Exactly what it prints; leave out only when the code asserts what it should do" }
    })
}

pub(super) fn diagram_properties(slug: &Value, after: &Value) -> Value {
    json!({
        "slug": slug, "after": after,
        "caption": { "type": "string", "description": "What the drawing shows; it stands under it and is read to a reader who cannot see it" },
        "desc": { "type": "string", "description": "What it shows, in a sentence, for a screen reader" },
        "direction": { "type": "string", "enum": ["right", "down"], "description": "Leave out unless it must run top to bottom: a phone gets its own layout" },
        "nodes": { "type": "array", "items": { "type": "object", "properties": {
            "id": { "type": "string", "description": "A short lowercase id, such as `api`" },
            "label": { "type": "string" },
            "tone": { "type": "string", "enum": TONES }
        }, "required": ["id", "label"] } },
        "edges": { "type": "array", "items": { "type": "object", "properties": {
            "from": { "type": "string" }, "to": { "type": "string" }, "label": { "type": "string" }, "dashed": { "type": "boolean" }
        }, "required": ["from", "to"] } },
        "groups": { "type": "array", "description": "Boxes drawn round others that live together: the same machine, database or service. Up to 6, and a node is in one at most", "items": { "type": "object", "properties": {
            "name": { "type": "string" }, "around": { "type": "array", "items": { "type": "string" }, "description": "Node ids" }
        }, "required": ["name", "around"] } },
        "steps": steps_property("Makes it an animation the reader plays or steps through: give these whenever the drawing shows something happening in an order. Up to 12, in order"),
        "follow": { "type": "boolean", "description": "True when the steps are the explanation itself: they become paragraphs, and the drawing stays in view and lights the part being read. Left out, the reader plays them" }
    })
}

pub(super) fn changes_properties(slug: &Value, quote: &Value) -> Value {
    json!({
        "slug": slug, "quote": quote,
        "edits": { "type": "array", "description": "The smallest changes that make it. `add` {id, label, tone}, `rename` {id, label}, `colour` {id, tone}, `remove` {id}, `connect` {from, to, label, dashed}, `disconnect` {from, to}, `relabel` {from, to, label}, `box` {name, around}: a box round others that live together, `unbox` {name}, `about` {text}: what it shows in words, `direction` {direction}, `steps` {steps}: replaces them all, `follow` {on}: whether the drawing stays in view while its steps are read as text, or has a Play button. Ids are the ones in the drawing's own lines", "items": { "type": "object", "properties": {
            "do": { "type": "string", "enum": ["add", "rename", "colour", "remove", "connect", "disconnect", "relabel", "box", "unbox", "about", "direction", "steps", "follow"] },
            "id": { "type": "string" }, "label": { "type": "string" },
            "tone": { "type": "string", "enum": TONES },
            "from": { "type": "string" }, "to": { "type": "string" }, "dashed": { "type": "boolean", "description": "For what happens only sometimes" },
            "name": { "type": "string" }, "around": { "type": "array", "items": { "type": "string" } },
            "text": { "type": "string" }, "direction": { "type": "string", "enum": ["right", "down"] },
            "steps": steps_property("The order it is told in, up to 12"),
            "on": { "type": "boolean" }
        }, "required": ["do"] } }
    })
}

/// The colours of a box, by what they say.
const TONES: [&str; 7] = ["acc", "fnc", "vio", "grn", "warn", "bad", "dim"];

fn steps_property(description: &str) -> Value {
    json!({ "type": "array", "description": description, "items": { "type": "object", "properties": {
        "parts": { "type": "array", "items": { "type": "string" }, "description": "What lights up: boxes by id (`queue`) and arrows by their ends (`api -> queue`)" },
        "text": { "type": "string", "description": "What happens now: one sentence of up to 160 characters, or two to three of up to 400 in a drawing that follows its text" }
    }, "required": ["parts", "text"] } })
}

pub(super) fn animation_properties(slug: &Value, quote: &Value) -> Value {
    json!({
        "slug": slug, "quote": quote,
        "steps": { "type": "array", "items": { "type": "object", "properties": {
            "do": { "type": "string", "enum": ["show", "hide", "dim", "move"] },
            "targets": { "type": "array", "items": { "type": "string" }, "description": "Ids in the drawing: `node-api`, `edge-api-db`" },
            "caption": { "type": "string", "description": "What happens at this step" },
            "dx": { "type": "number" }, "dy": { "type": "number" },
            "with_previous": { "type": "boolean" },
            "speed": { "type": "string", "enum": ["fast", "base", "slow"] }
        }, "required": ["do", "targets"] } }
    })
}
