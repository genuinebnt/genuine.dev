//! The `editor` pack (docs/AGENT-PLAN.md §64.3): `editor.run_tool` runs one of the editor's built-in tools on a passage of a
//! draft and answers with the text it wrote and the exact `quote` and `replacement` that apply it. The assistant then
//! proposes that change with `docs.replace_text`, so the owner sees the same before-and-after the editor's own diff card
//! shows and nothing is saved until they allow it.
//!
//! The tools are the editor's list, not a second one: `domains/editor/tools.json` is `frontend/lib/editor/tools.ts` written
//! out as data (a frontend test fails when the two differ), so a tool added to the editor is one the assistant can run, unless
//! it runs code, which only the editor's own button can do.
//! The tool runs the same compose route the editor's card uses, with the same budget gate and renderer check.

use std::sync::Arc;

use agent_core::{
    EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolErrorClass, ToolName,
};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};

use super::admin_ops::safe_segment;
use super::admin_pack::{AdminDispatch, fit};
use crate::cpu;
use crate::domain::block_ops::{OVER_ESCAPED, is_over_escaped};

pub const TOOL_NAME: &str = "editor.run_tool";
pub const DESCRIBE_TOOL_NAME: &str = "editor.describe_directive";
pub const AUDIT_TOOL_NAME: &str = "editor.audit_access";

/// The editor's tools, as the frontend wrote them out.
const REGISTRY: &str = include_str!("domains/editor/tools.json");

/// A model call plus the renderer's repair rounds.
const TIMEOUT_MS: u32 = 90_000;
const OUTPUT_CAP_BYTES: u32 = 8 * 1024;
/// How much of the draft either side of the passage goes to the model, so a long post stays cheap.
const NEIGHBOUR_CHARS: usize = 600;

fn invalid(message: impl Into<String>) -> ToolError {
    ToolError {
        class: ToolErrorClass::InvalidInput,
        message: message.into(),
    }
}

fn failed(message: impl Into<String>) -> ToolError {
    ToolError {
        class: ToolErrorClass::Failed,
        message: message.into(),
    }
}

/// Where a tool's answer goes, relative to the passage it was run on.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Scope {
    /// Over the passage.
    Selection,
    /// Over the whole block the passage is in.
    Block,
    /// After the passage.
    After,
    /// At the top of the document.
    Start,
}

/// What the owner gets back from a tool in the editor.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Output {
    Diff,
    Insert,
    Note,
    Panel,
}

/// One entry of the editor's registry, the fields the assistant needs.
#[derive(Debug, Clone, Deserialize)]
pub struct EditorTool {
    pub id: String,
    pub label: String,
    pub instruction: String,
    pub scope: Scope,
    pub output: Output,
    /// `"document"` for a tool that works on the whole post, otherwise the kinds of place it applies in.
    places: Value,
    #[serde(default)]
    handler: Option<String>,
}

impl EditorTool {
    /// Running code needs the editor's sandbox button: a model asked to do it would only make the results up.
    fn runs_code(&self) -> bool {
        matches!(self.handler.as_deref(), Some("run-block" | "test-blocks"))
    }

    fn is_whole_document(&self) -> bool {
        self.places.as_str() == Some("document")
    }

    /// A tool that edits the draft (a diff or an insert) can be applied; the rest is advice for the owner to read.
    fn is_applied(&self) -> bool {
        matches!(self.output, Output::Diff | Output::Insert)
    }

    /// The answer is plain text, not a block the renderer should check.
    fn is_text_only(&self) -> bool {
        !self.is_applied()
    }
}

/// Every tool in the editor's list that the assistant can do itself.
pub fn registry() -> Result<Vec<EditorTool>, serde_json::Error> {
    let tools: Vec<EditorTool> = serde_json::from_str(REGISTRY)?;
    Ok(tools.into_iter().filter(|tool| !tool.runs_code()).collect())
}

#[derive(Deserialize)]
struct Args {
    tool: String,
    slug: String,
    /// The passage to work on, copied exactly from the draft. Not needed for a tool that works on the whole post.
    #[serde(default)]
    quote: String,
}

