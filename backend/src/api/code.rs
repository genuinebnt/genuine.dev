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
    Attempt, BUSY_STEP, BlockOutcome, FixError, FixRound, fix_round, test_block,
};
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

fn runner_or_unavailable(runner: Option<RunnerClient>) -> Result<RunnerClient, ApiError> {
    runner
        .ok_or_else(|| ApiError::Unavailable("Running code isn't set up on this site.".to_owned()))
}
