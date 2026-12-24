//! `/api/admin/code/*`: tests the runnable code blocks of a draft in the sandbox (docs/AGENT-PLAN.md §34 W4).
//!
//! The published Run button runs only what a page already published, by number. These routes run the *draft's* blocks,
//! so the editor sends the Markdown it is showing; they are admin-only, and the owner is the only one who can make the
//! sandbox run text of their own.

use std::hash::{DefaultHasher, Hash, Hasher};
use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::State;
use axum::http::HeaderMap;
use render::{code_entries, runnable_entries};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::ai::{check_ai_rate_limit, check_max_len, load};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::case_check::program::Tried;
use crate::app::case_check::{
    self, Broken, Case, CasesError, Subject, Unbuilt, find_cases, try_case,
};
use crate::app::code_check::{
    Attempt, BUSY_STEP, BlockOutcome, Candidate, FixError, FixRound, MAX_FIX_ROUNDS,
    ProposalReport, check_proposal, fix_round, test_block, try_code, with_candidate,
};
use crate::app::code_tools::{BenchReport, CheckKind, CheckReport, ToolError, bench, check};
use crate::app::ports::CodeRunError;
use crate::cpu;
use crate::domain::AiFeature;
use crate::error::AppError;
use crate::infra::agent::router_port::ASSISTANT_RUN_HEADER;
use crate::infra::ai::model::MeteredModel;
use crate::infra::ratelimit::RateLimiter;
use crate::infra::runner::RunnerClient;

/// A long post is well under this; more is a sign of a bug, not a post.
const MAX_DRAFT_CHARS: usize = 200_000;
/// Each test is two sandbox runs, so a runaway tab is stopped well before the runner's own daily budget.
const TESTS_PER_MINUTE: usize = 40;
/// Each round is a model call and up to two runs.
const FIX_ROUNDS_PER_MINUTE: usize = 12;
/// The most one snippet may be: the same as the runner accepts.
const MAX_SNIPPET_CHARS: usize = 16 * 1024;
/// A check is one quick run; a timing is two long ones, so it gets a smaller share of the runner's day.
const CHECKS_PER_MINUTE: usize = 20;
const BENCHES_PER_MINUTE: usize = 4;
/// One model call each: the cases of a block, and once more for the ones that did not build.
const CASE_LISTS_PER_MINUTE: usize = 12;
/// The most of the post's other code that goes with a block whose cases are asked for.
const MAX_ELSEWHERE_CHARS: usize = 6_000;
/// More than the model is asked for is a client bug.
const MAX_BROKEN: usize = 10;
/// How often one conversation run of the assistant may start the sandbox, so a run that goes round in circles cannot
/// spend the owner's whole day of it.
const RUNS_PER_ASSISTANT_RUN: usize = 12;
/// Longer than any assistant run, so its counts last as long as it does.
const ASSISTANT_RUN_WINDOW: Duration = Duration::from_secs(6 * 60 * 60);
/// Older attempts are not replayed; the loop is three rounds, so a longer list is a client bug.
const MAX_ATTEMPTS: usize = 8;

#[derive(Serialize)]
pub struct Status {
    /// Whether the site has a sandbox runner to send code to.
    available: bool,
    /// Why not, in words for the editor to show.
    reason: Option<&'static str>,
}

/// Whether "Test all blocks" can work on this site at all, so the editor shows it off with a reason instead of failing.
pub async fn status(_user: AuthUser, State(runner): State<Option<RunnerClient>>) -> Json<Status> {
    Json(match runner {
        Some(_) => Status {
            available: true,
            reason: None,
        },
        None => Status {
            available: false,
            reason: Some(
                "Running code isn't set up on this site. It needs the sandbox runner (docs/RUNNABLE-CODE.md).",
            ),
        },
    })
}

#[derive(Deserialize)]
pub struct TestRequest {
    /// The draft's Markdown, as the editor serialises it.
    document: String,
    /// The block's number among the draft's runnable blocks (the editor's `runnableIndex`).
    block: usize,
}

pub async fn test(
    _user: AuthUser,
    State(runner): State<Option<RunnerClient>>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(request): Json<TestRequest>,
) -> Result<Json<BlockOutcome>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "code-test",
        TESTS_PER_MINUTE,
        Duration::from_secs(60),
    )?;
    check_max_len("document", &request.document, MAX_DRAFT_CHARS)?;
    let runner = runner_or_unavailable(runner)?;
    let entry = runnable_block(request.document, request.block).await?;
    Ok(Json(
        test_block(&runner, request.block, &entry, BUSY_STEP).await,
    ))
}

