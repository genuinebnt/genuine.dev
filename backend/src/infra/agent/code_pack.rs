//! The `code` pack (docs/AGENT-PLAN.md §61 `rust.check`, `bench.run`): the sandbox looks at a Rust snippet for the
//! assistant. `code.rust_check` says whether it compiles, what clippy says, whether rustfmt would change it and whether Miri finds undefined behaviour;
//! `code.rust_bench` times a program in two containers and reports a range. Both go through the editor's own admin routes
//! (`/admin/code/check`, `/admin/code/bench`), so the sandbox, its limits and the per-minute caps are the same ones the
//! owner's own checks meet, and a site without a runner answers that it has none.

use std::sync::Arc;

use agent_core::{
    EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolErrorClass, ToolName,
};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde_json::{Value, json};

use super::admin_pack::AdminDispatch;

pub const RUST_CHECK: &str = "code.rust_check";
pub const RUST_BENCH: &str = "code.rust_bench";

/// A check is one quick run; a timing is two runs of up to half a minute each, with the busy retries.
const CHECK_TIMEOUT_MS: u32 = 45_000;
const BENCH_TIMEOUT_MS: u32 = 120_000;
const OUTPUT_CAP_BYTES: u32 = 8 * 1024;
const MAX_SNIPPET_CHARS: usize = 16 * 1024;

#[derive(Clone, Copy)]
enum Which {
    Check,
    Bench,
}

struct CodeTool {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    which: Which,
}

pub(super) fn invalid(message: impl Into<String>) -> ToolError {
    ToolError {
        class: ToolErrorClass::InvalidInput,
        message: message.into(),
    }
}

pub(super) fn descriptor(
    name: &str,
    description: &str,
    schema: Value,
    timeout_ms: u32,
) -> Result<ToolDescriptor, IdError> {
    Ok(ToolDescriptor {
        name: ToolName::new(name)?,
        description: description.to_owned(),
        input_schema: schema,
        effect: EffectClass::Read,
        site: Site::Server,
        timeout_ms,
        output_cap_bytes: OUTPUT_CAP_BYTES,
        idempotency: Idempotency::Natural,
        requires_owner: false,
        owner_when_tainted: false,
    })
}

impl Tool for CodeTool {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let code = args
                .get("code")
                .and_then(Value::as_str)
                .filter(|code| !code.trim().is_empty())
                .ok_or_else(|| invalid("`code` is required"))?;
            if code.chars().count() > MAX_SNIPPET_CHARS {
                return Err(invalid(
                    "the snippet is longer than 16,000 characters; send the part in question",
                ));
            }
            let (uri, body) = match self.which {
                Which::Check => {
                    let kind = args
                        .get("check")
                        .and_then(Value::as_str)
                        .unwrap_or("compile");
                    let kind = match kind {
                        "compile" => "check",
                        "clippy" => "clippy",
                        "format" => "format",
                        "miri" => "miri",
                        other => {
                            return Err(invalid(format!(
                                "`check` is compile, clippy, format or miri, not `{other}`"
                            )));
                        }
                    };
                    (
                        "/api/admin/code/check",
                        json!({ "code": code, "kind": kind }),
                    )
                }
                Which::Bench => ("/api/admin/code/bench", json!({ "code": code })),
            };
            let (status, answer) = self
                .dispatch
                .post(uri.to_owned(), body, context.run.0.to_string())
                .await
                .map_err(|why| ToolError {
                    class: ToolErrorClass::Failed,
                    message: why,
                })?;
            let said = answer
                .get("error")
                .and_then(Value::as_str)
                .unwrap_or("no reason given")
                .to_owned();
            match status {
                200..=299 => Ok(ToolOutput::content(answer)),
                // The snippet itself is the problem (it does not build, it fails when run): that is a finding to
                // report, not a tool that broke.
                400 => Ok(ToolOutput::content(json!({ "ran": false, "reason": said }))),
                429 => Err(ToolError {
                    class: ToolErrorClass::Failed,
                    message: format!("too many runs just now: {said}"),
                }),
                _ => Err(ToolError {
                    class: ToolErrorClass::Failed,
                    message: sandbox_failed(status, &said),
                }),
            }
        })
    }
}

/// What a model is told when the sandbox is down or a site has none: tried again it answers the same, at the price of a step.
pub(super) fn sandbox_failed(status: u16, said: &str) -> String {
    format!(
        "the sandbox did not answer ({status}): {said} No code can be run now, so do not try again in this answer; say that the code was not run"
    )
}

