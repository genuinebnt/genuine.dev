//! Where a run keeps a result that was too long to show the model (docs/AGENT-PLAN.md §7, §11): the Postgres side of
//! `agent_ports::ArtifactStore`. A handle is `art_` and the row's id; it opens only for the run that made it.

use agent_core::RunId;
use agent_ports::{ArtifactStore, BoxFuture};
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use uuid::Uuid;

/// Artifacts in `agent_artifacts`.
pub struct PgArtifacts {
    pool: PgPool,
}

impl PgArtifacts {
    /// A store over `pool`.
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

fn handle_for(id: Uuid) -> String {
    format!("art_{}", id.simple())
}

fn id_of(handle: &str) -> Option<Uuid> {
    Uuid::parse_str(handle.strip_prefix("art_")?).ok()
}

impl ArtifactStore for PgArtifacts {
    fn put(
        &self,
        run: RunId,
        kind: &str,
        content: String,
    ) -> BoxFuture<'_, Result<String, String>> {
        let kind = kind.to_owned();
        Box::pin(async move {
            let id = Uuid::now_v7();
            let digest: String = Sha256::digest(content.as_bytes())
                .iter()
                .map(|byte| format!("{byte:02x}"))
                .collect();
            sqlx::query(
                "insert into agent_artifacts (id, run_id, kind, content, size_bytes, content_sha256)
                 values ($1, $2, $3, $4, $5, $6)",
            )
            .bind(id)
            .bind(run.0)
            .bind(&kind)
            .bind(&content)
            .bind(i32::try_from(content.len()).unwrap_or(i32::MAX))
            .bind(&digest)
            .execute(&self.pool)
            .await
            .map_err(|error| error.to_string())?;
            Ok(handle_for(id))
        })
    }

    fn get<'a>(
        &'a self,
        run: RunId,
        handle: &'a str,
    ) -> BoxFuture<'a, Result<Option<String>, String>> {
        Box::pin(async move {
            let Some(id) = id_of(handle) else {
                return Ok(None);
            };
            sqlx::query_scalar("select content from agent_artifacts where id = $1 and run_id = $2")
                .bind(id)
                .bind(run.0)
                .fetch_optional(&self.pool)
                .await
                .map_err(|error| error.to_string())
        })
    }
}
