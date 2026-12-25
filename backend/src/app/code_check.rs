//! Testing the runnable code blocks of a draft (docs/AGENT-PLAN.md §34 W4).
//!
//! Each runnable block runs twice in the sandbox, so output that changes between runs is called flaky instead of
//! passing by luck. When the post says what the block prints (a following `output` fence or trailing
//! `// Output:` comment lines) the first run's output must match it. A failing block can be fixed in at most three
//! model rounds, each candidate run by the same rules before it is offered. Tests a block or project holds run after it
//! (`#[test]`, `unittest`), since the page's own Run would never start them.

use std::time::Duration;

use render::{CodeBlock, CodeEntry, RunnableEntry, RunnableProject, RunnableSource};
use runner::{Language, Project, ProjectFile, RunRequest, Task};
use serde::{Deserialize, Serialize};

use crate::app::ports::{
    AiMessage, AiRequest, CodeRunError, CodeRunner, Role, RunReport, TextModel,
};

/// How many times a busy sandbox is asked again before the block is reported as waiting.
const BUSY_RETRIES: u32 = 5;
/// The first pause after "busy"; each retry waits one step longer.
pub const BUSY_STEP: Duration = Duration::from_millis(400);
/// Rounds of fixing before the loop gives up (the board's "round 3 of 3").
pub const MAX_FIX_ROUNDS: usize = 3;
/// A candidate longer than this is not a fixed block but a rewritten post.
const MAX_CANDIDATE_CHARS: usize = 20_000;
/// What of a failure the model is shown.
const FAILURE_CHARS_FOR_MODEL: usize = 2_000;
const FIX_MAX_TOKENS: u32 = 2_500;

// ── What to run ──────────────────────────────────────────────────────────────

/// Why a runnable source cannot be handed to the sandbox.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum RequestProblem {
    #[error("{0} blocks can't be run")]
    UnsupportedLanguage(String),
    #[error("This project can't be run: {0}.")]
    Project(String),
}

/// The sandbox request for a block or project exactly as the page wrote it.
pub fn run_request(source: RunnableSource) -> Result<RunRequest, RequestProblem> {
    match source {
        RunnableSource::Block(block) => {
            let language = Language::from_fence_token(&block.language)
                .ok_or(RequestProblem::UnsupportedLanguage(block.language))?;
            Ok(RunRequest {
                language,
                code: block.code,
                project: None,
                task: Task::Run,
            })
        }
        RunnableSource::Project(project) => {
            let language = Language::from_fence_token(&project.language)
                .ok_or(RequestProblem::UnsupportedLanguage(project.language))?;
            let project = Project {
                entry: project.entry,
                files: project
                    .files
                    .into_iter()
                    .map(|(path, content)| ProjectFile { path, content })
                    .collect(),
            };
            if let Some(problem) = project.problem() {
                return Err(RequestProblem::Project(problem.to_owned()));
            }
            Ok(RunRequest {
                language,
                code: String::new(),
                project: Some(project),
                task: Task::Run,
            })
        }
    }
}

// ── Expected output ──────────────────────────────────────────────────────────

/// What the post says the block prints: the fence right after it when that is an `output` or `expected` fence,
/// otherwise trailing `// Output:` / `# Output:` comment lines inside the block. `None` when the post says nothing,
/// in which case only a clean exit is required.
pub fn expected_output(code: &str, next_fence: Option<&CodeBlock>) -> Option<String> {
    let fenced = next_fence.filter(|fence| {
        let language = fence.language.to_ascii_lowercase();
        language == "output" || language == "expected"
    });
    match fenced {
        Some(fence) => Some(fence.code.clone()),
        None => trailing_comment_output(code),
    }
    .filter(|expected| !expected.trim().is_empty())
}

const COMMENT_PREFIXES: [&str; 2] = ["//", "#"];

/// The lines under a closing `// Output:` marker, when nothing but that comment follows the code.
fn trailing_comment_output(code: &str) -> Option<String> {
    let lines: Vec<&str> = code.lines().collect();
    let end = lines.iter().rposition(|line| !line.trim().is_empty())? + 1;
    let mut prefix: Option<&str> = None;
    let mut payload: Vec<&str> = Vec::new();
    for line in lines[..end].iter().rev() {
        let trimmed = line.trim_start();
        let this = COMMENT_PREFIXES
            .iter()
            .find(|candidate| trimmed.starts_with(**candidate))?;
        if *prefix.get_or_insert(this) != *this {
            return None;
        }
        let text = &trimmed[this.len()..];
        if let Some(first_line) = after_marker(text) {
            if !first_line.is_empty() {
                payload.push(first_line);
            }
            payload.reverse();
            return Some(payload.join("\n"));
        }
        payload.push(text.strip_prefix(' ').unwrap_or(text).trim_end());
    }
    None
}

/// What follows `Output:` / `Expected:` / `Expected output:` on a comment line, or `None` when it is no such marker.
fn after_marker(comment: &str) -> Option<&str> {
    let text = comment.trim();
    let lowered = text.to_ascii_lowercase();
    ["expected output:", "expected:", "output:"]
        .iter()
        .find(|marker| lowered.starts_with(**marker))
        .map(|marker| text[marker.len()..].trim())
}

/// The first line where two outputs differ, 1-based.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Mismatch {
    pub line: usize,
    pub expected: String,
    pub actual: String,
}

fn normalised_lines(text: &str) -> Vec<&str> {
    let mut lines: Vec<&str> = text.lines().map(str::trim_end).collect();
    while lines.last().is_some_and(|line| line.is_empty()) {
        lines.pop();
    }
    lines
}

/// Compares ignoring trailing spaces and blank lines at the end, nothing else.
pub fn compare_output(expected: &str, actual: &str) -> Option<Mismatch> {
    let (expected, actual) = (normalised_lines(expected), normalised_lines(actual));
    (0..expected.len().max(actual.len())).find_map(|at| {
        let (want, got) = (
            expected.get(at).copied().unwrap_or(""),
            actual.get(at).copied().unwrap_or(""),
        );
        (want != got).then(|| Mismatch {
            line: at + 1,
            expected: want.to_owned(),
            actual: got.to_owned(),
        })
    })
}

// ── Testing one job ──────────────────────────────────────────────────────────

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Status {
    Passed,
    Failed,
    /// Two runs of the same code gave different results.
    Flaky,
    /// The sandbox cannot run this block at all.
    Skipped,
    /// No sandbox slot came free in time; ask again.
    Busy,
    /// The runner is not there or could not run the code.
    Unavailable,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum FailureReason {
    Exit,
    Timeout,
    OutputCap,
    Mismatch,
    /// It runs, and a test it holds fails.
    Tests,
}

/// The result of running one request under the rules above.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Tested {
    pub status: Status,
    pub reason: Option<FailureReason>,
    /// One or two runs, in order. Two when the flake check could start.
    pub runs: Vec<RunReport>,
    pub mismatch: Option<Mismatch>,
    /// The run of the tests the code holds, when it holds any that a plain run does not start.
    pub tests: Option<RunReport>,
    /// A sentence for the owner when the status needs one (skipped, busy, unavailable, one run only).
    pub message: Option<String>,
}

