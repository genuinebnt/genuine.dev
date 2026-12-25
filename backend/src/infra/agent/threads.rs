//! The assistant's conversations (docs/AGENT-PLAN.md §41): create, continue, list, search, rename, pin and archive.
//! They are kept by the assistant's conversation store (`Stores::conversations`); what the owner sees beside them (files, changes,
//! proposals and messages that wait) is added here.

use std::collections::{BTreeMap, HashMap, HashSet};

use agent_core::RunId;
use agent_ports::stores::{
    Conversation, ConversationChange, ConversationFilter, ConversationId, Listed, NewTurn,
    ProposalFilter, RepliesTo, Shelf, Subject, Turn, TurnEnd, TurnState, newest_after, versions,
    way_to,
};
use serde::Serialize;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use super::answer_ratings::{self, Rating};
use super::findings::TookIn;
use super::given::Given;
use super::memory_scope::Scope;
use super::reply::Reply;
use super::stores::Stores;
use super::{files, thread_clear, waiting};
use crate::error::AppError;
use crate::infra::{ai, ai_job_votes};

/// A thread as the history list shows it.
#[derive(Debug, Serialize)]
pub struct ThreadRow {
    pub id: Uuid,
    pub title: String,
    pub pinned: bool,
    pub archived: bool,
    pub turns: i64,
    #[serde(with = "time::serde::rfc3339")]
    pub updated_at: OffsetDateTime,
    /// Where the list is shown with it: the start of the last answer (or question, when it has none yet), one line.
    pub preview: String,
    /// The words around the search match in the newest turn that has one; none when nothing was searched or only the title matched.
    pub hit: Option<String>,
    /// The turn `hit` is from, so it can be opened there.
    pub hit_run: Option<Uuid>,
    /// Whether the owner marked that turn's answer wrong.
    pub hit_wrong: bool,
    /// Whether they gave it a thumbs up.
    pub hit_liked: bool,
    /// What it was started over: `series` or `document` with its slug; none for one about the site.
    pub about_scope: Option<String>,
    pub about_ref: Option<String>,
    /// How its last turn stands; none while it has no turn.
    pub last_status: Option<TurnState>,
    /// Whether a change it proposed still waits for the owner.
    pub waiting: bool,
    /// Whether the owner paused it: what waits to be started in it holds until they go on.
    pub paused: bool,
    /// Whether a message of it waits to be started.
    pub in_line: bool,
}

/// How a conversation stands, as the list shows it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Standing {
    /// A run is working on it now.
    Running,
    /// It is held: by the owner's Pause, or until there is budget again.
    Paused,
    /// A message of it waits for its turn.
    Queued,
    /// Something in it waits for the owner's yes or no.
    NeedsYou,
    /// Its last answer is less than a day old.
    Done,
    /// Its last run ended without an answer.
    Failed,
    /// Nothing is going on.
    Idle,
}

/// What a live run of a conversation is doing.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Live {
    pub waiting: bool,
    pub held: bool,
}

/// How long an answer counts as just finished.
const FRESH: time::Duration = time::Duration::hours(24);

impl ThreadRow {
    /// How the conversation stands at `now`, given its live run if it has one.
    pub fn standing(&self, live: Option<Live>, now: OffsetDateTime) -> Standing {
        match live {
            Some(Live { waiting: true, .. }) => Standing::NeedsYou,
            // The owner's own Pause shows at once, though the run holds only at its next step.
            Some(Live { held, .. }) if held || self.paused => Standing::Paused,
            Some(_) => Standing::Running,
            None if self.waiting => Standing::NeedsYou,
            None if self.paused => Standing::Paused,
            None if self.in_line => Standing::Queued,
            None => match self.last_status {
                Some(TurnState::Failed) => Standing::Failed,
                Some(TurnState::Finished) if now - self.updated_at < FRESH => Standing::Done,
                _ => Standing::Idle,
            },
        }
    }

    /// What the conversation is about, when it was started over a post or a series.
    pub fn about(&self) -> Option<Scope> {
        Scope::from_stored(self.about_scope.as_deref()?, self.about_ref.as_deref())
    }
}

/// What stands beside the conversations and is not kept with them: whose proposals wait, and who has a message in line.
struct Beside {
    waiting: HashSet<Uuid>,
    in_line: HashSet<Uuid>,
}

