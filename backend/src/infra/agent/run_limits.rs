//! The most one run of the owner's agents may use, when the owner set it in Settings > AI (docs/AGENT-PLAN.md §13).
//!
//! An agent's contract carries its own limits. A number set here replaces that one for every agent of the owner's; a blank
//! leaves each agent's own. Visitors' agents are never changed by this, and the monthly cap still stops a run whatever is
//! set here.

use agent_core::Limits;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

/// Where the limits are kept in `site_settings`.
pub const KEY: &str = "ai_run_limits";

/// Room the owner may give a run. The ceilings are what a runaway loop could cost before anything notices, not a judgement
/// about what is sensible.
const STEPS: std::ops::RangeInclusive<u32> = 1..=100;
const SECONDS: std::ops::RangeInclusive<u32> = 10..=1_800;
const TOKENS: std::ops::RangeInclusive<u64> = 1_000..=2_000_000;
const CENTS: std::ops::RangeInclusive<u32> = 1..=1_000;

/// One optional number per limit; absent means the agent's own.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RunLimits {
    pub steps: Option<u32>,
    pub seconds: Option<u32>,
    pub tokens: Option<u64>,
    pub cents: Option<u32>,
}

impl RunLimits {
    /// What is wrong with these numbers, in a sentence for the owner; none when they are all acceptable.
    pub fn problem(&self) -> Option<String> {
        fn out_of<T: PartialOrd + std::fmt::Display>(
            name: &str,
            value: Option<T>,
            allowed: &std::ops::RangeInclusive<T>,
        ) -> Option<String> {
            value.filter(|value| !allowed.contains(value)).map(|_| {
                format!(
                    "{name} must be between {} and {}",
                    allowed.start(),
                    allowed.end()
                )
            })
        }
        out_of("Steps", self.steps, &STEPS)
            .or_else(|| out_of("Seconds", self.seconds, &SECONDS))
            .or_else(|| out_of("Tokens", self.tokens, &TOKENS))
            .or_else(|| out_of("Cents", self.cents, &CENTS))
    }

    /// `agent`'s own limits with the owner's numbers laid over them.
    pub fn over(&self, agent: Limits) -> Limits {
        Limits {
            max_steps: self.steps.unwrap_or(agent.max_steps),
            max_wall_ms: self
                .seconds
                .map_or(agent.max_wall_ms, |seconds| u64::from(seconds) * 1_000),
            max_tokens: self.tokens.unwrap_or(agent.max_tokens),
            max_cost_micros: self
                .cents
                .map_or(agent.max_cost_micros, |cents| u64::from(cents) * 10_000),
            ..agent
        }
    }
}

/// The saved limits; none set when nothing was saved or the stored value cannot be read.
pub async fn load(pool: &PgPool) -> RunLimits {
    let saved: Option<serde_json::Value> =
        sqlx::query_scalar("select value from site_settings where key = $1")
            .bind(KEY)
            .fetch_optional(pool)
            .await
            .unwrap_or_else(|error| {
                tracing::warn!(%error, "the saved run limits could not be read");
                None
            });
    saved
        .and_then(|value| serde_json::from_value(value).ok())
        .unwrap_or_default()
}

/// Keeps the limits.
pub async fn save(pool: &PgPool, limits: &RunLimits) -> Result<(), sqlx::Error> {
    sqlx::query(
        "insert into site_settings (key, value) values ($1, $2) \
         on conflict (key) do update set value = excluded.value, updated_at = now()",
    )
    .bind(KEY)
    .bind(serde_json::json!(limits))
    .execute(pool)
    .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_number_replaces_the_agents_own_and_a_blank_keeps_it() {
        let own = Limits::default();
        let set = RunLimits {
            steps: Some(30),
            cents: Some(40),
            ..Default::default()
        };
        let limits = set.over(own);
        assert_eq!(limits.max_steps, 30);
        assert_eq!(limits.max_cost_micros, 400_000);
        assert_eq!(limits.max_wall_ms, own.max_wall_ms);
        assert_eq!(limits.max_tokens, own.max_tokens);
    }

    #[test]
    fn a_number_outside_what_a_run_may_have_is_named_in_the_problem() {
        assert_eq!(RunLimits::default().problem(), None);
        let fine = RunLimits {
            steps: Some(24),
            seconds: Some(120),
            tokens: Some(60_000),
            cents: Some(25),
        };
        assert_eq!(fine.problem(), None);
        let none_at_all = RunLimits {
            steps: Some(0),
            ..Default::default()
        };
        assert_eq!(
            none_at_all.problem().as_deref(),
            Some("Steps must be between 1 and 100")
        );
        let a_day = RunLimits {
            seconds: Some(86_400),
            ..Default::default()
        };
        assert!(
            a_day
                .problem()
                .is_some_and(|text| text.starts_with("Seconds"))
        );
    }
}