impl Tested {
    fn without_runs(status: Status, message: String) -> Self {
        Self {
            status,
            reason: None,
            runs: Vec::new(),
            mismatch: None,
            tests: None,
            message: Some(message),
        }
    }
}

/// Runs, waiting a little and asking again while the sandbox is busy.
pub(crate) async fn run_patiently<R: CodeRunner>(
    runner: &R,
    request: &RunRequest,
    retry_step: Duration,
) -> Result<RunReport, CodeRunError> {
    let mut asked = 0;
    loop {
        match runner.run(request).await {
            Err(CodeRunError::Busy) if asked < BUSY_RETRIES => {
                asked += 1;
                tokio::time::sleep(retry_step * asked).await;
            }
            other => return other,
        }
    }
}

fn same_result(first: &RunReport, second: &RunReport) -> bool {
    (first.exit_code, first.timed_out, &first.stdout)
        == (second.exit_code, second.timed_out, &second.stdout)
}

fn judge(
    report: &RunReport,
    expected: Option<&str>,
) -> (Status, Option<FailureReason>, Option<Mismatch>) {
    let failed = |reason| (Status::Failed, Some(reason), None);
    if report.timed_out {
        return failed(FailureReason::Timeout);
    }
    if report.output_truncated {
        return failed(FailureReason::OutputCap);
    }
    if report.exit_code != Some(0) {
        return failed(FailureReason::Exit);
    }
    match expected.and_then(|expected| compare_output(expected, &report.stdout)) {
        Some(mismatch) => (
            Status::Failed,
            Some(FailureReason::Mismatch),
            Some(mismatch),
        ),
        None => (Status::Passed, None, None),
    }
}

/// The text of everything the request would run.
fn sources(request: &RunRequest) -> Vec<&str> {
    match &request.project {
        Some(project) => project.files.iter().map(|f| f.content.as_str()).collect(),
        None => vec![request.code.as_str()],
    }
}

/// Whether the code holds tests that running it does not start.
fn holds_unrun_tests(request: &RunRequest) -> bool {
    let holds = |needle: &str| sources(request).iter().any(|text| text.contains(needle));
    let has_test_file = request.project.as_ref().is_some_and(|project| {
        project
            .files
            .iter()
            .any(|file| request.language.is_test_file(&file.path))
    });
    match request.language {
        Language::Rust => holds("#[test]"),
        Language::Python => has_test_file || (holds("TestCase") && !holds("unittest.main(")),
        // `node:test` runs by itself wherever a file that uses it runs.
        Language::JavaScript => has_test_file,
        Language::Go | Language::Shell => false,
    }
}

/// `node:test` prints how long each test took, so its output never repeats and only the exit code can be compared.
fn prints_timings(request: &RunRequest) -> bool {
    request.language == Language::JavaScript
        && sources(request)
            .iter()
            .any(|text| text.contains("node:test"))
}

/// Runs `request` twice (once when the first run timed out or the second cannot start) and says what happened.
pub async fn test_request<R: CodeRunner>(
    runner: &R,
    request: &RunRequest,
    expected: Option<&str>,
    retry_step: Duration,
) -> Tested {
    let first = match run_patiently(runner, request, retry_step).await {
        Ok(report) => report,
        Err(CodeRunError::Busy) => {
            return Tested::without_runs(
                Status::Busy,
                "The sandbox stayed busy. Test again in a moment.".to_owned(),
            );
        }
        Err(error) => return Tested::without_runs(Status::Unavailable, error.to_string()),
    };
    // A run that was killed would only be killed again; spending another budget slot on it learns nothing.
    let second = if first.timed_out || first.output_truncated {
        None
    } else {
        run_patiently(runner, request, retry_step).await.ok()
    };
    let repeats = |second: &RunReport| {
        if prints_timings(request) {
            first.exit_code == second.exit_code
        } else {
            same_result(&first, second)
        }
    };
    let (status, reason, mismatch) = match &second {
        Some(second) if !repeats(second) => (Status::Flaky, None, None),
        _ => judge(&first, expected),
    };
    let message = (second.is_none() && !first.timed_out && !first.output_truncated)
        .then(|| "The second run could not start, so the flake check was skipped.".to_owned());
    let ran = Tested {
        status,
        reason,
        runs: std::iter::once(first).chain(second).collect(),
        mismatch,
        tests: None,
        message,
    };
    if ran.status == Status::Passed && holds_unrun_tests(request) {
        with_tests(runner, request, ran, retry_step).await
    } else {
        ran
    }
}

/// Runs the tests of code that already runs clean. Tests that could not start leave the result as it was, and say so.
async fn with_tests<R: CodeRunner>(
    runner: &R,
    request: &RunRequest,
    ran: Tested,
    retry_step: Duration,
) -> Tested {
    let tested = run_tests(runner, request, retry_step).await;
    match tested.status {
        Status::Passed | Status::Failed => Tested {
            status: tested.status,
            reason: tested.reason,
            tests: tested.tests,
            ..ran
        },
        _ => Tested {
            message: Some(format!(
                "It runs, but its tests could not be started: {}",
                tested.message.unwrap_or_default()
            )),
            ..ran
        },
    }
}

/// Runs only the tests the source holds, once, with the language's own test runner.
pub async fn run_tests<R: CodeRunner>(
    runner: &R,
    request: &RunRequest,
    retry_step: Duration,
) -> Tested {
    if !request.language.has_tests() {
        return Tested::without_runs(
            Status::Skipped,
            "Only Rust, Python and JavaScript tests can be run here.".to_owned(),
        );
    }
    let request = RunRequest {
        task: Task::Test,
        ..request.clone()
    };
    match run_patiently(runner, &request, retry_step).await {
        Ok(report) => {
            let (status, reason) = match judge(&report, None) {
                (Status::Failed, Some(FailureReason::Exit), _) => {
                    (Status::Failed, Some(FailureReason::Tests))
                }
                (status, reason, _) => (status, reason),
            };
            Tested {
                status,
                reason,
                runs: Vec::new(),
                mismatch: None,
                tests: Some(report),
                message: None,
            }
        }
        Err(CodeRunError::Busy) => Tested::without_runs(
            Status::Busy,
            "The sandbox stayed busy. Test again in a moment.".to_owned(),
        ),
        Err(error) => Tested::without_runs(Status::Unavailable, error.to_string()),
    }
}

/// What testing one runnable block of the draft found.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct BlockOutcome {
    /// The block's number among the draft's runnable blocks.
    pub block: usize,
    pub language: String,
    pub expected: Option<String>,
    #[serde(flatten)]
    pub tested: Tested,
}

fn language_of(source: &RunnableSource) -> String {
    match source {
        RunnableSource::Block(block) => block.language.clone(),
        RunnableSource::Project(project) => project.language.clone(),
    }
}

