//! Typed block operations and the outline (docs/AGENT-PLAN.md §63 H5, §2): `docs.wrap_in_directive`,
//! `docs.set_directive_args`, `docs.move_block` and `docs.split_section` change a draft by its structure, each block addressed
//! by a quote from inside it; `docs.outline` reads the headings.
//!
//! The four operations are proposals like `docs.replace_text`: each works out one exact change of a few blocks
//! (`domain::block_ops`), checks the result adds no directive problem, and asks the owner with the same Allow card, the same
//! journal row and the same Undo. They never write on their own.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};

use super::admin_ops::safe_segment;
use super::admin_pack::AdminDispatch;
use super::docs_pack::{self, Applied, Plan, failed, invalid};
use crate::domain::block_ops::{self, BlockError, Edit};

pub const WRAP: &str = "docs.wrap_in_directive";
pub const SET_ARGS: &str = "docs.set_directive_args";
pub const MOVE: &str = "docs.move_block";
pub const SPLIT: &str = "docs.split_section";
pub const OUTLINE: &str = "docs.outline";

const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 8 * 1024;

#[derive(Clone, Copy)]
enum Operation {
    Wrap,
    SetArgs,
    Move,
    Split,
}

#[derive(Deserialize)]
struct Args {
    slug: String,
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

/// The change an operation makes, refused when it would leave the document with more directive problems than it had.
fn edit_for(operation: Operation, body: &str, args: &Args) -> Result<Edit, ToolError> {
    let edit = match operation {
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
    }
    .map_err(refusal)?;
    let after = body.replacen(&edit.quote, &edit.replacement, 1);
    let before_issues = render::lint::lint_directives(body).len();
    let after_issues = render::lint::lint_directives(&after);
    if after_issues.len() > before_issues {
        let titles: Vec<&str> = after_issues
            .iter()
            .map(|issue| issue.title.as_str())
            .collect();
        return Err(invalid(format!(
            "that change would leave the document with a directive problem ({}); nothing was proposed",
            titles.join("; ")
        )));
    }
    Ok(edit)
}

async fn read_body(dispatch: &dyn AdminDispatch, slug: &str) -> Result<String, ToolError> {
    if !safe_segment(slug) {
        return Err(invalid("`slug` is not a document address"));
    }
    let (status, doc) = dispatch
        .get(format!("/api/admin/docs/{slug}"))
        .await
        .map_err(failed)?;
    match status {
        200..=299 => doc
            .get("body_markdown")
            .and_then(Value::as_str)
            .map(str::to_owned)
            .ok_or_else(|| failed("the document came back without its text")),
        404 => Err(invalid(format!("there is no document `{slug}`"))),
        _ => Err(failed(format!(
            "reading the document failed with status {status}"
        ))),
    }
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
            let args: Args =
                serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
            let body = read_body(&*self.dispatch, &args.slug).await?;
            let edit = edit_for(self.operation, &body, &args)?;
            match docs_pack::plan_change(
                &*self.dispatch,
                &args.slug,
                &edit.quote,
                &edit.replacement,
            )
            .await?
            {
                Plan::Save { .. } | Plan::Stage => Ok(()),
                Plan::AlreadyDone => Err(invalid("the document already reads that way")),
            }
        })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: Args =
                serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
            let body = read_body(&*self.dispatch, &args.slug).await?;
            let edit = edit_for(self.operation, &body, &args)?;
            // Journaled as a passage replaced, which is what it is, so Undo is the replace tool's own.
            let note = json!({ "made": {
                "tool": docs_pack::TOOL_NAME,
                "target_kind": "document",
                "target_id": args.slug,
                "before": { "text": edit.quote },
                "after": { "text": edit.replacement },
            } });
            let applied = docs_pack::change_draft(
                &*self.dispatch,
                &args.slug,
                &edit.quote,
                &edit.replacement,
                context.run.0.to_string(),
                Some(note),
                docs_pack::Writer::Assistant,
            )
            .await?;
            Ok(ToolOutput::content(match applied {
                Applied::Changed(journal) => {
                    json!({ "changed": true, "slug": args.slug, "journal": journal })
                }
                Applied::Staged => json!({
                    "changed": false, "staged": true, "slug": args.slug,
                    "note": "the post is live, so nothing was saved; the edit waits in the editor for the owner to apply and save"
                }),
                Applied::AlreadyDone => {
                    json!({ "changed": false, "note": "the document already reads that way" })
                }
            }))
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
    let slug = json!({ "type": "string", "description": "The draft's slug" });
    let quote = json!({ "type": "string", "description": "A few exact words from inside the block, copied character for character; it must appear once in the draft" });
    let shared = "The owner sees the change and must allow it; it works only on drafts. Read the draft first (admin.read docs.get, or docs.outline for its headings).";
    let operation = |name: &str, text: &str, properties: Value, required: &[&str], operation| {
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
        Arc::new(Outline {
            descriptor: descriptor(
                OUTLINE,
                "Lists a document's headings in order with their level, line and the words under each, so a long draft can be read by its shape before any of it is read in full.",
                json!({ "slug": slug }),
                &["slug"],
                EffectClass::Read,
            )?,
            dispatch,
        }),
    ])
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(quote: &str, directive: &str) -> Args {
        Args {
            slug: "wal".to_owned(),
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

        let refused = edit_for(Operation::Wrap, body, &args("Another", "callouttt"));
        let allowed = edit_for(Operation::Wrap, body, &args("Another", "callout"));

        assert!(
            refused.is_err(),
            "an unknown directive name would render as a problem"
        );
        assert!(allowed.is_ok());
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
