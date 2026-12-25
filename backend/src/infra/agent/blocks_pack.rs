//! Typed block operations and the outline (docs/AGENT-PLAN.md §63 H5, §2): `docs.wrap_in_directive`,
//! `docs.set_directive_args`, `docs.move_block` and `docs.split_section` change a draft by its structure, each block addressed
//! by a quote from inside it; `docs.insert_block`, `docs.insert_demo`, `docs.insert_diagram`, `docs.change_diagram` and `docs.animate_diagram`
//! write what the server works out from data ([`generated`]); `docs.outline` reads the headings.
//!
//! The operations are proposals like `docs.replace_text`: each works out one exact change of a few blocks
//! (`domain::block_ops`), checks the result adds no directive problem, and asks the owner with the same Allow card, the same
//! journal row and the same Undo. They never write on their own.

use std::sync::Arc;

use agent_core::{EffectClass, Finding, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};

pub(super) mod generated;

use super::admin_pack::AdminDispatch;
use super::docs_pack::{self, Plan, failed, invalid, read_body, refuse_faults};
use super::verify::findings_of_change;
use crate::app::code_check;
use crate::cpu;
use crate::domain::block_ops::{self, BlockError, Edit};

pub const WRAP: &str = "docs.wrap_in_directive";
pub const SET_ARGS: &str = "docs.set_directive_args";
pub const MOVE: &str = "docs.move_block";
pub const SPLIT: &str = "docs.split_section";
pub const INSERT_BLOCK: &str = "docs.insert_block";
pub const INSERT_DEMO: &str = "docs.insert_demo";
pub const INSERT_DIAGRAM: &str = "docs.insert_diagram";
pub const CHANGE_DIAGRAM: &str = "docs.change_diagram";
pub const ANIMATE: &str = "docs.animate_diagram";
pub const OUTLINE: &str = "docs.outline";
pub const READ_SECTION: &str = "docs.read_section";

const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 8 * 1024;
/// Room for a section with a code project or a hand-drawn figure in it, which is what a change to one has to be copied from.
const SECTION_BYTES: usize = 24 * 1024;
/// The same as JSON: quotes and line ends take two characters there.
const SECTION_CAP_BYTES: u32 = 40 * 1024;

#[derive(Clone, Copy)]
enum Operation {
    Wrap,
    SetArgs,
    Move,
    Split,
    InsertBlock,
    InsertDemo,
    InsertDiagram,
    ChangeDiagram,
    Animate,
}

#[derive(Deserialize)]
struct Target {
    slug: String,
}

#[derive(Deserialize)]
struct Args {
    quote: String,
    #[serde(default)]
    directive: String,
    #[serde(default)]
    args: String,
    #[serde(default)]
    anchor: String,
    #[serde(default)]
    position: Option<String>,
    #[serde(default)]
    title: String,
    #[serde(default)]
    level: Option<u8>,
}

fn refusal(error: BlockError) -> ToolError {
    invalid(error.to_string())
}

/// The change one of the four structural operations makes.
fn edit_for(operation: Operation, body: &str, args: &Args) -> Result<Edit, ToolError> {
    match operation {
        Operation::Wrap => {
            block_ops::wrap_in_directive(body, &args.quote, &args.directive, &args.args)
        }
        Operation::SetArgs => block_ops::set_directive_args(body, &args.quote, &args.args),
        Operation::Move => {
            let after = match args.position.as_deref() {
                Some("before") => false,
                Some("after") | None => true,
                Some(_) => return Err(invalid("`position` is `before` or `after`")),
            };
            block_ops::move_block(body, &args.quote, &args.anchor, after)
        }
        Operation::Split => {
            block_ops::split_section(body, &args.quote, &args.title, args.level.unwrap_or(2))
        }
        Operation::InsertBlock
        | Operation::InsertDemo
        | Operation::InsertDiagram
        | Operation::ChangeDiagram
        | Operation::Animate => {
            return Err(failed("this operation reads its own arguments"));
        }
    }
    .map_err(refusal)
}

