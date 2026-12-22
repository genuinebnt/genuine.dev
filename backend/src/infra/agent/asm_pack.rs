//! The `asm` pack (docs/AGENT-PLAN.md §61 `asm.view`): the assembly a compiler makes for a snippet, from Compiler Explorer
//! (godbolt.org), for performance posts. The one tool that sends the owner's code to someone else, so three things hold it back:
//! the pack is off until the owner switches it on (Settings → Packs and agents), the snippet goes through the secret scrubber
//! first and the answer says how many things it masked, and the tool is `External`, so a run that has read text from outside
//! can never call it (the policy refuses `External` tools in an untrusted context).

use std::collections::VecDeque;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use agent_core::{
    EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolErrorClass, ToolName,
};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde_json::{Value, json};

use super::code_secrets;
use crate::infra::reference_sources::RegistryClient;

pub const VIEW: &str = "asm.view";
/// The pack's contract name, which the Packs screen switches.
pub const PACK: &str = "asm";

const API: &str = "https://godbolt.org/api/compiler";
const TIMEOUT_MS: u32 = 30_000;
const OUTPUT_CAP_BYTES: u32 = 12 * 1024;
const MAX_SNIPPET_CHARS: usize = 8 * 1024;
/// Compiler Explorer is a free public service: a handful of calls an hour is a courtesy, not a limit it set.
const CALLS_PER_HOUR: usize = 20;
const MAX_LINES: usize = 150;
const MAX_STDERR_CHARS: usize = 1_500;

/// Where the compile goes. The registry client in production; a stand-in in tests.
pub trait Compile: Send + Sync + 'static {
    /// `Err` means the service could not be asked.
    fn compile<'a>(
        &'a self,
        compiler: &'a str,
        body: &'a Value,
    ) -> BoxFuture<'a, Result<Option<String>, ()>>;
}

impl Compile for RegistryClient {
    fn compile<'a>(
        &'a self,
        compiler: &'a str,
        body: &'a Value,
    ) -> BoxFuture<'a, Result<Option<String>, ()>> {
        Box::pin(async move {
            self.post_json(
                &format!("{API}/{compiler}/compile"),
                &[("Accept", "application/json")],
                body,
            )
            .await
            .map_err(|_| ())
        })
    }
}

/// A language Compiler Explorer is asked about, with the compiler it uses and what to tell the reader.
struct Language {
    name: &'static str,
    compiler: &'static str,
    label: &'static str,
    flag: fn(&str) -> String,
}

const LANGUAGES: [Language; 3] = [
    Language {
        name: "rust",
        compiler: "nightly",
        label: "rustc nightly",
        flag: |level| format!("-C opt-level={level}"),
    },
    Language {
        name: "c",
        compiler: "cgsnapshot",
        label: "gcc trunk (x86-64)",
        flag: |level| format!("-O{level}"),
    },
    Language {
        name: "cpp",
        compiler: "gsnapshot",
        label: "g++ trunk (x86-64)",
        flag: |level| format!("-O{level} -std=c++23"),
    },
];

const LEVELS: [&str; 5] = ["0", "1", "2", "3", "s"];

pub struct AsmView<C: Compile> {
    compile: C,
    /// When the last calls were made, to stay under `CALLS_PER_HOUR`.
    calls: Mutex<VecDeque<Instant>>,
}

impl<C: Compile> AsmView<C> {
    pub fn new(compile: C) -> Self {
        Self {
            compile,
            calls: Mutex::new(VecDeque::new()),
        }
    }

    fn may_call(&self) -> bool {
        let Ok(mut calls) = self.calls.lock() else {
            return false;
        };
        let hour_ago = Instant::now().checked_sub(Duration::from_secs(3600));
        while calls.front().is_some_and(|at| Some(*at) < hour_ago) {
            calls.pop_front();
        }
        if calls.len() >= CALLS_PER_HOUR {
            return false;
        }
        calls.push_back(Instant::now());
        true
    }

