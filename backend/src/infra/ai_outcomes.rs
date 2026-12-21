//! What the owner decided about each AI proposal, for the kill-criteria table (docs/AGENT-PLAN.md §47, board A10).

use serde::{Deserialize, Serialize};
use sqlx::{FromRow, PgPool};

use crate::error::AppError;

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

/// Decisions of the last `days` days by kind, most decided first.
pub async fn summary(pool: &PgPool, days: i32) -> Result<Vec<KindOutcomes>, AppError> {
    Ok(sqlx::query_as::<_, KindOutcomes>(
        "select kind, \
                count(*) filter (where outcome = 'accepted') as accepted, \
                count(*) filter (where outcome = 'rejected') as rejected \
         from ai_outcomes where created_at >= now() - make_interval(days => $1) \
         group by kind order by count(*) desc, kind",
    )
    .bind(days)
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
