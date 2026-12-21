//! Access tokens of the MCP server (docs/AGENT-PLAN.md §24): made by the owner, shown once, kept only as a hash, scoped to
//! read or read-and-propose, expiring and revocable.

use serde::Serialize;
use sqlx::PgPool;
use time::{Duration, OffsetDateTime};
use uuid::Uuid;

use crate::error::AppError;

/// The longest a token may live, so a forgotten one stops working by itself.
pub const MAX_DAYS: i64 = 365;

/// What a token lets its holder do. Neither scope can change a document: a proposal waits for the owner.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Scope {
    Read,
    Propose,
}

impl Scope {
    pub fn parse(text: &str) -> Option<Self> {
        match text {
            "read" => Some(Scope::Read),
            "propose" => Some(Scope::Propose),
            _ => None,
        }
    }

    fn as_str(self) -> &'static str {
        match self {
            Scope::Read => "read",
            Scope::Propose => "propose",
        }
    }
}

/// One token as the owner sees it in the list; never the token itself.
#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
pub struct TokenInfo {
    pub id: Uuid,
    pub label: String,
    pub scope: String,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339::option")]
    pub expires_at: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub last_used_at: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub revoked_at: Option<OffsetDateTime>,
}

fn hash_token(token: &str) -> String {
    use sha2::{Digest, Sha256};
    Sha256::digest(token.as_bytes())
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// Makes a token. The text is returned here and nowhere else; only its hash is stored.
pub async fn make(
    pool: &PgPool,
    label: &str,
    scope: Scope,
    days: i64,
) -> Result<(TokenInfo, String), AppError> {
    let label = label.trim();
    if label.is_empty() || label.chars().count() > 80 {
        return Err(AppError::Validation(
            "give the token a name of up to 80 characters".to_owned(),
        ));
    }
    if !(1..=MAX_DAYS).contains(&days) {
        return Err(AppError::Validation(format!(
            "a token lasts between 1 and {MAX_DAYS} days"
        )));
    }
    let token = format!("mcp_{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple());
    let info = sqlx::query_as::<_, TokenInfo>(
        "insert into mcp_tokens (id, label, scope, token_hash, expires_at) values ($1, $2, $3, $4, $5) \
         returning id, label, scope, created_at, expires_at, last_used_at, revoked_at",
    )
    .bind(Uuid::now_v7())
    .bind(label)
    .bind(scope.as_str())
    .bind(hash_token(&token))
    .bind(OffsetDateTime::now_utc() + Duration::days(days))
    .fetch_one(pool)
    .await?;
    Ok((info, token))
}

/// Every token, newest first, revoked and expired ones included so the owner sees what was ever handed out.
pub async fn list(pool: &PgPool) -> Result<Vec<TokenInfo>, AppError> {
    Ok(sqlx::query_as::<_, TokenInfo>(
        "select id, label, scope, created_at, expires_at, last_used_at, revoked_at from mcp_tokens \
         order by created_at desc",
    )
    .fetch_all(pool)
    .await?)
}

/// Stops a token working. False when there was no live token with that id.
pub async fn revoke(pool: &PgPool, id: Uuid) -> Result<bool, AppError> {
    let done = sqlx::query(
        "update mcp_tokens set revoked_at = now() where id = $1 and revoked_at is null",
    )
    .bind(id)
    .execute(pool)
    .await?;
    Ok(done.rows_affected() == 1)
}

/// The scope of a live token, and the use noted. A wrong, revoked or expired token is `None`, all looking the same.
pub async fn authenticate(pool: &PgPool, token: &str) -> Result<Option<Scope>, AppError> {
    let scope: Option<String> = sqlx::query_scalar(
        "update mcp_tokens set last_used_at = now() \
         where token_hash = $1 and revoked_at is null and (expires_at is null or expires_at > now()) \
         returning scope",
    )
    .bind(hash_token(token))
    .fetch_optional(pool)
    .await?;
    Ok(scope.as_deref().and_then(Scope::parse))
}
