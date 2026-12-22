//! Which Discussion belongs to which post, in Postgres.

use sqlx::PgPool;
use uuid::Uuid;

use crate::app::ports::{DiscussionError, ThreadRef, ThreadStore};
use crate::domain::RepoName;
use crate::error::AppError;

pub struct PgThreadStore<'a>(pub &'a PgPool);

impl ThreadStore for PgThreadStore<'_> {
    async fn find(
        &self,
        document_id: Uuid,
        repo: &RepoName,
    ) -> Result<Option<ThreadRef>, DiscussionError> {
        let row: Option<(String, String)> = sqlx::query_as(
            "select node_id, url from comment_threads where document_id = $1 and repo = $2",
        )
        .bind(document_id)
        .bind(repo.to_string())
        .fetch_optional(self.0)
        .await
        .map_err(AppError::from)?;
        Ok(row.map(|(id, url)| ThreadRef { id, url }))
    }

    async fn remember(
        &self,
        document_id: Uuid,
        repo: &RepoName,
        thread: &ThreadRef,
    ) -> Result<(), DiscussionError> {
        sqlx::query(
            "insert into comment_threads (document_id, repo, node_id, url) values ($1, $2, $3, $4) \
             on conflict (document_id, repo) do update set node_id = excluded.node_id, url = excluded.url",
        )
        .bind(document_id)
        .bind(repo.to_string())
        .bind(&thread.id)
        .bind(&thread.url)
        .execute(self.0)
        .await
        .map_err(AppError::from)?;
        Ok(())
    }
}

/// Counts one comment posted through the site, for analytics (see the `comment_tally` table).
pub async fn count_comment(pool: &PgPool) -> Result<(), AppError> {
    sqlx::query("insert into comment_tally default values")
        .execute(pool)
        .await?;
    Ok(())
}