/// The code that starts the program: the block itself, or the entry file of a project.
fn main_code(source: &RunnableSource) -> &str {
    match source {
        RunnableSource::Block(block) => &block.code,
        RunnableSource::Project(project) => project
            .files
            .iter()
            .find(|(path, _)| *path == project.entry)
            .map_or("", |(_, content)| content),
    }
}

/// What a program is, however the page shows it: a block, and a project of that one file, are the same one.
#[derive(PartialEq, Eq)]
struct Program<'a> {
    language: String,
    /// Paths and contents; the path of a lone file does not matter and is empty.
    files: Vec<(&'a str, &'a str)>,
}

fn program(source: &RunnableSource) -> Program<'_> {
    let files = match source {
        RunnableSource::Block(block) => vec![("", block.code.trim_end())],
        RunnableSource::Project(project) => match project.files.as_slice() {
            [(_, only)] => vec![("", only.trim_end())],
            files => files
                .iter()
                .map(|(path, content)| (path.as_str(), content.trim_end()))
                .collect(),
        },
    };
    Program {
        language: language_of(source),
        files,
    }
}

/// Shorter code, such as a command, may well stand in a post more than once.
const LEAST_LINES_OF_A_PROGRAM: usize = 5;

/// The line of `before` where a program stands that `after` holds once more: a change that was to turn it into something else
/// has put a second one beside it.
pub fn repeated_program(before: &str, after: &str) -> Option<usize> {
    let (had, has) = (render::code_entries(before), render::code_entries(after));
    let count = |entries: &[CodeEntry], source: &RunnableSource| {
        entries
            .iter()
            .filter(|entry| program(&entry.source) == program(source))
            .count()
    };
    had.iter()
        .filter(|entry| main_code(&entry.source).trim().lines().count() >= LEAST_LINES_OF_A_PROGRAM)
        .find(|entry| count(&has, &entry.source) > count(&had, &entry.source))
        .map(|entry| entry.line)
}

/// Tests the `index`-th runnable block of a draft.
pub async fn test_block<R: CodeRunner>(
    runner: &R,
    index: usize,
    entry: &RunnableEntry,
    retry_step: Duration,
) -> BlockOutcome {
    let language = language_of(&entry.source);
    let expected = expected_output(main_code(&entry.source), entry.next_fence.as_ref());
    let request = match run_request(entry.source.clone()) {
        Ok(request) => request,
        Err(problem) => {
            return BlockOutcome {
                block: index,
                language,
                expected: None,
                tested: Tested::without_runs(Status::Skipped, problem.to_string()),
            };
        }
    };
    let tested = test_request(runner, &request, expected.as_deref(), retry_step).await;
    BlockOutcome {
        block: index,
        language,
        expected,
        tested,
    }
}

// ── Trying code from a saved document ────────────────────────────────────────

/// What to run in place of what the document holds. Nothing here is saved.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Candidate {
    /// The whole block, for a lone block.
    #[serde(default)]
    pub code: Option<String>,
    /// The files that change or are new, for a project; the others stay as the document has them.
    #[serde(default)]
    pub files: Vec<ProjectFile>,
}

impl Candidate {
    pub fn is_empty(&self) -> bool {
        self.code.is_none() && self.files.is_empty()
    }
}

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum CandidateProblem {
    #[error("this is one block: send its new text as `code`, not `files`")]
    FilesForABlock,
    #[error("this is a project: send the files that change as `files`, not `code`")]
    CodeForAProject,
}

/// The document's code with the candidate's changes laid over it.
pub fn with_candidate(
    source: RunnableSource,
    candidate: Candidate,
) -> Result<RunnableSource, CandidateProblem> {
    match source {
        RunnableSource::Block(block) if candidate.files.is_empty() => {
            Ok(RunnableSource::Block(CodeBlock {
                code: candidate.code.unwrap_or(block.code),
                ..block
            }))
        }
        RunnableSource::Block(_) => Err(CandidateProblem::FilesForABlock),
        RunnableSource::Project(_) if candidate.code.is_some() => {
            Err(CandidateProblem::CodeForAProject)
        }
        RunnableSource::Project(project) => {
            let mut files = project.files;
            for changed in candidate.files {
                match files.iter_mut().find(|(path, _)| *path == changed.path) {
                    Some((_, content)) => *content = changed.content,
                    None => files.push((changed.path, changed.content)),
                }
            }
            Ok(RunnableSource::Project(RunnableProject {
                files,
                ..project
            }))
        }
    }
}

/// Runs a block or project of a document by the rules of [`test_block`], whether or not its page has a Run button. With
/// `only_tests` just the tests in it run, so a snippet with no `main` can be tried too.
pub async fn try_code<R: CodeRunner>(
    runner: &R,
    index: usize,
    entry: CodeEntry,
    only_tests: bool,
    retry_step: Duration,
) -> BlockOutcome {
    if !only_tests {
        let entry = RunnableEntry {
            source: entry.source,
            next_fence: entry.next_fence,
        };
        return test_block(runner, index, &entry, retry_step).await;
    }
    let language = language_of(&entry.source);
    let tested = match run_request(entry.source) {
        Ok(request) => run_tests(runner, &request, retry_step).await,
        Err(problem) => Tested::without_runs(Status::Skipped, problem.to_string()),
    };
    BlockOutcome {
        block: index,
        language,
        expected: None,
        tested,
    }
}

// ── A proposed demo ──────────────────────────────────────────────────────────

/// More demos than this in one proposal is a rewrite of the post, and would hold the sandbox for minutes.
const MAX_DEMOS_PER_PROPOSAL: usize = 3;

/// Why a change that writes runnable code may not be shown to the owner (docs/AGENT-PLAN.md §34 W12).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", content = "why", rename_all = "snake_case")]
pub enum DemoProblem {
    /// The code is at fault: the model is told this and may try again.
    Fails(String),
    /// Nothing was learnt about the code: there is no sandbox, or it cannot run now.
    Unchecked(String),
}

/// What the sandbox made of the runnable code a change writes.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ProposalReport {
    /// The runnable blocks that ran and passed.
    pub ran: usize,
    pub problem: Option<DemoProblem>,
}

/// Whether the code says what it should do, so that a clean exit is not the only thing checked. Tests count: the check
/// runs them after the program.
fn states_its_check(entry: &RunnableEntry) -> bool {
    if expected_output(main_code(&entry.source), entry.next_fence.as_ref()).is_some() {
        return true;
    }
    let sources: Vec<&str> = program(&entry.source)
        .files
        .into_iter()
        .map(|(_, content)| content)
        .collect();
    let holds = |needle: &str| sources.iter().any(|source| source.contains(needle));
    match Language::from_fence_token(&language_of(&entry.source)) {
        Some(Language::Rust) => ["assert!(", "assert_eq!(", "assert_ne!("]
            .into_iter()
            .any(holds),
        Some(Language::Python) => {
            holds("TestCase")
                || sources
                    .iter()
                    .flat_map(|source| source.lines())
                    .any(|line| line.trim_start().starts_with("assert "))
        }
        Some(Language::JavaScript) => ["assert(", "assert.", "node:test"].into_iter().any(holds),
        Some(Language::Go | Language::Shell) | None => false,
    }
}

