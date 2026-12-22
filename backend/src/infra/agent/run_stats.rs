//! How long the owner's runs usually take, so a long wait can say "usually 40 s to 2 min" and plan-first can say what it will
//! cost (docs/AGENT-PLAN.md §53). Read from the run index and the run log as they are; there is no table of its own to keep in
//! step with them.

use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use crate::error::AppError;

/// How many of an agent's latest runs the range is read from.
const WINDOW: i64 = 30;
/// Runs shorter than this say nothing about a wait the owner has already sat through for this long.
const LONG_RUN_MS: i64 = 10_000;
/// Fewer runs than this are not a history, so no range is shown.
const MIN_RUNS: i64 = 5;

/// What the agent's longer runs usually take and cost.
#[derive(Debug, Serialize, PartialEq, sqlx::FromRow)]
pub struct Estimate {
    /// How many runs it is read from.
    pub runs: i64,
    /// Half of those runs were over in this long, in milliseconds.
    pub p50_ms: i64,
    /// Nine in ten were over in this long.
    pub p90_ms: i64,
    /// The middle run's model cost, in millionths of a dollar.
    pub cost_p50_micros: i64,
}

/// What `run` has cost so far, in millionths of a dollar, from its log.
pub async fn cost_so_far(pool: &PgPool, run: Uuid) -> Result<u64, AppError> {
    let micros: i64 = sqlx::query_scalar(
        "select coalesce(sum((payload #>> '{event,usage,cost_micros}')::bigint), 0)::int8
         from agent_run_steps where run_id = $1 and kind = 'model_finished'",
    )
    .bind(run)
    .fetch_one(pool)
    .await?;
    Ok(u64::try_from(micros).unwrap_or(0))
}

/// The usual duration and cost of `agent`'s runs that took at least ten seconds, from its last thirty. Runs that waited for
/// the owner's answer to a card are left out (that time is theirs, not the assistant's), as are runs that did not finish.
/// `None` when fewer than five such runs exist.
pub async fn of_agent(pool: &PgPool, agent: &str) -> Result<Option<Estimate>, AppError> {
    let found: Option<Estimate> = sqlx::query_as(
        "with latest as (
             select r.id,
                    extract(epoch from (r.ended_at - r.created_at)) * 1000 as ms,
                    (select coalesce(sum((s.payload #>> '{event,usage,cost_micros}')::bigint), 0)
                       from agent_run_steps s
                      where s.run_id = r.id and s.kind = 'model_finished') as cost
               from agent_runs r
              where r.audience = 'admin' and r.state = 'finished' and r.ended_at is not null
                and coalesce(r.agent, 'assistant') = $1
                and not exists (select 1 from agent_run_steps o where o.run_id = r.id and o.kind = 'owner_decision')
              order by r.created_at desc
              limit $2
         ), long as (select * from latest where ms >= $3)
         select count(*)::int8 as runs,
                coalesce(percentile_cont(0.5) within group (order by ms), 0)::int8 as p50_ms,
                coalesce(percentile_cont(0.9) within group (order by ms), 0)::int8 as p90_ms,
                coalesce(percentile_cont(0.5) within group (order by cost), 0)::int8 as cost_p50_micros
           from long",
    )
    .bind(agent)
    .bind(WINDOW)
    .bind(LONG_RUN_MS)
    .fetch_optional(pool)
    .await?;
    Ok(found.filter(|estimate| estimate.runs >= MIN_RUNS))
}