/// What a call would change, refused when it would leave the document with more directive problems than it had.
fn proposed(
    operation: Operation,
    body: &str,
    args: &Value,
) -> Result<generated::Proposed, ToolError> {
    let (edit, warnings) = match operation {
        Operation::InsertBlock => generated::block(body, args)?,
        Operation::InsertDemo => generated::demo(body, args)?,
        Operation::InsertDiagram => generated::drawing(body, args)?,
        Operation::ChangeDiagram => generated::changed_drawing(body, args)?,
        Operation::Animate => generated::animation(body, args)?,
        _ => {
            let args: Args = Args::deserialize(args).map_err(|error| invalid(error.to_string()))?;
            (edit_for(operation, body, &args)?, Vec::new())
        }
    };
    let after = body.replacen(&edit.quote, &edit.replacement, 1);
    refuse_faults(body, &after)?;
    if let Some(line) = code_check::repeated_program(body, &after) {
        return Err(invalid(format!(
            "the program in that block stands in the draft already, at line {line}, and would be there twice. To turn it into this \
             block, give words from inside the program as `after` and set `in_place`"
        )));
    }
    Ok((edit, warnings))
}

/// [`proposed`] off the async workers: it reads the whole document twice.
async fn propose(
    operation: Operation,
    body: &str,
    args: &Value,
) -> Result<generated::Proposed, ToolError> {
    let (body, args) = (body.to_owned(), args.clone());
    cpu::run(move || proposed(operation, &body, &args))
        .await
        .map_err(|error| failed(error.to_string()))?
}

impl Operation {
    /// Whether it adds a block the post did not have.
    fn puts_in_a_block(self) -> bool {
        matches!(
            self,
            Self::InsertBlock | Self::InsertDemo | Self::InsertDiagram
        )
    }
}

fn operation_of(tool: &str) -> Option<Operation> {
    Some(match tool {
        WRAP => Operation::Wrap,
        SET_ARGS => Operation::SetArgs,
        MOVE => Operation::Move,
        SPLIT => Operation::Split,
        INSERT_BLOCK => Operation::InsertBlock,
        INSERT_DEMO => Operation::InsertDemo,
        INSERT_DIAGRAM => Operation::InsertDiagram,
        CHANGE_DIAGRAM => Operation::ChangeDiagram,
        ANIMATE => Operation::Animate,
        _ => return None,
    })
}

/// Whether `tool` is one of the pack's that changes a document.
pub(super) fn edits(tool: &str) -> bool {
    operation_of(tool).is_some()
}

/// What the block tool named `tool` would change in `body`, or `None` when no block tool has that name.
pub(super) fn edit_of(tool: &str, body: &str, args: &Value) -> Option<Result<Edit, ToolError>> {
    let operation = operation_of(tool)?;
    Some(proposed(operation, body, args).map(|(edit, _)| edit))
}

fn slug_of(args: &Value) -> Result<String, ToolError> {
    Target::deserialize(args)
        .map(|target| target.slug)
        .map_err(|error| invalid(error.to_string()))
}

/// A section shorter than this seldom has room for a figure of its own.
const WORDS_WORTH_A_FIGURE: usize = 80;

/// What each section of `body` shows and which are still running text only. A model asked to work through a whole post forgets
/// the places it has not reached, and counts blocks it only meant to add; both are read off the document here.
fn rest_of_the_post(body: &str) -> Value {
    let (_, sections) = block_ops::outline(body);
    let (showing, plain): (Vec<_>, Vec<_>) = sections
        .into_iter()
        .filter(|section| !section.shows.is_empty() || section.words >= WORDS_WORTH_A_FIGURE)
        .partition(|section| !section.shows.is_empty());
    let shows: Vec<Value> = showing
        .iter()
        .map(|section| json!({ "section": section.title, "blocks": section.shows }))
        .collect();
    let only_text: Vec<&str> = plain.iter().map(|section| section.title.as_str()).collect();
    json!({
        "shows": shows,
        "only_text": only_text,
        "next": "If the owner asked for one block, you are done. If they asked for the whole post, go through `only_text` in order and pass over a section whose words say it as well. Otherwise propose its block now, with the next call: something that happens in three or more stages on the same parts (workers taking turns, a failure and what follows it) is docs.insert_diagram with `steps`, which plays; a query, a table or a command the text tells in words is docs.insert_block with the directive `code`; measured numbers are a `chart`. When no section is left, answer, and name only blocks listed in `shows`.",
    })
}

struct BlockTool {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    operation: Operation,
}

