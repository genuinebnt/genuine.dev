//! Keeping the assistant's memory tidy (docs/AGENT-PLAN.md §54, "Clean up"). Two jobs, neither of which removes anything the
//! owner has not seen: a daily purge of what has sat in the Trash for 30 days, and a review that points at memories worth
//! tidying. The review is deterministic (age, and embedding similarity within one scope); nothing here decides for the owner.
//! Accepting a suggestion is an ordinary `memory::update` into the Trash.

use std::collections::HashMap;

use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::memory::Memory;
use crate::error::AppError;

/// Days a memory stays in the Trash before it is deleted for good (plan §54).
pub const TRASH_DAYS: i32 = 30;

/// Days a memory may go without being recalled before the review calls it unused.
pub const UNUSED_DAYS: i32 = 90;

/// How alike (cosine) two memories of one scope must be to count as saying the same thing. High on purpose: a false
/// duplicate asks the owner to look at a note that is fine, which costs more than a missed one.
const DUPLICATE_SIMILARITY: f64 = 0.92;

/// Deletes every memory that has been in the Trash for more than `days`, and returns how many went. The vector is a column
/// of the row, so nothing of the memory survives in the index.
pub async fn purge_trashed(pool: &PgPool, days: i32) -> Result<u64, sqlx::Error> {
    Ok(sqlx::query(
        "delete from agent_memories
         where trashed_at is not null and trashed_at < now() - make_interval(days => $1)",
    )
    .bind(days)
    .execute(pool)
    .await?
    .rows_affected())
}

/// Memories that say the same thing: the newest wording is the one to keep.
#[derive(Debug, Serialize)]
pub struct Duplicates {
    pub keep: Memory,
    pub redundant: Vec<Memory>,
}

/// What a review found.
#[derive(Debug, Serialize)]
pub struct Review {
    pub duplicates: Vec<Duplicates>,
    /// Approved, not pinned, and not recalled for `UNUSED_DAYS` (a memory never recalled counts from when it was made).
    pub unused: Vec<Memory>,
}

/// Looks through the approved, un-trashed memories. Only memories embedded by the same model and of the same scope are
/// compared, so a memory about one document is never called a duplicate of another's.
pub async fn review(pool: &PgPool) -> Result<Review, AppError> {
    let memories: Vec<Memory> = sqlx::query_as(
        "select id, body, scope, scope_ref, state, always, uses, last_used_at, trashed_at, created_at, origin
         from agent_memories where state = 'approved' and trashed_at is null
         order by created_at desc",
    )
    .fetch_all(pool)
    .await?;

    let pairs: Vec<(Uuid, Uuid)> = sqlx::query_as(
        "select a.id, b.id
         from agent_memories a
         join agent_memories b on a.id < b.id
           and a.scope = b.scope and a.scope_ref is not distinct from b.scope_ref
           and a.embedding_model = b.embedding_model
         where a.state = 'approved' and a.trashed_at is null
           and b.state = 'approved' and b.trashed_at is null
           and a.embedding is not null and b.embedding is not null
           and 1 - (a.embedding <=> b.embedding) >= $1",
    )
    .bind(DUPLICATE_SIMILARITY)
    .fetch_all(pool)
    .await?;

    let unused_ids: Vec<Uuid> = sqlx::query_scalar(
        "select id from agent_memories
         where state = 'approved' and trashed_at is null and not always
           and coalesce(last_used_at, created_at) < now() - make_interval(days => $1)",
    )
    .bind(UNUSED_DAYS)
    .fetch_all(pool)
    .await?;

    Ok(Review {
        duplicates: group(&memories, &pairs),
        unused: memories
            .iter()
            .filter(|m| unused_ids.contains(&m.id))
            .cloned()
            .collect(),
    })
}

/// The top of the chain of `id` in `parent`, which maps a memory to one it was joined under.
fn top(parent: &HashMap<Uuid, Uuid>, mut id: Uuid) -> Uuid {
    while let Some(&next) = parent.get(&id) {
        id = next;
    }
    id
}

/// Joins pairs of alike memories into groups (A like B and B like C make one group). In each group the pinned memory is the
/// one to keep, else the newest, so tidying never un-pins a note. `memories` must be newest first.
fn group(memories: &[Memory], pairs: &[(Uuid, Uuid)]) -> Vec<Duplicates> {
    let mut parent: HashMap<Uuid, Uuid> = HashMap::new();
    for &(a, b) in pairs {
        let (top_a, top_b) = (top(&parent, a), top(&parent, b));
        if top_a != top_b {
            parent.insert(top_b, top_a);
        }
    }
    let in_a_pair: Vec<Uuid> = pairs.iter().flat_map(|&(a, b)| [a, b]).collect();
    let mut groups: Vec<(Uuid, Vec<&Memory>)> = Vec::new();
    for memory in memories.iter().filter(|m| in_a_pair.contains(&m.id)) {
        let head = top(&parent, memory.id);
        match groups.iter_mut().find(|(id, _)| *id == head) {
            Some((_, members)) => members.push(memory),
            None => groups.push((head, vec![memory])),
        }
    }
    groups
        .into_iter()
        .filter_map(|(_, mut members)| {
            members.sort_by_key(|m| std::cmp::Reverse(m.always));
            let (keep, redundant) = members.split_first()?;
            Some(Duplicates {
                keep: (*keep).clone(),
                redundant: redundant.iter().map(|m| (*m).clone()).collect(),
            })
        })
        .collect()
}

/// How many un-trashed memories one scope holds: `global`, or a series or a document with its name or slug.
#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct ScopeCount {
    pub scope: String,
    pub reference: Option<String>,
    pub count: i64,
}

/// What the owner may ask to forget at once.
#[derive(Debug, PartialEq, Eq)]
pub enum Forgetting {
    Everything,
    /// One scope: `global` (no reference), or a `series` or `document` with its reference.
    Scope {
        scope: String,
        reference: Option<String>,
    },
}

/// Every scope that holds a memory the owner could forget, the largest first.
pub async fn scopes(pool: &PgPool) -> Result<Vec<ScopeCount>, AppError> {
    Ok(sqlx::query_as(
        "select scope, scope_ref as reference, count(*) as count
         from agent_memories where trashed_at is null
         group by scope, scope_ref order by count(*) desc, scope, scope_ref",
    )
    .fetch_all(pool)
    .await?)
}

/// Moves what `what` names to the Trash and drops its vectors at once, so nothing of it is recalled or matched by meaning
/// while it waits. Returns how many went. A restored memory is embedded again by the next run.
pub async fn forget(pool: &PgPool, what: &Forgetting) -> Result<u64, AppError> {
    let (everything, scope, reference) = match what {
        Forgetting::Everything => (true, None, None),
        Forgetting::Scope { scope, reference } => {
            (false, Some(scope.as_str()), reference.as_deref())
        }
    };
    Ok(sqlx::query(
        "update agent_memories
         set trashed_at = now(), embedding = null, embedding_model = null, updated_at = now()
         where trashed_at is null
           and ($1 or (scope = $2 and scope_ref is not distinct from $3))",
    )
    .bind(everything)
    .bind(scope)
    .bind(reference)
    .execute(pool)
    .await?
    .rows_affected())
}