impl Beside {
    async fn read(pool: &PgPool, stores: &Stores) -> Result<Self, AppError> {
        let pending = stores.proposals.list(&ProposalFilter::pending()).await?;
        let runs: Vec<RunId> = pending.iter().filter_map(|one| one.asked.run).collect();
        let turns = stores.conversations.by_run(&runs).await?;
        Ok(Self {
            waiting: turns.iter().map(|turn| turn.conversation.0).collect(),
            in_line: waiting::threads_in_line(pool).await?,
        })
    }

    fn row(&self, listed: Listed) -> ThreadRow {
        let Conversation {
            id,
            title,
            subject,
            pinned,
            archived,
            paused,
            updated_at_ms,
            ..
        } = listed.conversation;
        let (about_scope, about_ref) = subject.map(|about| (about.kind, about.reference)).unzip();
        ThreadRow {
            id: id.0,
            title,
            pinned,
            archived,
            turns: listed.turns.into(),
            updated_at: moment(updated_at_ms),
            preview: listed.preview,
            hit: listed.hit,
            hit_run: listed.hit_run.map(|run| run.0),
            hit_wrong: false,
            hit_liked: false,
            about_scope,
            about_ref,
            last_status: listed.newest,
            waiting: self.waiting.contains(&id.0),
            paused,
            in_line: self.in_line.contains(&id.0),
        }
    }
}

/// A time the stores keep, in milliseconds since 1970.
pub(super) fn moment(ms: u64) -> OffsetDateTime {
    OffsetDateTime::from_unix_timestamp_nanos(i128::from(ms) * 1_000_000)
        .unwrap_or(OffsetDateTime::UNIX_EPOCH)
}

/// A time as the stores take it.
pub(crate) fn in_ms(time: OffsetDateTime) -> u64 {
    u64::try_from(time.unix_timestamp_nanos() / 1_000_000).unwrap_or_default()
}

/// The time `days` ago, as the stores take it.
pub(super) fn days_ago(days: i32) -> u64 {
    in_ms(OffsetDateTime::now_utc() - time::Duration::days(days.into()))
}

/// One question and its answer.
#[derive(Debug, Serialize)]
pub struct TurnRow {
    pub run_id: Uuid,
    pub prompt: String,
    /// The earlier answer the question is about.
    pub reply_to: Option<Reply>,
    pub answer: Option<String>,
    pub status: TurnState,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
    /// What the owner thought of the answer.
    pub rating: Option<Rating>,
    /// Whether its run held text people outside wrote, which the answer may repeat. Known once the turn has ended.
    pub outside_text: bool,
    /// The posts it offered covers for, by slug.
    pub covers: Vec<String>,
    /// Whether its run changed something, so that only those are asked for their list of changes.
    pub changed: bool,
    /// The turns asked at this same point, oldest first, this one among them: more than one when the owner went another way.
    pub versions: Vec<Uuid>,
    /// What the model was given besides the question; empty for a turn from before this was kept.
    pub given: Vec<Given>,
    /// The files that went with the question.
    pub files: Vec<files::FileRow>,
    /// The models that answered, in turn, when the owner has the site choose; empty otherwise.
    pub models: Vec<String>,
}

/// Where a new turn goes in its conversation.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Place {
    /// After the last turn shown.
    End,
    /// After this turn, leaving the ones that followed it for another way.
    After(Uuid),
    /// Another version of this turn: it follows what that turn followed.
    InsteadOf(Uuid),
}

/// How a turn ended.
#[derive(Debug, Clone, Copy)]
pub enum Ending {
    Finished,
    Failed,
    Stopped,
}

impl From<Ending> for TurnState {
    fn from(ending: Ending) -> Self {
        match ending {
            Ending::Finished => Self::Finished,
            Ending::Failed => Self::Failed,
            Ending::Stopped => Self::Stopped,
        }
    }
}

/// What may change about a thread.
#[derive(Debug, Default)]
pub struct Patch {
    pub title: Option<String>,
    pub pinned: Option<bool>,
    pub archived: Option<bool>,
    pub deleted: Option<bool>,
    /// Hold what waits to be started in it, or let it go on.
    pub paused: Option<bool>,
    /// What to leave out of what the model is given from now on, by name; the whole list.
    pub left_out: Option<Vec<String>>,
}

