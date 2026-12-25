//! The operations that add something the server writes: a directive block from its arguments as data
//! (`render::catalogue`), a runnable demo's fences, a diagram from nodes and edges (`render::diagram`) and a stepped
//! animation of a diagram
//! (`render::svg::choreo`). The model never types a coordinate or an opening line, so these cannot be malformed
//! (docs/AGENT-PLAN.md §34 W9, W14, W15).

use std::borrow::Cow;
use std::collections::{BTreeSet, HashMap};

use agent_ports::ToolError;
use render::diagram::stepped::{self, SteppedSpec};
use render::diagram::{self, Problem, Severity, StepSpec};
use render::svg::choreo;
use serde::Deserialize;
use serde::de::DeserializeOwned;
use serde_json::{Map, Value, json};

use super::super::docs_pack::invalid;
use super::refusal;
use crate::app::writing;
use crate::domain::block_ops::{self, Edit};

/// A change and what the model should be told about it.
pub(super) type Proposed = (Edit, Vec<String>);

fn parse<T: DeserializeOwned>(args: &Value) -> Result<T, ToolError> {
    T::deserialize(args).map_err(|error| invalid(error.to_string()))
}

/// Where a new block goes.
#[derive(Deserialize)]
struct Place {
    after: String,
    /// It takes the place of the block that holds `after`, whose words it says again.
    #[serde(default)]
    in_place: bool,
}

impl Place {
    fn put(&self, body: &str, block: &str) -> Result<Edit, ToolError> {
        if !self.in_place {
            return block_ops::insert_after(body, &self.after, block).map_err(refusal);
        }
        let (_, span, held) = block_ops::block_with(body, &self.after).map_err(refusal)?;
        if held.starts_with('#') {
            return Err(invalid(
                "`after` quotes a heading, and `in_place` would take it out: quote the text under it that the new block says again",
            ));
        }
        // A program that is to take the place of another: the words quoted are the ones that introduce it.
        if holds_a_program(block)
            && !holds_a_program(held)
            && holds_a_program(body[span.end..].trim_start())
        {
            return Err(invalid(
                "`after` quotes the words above a program, and `in_place` would take those out and leave the old program there: quote \
                 a line from inside the program as `after`",
            ));
        }
        Ok(Edit {
            quote: held.to_owned(),
            replacement: block.to_owned(),
        })
    }
}

fn holds_a_program(block: &str) -> bool {
    block.starts_with("```") || block.starts_with(":::codebase")
}

#[derive(Deserialize)]
struct BlockArgs {
    #[serde(flatten)]
    place: Place,
    directive: String,
    #[serde(default)]
    args: Map<String, Value>,
    body: String,
}

/// Named beside the directives, so that code to read is put in the same way as any other block.
pub(in crate::infra::agent) const CODE: &str = "code";
/// What a caller is told about it, as the registry tells about a directive.
pub(in crate::infra::agent) const CODE_ENTRY: &str = "A code block to read: a query, a table definition, a command, a function. `args` is {\"language\": \"sql\"}, `body` is the code alone, without a fence. For code readers can press Run on use docs.insert_demo; for a walk through several parts, the `codebase` directive.";

/// A code fence from its language and lines, whether or not `body` came with a fence of its own.
fn code(args: &Map<String, Value>, body: &str) -> Result<String, ToolError> {
    let body = body.trim_matches('\n');
    let own_fence = body
        .strip_prefix("```")
        .and_then(|rest| rest.split_once('\n'));
    let language = args
        .get("language")
        .and_then(Value::as_str)
        .or_else(|| own_fence?.0.split_whitespace().next())
        .unwrap_or("");
    let is_a_name = |c: char| c.is_ascii_alphanumeric() || "+#-_".contains(c);
    if language.is_empty() || !language.chars().all(is_a_name) {
        return Err(invalid(
            "`args` for code is {\"language\": \"sql\"}: one word, the language it is written in",
        ));
    }
    let bare = own_fence
        .and_then(|(_, rest)| rest.trim_end().strip_suffix("```"))
        .unwrap_or(body);
    if bare.trim().is_empty() {
        return Err(invalid("`body` is empty: give the code"));
    }
    Ok(fenced(language, bare))
}

/// A directive block, or code, after the block that holds `after`.
pub(super) fn block(body: &str, args: &Value) -> Result<Proposed, ToolError> {
    let args: BlockArgs = parse(args)?;
    if args.directive == CODE {
        let block = code(&args.args, &args.body)?;
        return Ok((args.place.put(body, &block)?, Vec::new()));
    }
    let block = render::catalogue::block_markdown(
        &args.directive,
        &args.args,
        &writing::tidied(&args.body),
    )
    .map_err(invalid)?;
    Ok((args.place.put(body, &block)?, Vec::new()))
}

/// The languages the sandbox runs, as a fence names them.
const DEMO_LANGUAGES: [&str; 5] = ["rust", "python", "javascript", "go", "shell"];

