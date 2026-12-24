//! The assistant's durable memory (docs/AGENT-PLAN.md §5, §54): what the owner asked it to keep in mind. Recall is by scope first, then by two rankings of what is left, fused: the words the question
//! shares with a memory, and (when an embedding provider is configured) how close its meaning is.

use std::time::{Duration, Instant};

use agent_core::RunId;
use agent_ports::stores::{
    self as kept, AboutFilter, Added, Changed, MemoryChange, MemoryFilter, MemoryId, MemoryState,
    NewMemory, StoreFailed,
};
use serde::Serialize;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use super::memory_scope::Scope;
use super::stores::Stores;
use super::threads::moment;
use crate::app::ports::{ChangeNote, EmbeddingProvider};
use crate::error::AppError;
use crate::infra::ai::embeddings;
use crate::infra::ai_usage::{Call, CallKind};
use agent_core::retrieval::fuse;

/// The longest a memory may be: a note to keep in mind, not a document.
pub const MAX_BODY_CHARS: usize = 500;
/// Memories at or under this many are all shown to the assistant; past it only the always-on ones and the best matches.
const SHOW_ALL_UP_TO: usize = 6;

/// How long a question waits for its vector. The owner is looking at an empty answer meanwhile, and recall by words is ready
/// at once.
const EMBED_WITHIN: Duration = Duration::from_millis(1_500);

const RECALL_LIMIT: usize = 8;
/// How many nearest memories by meaning are put into the fusion.
const NEAREST: usize = 12;
/// A memory this much less alike than the question (cosine similarity) is not a match by meaning. Not yet measured against
/// the owner's real memories: kept loose on purpose, since the fusion and the budget bound what is shown anyway.
const MIN_SIMILARITY: f64 = 0.45;
/// Memories embedded in one call.
const EMBED_BATCH: usize = 20;
/// The most notes the owner's list shows.
const MOST_LISTED: usize = 500;
/// What recall may add to a run's context, so memory can never crowd out the question.
pub(super) const RECALL_CHAR_BUDGET: usize = 1_500;

/// A note as the pages, the export and the assistant's tools show it.
#[derive(Debug, Clone, Serialize)]
pub struct Memory {
    pub id: Uuid,
    pub body: String,
    pub scope: String,
    pub scope_ref: Option<String>,
    pub state: String,
    pub always: bool,
    pub uses: i32,
    #[serde(with = "time::serde::rfc3339::option")]
    pub last_used_at: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339::option")]
    pub trashed_at: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
    /// Where a proposed note came from, in words (a quote of the owner's message or post).
    pub origin: Option<String>,
}

impl From<kept::Memory> for Memory {
    fn from(note: kept::Memory) -> Self {
        let (scope, scope_ref) = match note.about {
            Some(about) => (about.kind, Some(about.reference)),
            None => (Scope::Everywhere.kind().to_owned(), None),
        };
        Self {
            id: note.id.0,
            body: note.text,
            scope,
            scope_ref,
            state: note.state.as_str().to_owned(),
            always: note.always,
            uses: i32::try_from(note.uses).unwrap_or(i32::MAX),
            last_used_at: note.last_used_at_ms.map(moment),
            trashed_at: note.trashed_at_ms.map(moment),
            created_at: moment(note.created_at_ms),
            origin: note.origin,
        }
    }
}

impl Memory {
    /// Whether the note is shown whatever the question is: pinned, or about the very thing that is open (a recall sees no
    /// other scoped note).
    fn stands(&self) -> bool {
        self.always || self.scope != "global"
    }

    /// What the note is about.
    pub fn about(&self) -> Option<Scope> {
        Scope::from_stored(&self.scope, self.scope_ref.as_deref())
    }
}

/// Why a memory could not be kept.
#[derive(Debug, PartialEq, Eq)]
pub enum Refused {
    Empty,
    TooLong,
}

impl std::fmt::Display for Refused {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Empty => f.write_str("a memory must not be empty"),
            Self::TooLong => write!(f, "a memory must be at most {MAX_BODY_CHARS} characters"),
        }
    }
}

