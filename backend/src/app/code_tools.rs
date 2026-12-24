//! What the assistant can ask the sandbox about a Rust snippet (docs/AGENT-PLAN.md §61 `rust.check`, `bench.run`):
//! whether it compiles, what clippy and rustfmt say, whether Miri stops at undefined behaviour in it, and how long it takes. Nothing here edits the post: a report names
//! the line and the message so the owner decides what to change.
//!
//! The compiler's JSON is read for what a person needs (level, code, message, where, the line itself); its long
//! explanations are dropped, since the model can ask `lookup.docs` or the owner can read the error index.

use std::time::Duration;

use runner::{Language, RunRequest, Task};
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::app::code_check::run_patiently;
use crate::app::ports::{CodeRunError, CodeRunner, RunReport};

/// Diagnostics shown; a snippet with more than this has a bigger problem than the list can say.
const MAX_DIAGNOSTICS: usize = 20;
/// The snippet's own name in the sandbox, as the compiler's messages give it.
const SNIPPET_FILE: &str = "/tmp/main.rs";
const MAX_DIFF_CHARS: usize = 3_000;
const MAX_TEXT_CHARS: usize = 600;
/// A timing is two separate containers, so one noisy neighbour cannot make both runs agree by accident.
const BENCH_CONTAINERS: usize = 2;
/// Two middles within this share of each other are called steady. The sandbox is one CPU of a shared machine: a tighter
/// claim would be a number the machine cannot keep.
const STEADY_WITHIN: f64 = 0.15;

/// Which tool looks at the snippet.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum CheckKind {
    /// `rustc` as far as type checking.
    Check,
    Clippy,
    /// `rustfmt --check`.
    Format,
    /// The program, or its tests, run by Miri.
    Miri,
}

impl CheckKind {
    fn task(self) -> Task {
        match self {
            CheckKind::Check => Task::Check,
            CheckKind::Clippy => Task::Clippy,
            CheckKind::Format => Task::Format,
            CheckKind::Miri => Task::Miri,
        }
    }