    async fn view(&self, args: &Value) -> Result<Value, ToolError> {
        let code = args
            .get("code")
            .and_then(Value::as_str)
            .filter(|code| !code.trim().is_empty())
            .ok_or_else(|| invalid("`code` is required"))?;
        if code.chars().count() > MAX_SNIPPET_CHARS {
            return Err(invalid(
                "the snippet is longer than 8,000 characters; send the function in question",
            ));
        }
        let wanted = args
            .get("language")
            .and_then(Value::as_str)
            .unwrap_or("rust");
        let language = LANGUAGES
            .iter()
            .find(|l| l.name == wanted)
            .ok_or_else(|| invalid(format!("`language` is rust, c or cpp, not `{wanted}`")))?;
        let level = args
            .get("optimisation")
            .and_then(Value::as_str)
            .unwrap_or("3");
        if !LEVELS.contains(&level) {
            return Err(invalid("`optimisation` is 0, 1, 2, 3 or s"));
        }
        if !self.may_call() {
            return Err(ToolError {
                class: ToolErrorClass::Failed,
                message: "too many assembly views this hour; try again later".to_owned(),
            });
        }
        let scrubbed = code_secrets::scrub(code);
        let body = json!({
            "source": scrubbed.text,
            "lang": language.name,
            "options": {
                "userArguments": (language.flag)(level),
                "filters": {
                    "binary": false, "execute": false, "intel": true, "demangle": true,
                    "labels": true, "directives": true, "commentOnly": true, "libraryCode": false
                }
            }
        });
        let answer = self
            .compile
            .compile(language.compiler, &body)
            .await
            .map_err(|()| unavailable())?
            .ok_or_else(unavailable)?;
        let answer: Value = serde_json::from_str(&answer).map_err(|_| unavailable())?;
        Ok(report(&answer, language, level, scrubbed.masked))
    }
}

fn invalid(message: impl Into<String>) -> ToolError {
    ToolError {
        class: ToolErrorClass::InvalidInput,
        message: message.into(),
    }
}

fn unavailable() -> ToolError {
    ToolError {
        class: ToolErrorClass::Failed,
        message: "Compiler Explorer did not answer; try again later".to_owned(),
    }
}

/// Colour codes the compiler's messages come with.
fn plain(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '\u{1b}' && chars.peek() == Some(&'[') {
            for skipped in chars.by_ref() {
                if skipped.is_ascii_alphabetic() {
                    break;
                }
            }
        } else {
            out.push(c);
        }
    }
    out
}

fn report(answer: &Value, language: &Language, level: &str, masked: usize) -> Value {
    let stderr: String = answer
        .get("stderr")
        .and_then(Value::as_array)
        .map(|lines| {
            lines
                .iter()
                .filter_map(|line| line.get("text")?.as_str())
                .map(plain)
                .collect::<Vec<_>>()
                .join("\n")
        })
        .unwrap_or_default();
    let stderr: String = stderr.chars().take(MAX_STDERR_CHARS).collect();
    let compiled = answer.get("code").and_then(Value::as_i64) == Some(0);
    let lines = answer
        .get("asm")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    let all: Vec<&Value> = lines
        .iter()
        .filter(|line| {
            !line
                .get("text")
                .and_then(Value::as_str)
                .unwrap_or("")
                .is_empty()
        })
        .collect();
    // An instruction is an indented line; a label starts in the first column.
    let instructions = all
        .iter()
        .filter(|line| {
            line.get("text")
                .and_then(Value::as_str)
                .is_some_and(|text| text.starts_with([' ', '\t']))
        })
        .count();
    let shown: Vec<Value> = all
        .iter()
        .take(MAX_LINES)
        .map(|line| {
            let text = line.get("text").and_then(Value::as_str).unwrap_or("");
            let source = line.get("source").filter(|source| !source.is_null());
            // A line of the owner's snippet has no file; one from the standard library names its file.
            let own = source
                .filter(|source| source.get("file").is_none_or(Value::is_null))
                .and_then(|source| source.get("line")?.as_u64())
                .filter(|line| *line > 0);
            match own {
                Some(line) => json!({ "text": text.trim_end(), "line": line }),
                None => json!({ "text": text.trim_end() }),
            }
        })
        .collect();
    let nothing_emitted = compiled && all.is_empty();
    json!({
        "compiled": compiled,
        "compiler": language.label,
        "optimisation": level,
        "instructions": instructions,
        "assembly": shown,
        "truncated": all.len() > MAX_LINES,
        "compiler_messages": stderr,
        "secrets_masked": masked,
        "problem": nothing_emitted.then_some(
            "It compiled but no assembly was emitted. A small non-generic Rust function is left for its callers to inline, so \
             a library holds nothing for it: mark it #[inline(never)] (or #[unsafe(no_mangle)]) and ask again; generic \
             functions need a call that instantiates them."),
        "note": "Intel syntax, as Compiler Explorer's compiler made it for x86-64; a different compiler version or target changes it. \
                 The snippet was sent to godbolt.org after masking what looked like secrets; that check is not a guarantee.",
    })
}

