//! How many things each of the Extras pages holds, for the switcher above them.

use sqlx::PgPool;

use crate::error::AppError;
use crate::infra::newsletter;

#[derive(Debug, Clone, sqlx::FromRow)]
struct Counted {
    glossary: i64,
    guestbook: i64,
    til: i64,
    changelog: i64,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct ExtrasCounts {
    pub glossary: i64,
    pub guestbook: i64,
    pub til: i64,
    pub changelog: i64,
    pub newsletter: i64,
}

/// Counts only what a reader can see: approved notes, published documents.
pub async fn counts(pool: &PgPool) -> Result<ExtrasCounts, AppError> {
    let counted = sqlx::query_as::<_, Counted>(
        "select (select count(*) from glossary_terms) as glossary, \
                (select count(*) from guestbook_notes where approved_at is not null) as guestbook, \
                (select count(*) from documents where kind = 'til' and status = 'published') as til, \
                (select count(*) from document_changes c join documents d on d.id = c.document_id \
                  where d.status = 'published' and d.kind in ('post', 'til')) as changelog",
    )
    .fetch_one(pool)
    .await?;
    let newsletter = newsletter::sent_issues(pool).await?.len() as i64;
    Ok(ExtrasCounts {
        glossary: counted.glossary,
        guestbook: counted.guestbook,
        til: counted.til,
        changelog: counted.changelog,
        newsletter,
    })
}