impl Tool for BlockTool {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    /// The owner is shown the change only when it can be made.
    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move {
            let slug = slug_of(args)?;
            let body = read_body(&*self.dispatch, &slug).await?;
            let (edit, _) = propose(self.operation, &body, args).await?;
            match docs_pack::plan_change(&*self.dispatch, &slug, &edit.quote, &edit.replacement)
                .await?
            {
                Plan::Save(_) => {
                    let after = body.replacen(&edit.quote, &edit.replacement, 1);
                    docs_pack::refuse_failing_demo(&*self.dispatch, &body, &after).await
                }
                Plan::AlreadyDone => Err(invalid("the document already reads that way")),
            }
        })
    }

    /// What the change does to the whole document beyond the directives [`proposed`] refuses.
    fn review<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Vec<Finding>> {
        Box::pin(async move {
            let Ok(slug) = slug_of(args) else {
                return Vec::new();
            };
            let Ok(body) = read_body(&*self.dispatch, &slug).await else {
                return Vec::new();
            };
            let Ok((edit, _)) = propose(self.operation, &body, args).await else {
                return Vec::new();
            };
            let after = body.replacen(&edit.quote, &edit.replacement, 1);
            findings_of_change(body, after).await
        })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let slug = slug_of(&args)?;
            let body = read_body(&*self.dispatch, &slug).await?;
            let (edit, warnings) = propose(self.operation, &body, &args).await?;
            // Journaled as a passage replaced, which is what it is, so Undo is the replace tool's own.
            let note = json!({ "made": {
                "call": context.call.as_str(),
                "tool": docs_pack::TOOL_NAME,
                "target_kind": "document",
                "target_id": slug,
                "before": { "text": edit.quote },
                "after": { "text": edit.replacement },
            } });
            let applied = docs_pack::change_draft(
                &*self.dispatch,
                &slug,
                &edit.quote,
                &edit.replacement,
                context.run.0.to_string(),
                Some(note),
            )
            .await?;
            let mut answer = applied.told(&slug);
            if let Some(fields) = answer.as_object_mut() {
                if !warnings.is_empty() {
                    fields.insert("warnings".to_owned(), json!(warnings));
                }
                if self.operation.puts_in_a_block() {
                    let after = body.replacen(&edit.quote, &edit.replacement, 1);
                    fields.insert("rest_of_the_post".to_owned(), rest_of_the_post(&after));
                }
            }
            Ok(ToolOutput::content(answer))
        })
    }
}

struct Outline {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

#[derive(Deserialize)]
struct OutlineArgs {
    slug: String,
}

impl Tool for Outline {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        _context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: OutlineArgs =
                serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
            let body = read_body(&*self.dispatch, &args.slug).await?;
            let (intro_words, sections) = block_ops::outline(&body);
            Ok(ToolOutput::content(json!({
                "slug": args.slug,
                "words": body.split_whitespace().count(),
                "intro_words": intro_words,
                "sections": sections,
            })))
        })
    }
}

struct ReadSection {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

#[derive(Deserialize)]
struct ReadSectionArgs {
    slug: String,
    section: String,
    #[serde(default)]
    from_line: Option<usize>,
}

impl Tool for ReadSection {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        _context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: ReadSectionArgs =
                serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
            let body = read_body(&*self.dispatch, &args.slug).await?;
            let read = block_ops::section_text(&body, &args.section, args.from_line, SECTION_BYTES)
                .ok_or_else(|| invalid(no_such_section(&body, &args.section)))?;
            Ok(ToolOutput::content(json!(read)))
        })
    }
}

/// Names the headings there are, so the next call can be right without another read.
fn no_such_section(body: &str, asked: &str) -> String {
    let (_, sections) = block_ops::outline(body);
    let titles: Vec<String> = sections
        .iter()
        .map(|section| format!("“{}”", section.title))
        .collect();
    format!(
        "there is no heading “{asked}”; the headings are: {}",
        titles.join(", ")
    )
}

fn descriptor(
    name: &str,
    description: &str,
    properties: Value,
    required: &[&str],
    effect: EffectClass,
) -> Result<ToolDescriptor, IdError> {
    let proposes = effect == EffectClass::Propose;
    Ok(ToolDescriptor {
        name: ToolName::new(name)?,
        description: description.to_owned(),
        input_schema: json!({ "type": "object", "properties": properties, "required": required }),
        effect,
        site: Site::Server,
        timeout_ms: TIMEOUT_MS,
        output_cap_bytes: OUTPUT_CAP_BYTES,
        idempotency: if proposes {
            Idempotency::Keyed
        } else {
            Idempotency::Natural
        },
        requires_owner: proposes,
        owner_when_tainted: false,
    })
}

