//! Postgres reads and writes for redirect rules (migration 0062), and the document rename
//! that writes one.

use serde_json::Value as JsonValue;
use sqlx::PgPool;
use time::OffsetDateTime;

use crate::app::ports::ChangeNote;
use crate::domain::{Kind, RedirectKind, RedirectRule, find_loop, public_path};
use crate::error::AppError;
use crate::infra::agent::journal;
use crate::infra::agent::memory_scope::{Scope, follow_rename};

#[derive(sqlx::FromRow)]
struct RuleRow {
    from_path: String,
    to_path: String,
    kind: String,
    created_at: OffsetDateTime,
}

/// A stored rule and when it was made.
pub struct StoredRedirect {
    pub rule: RedirectRule,
    pub created_at: OffsetDateTime,
}

impl TryFrom<RuleRow> for StoredRedirect {
    type Error = AppError;

    fn try_from(row: RuleRow) -> Result<Self, AppError> {
        Ok(Self {
            rule: RedirectRule {
                from_path: row.from_path,
                to_path: row.to_path,
                kind: RedirectKind::parse(&row.kind)?,
            },
            created_at: row.created_at,
        })
    }
}

pub struct PgRedirectRepository {
    pool: PgPool,
}

impl PgRedirectRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Every rule, newest first.
    pub async fn list(&self) -> Result<Vec<StoredRedirect>, AppError> {
        list_rules(&self.pool).await
    }

    /// Adds or replaces the rule for `rule.from_path`, refusing one that would bounce readers in a circle.
    pub async fn save(
        &self,
        rule: &RedirectRule,
        note: Option<&ChangeNote>,
    ) -> Result<(), AppError> {
        let mut tx = self.pool.begin().await?;
        // Two simultaneous saves could each look safe alone and loop together.
        sqlx::query("lock table redirects in share row exclusive mode")
            .execute(&mut *tx)
            .await?;
        let existing: Vec<RedirectRule> = list_rules(&mut *tx)
            .await?
            .into_iter()
            .map(|stored| stored.rule)
            .collect();
        if let Some(chain) = find_loop(&existing, rule) {
            return Err(AppError::Validation(format!(
                "that would loop: {}",
                chain.join(" → ")
            )));
        }
        upsert_rule(&mut tx, rule).await?;
        journal::commit_noted(tx, note).await
    }

    /// Whether a rule for `from_path` existed; when none did, nothing is written, the journal row included.
    pub async fn delete(
        &self,
        from_path: &str,
        note: Option<&ChangeNote>,
    ) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let removed = sqlx::query("delete from redirects where from_path = $1")
            .bind(from_path)
            .execute(&mut *tx)
            .await?
            .rows_affected()
            > 0;
        if removed {
            journal::commit_noted(tx, note).await?;
        }
        Ok(removed)
    }

    /// Moves a document to a new slug in one transaction and leaves a redirect from its old
    /// address. Returns `false` when no document has `old_slug` (a document never saved under it).
    pub async fn rename_document(&self, old_slug: &str, new_slug: &str) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let found: Option<(String, JsonValue)> =
            sqlx::query_as("select kind, metadata from documents where slug = $1 for update")
                .bind(old_slug)
                .fetch_optional(&mut *tx)
                .await?;
        let Some((kind, metadata)) = found else {
            return Ok(false);
        };
        let kind = Kind::parse(&kind)
            .ok_or_else(|| AppError::Validation(format!("unknown document kind `{kind}`")))?;
        if kind == Kind::Wiki || (kind == Kind::Page && old_slug == "home") {
            return Err(AppError::Validation(
                "this page keeps its address: wiki pages move with their book".to_owned(),
            ));
        }
        let taken: bool =
            sqlx::query_scalar("select exists (select 1 from documents where slug = $1)")
                .bind(new_slug)
                .fetch_one(&mut *tx)
                .await?;
        if taken {
            return Err(AppError::Validation(format!(
                "`{new_slug}` already belongs to another document"
            )));
        }

        // `updated_at` stays: the save that follows a rename stamps it, and bumping it here would make
        // the version the editor loaded look like someone else's save.
        sqlx::query("update documents set slug = $2 where slug = $1")
            .bind(old_slug)
            .bind(new_slug)
            .execute(&mut *tx)
            .await?;
        sqlx::query(
            "update document_links set to_slug = $2 where to_slug = $1 and not exists ( \
               select 1 from document_links other \
               where other.from_document_id = document_links.from_document_id and other.to_slug = $2)",
        )
        .bind(old_slug)
        .bind(new_slug)
        .execute(&mut *tx)
        .await?;
        follow_rename(&mut tx, &Scope::Post(old_slug.to_owned()), new_slug).await?;

        if let (Some(from), Some(to)) = (
            public_path(kind, old_slug, &metadata),
            public_path(kind, new_slug, &metadata),
        ) {
            // Renaming back reclaims the address; older redirects keep one hop to the live page.
            sqlx::query("delete from redirects where from_path = $1")
                .bind(&to)
                .execute(&mut *tx)
                .await?;
            sqlx::query("update redirects set to_path = $2 where to_path = $1")
                .bind(&from)
                .bind(&to)
                .execute(&mut *tx)
                .await?;
            upsert_rule(
                &mut tx,
                &RedirectRule::new(&from, &to, RedirectKind::Rename)?,
            )
            .await?;
        }
        tx.commit().await?;
        Ok(true)
    }
}

async fn list_rules<'e, E>(executor: E) -> Result<Vec<StoredRedirect>, AppError>
where
    E: sqlx::PgExecutor<'e>,
{
    let rows = sqlx::query_as::<_, RuleRow>(
        "select from_path, to_path, kind, created_at from redirects order by created_at desc, from_path",
    )
    .fetch_all(executor)
    .await?;
    rows.into_iter().map(StoredRedirect::try_from).collect()
}

async fn upsert_rule(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    rule: &RedirectRule,
) -> Result<(), AppError> {
    sqlx::query(
        "insert into redirects (from_path, to_path, kind) values ($1, $2, $3) \
         on conflict (from_path) do update set to_path = excluded.to_path, kind = excluded.kind, created_at = now()",
    )
    .bind(&rule.from_path)
    .bind(&rule.to_path)
    .bind(rule.kind.as_str())
    .execute(&mut **tx)
    .await?;
    Ok(())
}