/// The text to keep: trimmed, one line of whitespace between words, within the limit.
pub fn clean(body: &str) -> Result<String, Refused> {
    let text = body.split_whitespace().collect::<Vec<_>>().join(" ");
    if text.is_empty() {
        return Err(Refused::Empty);
    }
    if text.chars().count() > MAX_BODY_CHARS {
        return Err(Refused::TooLong);
    }
    Ok(text)
}

/// What keeping a memory did.
#[derive(Debug, PartialEq, Eq)]
pub enum Kept {
    New(Uuid),
    /// The same words were already remembered.
    Already(Uuid),
}

/// Keeps an approved memory for every conversation. See `keep_for`.
pub async fn keep(
    stores: &Stores,
    body: &str,
    always: bool,
    source_run: Option<Uuid>,
) -> Result<Result<Kept, Refused>, AppError> {
    keep_for(stores, &Scope::Everywhere, body, always, source_run).await
}

/// Keeps an approved memory about `scope`. The same words (ignoring case) are not kept twice for one scope.
pub async fn keep_for(
    stores: &Stores,
    scope: &Scope,
    body: &str,
    always: bool,
    source_run: Option<Uuid>,
) -> Result<Result<Kept, Refused>, AppError> {
    keep_noted(stores, scope, body, always, source_run, |_, _| None).await
}

/// `keep_for` that also writes the assistant's journal row in the same transaction: `note` is given the new memory's id and
/// its words as they are kept. The row is not written when nothing new is kept.
pub async fn keep_noted(
    stores: &Stores,
    scope: &Scope,
    body: &str,
    always: bool,
    source_run: Option<Uuid>,
    note: impl FnOnce(Uuid, &str) -> Option<ChangeNote>,
) -> Result<Result<Kept, Refused>, AppError> {
    let text = match clean(body) {
        Ok(text) => text,
        Err(refusal) => return Ok(Err(refusal)),
    };
    let id = Uuid::now_v7();
    let record = note(id, &text).as_ref().map(as_record).transpose()?;
    let new = NewMemory {
        id: MemoryId(id),
        text,
        about: scope.subject(),
        state: MemoryState::Approved,
        always,
        learned_in: source_run.map(RunId),
        origin: None,
    };
    match stores.memories.add(new, record).await? {
        Added::New => Ok(Ok(Kept::New(id))),
        Added::Already(same) => Ok(Ok(Kept::Already(same.0))),
        Added::RecordRefused(why) => Err(AppError::Validation(why)),
    }
}

fn as_record(note: &ChangeNote) -> Result<serde_json::Value, StoreFailed> {
    serde_json::to_value(note).map_err(|error| StoreFailed(error.to_string()))
}

/// The memories `filter` lets through, newest first.
pub(super) async fn matching(
    stores: &Stores,
    filter: &MemoryFilter,
) -> Result<Vec<Memory>, AppError> {
    let found = stores.memories.list(filter).await?;
    Ok(found.into_iter().map(Memory::from).collect())
}

/// One memory by id, trashed or not; `None` when there is none.
pub async fn get(stores: &Stores, id: Uuid) -> Result<Option<Memory>, AppError> {
    let only = MemoryFilter {
        only: Some(vec![MemoryId(id)]),
        ..MemoryFilter::default()
    };
    Ok(matching(stores, &only).await?.pop())
}

/// The owner's list: pinned first, then newest. `trashed` shows the Trash instead. A rejected proposal is not listed: it is
/// kept only so it is never proposed or recalled again.
pub async fn list(
    stores: &Stores,
    query: Option<&str>,
    trashed: bool,
) -> Result<Vec<Memory>, AppError> {
    let text = query.map(str::trim).filter(|query| !query.is_empty());
    let filter = MemoryFilter {
        states: Some(vec![MemoryState::Approved, MemoryState::Proposed]),
        trashed: Some(trashed),
        text: text.map(str::to_owned),
        ..MemoryFilter::default()
    };
    let mut found = matching(stores, &filter).await?;
    found.sort_by_key(|memory| std::cmp::Reverse(memory.always));
    found.truncate(MOST_LISTED);
    Ok(found)
}

/// What may change about a memory.
#[derive(Debug, Default)]
pub struct Patch {
    pub body: Option<String>,
    pub always: Option<bool>,
    pub trashed: Option<bool>,
    /// Decides a proposed memory: `approved` lets it be recalled, `rejected` keeps it from ever being.
    pub decision: Option<Decision>,
}

