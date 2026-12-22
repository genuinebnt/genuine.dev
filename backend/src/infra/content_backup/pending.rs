//! The owner's unpublished changes to live posts (`document_working_copies`, docs/AGENT-PLAN.md §39) in the backup.
//!
//! Not one of the [`collections`](super::collections): a copy hangs on a document, so it is restored after the documents
//! are, and what it was started from has to be said in the restored database's own terms.

use std::collections::BTreeSet;

use serde_json::Value;
use sqlx::PgConnection;

use crate::error::AppError;

pub const PENDING_FILE: &str = "content/working-copies.json";

/// Every open copy, by the slug of its post. A copy that was published or discarded has been answered and stays behind.
pub async fn export(conn: &mut PgConnection) -> Result<Value, AppError> {
    Ok(sqlx::query_scalar(
        "select coalesce(jsonb_agg(to_jsonb(c) order by c.slug), '[]'::jsonb) from \
         (select d.slug, w.base_version, w.title, w.summary, w.body_markdown, w.cover_image, w.metadata, w.source, w.updated_at \
          from document_working_copies w join documents d on d.id = w.document_id \
          where w.closed_at is null and d.origin = 'owner') c",
    )
    .fetch_one(conn)
    .await?)
}

/// Adds the copies whose post has none, open or closed: one the owner already published or discarded here does not come back.
/// `same_as_backup` are the posts that read as they did when the backup was taken, so their copy can be published as it is.
/// On any other post the copy keeps the version it was started from, and publishing it asks the owner to compare first.
pub async fn import(
    conn: &mut PgConnection,
    rows: &Value,
    same_as_backup: &BTreeSet<String>,
) -> Result<i64, AppError> {
    let same: Vec<&str> = same_as_backup.iter().map(String::as_str).collect();
    Ok(sqlx::query_scalar(
        "with added as (\
            insert into document_working_copies \
                (document_id, base_version, title, summary, body_markdown, cover_image, metadata, source, updated_at) \
            select d.id, \
                case when d.slug = any($2) then (extract(epoch from d.updated_at) * 1000000)::bigint::text else x.base_version end, \
                x.title, x.summary, x.body_markdown, x.cover_image, x.metadata, x.source, x.updated_at \
            from jsonb_to_recordset($1::jsonb) as x(slug text, base_version text, title text, summary text, body_markdown text, \
                cover_image text, metadata jsonb, source text, updated_at timestamptz) \
            join documents d on d.slug = x.slug \
            on conflict (document_id) do nothing returning 1) select count(*) from added",
    )
    .bind(rows)
    .bind(same)
    .fetch_one(conn)
    .await?)
}
