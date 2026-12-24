use std::sync::Arc;

use agent_core::RunId;
use agent_ports::BoxFuture;
use agent_ports::stores::{
    AboutFilter, Added, Changed, Likeness, Memory, MemoryChange, MemoryFilter, MemoryId,
    MemorySearch, MemoryState, MemoryStore, NewMemory, Recall, StoreFailed, Subject,
};
use pgvector::Vector;
use serde_json::Value;
use sqlx::{PgConnection, PgPool, Postgres, QueryBuilder};
use uuid::Uuid;

use crate::sql::{anywhere, count, failed, ids, read};

/// Writes down, in the transaction of a change, what the host keeps about it.
pub trait RecordWriter: Send + Sync {
    /// Writes `record`. `Ok(Some(why))` refuses it, and the change with it.
    fn write<'a>(
        &'a self,
        change: &'a mut PgConnection,
        record: Value,
    ) -> BoxFuture<'a, Result<Option<String>, StoreFailed>>;
}

/// Notes in the tables `agent_memories` and `agent_memory_recalls`.
#[derive(Clone)]
pub struct PgMemories {
    pool: PgPool,
    records: Option<Arc<dyn RecordWriter>>,
}

impl PgMemories {
    /// A store using `pool`, for a host that keeps no records of changes. The tables must already exist.
    pub fn new(pool: PgPool) -> Self {
        Self {
            pool,
            records: None,
        }
    }

    /// The same, for a host that does.
    pub fn with_records(pool: PgPool, records: Arc<dyn RecordWriter>) -> Self {
        Self {
            pool,
            records: Some(records),
        }
    }

    /// Commits `change` with its record. Says why when the record was refused, and then nothing of the change stands.
    async fn commit(
        &self,
        mut change: sqlx::Transaction<'_, Postgres>,
        record: Option<Value>,
    ) -> Result<Option<String>, StoreFailed> {
        if let Some(record) = record {
            let records = self
                .records
                .as_ref()
                .ok_or_else(|| failed("nothing here keeps records of changes"))?;
            if let Some(why) = records.write(&mut change, record).await? {
                return Ok(Some(why));
            }
        }
        change.commit().await.map_err(failed)?;
        Ok(None)
    }
}

/// How a subject is kept: a kind, `global` for everywhere, and a reference.
fn columns(about: Option<&Subject>) -> (&str, Option<&str>) {
    about.map_or(("global", None), |subject| {
        (&subject.kind, Some(&subject.reference))
    })
}

const COLUMNS: &str = "id, body, scope, scope_ref, state, always, source_run, origin, uses, \
    (extract(epoch from last_used_at) * 1000)::bigint as last_used_at_ms, \
    (extract(epoch from trashed_at) * 1000)::bigint as trashed_at_ms, \
    (extract(epoch from created_at) * 1000)::bigint as created_at_ms";

/// What can be recalled.
const RECALLABLE: &str = "state = 'approved' and trashed_at is null";

#[derive(sqlx::FromRow)]
struct MemoryRow {
    id: Uuid,
    body: String,
    scope: String,
    scope_ref: Option<String>,
    state: String,
    always: bool,
    source_run: Option<Uuid>,
    origin: Option<String>,
    uses: i32,
    last_used_at_ms: Option<i64>,
    trashed_at_ms: Option<i64>,
    created_at_ms: i64,
}

impl TryFrom<MemoryRow> for Memory {
    type Error = StoreFailed;

    fn try_from(row: MemoryRow) -> Result<Self, StoreFailed> {
        let state = MemoryState::parse(&row.state)
            .ok_or_else(|| failed(format!("unknown state {:?}", row.state)))?;
        let kind = row.scope;
        Ok(Self {
            id: MemoryId(row.id),
            text: row.body,
            about: row.scope_ref.map(|reference| Subject { kind, reference }),
            state,
            always: row.always,
            learned_in: row.source_run.map(RunId),
            origin: row.origin,
            uses: row.uses.try_into().unwrap_or_default(),
            last_used_at_ms: row.last_used_at_ms.and_then(|at| at.try_into().ok()),
            trashed_at_ms: row.trashed_at_ms.and_then(|at| at.try_into().ok()),
            created_at_ms: row.created_at_ms.try_into().unwrap_or_default(),
        })
    }
}