/// What a test of the block would run and compare against; a fence that merely follows it is not part of that.
fn tested_form(entry: &RunnableEntry) -> (Program<'_>, Option<String>) {
    (
        program(&entry.source),
        expected_output(main_code(&entry.source), entry.next_fence.as_ref()),
    )
}

/// The runnable blocks of `after` whose program is not in `before` as it stands.
pub fn written_demos<'a>(
    before: &[RunnableEntry],
    after: &'a [RunnableEntry],
) -> Vec<&'a RunnableEntry> {
    let known: Vec<_> = before.iter().map(tested_form).collect();
    after
        .iter()
        .filter(|entry| !known.contains(&tested_form(entry)))
        .collect()
}

/// Runs the runnable code that `proposed` writes and `replaced` did not hold, and says whether the change may be
/// shown. A new demo must say what it should do (an expected output, or assertions) and needs a sandbox; a change to
/// code that was already runnable is run when there is a sandbox and left to the owner's own test when there is none.
pub async fn check_proposal<R: CodeRunner>(
    runner: Option<&R>,
    replaced: &str,
    proposed: &str,
    retry_step: Duration,
) -> ProposalReport {
    let before = render::runnable_entries(replaced);
    let after = render::runnable_entries(proposed);
    let adds_a_demo = after.len() > before.len();
    let written = written_demos(&before, &after);
    let refused = |problem| ProposalReport {
        ran: 0,
        problem: Some(problem),
    };
    if written.is_empty() {
        return ProposalReport {
            ran: 0,
            problem: None,
        };
    }
    if written.len() > MAX_DEMOS_PER_PROPOSAL {
        return refused(DemoProblem::Fails(format!(
            "It writes {} runnable blocks; write at most {MAX_DEMOS_PER_PROPOSAL} at a time.",
            written.len()
        )));
    }
    if adds_a_demo && written.iter().any(|entry| !states_its_check(entry)) {
        return refused(DemoProblem::Fails(
            "A runnable demo has to check itself: end it with `// Output:` comment lines (`# Output:` in Python and \
             shell), or put an ```output fence saying what it prints right after it (after the closing `:::` of a \
             project, not among its files), or assert what it should do, in the program or in tests beside it."
                .to_owned(),
        ));
    }
    let Some(runner) = runner else {
        return if adds_a_demo {
            refused(DemoProblem::Unchecked(
                "Running code isn't set up on this site, so a runnable demo can't be checked. Ask for it without Run."
                    .to_owned(),
            ))
        } else {
            ProposalReport {
                ran: 0,
                problem: None,
            }
        };
    };
    let mut ran = 0;
    for (index, entry) in written.into_iter().enumerate() {
        let outcome = test_block(runner, index, entry, retry_step).await;
        match outcome.tested.status {
            Status::Passed => ran += 1,
            Status::Failed | Status::Flaky | Status::Skipped => {
                return refused(DemoProblem::Fails(failure_text(&outcome.tested)));
            }
            Status::Busy | Status::Unavailable => {
                return refused(DemoProblem::Unchecked(
                    outcome.tested.message.unwrap_or_default(),
                ));
            }
        }
    }
    ProposalReport { ran, problem: None }
}

// ── The fix loop ─────────────────────────────────────────────────────────────

/// One earlier try of the loop: the code that was run and why it still failed. The editor keeps these between rounds,
/// so the server holds no state, and the rounds are counted from them.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Attempt {
    pub code: String,
    pub error: String,
}

/// Which round the loop is in, from the attempts made so far.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NextRound {
    Ask { round: usize },
    Exhausted,
}