/// Which conversations the history list shows.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Listing {
    #[default]
    Chats,
    Archived,
    Deleted,
}

impl Listing {
    pub(super) fn shelf(self) -> Shelf {
        match self {
            Self::Chats => Shelf::Current,
            Self::Archived => Shelf::Archived,
            Self::Deleted => Shelf::Deleted,
        }
    }
}

/// Deleted conversations stay this long before the daily trim removes them.
pub const DELETED_KEEP_DAYS: i32 = 30;

const MAX_TITLE_CHARS: usize = 80;
/// A title from the first question: its first line, shortened at a word.
pub fn title_from(prompt: &str) -> String {
    let line = prompt
        .lines()
        .map(str::trim)
        .find(|l| !l.is_empty())
        .unwrap_or("New chat");
    if line.chars().count() <= MAX_TITLE_CHARS {
        return line.to_owned();
    }
    let cut: String = line.chars().take(MAX_TITLE_CHARS).collect();
    let at_word = cut
        .rfind(' ')
        .filter(|&i| i > MAX_TITLE_CHARS / 2)
        .unwrap_or(cut.len());
    format!("{}…", cut[..at_word].trim_end())
}

pub async fn create(stores: &Stores, title: &str) -> Result<Uuid, AppError> {
    Ok(stores.conversations.open(title).await?.0)
}

/// The conversation, unless it is deleted.
async fn current(stores: &Stores, thread: Uuid) -> Result<Option<Conversation>, AppError> {
    let found = stores.conversations.get(ConversationId(thread)).await?;
    Ok(found.filter(|conversation| !conversation.deleted))
}

/// Starts a conversation that goes on from where `thread` stands, its last answered turn, and leaves `thread` as it is. The two
/// share the turns so far, so nothing is stored twice. `None` when there is no such conversation or nothing in it to go on from.
pub async fn copy(stores: &Stores, thread: Uuid) -> Result<Option<Uuid>, AppError> {
    let Some(original) = current(stores, thread).await? else {
        return Ok(None);
    };
    let turns = stores.conversations.turns(original.id).await?;
    let way = way_to(&turns, original.last);
    let Some(last) = way.iter().rfind(|turn| turn.state != TurnState::Running) else {
        return Ok(None);
    };
    let title = copy_title(&original.title);
    let copy = stores
        .conversations
        .copy(original.id, last.asked.run, &title)
        .await?;
    Ok(copy.map(|id| id.0))
}

const COPY_MARK: &str = " (copy)";

fn copy_title(title: &str) -> String {
    let title = title.strip_suffix(COPY_MARK).unwrap_or(title);
    let room = MAX_TITLE_CHARS - COPY_MARK.len();
    format!(
        "{}{COPY_MARK}",
        title.chars().take(room).collect::<String>().trim_end()
    )
}

/// Removes a conversation that was opened for a message that never started, when nothing else is in it.
pub async fn remove_empty(stores: &Stores, thread: Uuid) -> Result<(), AppError> {
    Ok(stores
        .conversations
        .remove_empty(ConversationId(thread))
        .await?)
}

/// Holds what waits to be started in a conversation, or lets it go on.
pub async fn set_paused(stores: &Stores, thread: Uuid, paused: bool) -> Result<(), AppError> {
    let change = ConversationChange {
        paused: Some(paused),
        ..ConversationChange::default()
    };
    stores
        .conversations
        .change(ConversationId(thread), change)
        .await?;
    Ok(())
}

/// Notes what a conversation is about, the first time it is asked over something.
pub async fn set_about(stores: &Stores, thread: Uuid, about: &Scope) -> Result<(), AppError> {
    let Some(reference) = about.reference() else {
        return Ok(());
    };
    let subject = Subject {
        kind: about.kind().to_owned(),
        reference: reference.to_owned(),
    };
    Ok(stores
        .conversations
        .set_subject(ConversationId(thread), subject)
        .await?)
}

/// What a conversation is about; none for one about the site.
pub async fn about(stores: &Stores, thread: Uuid) -> Result<Option<Scope>, AppError> {
    let found = stores.conversations.get(ConversationId(thread)).await?;
    let subject = found.and_then(|conversation| conversation.subject);
    Ok(subject.and_then(|about| Scope::from_stored(&about.kind, Some(&about.reference))))
}