struct AsmTool<C: Compile> {
    descriptor: ToolDescriptor,
    asm: Arc<AsmView<C>>,
}

impl<C: Compile> Tool for AsmTool<C> {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        _context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move { Ok(ToolOutput::content(self.asm.view(&args).await?)) })
    }
}

/// The pack's tool over `asm`.
pub fn tools<C: Compile>(asm: Arc<AsmView<C>>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(AsmTool {
        descriptor: ToolDescriptor {
            name: ToolName::new(VIEW)?,
            description: "Shows the assembly a compiler makes for a snippet (Compiler Explorer, x86-64, Intel syntax) at an \
                optimisation level, so a performance post can point at real instructions. It sends the snippet to godbolt.org, so \
                use it only for code that is meant to be public, and say so when you use it. Secrets that look like secrets are \
                masked first; the answer says how many. Send the function in question as a library (no main needed for rust); a \
                small rust function is inlined away and emits nothing unless it is marked #[inline(never)]. Quote lines of the assembly it returns; do not describe what a compiler 'usually' does. Lines with `line` map to \
                the snippet's own line."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "code": { "type": "string", "description": "The snippet (at most 8,000 characters)" },
                    "language": { "type": "string", "enum": ["rust", "c", "cpp"], "description": "rust if left out" },
                    "optimisation": { "type": "string", "enum": LEVELS, "description": "3 if left out" }
                },
                "required": ["code"]
            }),
            effect: EffectClass::External,
            site: Site::Server,
            timeout_ms: TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Natural,
            requires_owner: false,
            owner_when_tainted: false,
        },
        asm,
    })])
}

#[cfg(test)]
mod tests {
    use agent_core::{CallId, RunId};

    use super::*;

    struct Canned(Mutex<Vec<Value>>, Option<String>);

