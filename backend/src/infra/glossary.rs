//! The glossary's terms (migration 0040).

use sqlx::PgPool;
use uuid::Uuid;

use crate::app::ports::ChangeNote;
use crate::domain::GlossaryEntry;
use crate::error::AppError;
use crate::infra::agent::journal;

pub struct PgGlossary {
    pool: PgPool,
}

/// A term as stored, with how many published posts use it.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct StoredTerm {
    pub id: Uuid,
    pub term: String,
    pub definition: String,
    pub used_in: i64,
}

/// "Used in N posts": the term standing alone in a published post's markdown, case aside. Regex
/// metacharacters in the term are escaped so "C++" or "a.b" mean themselves, and lookarounds stand
/// in for `\m`/`\M` word edges, which cannot sit beside a non-word character like the plus signs.
/// A macro so the query stays a static string.
macro_rules! used_in_sql {
    () => {
        "(select count(*) from documents d \
         where d.kind = 'post' and d.status = 'published' \
           and d.body_markdown ~* ('(?<![[:alnum:]_])' || regexp_replace(g.term, '([.^$*+?(){}|\\\\\\[\\]])', '\\\\\\1', 'g') || '(?![[:alnum:]_])'))::int8"
    };
}

impl PgGlossary {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Every term A to Z.
    pub async fn list(&self) -> Result<Vec<StoredTerm>, AppError> {
        Ok(sqlx::query_as::<_, StoredTerm>(concat!(
            "select g.id, g.term, g.definition, ",
            used_in_sql!(),
            " as used_in from glossary_terms g order by lower(g.term)"
        ))
        .fetch_all(&self.pool)
        .await?)
    }

    /// `Validation` when the term is already defined, whatever its case. `id` lets a caller that must name the term before the
    /// answer (the assistant's journal row) choose it; `note` is that journal row, written in the same transaction.
    pub async fn add(
        &self,
        entry: &GlossaryEntry,
        id: Option<Uuid>,
        note: Option<&ChangeNote>,
    ) -> Result<Uuid, AppError> {
        let id = id.unwrap_or_else(Uuid::now_v7);
        let mut tx = self.pool.begin().await?;
        sqlx::query("insert into glossary_terms (id, term, definition) values ($1, $2, $3)")
            .bind(id)
            .bind(entry.term())
            .bind(entry.definition())
            .execute(&mut *tx)
            .await
            .map_err(already_defined)?;
        journal::commit_noted(tx, note).await?;
        Ok(id)
    }

    /// `false` when there is no such term, in which case nothing is written, the journal row included.
    pub async fn update(
        &self,
        id: Uuid,
        entry: &GlossaryEntry,
        note: Option<&ChangeNote>,
    ) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let done = sqlx::query(
            "update glossary_terms set term = $2, definition = $3, updated_at = now() where id = $1",
        )
        .bind(id)
        .bind(entry.term())
        .bind(entry.definition())
        .execute(&mut *tx)
        .await
        .map_err(already_defined)?;
        let found = done.rows_affected() > 0;
        if found {
            journal::commit_noted(tx, note).await?;
        }
        Ok(found)
    }

    /// `false` when there is no such term, in which case nothing is written, the journal row included.
    pub async fn remove(&self, id: Uuid, note: Option<&ChangeNote>) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let done = sqlx::query("delete from glossary_terms where id = $1")
            .bind(id)
            .execute(&mut *tx)
            .await?;
        let found = done.rows_affected() > 0;
        if found {
            journal::commit_noted(tx, note).await?;
        }
        Ok(found)
    }
}

fn already_defined(err: sqlx::Error) -> AppError {
    match &err {
        sqlx::Error::Database(db) if db.is_unique_violation() => {
            AppError::Validation("that term is already defined".to_owned())
        }
        _ => AppError::Db(err),
    }
}