pub async fn exists(stores: &Stores, thread: Uuid) -> Result<bool, AppError> {
    Ok(current(stores, thread).await?.is_some())
}

async fn turn_of(stores: &Stores, run: Uuid) -> Result<Option<Turn>, AppError> {
    Ok(stores.conversations.by_run(&[RunId(run)]).await?.pop())
}

/// The conversation a run is a turn of.
pub async fn thread_of(stores: &Stores, run: Uuid) -> Result<Option<Uuid>, AppError> {
    Ok(turn_of(stores, run).await?.map(|turn| turn.conversation.0))
}

/// The owner's own messages that lead to the turn `last`, itself included, oldest first: what an interview's draft may be
/// written from.
pub async fn said(stores: &Stores, last: Option<Uuid>) -> Result<Vec<String>, AppError> {
    let Some(last) = last else {
        return Ok(Vec::new());
    };
    let Some(turn) = turn_of(stores, last).await? else {
        return Ok(Vec::new());
    };
    let turns = stores.conversations.turns(turn.conversation).await?;
    Ok(way_to(&turns, Some(RunId(last)))
        .into_iter()
        .map(|turn| turn.asked.question.clone())
        .collect())
}

/// The turn a new one at `place` follows (`Some(None)`: it is the first). `None` when `place` names a turn of another
/// conversation, or one that is gone.
pub async fn turn_before(
    stores: &Stores,
    thread: Uuid,
    place: Place,
) -> Result<Option<Option<Uuid>>, AppError> {
    let id = ConversationId(thread);
    let named = match place {
        Place::End => {
            let found = stores.conversations.get(id).await?;
            return Ok(found.map(|conversation| conversation.last.map(|run| run.0)));
        }
        Place::After(run) | Place::InsteadOf(run) => RunId(run),
    };
    let turns = stores.conversations.turns(id).await?;
    let found = turns.iter().find(|turn| turn.asked.run == named);
    Ok(found.map(|turn| match place {
        Place::InsteadOf(_) => turn.asked.after.map(|run| run.0),
        _ => Some(named.0),
    }))
}

/// What the owner took out of the conversation's context, by name.
pub async fn left_out(stores: &Stores, thread: Uuid) -> Result<Vec<String>, AppError> {
    let found = stores.conversations.get(ConversationId(thread)).await?;
    Ok(found.map(|one| one.left_out).unwrap_or_default())
}

/// Adds a turn at the end of the conversation.
pub async fn begin_turn(
    stores: &Stores,
    thread: Uuid,
    run: Uuid,
    prompt: &str,
) -> Result<(), AppError> {
    let before = turn_before(stores, thread, Place::End).await?.flatten();
    begin_turn_after(stores, thread, run, before, Asked::of(prompt)).await
}

/// What a new turn holds.
#[derive(Debug, Clone, Default)]
pub struct Asked<'a> {
    pub prompt: &'a str,
    pub replies_to: Option<RepliesTo>,
    /// What the model is given besides the question.
    pub given: &'a [Given],
}

impl<'a> Asked<'a> {
    /// A question alone.
    pub fn of(prompt: &'a str) -> Self {
        Self {
            prompt,
            ..Self::default()
        }
    }
}

/// Adds a turn after `before`, and makes it the one the conversation ends at. Turns that
/// already follow `before` stay, as another way the conversation went.
pub async fn begin_turn_after(
    stores: &Stores,
    thread: Uuid,
    run: Uuid,
    before: Option<Uuid>,
    asked: Asked<'_>,
) -> Result<(), AppError> {
    let turn = NewTurn {
        run: RunId(run),
        after: before.map(RunId),
        question: asked.prompt.to_owned(),
        replies_to: asked.replies_to,
        given: serde_json::to_value(asked.given).unwrap_or_default(),
    };
    Ok(stores
        .conversations
        .begin(ConversationId(thread), turn)
        .await?)
}

/// Shows the way of the conversation that goes through `run`, to its newest turn. False when `run` is not one of its turns.
pub async fn show(stores: &Stores, thread: Uuid, run: Uuid) -> Result<bool, AppError> {
    let id = ConversationId(thread);
    let turns = stores.conversations.turns(id).await?;
    let Some(end) = newest_after(&turns, RunId(run)) else {
        return Ok(false);
    };
    let change = ConversationChange {
        last: Some(end),
        ..ConversationChange::default()
    };
    Ok(stores.conversations.change(id, change).await?)
}

