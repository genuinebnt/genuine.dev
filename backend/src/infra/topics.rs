//! Postgres reads and writes for the topic record (migration 0018).

use sqlx::PgPool;

use std::collections::BTreeSet;

use crate::app::ports::{ChangeNote, MadeChange};
use crate::domain::{
    AliasState, DocumentTags, TagNote, TagRewrite, TagState, TagUse, Topic, TopicCover, TopicTone,
    rewrite_tags,
};
use crate::error::AppError;
use crate::infra::restored::Restored;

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
    pub async fn replace_all(
        &self,
        topics: &[Topic],
        note: Option<&crate::app::ports::ChangeNote>,
    ) -> Result<(), AppError> {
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
        crate::infra::agent::journal::commit_noted(tx, note).await
    }
}

/// The side of a journal row a tag cleanup keeps its tag data under.
pub const TAGS_SIDE: &str = "tags";

/// `note` with the tag data the cleanup really changed as its before and after: the cleanup re-spells other tags on the
/// documents it touches and moves aliases, which only the write can know. An undo note is as it was.
fn noting_rewrite(note: &ChangeNote, rewrite: &TagRewrite) -> ChangeNote {
    match note {
        ChangeNote::Made(made) => ChangeNote::Made(MadeChange {
            before: serde_json::json!({ TAGS_SIDE: rewrite.before }),
            after: serde_json::json!({ TAGS_SIDE: rewrite.after }),
            ..made.clone()
        }),
        taken_back @ ChangeNote::TakenBack { .. } => taken_back.clone(),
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
    /// so old tag links keep working. One transaction. Returns what changed, with the state
    /// before and after, so [`Self::restore`] can put it back exactly.
    pub async fn rewrite(
        &self,
        from: &[String],
        into: Option<&str>,
        note: Option<&ChangeNote>,
    ) -> Result<TagRewrite, AppError> {
        let mut tx = self.pool.begin().await?;
        let rows: Vec<(uuid::Uuid, serde_json::Value)> = sqlx::query_as(concat!(
            "select id, metadata from documents where ",
            carries_any_tag!(),
            " for update"
        ))
        .bind(from)
        .fetch_all(&mut *tx)
        .await?;
        let keys = alias_keys(&mut tx, from, into).await?;
        let aliases_before = alias_rows(&mut tx, &keys).await?;
        let mut before = Vec::new();
        let mut after = Vec::new();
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
            set_tags(&mut tx, *id, &rewritten).await?;
            before.push(DocumentTags {
                id: *id,
                tags: current,
            });
            after.push(DocumentTags {
                id: *id,
                tags: rewritten,
            });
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
            // A description is the reader-facing text of the tag, so a rename or merge keeps it
            // unless the survivor already has its own. The old row stays: Undo needs nothing back.
            sqlx::query(
                "insert into tag_descriptions (tag, description) \
                 select $2, description from tag_descriptions \
                 where tag = any($1) and description <> '' \
                 order by updated_at desc limit 1 \
                 on conflict (tag) do update set description = excluded.description, updated_at = now() \
                 where tag_descriptions.description = ''",
            )
            .bind(from)
            .bind(survivor)
            .execute(&mut *tx)
            .await?;
        }
        let aliases_after = alias_rows(&mut tx, &keys).await?;
        let rewrite = TagRewrite {
            changed: rows.len(),
            before: TagState {
                documents: before,
                aliases: aliases_before,
            },
            after: TagState {
                documents: after,
                aliases: aliases_after,
            },
        }
        .without_unchanged_aliases();
        let note = note.map(|note| noting_rewrite(note, &rewrite));
        crate::infra::agent::journal::commit_noted(tx, note.as_ref()).await?;
        Ok(rewrite)
    }

    /// Puts the tag data back as `set` says, but only if it is still exactly as `expect` says (the state a cleanup left):
    /// a document or alias edited since is a reason to change nothing at all.
    pub async fn restore(
        &self,
        expect: &TagState,
        set: &TagState,
        note: Option<&ChangeNote>,
    ) -> Result<Restored, AppError> {
        let mut tx = self.pool.begin().await?;
        let ids: Vec<uuid::Uuid> = expect.documents.iter().map(|doc| doc.id).collect();
        let rows: Vec<(uuid::Uuid, serde_json::Value)> =
            sqlx::query_as("select id, metadata from documents where id = any($1) for update")
                .bind(&ids)
                .fetch_all(&mut *tx)
                .await?;
        for wanted in &expect.documents {
            let stored = rows
                .iter()
                .find(|(id, _)| *id == wanted.id)
                .map(|(_, metadata)| tags_of(metadata));
            if stored.as_ref() != Some(&wanted.tags) {
                return Ok(Restored::Changed(
                    "a post's tags were changed since, so the tags were left as they are"
                        .to_owned(),
                ));
            }
        }
        let keys: Vec<String> = expect.aliases.iter().map(|row| row.alias.clone()).collect();
        if alias_rows(&mut tx, &keys).await? != expect.aliases {
            return Ok(Restored::Changed(
                "the tag aliases were changed since, so the tags were left as they are".to_owned(),
            ));
        }
        for doc in &set.documents {
            set_tags(&mut tx, doc.id, &doc.tags).await?;
        }
        for row in &set.aliases {
            match &row.tag {
                Some(tag) => {
                    sqlx::query(
                        "insert into tag_aliases (alias, tag) values ($1, $2) \
                         on conflict (alias) do update set tag = excluded.tag",
                    )
                    .bind(&row.alias)
                    .bind(tag)
                    .execute(&mut *tx)
                    .await?;
                }
                None => {
                    sqlx::query("delete from tag_aliases where alias = $1")
                        .bind(&row.alias)
                        .execute(&mut *tx)
                        .await?;
                }
            }
        }
        crate::infra::agent::journal::commit_noted(tx, note).await?;
        Ok(Restored::Done)
    }

    /// Old tag spelling → surviving tag, for redirecting old tag links.
    /// Every tag that has a description, in tag order.
    pub async fn descriptions(&self) -> Result<Vec<TagNote>, AppError> {
        let rows: Vec<(String, String)> = sqlx::query_as(
            "select tag, description from tag_descriptions where description <> '' order by tag",
        )
        .fetch_all(&self.pool)
        .await?;
        Ok(rows
            .into_iter()
            .map(|(tag, description)| TagNote { tag, description })
            .collect())
    }

    /// Sets a tag's description; an empty one clears it (the row stays, so nothing is deleted).
    pub async fn set_description(&self, tag: &str, description: &str) -> Result<(), AppError> {
        sqlx::query(
            "insert into tag_descriptions (tag, description) values ($1, $2) \
             on conflict (tag) do update set description = excluded.description, updated_at = now()",
        )
        .bind(tag)
        .bind(description)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    pub async fn aliases(&self) -> Result<Vec<(String, String)>, AppError> {
        Ok(
            sqlx::query_as("select alias, tag from tag_aliases order by alias")
                .fetch_all(&self.pool)
                .await?,
        )
    }
}

fn tags_of(metadata: &serde_json::Value) -> Vec<String> {
    metadata
        .get("tags")
        .and_then(serde_json::Value::as_array)
        .map(|tags| {
            tags.iter()
                .filter_map(serde_json::Value::as_str)
                .map(str::to_owned)
                .collect()
        })
        .unwrap_or_default()
}

// `updated_at` stays: housekeeping is not an edit readers should see as one.
async fn set_tags(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    id: uuid::Uuid,
    tags: &[String],
) -> Result<(), AppError> {
    sqlx::query(
        "update documents set metadata = jsonb_set(metadata, '{tags}', $2::jsonb) where id = $1",
    )
    .bind(id)
    .bind(serde_json::json!(tags))
    .execute(&mut **tx)
    .await?;
    Ok(())
}

/// Every alias a cleanup of `from` into `into` can write: the old spellings, the survivor, and the aliases that already
/// pointed at an old spelling.
async fn alias_keys(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    from: &[String],
    into: Option<&str>,
) -> Result<Vec<String>, AppError> {
    let pointing: Vec<(String,)> =
        sqlx::query_as("select alias from tag_aliases where tag = any($1)")
            .bind(from)
            .fetch_all(&mut **tx)
            .await?;
    let mut keys: BTreeSet<String> = from.iter().cloned().collect();
    keys.extend(into.map(str::to_owned));
    keys.extend(pointing.into_iter().map(|(alias,)| alias));
    Ok(keys.into_iter().collect())
}

/// What the alias table says for each of `keys`, in key order.
async fn alias_rows(
    tx: &mut sqlx::Transaction<'_, sqlx::Postgres>,
    keys: &[String],
) -> Result<Vec<AliasState>, AppError> {
    let found: Vec<(String, String)> =
        sqlx::query_as("select alias, tag from tag_aliases where alias = any($1)")
            .bind(keys)
            .fetch_all(&mut **tx)
            .await?;
    let mut sorted = keys.to_vec();
    sorted.sort();
    sorted.dedup();
    Ok(sorted
        .into_iter()
        .map(|alias| AliasState {
            tag: found
                .iter()
                .find(|(key, _)| *key == alias)
                .map(|(_, tag)| tag.clone()),
            alias,
        })
        .collect())
}
