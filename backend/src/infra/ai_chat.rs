//! Persistent AI chat history (Cmd+K AI hub). Single-owner admin — one flat
//! list of conversations, no per-user scoping.

use sqlx::PgPool;
use sqlx::prelude::FromRow;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::error::AppError;

#[derive(Debug, Clone, FromRow)]
pub struct ConversationRow {
    pub id: Uuid,
    pub title: String,
    pub created_at: OffsetDateTime,
    pub updated_at: OffsetDateTime,
}

#[derive(Debug, Clone, FromRow)]
pub struct MessageRow {
    pub id: Uuid,
    pub conversation_id: Uuid,
    /// Raw DB representation (`"system"`/`"user"`/`"assistant"`) — converted
    /// to/from `app::ports::Role` at the API layer, which is where a bad
    /// stored value would actually need to be handled as a real error.
    pub role: String,
    pub content: String,
    pub created_at: OffsetDateTime,
}

pub async fn create_conversation(pool: &PgPool, title: &str) -> Result<ConversationRow, AppError> {
    let id = Uuid::now_v7();
    sqlx::query("insert into ai_conversations (id, title) values ($1, $2)")
        .bind(id)
        .bind(title)
        .execute(pool)
        .await?;
    get_conversation(pool, id).await?.ok_or_else(|| {
        AppError::Validation("conversation vanished immediately after insert".into())
    })
}

pub async fn get_conversation(
    pool: &PgPool,
    id: Uuid,
) -> Result<Option<ConversationRow>, AppError> {
    let row = sqlx::query_as::<_, ConversationRow>(
        "select id, title, created_at, updated_at from ai_conversations where id = $1",
    )
    .bind(id)
    .fetch_optional(pool)
    .await?;
    Ok(row)
}

pub async fn list_conversations(
    pool: &PgPool,
    limit: i64,
) -> Result<Vec<ConversationRow>, AppError> {
    let rows = sqlx::query_as::<_, ConversationRow>(
        "select id, title, created_at, updated_at from ai_conversations \
         order by updated_at desc limit $1",
    )
    .bind(limit)
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

pub async fn delete_conversation(pool: &PgPool, id: Uuid) -> Result<(), AppError> {
    sqlx::query("delete from ai_conversations where id = $1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn delete_message(pool: &PgPool, id: Uuid) -> Result<(), AppError> {
    sqlx::query("delete from ai_messages where id = $1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(())
}

pub async fn list_messages(
    pool: &PgPool,
    conversation_id: Uuid,
) -> Result<Vec<MessageRow>, AppError> {
    let rows = sqlx::query_as::<_, MessageRow>(
        "select id, conversation_id, role, content, created_at from ai_messages \
         where conversation_id = $1 order by created_at asc",
    )
    .bind(conversation_id)
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

/// Appends a message and bumps the conversation's `updated_at` — one call
/// site for both, since a message is never added without the parent
/// conversation needing to re-sort to the top of the recency-ordered list.
pub async fn append_message(
    pool: &PgPool,
    conversation_id: Uuid,
    role: &str,
    content: &str,
) -> Result<MessageRow, AppError> {
    let id = Uuid::now_v7();
    let mut tx = pool.begin().await?;
    sqlx::query(
        "insert into ai_messages (id, conversation_id, role, content) values ($1, $2, $3, $4)",
    )
    .bind(id)
    .bind(conversation_id)
    .bind(role)
    .bind(content)
    .execute(&mut *tx)
    .await?;
    sqlx::query("update ai_conversations set updated_at = now() where id = $1")
        .bind(conversation_id)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;

    let row = sqlx::query_as::<_, MessageRow>(
        "select id, conversation_id, role, content, created_at from ai_messages where id = $1",
    )
    .bind(id)
    .fetch_one(pool)
    .await?;
    Ok(row)
}