/// One way a conversation went from a point where it went more than one.
#[derive(Debug, Serialize)]
pub struct Way {
    /// The turn it starts with, as `versions` names it.
    pub run_id: Uuid,
    /// That turn and what followed it, oldest first.
    pub turns: Vec<TurnRow>,
}

/// Every way the conversation went at the turn of `run`, the oldest first. Empty when `run` is not one of its turns.
pub async fn ways(
    pool: &PgPool,
    stores: &Stores,
    thread: Uuid,
    run: Uuid,
) -> Result<Vec<Way>, AppError> {
    let held = stores.conversations.turns(ConversationId(thread)).await?;
    let shown = Shown::read(pool, thread, &held).await?;
    let ways = versions(&held, RunId(run)).into_iter().map(|start| {
        let way = way_to(&held, newest_after(&held, start));
        let from_here = way.into_iter().skip_while(|turn| turn.asked.run != start);
        Way {
            run_id: start.0,
            turns: from_here.map(|turn| shown.row(turn)).collect(),
        }
    });
    Ok(ways.collect())
}

pub async fn end_turn(
    stores: &Stores,
    run: Uuid,
    answer: &str,
    ending: Ending,
    took_in: &TookIn,
) -> Result<(), AppError> {
    let end = TurnEnd {
        state: ending.into(),
        answer: answer.to_owned(),
        findings: serde_json::to_value(&took_in.findings).unwrap_or_default(),
        outside_text: took_in.outside_text,
        offered: took_in.covers.clone(),
    };
    Ok(stores.conversations.end(RunId(run), end).await?)
}

/// Takes back a turn whose run was never started, and the conversation when it was opened only for it, so nothing is left
/// that says it is still being answered. The conversation ends again where it did before the turn, when `ended_at` says so.
pub async fn withdraw_turn(
    stores: &Stores,
    run: Uuid,
    opened: Option<Uuid>,
    ended_at: Option<Uuid>,
) -> Result<(), AppError> {
    stores
        .conversations
        .withdraw(RunId(run), ended_at.map(RunId))
        .await?;
    match opened {
        Some(thread) => remove_empty(stores, thread).await,
        None => Ok(()),
    }
}

/// At start-up, nothing is live yet: every turn still marked running, other than those about to be carried on, was cut off
/// by a stop and is closed as stopped with whatever answer it has.
pub async fn stop_unfinished_except(stores: &Stores, keep: &[Uuid]) -> Result<u64, AppError> {
    let keep: Vec<RunId> = keep.iter().copied().map(RunId).collect();
    Ok(stores.conversations.stop_running(&keep).await?)
}

/// The most conversations a list shows.
const MOST_LISTED: u32 = 200;

/// Threads, pinned first then latest first. `query` matches the title or any question or answer in the thread.
pub async fn list(
    pool: &PgPool,
    stores: &Stores,
    query: Option<&str>,
    listing: Listing,
) -> Result<Vec<ThreadRow>, AppError> {
    let filter = ConversationFilter {
        shelf: listing.shelf(),
        text: query
            .map(str::trim)
            .filter(|query| !query.is_empty())
            .map(str::to_owned),
        ..ConversationFilter::default()
    };
    find(pool, stores, filter).await
}

/// The conversations `filter` lets through, as the list shows them.
pub async fn find(
    pool: &PgPool,
    stores: &Stores,
    filter: ConversationFilter,
) -> Result<Vec<ThreadRow>, AppError> {
    let filter = ConversationFilter {
        limit: Some(MOST_LISTED),
        ..filter
    };
    let listed = stores.conversations.list(&filter).await?;
    let hits: Vec<RunId> = listed.iter().filter_map(|one| one.hit_run).collect();
    let mut wrong = HashSet::new();
    let mut ratings = HashMap::new();
    if !hits.is_empty() {
        let runs: Vec<Uuid> = hits.iter().map(|run| run.0).collect();
        ratings = answer_ratings::of_runs(pool, &runs).await?;
        let turns = stores.conversations.by_run(&hits).await?;
        let flagged = turns.iter().filter(|turn| turn.flag.is_some());
        wrong.extend(flagged.map(|turn| turn.asked.run.0));
    }
    let beside = Beside::read(pool, stores).await?;
    Ok(listed
        .into_iter()
        .map(|one| {
            let mut row = beside.row(one);
            row.hit_wrong = row.hit_run.is_some_and(|run| wrong.contains(&run));
            let rating = row.hit_run.and_then(|run| ratings.get(&run));
            row.hit_liked = rating.is_some_and(|rating| rating.good);
            row
        })
        .collect())
}

