//! Keeping the assistant's memory tidy (docs/AGENT-PLAN.md §54, "Clean up"). Two jobs, neither of which removes anything the
//! owner has not seen: a daily purge of what has sat in the Trash for 30 days, and a review that points at memories worth
//! tidying. The review is deterministic (age, and embedding similarity within one scope); nothing here decides for the owner.
//! Accepting a suggestion is an ordinary `memory::update` into the Trash.

use std::collections::HashMap;

use agent_ports::stores::{AboutFilter, Likeness, MemoryFilter};
use serde::Serialize;
use uuid::Uuid;

use super::memory::{self, Memory};
use super::memory_scope::Scope;
use super::stores::Stores;
use super::threads::{days_ago, moment};
use crate::error::AppError;

/// Days a memory stays in the Trash before it is deleted for good (plan §54).
pub const TRASH_DAYS: i32 = 30;

/// Days a memory may go without being recalled before the review calls it unused.
pub const UNUSED_DAYS: i32 = 90;

/// How alike (cosine) two memories of one scope must be to count as saying the same thing. High on purpose: a false
/// duplicate asks the owner to look at a note that is fine, which costs more than a missed one.
const DUPLICATE_SIMILARITY: f64 = 0.92;

/// More alike pairs than anyone would go through at once.
const MOST_PAIRS: usize = 1_000;

/// Deletes every memory that has been in the Trash for more than `days`, and returns how many went. Its vector goes with it,
/// so nothing of the memory survives in the index.
pub async fn purge_trashed(stores: &Stores, days: i32) -> Result<u64, AppError> {
    Ok(stores.memories.remove_trashed(days_ago(days)).await?)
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
pub async fn review(stores: &Stores) -> Result<Review, AppError> {
    let memories = memory::matching(stores, &MemoryFilter::recallable()).await?;
    let alike = Likeness {
        least: DUPLICATE_SIMILARITY,
        below: None,
    };
    let pairs = stores.memory_search.pairs(alike, MOST_PAIRS).await?;
    let pairs: Vec<(Uuid, Uuid)> = pairs.into_iter().map(|(a, b)| (a.0, b.0)).collect();
    let long_ago = moment(days_ago(UNUSED_DAYS));
    let unused = memories.iter().filter(|memory| {
        !memory.always && memory.last_used_at.unwrap_or(memory.created_at) < long_ago
    });
    Ok(Review {
        duplicates: group(&memories, &pairs),
        unused: unused.cloned().collect(),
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
#[derive(Debug, Serialize)]
pub struct ScopeCount {
    pub scope: String,
    pub reference: Option<String>,
    pub count: usize,
}

/// What the owner may ask to forget at once.
#[derive(Debug, PartialEq, Eq)]
pub enum Forgetting {
    Everything,
    /// What is about one thing, or about everything at once.
    About(Scope),
}

/// Every scope that holds a memory the owner could forget, the largest first.
pub async fn scopes(stores: &Stores) -> Result<Vec<ScopeCount>, AppError> {
    let kept = MemoryFilter {
        trashed: Some(false),
        ..MemoryFilter::default()
    };
    let mut counts: HashMap<(String, Option<String>), usize> = HashMap::new();
    for memory in memory::matching(stores, &kept).await? {
        *counts.entry((memory.scope, memory.scope_ref)).or_default() += 1;
    }
    let count = |((scope, reference), count)| ScopeCount {
        scope,
        reference,
        count,
    };
    let mut counts: Vec<ScopeCount> = counts.into_iter().map(count).collect();
    counts
        .sort_by(|a, b| (b.count, &a.scope, &a.reference).cmp(&(a.count, &b.scope, &b.reference)));
    Ok(counts)
}

/// Moves what `what` names to the Trash and drops its vectors at once, so nothing of it is recalled or matched by meaning
/// while it waits. Returns how many went. A restored memory is embedded again by the next run.
pub async fn forget(stores: &Stores, what: &Forgetting) -> Result<u64, AppError> {
    let about = match what {
        Forgetting::Everything => None,
        Forgetting::About(scope) => Some(match scope.subject() {
            Some(subject) => AboutFilter::Only(subject),
            None => AboutFilter::Everywhere,
        }),
    };
    let named = MemoryFilter {
        about,
        ..MemoryFilter::default()
    };
    Ok(stores.memories.trash(&named).await?)
}