/// What the tool is asked to do, and how to apply the answer, worked out before the model is called.
#[derive(Debug, PartialEq, Eq)]
struct Job {
    instruction: String,
    selection: String,
    before: String,
    after: String,
}

/// The text at `pointer`, empty when there is none.
fn text_at<'a>(doc: &'a Value, pointer: &str) -> &'a str {
    doc.pointer(pointer)
        .and_then(Value::as_str)
        .unwrap_or_default()
}

fn char_floor(text: &str, mut index: usize) -> usize {
    while !text.is_char_boundary(index) {
        index -= 1;
    }
    index
}

fn char_ceil(text: &str, mut index: usize) -> usize {
    while !text.is_char_boundary(index) {
        index += 1;
    }
    index
}

/// The job for `tool` on `quote` in `body`. The passage has to appear exactly once, so the answer is applied where the
/// owner is looking.
fn plan_job(tool: &EditorTool, body: &str, quote: &str) -> Result<Job, ToolError> {
    // A whole-post tool that writes at the top needs no passage; one that rewrites text needs the passage to rewrite, because
    // a change to the whole post is more than one proposal can carry.
    if tool.is_whole_document() && tool.scope == Scope::Start {
        return Ok(Job {
            instruction: tool.instruction.clone(),
            selection: String::new(),
            before: String::new(),
            after: String::new(),
        });
    }
    if quote.trim().is_empty() {
        return Err(invalid(format!(
            "`{}` works on a passage: give `quote`, copied exactly from the draft",
            tool.id
        )));
    }
    let at = match body.matches(quote).count() {
        0 if is_over_escaped(body, quote) => return Err(invalid(OVER_ESCAPED)),
        0 => {
            return Err(invalid(
                "`quote` is not in the draft exactly as written; read the draft again and copy the words exactly",
            ));
        }
        1 => body.find(quote).unwrap_or_default(),
        count => {
            return Err(invalid(format!(
                "`quote` appears {count} times in the draft; add a few neighbouring words so it matches once"
            )));
        }
    };
    let end = at + quote.len();
    let before = &body[char_floor(body, at.saturating_sub(NEIGHBOUR_CHARS))..at];
    let after = &body[end..char_ceil(body, (end + NEIGHBOUR_CHARS).min(body.len()))];
    // A tool whose answer goes beside the passage cannot see it as the selection, so the instruction carries it.
    let beside = matches!(tool.scope, Scope::After | Scope::Start);
    Ok(Job {
        instruction: if beside {
            format!("The selected text is: “{quote}”. {}", tool.instruction)
        } else {
            tool.instruction.clone()
        },
        selection: if beside {
            String::new()
        } else {
            quote.to_owned()
        },
        before: before.to_owned(),
        after: after.to_owned(),
    })
}

/// The `quote` and `replacement` that apply `markdown` through `docs.replace_text`, or `None` for advice.
fn application(tool: &EditorTool, body: &str, quote: &str, markdown: &str) -> Option<Value> {
    if !tool.is_applied() || markdown.trim().is_empty() {
        return None;
    }
    let anchor =
        |anchor: &str, replacement: String| json!({ "quote": anchor, "replacement": replacement });
    match tool.scope {
        Scope::Selection | Scope::Block => Some(anchor(quote, markdown.to_owned())),
        Scope::After => Some(anchor(quote, format!("{quote}\n\n{markdown}"))),
        Scope::Start => {
            // The top is "before the first line", which a quote has to name.
            let first = body.lines().find(|line| !line.trim().is_empty())?;
            (body.matches(first).count() == 1)
                .then(|| anchor(first, format!("{markdown}\n\n{first}")))
        }
    }
}

struct RunTool {
    descriptor: ToolDescriptor,
    tools: Vec<EditorTool>,
    dispatch: Arc<dyn AdminDispatch>,
}

