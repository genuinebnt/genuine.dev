//! Conversations: what a person asked, what was answered, and what they did with it since. A turn is one question and the
//! run that answers it. Turns form a tree, because a person can go another way from any earlier turn; a conversation names
//! the turn it now ends at. Walking that tree is the same for every store, so it is done here on the turns a store hands
//! over ([`way_to`], [`versions`], [`newest_after`]).

use std::fmt;

use agent_core::RunId;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

use super::StoreFailed;
use crate::BoxFuture;

/// Identifies one conversation.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(transparent)]
pub struct ConversationId(pub Uuid);

impl fmt::Display for ConversationId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        self.0.fmt(f)
    }
}

/// What a conversation was started over, in the host's words.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Subject {
    /// What sort of thing it is.
    pub kind: String,
    /// Which one.
    pub reference: String,
}

/// How a turn stands.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TurnState {
    /// Its run is still answering.
    Running,
    /// It was answered.
    Finished,
    /// Its run ended without an answer.
    Failed,
    /// It was cut off; what was said until then is its answer.
    Stopped,
}

impl TurnState {
    /// The state as it is stored.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Running => "running",
            Self::Finished => "finished",
            Self::Failed => "failed",
            Self::Stopped => "stopped",
        }
    }

    /// The state stored as `text`.
    pub fn parse(text: &str) -> Option<Self> {
        [Self::Running, Self::Finished, Self::Failed, Self::Stopped]
            .into_iter()
            .find(|state| state.as_str() == text)
    }
}

/// The earlier answer a question is about.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct RepliesTo {
    /// The run that gave it.
    pub run: RunId,
    /// The words of it that are meant; none for all of it.
    pub words: Option<String>,
}

/// A question to add to a conversation.
#[derive(Debug, Clone, PartialEq)]
pub struct NewTurn {
    /// The run that answers it.
    pub run: RunId,
    /// The turn it follows; none for the first.
    pub after: Option<RunId>,
    /// What was asked.
    pub question: String,
    /// The answer it is about, when the person pointed at one.
    pub replies_to: Option<RepliesTo>,
    /// What the model is given besides the question, as the host describes it.
    pub given: Value,
}

/// How a turn ended.
#[derive(Debug, Clone, PartialEq)]
pub struct TurnEnd {
    /// How it stands from now on; not [`TurnState::Running`].
    pub state: TurnState,
    /// What was answered.
    pub answer: String,
    /// What its tools found, as the host keeps it for the next question.
    pub findings: Value,
    /// Whether its run held text that people outside wrote, which the answer may repeat.
    pub outside_text: bool,
    /// What it offered the person to act on, by name.
    pub offered: Vec<String>,
}

/// A stored turn.
#[derive(Debug, Clone, PartialEq)]
pub struct Turn {
    /// The conversation it was asked in. A copy shares the turns it was copied with, so this may be another one.
    pub conversation: ConversationId,
    /// What was asked.
    pub asked: NewTurn,
    /// How it stands.
    pub state: TurnState,
    /// What was answered; none while its run goes on.
    pub answer: Option<String>,
    /// What its tools found.
    pub findings: Value,
    /// Whether its run held text that people outside wrote.
    pub outside_text: bool,
    /// What it offered the person to act on, by name.
    pub offered: Vec<String>,
    /// What the person said was wrong with the answer, empty when they only marked it; none when they did not.
    pub flag: Option<String>,
    /// When it was asked, in milliseconds since 1970.
    pub asked_at_ms: u64,
}

/// What was said up to a turn, in short.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Summary {
    /// The words.
    pub text: String,
    /// The last turn it covers. A summary holds only for a way of the conversation that goes through this turn.
    pub through: RunId,
}