pub fn next_round(attempts: &[Attempt]) -> NextRound {
    if attempts.len() >= MAX_FIX_ROUNDS {
        NextRound::Exhausted
    } else {
        NextRound::Ask {
            round: attempts.len() + 1,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum FixState {
    /// The candidate ran clean (and printed what the post says it prints).
    Passes,
    /// The candidate still fails; `failure` says how, and the next round can try again.
    StillFailing,
    /// The block passes as it stands, so there is nothing to fix.
    AlreadyPasses,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct FixRound {
    pub round: usize,
    pub rounds_left: usize,
    pub state: FixState,
    /// The block's code to show and, when it passes, to accept.
    pub code: String,
    /// Why this candidate still fails, in the words the next round is shown.
    pub failure: Option<String>,
}

#[derive(Debug, thiserror::Error)]
pub enum FixError {
    /// Only lone blocks are fixed: a project's files depend on each other.
    #[error("{0}")]
    NotOffered(String),
    #[error("Three rounds were already used.")]
    Exhausted,
    #[error("The assistant could not be asked: {0}")]
    ModelFailed(String),
    #[error("The assistant's answer had no usable code: {0}")]
    NoUsableCandidate(&'static str),
    #[error("{0}")]
    Sandbox(CodeRunError),
}

/// A sentence of what went wrong, the same words for the model and for the owner.
pub fn failure_text(tested: &Tested) -> String {
    if let (Some(reason), Some(tests)) = (tested.reason, &tested.tests) {
        let head = match reason {
            FailureReason::Tests => "A test fails.",
            FailureReason::Timeout => "The tests ran out of time.",
            _ => "The tests printed too much and were stopped.",
        };
        // Rust and Node name the failing test on stdout, Python on stderr; a build error is always on stderr.
        let said = format!("{}\n{}", tests.stderr.trim(), tests.stdout.trim());
        return format!(
            "{head}\n{}",
            last_chars(said.trim(), FAILURE_CHARS_FOR_MODEL)
        );
    }
    let Some(first) = tested.runs.first() else {
        return tested.message.clone().unwrap_or_default();
    };
    let head = match (tested.status, tested.reason) {
        (Status::Flaky, _) => "Two runs gave different results.".to_owned(),
        (_, Some(FailureReason::Timeout)) => "The block ran out of time.".to_owned(),
        (_, Some(FailureReason::OutputCap)) => {
            "The block printed too much and was stopped.".to_owned()
        }
        (_, Some(FailureReason::Mismatch)) => tested.mismatch.as_ref().map_or_else(
            || "The output differs from the expected output.".to_owned(),
            |m| {
                format!(
                    "Output line {} is {:?} but the post says {:?}.",
                    m.line, m.actual, m.expected
                )
            },
        ),
        _ => format!(
            "The block exited with code {}.",
            first.exit_code.map_or("?".to_owned(), |c| c.to_string())
        ),
    };
    let tail = last_chars(first.stderr.trim(), FAILURE_CHARS_FOR_MODEL);
    if tail.is_empty() {
        head
    } else {
        format!("{head}\n{tail}")
    }
}

fn last_chars(text: &str, count: usize) -> &str {
    let skip = text.chars().count().saturating_sub(count);
    text.char_indices()
        .nth(skip)
        .map_or("", |(at, _)| &text[at..])
}

const FIX_SYSTEM: &str = "You fix ONE failing code block from a technical blog post. The block runs in a sandbox with no network, \
    a read-only disk and only the language's standard library. Change as little as possible and keep the block's purpose. \
    If the block ends in comment lines that start with Output: or Expected:, keep them exactly as they are: they are what \
    the post says the program prints. Reply with ONLY the complete corrected code inside one fenced code block, then nothing.";

fn fix_prompt(
    language: &str,
    original: &str,
    failure: &str,
    expected: Option<&str>,
    attempts: &[Attempt],
) -> String {
    let mut prompt = format!(
        "Language: {language}\n\nThe block as written:\n```\n{original}\n```\n\nWhat happened when it ran:\n{failure}\n"
    );
    if let Some(expected) = expected {
        prompt.push_str(&format!(
            "\nThe post says it prints:\n```\n{expected}\n```\n"
        ));
    }
    for (number, attempt) in attempts.iter().enumerate() {
        prompt.push_str(&format!(
            "\nEarlier attempt {} did not work:\n```\n{}\n```\nIt failed with:\n{}\n",
            number + 1,
            attempt.code,
            last_chars(attempt.error.trim(), FAILURE_CHARS_FOR_MODEL),
        ));
    }
    prompt
}

/// The code of the first fenced block in the model's reply.
fn candidate_code(reply: &str) -> Option<String> {
    let opening = reply.find("```")?;
    let after_info = reply[opening + 3..].find('\n')? + opening + 4;
    let closing = reply[after_info..].find("```")? + after_info;
    Some(reply[after_info..closing].trim_end().to_owned())
}

pub(crate) fn usable_candidate(
    reply: &str,
    original: &str,
    attempts: &[Attempt],
) -> Result<String, FixError> {
    let code = candidate_code(reply).ok_or(FixError::NoUsableCandidate("no fenced code block"))?;
    if code.trim().is_empty() {
        return Err(FixError::NoUsableCandidate("the block was empty"));
    }
    if code.chars().count() > MAX_CANDIDATE_CHARS {
        return Err(FixError::NoUsableCandidate(
            "the block was far longer than the original",
        ));
    }
    let seen = |known: &str| known.trim_end() == code.trim_end();
    if seen(original) || attempts.iter().any(|attempt| seen(&attempt.code)) {
        return Err(FixError::NoUsableCandidate(
            "it repeated a version already tried",
        ));
    }
    Ok(code)
}

/// One round of the fix loop for the `index`-th runnable block: ask for a corrected block, run it under the same rules
/// as a test, and say whether it passes. Nothing is applied; the owner accepts the diff in the editor.
pub async fn fix_round<R: CodeRunner, M: TextModel>(
    runner: &R,
    model: &M,
    entry: &RunnableEntry,
    attempts: &[Attempt],
    retry_step: Duration,
) -> Result<FixRound, FixError> {
    let NextRound::Ask { round } = next_round(attempts) else {
        return Err(FixError::Exhausted);
    };
    let RunnableSource::Block(block) = &entry.source else {
        return Err(FixError::NotOffered(
            "A project is fixed by hand: its files depend on each other.".to_owned(),
        ));
    };
    let request = run_request(entry.source.clone())
        .map_err(|problem| FixError::NotOffered(problem.to_string()))?;
    let expected = expected_output(&block.code, entry.next_fence.as_ref());

    let failure = match attempts.first() {
        Some(_) => attempts
            .last()
            .map(|attempt| attempt.error.clone())
            .unwrap_or_default(),
        None => {
            let tested = test_request(runner, &request, expected.as_deref(), retry_step).await;
            match tested.status {
                Status::Passed => {
                    return Ok(FixRound {
                        round,
                        rounds_left: MAX_FIX_ROUNDS - round,
                        state: FixState::AlreadyPasses,
                        code: block.code.clone(),
                        failure: None,
                    });
                }
                Status::Busy | Status::Unavailable | Status::Skipped => {
                    return Err(FixError::Sandbox(CodeRunError::Unavailable(failure_text(
                        &tested,
                    ))));
                }
                Status::Failed | Status::Flaky => failure_text(&tested),
            }
        }
    };

    let answer = model
        .complete(AiRequest {
            messages: vec![
                AiMessage {
                    role: Role::System,
                    content: FIX_SYSTEM.to_owned(),
                },
                AiMessage {
                    role: Role::User,
                    content: fix_prompt(
                        &block.language,
                        &block.code,
                        &failure,
                        expected.as_deref(),
                        attempts,
                    ),
                },
            ],
            max_tokens: FIX_MAX_TOKENS,
        })
        .await
        .map_err(|error| FixError::ModelFailed(error.to_string()))?;
    let code = usable_candidate(&answer.text, &block.code, attempts)?;

    let candidate = RunRequest {
        code: code.clone(),
        ..request
    };
    let candidate_expected = expected_output(&code, None).or(expected);
    let tested = test_request(
        runner,
        &candidate,
        candidate_expected.as_deref(),
        retry_step,
    )
    .await;
    let (state, failure) = match tested.status {
        Status::Passed => (FixState::Passes, None),
        Status::Busy | Status::Unavailable | Status::Skipped => {
            return Err(FixError::Sandbox(CodeRunError::Unavailable(failure_text(
                &tested,
            ))));
        }
        Status::Failed | Status::Flaky => (FixState::StillFailing, Some(failure_text(&tested))),
    };
    Ok(FixRound {
        round,
        rounds_left: MAX_FIX_ROUNDS - round,
        state,
        code,
        failure,
    })
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use super::*;
    use crate::app::ports::{AiUsage, ModelAnswer};
    use crate::error::AppError;

    fn code(language: &str, body: &str) -> CodeBlock {
        CodeBlock {
            language: language.to_owned(),
            filename: None,
            code: body.to_owned(),
            runnable: true,
        }
    }

    fn entry(language: &str, body: &str, next: Option<CodeBlock>) -> RunnableEntry {
        RunnableEntry {
            source: RunnableSource::Block(code(language, body)),
            next_fence: next,
        }
    }

    fn report(stdout: &str, exit: i32) -> RunReport {
        RunReport {
            stdout: stdout.to_owned(),
            stderr: if exit == 0 {
                String::new()
            } else {
                "thread 'main' panicked at src/main.rs:9:5".to_owned()
            },
            exit_code: Some(exit),
            timed_out: false,
            output_truncated: false,
            duration_ms: 300,
        }
    }

    /// Answers each run from a script; once the script is spent, the last answer repeats.
    struct Scripted(
        Mutex<Vec<Result<RunReport, CodeRunError>>>,
        Mutex<Vec<String>>,
    );

    impl Scripted {
        fn new(answers: Vec<Result<RunReport, CodeRunError>>) -> Self {
            Self(Mutex::new(answers), Mutex::new(Vec::new()))
        }
        fn runs(&self) -> Vec<String> {
            self.1.lock().expect("lock").clone()
        }
    }

    impl CodeRunner for Scripted {
        async fn run(&self, request: &RunRequest) -> Result<RunReport, CodeRunError> {
            self.1.lock().expect("lock").push(request.code.clone());
            let mut answers = self.0.lock().expect("lock");
            if answers.len() > 1 {
                answers.remove(0)
            } else {
                answers[0].clone()
            }
        }
    }

    const NO_WAIT: Duration = Duration::ZERO;

    #[test]
    fn an_output_fence_right_after_the_block_is_what_it_should_print() {
        let fence = code("output", "3\n5\n");
        assert_eq!(
            expected_output("print(3)", Some(&fence)).as_deref(),
            Some("3\n5\n")
        );
        let other = code("rust", "fn main() {}");
        assert_eq!(expected_output("print(3)", Some(&other)), None);
        assert_eq!(
            expected_output("print(3)", Some(&code("Expected", "x"))).as_deref(),
            Some("x")
        );
    }

    #[test]
    fn trailing_comment_lines_after_output_are_the_expected_output() {
        let rust =
            "fn main() {\n    println!(\"3\");\n    println!(\"5\");\n}\n// Output:\n// 3\n// 5\n";
        assert_eq!(expected_output(rust, None).as_deref(), Some("3\n5"));
        let python = "print(7)\n# Output: 7\n";
        assert_eq!(expected_output(python, None).as_deref(), Some("7"));
        let spaced = "print(1)\nprint(2)\n#   Expected output:\n# 1\n#   2\n\n";
        assert_eq!(expected_output(spaced, None).as_deref(), Some("1\n  2"));
    }

    #[test]
    fn a_comment_that_only_mentions_output_is_not_an_expectation() {
        for code in [
            "print(1)\n# Output is buffered, so flush.\n",
            "// Output:\nfn main() {}\n",
            "print(1)\n# Output:\n",
            "print(1)\n// Output:\n# 1\n",
        ] {
            assert_eq!(expected_output(code, None), None, "{code}");
        }
    }

    #[test]
    fn output_is_compared_ignoring_trailing_space_and_blank_lines_only() {
        assert_eq!(compare_output("1\n2\n", "1  \n2\n\n\n"), None);
        assert_eq!(
            compare_output("1\n2", "1\n3"),
            Some(Mismatch {
                line: 2,
                expected: "2".into(),
                actual: "3".into()
            })
        );
        assert_eq!(
            compare_output("1", "1\n2"),
            Some(Mismatch {
                line: 2,
                expected: String::new(),
                actual: "2".into()
            })
        );
        assert!(compare_output(" 1", "1").is_some());
    }

    const FIVE_LINES: &str = "a = 1\nb = 2\nc = 3\nd = 4\nprint(a + b + c + d)";

    fn as_a_block() -> String {
        format!("```python run=\"true\"\n{FIVE_LINES}\n```")
    }

    fn as_a_project(rest: &str) -> String {
        format!(
            ":::codebase \"Adding\"\n```python filename=\"main.py\" run=\"true\"\n{FIVE_LINES}\n{rest}```\n:::"
        )
    }

    #[tokio::test]
    async fn a_program_put_into_a_project_as_it_stands_is_no_new_demo() {
        let runner = Scripted::new(Vec::new());

        let checked =
            check_proposal(Some(&runner), &as_a_block(), &as_a_project(""), NO_WAIT).await;

        assert_eq!((checked.ran, checked.problem), (0, None));
    }

    #[tokio::test]
    async fn a_project_says_what_it_prints_at_the_end_of_the_file_it_starts_from() {
        let runner = Scripted::new(vec![Ok(report("11\n", 0))]);

        let checked =
            check_proposal(Some(&runner), "", &as_a_project("# Output: 10\n"), NO_WAIT).await;

        assert!(
            matches!(&checked.problem, Some(DemoProblem::Fails(why)) if why.contains("11")),
            "{checked:?}"
        );
    }

    #[test]
    fn a_program_that_a_change_puts_beside_itself_is_found_and_a_short_command_is_not() {
        let (block, project) = (as_a_block(), as_a_project(""));
        assert_eq!(
            repeated_program(&block, &format!("{block}\n\n{project}")),
            Some(1)
        );
        assert_eq!(repeated_program(&block, &project), None);
        let command = "```bash\ncargo run\n```";
        assert_eq!(
            repeated_program(command, &format!("{command}\n\n{command}")),
            None
        );
    }

    #[tokio::test]
    async fn a_new_demo_that_prints_what_it_says_may_be_shown() {
        let runner = Scripted::new(vec![Ok(report("3\n", 0))]);
        let demo = "```python run=\"true\"\nprint(1 + 2)\n# Output: 3\n```";

        let checked = check_proposal(Some(&runner), "", demo, NO_WAIT).await;

        assert_eq!((checked.ran, checked.problem), (1, None));
        assert_eq!(runner.runs().len(), 2, "run twice, so a flaky demo is seen");
    }

    #[tokio::test]
    async fn a_new_demo_with_nothing_to_check_is_refused_without_running() {
        let runner = Scripted::new(vec![Ok(report("3\n", 0))]);
        for demo in [
            "```python run=\"true\"\nprint(1 + 2)\n```",
            "```rust run=\"true\"\nfn main() {}\n```",
        ] {
            let checked = check_proposal(Some(&runner), "", demo, NO_WAIT).await;

            assert!(
                matches!(&checked.problem, Some(DemoProblem::Fails(why)) if why.contains("check itself")),
                "{checked:?}"
            );
        }
        assert!(runner.runs().is_empty());
    }

    #[tokio::test]
    async fn a_demo_that_asserts_in_main_needs_no_stated_output() {
        let runner = Scripted::new(vec![Ok(report("", 0))]);
        let demo = "```rust run=\"true\"\nfn main() { assert_eq!(1 + 1, 2); }\n```";

        let checked = check_proposal(Some(&runner), "", demo, NO_WAIT).await;

        assert_eq!((checked.ran, checked.problem), (1, None));
    }

    const WITH_A_TEST: &str =
        "```rust run=\"true\"\nfn main() {}\n#[test]\nfn adds() { assert_eq!(1 + 1, 3); }\n```";

    #[tokio::test]
    async fn a_demo_that_runs_but_fails_its_own_test_is_refused_with_the_tests_words() {
        let mut failing = report("test adds ... FAILED", 101);
        failing.stderr = String::new();
        let clean = || Ok(report("", 0));
        let runner = Scripted::new(vec![clean(), clean(), Ok(failing)]);

        let checked = check_proposal(Some(&runner), "", WITH_A_TEST, NO_WAIT).await;

        assert!(
            matches!(&checked.problem, Some(DemoProblem::Fails(why)) if why.contains("adds ... FAILED")),
            "{checked:?}"
        );
    }

    #[tokio::test]
    async fn tests_that_cannot_start_leave_a_clean_run_passing_and_say_so() {
        let clean = || Ok(report("", 0));
        let old_runner = Err(CodeRunError::Unavailable("runner answered 422".into()));
        let runner = Scripted::new(vec![clean(), clean(), old_runner]);

        let entry = &render::runnable_entries(WITH_A_TEST)[0];
        let outcome = test_block(&runner, 0, entry, NO_WAIT).await;

        assert_eq!(outcome.tested.status, Status::Passed);
        assert!(
            outcome
                .tested
                .message
                .is_some_and(|m| m.contains("could not be started"))
        );
    }

    #[tokio::test]
    async fn a_test_runner_that_prints_timings_is_not_called_flaky() {
        let runner = Scripted::new(vec![
            Ok(report("adds (1.07ms)", 0)),
            Ok(report("adds (1.31ms)", 0)),
        ]);
        let source = "import test from 'node:test';\ntest('adds', () => {});";

        let outcome = test_block(&runner, 0, &entry("js", source, None), NO_WAIT).await;

        assert_eq!(outcome.tested.status, Status::Passed);
    }

    #[test]
    fn a_candidate_changes_only_the_files_it_names_and_must_fit_what_it_replaces() {
        let project = RunnableSource::Project(RunnableProject {
            language: "py".into(),
            entry: "main.py".into(),
            files: vec![
                ("main.py".into(), "old".into()),
                ("q.py".into(), "q".into()),
            ],
        });
        let changed = with_candidate(
            project.clone(),
            Candidate {
                code: None,
                files: vec![ProjectFile {
                    path: "main.py".into(),
                    content: "new".into(),
                }],
            },
        );
        let Ok(RunnableSource::Project(changed)) = changed else {
            panic!("a project stays a project")
        };
        assert_eq!(
            changed.files,
            [
                ("main.py".to_owned(), "new".to_owned()),
                ("q.py".to_owned(), "q".to_owned())
            ]
        );
        assert_eq!(
            with_candidate(
                project,
                Candidate {
                    code: Some("x".into()),
                    files: Vec::new()
                }
            ),
            Err(CandidateProblem::CodeForAProject)
        );
    }

    #[tokio::test]
    async fn a_demo_that_prints_something_else_is_refused_with_the_difference() {
        let runner = Scripted::new(vec![Ok(report("4\n", 0))]);
        let demo = "```py run=\"true\"\nprint(2 + 2)\n```\n\n```output\n3\n```";

        let checked = check_proposal(Some(&runner), "", demo, NO_WAIT).await;

        assert!(
            matches!(&checked.problem, Some(DemoProblem::Fails(why)) if why.contains("Output line 1")),
            "{checked:?}"
        );
    }

    #[tokio::test]
    async fn without_a_sandbox_a_new_demo_is_not_shown_and_an_edit_of_one_is_left_alone() {
        let old = "```python run=\"true\"\nprint(1)\n# Output: 1\n```";
        let edited = "```python run=\"true\"\n# say one\nprint(1)\n# Output: 1\n```";

        let new = check_proposal(None::<&Scripted>, "", old, NO_WAIT).await;
        let changed = check_proposal(None::<&Scripted>, old, edited, NO_WAIT).await;

        assert!(matches!(new.problem, Some(DemoProblem::Unchecked(_))));
        assert_eq!(changed.problem, None);
    }

    #[tokio::test]
    async fn an_edit_that_breaks_a_runnable_block_is_refused() {
        let runner = Scripted::new(vec![Ok(report("", 1))]);
        let old = "```sh run=\"true\"\necho hi\n```";
        let edited = "```sh run=\"true\"\nfalse\n```";

        let checked = check_proposal(Some(&runner), old, edited, NO_WAIT).await;

        assert!(matches!(checked.problem, Some(DemoProblem::Fails(_))));
    }

    #[tokio::test]
    async fn text_that_writes_no_runnable_code_costs_no_run() {
        let runner = Scripted::new(vec![Ok(report("", 1))]);
        let old = "```sh run=\"true\"\nfalse\n```";
        let kept = "A sentence first.\n\n```sh run=\"true\"\nfalse\n```\n\n```sh\nnot run\n```";

        let checked = check_proposal(Some(&runner), old, kept, NO_WAIT).await;

        assert_eq!(checked.problem, None);
        assert!(runner.runs().is_empty());
    }

    #[tokio::test]
    async fn a_block_that_exits_clean_twice_with_the_same_output_passes() {
        let runner = Scripted::new(vec![Ok(report("3\n", 0))]);
        let outcome = test_block(
            &runner,
            0,
            &entry("py", "print(3)", Some(code("output", "3"))),
            NO_WAIT,
        )
        .await;
        assert_eq!(outcome.tested.status, Status::Passed);
        assert_eq!(outcome.tested.runs.len(), 2);
        assert_eq!(outcome.expected.as_deref(), Some("3"));
    }

    #[tokio::test]
    async fn output_that_differs_from_the_post_fails_with_the_line() {
        let runner = Scripted::new(vec![Ok(report("4\n", 0))]);
        let outcome = test_block(
            &runner,
            2,
            &entry("py", "print(4)", Some(code("output", "3"))),
            NO_WAIT,
        )
        .await;
        assert_eq!(outcome.block, 2);
        assert_eq!(outcome.tested.status, Status::Failed);
        assert_eq!(outcome.tested.reason, Some(FailureReason::Mismatch));
        assert_eq!(outcome.tested.mismatch.expect("line").line, 1);
    }

    #[tokio::test]
    async fn two_runs_that_disagree_are_flaky_even_when_each_exits_clean() {
        let runner = Scripted::new(vec![Ok(report("0.31\n", 0)), Ok(report("0.29\n", 0))]);
        let outcome = test_block(&runner, 0, &entry("py", "print(time())", None), NO_WAIT).await;
        assert_eq!(outcome.tested.status, Status::Flaky);
        assert_eq!(outcome.tested.runs.len(), 2);
    }

    #[tokio::test]
    async fn a_panic_fails_with_the_exit_code_and_a_timeout_is_not_run_again() {
        let runner = Scripted::new(vec![Ok(report("", 101))]);
        let failed = test_block(&runner, 0, &entry("rust", "fn main() {}", None), NO_WAIT).await;
        assert_eq!(
            (failed.tested.status, failed.tested.reason),
            (Status::Failed, Some(FailureReason::Exit))
        );

        let mut slow = report("", 0);
        slow.exit_code = None;
        slow.timed_out = true;
        let runner = Scripted::new(vec![Ok(slow)]);
        let outcome = test_block(&runner, 0, &entry("py", "while True: pass", None), NO_WAIT).await;
        assert_eq!(outcome.tested.reason, Some(FailureReason::Timeout));
        assert_eq!(runner.runs().len(), 1, "a killed run is not repeated");
    }

    #[tokio::test]
    async fn a_busy_sandbox_is_asked_again_and_then_reported_as_busy() {
        let runner = Scripted::new(vec![
            Err(CodeRunError::Busy),
            Err(CodeRunError::Busy),
            Ok(report("1\n", 0)),
        ]);
        let outcome = test_block(&runner, 0, &entry("py", "print(1)", None), NO_WAIT).await;
        assert_eq!(outcome.tested.status, Status::Passed);

        let always_busy = Scripted::new(vec![Err(CodeRunError::Busy)]);
        let outcome = test_block(&always_busy, 0, &entry("py", "print(1)", None), NO_WAIT).await;
        assert_eq!(outcome.tested.status, Status::Busy);
        assert_eq!(always_busy.runs().len() as u32, BUSY_RETRIES + 1);
    }

    #[tokio::test]
    async fn a_language_the_sandbox_does_not_run_is_skipped_without_running_anything() {
        let runner = Scripted::new(vec![Ok(report("", 0))]);
        let outcome = test_block(&runner, 1, &entry("sql", "select 1", None), NO_WAIT).await;
        assert_eq!(outcome.tested.status, Status::Skipped);
        assert!(runner.runs().is_empty());
    }

    #[tokio::test]
    async fn an_unreachable_runner_is_reported_as_unavailable() {
        let runner = Scripted::new(vec![Err(CodeRunError::Unavailable(
            "connection refused".into(),
        ))]);
        let outcome = test_block(&runner, 0, &entry("py", "print(1)", None), NO_WAIT).await;
        assert_eq!(outcome.tested.status, Status::Unavailable);
    }

    struct Writer(Mutex<Vec<String>>, Mutex<Vec<String>>);

    impl Writer {
        fn replying(replies: &[&str]) -> Self {
            Self(
                Mutex::new(replies.iter().map(|r| (*r).to_owned()).collect()),
                Mutex::new(Vec::new()),
            )
        }
    }

    impl TextModel for Writer {
        async fn complete(&self, request: AiRequest) -> Result<ModelAnswer, AppError> {
            self.1.lock().expect("lock").push(
                request
                    .messages
                    .last()
                    .map(|m| m.content.clone())
                    .unwrap_or_default(),
            );
            let mut replies = self.0.lock().expect("lock");
            if replies.is_empty() {
                return Err(AppError::Ai("down".into()));
            }
            Ok(ModelAnswer {
                text: replies.remove(0),
                usage: AiUsage::default(),
            })
        }
    }

    #[test]
    fn the_loop_stops_after_three_rounds() {
        let attempt = || Attempt {
            code: "x".into(),
            error: "e".into(),
        };
        assert_eq!(next_round(&[]), NextRound::Ask { round: 1 });
        assert_eq!(
            next_round(&[attempt(), attempt()]),
            NextRound::Ask { round: 3 }
        );
        assert_eq!(
            next_round(&[attempt(), attempt(), attempt()]),
            NextRound::Exhausted
        );
    }

    const BROKEN: &str =
        "fn main() {\n    let items = [1, 2];\n    println!(\"{}\", items[items.len()]);\n}";
    const FIXED: &str =
        "fn main() {\n    let items = [1, 2];\n    println!(\"{}\", items[items.len() - 1]);\n}";

    #[tokio::test]
    async fn a_fix_that_runs_clean_is_offered_and_the_model_saw_the_error() {
        let runner = Scripted::new(vec![
            Ok(report("", 101)),
            Ok(report("", 101)),
            Ok(report("2\n", 0)),
        ]);
        let model = Writer::replying(&[&format!("Here:\n```rust\n{FIXED}\n```")]);
        let round = fix_round(
            &runner,
            &model,
            &entry("rust", BROKEN, Some(code("output", "2"))),
            &[],
            NO_WAIT,
        )
        .await
        .expect("a round");
        assert_eq!(
            (round.round, round.rounds_left, round.state),
            (1, 2, FixState::Passes)
        );
        assert_eq!(round.code, FIXED);
        let asked = model.1.lock().expect("lock")[0].clone();
        assert!(
            asked.contains("panicked at src/main.rs:9")
                && asked.contains("The post says it prints"),
            "{asked}"
        );
    }

    #[tokio::test]
    async fn a_block_that_already_passes_is_not_sent_to_the_model() {
        let runner = Scripted::new(vec![Ok(report("2\n", 0))]);
        let model = Writer::replying(&[]);
        let round = fix_round(&runner, &model, &entry("rust", FIXED, None), &[], NO_WAIT)
            .await
            .expect("a round");
        assert_eq!(round.state, FixState::AlreadyPasses);
        assert!(model.1.lock().expect("lock").is_empty());
    }

    #[tokio::test]
    async fn a_candidate_that_still_fails_carries_its_error_into_the_next_round() {
        let runner = Scripted::new(vec![Ok(report("", 101))]);
        let model = Writer::replying(&["```rust\nfn main() { panic!() }\n```"]);
        let first = Attempt {
            code: "fn main() { loop {} }".into(),
            error: "timed out".into(),
        };
        let round = fix_round(
            &runner,
            &model,
            &entry("rust", BROKEN, None),
            &[first],
            NO_WAIT,
        )
        .await
        .expect("a round");
        assert_eq!((round.round, round.state), (2, FixState::StillFailing));
        assert!(round.failure.expect("why").contains("exited with code 101"));
        let asked = model.1.lock().expect("lock")[0].clone();
        assert!(
            asked.contains("Earlier attempt 1") && asked.contains("timed out"),
            "{asked}"
        );
    }

    #[tokio::test]
    async fn a_repeat_of_a_version_already_tried_and_a_fourth_round_are_refused() {
        let runner = Scripted::new(vec![Ok(report("", 101))]);
        let model = Writer::replying(&[&format!("```rust\n{BROKEN}\n```")]);
        let error = fix_round(&runner, &model, &entry("rust", BROKEN, None), &[], NO_WAIT)
            .await
            .expect_err("repeat");
        assert!(matches!(error, FixError::NoUsableCandidate(_)));

        let spent: Vec<Attempt> = (0..MAX_FIX_ROUNDS)
            .map(|n| Attempt {
                code: format!("v{n}"),
                error: "e".into(),
            })
            .collect();
        let error = fix_round(
            &runner,
            &model,
            &entry("rust", BROKEN, None),
            &spent,
            NO_WAIT,
        )
        .await
        .expect_err("exhausted");
        assert!(matches!(error, FixError::Exhausted));
    }

    #[tokio::test]
    async fn a_project_is_not_fixed_and_a_reply_without_a_fence_is_unusable() {
        let project = RunnableEntry {
            source: RunnableSource::Project(render::RunnableProject {
                language: "py".into(),
                entry: "main.py".into(),
                files: vec![("main.py".into(), "print(1)".into())],
            }),
            next_fence: None,
        };
        let runner = Scripted::new(vec![Ok(report("", 1))]);
        let model = Writer::replying(&["Just add a check."]);
        assert!(matches!(
            fix_round(&runner, &model, &project, &[], NO_WAIT).await,
            Err(FixError::NotOffered(_))
        ));
        assert!(matches!(
            fix_round(&runner, &model, &entry("rust", BROKEN, None), &[], NO_WAIT).await,
            Err(FixError::NoUsableCandidate(_))
        ));
    }
}