impl RunTool {
    async fn run(&self, context: &ToolContext, args: Args) -> Result<Value, ToolError> {
        let tool = self
            .tools
            .iter()
            .find(|tool| tool.id == args.tool)
            .ok_or_else(|| {
                invalid(format!(
                    "there is no editor tool `{}`; the tools are: {}",
                    args.tool,
                    self.tools
                        .iter()
                        .map(|tool| tool.id.as_str())
                        .collect::<Vec<_>>()
                        .join(", ")
                ))
            })?;
        if !safe_segment(&args.slug) {
            return Err(invalid("`slug` is not a document address"));
        }
        let (status, doc) = self
            .dispatch
            .get(format!("/api/admin/docs/{}", args.slug))
            .await
            .map_err(failed)?;
        match status {
            200..=299 => {}
            404 => return Err(invalid(format!("there is no document `{}`", args.slug))),
            _ => {
                return Err(failed(format!(
                    "reading the draft failed with status {status}"
                )));
            }
        }
        let body = doc
            .get("body_markdown")
            .and_then(Value::as_str)
            .ok_or_else(|| failed("the draft came back without its text"))?;
        let job = plan_job(tool, body, &args.quote)?;
        let request = json!({
            "instruction": job.instruction,
            "selection": job.selection,
            "before": job.before,
            "after": job.after,
            "document": body,
            "text_only": tool.is_text_only(),
            "meta": {
                "title": text_at(&doc, "/title"),
                "summary": text_at(&doc, "/summary"),
                "kind": text_at(&doc, "/kind"),
                "tags": doc.pointer("/metadata/tags").cloned().unwrap_or_else(|| json!([])),
                // A post in no series has none to name, and the editor reads these as text, never as null.
                "series": text_at(&doc, "/series/name"),
            },
        });
        let (status, answer) = self
            .dispatch
            .post(
                "/api/admin/ai/compose".to_owned(),
                request,
                context.run.0.to_string(),
            )
            .await
            .map_err(failed)?;
        match status {
            200..=299 => {}
            400 | 422 => {
                return Err(invalid(format!(
                    "the editor refused the request: {}",
                    fit(answer, 300)
                )));
            }
            429 => {
                return Err(failed(
                    "the assistant's model budget or rate limit is used up for now; try again later",
                ));
            }
            _ => {
                return Err(failed(format!(
                    "the model call failed with status {status}: {}",
                    fit(answer, 300)
                )));
            }
        }
        let markdown = answer
            .get("markdown")
            .and_then(Value::as_str)
            .unwrap_or_default();
        let problems = answer
            .get("diagnostics")
            .cloned()
            .unwrap_or_else(|| json!([]));
        let apply = application(tool, body, &args.quote, markdown);
        let next = match (
            &apply,
            problems.as_array().is_some_and(|list| !list.is_empty()),
        ) {
            (Some(_), false) => {
                "Propose `apply` with docs.replace_text (quote and replacement exactly as given); the owner decides."
            }
            (Some(_), true) => {
                "The renderer still reports problems with this text; tell the owner, and do not propose it unless they ask."
            }
            (None, _) => "This is advice, not an edit: show it to the owner.",
        };
        Ok(json!({
            "tool": tool.id,
            "label": tool.label,
            "output": tool.output,
            "markdown": markdown,
            "problems": problems,
            "apply": apply,
            "next": next,
        }))
    }
}

impl Tool for RunTool {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: Args =
                serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
            Ok(ToolOutput::content(self.run(&context, args).await?))
        })
    }
}

/// `editor.describe_directive`: the registry's full entry for one `:::` block (what it is for, its arguments in order,
/// children, accessibility needs and a working example), so the assistant writes a block it has never seen by the book
/// instead of guessing (docs/AGENT-PLAN.md §34.0.1). The prompt carries one line per directive; this is the rest, on demand.
struct DescribeDirective {
    descriptor: ToolDescriptor,
}

impl Tool for DescribeDirective {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        _context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let name = args
                .get("name")
                .and_then(Value::as_str)
                .ok_or_else(|| invalid("`name` is the directive's name, such as callout"))?;
            let name = name.trim().trim_start_matches(':');
            let text = render::catalogue::describe(name).ok_or_else(|| {
                invalid(format!(
                    "this site has no `:::{name}` directive; the names are {}",
                    render::catalogue::DIRECTIVES
                        .iter()
                        .filter(|spec| spec.scope == render::catalogue::Scope::Content)
                        .map(|spec| spec.name)
                        .collect::<Vec<_>>()
                        .join(", ")
                ))
            })?;
            Ok(ToolOutput::content(
                json!({ "directive": name, "entry": text }),
            ))
        })
    }
}