/// The draft's runnable block of that number.
async fn runnable_block(document: String, block: usize) -> Result<render::RunnableEntry, ApiError> {
    cpu::run(move || runnable_entries(&document).into_iter().nth(block))
        .await
        .map_err(AppError::from)?
        .ok_or_else(|| ApiError::BadRequest("that block is no longer in the draft".to_owned()))
}

#[derive(Deserialize)]
pub struct RunRequest {
    document: String,
    /// The number among every code fence and project of the document, runnable or not ([`render::code_entries`]).
    block: usize,
    #[serde(flatten)]
    candidate: Candidate,
    /// Run only the tests the code holds, for a snippet that is not a whole program.
    #[serde(default)]
    tests: bool,
}

/// Runs any code block or project of a document, as it stands or with a candidate in its place (docs/AGENT-PLAN.md §31
/// `run_code`). Nothing is saved: a candidate that passes still has to be proposed as an edit.
pub async fn run(
    _user: AuthUser,
    State(runner): State<Option<RunnerClient>>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(request): Json<RunRequest>,
) -> Result<Json<BlockOutcome>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "code-test",
        TESTS_PER_MINUTE,
        Duration::from_secs(60),
    )?;
    check_max_len("document", &request.document, MAX_DRAFT_CHARS)?;
    let runner = runner_or_unavailable(runner)?;
    let mut entry = code_entries(&request.document)
        .into_iter()
        .nth(request.block)
        .ok_or_else(|| {
            ApiError::BadRequest("there is no code block with that number".to_owned())
        })?;
    if let Some(run) = headers
        .get(ASSISTANT_RUN_HEADER)
        .and_then(|value| value.to_str().ok())
    {
        spend_assistant_run(&limiter, run, &entry.source, !request.candidate.is_empty())?;
    }
    entry.source = with_candidate(entry.source, request.candidate)
        .map_err(|problem| ApiError::BadRequest(problem.to_string()))?;
    Ok(Json(
        try_code(&runner, request.block, entry, request.tests, BUSY_STEP).await,
    ))
}

/// Counts one sandbox start against an assistant run, and one candidate against the block it would replace: the fix loop
/// is [`MAX_FIX_ROUNDS`] rounds for the assistant too.
fn spend_assistant_run(
    limiter: &RateLimiter,
    run: &str,
    saved: &render::RunnableSource,
    is_candidate: bool,
) -> Result<(), ApiError> {
    if is_candidate {
        let mut hasher = DefaultHasher::new();
        format!("{saved:?}").hash(&mut hasher);
        let block = hasher.finish();
        limiter
            .check(
                &format!("ai:code-fix-run:{run}:{block:x}"),
                MAX_FIX_ROUNDS,
                ASSISTANT_RUN_WINDOW,
            )
            .map_err(|_| {
                ApiError::BadRequest(format!(
                    "{MAX_FIX_ROUNDS} candidates for this block were already tried in this run. Show the owner the closest \
                     one and say how it still fails"
                ))
            })?;
    }
    limiter
        .check(
            &format!("ai:code-run:{run}"),
            RUNS_PER_ASSISTANT_RUN,
            ASSISTANT_RUN_WINDOW,
        )
        .map_err(|_| {
            ApiError::BadRequest(format!(
                "this run already used the sandbox {RUNS_PER_ASSISTANT_RUN} times, the most one run may"
            ))
        })
}

#[derive(Deserialize)]
pub struct ProposalRequest {
    /// The Markdown a change would leave.
    proposed: String,
    /// The Markdown it takes the place of; empty when it only adds.
    #[serde(default)]
    replaced: String,
}

/// Runs the runnable code a proposed change writes, before the owner is shown it (§34 W12). A site with no runner
/// answers too, with why the code could not be checked.
pub async fn proposal(
    _user: AuthUser,
    State(runner): State<Option<RunnerClient>>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(request): Json<ProposalRequest>,
) -> Result<Json<ProposalReport>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "code-test",
        TESTS_PER_MINUTE,
        Duration::from_secs(60),
    )?;
    check_max_len("proposed", &request.proposed, MAX_DRAFT_CHARS)?;
    check_max_len("replaced", &request.replaced, MAX_DRAFT_CHARS)?;
    Ok(Json(
        check_proposal(
            runner.as_ref(),
            &request.replaced,
            &request.proposed,
            BUSY_STEP,
        )
        .await,
    ))
}