/// A stored conversation, without its turns.
#[derive(Debug, Clone, PartialEq)]
pub struct Conversation {
    /// Which one.
    pub id: ConversationId,
    /// Its title.
    pub title: String,
    /// What it was started over, if anything.
    pub subject: Option<Subject>,
    /// Kept at the top of the list.
    pub pinned: bool,
    /// Put away, though not deleted.
    pub archived: bool,
    /// Deleted, and not yet gone for good.
    pub deleted: bool,
    /// Nothing that waits in it starts until the person goes on with it.
    pub paused: bool,
    /// What the person took out of what the model is given, by name.
    pub left_out: Vec<String>,
    /// The older turns in short.
    pub summary: Option<Summary>,
    /// The turn it now ends at.
    pub last: Option<RunId>,
    /// When something was last asked or answered in it, in milliseconds since 1970.
    pub updated_at_ms: u64,
}

/// What to change about a conversation; what is left out stays as it is.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ConversationChange {
    /// Its title.
    pub title: Option<String>,
    /// Whether it is kept at the top.
    pub pinned: Option<bool>,
    /// Whether it is put away.
    pub archived: Option<bool>,
    /// Whether it is deleted.
    pub deleted: Option<bool>,
    /// Whether it is paused.
    pub paused: Option<bool>,
    /// What is taken out of what the model is given; the whole list.
    pub left_out: Option<Vec<String>>,
    /// The turn it ends at, which must be one it holds.
    pub last: Option<RunId>,
}

/// Which conversations a list shows. A deleted one is only on the last.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Shelf {
    /// Those in use.
    #[default]
    Current,
    /// Those put away.
    Archived,
    /// Those deleted.
    Deleted,
}

/// Which conversations to list; what is left out does not narrow the list.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ConversationFilter {
    /// Where to look.
    pub shelf: Shelf,
    /// Only those with these words, as typed but for capitals, in the title, a question or an answer.
    pub text: Option<String>,
    /// Only these.
    pub only: Option<Vec<ConversationId>>,
    /// Only those about something.
    pub about: Option<About>,
    /// Only those with a turn like this. The words of `text` must then be in that same turn, or in the title.
    pub turn: TurnFilter,
    /// At most this many.
    pub limit: Option<u32>,
}

/// What a conversation is about: started over one of the subjects, or holding a turn the host knows had to do with them.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct About {
    /// Started over any of these.
    pub subjects: Vec<Subject>,
    /// Or holding any of these turns.
    pub runs: Vec<RunId>,
}

/// What one turn must be, all of it at once; what is left out does not narrow.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct TurnFilter {
    /// Its answer was marked wrong.
    pub marked_wrong: bool,
    /// Asked at this time or later, in milliseconds since 1970.
    pub asked_from_ms: Option<u64>,
    /// Asked before this time.
    pub asked_before_ms: Option<u64>,
    /// It has every one of these.
    pub marks: Vec<TurnMark>,
}

impl TurnFilter {
    /// Whether it narrows nothing.
    pub fn is_empty(&self) -> bool {
        *self == Self::default()
    }
}

/// One thing a turn can have, known in either of two ways.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct TurnMark {
    /// It is one of these, as the host found out from what it keeps beside the turns.
    pub runs: Vec<RunId>,
    /// Or its answer matches this regular expression, written in what Rust and Postgres read alike: no look-around.
    pub answer: Option<String>,
}

/// A conversation as a list shows it.
#[derive(Debug, Clone, PartialEq)]
pub struct Listed {
    /// The conversation.
    pub conversation: Conversation,
    /// How many turns it holds.
    pub turns: u32,
    /// How its newest turn stands; none while it has no turn.
    pub newest: Option<TurnState>,
    /// The start of its newest answer, or question when that has none, on one line.
    pub preview: String,
    /// The words around the match in a turn, on one line; none when only the title matched, or nothing was looked for. A turn on
    /// the way the conversation now goes comes before one on another way, then the newest.
    pub hit: Option<String>,
    /// The turn `hit` is from.
    pub hit_run: Option<RunId>,
}

/// What to set aside from a conversation, to be deleted for good later or put back.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Clearing {
    /// Its summary.
    pub summary: bool,
    /// The logs of its runs. The store only remembers which runs these are.
    pub logs: bool,
    /// Delete the conversation with its turns.
    pub conversation: bool,
    /// What the host set aside elsewhere with this clearing, so taking it back can name it.
    pub elsewhere: Vec<Uuid>,
}