fn memory_ids(ids: &[MemoryId]) -> Vec<Uuid> {
    ids.iter().map(|id| id.0).collect()
}

/// Adds `and …` for what a note is about.
fn push_about(query: &mut QueryBuilder<Postgres>, about: &AboutFilter) {
    let one = |query: &mut QueryBuilder<Postgres>, subject: &Subject| {
        query.push("(scope = ").push_bind(subject.kind.clone());
        query
            .push(" and scope_ref = ")
            .push_bind(subject.reference.clone())
            .push(")");
    };
    query.push(" and (");
    match about {
        AboutFilter::Everywhere => {
            query.push("scope = 'global'");
        }
        AboutFilter::Only(subject) => one(query, subject),
        AboutFilter::EverywhereOr(subjects) => {
            query.push("scope = 'global'");
            for subject in subjects {
                query.push(" or ");
                one(query, subject);
            }
        }
    }
    query.push(")");
}

/// Adds `where …` for `filter`.
fn push_filter(query: &mut QueryBuilder<Postgres>, filter: &MemoryFilter) {
    query.push(" where true");
    if let Some(states) = &filter.states {
        let states: Vec<&str> = states.iter().map(|state| state.as_str()).collect();
        query.push(" and state = any(").push_bind(states).push(")");
    }
    if let Some(trashed) = filter.trashed {
        query
            .push(" and (trashed_at is not null) = ")
            .push_bind(trashed);
    }
    if let Some(about) = &filter.about {
        push_about(query, about);
    }
    if let Some(text) = &filter.text {
        query.push(" and body ilike ").push_bind(anywhere(text));
    }
    if let Some(only) = &filter.only {
        query
            .push(" and id = any(")
            .push_bind(memory_ids(only))
            .push(")");
    }
    if let Some(runs) = &filter.learned_in {
        query
            .push(" and source_run = any(")
            .push_bind(ids(runs))
            .push(")");
    }
}

