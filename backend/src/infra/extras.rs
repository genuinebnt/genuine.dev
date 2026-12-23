//! How many things each of the Extras pages holds, for the switcher above them.

use sqlx::PgPool;

use crate::error::AppError;

#[derive(Debug, Clone, sqlx::FromRow, serde::Serialize)]
pub struct ExtrasCounts {
    pub glossary: i64,
    pub guestbook: i64,
    pub til: i64,
    pub changelog: i64,
}

/// Counts only what a reader can see: approved notes, published documents.
pub async fn counts(pool: &PgPool) -> Result<ExtrasCounts, AppError> {
    let counts = sqlx::query_as::<_, ExtrasCounts>(
        "select (select count(*) from glossary_terms) as glossary, \
                (select count(*) from guestbook_notes where approved_at is not null) as guestbook, \
                (select count(*) from documents where kind = 'til' and status = 'published') as til, \
                (select count(*) from document_changes c join documents d on d.id = c.document_id \
                  where d.status = 'published' and d.kind in ('post', 'til')) as changelog",
    )
    .fetch_one(pool)
    .await?;
    Ok(counts)
}
