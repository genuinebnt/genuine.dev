//! What the "Set up the assistant" card on the Assistant page needs to know (docs/AGENT-PLAN.md §48, board Agent.dc.html
//! "First run"): which of the first steps are already done, read from what exists rather than from a "seen" flag, so a step
//! the owner did elsewhere (a style sheet written in Memory) is shown as done here too.

use serde::Serialize;
use sqlx::PgPool;

use super::style_sheet;
use crate::domain::AiAvailability;
use crate::error::AppError;

/// The facts behind the first steps; the wording and the order live in the frontend.
#[derive(Debug, Serialize, PartialEq)]
pub struct Setup {
    /// Whether the assistant can run now, and if not what must be fixed first.
    pub availability: AiAvailability,
    pub cap_cents: u32,
    pub spent_cents: u32,
    /// Published posts of the owner's own (sample content left out): what the voice reading and memory seeding would read.
    pub posts: i64,
    /// Size of the style sheet in bytes; 0 when none is written.
    pub style_sheet_bytes: usize,
    /// Notes waiting for approve or reject.
    pub proposed: i64,
    /// Notes in force.
    pub approved: i64,
}

/// Reads what exists; the caller passes in what the AI settings say, since keys are resolved at the web edge.
pub async fn read(
    pool: &PgPool,
    availability: AiAvailability,
    cap_cents: u32,
    spent_cents: u32,
) -> Result<Setup, AppError> {
    let posts: i64 = sqlx::query_scalar(
        "select count(*) from documents where kind = 'post' and status = 'published' and origin = 'owner'",
    )
    .fetch_one(pool)
    .await?;
    let (proposed, approved): (i64, i64) = sqlx::query_as(
        "select count(*) filter (where state = 'proposed'), count(*) filter (where state = 'approved')
         from agent_memories where trashed_at is null",
    )
    .fetch_one(pool)
    .await?;
    Ok(Setup {
        availability,
        cap_cents,
        spent_cents,
        posts,
        style_sheet_bytes: style_sheet::get(pool).await?.len(),
        proposed,
        approved,
    })
}