impl MemoryStore for PgMemories {
    fn add(
        &self,
        note: NewMemory,
        record: Option<Value>,
    ) -> BoxFuture<'_, Result<Added, StoreFailed>> {
        Box::pin(async move {
            let (scope, scope_ref) = columns(note.about.as_ref());
            let mut change = self.pool.begin().await.map_err(failed)?;
            let same: Option<Uuid> = sqlx::query_scalar(
                "select id from agent_memories \
                 where lower(body) = lower($1) \
                   and ($2 or (state = 'approved' and trashed_at is null \
                               and scope = $3 and scope_ref is not distinct from $4)) \
                 order by created_at limit 1",
            )
            .bind(&note.text)
            .bind(note.state != MemoryState::Approved)
            .bind(scope)
            .bind(scope_ref)
            .fetch_optional(&mut *change)
            .await
            .map_err(failed)?;
            if let Some(same) = same {
                return Ok(Added::Already(MemoryId(same)));
            }
            sqlx::query(
                "insert into agent_memories (id, body, scope, scope_ref, state, always, source_run, origin) \
                 values ($1, $2, $3, $4, $5, $6, $7, $8)",
            )
            .bind(note.id.0)
            .bind(&note.text)
            .bind(scope)
            .bind(scope_ref)
            .bind(note.state.as_str())
            .bind(note.always)
            .bind(note.learned_in.map(|run| run.0))
            .bind(&note.origin)
            .execute(&mut *change)
            .await
            .map_err(failed)?;
            Ok(match self.commit(change, record).await? {
                Some(why) => Added::RecordRefused(why),
                None => Added::New,
            })
        })
    }

    fn list<'a>(
        &'a self,
        filter: &'a MemoryFilter,
    ) -> BoxFuture<'a, Result<Vec<Memory>, StoreFailed>> {
        Box::pin(async move {
            let mut query = QueryBuilder::new("select ");
            query.push(COLUMNS).push(" from agent_memories");
            push_filter(&mut query, filter);
            query.push(" order by created_at desc, id desc");
            let rows: Vec<MemoryRow> = query
                .build_query_as()
                .fetch_all(&self.pool)
                .await
                .map_err(failed)?;
            read(rows)
        })
    }

    fn change(
        &self,
        id: MemoryId,
        change: MemoryChange,
        record: Option<Value>,
    ) -> BoxFuture<'_, Result<Changed, StoreFailed>> {
        Box::pin(async move {
            let mut writing = self.pool.begin().await.map_err(failed)?;
            let done = sqlx::query(
                "update agent_memories set \
                    body = coalesce($2, body), \
                    always = coalesce($3, always), \
                    state = coalesce($4, state), \
                    trashed_at = case when $5::boolean then coalesce(trashed_at, now()) \
                                      when not $5::boolean then null else trashed_at end, \
                    embedding = case when $2::text is null then embedding end, \
                    embedding_model = case when $2::text is null then embedding_model end, \
                    updated_at = now() \
                 where id = $1",
            )
            .bind(id.0)
            .bind(&change.text)
            .bind(change.always)
            .bind(change.state.map(MemoryState::as_str))
            .bind(change.trashed)
            .execute(&mut *writing)
            .await
            .map_err(failed)?;
            if done.rows_affected() == 0 {
                return Ok(Changed::Gone);
            }
            Ok(match self.commit(writing, record).await? {
                Some(why) => Changed::RecordRefused(why),
                None => Changed::Yes,
            })
        })
    }

    fn trash<'a>(&'a self, filter: &'a MemoryFilter) -> BoxFuture<'a, Result<u64, StoreFailed>> {
        Box::pin(async move {
            let mut query = QueryBuilder::new(
                "update agent_memories \
                 set trashed_at = now(), embedding = null, embedding_model = null, updated_at = now()",
            );
            push_filter(&mut query, filter);
            query.push(" and trashed_at is null");
            let done = query.build().execute(&self.pool).await.map_err(failed)?;
            Ok(done.rows_affected())
        })
    }

    fn restore<'a>(&'a self, ids: &'a [MemoryId]) -> BoxFuture<'a, Result<(), StoreFailed>> {
        Box::pin(async move {
            sqlx::query(
                "update agent_memories set trashed_at = null, updated_at = now() where id = any($1)",
            )
            .bind(memory_ids(ids))
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(())
        })
    }

    fn remove_trashed(&self, before_ms: u64) -> BoxFuture<'_, Result<u64, StoreFailed>> {
        Box::pin(async move {
            let done = sqlx::query(
                "delete from agent_memories where trashed_at < to_timestamp($1 / 1000.0)",
            )
            .bind(i64::try_from(before_ms).map_err(failed)?)
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(done.rows_affected())
        })
    }

    fn recalled<'a>(
        &'a self,
        run: Option<RunId>,
        ids: &'a [MemoryId],
    ) -> BoxFuture<'a, Result<(), StoreFailed>> {
        Box::pin(async move {
            sqlx::query(
                "with shown as (update agent_memories set uses = uses + 1, last_used_at = now() \
                                where id = any($2) returning id) \
                 insert into agent_memory_recalls (run_id, memory_id) \
                 select $1, id from shown where $1::uuid is not null on conflict do nothing",
            )
            .bind(run.map(|run| run.0))
            .bind(memory_ids(ids))
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(())
        })
    }

    fn recalls(
        &self,
        id: MemoryId,
        most: usize,
    ) -> BoxFuture<'_, Result<Vec<Recall>, StoreFailed>> {
        Box::pin(async move {
            let rows: Vec<(Uuid, i64)> = sqlx::query_as(
                "select run_id, (extract(epoch from recalled_at) * 1000)::bigint \
                 from agent_memory_recalls where memory_id = $1 order by recalled_at desc limit $2",
            )
            .bind(id.0)
            .bind(count(most))
            .fetch_all(&self.pool)
            .await
            .map_err(failed)?;
            let recall = |(run, at): (Uuid, i64)| Recall {
                run: RunId(run),
                at_ms: at.try_into().unwrap_or_default(),
            };
            Ok(rows.into_iter().map(recall).collect())
        })
    }

    fn remove_recalls(&self, before_ms: u64) -> BoxFuture<'_, Result<u64, StoreFailed>> {
        Box::pin(async move {
            let done = sqlx::query(
                "delete from agent_memory_recalls where recalled_at < to_timestamp($1 / 1000.0)",
            )
            .bind(i64::try_from(before_ms).map_err(failed)?)
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(done.rows_affected())
        })
    }
}