/// Deletes for good the conversations that were deleted more than `keep_days` ago, with their turns; returns how many went.
/// Turns that a copy still goes on from are handed to the copy first.
pub async fn purge_deleted(stores: &Stores, keep_days: i32) -> Result<u64, AppError> {
    Ok(stores
        .conversations
        .remove_deleted(days_ago(keep_days))
        .await?)
}

/// The most a note on a wrong answer keeps.
const MAX_FLAG_NOTE_CHARS: usize = 1_000;

/// A conversation's turns with what is kept beside them.
struct Shown<'a> {
    held: &'a [Turn],
    files: HashMap<Uuid, Vec<files::FileRow>>,
    changed: HashSet<Uuid>,
    ratings: HashMap<Uuid, Rating>,
    models: BTreeMap<Uuid, Vec<String>>,
}

impl<'a> Shown<'a> {
    /// `held` is every turn the conversation holds.
    async fn read(pool: &PgPool, thread: Uuid, held: &'a [Turn]) -> Result<Self, AppError> {
        let runs: Vec<Uuid> = held.iter().map(|turn| turn.asked.run.0).collect();
        let changed: Vec<Uuid> =
            sqlx::query_scalar("select distinct run_id from action_journal where run_id = any($1)")
                .bind(&runs)
                .fetch_all(pool)
                .await?;
        Ok(Self {
            held,
            ratings: answer_ratings::of_runs(pool, &runs).await?,
            files: files::of_thread(pool, thread).await?,
            changed: changed.into_iter().collect(),
            models: match ai::load_settings(pool).await?.light_model() {
                Some(_) => ai_job_votes::models_of_runs(pool, &runs).await?,
                None => BTreeMap::new(),
            },
        })
    }

    fn row(&self, turn: &Turn) -> TurnRow {
        let run = turn.asked.run;
        TurnRow {
            run_id: run.0,
            prompt: turn.asked.question.clone(),
            reply_to: turn.asked.replies_to.clone().map(Reply::from),
            answer: turn.answer.clone(),
            status: turn.state,
            created_at: moment(turn.asked_at_ms),
            rating: Rating::of(turn.flag.as_deref(), self.ratings.get(&run.0)),
            outside_text: turn.outside_text,
            covers: turn.offered.clone(),
            changed: self.changed.contains(&run.0),
            versions: versions(self.held, run)
                .into_iter()
                .map(|run| run.0)
                .collect(),
            given: serde_json::from_value(turn.asked.given.clone()).unwrap_or_default(),
            files: self.files.get(&run.0).cloned().unwrap_or_default(),
            models: self.models.get(&run.0).cloned().unwrap_or_default(),
        }
    }
}

/// A conversation with the turns of the way it now goes, oldest first.
pub async fn get(
    pool: &PgPool,
    stores: &Stores,
    thread: Uuid,
) -> Result<Option<(ThreadRow, Vec<TurnRow>)>, AppError> {
    let Some(conversation) = current(stores, thread).await? else {
        return Ok(None);
    };
    let held = stores.conversations.turns(conversation.id).await?;
    let shown = Shown::read(pool, thread, &held).await?;
    let way = way_to(&held, conversation.last);
    let turns = way.into_iter().map(|turn| shown.row(turn)).collect();
    let its_own = held
        .iter()
        .rfind(|turn| turn.conversation == conversation.id);
    let listed = Listed {
        turns: u32::try_from(held.len()).unwrap_or(u32::MAX),
        newest: its_own.map(|turn| turn.state),
        preview: String::new(),
        hit: None,
        hit_run: None,
        conversation,
    };
    Ok(Some((Beside::read(pool, stores).await?.row(listed), turns)))
}

