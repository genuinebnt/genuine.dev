//! `research.ask`: the assistant hands a question that needs reading across the published site to a helper run
//! (docs/AGENT-PLAN.md §18, §62 C1) and gets back its answer, not its transcript.
//!
//! The helper has the visitors' read-only tools and nothing else, and a share of what the asking run has left. What it
//! spends is counted against the asking run, so delegating never buys more budget.

use std::sync::Arc;

use agent_core::{
    Effect, EffectClass, Frame, IdError, Idempotency, RunId, Site, ToolDescriptor, ToolName,
};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use agent_runtime::child;
use serde::Deserialize;
use serde_json::{Value, json};
use uuid::Uuid;

use super::docs_pack::invalid;
use super::helpers::{Helper, Helpers, LateHelpers, Task};

/// How much of what the asking run has left a helper may use.
pub const SHARE_OF_PARENT_PERCENT: u64 = 40;
/// The longest answer handed back, in characters. The helper is told to be brief; this keeps one that is not from filling
/// the asking run's context.
const MAX_ANSWER_CHARS: usize = 6_000;
/// Longer than the helper's own wall clock, so its limits end it and not this tool's timeout.
const TOOL_TIMEOUT_MS: u32 = 200_000;
const OUTPUT_CAP_BYTES: u32 = 24 * 1024;

async fn ask(
    helpers: &Helpers,
    parent: &ToolContext,
    question: &str,
) -> Result<ToolOutput, ToolError> {
    let id = RunId(Uuid::now_v7());
    let mut opened: Vec<String> = Vec::new();
    let ended = helpers
        .run(
            Task {
                id,
                helper: Helper::Site,
                parent: Some(parent.run),
                question,
                cancel: &parent.cancel,
            },
            |own| child::slice(own, parent.budget, SHARE_OF_PARENT_PERCENT),
            |frame| {
                if let Frame::Effect {
                    effect: Effect::RunTool { call, .. },
                } = frame
                {
                    parent.progress.note(helper_doing(call.tool.as_str()));
                    // A long search is worth showing as it goes: each post the helper opens is a line the owner can
                    // already read.
                    if let Some(post) = call.args.get("slug").and_then(Value::as_str)
                        && !opened.iter().any(|seen| seen == post)
                    {
                        opened.push(post.to_owned());
                        parent
                            .progress
                            .partial(partial_card("Read so far", &opened));
                    }
                }
            },
        )
        .await?;
    let complete = ended.state == agent_core::RunState::Done;
    let answer: String = ended.answer.chars().take(MAX_ANSWER_CHARS).collect();
    let content = json!({
        "answer": answer,
        "complete": complete,
        "helper_run": id.0,
    });
    let output = if ended.outside_text {
        ToolOutput::outside(content)
    } else {
        ToolOutput::content(content)
    };
    Ok(output.spending(ended.usage))
}

/// What the helper is doing with `tool`, in the words the run card shows.
fn helper_doing(tool: &str) -> &'static str {
    match tool {
        "docs.get" | "docs.rendered" | "docs.outline" | "docs.read_section" => {
            "the helper is reading a post"
        }
        "docs.search" | "docs.passages" | "site.search" | "site.passages" => {
            "the helper is searching"
        }
        "docs.list" | "site.list_recent" => "the helper is listing posts",
        _ => "the helper is looking further",
    }
}

/// A result found early, in the shape the chat shows as a card: a title and lines (docs/AGENT-PLAN.md §53 C4).
fn partial_card(title: &str, lines: &[String]) -> Value {
    json!({
        "title": title,
        "items": lines.iter().map(|line| json!({ "label": line })).collect::<Vec<_>>(),
    })
}

#[derive(Deserialize)]
struct AskArgs {
    question: String,
}

struct Ask {
    descriptor: ToolDescriptor,
    helpers: Arc<LateHelpers>,
}

impl Tool for Ask {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: AskArgs =
                serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
            let question = args.question.trim();
            if question.is_empty() {
                return Err(invalid("question must not be empty"));
            }
            ask(self.helpers.ready()?, &context, question).await
        })
    }
}

/// The pack's tools, ready to register.
pub fn tools(helpers: Arc<LateHelpers>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(Ask {
        descriptor: ToolDescriptor {
            name: ToolName::new("research.ask")?,
            description: "Hands a question that needs reading across the published posts to a helper, which looks through \
                          the site and sends back only its answer. Use it when answering would take several searches and \
                          reads you would rather not fill this conversation with. The helper cannot see drafts, settings \
                          or anything private, and has a small budget of its own, taken from yours."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "question": {
                        "type": "string",
                        "description": "What to find out, with enough context to answer without this conversation."
                    }
                },
                "required": ["question"]
            }),
            effect: EffectClass::Read,
            site: Site::Server,
            timeout_ms: TOOL_TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Natural,
            requires_owner: false,
            owner_when_tainted: false,
        },
        helpers,
    })])
}
