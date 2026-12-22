//! The three operations that add something the server writes: a directive block from its arguments as data
//! (`render::catalogue`), a diagram from nodes and edges (`render::diagram`) and a stepped animation of a diagram
//! (`render::svg::choreo`). The model never types a coordinate or an opening line, so these cannot be malformed
//! (docs/AGENT-PLAN.md §34 W9, W14, W15).

use agent_ports::ToolError;
use render::diagram::{self, Severity};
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

#[derive(Deserialize)]
struct DiagramArgs {
    after: String,
    #[serde(default)]
    caption: String,
    #[serde(flatten)]
    spec: diagram::Spec,
}

/// A `:::diagram` drawn from the nodes and edges, after the block that holds `after`.
pub(super) fn drawing(body: &str, args: &Value) -> Result<Proposed, ToolError> {
    let mut args: DiagramArgs = parse(args)?;
    // The title is the drawing's text alternative, so a drawing is never added without one.
    if args
        .spec
        .title
        .as_deref()
        .is_none_or(|title| title.trim().is_empty())
    {
        if args.caption.trim().is_empty() {
            return Err(invalid(
                "give the diagram a `title` that says what it shows, for a reader who cannot see it",
            ));
        }
        args.spec.title = Some(args.caption.trim().to_owned());
    }
    let compiled = diagram::compile(&args.spec).map_err(|error| invalid(error.to_string()))?;
    let (errors, warnings): (Vec<_>, Vec<_>) = compiled
        .problems
        .iter()
        .cloned()
        .partition(|problem| problem.severity == Severity::Error);
    if !errors.is_empty() {
        let messages: Vec<String> = errors.into_iter().map(|problem| problem.message).collect();
        return Err(invalid(messages.join("; ")));
    }
    let block = diagram::block(&compiled, &args.caption);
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
struct AnimationArgs {
    quote: String,
    #[serde(flatten)]
    spec: choreo::Spec,
}

/// The `:::diagram` that holds `quote`, replaced by the `:::diagram-sequence` of its steps.
pub(super) fn animation(body: &str, args: &Value) -> Result<Proposed, ToolError> {
    let args: AnimationArgs = parse(args)?;
    let (_, _, held) = block_ops::block_with(body, &args.quote).map_err(refusal)?;
    let not_a_diagram = || invalid("the block at `quote` is not a `:::diagram` with a drawing");
    if held
        .lines()
        .next()
        .is_none_or(|line| line.split_whitespace().next() != Some(":::diagram"))
    {
        return Err(not_a_diagram());
    }
    let start = held.find("<svg").ok_or_else(not_a_diagram)?;
    let end = held.rfind("</svg>").ok_or_else(not_a_diagram)? + "</svg>".len();
    let svg = held.get(start..end).ok_or_else(not_a_diagram)?;
    let compiled =
        choreo::compile(svg, &args.spec).map_err(|error| invalid(error.problems.join("; ")))?;
    let edit = Edit {
        quote: held.to_owned(),
        replacement: compiled.block,
    };
    Ok((edit, compiled.warnings))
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

pub(super) fn diagram_properties(slug: &Value, after: &Value) -> Value {
    json!({
        "slug": slug, "after": after,
        "caption": { "type": "string", "description": "The figure's caption" },
        "title": { "type": "string", "description": "What the drawing is, for a screen reader" },
        "desc": { "type": "string", "description": "What it shows, in a sentence, for a screen reader" },
        "direction": { "type": "string", "enum": ["right", "down"], "description": "`down` fits a narrow column better" },
        "nodes": { "type": "array", "items": { "type": "object", "properties": {
            "id": { "type": "string", "description": "A short lowercase id, such as `api`" },
            "label": { "type": "string" },
            "tone": { "type": "string", "enum": ["acc", "fnc", "vio", "grn", "warn", "bad", "dim"] }
        }, "required": ["id", "label"] } },
        "edges": { "type": "array", "items": { "type": "object", "properties": {
            "from": { "type": "string" }, "to": { "type": "string" }, "label": { "type": "string" }, "dashed": { "type": "boolean" }
        }, "required": ["from", "to"] } }
    })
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
