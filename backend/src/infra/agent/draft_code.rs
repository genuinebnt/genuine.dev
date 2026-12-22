//! `code.list_blocks` and `code.run_block` (docs/AGENT-PLAN.md §31 `run_code`): the assistant runs the code a saved
//! document holds, one block or a whole `:::codebase` project, and tries a corrected version without saving it. The
//! sandbox is the judge of the fix loop: a candidate is run, its failure comes back as the next thing to correct, and only
//! one that passes is worth proposing with a `docs` tool, whose own card checks it again.
//!
//! The run goes through `/admin/code/run`, which counts it against the assistant's run and the runner's day.

use std::sync::Arc;

use agent_core::{IdError, ToolDescriptor};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use render::{CodeEntry, RunnableSource};
use runner::ProjectFile;
use serde::Deserialize;
use serde_json::{Value, json};

use super::admin_pack::AdminDispatch;
use super::code_pack::descriptor;
use super::docs_pack::{failed, invalid, read_body};

pub const LIST_BLOCKS: &str = "code.list_blocks";
pub const RUN_BLOCK: &str = "code.run_block";

const LIST_TIMEOUT_MS: u32 = 15_000;
/// Two runs and one of the tests, each up to half a minute, with the busy retries.
const RUN_TIMEOUT_MS: u32 = 120_000;
/// What of a program's output comes back: enough to see what went wrong, short enough to try again.
const OUTPUT_CHARS: usize = 2_500;

struct ListBlocks {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

struct RunBlock {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct ListArgs {
    slug: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct RunArgs {
    slug: String,
    block: usize,
    #[serde(default)]
    code: Option<String>,
    #[serde(default)]
    files: Vec<ProjectFile>,
    #[serde(default)]
    tests: bool,
}

/// One line of the list: enough to pick the block, not its code.
fn listed(number: usize, entry: &CodeEntry) -> Value {
    match &entry.source {
        RunnableSource::Block(block) => json!({
            "block": number, "kind": "block", "line": entry.line, "language": block.language, "runnable": entry.runnable,
            "filename": block.filename, "lines": block.code.lines().count(),
            "starts": block.code.lines().find(|line| !line.trim().is_empty()).unwrap_or_default(),
        }),
        RunnableSource::Project(project) => json!({
            "block": number, "kind": "project", "line": entry.line, "language": project.language, "runnable": entry.runnable,
            "entry": project.entry, "files": project.files.iter().map(|(path, _)| path).collect::<Vec<_>>(),
        }),
    }
}

impl Tool for ListBlocks {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        _context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: ListArgs =
                serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
            let body = read_body(self.dispatch.as_ref(), &args.slug).await?;
            let blocks: Vec<Value> = render::code_entries(&body)
                .iter()
                .enumerate()
                .map(|(number, entry)| listed(number, entry))
                .collect();
            Ok(ToolOutput::content(json!({ "blocks": blocks })))
        })
    }
}

/// The last characters of `text`: a compiler's summary and a panic are at the end.
fn end_of(text: &str) -> String {
    let count = text.chars().count();
    if count <= OUTPUT_CHARS {
        return text.to_owned();
    }
    let kept: String = text.chars().skip(count - OUTPUT_CHARS).collect();
    format!("…{kept}")
}

/// The run as the model needs it: what happened, what it printed, and what to do with the answer.
fn told(outcome: &Value, is_candidate: bool) -> Value {
    let status = outcome["status"].as_str().unwrap_or_default();
    let run = outcome
        .get("tests")
        .filter(|tests| !tests.is_null() && (status == "failed" || outcome["runs"][0].is_null()))
        .unwrap_or(&outcome["runs"][0]);
    let text = |key: &str| run[key].as_str().map(end_of);
    let next = match (status, is_candidate) {
        ("passed", true) => {
            "Nothing was saved. Propose this version with a docs tool; the card runs it again."
        }
        ("passed", false) => "It passes as the document has it.",
        ("failed" | "flaky", _) => {
            "Correct what this says and try the new version with `code` or `files`; three tries, then say plainly that it \
             still fails and how."
        }
        _ => "It was not run, so say that it was not checked; this is not a pass.",
    };
    json!({
        "status": status,
        "reason": outcome["reason"],
        "message": outcome["message"],
        "expected_output": outcome["expected"],
        "mismatch": outcome["mismatch"],
        "tests_ran": !outcome["tests"].is_null(),
        "stdout": text("stdout"),
        "stderr": text("stderr"),
        "exit_code": run["exit_code"],
        "duration_ms": run["duration_ms"],
        "candidate": is_candidate,
        "next": next,
    })
}