#[derive(Deserialize)]
pub struct FixRequest {
    document: String,
    block: usize,
    /// The rounds already tried, oldest first; empty for the first round.
    #[serde(default)]
    attempts: Vec<Attempt>,
}

pub async fn fix(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(runner): State<Option<RunnerClient>>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(request): Json<FixRequest>,
) -> Result<Json<FixRound>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "code-fix",
        FIX_ROUNDS_PER_MINUTE,
        Duration::from_secs(60),
    )?;
    check_max_len("document", &request.document, MAX_DRAFT_CHARS)?;
    if request.attempts.len() > MAX_ATTEMPTS {
        return Err(ApiError::BadRequest("too many earlier attempts".to_owned()));
    }
    let runner = runner_or_unavailable(runner)?;
    let entry = runnable_block(request.document, request.block).await?;
    let model = code_model(&pool, "fix code block").await?;
    fix_round(&runner, &model, &entry, &request.attempts, BUSY_STEP)
        .await
        .map(Json)
        .map_err(fix_error)
}

/// The model for work on a block of code, while the owner has it switched on.
async fn code_model(pool: &PgPool, purpose: &'static str) -> Result<MeteredModel, ApiError> {
    let settings = Arc::new(load(pool).await?);
    MeteredModel::admitted(pool, settings, AiFeature::Rewrite, purpose)
        .await
        .ok_or_else(|| {
            ApiError::Unavailable(
                "The assistant isn't set up or its AI switch is off (Settings → AI).".to_owned(),
            )
        })
}

fn fix_error(error: FixError) -> ApiError {
    match error {
        FixError::NotOffered(why) => ApiError::BadRequest(why),
        FixError::Exhausted | FixError::NoUsableCandidate(_) => {
            ApiError::BadRequest(error.to_string())
        }
        FixError::ModelFailed(why) => ApiError::AiProvider(why),
        FixError::Sandbox(why) => ApiError::Unavailable(why.to_string()),
    }
}

#[derive(Deserialize)]
pub struct CasesRequest {
    #[serde(flatten)]
    subject: Subject,
    /// Cases of an earlier answer that did not build, to be written again; empty for the first ask.
    #[serde(default)]
    unbuilt: Vec<Unbuilt>,
}

/// Names the inputs a block of the draft may not handle, each with what it takes to try it. Nothing has run yet.
pub async fn cases(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(runner): State<Option<RunnerClient>>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(request): Json<CasesRequest>,
) -> Result<Json<Vec<Case>>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "code-cases",
        CASE_LISTS_PER_MINUTE,
        Duration::from_secs(60),
    )?;
    check_subject(&request.subject)?;
    check_count(request.unbuilt.len())?;
    runner_or_unavailable(runner)?;
    let model = code_model(&pool, "find cases").await?;
    find_cases(&model, &request.subject, &request.unbuilt)
        .await
        .map(Json)
        .map_err(cases_error)
}

#[derive(Deserialize)]
pub struct TryCaseRequest {
    #[serde(flatten)]
    subject: Subject,
    case: Case,
}

/// Runs the block with one case and says what it did.
pub async fn try_one_case(
    _user: AuthUser,
    State(runner): State<Option<RunnerClient>>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(request): Json<TryCaseRequest>,
) -> Result<Json<Tried>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "code-test",
        TESTS_PER_MINUTE,
        Duration::from_secs(60),
    )?;
    check_subject(&request.subject)?;
    let runner = runner_or_unavailable(runner)?;
    let language = case_check::language_of(&request.subject).map_err(cases_error)?;
    Ok(Json(
        try_case(
            &runner,
            language,
            &request.subject.code,
            &request.case,
            BUSY_STEP,
        )
        .await,
    ))
}

#[derive(Deserialize)]
pub struct FixCasesRequest {
    #[serde(flatten)]
    subject: Subject,
    broken: Vec<Broken>,
    #[serde(default)]
    attempts: Vec<Attempt>,
}

/// One round of changing the block so that the cases that broke it no longer do.
pub async fn fix_cases(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(runner): State<Option<RunnerClient>>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(request): Json<FixCasesRequest>,
) -> Result<Json<FixRound>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "code-fix",
        FIX_ROUNDS_PER_MINUTE,
        Duration::from_secs(60),
    )?;
    check_subject(&request.subject)?;
    check_count(request.broken.len().max(request.attempts.len()))?;
    let runner = runner_or_unavailable(runner)?;
    let model = code_model(&pool, "fix cases").await?;
    case_check::fix_round(
        &runner,
        &model,
        &request.subject,
        &request.broken,
        &request.attempts,
        BUSY_STEP,
    )
    .await
    .map(Json)
    .map_err(fix_error)
}

