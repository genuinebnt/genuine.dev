//! Postgres reads and writes for the topic record (migration 0018).

use sqlx::PgPool;

use crate::domain::{Topic, TopicCover, TopicTone};
use crate::error::AppError;

#[derive(sqlx::FromRow)]
struct TopicRow {
    key: String,
    label: String,
    tone: String,
    color: Option<String>,
    description: String,
    cover: String,
    start_here: Vec<String>,
}

impl TryFrom<TopicRow> for Topic {
    type Error = AppError;

    fn try_from(row: TopicRow) -> Result<Self, AppError> {
        Ok(Topic {
            cover: TopicCover::parse(&row.cover)?,
            key: row.key,
            label: row.label,
            tone: TopicTone::parse(&row.tone)?,
            color: row.color,
            description: row.description,
            start_here: row.start_here,
        })
    }
}

pub struct PgTopicRepository {
    pool: PgPool,
}

impl PgTopicRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Every topic, by label.
    pub async fn list(&self) -> Result<Vec<Topic>, AppError> {
        let rows = sqlx::query_as::<_, TopicRow>(
            "select key, label, tone, color, description, cover, start_here from topics order by lower(label)",
        )
        .fetch_all(&self.pool)
        .await?;
        rows.into_iter().map(Topic::try_from).collect()
    }

    /// Makes `topics` the whole list in one transaction. Posts keep their
    /// `metadata.topic` key when its topic is removed; they fall back to the
    /// dim default until it is added again.
    pub async fn replace_all(&self, topics: &[Topic]) -> Result<(), AppError> {
        let mut tx = self.pool.begin().await?;
        let keys: Vec<&str> = topics.iter().map(|topic| topic.key.as_str()).collect();
        sqlx::query("delete from topics where key <> all($1)")
            .bind(&keys)
            .execute(&mut *tx)
            .await?;
        for topic in topics {
            sqlx::query(
                "insert into topics (key, label, tone, color, description, cover, start_here) \
                 values ($1, $2, $3, $4, $5, $6, $7) \
                 on conflict (key) do update set label = excluded.label, tone = excluded.tone, \
                   color = excluded.color, \
                   description = excluded.description, cover = excluded.cover, \
                   start_here = excluded.start_here",
            )
            .bind(&topic.key)
            .bind(topic.label.trim())
            .bind(topic.tone.as_str())
            .bind(&topic.color)
            .bind(topic.description.trim())
            .bind(topic.cover.as_str())
            .bind(&topic.start_here)
            .execute(&mut *tx)
            .await?;
        }
        tx.commit().await?;
        Ok(())
    }
}
