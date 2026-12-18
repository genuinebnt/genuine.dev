//! The assistant's wiring into this app (docs/AGENT-PLAN.md §33): the harness itself lives in the `agent-*` crates, and
//! only what is specific to genuine.dev (its tools, its settings, its database) belongs here.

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
