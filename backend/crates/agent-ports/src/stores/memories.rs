//! What an assistant was asked to keep in mind: short notes, each about everything or about one thing.
//!
//! A note proposed by the assistant waits for a person, and is recalled only once it is approved. One that was turned down is
//! kept so that it is never proposed again.

use agent_core::RunId;
use serde_json::Value;
use uuid::Uuid;

use super::{StoreFailed, Subject};
use crate::BoxFuture;

/// One note.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct MemoryId(pub Uuid);

/// Whether a note may be recalled.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum MemoryState {
    /// The assistant proposed it; nobody has answered.
    Proposed,
    /// It is recalled.
    Approved,
    /// It was turned down.
    Rejected,
}

impl MemoryState {
    /// The word a store keeps.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Proposed => "proposed",
            Self::Approved => "approved",
            Self::Rejected => "rejected",
        }
    }

    /// The state `word` stands for.
    pub fn parse(word: &str) -> Option<Self> {
        [Self::Proposed, Self::Approved, Self::Rejected]
            .into_iter()
            .find(|state| state.as_str() == word)
    }
}

/// A note as it is kept.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Memory {
    /// Which one.
    pub id: MemoryId,
    /// What it says.
    pub text: String,
    /// What it is about; nothing when it holds everywhere.
    pub about: Option<Subject>,
    /// Whether it may be recalled.
    pub state: MemoryState,
    /// Shown whatever the question is.
    pub always: bool,
    /// The run it was learned in.
    pub learned_in: Option<RunId>,
    /// Where a proposed one came from, in words.
    pub origin: Option<String>,
    /// How often it was shown to the assistant.
    pub uses: u32,
    /// When it was last shown, in milliseconds since 1970.
    pub last_used_at_ms: Option<u64>,
    /// When it went to the Trash; nothing while it is not there.
    pub trashed_at_ms: Option<u64>,
    /// When it was made.
    pub created_at_ms: u64,
}

/// A note to keep.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct NewMemory {
    /// Its id, which the caller chooses so that a record of the change can name it.
    pub id: MemoryId,
    /// What it says.
    pub text: String,
    /// What it is about; nothing when it holds everywhere.
    pub about: Option<Subject>,
    /// Whether it may be recalled.
    pub state: MemoryState,
    /// Shown whatever the question is.
    pub always: bool,
    /// The run it was learned in.
    pub learned_in: Option<RunId>,
    /// Where it came from, in words.
    pub origin: Option<String>,
}

/// What became of a new note.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Added {
    /// It is kept.
    New,
    /// The same words were there already, so nothing was added.
    Already(MemoryId),
    /// The record that was to be written with it was refused, with why. Nothing was added.
    RecordRefused(String),
}

/// What to change about a note; what is `None` stays.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct MemoryChange {
    /// Other words. They have no vector until one is made of them.
    pub text: Option<String>,
    /// Show it whatever the question is, or not.
    pub always: Option<bool>,
    /// Whether it may be recalled.
    pub state: Option<MemoryState>,
    /// Put it in the Trash, or take it out. It keeps its vector, so that it is as it was when it comes back.
    pub trashed: Option<bool>,
}

/// What became of a change.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Changed {
    /// It was made.
    Yes,
    /// There is no such note.
    Gone,
    /// The record that was to be written with it was refused, with why. Nothing changed.
    RecordRefused(String),
}

/// What a note is about, as a condition.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AboutFilter {
    /// Everything.
    Everywhere,
    /// This and nothing else.
    Only(Subject),
    /// Everything, or one of these.
    EverywhereOr(Vec<Subject>),
}

impl AboutFilter {
    /// Whether a note about `about` is let through.
    pub fn lets_through(&self, about: Option<&Subject>) -> bool {
        match (self, about) {
            (Self::Everywhere | Self::EverywhereOr(_), None) => true,
            (Self::Everywhere, Some(_)) | (Self::Only(_), None) => false,
            (Self::Only(wanted), Some(about)) => wanted == about,
            (Self::EverywhereOr(wanted), Some(about)) => wanted.contains(about),
        }
    }
}

/// Which notes to name. Every condition that is set has to hold.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct MemoryFilter {
    /// In one of these states.
    pub states: Option<Vec<MemoryState>>,
    /// In the Trash, or not in it.
    pub trashed: Option<bool>,
    /// What they are about.
    pub about: Option<AboutFilter>,
    /// These words are in the text, in any case.
    pub text: Option<String>,
    /// One of these.
    pub only: Option<Vec<MemoryId>>,
    /// Learned in one of these runs.
    pub learned_in: Option<Vec<RunId>>,
}

