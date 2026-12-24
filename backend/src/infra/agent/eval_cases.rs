//! Regression test cases: drafted from runs that ended the same way (docs/AGENT-PLAN.md §63 H3), and from an answer the owner
//! said was wrong (§41). A case is only a proposal until the owner keeps it: nothing here runs a model, and nothing is kept
//! or dropped by itself.

use serde::Serialize;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use super::failure_causes::{describe, expectation};
use crate::error::AppError;

/// Longest question copied into a case; a pasted document is not a test.
const PROMPT_MAX_CHARS: i32 = 2000;

/// Begins the cause of a case made from an answer the owner said was wrong; the run's id follows. Such a run ended well, and
/// what the model wrote is all that was wrong, so a replay cannot check it: the owner asks the question again.
const SAID_WRONG: &str = "wrong:";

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
    /// The owner said the answer was wrong; otherwise it was drafted from runs that ended the same way.
    #[sqlx(skip)]
    pub said_wrong: bool,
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

/// Proposes the question of `run`, whose answer the owner marked wrong, as a case with what they said about it. Marked again,
/// it takes the new words, and a case that was decided stays decided. It names no run to keep, so the run is still cleared
/// with its conversation.
pub async fn propose_said_wrong(pool: &PgPool, run: Uuid) -> Result<(), AppError> {
    sqlx::query(
        "insert into agent_eval_cases (cause, prompt, expectation)
         select $2, left(turn.prompt, $3),
                'The answer is right this time.'
                || case when turn.flag_note = '' then '' else ' You said about the last one: ' || turn.flag_note end
         from agent_runs run join agent_thread_turns turn on turn.run_id = run.id
         where run.id = $1 and run.audience = 'admin' and turn.flagged_at is not null
         on conflict (cause) do update set expectation = excluded.expectation",
    )
    .bind(run)
    .bind(format!("{SAID_WRONG}{run}"))
    .bind(PROMPT_MAX_CHARS)
    .execute(pool)
    .await?;
    Ok(())
}

/// The owner took "This was wrong" back: its case goes, unless they decided to keep it.
pub async fn withdraw_said_wrong(pool: &PgPool, run: Uuid) -> Result<(), AppError> {
    sqlx::query("delete from agent_eval_cases where cause = $1 and state = 'proposed'")
        .bind(format!("{SAID_WRONG}{run}"))
        .execute(pool)
        .await?;
    Ok(())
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
        case.said_wrong = case.cause.starts_with(SAID_WRONG);
        case.words = if case.said_wrong {
            "you said its answer was wrong".to_owned()
        } else {
            describe(&case.cause)
        };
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