#[derive(Deserialize)]
struct DemoArgs {
    #[serde(flatten)]
    place: Place,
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
    Ok((args.place.put(body, &block)?, Vec::new()))
}

/// With fewer there is nothing to scroll through: the drawing and a paragraph say it better.
const LEAST_FOLLOWED_STEPS: usize = 3;

#[derive(Deserialize)]
struct DiagramArgs {
    #[serde(flatten)]
    place: Place,
    #[serde(default)]
    caption: String,
    #[serde(default)]
    kind: DrawingKind,
    #[serde(flatten)]
    spec: diagram::Spec,
}

/// The block a drawing made from boxes and arrows is kept as.
#[derive(Clone, Copy, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
enum DrawingKind {
    #[default]
    Flow,
    StepByStep,
}

/// How much of a paragraph's own words the steps must hold to be saying it again.
const SAID_AGAIN: f64 = 0.6;
/// A shorter paragraph is a lead-in, whose words turn up in any steps about the same thing.
const LEAST_WORDS_SAID: usize = 12;

/// The words of `text` that carry its meaning, near enough: each once, without the short ones.
fn telling_words(text: &str) -> BTreeSet<String> {
    text.split(|c: char| !c.is_alphanumeric())
        .filter(|word| word.chars().count() >= 4)
        .map(str::to_lowercase)
        .collect()
}

/// The first words of the paragraph of `body` that the steps say again.
fn said_already(body: &str, steps: &[StepSpec]) -> Option<String> {
    let told: Vec<&str> = steps.iter().map(|step| step.text.as_str()).collect();
    let told = telling_words(&told.join(" "));
    block_ops::blocks(body)
        .into_iter()
        .filter_map(|span| body.get(span.start..span.end))
        .filter(|block| !block.starts_with([':', '`', '#']))
        .find(|block| {
            let words = telling_words(block);
            let again = words.intersection(&told).count();
            words.len() >= LEAST_WORDS_SAID && again as f64 >= words.len() as f64 * SAID_AGAIN
        })
        .map(|block| {
            let opening: Vec<&str> = block.split_whitespace().take(8).collect();
            opening.join(" ")
        })
}

/// A step that names boxes and no arrow means the arrows between them too, and one that names an arrow means its ends: a
/// lit box beside a dim arrow, or the other way round, says they have nothing to do with each other.
fn light_what_belongs(spec: &mut diagram::Spec) {
    for step in &mut spec.steps {
        let ends: Vec<String> = step
            .parts
            .iter()
            .filter_map(|part| part.split_once("->"))
            .flat_map(|(from, to)| [from.trim_end_matches('-').trim(), to.trim()])
            .map(str::to_owned)
            .collect();
        if !ends.is_empty() {
            for end in ends {
                if !step.parts.iter().any(|part| part.trim() == end) {
                    step.parts.push(end);
                }
            }
            continue;
        }
        let is_lit = |id: &str| step.parts.iter().any(|part| part.trim() == id);
        let mut between: Vec<String> = spec
            .edges
            .iter()
            .filter(|edge| is_lit(&edge.from) && is_lit(&edge.to))
            .map(|edge| format!("{} -> {}", edge.from, edge.to))
            .collect();
        between.dedup();
        step.parts.extend(between);
    }
}

/// The boxes with what passes between them at each step. Two arrows between the same boxes are what is said the first time and the
/// next time, so each step that names the pair takes the next one.
fn stepped_spec(spec: &diagram::Spec) -> SteppedSpec {
    let mut told: HashMap<(&str, &str), usize> = HashMap::new();
    let steps = spec
        .steps
        .iter()
        .map(|step| {
            let mut arrows = Vec::new();
            let mut boxes = Vec::new();
            for part in &step.parts {
                let Some((from, to)) = part.split_once("->") else {
                    boxes.push(part.trim().to_owned());
                    continue;
                };
                let (from, to) = (from.trim_end_matches('-').trim(), to.trim());
                let same: Vec<_> = spec
                    .edges
                    .iter()
                    .filter(|edge| edge.from == from && edge.to == to)
                    .collect();
                let turn = told.entry((from, to)).or_insert(0);
                arrows.push(same.get(*turn).or(same.last()).map_or_else(
                    || diagram::EdgeSpec {
                        from: from.to_owned(),
                        to: to.to_owned(),
                        label: None,
                        dashed: false,
                    },
                    |&edge| edge.clone(),
                ));
                *turn += 1;
            }
            stepped::StepSpec {
                caption: step.text.clone(),
                arrows,
                boxes,
            }
        })
        .collect();
    SteppedSpec {
        nodes: spec.nodes.clone(),
        steps,
    }
}

