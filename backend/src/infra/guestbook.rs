//! Guestbook notes (migration 0074). A note is public only once `approved_at` is set.

use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::app::ports::ChangeNote;
use crate::domain::GuestbookNote;
use crate::error::AppError;

pub struct PgGuestbook {
    pool: PgPool,
}

/// A note as stored. `email` is for the owner's eyes only; the public listing never selects it.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct StoredNote {
    pub id: Uuid,
    pub name: String,
    pub email: Option<String>,
    pub body: String,
    pub approved: bool,
    pub created_at: OffsetDateTime,
    /// The owner's public answer, shown under the note.
    pub reply: Option<String>,
    pub replied_at: Option<OffsetDateTime>,
}

/// `journal`, where a change takes one, is the assistant's journal row, written in the same transaction.
impl PgGuestbook {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Stores a note as waiting for the owner.
    pub async fn add(&self, note: &GuestbookNote) -> Result<Uuid, AppError> {
        let id = Uuid::now_v7();
        sqlx::query("insert into guestbook_notes (id, name, email, body) values ($1, $2, $3, $4)")
            .bind(id)
            .bind(note.name())
            .bind(note.email())
            .bind(note.body())
            .execute(&self.pool)
            .await?;
        Ok(id)
    }

    /// Approved notes, newest first, without the email.
    pub async fn list_approved(&self) -> Result<Vec<StoredNote>, AppError> {
        Ok(sqlx::query_as::<_, StoredNote>(
            "select id, name, null::text as email, body, true as approved, created_at, reply, replied_at \
             from guestbook_notes where approved_at is not null order by created_at desc",
        )
        .fetch_all(&self.pool)
        .await?)
    }

    /// Every note for the owner, waiting ones first.
    pub async fn list_all(&self) -> Result<Vec<StoredNote>, AppError> {
        Ok(sqlx::query_as::<_, StoredNote>(
            "select id, name, email, body, approved_at is not null as approved, created_at, reply, replied_at \
             from guestbook_notes order by approved_at is not null, created_at desc",
        )
        .fetch_all(&self.pool)
        .await?)
    }

    /// `false` when there is no such note. Approving twice keeps the first time.
    pub async fn approve(&self, id: Uuid, journal: Option<&ChangeNote>) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let done = sqlx::query(
            "update guestbook_notes set approved_at = coalesce(approved_at, now()) where id = $1",
        )
        .bind(id)
        .execute(&mut *tx)
        .await?;
        if done.rows_affected() == 0 {
            return Ok(false);
        }
        crate::infra::agent::journal::commit_noted(tx, journal).await?;
        Ok(true)
    }

    /// Hides an approved note again; `false` when there is no such note.
    pub async fn unapprove(
        &self,
        id: Uuid,
        journal: Option<&ChangeNote>,
    ) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let done = sqlx::query("update guestbook_notes set approved_at = null where id = $1")
            .bind(id)
            .execute(&mut *tx)
            .await?;
        if done.rows_affected() == 0 {
            return Ok(false);
        }
        crate::infra::agent::journal::commit_noted(tx, journal).await?;
        Ok(true)
    }

    /// Puts a removed note back exactly as it was (same id, same time, same approval). `false` when a note with that id
    /// is there already.
    pub async fn restore(
        &self,
        removed: &StoredNote,
        journal: Option<&ChangeNote>,
    ) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let done = sqlx::query(
            "insert into guestbook_notes (id, name, email, body, approved_at, created_at, reply, replied_at) \
             values ($1, $2, $3, $4, case when $5 then now() end, $6, $7, $8) on conflict (id) do nothing",
        )
        .bind(removed.id)
        .bind(&removed.name)
        .bind(&removed.email)
        .bind(&removed.body)
        .bind(removed.approved)
        .bind(removed.created_at)
        .bind(&removed.reply)
        .bind(removed.replied_at)
        .execute(&mut *tx)
        .await?;
        if done.rows_affected() == 0 {
            return Ok(false);
        }
        crate::infra::agent::journal::commit_noted(tx, journal).await?;
        Ok(true)
    }

    /// Sets the owner's reply, or clears it with `None`; `false` when there is no such note.
    pub async fn set_reply(&self, id: Uuid, reply: Option<&str>) -> Result<bool, AppError> {
        let done = sqlx::query(
            "update guestbook_notes set reply = $2, replied_at = case when $2::text is null then null else now() end \
             where id = $1",
        )
        .bind(id)
        .bind(reply)
        .execute(&self.pool)
        .await?;
        Ok(done.rows_affected() > 0)
    }

    pub async fn remove(&self, id: Uuid, journal: Option<&ChangeNote>) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let done = sqlx::query("delete from guestbook_notes where id = $1")
            .bind(id)
            .execute(&mut *tx)
            .await?;
        if done.rows_affected() == 0 {
            return Ok(false);
        }
        crate::infra::agent::journal::commit_noted(tx, journal).await?;
        Ok(true)
    }
}