fn check_subject(subject: &Subject) -> Result<(), ApiError> {
    check_max_len("code", &subject.code, MAX_SNIPPET_CHARS)?;
    check_max_len("elsewhere", &subject.elsewhere, MAX_ELSEWHERE_CHARS)
}

fn check_count(cases: usize) -> Result<(), ApiError> {
    if cases > MAX_BROKEN {
        return Err(ApiError::BadRequest("too many cases".to_owned()));
    }
    Ok(())
}

fn cases_error(error: CasesError) -> ApiError {
    match error {
        CasesError::NotOffered(why) => ApiError::BadRequest(why),
        CasesError::ModelFailed(why) => ApiError::AiProvider(why),
        CasesError::Unreadable => ApiError::AiProvider(error.to_string()),
    }
}

#[derive(Deserialize)]
pub struct CheckRequest {
    /// One Rust snippet. A snippet without `fn main` is checked as a library.
    code: String,
    kind: CheckKind,
}

/// Asks the sandbox whether a Rust snippet compiles, what clippy says, whether rustfmt would change it, or whether Miri finds
/// undefined behaviour when it runs.
pub async fn check_snippet(
    _user: AuthUser,
    State(runner): State<Option<RunnerClient>>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(request): Json<CheckRequest>,
) -> Result<Json<CheckReport>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "code-check",
        CHECKS_PER_MINUTE,
        Duration::from_secs(60),
    )?;
    check_max_len("code", &request.code, MAX_SNIPPET_CHARS)?;
    let runner = runner_or_unavailable(runner)?;
    check(&runner, request.kind, &request.code, BUSY_STEP)
        .await
        .map(Json)
        .map_err(tool_error)
}

#[derive(Deserialize)]
pub struct BenchRequest {
    /// A whole program with `fn main`, doing the work to be timed and printing nothing it needs.
    code: String,
}

/// Times a Rust program in two containers and answers with a range, never one number.
pub async fn bench_snippet(
    _user: AuthUser,
    State(runner): State<Option<RunnerClient>>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(request): Json<BenchRequest>,
) -> Result<Json<BenchReport>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "code-bench",
        BENCHES_PER_MINUTE,
        Duration::from_secs(60),
    )?;
    check_max_len("code", &request.code, MAX_SNIPPET_CHARS)?;
    let runner = runner_or_unavailable(runner)?;
    bench(&runner, &request.code, BUSY_STEP)
        .await
        .map(Json)
        .map_err(tool_error)
}

fn tool_error(error: ToolError) -> ApiError {
    match error {
        ToolError::Sandbox(CodeRunError::Busy) => {
            ApiError::Unavailable("The sandbox is busy; try again in a moment.".to_owned())
        }
        ToolError::Sandbox(why) => ApiError::Unavailable(why.to_string()),
        ToolError::ToolMissing(_) => ApiError::Unavailable(error.to_string()),
        ToolError::DoesNotCompile(_) | ToolError::ProgramFails(_) | ToolError::Unreadable(_) => {
            ApiError::BadRequest(error.to_string())
        }
    }
}

fn runner_or_unavailable(runner: Option<RunnerClient>) -> Result<RunnerClient, ApiError> {
    runner
        .ok_or_else(|| ApiError::Unavailable("Running code isn't set up on this site.".to_owned()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn block(code: &str) -> render::RunnableSource {
        render::RunnableSource::Block(render::CodeBlock {
            language: "py".to_owned(),
            filename: None,
            code: code.to_owned(),
            runnable: false,
        })
    }

    #[test]
    fn an_assistant_run_gets_three_candidates_for_a_block_and_a_fixed_number_of_starts() {
        let limiter = RateLimiter::new();
        for _ in 0..MAX_FIX_ROUNDS {
            assert!(spend_assistant_run(&limiter, "a", &block("one"), true).is_ok());
        }
        assert!(spend_assistant_run(&limiter, "a", &block("one"), true).is_err());
        assert!(spend_assistant_run(&limiter, "a", &block("two"), true).is_ok());

        for _ in MAX_FIX_ROUNDS + 1..RUNS_PER_ASSISTANT_RUN {
            assert!(spend_assistant_run(&limiter, "a", &block("one"), false).is_ok());
        }
        assert!(spend_assistant_run(&limiter, "a", &block("one"), false).is_err());
        assert!(spend_assistant_run(&limiter, "b", &block("one"), false).is_ok());
    }
}