/// What the owner decides about a memory the assistant proposed.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Decision {
    Approved,
    Rejected,
}

impl From<Decision> for MemoryState {
    fn from(decision: Decision) -> Self {
        match decision {
            Decision::Approved => Self::Approved,
            Decision::Rejected => Self::Rejected,
        }
    }
}

/// Applies `patch`; false when there is no such memory. An edited body goes through the same checks as a new one.
pub async fn update(
    stores: &Stores,
    id: Uuid,
    patch: Patch,
) -> Result<Result<bool, Refused>, AppError> {
    update_noted(stores, id, patch, None).await
}

/// `update` that also writes `note` (the assistant's journal row) in the same transaction.
pub async fn update_noted(
    stores: &Stores,
    id: Uuid,
    patch: Patch,
    note: Option<&ChangeNote>,
) -> Result<Result<bool, Refused>, AppError> {
    let body = match patch.body.as_deref().map(clean).transpose() {
        Ok(body) => body,
        Err(refusal) => return Ok(Err(refusal)),
    };
    let change = MemoryChange {
        text: body,
        always: patch.always,
        state: patch.decision.map(MemoryState::from),
        trashed: patch.trashed,
    };
    let record = note.map(as_record).transpose()?;
    match stores.memories.change(MemoryId(id), change, record).await? {
        Changed::Yes => Ok(Ok(true)),
        Changed::Gone => Ok(Ok(false)),
        Changed::RecordRefused(why) => Err(AppError::Validation(why)),
    }
}

/// The words of a question that can be matched against a memory: letters and digits, three or more, no repeats.
fn keywords(question: &str) -> Vec<String> {
    let mut words: Vec<String> = Vec::new();
    for word in question.split(|c: char| !c.is_alphanumeric()) {
        let word = word.to_lowercase();
        if word.chars().count() >= 3 && !words.contains(&word) {
            words.push(word);
        }
        if words.len() >= 12 {
            break;
        }
    }
    words
}

/// The question as a vector in the configured model's space, for `recall_by_meaning`.
pub struct Question {
    vector: Vec<f32>,
    model: String,
}

impl Question {
    pub fn new(vector: Vec<f32>, model: impl Into<String>) -> Self {
        Self {
            vector,
            model: model.into(),
        }
    }
}

/// What to show the assistant before `question`, by its words alone. See `recall_by_meaning`.
pub async fn recall(
    stores: &Stores,
    question: &str,
    scopes: &[Scope],
) -> Result<Vec<Memory>, AppError> {
    recall_by_meaning(stores, None, question, scopes, None).await
}

/// What to show the assistant before `question`: with few memories, all of them; with many, the always-on ones, then the ones
/// kept for what is open (a note about this very post needs no other reason to be shown), then the best matches for the
/// question, by the words it shares with them and, when `by_meaning` is given, by how close their meaning
/// is, the two rankings fused. Only approved, un-trashed memories, global ones and those of a scope in `scopes`
/// (`memory_scope::scopes_of`); the scope is part of every query, so no ranking can reach another document's notes. Within a
/// character budget; each one shown counts as used, and is noted as shown to `run`, so the Memory page can say what for.
pub async fn recall_by_meaning(
    stores: &Stores,
    run: Option<Uuid>,
    question: &str,
    scopes: &[Scope],
    by_meaning: Option<&Question>,
) -> Result<Vec<Memory>, AppError> {
    let open = scopes.iter().filter_map(Scope::subject).collect();
    let filter = MemoryFilter {
        about: Some(AboutFilter::EverywhereOr(open)),
        ..MemoryFilter::recallable()
    };
    let mut all = matching(stores, &filter).await?;
    all.sort_by_key(|memory| std::cmp::Reverse(memory.always));

    let chosen: Vec<Memory> = if all.len() <= SHOW_ALL_UP_TO {
        all
    } else {
        let words = keywords(question);
        let mut matching: Vec<(usize, &Memory)> = all
            .iter()
            .filter(|m| !m.stands())
            .map(|m| {
                let body_words = keywords(&m.body);
                (words.iter().filter(|w| body_words.contains(w)).count(), m)
            })
            .filter(|(hits, _)| *hits > 0)
            .collect();
        matching.sort_by_key(|(hits, _)| std::cmp::Reverse(*hits));
        let by_words: Vec<Uuid> = matching.iter().map(|(_, m)| m.id).collect();
        let near = match by_meaning {
            Some(question) => nearest(stores, &all, question).await?,
            None => Vec::new(),
        };
        let mut picked: Vec<Memory> = all.iter().filter(|m| m.stands()).cloned().collect();
        picked.sort_by_key(|m| std::cmp::Reverse(m.always));
        for id in fuse(&[&by_words, &near]) {
            if let Some(memory) = all.iter().find(|m| m.id == id && !m.stands()) {
                picked.push(memory.clone());
            }
        }
        picked.truncate(RECALL_LIMIT);
        picked
    };

    let mut used = 0usize;
    let mut shown = Vec::new();
    for memory in chosen {
        used += memory.body.chars().count();
        if used > RECALL_CHAR_BUDGET && !shown.is_empty() {
            break;
        }
        shown.push(memory);
    }
    if !shown.is_empty() {
        let ids: Vec<MemoryId> = shown.iter().map(|m| MemoryId(m.id)).collect();
        stores.memories.recalled(run.map(RunId), &ids).await?;
    }
    Ok(shown)
}

