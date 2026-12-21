//! How often each assistant tool was asked for lately, for the Packs screen (docs/redesign board A11, "Used 30 d").
//!
//! Counted from the run log's `model_finished` steps, because a `tool_result` step names only the call, not the tool.
//! A call that was refused or failed still counts: the number says what the assistant reached for, not what worked.

use serde::Serialize;
use sqlx::PgPool;
use time::OffsetDateTime;

use crate::error::AppError;

/// The window the Packs screen shows.
pub const DAYS: i32 = 30;

/// One tool's use in the window.
#[derive(Debug, Serialize, sqlx::FromRow, PartialEq)]
pub struct ToolUse {
    pub tool: String,
    pub calls: i64,
    #[serde(with = "time::serde::rfc3339")]
    pub last_at: OffsetDateTime,
}

/// Every tool asked for at least once in the last [`DAYS`] days, busiest first.
pub async fn lately(pool: &PgPool) -> Result<Vec<ToolUse>, AppError> {
    Ok(sqlx::query_as(
        "select c ->> 'tool' as tool, count(*)::int8 as calls, max(s.recorded_at) as last_at
         from agent_run_steps s
         cross join lateral jsonb_array_elements(
             case when jsonb_typeof(s.payload #> '{event,calls}') = 'array' then s.payload #> '{event,calls}' else '[]'::jsonb end
         ) c
         where s.kind = 'model_finished' and s.recorded_at > now() - make_interval(days => $1)
           and c ->> 'tool' is not null
         group by 1
         order by calls desc, tool",
    )
    .bind(DAYS)
    .fetch_all(pool)
    .await?)
}
