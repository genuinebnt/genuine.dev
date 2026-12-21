//! Which skill texts each run was given (docs/AGENT-PLAN.md §3): the Postgres side of `agent_runtime::shelf::SkillLog`.

use agent_core::RunId;
use agent_ports::BoxFuture;
use agent_runtime::shelf::SkillLog;
use sqlx::PgPool;

/// Notes in `agent_run_skills`.
pub struct PgSkillLog {
    pool: PgPool,
}

impl PgSkillLog {
    /// A log over `pool`.
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl SkillLog for PgSkillLog {
    fn saw<'a>(
        &'a self,
        run: RunId,
        name: &'a str,
        version: &'a str,
    ) -> BoxFuture<'a, Result<(), String>> {
        Box::pin(async move {
            sqlx::query(
                "insert into agent_run_skills (run_id, skill, version) values ($1, $2, $3)
                 on conflict do nothing",
            )
            .bind(run.0)
            .bind(name)
            .bind(version)
            .execute(&self.pool)
            .await
            .map(|_| ())
            .map_err(|error| error.to_string())
        })
    }
}

/// The skills a run was given, each with the version of the text it read, by name.
pub async fn given_to(pool: &PgPool, run: RunId) -> Result<Vec<(String, String)>, sqlx::Error> {
    sqlx::query_as(
        "select skill, version from agent_run_skills where run_id = $1 order by skill, first_loaded_at",
    )
    .bind(run.0)
    .fetch_all(pool)
    .await
}
