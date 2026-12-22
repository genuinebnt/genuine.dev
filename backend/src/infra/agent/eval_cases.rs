//! Regression test cases drafted from runs that ended the same way (docs/AGENT-PLAN.md §63 H3). A case is only a proposal
//! until the owner keeps it: nothing here runs a model, and nothing is kept or dropped by itself.

use serde::Serialize;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use super::failure_causes::{describe, expectation};
use crate::error::AppError;

/// Longest question copied into a case; a pasted document is not a test.
const PROMPT_MAX_CHARS: i32 = 2000;

/// A test case as the owner sees it.
#[derive(Debug, Serialize, FromRow)]
pub struct EvalCase {
    pub id: Uuid,
    pub cause: String,
    #[sqlx(skip)]
    pub words: String,
    pub prompt: String,
    pub expectation: String,
    pub state: String,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
}

/// What the owner can decide about a proposed case.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Decision {
    Keep,
    Dismiss,
}

impl Decision {
    fn state(self) -> &'static str {
        match self {
            Self::Keep => "kept",
            Self::Dismiss => "dismissed",
        }
    }
}

/// Drafts one case for `cause` from the owner's newest question in a run that ended that way. A cause that already has a case
/// (in any state, so a dismissed one stays dismissed) gets nothing, and neither does one with no question to copy (a routine's
/// run has no chat turn). Returns whether a case was drafted.
pub async fn draft_for(pool: &PgPool, cause: &str) -> Result<bool, AppError> {
    let drafted = sqlx::query(
        "insert into agent_eval_cases (cause, source_run, prompt, expectation)
         select $1, run.id, left(turn.prompt, $3), $2
         from agent_runs run join agent_thread_turns turn on turn.run_id = run.id
         where run.cause = $1 and run.audience = 'admin'
         order by run.created_at desc limit 1
         on conflict (cause) do nothing",
    )
    .bind(cause)
    .bind(expectation(cause))
    .bind(PROMPT_MAX_CHARS)
    .execute(pool)
    .await?;
    Ok(drafted.rows_affected() == 1)
}

/// Every case, proposed ones first, newest first within a state.
pub async fn list(pool: &PgPool) -> Result<Vec<EvalCase>, AppError> {
    let mut cases: Vec<EvalCase> = sqlx::query_as(
        "select id, cause, ''::text as words, prompt, expectation, state, created_at from agent_eval_cases
         order by (state = 'proposed') desc, created_at desc",
    )
    .fetch_all(pool)
    .await?;
    for case in &mut cases {
        case.words = describe(&case.cause);
    }
    Ok(cases)
}

/// Keeps or dismisses a proposed case. Deciding twice changes the decision, so a dismissal can be taken back.
pub async fn decide(pool: &PgPool, id: Uuid, decision: Decision) -> Result<bool, AppError> {
    let changed =
        sqlx::query("update agent_eval_cases set state = $2, decided_at = now() where id = $1")
            .bind(id)
            .bind(decision.state())
            .execute(pool)
            .await?;
    Ok(changed.rows_affected() == 1)
}