/// `editor.audit_access`: the accessibility and motion problems in a draft, found by the same rules the editor's Checks tab runs
/// (`render::access`, docs/AGENT-PLAN.md W21): text alternatives for figures and images, motion with no reduced-motion path or no
/// way to stop it, flashing, colour literals and labels too faint in some theme. It reads; the owner's fixes are proposals.
struct AuditAccess {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

impl Tool for AuditAccess {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        _context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let slug = args
                .get("slug")
                .and_then(Value::as_str)
                .filter(|slug| safe_segment(slug))
                .ok_or_else(|| invalid("`slug` is the document's address"))?;
            let (status, doc) = self
                .dispatch
                .get(format!("/api/admin/docs/{slug}"))
                .await
                .map_err(failed)?;
            match status {
                200..=299 => {}
                404 => return Err(invalid(format!("there is no document `{slug}`"))),
                _ => {
                    return Err(failed(format!(
                        "reading the draft failed with status {status}"
                    )));
                }
            }
            let body = doc
                .get("body_markdown")
                .and_then(Value::as_str)
                .ok_or_else(|| failed("the draft came back without its text"))?;
            let body = body.to_owned();
            let issues = cpu::run(move || render::access::audit(&body))
                .await
                .map_err(|error| failed(error.to_string()))?;
            let next = if issues.is_empty() {
                "Nothing to report: say so plainly."
            } else {
                "Each issue names the 1-based `line` of the block it is in. Tell the owner what is wrong and, for a figure with no text, propose a caption or title with docs.replace_text; do not change colours or motion without asking."
            };
            Ok(ToolOutput::content(
                json!({ "slug": slug, "issues": issues, "next": next }),
            ))
        })
    }
}

