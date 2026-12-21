//! What an audience's runs may use in a day, and how fast they may call tools (docs/AGENT-PLAN.md §66 review 5).
//!
//! The limits come from the contracts ([`agent_domain::Quota`], the host's ceiling lowered by each contract). This module
//! counts what has been used and says whether the next run or the next model call is allowed. Everything is counted over a
//! rolling window rather than a calendar day, so no time zone decides when a visitor may ask again.

use std::time::Duration;

use agent_domain::Quota;
use sqlx::PgPool;

use super::assistant::Audience;
use crate::error::AppError;

/// How long a run waits for the tool-call rate to fall before the model call is refused.
const RATE_WAIT: Duration = Duration::from_secs(20);
const RATE_POLL: Duration = Duration::from_secs(2);

/// What an audience has used. A field is zero when its limit is not set, because it was not counted.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Used {
    /// Runs started in the last day.
    pub runs: u64,
    /// Input and output tokens in the last day.
    pub tokens: u64,
    /// Millionths of a dollar in the last day.
    pub cost_micros: u64,
    /// Tool calls in the last minute.
    pub tool_calls: u64,
}

/// The limit that is used up.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Spent {
    Runs(u32),
    Tokens(u64),
    Cost(u64),
    ToolCalls(u32),
}

impl Spent {
    /// What to tell the person, in the words the refusal carries.
    pub fn words(self) -> String {
        match self {
            Spent::Runs(limit) => format!(
                "The assistant has reached its limit of {limit} questions for today. Try again tomorrow."
            ),
            Spent::Tokens(_) | Spent::Cost(_) => {
                "The assistant has used its allowance for today. Try again tomorrow.".to_owned()
            }
            Spent::ToolCalls(_) => {
                "The assistant is looking things up too fast right now. Try again in a minute."
                    .to_owned()
            }
        }
    }

    /// Whether waiting a little is enough.
    fn clears_soon(self) -> bool {
        matches!(self, Spent::ToolCalls(_))
    }
}

/// The first limit in `quota` that `used` has reached. `starting` says a run is about to begin, which is the only time the
/// number of runs matters: a run already going was counted when it began.
pub fn exceeded(quota: &Quota, used: &Used, starting: bool) -> Option<Spent> {
    let reached = |limit: Option<u64>, now: u64| limit.is_some_and(|limit| now >= limit);
    if starting && reached(quota.runs_per_day.map(u64::from), used.runs) {
        return quota.runs_per_day.map(Spent::Runs);
    }
    if reached(quota.tokens_per_day, used.tokens) {
        return quota.tokens_per_day.map(Spent::Tokens);
    }
    if reached(quota.cost_micros_per_day, used.cost_micros) {
        return quota.cost_micros_per_day.map(Spent::Cost);
    }
    if reached(quota.tool_calls_per_minute.map(u64::from), used.tool_calls) {
        return quota.tool_calls_per_minute.map(Spent::ToolCalls);
    }
    None
}

/// Counts what `audience` has used, asking the database only about the limits `quota` sets.
pub async fn measure(
    pool: &PgPool,
    audience: Audience,
    quota: &Quota,
    starting: bool,
) -> Result<Used, sqlx::Error> {
    let mut used = Used::default();
    if starting && quota.runs_per_day.is_some() {
        let runs: i64 = sqlx::query_scalar(
            "select count(*) from agent_runs \
             where audience = $1 and created_at > now() - interval '24 hours'",
        )
        .bind(audience.name())
        .fetch_one(pool)
        .await?;
        used.runs = non_negative(runs);
    }
    if quota.tokens_per_day.is_some() || quota.cost_micros_per_day.is_some() {
        let (tokens, cost_usd): (i64, f64) = sqlx::query_as(
            "select coalesce(sum(input_tokens + output_tokens), 0)::bigint, \
                    coalesce(sum(cost_usd), 0)::float8 \
             from ai_calls where feature = $1 and created_at > now() - interval '24 hours'",
        )
        .bind(audience.feature().key())
        .fetch_one(pool)
        .await?;
        used.tokens = non_negative(tokens);
        // Millionths of a dollar fit a float exactly far beyond any real day's spend.
        used.cost_micros = (cost_usd.max(0.0) * 1_000_000.0).round() as u64;
    }
    if quota.tool_calls_per_minute.is_some() {
        let calls: i64 = sqlx::query_scalar(
            "select count(*) from agent_run_steps s join agent_runs r on r.id = s.run_id \
             where s.kind = 'tool_result' and s.recorded_at > now() - interval '1 minute' \
               and r.audience = $1",
        )
        .bind(audience.name())
        .fetch_one(pool)
        .await?;
        used.tool_calls = non_negative(calls);
    }
    Ok(used)
}