    impl Compile for Canned {
        fn compile<'a>(
            &'a self,
            _compiler: &'a str,
            body: &'a Value,
        ) -> BoxFuture<'a, Result<Option<String>, ()>> {
            self.0.lock().expect("lock").push(body.clone());
            let answer = self.1.clone();
            Box::pin(async move { Ok(answer) })
        }
    }

    const ANSWER: &str = r#"{"code":0,"stderr":[{"text":"\u001b[1mwarning\u001b[0m: unused"}],"asm":[
        {"text":"example::sum:","source":null},
        {"text":"        test    rsi, rsi","source":{"file":"/rustc/x/core/src/slice.rs","line":25}},
        {"text":"        ret","source":{"file":null,"line":3,"column":1}},
        {"text":"","source":null}]}"#;

    fn context() -> ToolContext {
        ToolContext::detached(
            RunId(uuid::Uuid::nil()),
            CallId::new("c1").expect("id"),
            "k".into(),
        )
    }

    fn tool(answer: &str) -> (Arc<Canned>, Arc<AsmView<Arc<Canned>>>) {
        let canned = Arc::new(Canned(Mutex::new(Vec::new()), Some(answer.to_owned())));
        (canned.clone(), Arc::new(AsmView::new(canned)))
    }

    impl Compile for Arc<Canned> {
        fn compile<'a>(
            &'a self,
            compiler: &'a str,
            body: &'a Value,
        ) -> BoxFuture<'a, Result<Option<String>, ()>> {
            self.as_ref().compile(compiler, body)
        }
    }

    #[tokio::test]
    async fn the_snippet_is_scrubbed_before_it_is_sent_and_the_answer_says_so() {
        let (sent, view) = tool(ANSWER);
        let tools = tools(view).expect("tools");
        let out = tools[0]
            .call(
                context(),
                json!({ "code": "const KEY: &str = \"AKIAIOSFODNN7EXAMPLE\";\npub fn f() {}" }),
            )
            .await
            .expect("answer");
        let body = sent.0.lock().expect("lock")[0].clone();
        assert!(!body["source"].as_str().expect("source").contains("AKIA"));
        assert_eq!(out.content["secrets_masked"], 1);
        assert_eq!(body["options"]["userArguments"], "-C opt-level=3");
    }

    #[tokio::test]
    async fn only_lines_of_the_snippet_carry_a_line_number_and_colour_codes_are_removed() {
        let (_, view) = tool(ANSWER);
        let out = tools(view).expect("tools")[0]
            .call(context(), json!({ "code": "pub fn f() {}" }))
            .await
            .expect("answer");
        let lines = out.content["assembly"].as_array().expect("lines");
        assert_eq!(lines.len(), 3, "the empty line is dropped");
        assert!(lines[1].get("line").is_none(), "a library line has none");
        assert_eq!(lines[2]["line"], 3);
        assert_eq!(out.content["instructions"], 2);
        assert_eq!(out.content["compiler_messages"], "warning: unused");
        assert!(out.content["problem"].is_null());
    }

    #[tokio::test]
    async fn a_compile_that_emits_nothing_says_why_instead_of_returning_an_empty_list() {
        let (_, view) = tool(r#"{"code":0,"stderr":[],"asm":[]}"#);
        let out = tools(view).expect("tools")[0]
            .call(
                context(),
                json!({ "code": "pub fn sq(x: u32) -> u32 { x * x }" }),
            )
            .await
            .expect("answer");
        assert!(
            out.content["problem"]
                .as_str()
                .expect("problem")
                .contains("#[inline(never)]")
        );
    }

    #[tokio::test]
    async fn the_tool_reaches_outside_so_a_run_that_read_strangers_words_asks_first_and_calls_are_capped()
     {
        let (_, view) = tool(ANSWER);
        let tools = tools(view).expect("tools");
        assert_eq!(tools[0].descriptor().effect, EffectClass::External);
        for _ in 0..CALLS_PER_HOUR {
            tools[0]
                .call(context(), json!({ "code": "pub fn f() {}" }))
                .await
                .expect("answer");
        }
        let refused = tools[0]
            .call(context(), json!({ "code": "pub fn f() {}" }))
            .await;
        assert!(refused.is_err());
    }

    #[tokio::test]
    async fn an_unknown_language_or_level_and_an_unreachable_service_are_told_apart() {
        let (_, view) = tool(ANSWER);
        let tools = tools(view).expect("tools");
        assert!(
            tools[0]
                .call(context(), json!({ "code": "x", "language": "go" }))
                .await
                .is_err()
        );
        assert!(
            tools[0]
                .call(context(), json!({ "code": "x", "optimisation": "9" }))
                .await
                .is_err()
        );
        let down = Arc::new(AsmView::new(Arc::new(Canned(Mutex::new(Vec::new()), None))));
        let error = super::tools(down).expect("tools")[0]
            .call(context(), json!({ "code": "x" }))
            .await
            .expect_err("down");
        assert!(error.message.contains("did not answer"));
    }
}