/// Why the pack's tool cannot be built.
#[derive(Debug, thiserror::Error)]
pub enum PackError {
    #[error("the editor's tool list (domains/editor/tools.json) is unreadable: {0}")]
    Registry(#[from] serde_json::Error),
    #[error(transparent)]
    Name(#[from] IdError),
}

/// The pack's tool, ready to register.
pub fn tools(dispatch: Arc<dyn AdminDispatch>) -> Result<Vec<Arc<dyn Tool>>, PackError> {
    let tools = registry()?;
    let ids: Vec<&str> = tools.iter().map(|tool| tool.id.as_str()).collect();
    let schema = json!({
        "type": "object",
        "properties": {
            "tool": { "type": "string", "enum": ids, "description": "Which editor tool to run" },
            "slug": { "type": "string", "description": "The document's slug" },
            "quote": { "type": "string", "description": "The passage to work on, copied exactly from the draft; leave out for tools that work on the whole post" }
        },
        "required": ["tool", "slug"]
    });
    let summary = tools
        .iter()
        .map(|tool| format!("{} ({})", tool.id, tool.label))
        .collect::<Vec<_>>()
        .join("; ");
    let describe = Arc::new(DescribeDirective {
        descriptor: ToolDescriptor {
            name: ToolName::new(DESCRIBE_TOOL_NAME)?,
            description: "Reads the registry's entry for one `:::` directive: what it is for, its arguments in order, its children, \
                          what it needs for accessibility and a working example. Use it before writing or changing a block you are not \
                          sure of; never invent a directive or an argument."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": { "name": { "type": "string", "description": "The directive's name, such as callout or diagram-sequence" } },
                "required": ["name"]
            }),
            effect: EffectClass::Read,
            site: Site::Server,
            timeout_ms: 5_000,
            output_cap_bytes: 4 * 1024,
            idempotency: Idempotency::Natural,
            requires_owner: false,
            owner_when_tainted: false,
        },
    });
    let audit = Arc::new(AuditAccess {
        descriptor: ToolDescriptor {
            name: ToolName::new(AUDIT_TOOL_NAME)?,
            description: "Lists the accessibility and motion problems in a draft by the editor's own rules: a figure or image with no text alternative, \
                          motion with no reduced-motion path or no way to stop it, anything that can flash, colour literals, and labels too faint \
                          to read in some theme. Read-only; use it before telling the owner a draft is ready, and propose fixes with docs.replace_text."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": { "slug": { "type": "string", "description": "The document's slug" } },
                "required": ["slug"]
            }),
            effect: EffectClass::Read,
            site: Site::Server,
            timeout_ms: 10_000,
            output_cap_bytes: 8 * 1024,
            idempotency: Idempotency::Natural,
            requires_owner: false,
            owner_when_tainted: false,
        },
        dispatch: dispatch.clone(),
    });
    let run: Arc<dyn Tool> = Arc::new(RunTool {
        descriptor: ToolDescriptor {
            name: ToolName::new(TOOL_NAME)?,
            description: format!(
                "Runs one of the editor's built-in writing tools on a passage of a draft, as the owner's own Tools menu would: {summary}. \
                 Read the draft first (admin.read docs.get). It writes nothing: it answers with the text and, for an edit, the exact \
                 `apply` quote and replacement, which you then propose with docs.replace_text so the owner sees the same change."
            ),
            input_schema: schema,
            effect: EffectClass::Read,
            site: Site::Server,
            timeout_ms: TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Natural,
            requires_owner: false,
            owner_when_tainted: false,
        },
        tools,
        dispatch,
    });
    Ok(vec![run, describe, audit])
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infra::agent::admin_pack::WriteVerb;
    use agent_core::{CallId, RunId};
    use std::sync::Mutex;

    fn editor_tool(id: &str) -> EditorTool {
        registry()
            .expect("registry")
            .into_iter()
            .find(|tool| tool.id == id)
            .expect("tool")
    }

    #[test]
    fn the_assistant_is_not_offered_the_tools_that_run_code() {
        let ids: Vec<String> = registry()
            .expect("registry")
            .into_iter()
            .map(|tool| tool.id)
            .collect();
        assert!(
            !ids.iter()
                .any(|id| id == "run-block" || id == "test-blocks")
        );
        assert!(ids.iter().any(|id| id == "add-test"));
    }

    #[test]
    fn the_assistant_can_run_every_tool_the_editor_lists_and_no_others() {
        let from_pack = tools(Arc::new(Fake::answering(200, json!({})))).expect("tools");
        let schema = &from_pack[0].descriptor().input_schema;
        let offered: Vec<&str> = schema["properties"]["tool"]["enum"]
            .as_array()
            .expect("enum")
            .iter()
            .filter_map(Value::as_str)
            .collect();
        let listed = registry().expect("registry");
        let ids: Vec<&str> = listed.iter().map(|tool| tool.id.as_str()).collect();
        assert_eq!(offered, ids);
        let mut unique = ids.clone();
        unique.sort_unstable();
        unique.dedup();
        assert_eq!(unique.len(), ids.len(), "ids are unique");
    }

    #[test]
    fn a_passage_tool_needs_the_words_once_and_a_top_of_post_tool_needs_none() {
        let body = "One cache. Two caches. One cache.";
        let shorten = editor_tool("shorten");
        assert!(plan_job(&shorten, body, "").is_err_and(|e| e.message.contains("give `quote`")));
        assert!(
            plan_job(&shorten, body, "Three")
                .is_err_and(|e| e.message.contains("not in the draft"))
        );
        assert!(
            plan_job(&shorten, body, "One cache.").is_err_and(|e| e.message.contains("2 times"))
        );
        let job = plan_job(&shorten, body, "Two caches.").expect("job");
        assert_eq!(job.selection, "Two caches.");
        assert_eq!(job.before, "One cache. ");
        assert_eq!(job.after, " One cache.");
        let tldr = editor_tool("tldr");
        assert_eq!(plan_job(&tldr, body, "").expect("job").selection, "");
        let clarity = editor_tool("clarity-pass");
        assert!(plan_job(&clarity, body, "").is_err_and(|e| e.message.contains("give `quote`")));
        assert_eq!(
            plan_job(&clarity, body, "Two caches.")
                .expect("job")
                .selection,
            "Two caches."
        );
    }

    #[test]
    fn a_tool_whose_answer_goes_beside_the_passage_is_told_the_passage_in_words() {
        let job = plan_job(&editor_tool("add-test"), "fn a() {}", "fn a() {}").expect("job");
        assert_eq!(job.selection, "");
        assert!(
            job.instruction
                .starts_with("The selected text is: “fn a() {}”.")
        );
    }

    #[test]
    fn neighbours_are_cut_on_character_boundaries() {
        let body = format!(
            "{}é{}",
            "é".repeat(NEIGHBOUR_CHARS),
            "é".repeat(NEIGHBOUR_CHARS)
        );
        let job = plan_job(&editor_tool("shorten"), &body, "é");
        // The passage appears many times, which is refused without a panic on a split character.
        assert!(job.is_err());
        let unique = format!(
            "{}Z{}",
            "é".repeat(NEIGHBOUR_CHARS),
            "é".repeat(NEIGHBOUR_CHARS)
        );
        assert!(plan_job(&editor_tool("shorten"), &unique, "Z").is_ok());
    }

    #[test]
    fn an_edit_is_applied_where_the_editor_would_put_it() {
        let body = "Intro line.\n\nThe cache is fast.";
        let replaced = application(
            &editor_tool("shorten"),
            body,
            "The cache is fast.",
            "Fast cache.",
        )
        .expect("apply");
        assert_eq!(
            replaced,
            json!({ "quote": "The cache is fast.", "replacement": "Fast cache." })
        );
        let after = application(
            &editor_tool("add-test"),
            body,
            "The cache is fast.",
            "```rust\n```",
        )
        .expect("apply");
        assert_eq!(after["replacement"], "The cache is fast.\n\n```rust\n```");
        let top = application(&editor_tool("tldr"), body, "", ":::callout\nx\n:::").expect("apply");
        assert_eq!(
            top,
            json!({ "quote": "Intro line.", "replacement": ":::callout\nx\n:::\n\nIntro line." })
        );
    }

    #[test]
    fn advice_is_never_given_an_apply() {
        let mut tool = editor_tool("shorten");
        tool.output = Output::Panel;
        assert!(application(&tool, "a", "a", "b").is_none());
        assert!(application(&editor_tool("shorten"), "a", "a", "  ").is_none());
    }

    struct Fake {
        doc: (u16, Value),
        compose: (u16, Value),
        posted: Mutex<Vec<(String, Value)>>,
    }

    impl Fake {
        fn answering(status: u16, body: Value) -> Self {
            Self {
                doc: (200, json!({ "title": "T", "body_markdown": "" })),
                compose: (status, body),
                posted: Mutex::new(Vec::new()),
            }
        }
    }

    impl AdminDispatch for Fake {
        fn get(&self, _uri: String) -> BoxFuture<'_, Result<(u16, Value), String>> {
            let doc = self.doc.clone();
            Box::pin(async move { Ok(doc) })
        }

        fn write(
            &self,
            _verb: WriteVerb,
            uri: String,
            body: Option<Value>,
            _run: String,
        ) -> BoxFuture<'_, Result<(u16, Value), String>> {
            if let Ok(mut posted) = self.posted.lock() {
                posted.push((uri, body.unwrap_or(Value::Null)));
            }
            let answer = self.compose.clone();
            Box::pin(async move { Ok(answer) })
        }
    }

    fn context() -> ToolContext {
        ToolContext::detached(
            RunId(uuid::Uuid::nil()),
            CallId::new("c1").expect("id"),
            "k".into(),
        )
    }

    #[tokio::test]
    async fn running_a_tool_asks_the_compose_route_and_returns_how_to_apply_it() {
        let fake = Arc::new(Fake {
            doc: (
                200,
                json!({ "title": "Caches", "body_markdown": "A cache is fast.", "metadata": { "tags": ["db"] } }),
            ),
            compose: (
                200,
                json!({ "markdown": "Caches are fast.", "diagnostics": [], "attempts": 1, "directives": [] }),
            ),
            posted: Mutex::new(Vec::new()),
        });
        let pack = tools(fake.clone()).expect("tools");
        let out = pack[0]
            .call(
                context(),
                json!({ "tool": "shorten", "slug": "caches", "quote": "A cache is fast." }),
            )
            .await
            .expect("ok");
        assert_eq!(
            out.content["apply"],
            json!({ "quote": "A cache is fast.", "replacement": "Caches are fast." })
        );
        let posted = fake.posted.lock().expect("lock");
        assert_eq!(posted[0].0, "/api/admin/ai/compose");
        assert_eq!(posted[0].1["selection"], "A cache is fast.");
        assert_eq!(posted[0].1["text_only"], false);
        assert_eq!(posted[0].1["meta"]["tags"], json!(["db"]));
    }

    #[tokio::test]
    async fn the_access_audit_reads_the_draft_and_names_the_line_of_each_problem() {
        let draft = "Intro.\n\n:::diagram\n<svg viewBox=\"0 0 10 10\"><rect fill=\"#ff0000\"/></svg>\n:::\n";
        let fake = Arc::new(Fake {
            doc: (200, json!({ "body_markdown": draft })),
            compose: (200, json!({})),
            posted: Mutex::new(Vec::new()),
        });
        let pack = tools(fake.clone()).expect("tools");
        let audit = pack
            .iter()
            .find(|tool| tool.descriptor().name.as_str() == AUDIT_TOOL_NAME)
            .expect("audit tool");
        let out = audit
            .call(context(), json!({ "slug": "caches" }))
            .await
            .expect("ok");
        let rules: Vec<(&str, u64)> = out.content["issues"]
            .as_array()
            .expect("issues")
            .iter()
            .map(|issue| {
                (
                    issue["rule"].as_str().expect("rule"),
                    issue["line"].as_u64().expect("line"),
                )
            })
            .collect();
        assert!(rules.contains(&("figure-text", 3)), "{rules:?}");
        assert!(rules.contains(&("colour", 3)), "{rules:?}");
        assert!(
            fake.posted.lock().expect("lock").is_empty(),
            "the audit asks no model"
        );
        let missing = audit.call(context(), json!({ "slug": "../x" })).await;
        assert!(missing.is_err());
    }

    #[tokio::test]
    async fn an_answer_the_renderer_objects_to_is_not_offered_for_applying_as_it_stands() {
        let fake = Arc::new(Fake {
            doc: (200, json!({ "body_markdown": "A cache is fast." })),
            compose: (
                200,
                json!({ "markdown": ":::nope", "diagnostics": [{ "line": 1, "message": "unknown directive" }] }),
            ),
            posted: Mutex::new(Vec::new()),
        });
        let pack = tools(fake).expect("tools");
        let out = pack[0]
            .call(
                context(),
                json!({ "tool": "shorten", "slug": "caches", "quote": "A cache is fast." }),
            )
            .await
            .expect("ok");
        assert!(
            out.content["next"]
                .as_str()
                .is_some_and(|text| text.contains("do not propose"))
        );
    }

    #[tokio::test]
    async fn an_unknown_tool_or_an_unsafe_slug_never_reaches_the_model() {
        let fake = Arc::new(Fake::answering(200, json!({})));
        let pack = tools(fake.clone()).expect("tools");
        let unknown = pack[0]
            .call(context(), json!({ "tool": "rm-rf", "slug": "a" }))
            .await;
        assert!(unknown.is_err_and(
            |e| e.class == ToolErrorClass::InvalidInput && e.message.contains("shorten")
        ));
        let bad = pack[0]
            .call(context(), json!({ "tool": "tldr", "slug": "../auth" }))
            .await;
        assert!(bad.is_err_and(|e| e.message.contains("document address")));
        assert!(fake.posted.lock().expect("lock").is_empty());
    }

    #[tokio::test]
    async fn describe_directive_answers_with_the_registry_entry_and_names_the_choices_for_an_unknown_one()
     {
        let pack = tools(Arc::new(Fake::answering(200, json!({})))).expect("tools");
        let describe = pack
            .iter()
            .find(|tool| tool.descriptor().name.as_str() == DESCRIBE_TOOL_NAME)
            .expect("tool");
        let known = describe
            .call(context(), json!({ "name": ":::callout" }))
            .await
            .expect("entry");
        assert!(
            known.content["entry"]
                .as_str()
                .expect("text")
                .contains("tone")
        );
        let unknown = describe
            .call(context(), json!({ "name": "slideshow" }))
            .await
            .expect_err("refused");
        assert!(
            unknown.message.contains("callout") && unknown.message.contains("no `:::slideshow`")
        );
    }
}
