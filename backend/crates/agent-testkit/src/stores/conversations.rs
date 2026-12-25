use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard};

use agent_core::RunId;
use agent_core::retrieval::stems;
use agent_ports::stores::{
    Clearing, Conversation, ConversationChange, ConversationFilter, ConversationId,
    ConversationStore, DueClearing, FoundTurn, Listed, NewTurn, Shelf, StoreFailed, Subject,
    Summary, Turn, TurnEnd, TurnFilter, TurnSearch, TurnState, Wanted, way_to,
};
use agent_ports::{BoxFuture, Clock};
use regex::Regex;
use serde_json::Value;
use uuid::Uuid;

use super::pages::likeness;

/// How much of an answer the list shows.
const PREVIEW_CHARS: usize = 200;
/// How much of a turn the list shows before a match.
const BEFORE_HIT_CHARS: usize = 50;

/// Conversations in memory (see [`crate::conformance::conversation_store_conformance`]). A search matches words
/// by a rough English stem.
pub struct InMemoryConversations {
    clock: Arc<dyn Clock>,
    kept: Mutex<Kept>,
}

#[derive(Default)]
struct Kept {
    /// The one last used is last.
    conversations: Vec<Shelved>,
    /// Oldest first.
    turns: Vec<Turn>,
    clearings: Vec<SetAside>,
    /// By run: the model that made the vector, and the vector.
    meanings: HashMap<RunId, (String, Vec<f32>)>,
    /// How many ids were given out.
    named: u128,
}

struct Shelved {
    conversation: Conversation,
    deleted_at_ms: u64,
}

struct SetAside {
    id: Uuid,
    conversation: ConversationId,
    summary: Option<Summary>,
    runs: Vec<RunId>,
    elsewhere: Vec<Uuid>,
    at_ms: u64,
}

impl InMemoryConversations {
    /// An empty store that takes the time from `clock`, which must count from 1970 for the times to mean anything.
    pub fn new(clock: Arc<dyn Clock>) -> Self {
        Self {
            clock,
            kept: Mutex::default(),
        }
    }

    fn kept(&self) -> Result<MutexGuard<'_, Kept>, StoreFailed> {
        self.kept
            .lock()
            .map_err(|_| StoreFailed("lock poisoned".to_owned()))
    }
}

impl Kept {
    fn new_id(&mut self) -> Uuid {
        self.named += 1;
        Uuid::from_u128(self.named)
    }

    fn shelved(&mut self, id: ConversationId) -> Option<&mut Shelved> {
        self.conversations
            .iter_mut()
            .find(|shelved| shelved.conversation.id == id)
    }

    fn conversation(&self, id: ConversationId) -> Option<&Conversation> {
        self.conversations
            .iter()
            .map(|shelved| &shelved.conversation)
            .find(|conversation| conversation.id == id)
    }

    fn turn(&mut self, run: RunId) -> Option<&mut Turn> {
        self.turns.iter_mut().find(|turn| turn.asked.run == run)
    }

    /// Notes that a conversation was used just now.
    fn used(&mut self, id: ConversationId, now: u64) {
        let place = self
            .conversations
            .iter()
            .position(|shelved| shelved.conversation.id == id);
        if let Some(place) = place {
            let mut shelved = self.conversations.remove(place);
            shelved.conversation.updated_at_ms = now;
            self.conversations.push(shelved);
        }
    }

    /// Every turn a conversation holds: its own and the ones that lead to them or to where it ends.
    fn held(&self, id: ConversationId) -> Vec<&Turn> {
        let last = self
            .conversation(id)
            .and_then(|conversation| conversation.last);
        let mut wanted: Vec<RunId> = last.into_iter().collect();
        let mut held = Vec::new();
        for turn in self.turns.iter().rev() {
            if turn.conversation == id || wanted.contains(&turn.asked.run) {
                wanted.extend(turn.asked.after);
                held.push(turn);
            }
        }
        held.reverse();
        held
    }

