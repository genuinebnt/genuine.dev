//! The owner's stored agent specs (docs/redesign board A11, docs/AGENT-PLAN.md §36): append-only versions of a spec's text.
//! A stored spec is a draft: nothing here makes an agent run.

use serde::Serialize;
use sha2::{Digest, Sha256};
use sqlx::{FromRow, PgPool};

use crate::error::AppError;

/// One stored version, without its text.
#[derive(Debug, Serialize, FromRow)]
pub struct StoredVersion {
    pub name: String,
    pub version: i32,
    pub content_hash: String,
    pub note: String,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: time::OffsetDateTime,
}

/// A stored version with its text.
#[derive(Debug, Serialize, FromRow)]
pub struct StoredSpec {
    pub name: String,
    pub version: i32,
    pub toml: String,
    pub content_hash: String,
    pub note: String,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: time::OffsetDateTime,
}

/// A short hash of the spec's canonical text, shown next to its version.
pub fn content_hash(canonical_toml: &str) -> String {
    let digest = Sha256::digest(canonical_toml.as_bytes());
    digest
        .iter()
        .take(6)
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// Every stored version, newest name order then newest version first.
pub async fn list(pool: &PgPool) -> Result<Vec<StoredVersion>, AppError> {
    Ok(sqlx::query_as::<_, StoredVersion>(
        "select name, version, content_hash, note, created_at from agent_specs order by name, version desc",
    )
    .fetch_all(pool)
    .await?)
}

/// One version with its text.
pub async fn get(pool: &PgPool, name: &str, version: i32) -> Result<Option<StoredSpec>, AppError> {
    Ok(sqlx::query_as::<_, StoredSpec>(
        "select name, version, toml, content_hash, note, created_at from agent_specs where name = $1 and version = $2",
    )
    .bind(name)
    .bind(version)
    .fetch_optional(pool)
    .await?)
}

/// The highest stored version of `name`.
pub async fn latest_version(pool: &PgPool, name: &str) -> Result<Option<i32>, AppError> {
    Ok(
        sqlx::query_scalar::<_, Option<i32>>(
            "select max(version) from agent_specs where name = $1",
        )
        .bind(name)
        .fetch_one(pool)
        .await?,
    )
}

/// Stores a new version. The primary key refuses a version that already exists.
pub async fn insert(
    pool: &PgPool,
    name: &str,
    version: i32,
    toml: &str,
    content_hash: &str,
    note: &str,
) -> Result<(), AppError> {
    sqlx::query(
        "insert into agent_specs (name, version, toml, content_hash, note) values ($1, $2, $3, $4, $5)",
    )
    .bind(name)
    .bind(version)
    .bind(toml)
    .bind(content_hash)
    .bind(note)
    .execute(pool)
    .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_hash_follows_the_text_and_is_twelve_characters() {
        let first = content_hash("name = \"a\"");
        assert_eq!(first.len(), 12);
        assert_eq!(first, content_hash("name = \"a\""));
        assert_ne!(first, content_hash("name = \"b\""));
    }
}
