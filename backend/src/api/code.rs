//! `/api/admin/code/*`: tests the runnable code blocks of a draft in the sandbox (docs/AGENT-PLAN.md §34 W4).
//!
//! The published Run button runs only what a page already published, by number. These routes run the *draft's* blocks,
//! so the editor sends the Markdown it is showing; they are admin-only, and the owner is the only one who can make the
//! sandbox run text of their own.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::State;
use axum::http::HeaderMap;
use render::runnable_entries;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::ai::{check_ai_rate_limit, check_max_len, load};
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::code_check::{
    Attempt, BUSY_STEP, BlockOutcome, FixError, FixRound, ProposalReport, check_proposal,
    fix_round, test_block,
};
use crate::app::code_tools::{BenchReport, CheckKind, CheckReport, ToolError, bench, check};
use crate::app::ports::CodeRunError;
use crate::domain::AiFeature;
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
    let entry = runnable_entries(&request.document)
        .into_iter()
        .nth(request.block)
        .ok_or_else(|| ApiError::BadRequest("that block is no longer in the draft".to_owned()))?;
    Ok(Json(
        test_block(&runner, request.block, &entry, BUSY_STEP).await,
    ))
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
    let entry = runnable_entries(&request.document)
        .into_iter()
        .nth(request.block)
        .ok_or_else(|| ApiError::BadRequest("that block is no longer in the draft".to_owned()))?;
    let settings = Arc::new(load(&pool).await?);
    let model = MeteredModel::admitted(&pool, settings, AiFeature::Rewrite, "fix code block")
        .await
        .ok_or_else(|| {
            ApiError::Unavailable(
                "The assistant isn't set up or its AI switch is off (Settings → AI).".to_owned(),
            )
        })?;
    fix_round(&runner, &model, &entry, &request.attempts, BUSY_STEP)
        .await
        .map(Json)
        .map_err(|error| match error {
            FixError::NotOffered(why) => ApiError::BadRequest(why),
            FixError::Exhausted => ApiError::BadRequest(error.to_string()),
            FixError::NoUsableCandidate(_) => ApiError::BadRequest(error.to_string()),
            FixError::ModelFailed(why) => ApiError::AiProvider(why),
            FixError::Sandbox(why) => ApiError::Unavailable(why.to_string()),
        })
}

#[derive(Deserialize)]
pub struct CheckRequest {
    /// One Rust snippet. A snippet without `fn main` is checked as a library.
    code: String,
    kind: CheckKind,
}

/// Asks the sandbox whether a Rust snippet compiles, what clippy says, or whether rustfmt would change it.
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