fn non_negative(count: i64) -> u64 {
    u64::try_from(count).unwrap_or(0)
}

/// Refuses a new run for `audience` when its day's quota is spent, with the sentence to show.
pub async fn admit_start(pool: &PgPool, audience: Audience, quota: &Quota) -> Result<(), AppError> {
    if quota.is_unlimited() {
        return Ok(());
    }
    let used = measure(pool, audience, quota, true).await?;
    match exceeded(quota, &used, true) {
        None => Ok(()),
        Some(spent) => Err(AppError::AiRateLimited(spent.words())),
    }
}

/// Whether `audience`'s next model call is within its quota. A limit that is a rate (tool calls a minute) is waited out for
/// a short while first, so a burst slows a run down rather than ending it; a day's limit ends it at once. A count that
/// cannot be read refuses the call, as the monthly cap does.
pub async fn admit_step(pool: &PgPool, audience: Audience, quota: &Quota) -> bool {
    if quota.is_unlimited() {
        return true;
    }
    let mut waited = Duration::ZERO;
    loop {
        let used = match measure(pool, audience, quota, false).await {
            Ok(used) => used,
            Err(error) => {
                tracing::warn!(%error, "an assistant quota could not be counted");
                return false;
            }
        };
        match exceeded(quota, &used, false) {
            None => return true,
            Some(spent) if spent.clears_soon() && waited < RATE_WAIT => {
                tokio::time::sleep(RATE_POLL).await;
                waited += RATE_POLL;
            }
            Some(_) => return false,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn used(runs: u64, tokens: u64, cost_micros: u64, tool_calls: u64) -> Used {
        Used {
            runs,
            tokens,
            cost_micros,
            tool_calls,
        }
    }

    #[test]
    fn nothing_is_refused_when_no_limit_is_set() {
        assert_eq!(
            exceeded(&Quota::default(), &used(9_999, 9_999, 9_999, 9_999), true),
            None
        );
    }

    #[test]
    fn a_run_is_refused_when_the_days_runs_are_all_used_and_only_at_its_start() {
        let quota = Quota {
            runs_per_day: Some(3),
            ..Quota::default()
        };
        assert_eq!(exceeded(&quota, &used(2, 0, 0, 0), true), None);
        assert_eq!(
            exceeded(&quota, &used(3, 0, 0, 0), true),
            Some(Spent::Runs(3))
        );
        assert_eq!(exceeded(&quota, &used(3, 0, 0, 0), false), None);
    }

    #[test]
    fn spend_and_tool_calls_stop_the_next_call_when_they_reach_the_limit() {
        let quota = Quota {
            tokens_per_day: Some(1_000),
            cost_micros_per_day: Some(50_000),
            tool_calls_per_minute: Some(10),
            ..Quota::default()
        };
        assert_eq!(exceeded(&quota, &used(0, 999, 49_999, 9), false), None);
        assert_eq!(
            exceeded(&quota, &used(0, 1_000, 0, 0), false),
            Some(Spent::Tokens(1_000))
        );
        assert_eq!(
            exceeded(&quota, &used(0, 0, 50_000, 0), false),
            Some(Spent::Cost(50_000))
        );
        assert_eq!(
            exceeded(&quota, &used(0, 0, 0, 10), false),
            Some(Spent::ToolCalls(10))
        );
    }

    #[test]
    fn only_a_rate_is_worth_waiting_for() {
        assert!(Spent::ToolCalls(10).clears_soon());
        assert!(!Spent::Runs(3).clears_soon());
        assert!(!Spent::Cost(1).clears_soon());
    }
}