/// The pack's tools over the editor's own routes.
pub fn tools(dispatch: Arc<dyn AdminDispatch>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![
        Arc::new(CodeTool {
            descriptor: descriptor(
                RUST_CHECK,
                "Checks one Rust snippet in the sandbox (no network, std only). `check` is `compile` (does it type-check; \
                 errors and warnings with line, column, the offending source line and the compiler's own label), `clippy` \
                 (lints), `format` (would rustfmt change it, with the diff) or `miri` (runs it in an interpreter that stops at \
                 undefined behaviour, a data race or a leak; for a snippet with `unsafe`, raw pointers or threads that share \
                 memory). A snippet without `fn main` is checked as a library; `miri` runs its `#[test]`s instead. Use it before a post shows code, and quote the compiler's message and line, never paraphrase from \
                 memory. When it says the sandbox or a tool is missing, say that plainly; a missing check is not a pass, and a clean \
                 `miri` run is one run, not a proof.",
                json!({
                    "type": "object",
                    "properties": {
                        "code": { "type": "string", "description": "The snippet, exactly as the post shows it (at most 16,000 characters)" },
                        "check": { "type": "string", "enum": ["compile", "clippy", "format", "miri"], "description": "compile if left out" }
                    },
                    "required": ["code"]
                }),
                CHECK_TIMEOUT_MS,
            )?,
            dispatch: dispatch.clone(),
            which: Which::Check,
        }),
        Arc::new(CodeTool {
            descriptor: descriptor(
                RUST_BENCH,
                "Times a Rust program in the sandbox: it builds with optimisations and runs five times in each of two separate \
                 containers, and answers with the range, each container's median, `steady` or `noisy`, and the machine. The \
                 program must have `fn main`, do the work to be timed, and use std::hint::black_box on a result so the work is \
                 not optimised away. Report the range and the caveat it returns, never a single number, and never a claim of a \
                 few percent: the sandbox is one CPU of a shared machine. The run counts against the runner's daily allowance, \
                 so time what a claim in a post needs, not everything.",
                json!({
                    "type": "object",
                    "properties": {
                        "code": { "type": "string", "description": "A whole program with fn main (at most 16,000 characters)" }
                    },
                    "required": ["code"]
                }),
                BENCH_TIMEOUT_MS,
            )?,
            dispatch,
            which: Which::Bench,
        }),
    ])
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use agent_core::{CallId, RunId};

    use super::*;
    use crate::infra::agent::admin_pack::WriteVerb;

    /// Answers every post with `answer` and remembers what was asked.
    struct Recorder {
        answer: (u16, Value),
        seen: Mutex<Vec<(String, Value)>>,
    }

    impl AdminDispatch for Recorder {
        fn get(&self, _uri: String) -> BoxFuture<'_, Result<(u16, Value), String>> {
            Box::pin(async { Err("a code tool does not read".to_owned()) })
        }

        fn write(
            &self,
            _verb: WriteVerb,
            uri: String,
            body: Option<Value>,
            _run: String,
        ) -> BoxFuture<'_, Result<(u16, Value), String>> {
            if let Ok(mut seen) = self.seen.lock() {
                seen.push((uri, body.unwrap_or(Value::Null)));
            }
            let answer = self.answer.clone();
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

    fn pack(answer: (u16, Value)) -> (Arc<Recorder>, Vec<Arc<dyn Tool>>) {
        let recorder = Arc::new(Recorder {
            answer,
            seen: Mutex::new(Vec::new()),
        });
        let tools = tools(recorder.clone()).expect("tools");
        (recorder, tools)
    }

    #[tokio::test]
    async fn a_check_names_its_kind_for_the_route_and_defaults_to_compiling() {
        let (recorder, tools) = pack((200, json!({ "passed": true })));
        tools[0]
            .call(context(), json!({ "code": "fn main() {}" }))
            .await
            .expect("answer");
        tools[0]
            .call(
                context(),
                json!({ "code": "fn main() {}", "check": "format" }),
            )
            .await
            .expect("answer");
        let seen = recorder.seen.lock().expect("lock");
        assert_eq!(seen[0].0, "/api/admin/code/check");
        assert_eq!(seen[0].1["kind"], "check");
        assert_eq!(seen[1].1["kind"], "format");
    }

    #[tokio::test]
    async fn a_snippet_the_sandbox_refuses_is_a_finding_and_a_busy_sandbox_is_a_failure() {
        let (_, tools) = pack((
            400,
            json!({ "error": "the program does not compile:\nerror[E0425]" }),
        ));
        let output = tools[1]
            .call(context(), json!({ "code": "fn main() { nope }" }))
            .await
            .expect("a finding");
        assert_eq!(output.content["ran"], false);
        assert!(
            output.content["reason"]
                .as_str()
                .unwrap_or("")
                .contains("E0425")
        );

        let (_, down) = pack((
            503,
            json!({ "error": "Running code isn't set up on this site." }),
        ));
        let failure = down[1]
            .call(context(), json!({ "code": "fn main() {}" }))
            .await;
        assert!(failure.is_err());
    }

    #[tokio::test]
    async fn an_empty_or_unknown_request_is_refused_before_the_sandbox_is_asked() {
        let (recorder, tools) = pack((200, json!({})));
        assert!(
            tools[0]
                .call(context(), json!({ "code": "  " }))
                .await
                .is_err()
        );
        assert!(
            tools[0]
                .call(context(), json!({ "code": "x", "check": "asan" }))
                .await
                .is_err()
        );
        assert!(recorder.seen.lock().expect("lock").is_empty());
    }
}
