//! What was said about one item of a post in the editor, with the versions it led to (migration `document_item_talks`, AskOnItem
//! board). The shape of a talk is the editor's own; the server keeps it, and lets the oldest go when a post has too many.

use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

use crate::error::AppError;

/// The most talks a document keeps. A long post has some eighty blocks, and few of them are asked about.
pub const MOST_TALKS: i64 = 80;

#[derive(Debug, Clone, PartialEq, sqlx::FromRow)]
pub struct ItemTalk {
    pub id: Uuid,
    pub talk: Value,
}

/// The talks of `slug`, the one touched last first.
pub async fn list(pool: &PgPool, slug: &str) -> Result<Vec<ItemTalk>, AppError> {
    Ok(sqlx::query_as(
        "select t.id, t.talk from document_item_talks t join documents d on d.id = t.document_id
         where d.slug = $1
         order by t.updated_at desc, t.id",
    )
    .bind(slug)
    .fetch_all(pool)
    .await?)
}

/// Keeps a talk as it now is, and lets go of the oldest past [`MOST_TALKS`]. `false` when there is no such document, or when the
/// id belongs to another one.
pub async fn keep(pool: &PgPool, slug: &str, talk: &ItemTalk) -> Result<bool, AppError> {
    let mut tx = pool.begin().await?;
    let document: Option<Uuid> = sqlx::query_scalar(
        "insert into document_item_talks (id, document_id, talk)
         select $2, id, $3 from documents where slug = $1
         on conflict (id) do update set talk = excluded.talk, updated_at = clock_timestamp()
             where document_item_talks.document_id = excluded.document_id
         returning document_id",
    )
    .bind(slug)
    .bind(talk.id)
    .bind(&talk.talk)
    .fetch_optional(&mut *tx)
    .await?;
    let Some(document) = document else {
        return Ok(false);
    };
    sqlx::query(
        "delete from document_item_talks where id in (
             select id from document_item_talks where document_id = $1 order by updated_at desc, id offset $2
         )",
    )
    .bind(document)
    .bind(MOST_TALKS)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok(true)
}

/// Lets go of a talk the owner started over; `false` when it was not there.
pub async fn remove(pool: &PgPool, slug: &str, id: Uuid) -> Result<bool, AppError> {
    Ok(sqlx::query(
        "delete from document_item_talks t using documents d where d.id = t.document_id and d.slug = $1 and t.id = $2",
    )
    .bind(slug)
    .bind(id)
    .execute(pool)
    .await?
    .rows_affected()
        > 0)
}