    fn holds(&self, id: ConversationId, run: RunId) -> bool {
        self.held(id).iter().any(|turn| turn.asked.run == run)
    }

    /// The turn a conversation is found by, with the words that show it.
    fn hit(
        &self,
        conversation: &Conversation,
        text: Option<&str>,
        wanted: &TurnFilter,
    ) -> Option<(RunId, String)> {
        if text.is_none() && wanted.is_empty() {
            return None;
        }
        let titled = !wanted.is_empty() && text.is_some_and(|text| in_title(conversation, text));
        let shown_way: Vec<RunId> = way_to(&self.turns, conversation.last)
            .iter()
            .map(|turn| turn.asked.run)
            .collect();
        let mut found: Vec<&Turn> = self
            .turns
            .iter()
            .rev()
            .filter(|turn| turn.conversation == conversation.id && fits(turn, wanted))
            .filter(|turn| titled || text.is_none_or(|text| around(turn, text).is_some()))
            .collect();
        found.sort_by_key(|turn| !shown_way.contains(&turn.asked.run));
        found.first().map(|turn| {
            let words = text.and_then(|text| around(turn, text));
            let words = words.unwrap_or_else(|| one_line(shown(turn), 0));
            (turn.asked.run, words)
        })
    }

    fn listed(&self, conversation: &Conversation, filter: &ConversationFilter) -> Listed {
        let hit = self.hit(conversation, filter.text.as_deref(), &filter.turn);
        let newest = self
            .turns
            .iter()
            .rev()
            .find(|turn| turn.conversation == conversation.id);
        let previewed = newest.or_else(|| {
            self.turns
                .iter()
                .find(|turn| Some(turn.asked.run) == conversation.last)
        });
        Listed {
            turns: u32::try_from(self.held(conversation.id).len()).unwrap_or(u32::MAX),
            newest: newest.map(|turn| turn.state),
            preview: previewed.map_or_else(String::new, |turn| one_line(shown(turn), 0)),
            hit_run: hit.as_ref().map(|(run, _)| *run),
            hit: hit.map(|(_, words)| words),
            conversation: conversation.clone(),
        }
    }

    /// The turns a search may find, the newest first.
    fn searchable(&self) -> impl Iterator<Item = &Turn> {
        self.turns.iter().rev().filter(|turn| {
            turn.state == TurnState::Finished
                && self
                    .conversation(turn.conversation)
                    .is_some_and(|conversation| !conversation.deleted)
        })
    }
}

fn in_title(conversation: &Conversation, text: &str) -> bool {
    let title = conversation.title.to_lowercase();
    title.contains(&text.to_lowercase())
}

/// The words around `text` in a turn, in its answer first.
fn around(turn: &Turn, text: &str) -> Option<String> {
    [turn.answer.as_deref(), Some(turn.asked.question.as_str())]
        .into_iter()
        .flatten()
        .find_map(|said| {
            let at = said.to_lowercase().find(&text.to_lowercase())?;
            let before = said.get(..at).map_or(0, |before| before.chars().count());
            Some(one_line(said, before.saturating_sub(BEFORE_HIT_CHARS)))
        })
}

fn fits(turn: &Turn, wanted: &TurnFilter) -> bool {
    (!wanted.marked_wrong || turn.flag.is_some())
        && wanted
            .asked_from_ms
            .is_none_or(|from| turn.asked_at_ms >= from)
        && wanted
            .asked_before_ms
            .is_none_or(|before| turn.asked_at_ms < before)
        && wanted.marks.iter().all(|mark| {
            let written = || {
                let pattern = Regex::new(mark.answer.as_deref()?).ok()?;
                Some(pattern.is_match(turn.answer.as_deref()?))
            };
            mark.runs.contains(&turn.asked.run) || written() == Some(true)
        })
}

/// The answer of a turn, or its question while it has none.
fn shown(turn: &Turn) -> &str {
    match turn.answer.as_deref() {
        Some(answer) if !answer.is_empty() => answer,
        _ => &turn.asked.question,
    }
}