impl Tool for RunBlock {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: RunArgs =
                serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
            let body = read_body(self.dispatch.as_ref(), &args.slug).await?;
            let is_candidate = args.code.is_some() || !args.files.is_empty();
            let (status, answer) = self
                .dispatch
                .post(
                    "/api/admin/code/run".to_owned(),
                    json!({
                        "document": body, "block": args.block, "code": args.code, "files": args.files, "tests": args.tests,
                    }),
                    context.run.0.to_string(),
                )
                .await
                .map_err(failed)?;
            let said = answer
                .get("error")
                .and_then(Value::as_str)
                .unwrap_or("no reason given");
            match status {
                200..=299 => Ok(ToolOutput::content(told(&answer, is_candidate))),
                400 => Err(invalid(said)),
                _ => Err(failed(format!(
                    "the sandbox did not answer ({status}): {said}"
                ))),
            }
        })
    }
}

/// The pack's tools over the owner's own routes.
pub fn tools(dispatch: Arc<dyn AdminDispatch>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![
        Arc::new(ListBlocks {
            descriptor: descriptor(
                LIST_BLOCKS,
                "Lists the code blocks and code projects of a document with the number `code.run_block` takes, the line each \
                 starts on, its language and whether readers can run it.",
                json!({
                    "type": "object",
                    "properties": { "slug": { "type": "string", "description": "The document's address, as site.search or admin.read gives it" } },
                    "required": ["slug"]
                }),
                LIST_TIMEOUT_MS,
            )?,
            dispatch: dispatch.clone(),
        }),
        Arc::new(RunBlock {
            descriptor: descriptor(
                RUN_BLOCK,
                "Runs one code block or project of a document in the sandbox (Rust, Python, JavaScript, Go, shell; no network, \
                 standard library only) and says whether it passes: a clean exit twice with the same output, the output the \
                 post states, and any tests it holds. To fix one: run it, read the failure, run your corrected version by \
                 sending `code` (the whole block) or `files` (only the project files that change), and when that passes \
                 propose it with docs.replace_text. Sending a version saves nothing. `tests: true` runs only the tests in it, \
                 for a snippet with no main. Three versions per block and twelve runs in all; report what the sandbox said, \
                 never a result you expect.",
                json!({
                    "type": "object",
                    "properties": {
                        "slug": { "type": "string", "description": "The document's address" },
                        "block": { "type": "integer", "minimum": 0, "description": "The number from code.list_blocks" },
                        "code": { "type": "string", "description": "A whole new version of a lone block to try instead of the saved one" },
                        "files": {
                            "type": "array",
                            "description": "Project files to try instead of the saved ones, or new ones; the rest stay",
                            "items": {
                                "type": "object",
                                "properties": { "path": { "type": "string" }, "content": { "type": "string" } },
                                "required": ["path", "content"]
                            }
                        },
                        "tests": { "type": "boolean", "description": "Run only the tests (Rust #[test], Python unittest, node:test)" }
                    },
                    "required": ["slug", "block"]
                }),
                RUN_TIMEOUT_MS,
            )?,
            dispatch,
        }),
    ])
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use agent_core::{CallId, RunId};

    use super::*;
    use crate::infra::agent::admin_pack::WriteVerb;

    const DRAFT: &str = "```py\nprint(1)\n```\n\n:::codebase\n```py filename=\"main.py\"\nimport q\n```\n```py filename=\"q.py\"\nx = 1\n```\n:::\n";

    /// A draft, and a sandbox that answers every run the same way.
    struct Site {
        answer: (u16, Value),
        posted: Mutex<Vec<(String, Value, String)>>,
    }

    impl AdminDispatch for Site {
        fn get(&self, _uri: String) -> BoxFuture<'_, Result<(u16, Value), String>> {
            Box::pin(async { Ok((200, json!({ "body_markdown": DRAFT }))) })
        }

        fn write(
            &self,
            _verb: WriteVerb,
            uri: String,
            body: Option<Value>,
            run: String,
        ) -> BoxFuture<'_, Result<(u16, Value), String>> {
            if let Ok(mut posted) = self.posted.lock() {
                posted.push((uri, body.unwrap_or(Value::Null), run));
            }
            let answer = self.answer.clone();
            Box::pin(async move { Ok(answer) })
        }
    }

    fn pack(answer: (u16, Value)) -> (Arc<Site>, Vec<Arc<dyn Tool>>) {
        let site = Arc::new(Site {
            answer,
            posted: Mutex::new(Vec::new()),
        });
        let tools = tools(site.clone()).expect("tools");
        (site, tools)
    }

    fn context() -> ToolContext {
        ToolContext::detached(
            RunId(uuid::Uuid::nil()),
            CallId::new("c1").expect("id"),
            "k".into(),
        )
    }

    #[tokio::test]
    async fn the_list_numbers_blocks_that_readers_cannot_run_and_counts_a_project_once() {
        let (_, tools) = pack((200, Value::Null));

        let list = tools[0]
            .call(context(), json!({ "slug": "queues" }))
            .await
            .expect("list")
            .content;

        assert_eq!(list["blocks"].as_array().map(Vec::len), Some(2));
        assert_eq!(list["blocks"][0]["runnable"], false);
        assert_eq!(list["blocks"][1]["files"], json!(["main.py", "q.py"]));
    }

    #[tokio::test]
    async fn a_candidate_that_passes_is_said_to_be_unsaved_and_the_run_is_named() {
        let (site, tools) = pack((
            200,
            json!({
                "status": "passed", "runs": [{ "stdout": "2\n", "stderr": "", "exit_code": 0, "duration_ms": 9 }], "tests": null,
            }),
        ));

        let told = tools[1]
            .call(
                context(),
                json!({ "slug": "queues", "block": 0, "code": "print(2)" }),
            )
            .await
            .expect("a result")
            .content;

        assert_eq!(
            (&told["status"], &told["stdout"]),
            (&json!("passed"), &json!("2\n"))
        );
        assert!(
            told["next"]
                .as_str()
                .is_some_and(|next| next.contains("Nothing was saved"))
        );
        let posted = site.posted.lock().expect("lock");
        assert_eq!(posted[0].1["code"], "print(2)");
        assert_eq!(posted[0].1["document"], DRAFT);
        assert_eq!(posted[0].2, uuid::Uuid::nil().to_string());
    }

    #[tokio::test]
    async fn a_failing_test_is_reported_with_the_tests_output_not_the_clean_run() {
        let (_, tools) = pack((
            200,
            json!({
                "status": "failed", "reason": "tests",
                "runs": [{ "stdout": "fine", "stderr": "", "exit_code": 0, "duration_ms": 9 }],
                "tests": { "stdout": "test adds ... FAILED", "stderr": "", "exit_code": 101, "duration_ms": 9 },
            }),
        ));

        let told = tools[1]
            .call(context(), json!({ "slug": "queues", "block": 0 }))
            .await
            .expect("a result")
            .content;

        assert_eq!(told["stdout"], "test adds ... FAILED");
        assert_eq!(told["exit_code"], 101);
    }

    #[tokio::test]
    async fn a_site_without_a_sandbox_is_a_failure_and_never_reads_as_a_pass() {
        let (_, tools) = pack((
            503,
            json!({ "error": "Running code isn't set up on this site." }),
        ));

        let failure = tools[1]
            .call(context(), json!({ "slug": "queues", "block": 0 }))
            .await
            .expect_err("no sandbox");

        assert!(failure.message.contains("isn't set up"));
    }
}
