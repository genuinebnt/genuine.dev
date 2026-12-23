//! What the owner decided about each AI proposal, for the kill-criteria table (docs/AGENT-PLAN.md §47, board A10).

use serde::{Deserialize, Serialize};
use sqlx::{FromRow, PgPool};

use crate::error::AppError;
use crate::infra::agent::proposals::GLOSSARY_TERM;

const MAX_KIND_CHARS: usize = 60;

/// The owner's decision on one proposal.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Outcome {
    /// The proposal was applied.
    Accepted,
    /// The proposal was dismissed.
    Rejected,
}

impl Outcome {
    fn key(self) -> &'static str {
        match self {
            Self::Accepted => "accepted",
            Self::Rejected => "rejected",
        }
    }
}

/// A proposal label that is safe to store: trimmed, one line, never empty.
pub fn clean_kind(kind: &str) -> Option<String> {
    let flat = kind.split_whitespace().collect::<Vec<_>>().join(" ");
    (!flat.is_empty()).then(|| flat.chars().take(MAX_KIND_CHARS).collect())
}

/// Writes one decision down. The label must pass [`clean_kind`].
pub async fn record(pool: &PgPool, kind: &str, outcome: Outcome) -> Result<(), AppError> {
    let Some(kind) = clean_kind(kind) else {
        return Ok(());
    };
    sqlx::query("insert into ai_outcomes (kind, outcome) values ($1, $2)")
        .bind(kind)
        .bind(outcome.key())
        .execute(pool)
        .await?;
    Ok(())
}

/// One kind of proposal over the window.
#[derive(Debug, Serialize, FromRow)]
pub struct KindOutcomes {
    pub kind: String,
    pub accepted: i64,
    pub rejected: i64,
}

/// What the page calls the terms the glossary job suggests. They wait in the inbox as proposals, not in this table.
const GLOSSARY_TERMS: &str = "Glossary term";

/// Decisions of the last `days` days by kind, most decided first. A term the assistant proposed in a chat counts for its agent.
pub async fn summary(pool: &PgPool, days: i32) -> Result<Vec<KindOutcomes>, AppError> {
    Ok(sqlx::query_as::<_, KindOutcomes>(
        "with decided as ( \
             select kind, outcome from ai_outcomes where created_at >= now() - make_interval(days => $1) \
             union all \
             select $2, state from agent_proposals where kind = $3 and run_id is null \
                    and state in ('accepted', 'rejected') and decided_at >= now() - make_interval(days => $1)) \
         select kind, \
                count(*) filter (where outcome = 'accepted') as accepted, \
                count(*) filter (where outcome = 'rejected') as rejected \
         from decided group by kind order by count(*) desc, kind",
    )
    .bind(days)
    .bind(GLOSSARY_TERMS)
    .bind(GLOSSARY_TERM)
    .fetch_all(pool)
    .await?)
}

/// What one of the assistant's agents proposed and cost over the window, with the window before it to compare against.
#[derive(Debug, PartialEq, Serialize, FromRow)]
pub struct AgentOutcomes {
    pub agent: String,
    pub accepted: i64,
    pub rejected: i64,
    /// What the agent's model calls cost. None when no call of the window names it, which is not the same as free.
    pub cost_usd: Option<f64>,
    pub accepted_before: i64,
    pub cost_before_usd: Option<f64>,
}

/// Each agent whose proposals the owner decided in the last `days` days. A run that named no agent is `usual`, the agent the
/// owner's chat uses. What the checker costs is not counted: it serves every agent.
pub async fn by_agent(
    pool: &PgPool,
    days: i32,
    usual: &str,
) -> Result<Vec<AgentOutcomes>, AppError> {
    Ok(sqlx::query_as(
        "with decided as ( \
             select coalesce(r.agent, $2) as agent, p.state, \
                    p.decided_at >= now() - make_interval(days => $1) as recent \
             from agent_proposals p join agent_runs r on r.id = p.run_id \
             where p.state in ('accepted', 'rejected') and p.decided_at >= now() - make_interval(days => 2 * $1)), \
         spent as ( \
             select agent, \
                    sum(cost_usd) filter (where created_at >= now() - make_interval(days => $1)) as now_usd, \
                    sum(cost_usd) filter (where created_at < now() - make_interval(days => $1)) as before_usd \
             from ai_calls where agent is not null and created_at >= now() - make_interval(days => 2 * $1) group by agent) \
         select d.agent, \
                count(*) filter (where recent and state = 'accepted') as accepted, \
                count(*) filter (where recent and state = 'rejected') as rejected, \
                max(s.now_usd) as cost_usd, \
                count(*) filter (where not recent and state = 'accepted') as accepted_before, \
                max(s.before_usd) as cost_before_usd \
         from decided d left join spent s on s.agent = d.agent \
         group by d.agent having count(*) filter (where recent) > 0 \
         order by count(*) filter (where recent) desc, d.agent",
    )
    .bind(days)
    .bind(usual)
    .fetch_all(pool)
    .await?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_label_is_flattened_and_cut() {
        assert_eq!(clean_kind("  Cut \n to N ").as_deref(), Some("Cut to N"));
        assert_eq!(
            clean_kind(&"x".repeat(200)).map(|k| k.chars().count()),
            Some(MAX_KIND_CHARS)
        );
    }

    #[test]
    fn a_blank_label_is_not_stored() {
        assert_eq!(clean_kind(" \n "), None);
    }
}
