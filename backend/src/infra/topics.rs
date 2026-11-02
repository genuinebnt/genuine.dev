//! Postgres reads and writes for the topic record (migration 0018).

use sqlx::PgPool;

use crate::domain::{TagUse, Topic, TopicCover, TopicTone, rewrite_tags};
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

/// A document that carries a tag a cleanup would change.
#[derive(sqlx::FromRow)]
pub struct TaggedDocument {
    pub slug: String,
    pub title: String,
    pub status: String,
}

/// Matches documents carrying any tag in `$1`, ignoring case; `metadata.tags` may be absent or malformed.
macro_rules! carries_any_tag {
    () => {
        "exists ( \
            select 1 from jsonb_array_elements_text( \
                case when jsonb_typeof(metadata -> 'tags') = 'array' then metadata -> 'tags' else '[]'::jsonb end \
            ) as t(tag) where lower(btrim(t.tag)) = any($1))"
    };
}

/// Tag usage and cleanup over `documents.metadata.tags`, plus the alias table (migration 0063).
pub struct PgTagRepository {
    pool: PgPool,
}

impl PgTagRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Every tag with the number of documents using it, most-used first.
    pub async fn usage(&self) -> Result<Vec<TagUse>, AppError> {
        let rows: Vec<(String, i64)> = sqlx::query_as(
            "select lower(btrim(t.tag)) as tag, count(distinct d.id) as documents \
             from documents d, \
                  jsonb_array_elements_text( \
                      case when jsonb_typeof(d.metadata -> 'tags') = 'array' then d.metadata -> 'tags' else '[]'::jsonb end \
                  ) as t(tag) \
             where btrim(t.tag) <> '' \
             group by 1 order by documents desc, tag",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(rows
            .into_iter()
            .map(|(tag, documents)| TagUse {
                tag,
                documents: usize::try_from(documents).unwrap_or(0),
            })
            .collect())
    }

    /// The documents a change to any of `tags` would touch, newest edit first.
    pub async fn carrying(&self, tags: &[String]) -> Result<Vec<TaggedDocument>, AppError> {
        Ok(sqlx::query_as(concat!(
            "select slug, title, status from documents where ",
            carries_any_tag!(),
            " order by updated_at desc"
        ))
        .bind(tags)
        .fetch_all(&self.pool)
        .await?)
    }

    /// Replaces every tag in `from` with `into` (merge, rename) or removes them (`into` is
    /// `None`) on every document that carries one, and points the old spellings at the survivor
    /// so old tag links keep working. One transaction; returns how many documents changed.
    pub async fn rewrite(&self, from: &[String], into: Option<&str>) -> Result<usize, AppError> {
        let mut tx = self.pool.begin().await?;
        let rows: Vec<(uuid::Uuid, serde_json::Value)> = sqlx::query_as(concat!(
            "select id, metadata from documents where ",
            carries_any_tag!(),
            " for update"
        ))
        .bind(from)
        .fetch_all(&mut *tx)
        .await?;
        for (id, metadata) in &rows {
            let current: Vec<String> = metadata
                .get("tags")
                .and_then(serde_json::Value::as_array)
                .map(|tags| {
                    tags.iter()
                        .filter_map(serde_json::Value::as_str)
                        .map(str::to_owned)
                        .collect()
                })
                .unwrap_or_default();
            let rewritten = rewrite_tags(&current, from, into);
            // `updated_at` stays: housekeeping is not an edit readers should see as one.
            sqlx::query(
                "update documents set metadata = jsonb_set(metadata, '{tags}', $2::jsonb) where id = $1",
            )
            .bind(id)
            .bind(serde_json::json!(rewritten))
            .execute(&mut *tx)
            .await?;
        }
        if let Some(survivor) = into {
            for alias in from.iter().filter(|alias| alias.as_str() != survivor) {
                sqlx::query(
                    "insert into tag_aliases (alias, tag) values ($1, $2) \
                     on conflict (alias) do update set tag = excluded.tag",
                )
                .bind(alias)
                .bind(survivor)
                .execute(&mut *tx)
                .await?;
            }
            sqlx::query("update tag_aliases set tag = $2 where tag = any($1)")
                .bind(from)
                .bind(survivor)
                .execute(&mut *tx)
                .await?;
            // The survivor is a real tag again, whatever it used to be an alias of.
            sqlx::query("delete from tag_aliases where alias = $1")
                .bind(survivor)
                .execute(&mut *tx)
                .await?;
        }
        tx.commit().await?;
        Ok(rows.len())
    }

    /// Old tag spelling → surviving tag, for redirecting old tag links.
    pub async fn aliases(&self) -> Result<Vec<(String, String)>, AppError> {
        Ok(
            sqlx::query_as("select alias, tag from tag_aliases order by alias")
                .fetch_all(&self.pool)
                .await?,
        )
    }
}