/// A clearing whose time to be taken back is over.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DueClearing {
    /// Which one.
    pub id: Uuid,
    /// The runs whose logs are to go.
    pub runs: Vec<RunId>,
}

/// Where conversations are kept.
pub trait ConversationStore: Send + Sync {
    /// Starts an empty conversation.
    fn open<'a>(&'a self, title: &'a str) -> BoxFuture<'a, Result<ConversationId, StoreFailed>>;

    /// Starts a conversation that goes on from the turn `last` of `original`, with its subject, summary and what was left out
    /// of it. The two share the turns so far. `None` when `original` does not hold `last`, or is deleted.
    fn copy<'a>(
        &'a self,
        original: ConversationId,
        last: RunId,
        title: &'a str,
    ) -> BoxFuture<'a, Result<Option<ConversationId>, StoreFailed>>;

    /// One conversation, deleted or not.
    fn get(&self, id: ConversationId) -> BoxFuture<'_, Result<Option<Conversation>, StoreFailed>>;

    /// The conversations `filter` lets through: pinned ones first, then the one last used first.
    fn list<'a>(
        &'a self,
        filter: &'a ConversationFilter,
    ) -> BoxFuture<'a, Result<Vec<Listed>, StoreFailed>>;

    /// Changes a conversation. False, changing nothing, when there is none, or it does not hold the turn it should end at.
    fn change(
        &self,
        id: ConversationId,
        change: ConversationChange,
    ) -> BoxFuture<'_, Result<bool, StoreFailed>>;

    /// Notes what a conversation is about. The first subject stays.
    fn set_subject(
        &self,
        id: ConversationId,
        subject: Subject,
    ) -> BoxFuture<'_, Result<(), StoreFailed>>;

    /// Removes a conversation that was opened for a question that never started. Nothing happens to one that holds a turn or
    /// has a message waiting.
    fn remove_empty(&self, id: ConversationId) -> BoxFuture<'_, Result<(), StoreFailed>>;

    /// Removes for good the conversations deleted before this time, with their turns, and says how many. A turn that a copy
    /// still goes on from is handed to the copy.
    fn remove_deleted(&self, before_ms: u64) -> BoxFuture<'_, Result<u64, StoreFailed>>;

    /// Adds a turn and makes it the one the conversation ends at. Turns that already follow the same one stay.
    fn begin(&self, id: ConversationId, turn: NewTurn) -> BoxFuture<'_, Result<(), StoreFailed>>;

    /// Records how the turn of `run` ended.
    fn end(&self, run: RunId, end: TurnEnd) -> BoxFuture<'_, Result<(), StoreFailed>>;

    /// Takes back a turn whose run never started; the conversation ends at `back_to` again. Nothing happens to a turn that
    /// ended.
    fn withdraw(
        &self,
        run: RunId,
        back_to: Option<RunId>,
    ) -> BoxFuture<'_, Result<(), StoreFailed>>;

    /// Closes as stopped every running turn but those in `keep`, and says how many. Nobody knows what their runs read, so they
    /// count as holding outside text.
    fn stop_running<'a>(&'a self, keep: &'a [RunId]) -> BoxFuture<'a, Result<u64, StoreFailed>>;

    /// The turns these runs answer, in any order. A run that answers none is left out.
    fn by_run<'a>(&'a self, runs: &'a [RunId]) -> BoxFuture<'a, Result<Vec<Turn>, StoreFailed>>;

    /// The newest `most` turns that finished and were asked after this time, in whichever conversation, the oldest first.
    fn finished_after(
        &self,
        after_ms: u64,
        most: usize,
    ) -> BoxFuture<'_, Result<Vec<Turn>, StoreFailed>>;

    /// Every turn a conversation holds, whichever way it went, the oldest first: its own and those it was copied with.
    fn turns(&self, id: ConversationId) -> BoxFuture<'_, Result<Vec<Turn>, StoreFailed>>;

    /// Marks the answer of `run` wrong with the person's words, or takes the mark back. False when no turn is `run`'s.
    fn flag<'a>(
        &'a self,
        run: RunId,
        note: Option<&'a str>,
    ) -> BoxFuture<'a, Result<bool, StoreFailed>>;

    /// Replaces the summary that ends at `over` (none: there was no summary). False, changing nothing, when another one was
    /// written in the meantime.
    fn summarize(
        &self,
        id: ConversationId,
        over: Option<RunId>,
        summary: Summary,
    ) -> BoxFuture<'_, Result<bool, StoreFailed>>;

    /// Sets parts of a conversation aside. False when there is none, or it is deleted already.
    fn clear(
        &self,
        id: ConversationId,
        clearing: Clearing,
    ) -> BoxFuture<'_, Result<bool, StoreFailed>>;

    /// What the clearings of a conversation set aside elsewhere. A host that takes them back puts these back first: until
    /// [`undo_clearings`](Self::undo_clearings) forgets them, it can always try again.
    fn set_aside_elsewhere(
        &self,
        id: ConversationId,
    ) -> BoxFuture<'_, Result<Vec<Uuid>, StoreFailed>>;

    /// Takes back every clearing of a conversation: its summary returns unless a new one was written since. Whether the
    /// conversation is deleted is not changed.
    fn undo_clearings(&self, id: ConversationId) -> BoxFuture<'_, Result<(), StoreFailed>>;

    /// The clearings made before this time.
    fn due_clearings(&self, before_ms: u64)
    -> BoxFuture<'_, Result<Vec<DueClearing>, StoreFailed>>;

    /// Forgets clearings that were carried out; what they set aside is gone.
    fn forget_clearings<'a>(&'a self, ids: &'a [Uuid]) -> BoxFuture<'a, Result<(), StoreFailed>>;
}