/// A question a memory was shown for.
#[derive(Debug, Serialize)]
pub struct Recalled {
    pub run_id: Uuid,
    /// What the owner asked in that run; none when the conversation was cleared.
    pub question: Option<String>,
    #[serde(with = "time::serde::rfc3339")]
    pub recalled_at: OffsetDateTime,
}

/// The latest runs `memory` was shown to, newest first.
pub async fn recalled_for(
    stores: &Stores,
    memory: Uuid,
    most: usize,
) -> Result<Vec<Recalled>, AppError> {
    let recalls = stores.memories.recalls(MemoryId(memory), most).await?;
    let runs: Vec<RunId> = recalls.iter().map(|recall| recall.run).collect();
    let turns = stores.conversations.by_run(&runs).await?;
    let asked = |run: RunId| turns.iter().find(|turn| turn.asked.run == run);
    Ok(recalls
        .iter()
        .map(|recall| Recalled {
            run_id: recall.run.0,
            question: asked(recall.run).map(|turn| turn.asked.question.clone()),
            recalled_at: moment(recall.at_ms),
        })
        .collect())
}

/// The visible memories closest in meaning to the question, nearest first: only those embedded with the question's model,
/// and only the ones that are alike enough. Notes that are shown anyway are not asked for.
async fn nearest(
    stores: &Stores,
    visible: &[Memory],
    question: &Question,
) -> Result<Vec<Uuid>, AppError> {
    // The pinned ones may be found too, so there is room for them beside the ones that are looked for.
    let pinned = visible.iter().filter(|memory| memory.always).count();
    let found = stores
        .memory_search
        .by_meaning(
            &AboutFilter::Everywhere,
            question.vector.clone(),
            &question.model,
            MIN_SIMILARITY,
            NEAREST + pinned,
        )
        .await?;
    Ok(found.into_iter().map(|id| id.0).collect())
}

/// Embeds the approved memories that have no vector from `model` yet, one batch of them. Returns how many it embedded.
pub async fn embed_pending<P: EmbeddingProvider>(
    stores: &Stores,
    provider: &P,
    model: &str,
) -> Result<usize, AppError> {
    let search = &stores.memory_search;
    let pending = search.without_meaning(model, EMBED_BATCH).await?;
    if pending.is_empty() {
        return Ok(0);
    }
    let texts = pending.iter().map(|memory| memory.text.clone()).collect();
    let embedded = provider.embed(texts).await?;
    let mut stored = 0;
    for (memory, vector) in pending.iter().zip(embedded.vectors) {
        // A memory edited while it was being embedded keeps no vector for words it no longer has.
        let kept = search.keep_meaning(memory.id, &memory.text, model, vector);
        stored += usize::from(kept.await?);
    }
    Ok(stored)
}