    fn tool(self) -> &'static str {
        match self {
            CheckKind::Check => "rustc",
            CheckKind::Clippy => "clippy-driver",
            CheckKind::Format => "rustfmt",
            CheckKind::Miri => "miri",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Diagnostic {
    /// `error` or `warning`.
    pub level: String,
    /// `E0308`, `clippy::needless_range_loop`, `unused_variables`.
    pub code: Option<String>,
    pub message: String,
    pub line: Option<u32>,
    pub column: Option<u32>,
    /// The snippet's own line at that place, so the report reads without the code beside it.
    pub source: Option<String>,
    /// What the tool says about the marked words (`expected u8, found i32`).
    pub label: Option<String>,
    /// The first suggestion the tool made.
    pub help: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct CheckReport {
    pub kind: CheckKind,
    /// No errors and, for `rustfmt`, nothing to reformat. Warnings do not stop a snippet from passing.
    pub passed: bool,
    pub errors: usize,
    pub warnings: usize,
    pub diagnostics: Vec<Diagnostic>,
    /// `rustfmt`'s differences, cut at a few thousand characters.
    pub formatting_diff: Option<String>,
    /// Said when the report may be incomplete (the run was cut short, the list was cut).
    pub note: Option<String>,
}

/// Why no report came back.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum ToolError {
    #[error(transparent)]
    Sandbox(#[from] CodeRunError),
    /// `RUNNER_IMAGE_RUST_TOOLS` points at an image that does not carry the tool.
    #[error(
        "{0} is not in this site's image of Rust tools; unset RUNNER_IMAGE_RUST_TOOLS to use the site's own image, which has it"
    )]
    ToolMissing(&'static str),
    #[error("{0}")]
    Unreadable(String),
    #[error("the program does not compile:\n{0}")]
    DoesNotCompile(String),
    #[error("the program exits with a failure when it runs, so it cannot be timed: {0}")]
    ProgramFails(String),
}

fn request(code: &str, task: Task) -> RunRequest {
    RunRequest {
        language: Language::Rust,
        code: code.to_owned(),
        project: None,
        task,
    }
}

fn cut(text: &str, chars: usize) -> String {
    match text.char_indices().nth(chars) {
        Some((at, _)) => format!("{}…", &text[..at]),
        None => text.to_owned(),
    }
}

/// Runs `kind` on the snippet.
pub async fn check<R: CodeRunner>(
    runner: &R,
    kind: CheckKind,
    code: &str,
    retry_step: Duration,
) -> Result<CheckReport, ToolError> {
    let report = run_patiently(runner, &request(code, kind.task()), retry_step).await?;
    if tool_is_missing(&report) {
        return Err(ToolError::ToolMissing(kind.tool()));
    }
    match kind {
        CheckKind::Check | CheckKind::Clippy => Ok(compiler_report(kind, code, &report)),
        CheckKind::Format => format_report(&report),
        CheckKind::Miri => miri_report(code, &report),
    }
}

/// `rustup` answers "'clippy-driver' is not installed for the toolchain", and a bare image answers "not found".
fn tool_is_missing(report: &RunReport) -> bool {
    report.exit_code != Some(0)
        && (report.stderr.contains("is not installed for the toolchain")
            || report.stderr.contains(": not found")
            || report.exit_code == Some(127))
}

fn compiler_report(kind: CheckKind, code: &str, report: &RunReport) -> CheckReport {
    let mut diagnostics: Vec<Diagnostic> = report
        .stderr
        .lines()
        .filter_map(|line| serde_json::from_str::<Value>(line).ok())
        .filter_map(|message| diagnostic(code, &message))
        .collect();
    let errors = diagnostics.iter().filter(|d| d.level == "error").count();
    let warnings = diagnostics.len() - errors;
    let listed = diagnostics.len();
    diagnostics.truncate(MAX_DIAGNOSTICS);
    let note = if report.timed_out || report.output_truncated {
        Some("The check was cut short, so this list may be missing messages.".to_owned())
    } else if listed > MAX_DIAGNOSTICS {
        Some(format!(
            "Showing the first {MAX_DIAGNOSTICS} of {listed} messages."
        ))
    } else {
        None
    };
    CheckReport {
        kind,
        passed: errors == 0 && !report.timed_out && report.exit_code == Some(0),
        errors,
        warnings,
        diagnostics,
        formatting_diff: None,
        note,
    }
}

const MIRI_CLEAN: &str =
    "Miri found nothing in this one run. It checks the path the program took, not every input.";
const MIRI_UNSUPPORTED: &str = "Miri cannot run something this program does (files, the network, foreign code), so this says \
    nothing about undefined behaviour in it.";

/// What Miri said: its findings come as the compiler's do, a panic is the program's own, and a clean run is one run.
fn miri_report(code: &str, report: &RunReport) -> Result<CheckReport, ToolError> {
    if report.exit_code == Some(runner::language::NOTHING_TO_RUN) {
        return Err(ToolError::Unreadable(
            "Miri runs the code, so the snippet needs a `fn main` or a `#[test]`".to_owned(),
        ));
    }
    let mut checked = compiler_report(CheckKind::Miri, code, report);
    let unsupported = |d: &Diagnostic| d.message.starts_with("unsupported operation");
    if checked.note.is_none() {
        checked.note = if checked.passed {
            Some(MIRI_CLEAN.to_owned())
        } else if checked.diagnostics.iter().any(unsupported) {
            Some(MIRI_UNSUPPORTED.to_owned())
        } else if checked.errors == 0 {
            let said = if report.stderr.contains("panicked at") {
                &report.stderr
            } else {
                &report.stdout
            };
            Some(format!(
                "The program fails when it runs: {}",
                cut(said.trim(), MAX_TEXT_CHARS)
            ))
        } else {
            None
        };
    }
    Ok(checked)
}

/// Where the snippet itself stands in a finding inside the standard library: the nearest of its lines in the backtrace the
/// finding carries.
fn place_in_snippet(message: &Value) -> Option<(u32, u32)> {
    let children = message.get("children")?.as_array()?;
    children.iter().find_map(|child| {
        let said = child.get("message")?.as_str()?;
        let (_, place) = said.split_once(SNIPPET_FILE)?;
        let mut numbers = place
            .trim_start_matches(':')
            .split(|c: char| !c.is_ascii_digit());
        Some((numbers.next()?.parse().ok()?, numbers.next()?.parse().ok()?))
    })
}

/// One compiler message, or `None` for the summary lines (`aborting due to…`, `2 warnings emitted`) and for the
/// `--explain` hint, which say nothing about the code.
fn diagnostic(code: &str, message: &Value) -> Option<Diagnostic> {
    let level = message.get("level")?.as_str()?;
    if level != "error" && level != "warning" {
        return None;
    }
    let text = message.get("message")?.as_str()?;
    if text.starts_with("aborting due to") || text.ends_with("emitted") {
        return None;
    }
    let primary = message
        .get("spans")
        .and_then(Value::as_array)
        .and_then(|spans| {
            spans
                .iter()
                .find(|span| span.get("is_primary").and_then(Value::as_bool) == Some(true))
        });
    let elsewhere = primary
        .and_then(|span| span.get("file_name")?.as_str())
        .filter(|file| *file != SNIPPET_FILE)
        .and_then(|_| place_in_snippet(message));
    let number = |key: &str| {
        primary
            .and_then(|span| span.get(key))
            .and_then(Value::as_u64)
            .and_then(|n| u32::try_from(n).ok())
    };
    let help = message
        .get("children")
        .and_then(Value::as_array)
        .and_then(|children| {
            children
                .iter()
                .find(|child| child.get("level").and_then(Value::as_str) == Some("help"))
        })
        .and_then(|child| child.get("message")?.as_str())
        .map(|help| cut(help, MAX_TEXT_CHARS));
    Some(Diagnostic {
        level: level.to_owned(),
        code: message
            .get("code")
            .and_then(|code| code.get("code")?.as_str())
            .map(str::to_owned),
        message: cut(text, MAX_TEXT_CHARS),
        line: elsewhere
            .map(|(line, _)| line)
            .or_else(|| number("line_start")),
        column: elsewhere
            .map(|(_, column)| column)
            .or_else(|| number("column_start")),
        source: match elsewhere {
            Some((line, _)) => code.lines().nth(line.saturating_sub(1) as usize),
            None => primary.and_then(|span| span.get("text")?.get(0)?.get("text")?.as_str()),
        }
        .map(|line| cut(line.trim(), 160)),
        label: primary
            .and_then(|span| span.get("label")?.as_str())
            .map(|label| cut(label, MAX_TEXT_CHARS)),
        help,
    })
}

/// `rustfmt --check` prints the differences on stdout and exits 1; anything it says on stderr is a syntax error.
fn format_report(report: &RunReport) -> Result<CheckReport, ToolError> {
    let (passed, diff) = match report.exit_code {
        Some(0) => (true, None),
        Some(1) if !report.stdout.trim().is_empty() => {
            (false, Some(cut(report.stdout.trim_end(), MAX_DIFF_CHARS)))
        }
        _ => {
            return Err(ToolError::Unreadable(format!(
                "rustfmt could not read the snippet: {}",
                cut(report.stderr.trim(), MAX_TEXT_CHARS)
            )));
        }
    };
    Ok(CheckReport {
        kind: CheckKind::Format,
        passed,
        errors: 0,
        warnings: 0,
        diagnostics: Vec::new(),
        formatting_diff: diff,
        note: (report.timed_out || report.output_truncated)
            .then(|| "rustfmt was cut short.".to_owned()),
    })
}

// ── Timing ───────────────────────────────────────────────────────────────────

/// One container's timings: five runs of the built program, in milliseconds.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct BenchRun {
    pub timings_ms: Vec<f64>,
    pub fastest_ms: f64,
    pub median_ms: f64,
    pub slowest_ms: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct BenchReport {
    pub runs: Vec<BenchRun>,
    /// Fastest and slowest single run over both containers: the range to quote, never one number.
    pub range_ms: [f64; 2],
    /// `steady` when the two containers' middle runs are within 15% of each other; `noisy` otherwise.
    pub agreement: &'static str,
    /// What it ran on, as the container reported it.
    pub machine: String,
    /// What the numbers are and are not.
    pub caveat: &'static str,
}

const CAVEAT: &str = "Wall-clock time of the whole process, startup included, built with rustc -C opt-level=3 on one CPU of a \
    shared machine. Good for 'about this fast, within a factor', not for a claim of a few percent.";

/// Times the program in two separate containers.
pub async fn bench<R: CodeRunner>(
    runner: &R,
    code: &str,
    retry_step: Duration,
) -> Result<BenchReport, ToolError> {
    let mut runs = Vec::new();
    let mut machine = String::new();
    for _ in 0..BENCH_CONTAINERS {
        let report = run_patiently(runner, &request(code, Task::Bench), retry_step).await?;
        let (found, timed) = read_bench(&report)?;
        if machine.is_empty() {
            machine = found;
        }
        runs.push(timed);
    }
    Ok(summarise(runs, machine))
}

fn read_bench(report: &RunReport) -> Result<(String, BenchRun), ToolError> {
    if report.exit_code == Some(3) {
        return Err(ToolError::DoesNotCompile(cut(
            report.stderr.trim(),
            MAX_TEXT_CHARS * 2,
        )));
    }
    let mut machine = String::new();
    let mut timings = Vec::new();
    let mut failure = None;
    for line in report.stdout.lines() {
        let mut words = line.split_whitespace();
        match words.next() {
            Some("MACHINE") => machine = words.collect::<Vec<_>>().join(" "),
            Some("BENCH") => {
                let code: i32 = words.next().and_then(|w| w.parse().ok()).unwrap_or(-1);
                let nanos: u64 = words.next().and_then(|w| w.parse().ok()).unwrap_or(0);
                if code != 0 {
                    // 124 is `timeout`'s own status.
                    failure = Some(if code == 124 {
                        "it ran longer than eight seconds".to_owned()
                    } else {
                        format!("exit status {code}")
                    });
                } else {
                    timings.push(nanos as f64 / 1_000_000.0);
                }
            }
            _ => {}
        }
    }
    if let Some(why) = failure {
        return Err(ToolError::ProgramFails(why));
    }
    if timings.is_empty() {
        return Err(ToolError::Unreadable(
            "the timing run printed no measurements".to_owned(),
        ));
    }
    let mut sorted = timings.clone();
    sorted.sort_by(f64::total_cmp);
    let run = BenchRun {
        fastest_ms: round(sorted[0]),
        median_ms: round(sorted[sorted.len() / 2]),
        slowest_ms: round(sorted[sorted.len() - 1]),
        timings_ms: timings.into_iter().map(round).collect(),
    };
    Ok((machine, run))
}

fn round(milliseconds: f64) -> f64 {
    (milliseconds * 100.0).round() / 100.0
}

fn summarise(runs: Vec<BenchRun>, machine: String) -> BenchReport {
    let fastest = runs.iter().map(|r| r.fastest_ms).fold(f64::MAX, f64::min);
    let slowest = runs.iter().map(|r| r.slowest_ms).fold(0.0, f64::max);
    let medians: Vec<f64> = runs.iter().map(|r| r.median_ms).collect();
    let (low, high) = (
        medians.iter().copied().fold(f64::MAX, f64::min),
        medians.iter().copied().fold(0.0, f64::max),
    );
    let steady = high - low <= STEADY_WITHIN * high;
    BenchReport {
        runs,
        range_ms: [fastest, slowest],
        agreement: if steady { "steady" } else { "noisy" },
        machine,
        caveat: CAVEAT,
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use super::*;

    struct Scripted(Mutex<Vec<RunReport>>);

    impl CodeRunner for Scripted {
        async fn run(&self, _request: &RunRequest) -> Result<RunReport, CodeRunError> {
            let mut left = self.0.lock().expect("lock");
            Ok(if left.len() > 1 {
                left.remove(0)
            } else {
                left[0].clone()
            })
        }
    }

    fn report(exit: i32, stdout: &str, stderr: &str) -> RunReport {
        RunReport {
            stdout: stdout.to_owned(),
            stderr: stderr.to_owned(),
            exit_code: Some(exit),
            timed_out: false,
            output_truncated: false,
            duration_ms: 10,
        }
    }

    const MISMATCH: &str = r#"{"$message_type":"diagnostic","message":"mismatched types","code":{"code":"E0308","explanation":"long text"},"level":"error","spans":[{"line_start":2,"column_start":25,"is_primary":true,"text":[{"text":"  let x: u8 = add(1, 2);"}],"label":"expected `u8`, found `i32`"}],"children":[{"message":"you can convert an `i32` to a `u8`","level":"help","spans":[]}]}
{"$message_type":"diagnostic","message":"unused variable: `unused`","code":{"code":"unused_variables"},"level":"warning","spans":[{"line_start":2,"column_start":40,"is_primary":true,"text":[{"text":"let unused = 3;"}],"label":null}],"children":[]}
{"$message_type":"diagnostic","message":"aborting due to 1 previous error; 1 warning emitted","level":"error","spans":[],"children":[]}
{"$message_type":"diagnostic","message":"For more information about this error, try `rustc --explain E0308`.","level":"failure-note","spans":[],"children":[]}"#;

    #[tokio::test]
    async fn a_type_error_is_reported_with_its_line_label_and_help_and_the_summary_lines_are_dropped()
     {
        let runner = Scripted(Mutex::new(vec![report(1, "", MISMATCH)]));
        let result = check(&runner, CheckKind::Check, "x", Duration::ZERO)
            .await
            .expect("report");
        assert!(!result.passed);
        assert_eq!((result.errors, result.warnings), (1, 1));
        let error = &result.diagnostics[0];
        assert_eq!(error.code.as_deref(), Some("E0308"));
        assert_eq!((error.line, error.column), (Some(2), Some(25)));
        assert_eq!(error.label.as_deref(), Some("expected `u8`, found `i32`"));
        assert_eq!(
            error.help.as_deref(),
            Some("you can convert an `i32` to a `u8`")
        );
        assert_eq!(result.diagnostics.len(), 2);
    }

    #[tokio::test]
    async fn warnings_alone_still_pass() {
        let warning = MISMATCH.lines().nth(1).expect("warning line");
        let runner = Scripted(Mutex::new(vec![report(0, "", warning)]));
        let result = check(&runner, CheckKind::Clippy, "x", Duration::ZERO)
            .await
            .expect("report");
        assert!(result.passed);
        assert_eq!((result.errors, result.warnings), (0, 1));
    }

    #[tokio::test]
    async fn an_image_without_clippy_says_so_instead_of_reporting_a_clean_snippet() {
        let runner = Scripted(Mutex::new(vec![report(
            1,
            "",
            "error: 'clippy-driver' is not installed for the toolchain 'nightly'",
        )]));
        let result = check(&runner, CheckKind::Clippy, "x", Duration::ZERO).await;
        assert_eq!(result, Err(ToolError::ToolMissing("clippy-driver")));
    }

    /// Cut from what Miri 2026-12-23 writes for a freed pointer and for `std::fs::read_to_string`.
    const FREED: &str = r#"{"$message_type":"diagnostic","message":"Undefined Behavior: in-bounds pointer arithmetic failed: alloc299 has been freed, so this pointer is dangling","code":null,"level":"error","spans":[{"file_name":"/tmp/main.rs","line_start":5,"column_start":30,"is_primary":true,"text":[{"text":"    println!(\"{}\", unsafe { *p.add(1) });"}],"label":"Undefined Behavior occurred here"}],"children":[{"message":"this indicates a bug in the program","level":"help","spans":[]}]}
{"$message_type":"diagnostic","message":"aborting due to 1 previous error","code":null,"level":"error","spans":[],"children":[]}"#;
    const IN_STD: &str = r#"{"$message_type":"diagnostic","message":"unsupported operation: `open` not available when isolation is enabled","code":null,"level":"error","spans":[{"file_name":"/opt/rust/lib/rustlib/src/rust/library/std/src/sys/fs/unix.rs","line_start":1291,"column_start":36,"is_primary":true,"text":[{"text":"let fd = open64()"}],"label":"unsupported operation occurred here"}],"children":[{"message":"stack backtrace:\n0: std::fs::File::open\n    at /opt/rust/lib/rustlib/src/rust/library/std/src/fs.rs:585:9: 585:58\n1: main\n    at /tmp/main.rs:2:13: 2:50","level":"note","spans":[]}]}"#;

    async fn miri(exit: i32, stderr: &str, code: &str) -> Result<CheckReport, ToolError> {
        let runner = Scripted(Mutex::new(vec![report(exit, "", stderr)]));
        check(&runner, CheckKind::Miri, code, Duration::ZERO).await
    }

    #[tokio::test]
    async fn miri_names_the_line_with_undefined_behaviour_and_a_clean_run_is_called_one_run() {
        let found = miri(1, FREED, "x").await.expect("report");
        let clean = miri(0, "", "x").await.expect("report");

        assert!(!found.passed);
        assert_eq!((found.errors, found.diagnostics[0].line), (1, Some(5)));
        assert_eq!(found.note, None);
        assert!(clean.passed);
        assert_eq!(clean.note.as_deref(), Some(MIRI_CLEAN));
    }

    #[tokio::test]
    async fn what_miri_cannot_run_is_placed_in_the_snippet_and_not_called_a_bug() {
        let code = "fn main() {\n    let f = std::fs::read_to_string(\"a\");\n}";
        let found = miri(1, IN_STD, code).await.expect("report");

        assert_eq!(found.diagnostics[0].line, Some(2));
        assert_eq!(
            found.diagnostics[0].source.as_deref(),
            Some("let f = std::fs::read_to_string(\"a\");")
        );
        assert_eq!(found.note.as_deref(), Some(MIRI_UNSUPPORTED));
    }

    #[tokio::test]
    async fn a_panic_is_told_from_a_finding_and_a_snippet_with_nothing_to_run_is_refused() {
        let panicked = miri(
            101,
            "thread 'main' panicked at /tmp/main.rs:1:54:\nindex out of bounds",
            "x",
        )
        .await
        .expect("report");

        assert!(!panicked.passed);
        assert!(panicked.note.expect("note").contains("index out of bounds"));
        assert!(matches!(
            miri(runner::language::NOTHING_TO_RUN, "", "x").await,
            Err(ToolError::Unreadable(_))
        ));
        assert_eq!(
            miri(127, "sh: 1: miri: not found", "x").await,
            Err(ToolError::ToolMissing("miri"))
        );
    }

    #[tokio::test]
    async fn rustfmt_exit_one_with_a_diff_is_unformatted_and_without_one_is_a_syntax_error() {
        let diff = "Diff in /tmp/main.rs:1:\n-fn main(){}\n+fn main() {}\n";
        let runner = Scripted(Mutex::new(vec![report(1, diff, "")]));
        let unformatted = check(&runner, CheckKind::Format, "x", Duration::ZERO)
            .await
            .expect("report");
        assert!(!unformatted.passed);
        assert!(
            unformatted
                .formatting_diff
                .expect("diff")
                .contains("+fn main() {}")
        );

        let broken = Scripted(Mutex::new(vec![report(1, "", "error: expected item")]));
        assert!(matches!(
            check(&broken, CheckKind::Format, "x", Duration::ZERO).await,
            Err(ToolError::Unreadable(_))
        ));
        let clean = Scripted(Mutex::new(vec![report(0, "", "")]));
        assert!(
            check(&clean, CheckKind::Format, "x", Duration::ZERO)
                .await
                .expect("report")
                .passed
        );
    }

    fn timing(medians: [&str; 5]) -> RunReport {
        let lines: String = medians.iter().map(|ns| format!("BENCH 0 {ns}\n")).collect();
        report(0, &format!("MACHINE 4 x86_64 Xeon\n{lines}"), "")
    }

    #[tokio::test]
    async fn a_timing_gives_a_range_over_two_containers_and_the_machine() {
        let runner = Scripted(Mutex::new(vec![
            timing(["10000000", "11000000", "10500000", "10200000", "12000000"]),
            timing(["10100000", "10900000", "10600000", "10300000", "11800000"]),
        ]));
        let result = bench(&runner, "x", Duration::ZERO).await.expect("report");
        assert_eq!(result.runs.len(), 2);
        assert_eq!(result.range_ms, [10.0, 12.0]);
        assert_eq!(result.agreement, "steady");
        assert_eq!(result.machine, "4 x86_64 Xeon");
    }

    #[tokio::test]
    async fn two_containers_that_disagree_by_a_third_are_called_noisy() {
        let runner = Scripted(Mutex::new(vec![
            timing(["10000000"; 5]),
            timing(["15000000"; 5]),
        ]));
        let result = bench(&runner, "x", Duration::ZERO).await.expect("report");
        assert_eq!(result.agreement, "noisy");
    }

    #[tokio::test]
    async fn a_program_that_does_not_build_or_fails_is_not_timed() {
        let broken = Scripted(Mutex::new(vec![report(
            3,
            "",
            "error[E0425]: cannot find value",
        )]));
        assert!(matches!(
            bench(&broken, "x", Duration::ZERO).await,
            Err(ToolError::DoesNotCompile(_))
        ));
        let slow = Scripted(Mutex::new(vec![report(
            0,
            "MACHINE 1 x\nBENCH 124 8000000000\n",
            "",
        )]));
        assert!(matches!(
            bench(&slow, "x", Duration::ZERO).await,
            Err(ToolError::ProgramFails(_))
        ));
    }
}
