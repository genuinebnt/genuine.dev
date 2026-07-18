//! Persistent AI chat history (Cmd+K AI hub). Single-owner admin — one flat
//! list of conversations, no per-user scoping.

use sqlx::PgPool;
use uuid::Uuid;

use crate::app::ports::{AiChatRepository, ConversationRow, MessageRow};
use crate::error::AppError;

pub struct PgAiChatRepository {
    pool: PgPool,
}

impl PgAiChatRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl AiChatRepository for PgAiChatRepository {
    async fn create_conversation(&self, title: &str) -> Result<ConversationRow, AppError> {
        let id = Uuid::now_v7();
        sqlx::query("insert into ai_conversations (id, title) values ($1, $2)")
            .bind(id)
            .bind(title)
            .execute(&self.pool)
            .await?;
        self.get_conversation(id).await?.ok_or_else(|| {
            AppError::Validation("conversation vanished immediately after insert".into())
        })
    }

    async fn get_conversation(&self, id: Uuid) -> Result<Option<ConversationRow>, AppError> {
        let row = sqlx::query_as::<_, ConversationRow>(
            "select id, title, created_at, updated_at from ai_conversations where id = $1",
        )
        .bind(id)
        .fetch_optional(&self.pool)
        .await?;
        Ok(row)
    }

    async fn list_conversations(&self, limit: i64) -> Result<Vec<ConversationRow>, AppError> {
        let rows = sqlx::query_as::<_, ConversationRow>(
            "select id, title, created_at, updated_at from ai_conversations \
             order by updated_at desc limit $1",
        )
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn delete_conversation(&self, id: Uuid) -> Result<(), AppError> {
        sqlx::query("delete from ai_conversations where id = $1")
            .bind(id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    async fn delete_message(&self, id: Uuid) -> Result<(), AppError> {
        sqlx::query("delete from ai_messages where id = $1")
            .bind(id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    async fn list_messages(&self, conversation_id: Uuid) -> Result<Vec<MessageRow>, AppError> {
        let rows = sqlx::query_as::<_, MessageRow>(
            "select id, conversation_id, role, content, created_at from ai_messages \
             where conversation_id = $1 order by created_at asc",
        )
        .bind(conversation_id)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    /// Appends a message and bumps the conversation's `updated_at` — one call
    /// site for both, since a message is never added without the parent
    /// conversation needing to re-sort to the top of the recency-ordered list.
    async fn append_message(
        &self,
        conversation_id: Uuid,
        role: &str,
        content: &str,
    ) -> Result<MessageRow, AppError> {
        let id = Uuid::now_v7();
        let mut tx = self.pool.begin().await?;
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
        .fetch_one(&self.pool)
        .await?;
        Ok(row)
    }
}