impl MemorySearch for PgMemories {
    fn by_meaning<'a>(
        &'a self,
        about: &'a AboutFilter,
        meaning: Vec<f32>,
        model: &'a str,
        least: f64,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<MemoryId>, StoreFailed>> {
        Box::pin(async move {
            let meaning = Vector::from(meaning);
            let mut query = QueryBuilder::new("select id from agent_memories where ");
            query.push(RECALLABLE);
            push_about(&mut query, about);
            query.push(" and embedding_model = ").push_bind(model);
            query
                .push(" and 1 - (embedding <=> ")
                .push_bind(meaning.clone())
                .push(") >= ")
                .push_bind(least);
            query.push(" order by embedding <=> ").push_bind(meaning);
            query.push(" limit ").push_bind(count(most));
            let found: Vec<Uuid> = query
                .build_query_scalar()
                .fetch_all(&self.pool)
                .await
                .map_err(failed)?;
            Ok(found.into_iter().map(MemoryId).collect())
        })
    }

    fn pairs(
        &self,
        alike: Likeness,
        most: usize,
    ) -> BoxFuture<'_, Result<Vec<(MemoryId, MemoryId)>, StoreFailed>> {
        Box::pin(async move {
            let found: Vec<(Uuid, Uuid)> = sqlx::query_as(
                "select a.id, b.id \
                 from agent_memories a \
                 join agent_memories b on a.id < b.id \
                   and a.scope = b.scope and a.scope_ref is not distinct from b.scope_ref \
                   and a.embedding_model = b.embedding_model \
                 where a.state = 'approved' and a.trashed_at is null \
                   and b.state = 'approved' and b.trashed_at is null \
                   and 1 - (a.embedding <=> b.embedding) >= $1 \
                   and ($2::float8 is null or 1 - (a.embedding <=> b.embedding) < $2) \
                 order by a.embedding <=> b.embedding limit $3",
            )
            .bind(alike.least)
            .bind(alike.below)
            .bind(count(most))
            .fetch_all(&self.pool)
            .await
            .map_err(failed)?;
            let pair = |(a, b)| (MemoryId(a), MemoryId(b));
            Ok(found.into_iter().map(pair).collect())
        })
    }

    fn without_meaning<'a>(
        &'a self,
        model: &'a str,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<Memory>, StoreFailed>> {
        Box::pin(async move {
            let mut query = QueryBuilder::new("select ");
            query.push(COLUMNS).push(" from agent_memories where ");
            query
                .push(RECALLABLE)
                .push(" and embedding_model is distinct from ")
                .push_bind(model);
            query
                .push(" order by created_at, id limit ")
                .push_bind(count(most));
            let rows: Vec<MemoryRow> = query
                .build_query_as()
                .fetch_all(&self.pool)
                .await
                .map_err(failed)?;
            read(rows)
        })
    }

    fn keep_meaning<'a>(
        &'a self,
        id: MemoryId,
        text: &'a str,
        model: &'a str,
        meaning: Vec<f32>,
    ) -> BoxFuture<'a, Result<bool, StoreFailed>> {
        Box::pin(async move {
            let done = sqlx::query(
                "update agent_memories set embedding = $3, embedding_model = $4 where id = $1 and body = $2",
            )
            .bind(id.0)
            .bind(text)
            .bind(Vector::from(meaning))
            .bind(model)
            .execute(&self.pool)
            .await
            .map_err(failed)?;
            Ok(done.rows_affected() == 1)
        })
    }
}
