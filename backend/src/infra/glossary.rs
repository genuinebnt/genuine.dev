//! The glossary's terms (migration 0040).

use sqlx::PgPool;
use uuid::Uuid;

use crate::domain::GlossaryEntry;
use crate::error::AppError;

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

    /// `Validation` when the term is already defined, whatever its case.
    pub async fn add(&self, entry: &GlossaryEntry) -> Result<Uuid, AppError> {
        let id = Uuid::now_v7();
        sqlx::query("insert into glossary_terms (id, term, definition) values ($1, $2, $3)")
            .bind(id)
            .bind(entry.term())
            .bind(entry.definition())
            .execute(&self.pool)
            .await
            .map_err(already_defined)?;
        Ok(id)
    }

    /// `false` when there is no such term.
    pub async fn update(&self, id: Uuid, entry: &GlossaryEntry) -> Result<bool, AppError> {
        let done = sqlx::query(
            "update glossary_terms set term = $2, definition = $3, updated_at = now() where id = $1",
        )
        .bind(id)
        .bind(entry.term())
        .bind(entry.definition())
        .execute(&self.pool)
        .await
        .map_err(already_defined)?;
        Ok(done.rows_affected() > 0)
    }

    pub async fn remove(&self, id: Uuid) -> Result<bool, AppError> {
        let done = sqlx::query("delete from glossary_terms where id = $1")
            .bind(id)
            .execute(&self.pool)
            .await?;
        Ok(done.rows_affected() > 0)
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