/// The pack's tools, ready to register.
pub fn tools(dispatch: Arc<dyn AdminDispatch>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    let slug = json!({ "type": "string", "description": "The document's slug" });
    let quote = json!({ "type": "string", "description": "A few exact words from inside the block, copied character for character; it must appear once in the document" });
    let after = json!({ "type": "string", "description": "A few exact words from inside the block it goes after, copied character for character" });
    let shared = "The owner sees the change and must allow it; on a live post it goes into the pending changes, which the owner publishes. Read the section first (docs.outline for the headings, then docs.read_section).";
    let operation =
        |name: &str, text: &str, mut properties: Value, required: &[&str], operation| {
            properties["why"] = docs_pack::why_property();
            Ok::<Arc<dyn Tool>, IdError>(Arc::new(BlockTool {
                descriptor: descriptor(
                    name,
                    &format!("{text} {shared}"),
                    properties,
                    required,
                    EffectClass::Propose,
                )?,
                dispatch: dispatch.clone(),
                operation,
            }))
        };
    Ok(vec![
        operation(
            WRAP,
            "Wraps the block that holds `quote` in a directive such as a callout or an aside.",
            json!({
                "slug": slug, "quote": quote,
                "directive": { "type": "string", "description": "The directive's name, such as `callout`" },
                "args": { "type": "string", "description": "What follows the name on the opening line, such as `warn \"Heads up\"`; leave out for none" }
            }),
            &["slug", "quote", "directive"],
            Operation::Wrap,
        )?,
        operation(
            SET_ARGS,
            "Changes the arguments on the opening line of the directive that holds `quote`, keeping its name and what is inside it.",
            json!({
                "slug": slug, "quote": quote,
                "args": { "type": "string", "description": "The new arguments, such as `info \"Note\"`; empty for none" }
            }),
            &["slug", "quote", "args"],
            Operation::SetArgs,
        )?,
        operation(
            MOVE,
            "Moves the block that holds `quote` to just after (or before) the block that holds `anchor`. The two must be close: one change covers at most about 4,000 characters.",
            json!({
                "slug": slug, "quote": quote,
                "anchor": { "type": "string", "description": "A few exact words from inside the block it moves next to" },
                "position": { "type": "string", "enum": ["after", "before"], "description": "Which side of the anchor block; `after` when left out" }
            }),
            &["slug", "quote", "anchor"],
            Operation::Move,
        )?,
        operation(
            SPLIT,
            "Starts a new section at the block that holds `quote`, with a heading just before it.",
            json!({
                "slug": slug, "quote": quote,
                "title": { "type": "string", "description": "The new heading's words" },
                "level": { "type": "integer", "description": "2 to 4; 2 when left out" }
            }),
            &["slug", "quote", "title"],
            Operation::Split,
        )?,
        operation(
            INSERT_BLOCK,
            "Adds a `:::` directive block, such as a callout, a table of tabs or a timeline, or a `code` block, after the block that holds `after`. Give its arguments as data; the opening line is written for you. Ask editor.describe_directive what it takes first.",
            generated::block_properties(&slug, &after),
            &["slug", "after", "directive", "body"],
            Operation::InsertBlock,
        )?,
        operation(
            INSERT_DEMO,
            "Adds a runnable demo (a code block readers can press Run on) after the block that holds `after`. It is run in the sandbox first, twice, and the owner is asked only if it passes; so it must check itself: give `output`, what it prints, or assert in the code.",
            generated::demo_properties(&slug, &after),
            &["slug", "after", "language", "code"],
            Operation::InsertDemo,
        )?,
        operation(
            INSERT_DIAGRAM,
            "Draws a diagram from nodes and edges and adds it, as a `:::flow` or a `:::step-by-step`, after the block that holds `after`. With `steps` it is an animation. The layout and the theme colours are worked out for you: give no coordinates or SVG.",
            generated::diagram_properties(&slug, &after),
            &["slug", "after", "caption", "nodes"],
            Operation::InsertDiagram,
        )?,
        operation(
            CHANGE_DIAGRAM,
            "Changes parts of the `:::flow` that holds `quote` by small edits (add, rename or remove a box, connect or relabel an arrow, set the steps), and lays it out again. What you do not name stays as it is. The change is held against the drawing there now and comes back to you when it shows a reader no more.",
            generated::changes_properties(&slug, &quote),
            &["slug", "quote", "edits"],
            Operation::ChangeDiagram,
        )?,
        operation(
            ANIMATE,
            "Makes the `:::flow` or `:::diagram` that holds `quote` something the reader plays or steps through, one frame per step (steps marked `with_previous` share the frame before). Give each step a caption. A `:::flow` keeps its short form unless a part has to vanish or move.",
            generated::animation_properties(&slug, &quote),
            &["slug", "quote", "steps"],
            Operation::Animate,
        )?,
        Arc::new(Outline {
            descriptor: descriptor(
                OUTLINE,
                "Lists a document's headings in order with their level, line and the words under each, so a long draft can be read by its shape before any of it is read in full.",
                json!({ "slug": slug }),
                &["slug"],
                EffectClass::Read,
            )?,
            dispatch: dispatch.clone(),
        }),
        Arc::new(ReadSection {
            descriptor: ToolDescriptor {
                output_cap_bytes: SECTION_CAP_BYTES,
                ..descriptor(
                    READ_SECTION,
                    "Reads one section of a document as it is written: every word, all of its code (a code project with its files) and the source of its figures. Read it before you change something in it, so the words you quote are exact.",
                    json!({
                        "slug": slug,
                        "section": { "type": "string", "description": "The heading's words, as docs.outline lists them; empty for the text before the first heading" },
                        "from_line": { "type": "integer", "description": "Only to read on in a long section: the `next_line` the last call gave" }
                    }),
                    &["slug", "section"],
                    EffectClass::Read,
                )?
            },
            dispatch,
        }),
    ])
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(quote: &str, directive: &str) -> Args {
        Args {
            quote: quote.to_owned(),
            directive: directive.to_owned(),
            args: "tip".to_owned(),
            anchor: String::new(),
            position: None,
            title: String::new(),
            level: None,
        }
    }

    #[test]
    fn a_wrap_that_leaves_the_document_with_a_new_directive_problem_is_not_proposed() {
        let body = "One paragraph.\n\nAnother.\n";

        let wrap = |directive: &str| {
            proposed(
                Operation::Wrap,
                body,
                &json!({ "quote": "Another", "directive": directive, "args": "tip" }),
            )
        };

        let refused = wrap("callouttt");
        let allowed = wrap("callout");

        assert!(
            refused.is_err(),
            "an unknown directive name would render as a problem"
        );
        assert!(allowed.is_ok());
    }

    #[test]
    fn a_new_block_is_answered_with_the_sections_that_are_still_only_text() {
        let long = "word ".repeat(WORDS_WORTH_A_FIGURE);
        let body = format!(
            "## Drawn\n\n{long}\n\n:::flow \"Parts\"\na -> b\n:::\n\n## Coded\n\n```sql\nselect 1;\n```\n\n## Plain\n\n{long}\n\n## Short\n\nA line.\n"
        );

        let rest = rest_of_the_post(&body);

        assert_eq!(
            rest["shows"],
            json!([
                { "section": "Drawn", "blocks": ["flow “Parts”"] },
                { "section": "Coded", "blocks": ["code"] },
            ])
        );
        assert_eq!(rest["only_text"], json!(["Plain"]));
    }

    #[test]
    fn code_to_read_is_put_in_as_a_fence_that_names_its_language() {
        let call = |body: &str, language: &str| json!({ "after": "Intro", "directive": "code", "args": { "language": language }, "body": body });

        for body in ["select 1;", "```sql\nselect 1;\n```"] {
            let (edit, _) =
                proposed(Operation::InsertBlock, DRAFT, &call(body, "sql")).expect("edit");
            assert!(applied(DRAFT, &edit).contains("\n\n```sql\nselect 1;\n```\n\nLast"));
        }
        assert!(proposed(Operation::InsertBlock, DRAFT, &call("select 1;", "")).is_err());
        assert!(proposed(Operation::InsertBlock, DRAFT, &call("  ", "sql")).is_err());
    }

    #[test]
    fn what_a_valid_wrap_makes_reads_back_as_the_directive_it_names() {
        let body = "One paragraph.\n\nAnother.\n";
        let edit = edit_for(Operation::Wrap, body, &args("Another", "callout")).expect("edit");

        let after = body.replacen(&edit.quote, &edit.replacement, 1);

        let (nodes, diagnostics) = render::directive::parse(&after);
        assert!(diagnostics.is_empty());
        assert!(nodes.iter().any(|node| matches!(node, render::directive::Node::Directive(block) if block.name == "callout" && block.body.trim() == "Another.")));
    }
    const DRAFT: &str = "Intro paragraph.\n\nLast paragraph.\n";

    fn applied(body: &str, edit: &Edit) -> String {
        body.replacen(&edit.quote, &edit.replacement, 1)
    }

    #[test]
    fn a_block_is_written_from_its_arguments_and_goes_after_the_named_block() {
        let call = json!({ "after": "Intro", "directive": "callout", "args": { "tone": "warn", "title": "Heads up" }, "body": "Mind the gap." });

        let (edit, _) = proposed(Operation::InsertBlock, DRAFT, &call).expect("edit");

        assert_eq!(
            applied(DRAFT, &edit),
            "Intro paragraph.\n\n:::callout warn \"Heads up\"\nMind the gap.\n:::\n\nLast paragraph.\n"
        );
    }

    #[test]
    fn an_argument_the_directive_does_not_take_is_refused() {
        let call = json!({ "after": "Intro", "directive": "callout", "args": { "colour": "red" }, "body": "x" });

        let refused = proposed(Operation::InsertBlock, DRAFT, &call);

        assert!(refused.is_err_and(|error| error.message.contains("colour")));
    }

    #[test]
    fn a_diagram_given_steps_is_told_in_that_order() {
        let draw = json!({ "after": "Intro", "caption": "Write path",
            "nodes": [{ "id": "api", "label": "API" }, { "id": "log", "label": "Log" }],
            "edges": [{ "from": "api", "to": "log" }],
            "steps": [{ "parts": ["api", "api -> log"], "text": "The API writes to the log." }] });

        let (drawn, _) = proposed(Operation::InsertDiagram, DRAFT, &draw).expect("drawn");

        let after = applied(DRAFT, &drawn);
        assert!(
            after.contains("@step api, api -> log, log: The API writes to the log.\n:::"),
            "{after}"
        );
    }

    #[test]
    fn a_step_by_step_drawing_says_what_passes_between_two_boxes_each_time() {
        let draw = json!({ "after": "Intro", "kind": "step-by-step", "caption": "A poll",
            "nodes": [{ "id": "exec", "label": "Executor" }, { "id": "future", "label": "Future" }],
            "edges": [{ "from": "exec", "to": "future", "label": "poll" }, { "from": "exec", "to": "future", "label": "poll again" }],
            "steps": [
                { "parts": ["exec -> future"], "text": "The executor polls the future." },
                { "parts": ["exec"], "text": "It sleeps." },
                { "parts": ["exec", "exec -> future"], "text": "Woken, it polls once more." }
            ] });

        let (drawn, _) = proposed(Operation::InsertDiagram, DRAFT, &draw).expect("drawn");
        let block = &drawn.replacement[drawn
            .replacement
            .find(":::step-by-step")
            .expect("the block")..];
        let told = render::diagram::stepped::read(block).expect("read back");

        let said: Vec<_> = told
            .steps
            .iter()
            .map(|step| step.arrows.first().and_then(|arrow| arrow.label.as_deref()))
            .collect();
        assert_eq!(said, [Some("poll"), None, Some("poll again")]);
    }

    #[test]
    fn a_block_that_says_what_a_paragraph_said_takes_its_place_but_never_a_headings() {
        let body = "## Setup\n\nFirst this, then that.\n\nLast paragraph.\n";
        let turn = |after: &str| {
            json!({ "after": after, "in_place": true, "directive": "steps",
                "body": ":::step \"This\"\nDo it.\n:::\n:::step \"That\"\nDo that.\n:::" })
        };

        let (edit, _) = proposed(Operation::InsertBlock, body, &turn("First this")).expect("edit");
        let after = applied(body, &edit);
        assert!(after.starts_with("## Setup\n\n:::steps\n"), "{after}");
        assert!(!after.contains("First this"), "{after}");
        assert!(after.ends_with(":::\n\nLast paragraph.\n"), "{after}");

        assert!(proposed(Operation::InsertBlock, body, &turn("Setup")).is_err());
    }

    #[test]
    fn a_program_takes_the_place_of_the_old_one_and_not_of_the_words_above_it() {
        let old = "fn main() {\n    let a = 1;\n    let b = 2;\n    println!(\"{}\", a + b);\n}";
        let body = format!("This adds two numbers.\n\n```rust\n{old}\n```\n\nThe end.\n");
        let put = |after: &str, in_place: bool, code: &str| json!({ "after": after, "in_place": in_place, "directive": "code", "body": format!("```rust\n{code}\n```") });
        let new = old.replace("a + b", "a * b");

        let (edit, _) = proposed(
            Operation::InsertBlock,
            &body,
            &put("let b = 2;", true, &new),
        )
        .expect("edit");
        assert_eq!(applied(&body, &edit), body.replace("a + b", "a * b"));

        let above = put("This adds", true, &new);
        let error = proposed(Operation::InsertBlock, &body, &above).expect_err("the words above");
        assert!(
            error.message.contains("from inside the program"),
            "{}",
            error.message
        );
        let beside = put("The end.", false, old);
        let error = proposed(Operation::InsertBlock, &body, &beside).expect_err("there twice");
        assert!(error.message.contains("twice"), "{}", error.message);
    }

    #[test]
    fn a_drawing_that_follows_the_text_has_enough_steps_to_scroll_through() {
        let draw = |steps: usize| {
            let step = json!({ "parts": ["log"], "text": "The API writes to the log." });
            json!({ "after": "Intro", "caption": "Write path", "follow": true,
                "nodes": [{ "id": "api", "label": "API" }, { "id": "log", "label": "Log" }],
                "edges": [{ "from": "api", "to": "log" }], "steps": vec![step; steps] })
        };

        assert!(proposed(Operation::InsertDiagram, DRAFT, &draw(2)).is_err());
        let (drawn, _) = proposed(Operation::InsertDiagram, DRAFT, &draw(3)).expect("drawn");
        assert!(applied(DRAFT, &drawn).contains("@step log: The API"));
    }

    #[test]
    fn a_step_lights_the_arrow_between_its_boxes_and_the_boxes_at_the_ends_of_its_arrow() {
        let draw = json!({ "after": "Intro", "caption": "Write path",
            "nodes": [{ "id": "api", "label": "API" }, { "id": "log", "label": "Log" }],
            "edges": [{ "from": "api", "to": "log" }],
            "steps": [{ "parts": ["api", "log"], "text": "The API writes." }, { "parts": ["api -> log"], "text": "It is there." }] });

        let (drawn, _) = proposed(Operation::InsertDiagram, DRAFT, &draw).expect("drawn");

        let after = applied(DRAFT, &drawn);
        assert!(
            after.contains("@step api, log, api -> log: The API writes."),
            "{after}"
        );
        assert!(
            after.contains("@step api -> log, api, log: It is there."),
            "{after}"
        );
    }

    #[test]
    fn a_drawing_that_says_a_paragraph_again_has_to_take_its_place() {
        let said = "A worker opens a transaction and asks for the oldest rows nobody holds. Postgres locks every row it returns and steps over rows another worker locked already.";
        let body = format!("## Taking\n\n{said}\n\nLast paragraph.\n");
        let draw = |after: &str, in_place: bool| {
            let step = |text: &str| json!({ "parts": ["worker"], "text": text });
            json!({ "after": after, "in_place": in_place, "caption": "Taking a batch", "follow": true,
                "nodes": [{ "id": "worker", "label": "Worker" }],
                "steps": [step("The worker opens a transaction."), step("It asks for the oldest rows nobody holds; Postgres locks every row it returns."),
                    step("It steps over rows another worker locked already.")] })
        };

        let refused = proposed(Operation::InsertDiagram, &body, &draw("Taking", false));
        assert!(refused.is_err_and(|error| error.message.contains("\"A worker opens")));

        let (edit, _) = proposed(
            Operation::InsertDiagram,
            &body,
            &draw("A worker opens", true),
        )
        .expect("drawn");
        assert!(!applied(&body, &edit).contains(said));
    }

    #[test]
    fn a_diagram_is_drawn_from_its_nodes_and_then_stepped_through() {
        let draw = json!({ "after": "Intro", "caption": "Write path",
            "nodes": [{ "id": "api", "label": "API" }, { "id": "log", "label": "Log" }],
            "edges": [{ "from": "api", "to": "log" }] });
        let (drawn, _) = proposed(Operation::InsertDiagram, DRAFT, &draw).expect("drawn");
        let body = applied(DRAFT, &drawn);
        assert!(
            body.contains(":::flow \"Write path\"\napi: API\nlog: Log\napi -> log\n:::"),
            "{body}"
        );

        let shown = json!({ "do": "show", "targets": ["node-log", "edge-api-log"], "caption": "The log is written" });
        let animate = json!({ "quote": ":::flow \"Write path\"", "steps": [shown] });
        let (stepped, _) = proposed(Operation::Animate, &body, &animate).expect("stepped");
        let after = applied(&body, &stepped);
        assert!(
            after.contains("api -> log\n@step log, api -> log: The log is written\n:::"),
            "a flow stays a short list: {after}"
        );

        let moved =
            json!({ "do": "move", "targets": ["node-log"], "dx": 8, "caption": "The log moves" });
        let animate = json!({ "quote": ":::flow \"Write path\"", "steps": [moved] });
        let (stepped, _) = proposed(Operation::Animate, &body, &animate).expect("stepped");
        let after = applied(&body, &stepped);
        assert!(
            after.contains(":::step-by-step\n:::step \"Start\""),
            "{after}"
        );
        assert!(after.ends_with(":::\n\nLast paragraph.\n"), "{after}");
    }

    const FLOW: &str =
        "Intro.\n\n:::flow \"Write path\"\napi: API\nlog: Log\napi -> log: append\n:::\n";

    #[test]
    fn a_drawing_is_changed_by_its_parts_and_keeps_the_rest() {
        let change = json!({ "quote": "api -> log", "edits": [
            { "do": "connect", "from": "log", "to": "disk", "label": "every second" },
            { "do": "add", "id": "disk", "label": "Disk", "tone": "grn" },
        ] });

        let (edit, _) = proposed(Operation::ChangeDiagram, FLOW, &change).expect("changed");

        let after = applied(FLOW, &edit);
        assert!(
            after.contains("api -> log: append\nlog -> disk: every second"),
            "{after}"
        );
        assert!(after.contains("disk grn: Disk"), "{after}");
    }

    #[test]
    fn an_edit_that_cannot_be_made_says_which_and_changes_nothing() {
        let change = json!({ "quote": "api -> log", "edits": [{ "do": "rename", "id": "logg", "label": "Log" }] });
        let refused = proposed(Operation::ChangeDiagram, FLOW, &change).expect_err("no such box");
        assert!(refused.message.contains("logg"), "{}", refused.message);

        let not_a_flow = json!({ "quote": "Intro", "edits": [{ "do": "remove", "id": "log" }] });
        assert!(proposed(Operation::ChangeDiagram, FLOW, &not_a_flow).is_err());
    }

    #[test]
    fn a_demo_is_a_run_fence_and_what_it_prints_after_the_named_block() {
        let call = json!({ "after": "Intro", "language": "python", "code": "print('```')\n", "output": "```" });

        let (edit, _) = proposed(Operation::InsertDemo, DRAFT, &call).expect("edit");

        let after = applied(DRAFT, &edit);
        let entries = render::runnable_entries(&after);
        assert_eq!(entries.len(), 1, "{after}");
        assert_eq!(
            entries[0]
                .next_fence
                .as_ref()
                .map(|fence| fence.code.trim()),
            Some("```"),
            "backticks in the code do not end its fence: {after}"
        );
    }

    #[test]
    fn only_a_diagram_can_be_animated() {
        let animate =
            json!({ "quote": "Intro", "steps": [{ "do": "show", "targets": ["node-log"] }] });

        assert!(proposed(Operation::Animate, DRAFT, &animate).is_err());
    }

    #[test]
    fn every_operation_leaves_markdown_the_editor_writes_back_unchanged() {
        let body = "Intro paragraph.\n\n:::callout tip\nKeep it short.\n:::\n\nMiddle paragraph.\n\nLast paragraph.\n";
        let cases = [
            (Operation::Wrap, args("Middle paragraph", "callout")),
            (
                Operation::SetArgs,
                Args {
                    args: "warn".to_owned(),
                    ..args("Keep it short", "")
                },
            ),
            (
                Operation::Move,
                Args {
                    anchor: "Intro paragraph".to_owned(),
                    ..args("Last paragraph", "")
                },
            ),
            (
                Operation::Split,
                Args {
                    title: "Closing".to_owned(),
                    ..args("Last paragraph", "")
                },
            ),
        ];

        for (operation, arguments) in cases {
            let edit = edit_for(operation, body, &arguments).expect("edit");
            let after = body.replacen(&edit.quote, &edit.replacement, 1);

            let written = render::editor::to_markdown(&render::editor::parse_markdown(&after));

            assert_eq!(written.trim_end(), after.trim_end());
        }
    }
}