impl MemoryFilter {
    /// The notes that can be recalled.
    pub fn recallable() -> Self {
        Self {
            states: Some(vec![MemoryState::Approved]),
            trashed: Some(false),
            ..Self::default()
        }
    }
}

/// A run that was shown a note.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Recall {
    /// The run.
    pub run: RunId,
    /// When, in milliseconds since 1970.
    pub at_ms: u64,
}

/// Where notes are kept.
///
/// `record` is what the host writes down about a change, such as the row its undo list needs. It stands if, and only if, the
/// change does: a store that shares a database with the host writes both at once.
pub trait MemoryStore: Send + Sync {
    /// Keeps a note. An approved one is not kept twice for the same subject; a proposed one is not kept when the same words
    /// were kept, turned down or thrown away before, whatever they were about. Case makes no difference.
    fn add(
        &self,
        note: NewMemory,
        record: Option<Value>,
    ) -> BoxFuture<'_, Result<Added, StoreFailed>>;

    /// The notes `filter` lets through, the newest first.
    fn list<'a>(
        &'a self,
        filter: &'a MemoryFilter,
    ) -> BoxFuture<'a, Result<Vec<Memory>, StoreFailed>>;

    /// Changes a note.
    fn change(
        &self,
        id: MemoryId,
        change: MemoryChange,
        record: Option<Value>,
    ) -> BoxFuture<'_, Result<Changed, StoreFailed>>;

    /// Puts every note `filter` lets through in the Trash, without its vector, and says how many went. Those there already
    /// keep the time they went.
    fn trash<'a>(&'a self, filter: &'a MemoryFilter) -> BoxFuture<'a, Result<u64, StoreFailed>>;

    /// Takes these out of the Trash.
    fn restore<'a>(&'a self, ids: &'a [MemoryId]) -> BoxFuture<'a, Result<(), StoreFailed>>;

    /// Removes for good what went to the Trash before this time, and says how many.
    fn remove_trashed(&self, before_ms: u64) -> BoxFuture<'_, Result<u64, StoreFailed>>;

    /// Notes that `run` was shown these. Each counts as used once more.
    fn recalled<'a>(
        &'a self,
        run: Option<RunId>,
        ids: &'a [MemoryId],
    ) -> BoxFuture<'a, Result<(), StoreFailed>>;

    /// The latest `most` runs that were shown a note, the newest first.
    fn recalls(&self, id: MemoryId, most: usize)
    -> BoxFuture<'_, Result<Vec<Recall>, StoreFailed>>;

    /// Forgets which runs were shown what before this time, and says how many entries went. How often each note was used stays.
    fn remove_recalls(&self, before_ms: u64) -> BoxFuture<'_, Result<u64, StoreFailed>>;
}

/// How alike two notes are to be: at least `least`, and below `below` when it is set (cosine).
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Likeness {
    /// The least.
    pub least: f64,
    /// Where it ends.
    pub below: Option<f64>,
}

/// Finds notes by what they mean. Only notes that can be recalled are found.
pub trait MemorySearch: Send + Sync {
    /// At most `most` notes at least `least` alike `meaning` (cosine), the nearest first, among those about one of `about` that
    /// `model` turned into a vector.
    fn by_meaning<'a>(
        &'a self,
        about: &'a AboutFilter,
        meaning: Vec<f32>,
        model: &'a str,
        least: f64,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<MemoryId>, StoreFailed>>;

    /// At most `most` pairs of notes about the same thing that are this much alike, the most alike first. The first of a pair
    /// has the smaller id.
    fn pairs(
        &self,
        alike: Likeness,
        most: usize,
    ) -> BoxFuture<'_, Result<Vec<(MemoryId, MemoryId)>, StoreFailed>>;

    /// At most `most` notes that have no vector of `model`, the oldest first.
    fn without_meaning<'a>(
        &'a self,
        model: &'a str,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<Memory>, StoreFailed>>;

    /// Keeps the vector `model` made of `text`, in place of an older one. False when the note is gone or says something else by
    /// now.
    fn keep_meaning<'a>(
        &'a self,
        id: MemoryId,
        text: &'a str,
        model: &'a str,
        meaning: Vec<f32>,
    ) -> BoxFuture<'a, Result<bool, StoreFailed>>;
}