/// Marks the answer of `run` wrong, with the owner's words about it (or none), or takes the mark back when `note` is `None`.
/// False when no turn belongs to `run`.
pub async fn flag_wrong(stores: &Stores, run: Uuid, note: Option<&str>) -> Result<bool, AppError> {
    let note: Option<String> =
        note.map(|text| text.trim().chars().take(MAX_FLAG_NOTE_CHARS).collect());
    Ok(stores
        .conversations
        .flag(RunId(run), note.as_deref())
        .await?)
}

/// Applies `patch`; false when there is no such thread. Bringing a deleted one back also puts back what clearing it set
/// aside (`thread_clear`).
pub async fn update(
    pool: &PgPool,
    stores: &Stores,
    thread: Uuid,
    patch: Patch,
) -> Result<bool, AppError> {
    let change = ConversationChange {
        title: patch
            .title
            .map(|title| title.trim().chars().take(MAX_TITLE_CHARS).collect()),
        pinned: patch.pinned,
        archived: patch.archived,
        deleted: patch.deleted,
        paused: patch.paused,
        left_out: patch.left_out,
        last: None,
    };
    let id = ConversationId(thread);
    if !stores.conversations.change(id, change).await? {
        return Ok(false);
    }
    match patch.deleted {
        Some(false) => thread_clear::undo(stores, thread).await?,
        Some(true) => waiting::hold_for_deleted(pool, thread).await?,
        None => {}
    }
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_title_is_the_first_line_cut_at_a_word() {
        assert_eq!(
            title_from("\n  Plan the queue series\nmore"),
            "Plan the queue series"
        );
        let long = "word ".repeat(40);
        let title = title_from(&long);
        assert!(title.chars().count() <= MAX_TITLE_CHARS + 1);
        assert!(title.ends_with('…'));
        assert!(!title.contains("wor…"), "cut at a word: {title}");
    }

    #[test]
    fn a_conversation_stands_as_its_live_run_does_and_then_as_its_last_turn_ended() {
        let now = OffsetDateTime::UNIX_EPOCH + time::Duration::days(10);
        let row = |last: TurnState, waiting: bool, hours_ago: i64| ThreadRow {
            id: Uuid::nil(),
            title: String::new(),
            pinned: false,
            archived: false,
            turns: 1,
            updated_at: now - time::Duration::hours(hours_ago),
            preview: String::new(),
            hit: None,
            hit_run: None,
            hit_wrong: false,
            hit_liked: false,
            about_scope: None,
            about_ref: None,
            last_status: Some(last),
            waiting,
            paused: false,
            in_line: false,
        };
        let live = |waiting, held| Some(Live { waiting, held });

        let running = row(TurnState::Running, false, 0);
        assert_eq!(running.standing(live(false, false), now), Standing::Running);
        assert_eq!(running.standing(live(false, true), now), Standing::Paused);
        assert_eq!(running.standing(live(true, true), now), Standing::NeedsYou);
        let ended = |last, waiting, hours| row(last, waiting, hours).standing(None, now);
        assert_eq!(ended(TurnState::Finished, true, 100), Standing::NeedsYou);
        assert_eq!(ended(TurnState::Finished, false, 1), Standing::Done);
        assert_eq!(ended(TurnState::Finished, false, 25), Standing::Idle);
        assert_eq!(ended(TurnState::Failed, false, 100), Standing::Failed);
        assert_eq!(ended(TurnState::Stopped, false, 1), Standing::Idle);

        let mut held = row(TurnState::Finished, false, 1);
        held.in_line = true;
        assert_eq!(held.standing(None, now), Standing::Queued);
        assert_eq!(
            held.standing(live(false, false), now),
            Standing::Running,
            "the answer before it comes first"
        );
        held.paused = true;
        assert_eq!(held.standing(None, now), Standing::Paused);
        assert_eq!(
            held.standing(live(false, false), now),
            Standing::Paused,
            "the owner paused it, though its run is still on the step it was at"
        );
    }

    #[test]
    fn a_copy_of_a_copy_is_not_named_twice() {
        assert_eq!(copy_title("Plan the series"), "Plan the series (copy)");
        assert_eq!(
            copy_title("Plan the series (copy)"),
            "Plan the series (copy)"
        );
        assert_eq!(copy_title(&"x".repeat(80)).chars().count(), MAX_TITLE_CHARS);
    }
}