/// The start of `text` from the character `from`, on one line.
fn one_line(text: &str, from: usize) -> String {
    let part: String = text.chars().skip(from).take(PREVIEW_CHARS).collect();
    part.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn on(shelf: Shelf, conversation: &Conversation) -> bool {
    match shelf {
        Shelf::Current => !conversation.deleted && !conversation.archived,
        Shelf::Archived => !conversation.deleted && conversation.archived,
        Shelf::Deleted => conversation.deleted,
    }
}

/// A search taken apart: what must be there, and what must not.
struct Terms {
    wanted: Vec<String>,
    unwanted: Vec<String>,
    exact: bool,
}

impl Terms {
    fn of(wanted: Wanted<'_>) -> Self {
        let mut terms = Self {
            wanted: Vec::new(),
            unwanted: Vec::new(),
            exact: wanted.exact,
        };
        for (place, part) in wanted.words.split('"').enumerate() {
            if wanted.exact && place % 2 == 1 {
                terms.wanted.push(stems(part).join(" "));
                continue;
            }
            for word in part.split_whitespace() {
                let list = if wanted.exact && word.starts_with('-') {
                    &mut terms.unwanted
                } else {
                    &mut terms.wanted
                };
                list.extend(stems(word));
            }
        }
        terms.wanted.retain(|term| !term.is_empty());
        terms
    }

    /// How many of the wanted terms a turn has; none when it is no match.
    fn matched(&self, turn: &Turn) -> Option<usize> {
        let answer = turn.answer.as_deref().unwrap_or_default();
        let said = format!(
            " {} ",
            stems(&format!("{} {answer}", turn.asked.question)).join(" ")
        );
        let has = |term: &&String| said.contains(&format!(" {term} "));
        let matched = self.wanted.iter().filter(has).count();
        let enough = matched > 0 && (!self.exact || matched == self.wanted.len());
        (enough && !self.unwanted.iter().any(|term| has(&term))).then_some(matched)
    }

    /// `text` with the words of the search marked.
    fn marked(&self, text: &str) -> String {
        let wanted: Vec<&str> = self
            .wanted
            .iter()
            .flat_map(|term| term.split(' '))
            .collect();
        text.split_whitespace()
            .map(|word| {
                let bare = word.trim_matches(|c: char| !c.is_alphanumeric());
                if stems(bare)
                    .iter()
                    .any(|stem| wanted.contains(&stem.as_str()))
                {
                    word.replacen(bare, &format!("[{bare}]"), 1)
                } else {
                    word.to_owned()
                }
            })
            .collect::<Vec<_>>()
            .join(" ")
    }
}

impl ConversationStore for InMemoryConversations {
    fn open<'a>(&'a self, title: &'a str) -> BoxFuture<'a, Result<ConversationId, StoreFailed>> {
        Box::pin(async move {
            let now = self.clock.now_ms();
            let mut kept = self.kept()?;
            let id = ConversationId(kept.new_id());
            kept.conversations.push(Shelved {
                conversation: Conversation {
                    id,
                    title: title.to_owned(),
                    subject: None,
                    pinned: false,
                    archived: false,
                    deleted: false,
                    paused: false,
                    left_out: Vec::new(),
                    summary: None,
                    last: None,
                    updated_at_ms: now,
                },
                deleted_at_ms: 0,
            });
            Ok(id)
        })
    }

    fn copy<'a>(
        &'a self,
        original: ConversationId,
        last: RunId,
        title: &'a str,
    ) -> BoxFuture<'a, Result<Option<ConversationId>, StoreFailed>> {
        Box::pin(async move {
            let now = self.clock.now_ms();
            let mut kept = self.kept()?;
            let Some(from) = kept
                .conversation(original)
                .filter(|from| !from.deleted && kept.holds(original, last))
                .cloned()
            else {
                return Ok(None);
            };
            let id = ConversationId(kept.new_id());
            kept.conversations.push(Shelved {
                conversation: Conversation {
                    id,
                    title: title.to_owned(),
                    pinned: false,
                    archived: false,
                    paused: false,
                    last: Some(last),
                    updated_at_ms: now,
                    ..from
                },
                deleted_at_ms: 0,
            });
            Ok(Some(id))
        })
    }

    fn get(&self, id: ConversationId) -> BoxFuture<'_, Result<Option<Conversation>, StoreFailed>> {
        Box::pin(async move { Ok(self.kept()?.conversation(id).cloned()) })
    }

    fn list<'a>(
        &'a self,
        filter: &'a ConversationFilter,
    ) -> BoxFuture<'a, Result<Vec<Listed>, StoreFailed>> {
        Box::pin(async move {
            let kept = self.kept()?;
            let text = filter.text.as_deref();
            let mut found: Vec<Listed> = kept
                .conversations
                .iter()
                .rev()
                .map(|shelved| &shelved.conversation)
                .filter(|conversation| on(filter.shelf, conversation))
                .filter(|conversation| {
                    filter
                        .only
                        .as_ref()
                        .is_none_or(|only| only.contains(&conversation.id))
                })
                .filter(|conversation| {
                    filter.about.as_ref().is_none_or(|about| {
                        let holds = |turn: &Turn| {
                            turn.conversation == conversation.id
                                && about.runs.contains(&turn.asked.run)
                        };
                        let subject = conversation.subject.as_ref();
                        subject.is_some_and(|subject| about.subjects.contains(subject))
                            || kept.turns.iter().any(holds)
                    })
                })
                .map(|conversation| kept.listed(conversation, filter))
                .filter(|listed| {
                    listed.hit.is_some()
                        || (filter.turn.is_empty()
                            && text.is_none_or(|text| in_title(&listed.conversation, text)))
                })
                .collect();
            found.sort_by_key(|listed| !listed.conversation.pinned);
            found.truncate(filter.limit.map_or(usize::MAX, |limit| limit as usize));
            Ok(found)
        })
    }

    fn change(
        &self,
        id: ConversationId,
        change: ConversationChange,
    ) -> BoxFuture<'_, Result<bool, StoreFailed>> {
        Box::pin(async move {
            let now = self.clock.now_ms();
            let mut kept = self.kept()?;
            if change.last.is_some_and(|last| !kept.holds(id, last)) {
                return Ok(false);
            }
            let Some(shelved) = kept.shelved(id) else {
                return Ok(false);
            };
            if change.deleted == Some(true) && !shelved.conversation.deleted {
                shelved.deleted_at_ms = now;
            }
            let conversation = &mut shelved.conversation;
            fn set<T>(place: &mut T, value: Option<T>) {
                if let Some(value) = value {
                    *place = value;
                }
            }
            set(&mut conversation.title, change.title);
            set(&mut conversation.pinned, change.pinned);
            set(&mut conversation.archived, change.archived);
            set(&mut conversation.deleted, change.deleted);
            set(&mut conversation.paused, change.paused);
            set(&mut conversation.left_out, change.left_out);
            conversation.last = change.last.or(conversation.last);
            Ok(true)
        })
    }

    fn set_subject(
        &self,
        id: ConversationId,
        subject: Subject,
    ) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            if let Some(shelved) = self.kept()?.shelved(id) {
                shelved.conversation.subject.get_or_insert(subject);
            }
            Ok(())
        })
    }

    fn remove_empty(&self, id: ConversationId) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            let mut kept = self.kept()?;
            if kept.held(id).is_empty() {
                kept.conversations
                    .retain(|shelved| shelved.conversation.id != id);
            }
            Ok(())
        })
    }

    fn remove_deleted(&self, before_ms: u64) -> BoxFuture<'_, Result<u64, StoreFailed>> {
        Box::pin(async move {
            let mut kept = self.kept()?;
            let (gone, staying): (Vec<Shelved>, Vec<Shelved>) =
                std::mem::take(&mut kept.conversations)
                    .into_iter()
                    .partition(|shelved| {
                        shelved.conversation.deleted && shelved.deleted_at_ms < before_ms
                    });
            kept.conversations = staying;
            let gone: Vec<ConversationId> =
                gone.iter().map(|shelved| shelved.conversation.id).collect();
            let copies: Vec<(ConversationId, Vec<RunId>)> = kept
                .conversations
                .iter()
                .map(|shelved| &shelved.conversation)
                .map(|copy| {
                    let way = way_to(&kept.turns, copy.last);
                    (copy.id, way.iter().map(|turn| turn.asked.run).collect())
                })
                .collect();
            for turn in &mut kept.turns {
                if gone.contains(&turn.conversation)
                    && let Some((heir, _)) = copies
                        .iter()
                        .find(|(_, shared)| shared.contains(&turn.asked.run))
                {
                    turn.conversation = *heir;
                }
            }
            kept.turns.retain(|turn| !gone.contains(&turn.conversation));
            kept.clearings
                .retain(|clearing| !gone.contains(&clearing.conversation));
            let left: Vec<RunId> = kept.turns.iter().map(|turn| turn.asked.run).collect();
            kept.meanings.retain(|run, _| left.contains(run));
            Ok(gone.len() as u64)
        })
    }

    fn begin(&self, id: ConversationId, turn: NewTurn) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            let now = self.clock.now_ms();
            let mut kept = self.kept()?;
            let run = turn.run;
            let Some(shelved) = kept.shelved(id) else {
                return Err(StoreFailed(format!("there is no conversation {id}")));
            };
            shelved.conversation.last = Some(run);
            kept.used(id, now);
            kept.turns.push(Turn {
                conversation: id,
                asked: turn,
                state: TurnState::Running,
                answer: None,
                findings: Value::Array(Vec::new()),
                outside_text: false,
                offered: Vec::new(),
                flag: None,
                asked_at_ms: now,
            });
            Ok(())
        })
    }

    fn end(&self, run: RunId, end: TurnEnd) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            let now = self.clock.now_ms();
            let mut kept = self.kept()?;
            let Some(turn) = kept.turn(run) else {
                return Ok(());
            };
            turn.state = end.state;
            turn.answer = Some(end.answer);
            turn.findings = end.findings;
            turn.outside_text = end.outside_text;
            turn.offered = end.offered;
            let conversation = turn.conversation;
            kept.used(conversation, now);
            Ok(())
        })
    }

    fn withdraw(
        &self,
        run: RunId,
        back_to: Option<RunId>,
    ) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            let mut kept = self.kept()?;
            if kept
                .turn(run)
                .is_none_or(|turn| turn.state != TurnState::Running)
            {
                return Ok(());
            }
            kept.turns.retain(|turn| turn.asked.run != run);
            for shelved in &mut kept.conversations {
                if shelved.conversation.last == Some(run) {
                    shelved.conversation.last = back_to;
                }
            }
            Ok(())
        })
    }

    fn stop_running<'a>(&'a self, keep: &'a [RunId]) -> BoxFuture<'a, Result<u64, StoreFailed>> {
        Box::pin(async move {
            let mut stopped = 0;
            for turn in &mut self.kept()?.turns {
                if turn.state == TurnState::Running && !keep.contains(&turn.asked.run) {
                    turn.state = TurnState::Stopped;
                    turn.outside_text = true;
                    stopped += 1;
                }
            }
            Ok(stopped)
        })
    }

    fn by_run<'a>(&'a self, runs: &'a [RunId]) -> BoxFuture<'a, Result<Vec<Turn>, StoreFailed>> {
        Box::pin(async move {
            let kept = self.kept()?;
            let named = |turn: &&Turn| runs.contains(&turn.asked.run);
            Ok(kept.turns.iter().filter(named).cloned().collect())
        })
    }

    fn finished_after(
        &self,
        after_ms: u64,
        most: usize,
    ) -> BoxFuture<'_, Result<Vec<Turn>, StoreFailed>> {
        Box::pin(async move {
            let kept = self.kept()?;
            let mut found: Vec<&Turn> = kept
                .turns
                .iter()
                .filter(|turn| turn.state == TurnState::Finished && turn.asked_at_ms > after_ms)
                .collect();
            found.sort_by_key(|turn| turn.asked_at_ms);
            let older = found.len().saturating_sub(most);
            Ok(found.split_off(older).into_iter().cloned().collect())
        })
    }

    fn turns(&self, id: ConversationId) -> BoxFuture<'_, Result<Vec<Turn>, StoreFailed>> {
        Box::pin(async move { Ok(self.kept()?.held(id).into_iter().cloned().collect()) })
    }

    fn flag<'a>(
        &'a self,
        run: RunId,
        note: Option<&'a str>,
    ) -> BoxFuture<'a, Result<bool, StoreFailed>> {
        Box::pin(async move {
            let mut kept = self.kept()?;
            let Some(turn) = kept.turn(run) else {
                return Ok(false);
            };
            turn.flag = note.map(str::to_owned);
            Ok(true)
        })
    }

    fn summarize(
        &self,
        id: ConversationId,
        over: Option<RunId>,
        summary: Summary,
    ) -> BoxFuture<'_, Result<bool, StoreFailed>> {
        Box::pin(async move {
            let mut kept = self.kept()?;
            let Some(shelved) = kept.shelved(id) else {
                return Ok(false);
            };
            let stored = &mut shelved.conversation.summary;
            if stored.as_ref().map(|stored| stored.through) != over {
                return Ok(false);
            }
            *stored = Some(summary);
            Ok(true)
        })
    }

    fn clear(
        &self,
        id: ConversationId,
        clearing: Clearing,
    ) -> BoxFuture<'_, Result<bool, StoreFailed>> {
        Box::pin(async move {
            let now = self.clock.now_ms();
            let mut kept = self.kept()?;
            if kept.conversation(id).is_none_or(|found| found.deleted) {
                return Ok(false);
            }
            let runs = kept
                .turns
                .iter()
                .filter(|turn| clearing.logs && turn.conversation == id)
                .map(|turn| turn.asked.run)
                .collect();
            let named = kept.new_id();
            let Some(shelved) = kept.shelved(id) else {
                return Ok(false);
            };
            let summary = if clearing.summary {
                shelved.conversation.summary.take()
            } else {
                None
            };
            if clearing.conversation {
                shelved.conversation.deleted = true;
                shelved.deleted_at_ms = now;
            }
            kept.clearings.push(SetAside {
                id: named,
                conversation: id,
                summary,
                runs,
                elsewhere: clearing.elsewhere,
                at_ms: now,
            });
            Ok(true)
        })
    }

    fn set_aside_elsewhere(
        &self,
        id: ConversationId,
    ) -> BoxFuture<'_, Result<Vec<Uuid>, StoreFailed>> {
        Box::pin(async move {
            let kept = self.kept()?;
            let its = kept
                .clearings
                .iter()
                .filter(|clearing| clearing.conversation == id);
            Ok(its
                .flat_map(|clearing| clearing.elsewhere.clone())
                .collect())
        })
    }

    fn undo_clearings(&self, id: ConversationId) -> BoxFuture<'_, Result<(), StoreFailed>> {
        Box::pin(async move {
            let mut kept = self.kept()?;
            let (undone, others): (Vec<SetAside>, Vec<SetAside>) =
                std::mem::take(&mut kept.clearings)
                    .into_iter()
                    .partition(|clearing| clearing.conversation == id);
            kept.clearings = others;
            for clearing in undone {
                if let Some(shelved) = kept.shelved(id)
                    && shelved.conversation.summary.is_none()
                {
                    shelved.conversation.summary = clearing.summary;
                }
            }
            Ok(())
        })
    }

    fn due_clearings(
        &self,
        before_ms: u64,
    ) -> BoxFuture<'_, Result<Vec<DueClearing>, StoreFailed>> {
        Box::pin(async move {
            Ok(self
                .kept()?
                .clearings
                .iter()
                .filter(|clearing| clearing.at_ms < before_ms)
                .map(|clearing| DueClearing {
                    id: clearing.id,
                    runs: clearing.runs.clone(),
                })
                .collect())
        })
    }

    fn forget_clearings<'a>(&'a self, ids: &'a [Uuid]) -> BoxFuture<'a, Result<(), StoreFailed>> {
        Box::pin(async move {
            self.kept()?
                .clearings
                .retain(|clearing| !ids.contains(&clearing.id));
            Ok(())
        })
    }
}

