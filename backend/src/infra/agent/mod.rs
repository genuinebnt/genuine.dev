//! The assistant's wiring into this app (docs/AGENT-PLAN.md §33): the harness itself lives in the `agent-*` crates, and
//! only what is specific to genuine.dev (its tools, its settings, its database) belongs here.

pub mod assistant;
pub mod site_pack;

use agent_model_rig::RigModel;
use agent_store_postgres::PgRunStore;
use sqlx::PgPool;

use crate::domain::AiSettings;
use crate::error::AppError;
use crate::infra::ai::{completion_model, resolve_api_key};

/// The most one assistant step may write. A run's total is bounded by its own budget; this only stops a single runaway
/// reply.
const MAX_STEP_TOKENS: u64 = 4_096;

/// The assistant's model, built from the same provider settings every other AI feature uses, so one key, one base URL
/// check and one monthly cap serve them all.
pub async fn model_from_settings(settings: &AiSettings) -> Result<RigModel, AppError> {
    let api_key = resolve_api_key(settings)
        .ok_or_else(|| AppError::Ai("no API key configured for the active AI provider".into()))?;
    let model = completion_model(settings, api_key).await?;
    Ok(RigModel::new(model).with_max_tokens(MAX_STEP_TOKENS))
}

/// Where runs are recorded: the app's own database, in the tables migration 0080 created.
pub fn run_store(pool: PgPool) -> PgRunStore {
    PgRunStore::new(pool)
}

#[cfg(test)]
mod tests {
    /// The crate ships its tables as `MIGRATION_SQL`; the app applies a numbered copy. They must not drift, or a crate
    /// test would pass against tables the app never created.
    #[test]
    fn the_run_log_migration_matches_the_crates_own_sql() {
        let app_copy = include_str!("../../../migrations/0080_agent_runs.sql");
        assert_eq!(app_copy, agent_store_postgres::MIGRATION_SQL);
    }
}