/// The block that draws `spec` as a `kind`, with what is wrong with the picture. It is drawn once here to find that out.
fn drawn_as(kind: DrawingKind, spec: &diagram::Spec) -> Result<(String, Vec<Problem>), ToolError> {
    match kind {
        DrawingKind::Flow => {
            let drawn = diagram::compile(spec).map_err(|error| invalid(error.to_string()))?;
            Ok((diagram::recipe::block(spec), drawn.problems))
        }
        DrawingKind::StepByStep => {
            let drawn = stepped::compile(&stepped_spec(spec))
                .map_err(|error| invalid(error.to_string()))?;
            Ok((drawn.block, drawn.problems))
        }
    }
}

/// A block drawn from the nodes and edges, after the block that holds `after`.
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
    if args.spec.follow && args.spec.steps.len() < LEAST_FOLLOWED_STEPS {
        return Err(invalid(format!(
            "a drawing that follows the text is read instead of it, so it needs a step for each thing the text says happens, at least {LEAST_FOLLOWED_STEPS}, \
             with a box or an arrow for each to light. Write them all, or leave `follow` out"
        )));
    }
    if args.spec.follow
        && !args.place.in_place
        && let Some(opening) = said_already(body, &args.spec.steps)
    {
        return Err(invalid(format!(
            "the steps say again what the paragraph starting \"{opening}\" says, and a drawing that follows the text stands in its place: \
             quote that paragraph as `after` and set `in_place`"
        )));
    }
    if args.kind == DrawingKind::Flow {
        light_what_belongs(&mut args.spec);
    }
    let (block, problems) = drawn_as(args.kind, &args.spec)?;
    let (errors, warnings): (Vec<_>, Vec<_>) = problems
        .into_iter()
        .filter(|problem| !problem.is_the_themes())
        .partition(|problem| problem.severity == Severity::Error);
    if !errors.is_empty() {
        let messages: Vec<String> = errors.into_iter().map(|problem| problem.message).collect();
        return Err(invalid(messages.join("; ")));
    }
    Ok((
        args.place.put(body, &block)?,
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
/// lines, so it stays a short list the owner can change; anything else becomes a `:::step-by-step`.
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
        Some(":::diagram") => render::svg::first_drawing(block)
            .map(|at| Cow::Borrowed(&block[at]))
            .ok_or_else(not_a_drawing),
        _ => Err(not_a_drawing()),
    }
}

/// The tools' argument schemas, beside the types that read them.
fn in_place_property() -> Value {
    json!({ "type": "boolean", "description": "True to put the new block in the place of the block at `after`: text turned into steps, a list into a table, a program or a drawing made anew. Left out, everything stays and the new block comes after it" })
}

pub(super) fn block_properties(slug: &Value, after: &Value) -> Value {
    let block = render::catalogue::block_schema();
    let code = json!(CODE);
    let names: Vec<&Value> = block["oneOf"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|case| &case["properties"]["directive"]["const"])
        .chain([&code])
        .collect();
    json!({
        "slug": slug, "after": after, "in_place": in_place_property(),
        "directive": { "type": "string", "enum": names },
        "args": { "type": "object", "description": "The directive's arguments by name, such as {\"tone\": \"warn\", \"title\": \"Heads up\"}; editor.describe_directive lists them" },
        "body": { "type": "string", "description": "The block's inner text, as editor.describe_directive shows it" }
    })
}

pub(super) fn demo_properties(slug: &Value, after: &Value) -> Value {
    json!({
        "slug": slug, "after": after, "in_place": in_place_property(),
        "language": { "type": "string", "enum": DEMO_LANGUAGES },
        "code": { "type": "string", "description": "The whole program; only the standard library, no network" },
        "output": { "type": "string", "description": "Exactly what it prints; leave out only when the code asserts what it should do" }
    })
}

pub(super) fn diagram_properties(slug: &Value, after: &Value) -> Value {
    json!({
        "slug": slug, "after": after, "in_place": in_place_property(),
        "kind": { "type": "string", "enum": ["flow", "step-by-step"], "description": "`step-by-step` for a `:::step-by-step`: when the owner asks for one, or when the same two boxes say different things in different steps (give an arrow for each, in order). It needs `steps`. A `flow` when left out" },
        "caption": { "type": "string", "description": "What the drawing shows; it stands under it and is read to a reader who cannot see it" },
        "desc": { "type": "string", "description": "What it shows, in a sentence, for a screen reader" },
        "direction": { "type": "string", "enum": ["right", "down"], "description": "Leave out unless it must run top to bottom: a phone gets its own layout" },
        "nodes": { "type": "array", "description": "The parts, each once: a worker, a table, a service. What happens to them is not a box: it goes on the arrows and in the steps", "items": { "type": "object", "properties": {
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
        "follow": { "type": "boolean", "description": "True when the steps are the explanation itself: they become paragraphs, and the drawing stays in view and lights the part being read. Give a step for each thing the text says happens (3 to 8, two or three sentences each), and `in_place` when they say again what a paragraph said. Left out, the reader plays them" }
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