impl TurnSearch for InMemoryConversations {
    fn by_words<'a>(
        &'a self,
        wanted: Wanted<'a>,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<RunId>, StoreFailed>> {
        Box::pin(async move {
            let terms = Terms::of(wanted);
            let kept = self.kept()?;
            let mut found: Vec<(usize, RunId)> = kept
                .searchable()
                .filter_map(|turn| Some((terms.matched(turn)?, turn.asked.run)))
                .collect();
            found.sort_by_key(|(matched, _)| std::cmp::Reverse(*matched));
            Ok(found.into_iter().take(most).map(|(_, run)| run).collect())
        })
    }

    fn by_meaning<'a>(
        &'a self,
        meaning: Vec<f32>,
        model: &'a str,
        least: f64,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<RunId>, StoreFailed>> {
        Box::pin(async move {
            let kept = self.kept()?;
            let mut near: Vec<(f64, RunId)> = kept
                .searchable()
                .filter_map(|turn| {
                    let (made_by, vector) = kept.meanings.get(&turn.asked.run)?;
                    let alike = f64::from(likeness(vector, &meaning));
                    (made_by == model && alike >= least).then_some((alike, turn.asked.run))
                })
                .collect();
            near.sort_by(|(a, _), (b, _)| b.total_cmp(a));
            Ok(near.into_iter().take(most).map(|(_, run)| run).collect())
        })
    }

    fn found<'a>(
        &'a self,
        runs: &'a [RunId],
        wanted: Wanted<'a>,
    ) -> BoxFuture<'a, Result<Vec<FoundTurn>, StoreFailed>> {
        Box::pin(async move {
            let terms = Terms::of(wanted);
            let kept = self.kept()?;
            Ok(runs
                .iter()
                .filter_map(|run| {
                    let turn = kept.turns.iter().find(|turn| turn.asked.run == *run)?;
                    Some(FoundTurn {
                        conversation: turn.conversation,
                        title: kept.conversation(turn.conversation)?.title.clone(),
                        run: *run,
                        question: terms.marked(&turn.asked.question),
                        answer: terms.marked(turn.answer.as_deref().unwrap_or_default()),
                        outside_text: turn.outside_text,
                        asked_at_ms: turn.asked_at_ms,
                    })
                })
                .collect())
        })
    }

    fn without_meaning<'a>(
        &'a self,
        model: &'a str,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<Turn>, StoreFailed>> {
        Box::pin(async move {
            let kept = self.kept()?;
            Ok(kept
                .searchable()
                .filter(|turn| {
                    kept.meanings
                        .get(&turn.asked.run)
                        .is_none_or(|(made_by, _)| made_by != model)
                })
                .take(most)
                .cloned()
                .collect())
        })
    }

    fn keep_meaning<'a>(
        &'a self,
        run: RunId,
        model: &'a str,
        meaning: Vec<f32>,
    ) -> BoxFuture<'a, Result<bool, StoreFailed>> {
        Box::pin(async move {
            let mut kept = self.kept()?;
            if kept.turn(run).is_none() {
                return Ok(false);
            }
            kept.meanings.insert(run, (model.to_owned(), meaning));
            Ok(true)
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{FakeClock, conformance};

    #[tokio::test]
    async fn conversations_in_memory_pass_the_conformance_suite() {
        let store = InMemoryConversations::new(Arc::new(FakeClock::new(1_000)));
        conformance::conversation_store_conformance(&store).await;
        conformance::turn_search_conformance(&store, &store, 3).await;
    }
}