/// A turn that answers a search.
#[derive(Debug, Clone, PartialEq)]
pub struct FoundTurn {
    /// The conversation it was asked in.
    pub conversation: ConversationId,
    /// That conversation's title.
    pub title: String,
    /// The turn.
    pub run: RunId,
    /// The question, or the part around the match, with the matching words marked as `[word]`.
    pub question: String,
    /// The same of the answer.
    pub answer: String,
    /// Whether these words may repeat text that people outside wrote.
    pub outside_text: bool,
    /// When it was asked, in milliseconds since 1970.
    pub asked_at_ms: u64,
}

/// The words of a search.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Wanted<'a> {
    /// What was typed.
    pub words: &'a str,
    /// Whether to take a "quoted phrase" and a -word at their word. Otherwise a turn with any of the words will do.
    pub exact: bool,
}

/// Looks through past turns. Only finished turns of conversations that are not deleted are found: half an answer would read as
/// something the assistant said.
pub trait TurnSearch: Send + Sync {
    /// At most `most` turns holding the words, best first: those that hold all of them come before those that hold some.
    fn by_words<'a>(
        &'a self,
        wanted: Wanted<'a>,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<RunId>, StoreFailed>>;

    /// At most `most` turns at least `least` alike `meaning` (cosine), the nearest first, among those `model` turned into a
    /// vector.
    fn by_meaning<'a>(
        &'a self,
        meaning: Vec<f32>,
        model: &'a str,
        least: f64,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<RunId>, StoreFailed>>;

    /// The turns of `runs`, in that order, with the words marked. One without any of the words shows how it begins.
    fn found<'a>(
        &'a self,
        runs: &'a [RunId],
        wanted: Wanted<'a>,
    ) -> BoxFuture<'a, Result<Vec<FoundTurn>, StoreFailed>>;

    /// At most `most` turns that can be searched but have no vector of `model`, the newest first.
    fn without_meaning<'a>(
        &'a self,
        model: &'a str,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<Turn>, StoreFailed>>;

    /// Keeps the vector `model` made of a turn, in place of an older one. False when the turn is gone.
    fn keep_meaning<'a>(
        &'a self,
        run: RunId,
        model: &'a str,
        meaning: Vec<f32>,
    ) -> BoxFuture<'a, Result<bool, StoreFailed>>;
}