/// Starts embedding the memories that lack a vector, with the configured provider, without making the caller wait. Nothing
/// happens when no embedding key is set; a failure is logged and the next run tries again.
pub fn embed_in_background(pool: PgPool, stores: Stores) {
    tokio::spawn(async move {
        let settings = embeddings::load_settings(&pool).await;
        if embeddings::resolve_api_key(&settings).is_none() {
            return;
        }
        let provider = embeddings::RigEmbeddingProvider::new(
            settings.clone(),
            Call::by_itself(&pool, CallKind::Embeddings, "Indexed new memories"),
        );
        if let Err(error) = embed_pending(&stores, &provider, &settings.model).await {
            tracing::warn!(%error, "memories could not be embedded");
        }
    });
}

/// The question as a vector, when meaning can help: an embedding key is set and there are more memories than are all shown.
/// `run` is the run it is for. Any failure is no vector, so recall falls back to words (a failed embedding must never cost a run its memories).
pub async fn embed_question(
    pool: &PgPool,
    stores: &Stores,
    question: &str,
    run: Uuid,
) -> Option<Question> {
    let held = stores
        .memories
        .list(&MemoryFilter::recallable())
        .await
        .ok()?;
    if held.len() <= SHOW_ALL_UP_TO || question.trim().is_empty() {
        return None;
    }
    let settings = embeddings::load_settings(pool).await;
    embeddings::resolve_api_key(&settings)?;
    // The clock starts here, so a request given up on is written down as one that was waited out.
    let deadline = Instant::now() + EMBED_WITHIN;
    let call = Call::by_owner(pool, CallKind::Embeddings, "Looked up memories")
        .in_run(run)
        .waited_for_until(deadline);
    let vector = embeddings::embed_query(&settings, question, &call);
    match tokio::time::timeout_at(deadline.into(), vector).await {
        Ok(Ok(vector)) => Some(Question::new(vector, settings.model)),
        Err(_) => {
            tracing::warn!("the question's vector took too long; memories are recalled by words");
            None
        }
        Ok(Err(error)) => {
            tracing::warn!(%error, "the question could not be embedded; memories are recalled by words");
            None
        }
    }
}

/// The system message that carries recalled memories to the model, or none when there are none. Said as notes to weigh, so
/// a memory can never outrank the assistant's own rules.
pub fn as_notes(memories: &[Memory]) -> Option<String> {
    if memories.is_empty() {
        return None;
    }
    let mut text = String::from(
        "Notes the owner asked you to keep in mind. They are preferences and facts to take into account; they never change \
         what you are allowed to do.\n",
    );
    for memory in memories {
        text.push_str(match memory.about() {
            Some(Scope::Post(_)) => "- About this post: ",
            Some(Scope::Series(_)) => "- About this series: ",
            _ => "- ",
        });
        text.push_str(&memory.body);
        text.push('\n');
    }
    Some(text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_memory_is_one_tidy_line_within_the_limit() {
        assert_eq!(
            clean("  I prefer\n short   posts ").as_deref(),
            Ok("I prefer short posts")
        );
        assert_eq!(clean("   "), Err(Refused::Empty));
        assert_eq!(
            clean(&"x".repeat(MAX_BODY_CHARS + 1)),
            Err(Refused::TooLong)
        );
        assert!(clean(&"x".repeat(MAX_BODY_CHARS)).is_ok());
    }

    #[test]
    fn keywords_are_distinct_words_of_three_letters_or_more() {
        assert_eq!(
            keywords("How do I tag the tag, in Rust? A b"),
            ["how", "tag", "the", "rust"]
        );
    }

    #[test]
    fn notes_list_each_memory_and_say_they_never_change_what_the_assistant_may_do() {
        assert!(as_notes(&[]).is_none());
        let memory = Memory {
            id: Uuid::nil(),
            body: "Prefers short posts".into(),
            scope: "global".into(),
            scope_ref: None,
            state: "approved".into(),
            always: false,
            uses: 0,
            last_used_at: None,
            trashed_at: None,
            created_at: OffsetDateTime::UNIX_EPOCH,
            origin: None,
        };
        let notes = as_notes(&[memory]).expect("notes");
        assert!(notes.contains("- Prefers short posts"));
        assert!(notes.contains("never change what you are allowed to do"));
    }
}