/// The turns that lead to `last`, itself included, in the order they were asked. `turns` is what a conversation holds, oldest
/// first; nothing when `last` is not among them.
pub fn way_to(turns: &[Turn], last: Option<RunId>) -> Vec<&Turn> {
    let mut way = Vec::new();
    let mut next = last;
    // A turn follows an older one, so one pass from the newest finds them all.
    for turn in turns.iter().rev() {
        if Some(turn.asked.run) == next {
            way.push(turn);
            next = turn.asked.after;
        }
    }
    way.reverse();
    way
}

/// The turns asked at the same point as `run`, the oldest first, that one among them: more than one when the person went another
/// way there. Nothing when `run` is not among `turns`.
pub fn versions(turns: &[Turn], run: RunId) -> Vec<RunId> {
    let Some(here) = turns.iter().find(|turn| turn.asked.run == run) else {
        return Vec::new();
    };
    turns
        .iter()
        .filter(|turn| turn.asked.after == here.asked.after)
        .map(|turn| turn.asked.run)
        .collect()
}

/// The newest turn that came after `run`, or `run` itself: where a conversation ends that goes through it. `None` when it is not
/// among `turns`.
pub fn newest_after(turns: &[Turn], run: RunId) -> Option<RunId> {
    let mut below: Vec<RunId> = Vec::new();
    for turn in turns {
        let follows = turn.asked.after.is_some_and(|after| below.contains(&after));
        if turn.asked.run == run || follows {
            below.push(turn.asked.run);
        }
    }
    below.last().copied()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(n: u128) -> RunId {
        RunId(Uuid::from_u128(n))
    }

    fn turn(n: u128, after: Option<u128>) -> Turn {
        Turn {
            conversation: ConversationId(Uuid::nil()),
            asked: NewTurn {
                run: run(n),
                after: after.map(run),
                question: format!("question {n}"),
                replies_to: None,
                given: Value::Null,
            },
            state: TurnState::Finished,
            answer: None,
            findings: Value::Null,
            outside_text: false,
            offered: Vec::new(),
            flag: None,
            asked_at_ms: 0,
        }
    }

    /// 1 is followed by 2 and then, another way, by 4; 3 follows 2 and 5 follows 4.
    fn forked() -> Vec<Turn> {
        vec![
            turn(1, None),
            turn(2, Some(1)),
            turn(3, Some(2)),
            turn(4, Some(1)),
            turn(5, Some(4)),
        ]
    }

    #[test]
    fn a_way_holds_only_the_turns_that_lead_to_its_end() {
        let turns = forked();
        let way = |last| -> Vec<RunId> {
            let found = way_to(&turns, last);
            found.iter().map(|turn| turn.asked.run).collect()
        };
        assert_eq!(way(Some(run(3))), [run(1), run(2), run(3)]);
        assert_eq!(way(Some(run(5))), [run(1), run(4), run(5)]);
        assert!(way(Some(run(9))).is_empty());
        assert!(way(None).is_empty());
    }

    #[test]
    fn versions_are_the_turns_asked_at_the_same_point() {
        let turns = forked();
        assert_eq!(versions(&turns, run(4)), [run(2), run(4)]);
        assert_eq!(versions(&turns, run(3)), [run(3)]);
        assert!(versions(&turns, run(9)).is_empty());
    }

    #[test]
    fn a_way_goes_on_to_its_newest_turn_and_no_other_ways() {
        let turns = forked();
        assert_eq!(newest_after(&turns, run(2)), Some(run(3)));
        assert_eq!(newest_after(&turns, run(1)), Some(run(5)));
        assert_eq!(newest_after(&turns, run(5)), Some(run(5)));
        assert_eq!(newest_after(&turns, run(9)), None);
    }
}
