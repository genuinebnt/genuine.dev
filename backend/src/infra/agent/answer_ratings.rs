//! What the owner thought of an answer: a thumb, and a reason when they give one (board `ReplyRateSearch.html`). A reason other
//! than "This was wrong" stands for a rule written here, which becomes a memory when the owner says so. Nothing is learned from a
//! bare thumb, no model is asked, and no word of an answer gets into a rule.

use std::collections::{HashMap, HashSet};

use agent_core::RunId;
use agent_ports::stores::{
    Added, MemoryChange, MemoryFilter, MemoryId, MemoryState, NewMemory, StoreFailed,
};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use super::stores::Stores;
use super::{eval_cases, threads};
use crate::error::AppError;

/// How many answers have to get the same reason before the rule is offered unasked, and over how many conversations.
const ANSWERS_BEFORE_ASKING: usize = 3;
const CONVERSATIONS_BEFORE_ASKING: usize = 2;
const COUNTED_DAYS: i32 = 30;

/// Why an answer was good or not.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Reason {
    Wrong,
    TooLong,
    TooShort,
    TooComplicated,
    WantedDrawing,
    NoDrawing,
    ClearWords,
    GoodExample,
    LikedDrawing,
}

impl Reason {
    /// Those that stand for a rule.
    const OF_TASTE: [Self; 8] = [
        Self::TooLong,
        Self::TooShort,
        Self::TooComplicated,
        Self::WantedDrawing,
        Self::NoDrawing,
        Self::ClearWords,
        Self::GoodExample,
        Self::LikedDrawing,
    ];

    /// The word it is kept as.
    fn as_str(self) -> &'static str {
        match self {
            Self::Wrong => "wrong",
            Self::TooLong => "too_long",
            Self::TooShort => "too_short",
            Self::TooComplicated => "too_complicated",
            Self::WantedDrawing => "wanted_drawing",
            Self::NoDrawing => "no_drawing",
            Self::ClearWords => "clear_words",
            Self::GoodExample => "good_example",
            Self::LikedDrawing => "liked_drawing",
        }
    }

    fn parse(word: &str) -> Option<Self> {
        Self::OF_TASTE
            .into_iter()
            .find(|reason| reason.as_str() == word)
    }

    /// Whether it is said about a good answer.
    pub fn praises(self) -> bool {
        matches!(
            self,
            Self::ClearWords | Self::GoodExample | Self::LikedDrawing
        )
    }

    /// Its button's words, for "You said “Too long” about 3 answers".
    fn label(self) -> &'static str {
        match self {
            Self::Wrong => "This was wrong",
            Self::TooLong => "Too long",
            Self::TooShort => "Too short",
            Self::TooComplicated => "Too complicated",
            Self::WantedDrawing => "Wanted a drawing",
            Self::NoDrawing => "No drawing needed",
            Self::ClearWords => "Clear words",
            Self::GoodExample => "Good example",
            Self::LikedDrawing => "Liked the drawing",
        }
    }

    /// The rule that would have made the answer better, or keeps the next ones as good; none for a wrong answer.
    pub fn rule(self) -> Option<Rule> {
        match self {
            Self::Wrong => None,
            Self::TooLong => Some(Rule::Short),
            Self::TooShort => Some(Rule::Full),
            Self::TooComplicated | Self::ClearWords => Some(Rule::PlainWords),
            Self::WantedDrawing | Self::LikedDrawing => Some(Rule::Drawings),
            Self::NoDrawing => Some(Rule::FewerDrawings),
            Self::GoodExample => Some(Rule::Examples),
        }
    }
}

/// How answers should be written from now on.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Rule {
    Short,
    Full,
    PlainWords,
    Drawings,
    FewerDrawings,
    Examples,
}

impl Rule {
    fn as_str(self) -> &'static str {
        match self {
            Self::Short => "short",
            Self::Full => "full",
            Self::PlainWords => "plain_words",
            Self::Drawings => "drawings",
            Self::FewerDrawings => "fewer_drawings",
            Self::Examples => "examples",
        }
    }

    /// What the assistant is told.
    pub fn text(self) -> &'static str {
        match self {
            Self::Short => {
                "Keep answers short: two or three sentences, no lists or headings, more only when asked."
            }
            Self::Full => "Give the full answer with its reasons, not only the result.",
            Self::PlainWords => "Use plain words and explain a term the first time.",
            Self::Drawings => "Add a drawing when it shows more than words can.",
            Self::FewerDrawings => "Leave drawings out unless asked for one.",
            Self::Examples => "Give one concrete example when explaining something.",
        }
    }

    /// The rule that cannot hold together with it.
    fn opposite(self) -> Option<Self> {
        match self {
            Self::Short => Some(Self::Full),
            Self::Full => Some(Self::Short),
            Self::Drawings => Some(Self::FewerDrawings),
            Self::FewerDrawings => Some(Self::Drawings),
            Self::PlainWords | Self::Examples => None,
        }
    }
}

/// What the owner thought of one answer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Rating {
    pub good: bool,
    pub reason: Option<Reason>,
    /// What they said was wrong; empty when they said nothing, and for every other reason.
    #[serde(default)]
    pub note: String,
}

impl Rating {
    /// Whether the reason is one that goes with the thumb.
    pub fn holds_together(&self) -> bool {
        self.reason
            .is_none_or(|reason| reason.praises() == self.good)
    }

    /// The rating of a turn: the mark on it says that it was wrong, `kept` is any other opinion.
    pub(super) fn of(flag: Option<&str>, kept: Option<&Self>) -> Option<Self> {
        match flag {
            Some(note) => Some(Self {
                good: false,
                reason: Some(Reason::Wrong),
                note: note.to_owned(),
            }),
            None => kept.cloned(),
        }
    }
}

/// How the rule behind a reason stands, for what is offered under the answer.
#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(tag = "state", rename_all = "snake_case")]
pub enum Standing {
    /// It can be made a rule.
    Offered,
    /// The reason keeps coming back, so the owner is asked.
    Asked {
        text: String,
        /// The reasons that were given, by their buttons' words.
        reasons: Vec<&'static str>,
        answers: usize,
    },
    /// It is a rule already.
    InUse { text: String },
}

/// Keeps what the owner thought of the answer of `run`; false when no turn belongs to it. An answer that was wrong is proposed
/// as a test case, and is no longer one when they think of it something else.
pub async fn rate(
    pool: &PgPool,
    stores: &Stores,
    run: Uuid,
    rating: &Rating,
) -> Result<bool, AppError> {
    if rating.reason == Some(Reason::Wrong) {
        if !threads::flag_wrong(stores, run, Some(&rating.note)).await? {
            return Ok(false);
        }
        forget(pool, run).await?;
        eval_cases::propose_said_wrong(pool, run).await?;
        return Ok(true);
    }
    if !unmark(pool, stores, run).await? {
        return Ok(false);
    }
    sqlx::query(
        "insert into agent_answer_ratings (run_id, good, reason) values ($1, $2, $3)
         on conflict (run_id) do update set good = excluded.good, reason = excluded.reason, rated_at = now()",
    )
    .bind(run)
    .bind(rating.good)
    .bind(rating.reason.map(Reason::as_str))
    .execute(pool)
    .await?;
    Ok(true)
}

/// Takes the thumb back, and with it the test case nobody kept. Rules that were made stay.
pub async fn take_back(pool: &PgPool, stores: &Stores, run: Uuid) -> Result<bool, AppError> {
    forget(pool, run).await?;
    unmark(pool, stores, run).await
}

async fn forget(pool: &PgPool, run: Uuid) -> Result<(), AppError> {
    sqlx::query("delete from agent_answer_ratings where run_id = $1")
        .bind(run)
        .execute(pool)
        .await?;
    Ok(())
}

/// Takes "This was wrong" off; false when there is no such turn.
async fn unmark(pool: &PgPool, stores: &Stores, run: Uuid) -> Result<bool, AppError> {
    eval_cases::withdraw_said_wrong(pool, run).await?;
    threads::flag_wrong(stores, run, None).await
}

/// What the owner thought of the answers of `runs`, other than that they were wrong.
pub(super) async fn of_runs(
    pool: &PgPool,
    runs: &[Uuid],
) -> Result<HashMap<Uuid, Rating>, AppError> {
    let rows: Vec<(Uuid, bool, Option<String>)> = sqlx::query_as(
        "select run_id, good, reason from agent_answer_ratings where run_id = any($1)",
    )
    .bind(runs)
    .fetch_all(pool)
    .await?;
    let rating = |good, reason: Option<String>| Rating {
        good,
        reason: reason.as_deref().and_then(Reason::parse),
        note: String::new(),
    };
    Ok(rows
        .into_iter()
        .map(|(run, good, reason)| (run, rating(good, reason)))
        .collect())
}

/// How the rule behind `reason` stands now that it was given; none when there is no rule behind it. Once it was given often
/// enough the rule is proposed, unless the owner ever refused it or threw it away.
pub async fn standing(
    pool: &PgPool,
    stores: &Stores,
    reason: Reason,
) -> Result<Option<Standing>, AppError> {
    let Some(rule) = reason.rule() else {
        return Ok(None);
    };
    let held = memory_of(pool, stores, rule).await?;
    if let Some(memory) = held.as_ref().filter(|memory| memory.in_use()) {
        return Ok(Some(Standing::InUse {
            text: memory.text.clone(),
        }));
    }
    let open = held.as_ref().is_none_or(Held::waits);
    let given = Given::read(pool, stores, rule).await?;
    if !open || !given.is_a_habit(rule) {
        return Ok(Some(Standing::Offered));
    }
    let (reasons, answers) = given.said(rule);
    let text = match held {
        Some(memory) => memory.text,
        None => {
            let origin = format!(
                "You said “{}” about {answers} answers.",
                reasons.join("” or “")
            );
            add(pool, stores, rule, MemoryState::Proposed, origin).await?;
            rule.text().to_owned()
        }
    };
    Ok(Some(Standing::Asked {
        text,
        reasons,
        answers,
    }))
}

/// How a memory stood before a rule was made or refused, to put it back so.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Before {
    memory: Uuid,
    state: String,
    trashed: bool,
}

/// What became of a rule.
#[derive(Debug, Serialize)]
pub struct Decided {
    pub text: String,
    /// The words of the rule it took the place of.
    pub replaced: Option<String>,
    /// Handed back as it is to `undo`.
    pub undo: Vec<Before>,
}

/// Makes the rule behind `reason` hold in every new answer, in place of the one that says the opposite. None when there is no rule
/// behind it.
pub async fn keep(
    pool: &PgPool,
    stores: &Stores,
    reason: Reason,
) -> Result<Option<Decided>, AppError> {
    let Some(rule) = reason.rule() else {
        return Ok(None);
    };
    let mut undo = Vec::new();
    let text = match memory_of(pool, stores, rule).await? {
        Some(held) => {
            undo.push(held.before());
            let change = MemoryChange {
                always: Some(true),
                state: Some(MemoryState::Approved),
                trashed: Some(false),
                text: None,
            };
            stores.memories.change(held.id, change, None).await?;
            link(pool, rule, held.id).await?;
            held.text
        }
        None => {
            let origin = format!("You said “{}” about an answer.", reason.label());
            let id = add(pool, stores, rule, MemoryState::Approved, origin).await?;
            undo.push(Before {
                memory: id.0,
                state: MemoryState::Approved.as_str().to_owned(),
                trashed: true,
            });
            rule.text().to_owned()
        }
    };
    let other = match rule.opposite() {
        Some(opposite) => memory_of(pool, stores, opposite).await?,
        None => None,
    };
    let replaced = other.filter(Held::in_use);
    if let Some(held) = &replaced {
        undo.push(held.before());
        let gone = MemoryChange {
            trashed: Some(true),
            ..MemoryChange::default()
        };
        stores.memories.change(held.id, gone, None).await?;
    }
    Ok(Some(Decided {
        text,
        replaced: replaced.map(|held| held.text),
        undo,
    }))
}

/// Turns down the rule the owner was asked about, for good. None when nothing was asked.
pub async fn refuse(
    pool: &PgPool,
    stores: &Stores,
    reason: Reason,
) -> Result<Option<Decided>, AppError> {
    let Some(rule) = reason.rule() else {
        return Ok(None);
    };
    let held = memory_of(pool, stores, rule).await?;
    let Some(held) = held.filter(Held::waits) else {
        return Ok(None);
    };
    let refused = MemoryChange {
        state: Some(MemoryState::Rejected),
        ..MemoryChange::default()
    };
    stores.memories.change(held.id, refused, None).await?;
    link(pool, rule, held.id).await?;
    Ok(Some(Decided {
        undo: vec![held.before()],
        text: held.text,
        replaced: None,
    }))
}

/// Puts the memories of rules back as they were; one that holds no rule is left alone.
pub async fn undo(pool: &PgPool, stores: &Stores, before: &[Before]) -> Result<(), AppError> {
    let named: Vec<Uuid> = before.iter().map(|one| one.memory).collect();
    let rules: Vec<Uuid> =
        sqlx::query_scalar("select memory_id from agent_answer_rules where memory_id = any($1)")
            .bind(named)
            .fetch_all(pool)
            .await?;
    for one in before.iter().filter(|one| rules.contains(&one.memory)) {
        let change = MemoryChange {
            state: MemoryState::parse(&one.state),
            trashed: Some(one.trashed),
            ..MemoryChange::default()
        };
        stores
            .memories
            .change(MemoryId(one.memory), change, None)
            .await?;
    }
    Ok(())
}

/// The memory that holds a rule.
struct Held {
    id: MemoryId,
    text: String,
    state: MemoryState,
    trashed: bool,
}

impl Held {
    fn in_use(&self) -> bool {
        self.state == MemoryState::Approved && !self.trashed
    }

    /// Whether the owner was asked and has not answered.
    fn waits(&self) -> bool {
        self.state == MemoryState::Proposed && !self.trashed
    }

    fn before(&self) -> Before {
        Before {
            memory: self.id.0,
            state: self.state.as_str().to_owned(),
            trashed: self.trashed,
        }
    }
}

/// The memory of `rule`: the one it is linked to, else one that says the same, as after a restore, which gives notes new ids.
async fn memory_of(pool: &PgPool, stores: &Stores, rule: Rule) -> Result<Option<Held>, AppError> {
    let linked: Option<Uuid> =
        sqlx::query_scalar("select memory_id from agent_answer_rules where rule = $1")
            .bind(rule.as_str())
            .fetch_optional(pool)
            .await?;
    let filter = match linked {
        Some(id) => MemoryFilter {
            only: Some(vec![MemoryId(id)]),
            ..MemoryFilter::default()
        },
        None => MemoryFilter {
            text: Some(rule.text().to_owned()),
            ..MemoryFilter::default()
        },
    };
    let found = stores.memories.list(&filter).await?;
    let mut held: Vec<Held> = found
        .into_iter()
        .filter(|note| linked.is_some() || (note.text == rule.text() && note.about.is_none()))
        .map(|note| Held {
            id: note.id,
            text: note.text,
            state: note.state,
            trashed: note.trashed_at_ms.is_some(),
        })
        .collect();
    let first = held.iter().position(Held::in_use).unwrap_or(0);
    Ok((!held.is_empty()).then(|| held.swap_remove(first)))
}

/// Writes `rule` down as a note. It names no run it was learned in, so clearing that conversation leaves it.
async fn add(
    pool: &PgPool,
    stores: &Stores,
    rule: Rule,
    state: MemoryState,
    origin: String,
) -> Result<MemoryId, AppError> {
    let id = MemoryId(Uuid::now_v7());
    let note = NewMemory {
        id,
        text: rule.text().to_owned(),
        about: None,
        state,
        always: true,
        learned_in: None,
        origin: Some(origin),
    };
    let id = match stores.memories.add(note, None).await? {
        Added::New => id,
        Added::Already(same) => same,
        Added::RecordRefused(why) => return Err(StoreFailed(why).into()),
    };
    link(pool, rule, id).await?;
    Ok(id)
}

async fn link(pool: &PgPool, rule: Rule, memory: MemoryId) -> Result<(), AppError> {
    sqlx::query(
        "insert into agent_answer_rules (rule, memory_id) values ($1, $2)
         on conflict (rule) do update set memory_id = excluded.memory_id",
    )
    .bind(rule.as_str())
    .bind(memory.0)
    .execute(pool)
    .await?;
    Ok(())
}

/// The reasons lately given for a rule or its opposite, each with the conversation: one for each question, whatever number of
/// versions of it were rated.
struct Given(Vec<(Uuid, Reason)>);

impl Given {
    async fn read(pool: &PgPool, stores: &Stores, rule: Rule) -> Result<Self, AppError> {
        let words: Vec<&str> = Reason::OF_TASTE
            .into_iter()
            .filter(|reason| {
                let its = reason.rule();
                its == Some(rule) || its == rule.opposite()
            })
            .map(Reason::as_str)
            .collect();
        let rows: Vec<(Uuid, String)> = sqlx::query_as(
            "select run_id, reason from agent_answer_ratings
             where reason = any($1) and rated_at > now() - make_interval(days => $2)
             order by rated_at desc",
        )
        .bind(words)
        .bind(COUNTED_DAYS)
        .fetch_all(pool)
        .await?;
        let runs: Vec<RunId> = rows.iter().map(|(run, _)| RunId(*run)).collect();
        let turns = stores.conversations.by_run(&runs).await?;
        let asked_at: HashMap<Uuid, _> = turns
            .iter()
            .map(|turn| (turn.asked.run.0, (turn.conversation.0, turn.asked.after)))
            .collect();
        let mut places = HashSet::new();
        let newest = rows.into_iter().filter_map(|(run, word)| {
            let place = asked_at.get(&run)?;
            let reason = Reason::parse(&word)?;
            places.insert(*place).then_some((place.0, reason))
        });
        Ok(Self(newest.collect()))
    }

    fn for_rule(&self, rule: Rule) -> impl Iterator<Item = &(Uuid, Reason)> {
        self.0
            .iter()
            .filter(move |(_, reason)| reason.rule() == Some(rule))
    }

    /// Whether `rule` was asked for often enough, less the times the opposite was, and in more than one conversation.
    fn is_a_habit(&self, rule: Rule) -> bool {
        let asked = self.for_rule(rule).count();
        let against = self.0.len() - asked;
        let conversations: HashSet<Uuid> = self.for_rule(rule).map(|(thread, _)| *thread).collect();
        asked >= ANSWERS_BEFORE_ASKING + against
            && conversations.len() >= CONVERSATIONS_BEFORE_ASKING
    }

    /// The reasons that were given for `rule`, in their buttons' words, and about how many answers.
    fn said(&self, rule: Rule) -> (Vec<&'static str>, usize) {
        let reasons = Reason::OF_TASTE
            .into_iter()
            .filter(|reason| self.for_rule(rule).any(|(_, given)| given == reason))
            .map(Reason::label)
            .collect();
        (reasons, self.for_rule(rule).count())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn given(reasons: &[(u128, Reason)]) -> Given {
        let row = |&(thread, reason): &(u128, Reason)| (Uuid::from_u128(thread), reason);
        Given(reasons.iter().map(row).collect())
    }

    #[test]
    fn a_habit_is_three_answers_over_two_conversations() {
        use Reason::{ClearWords, TooComplicated, TooLong};
        assert!(!given(&[(1, TooLong), (2, TooLong)]).is_a_habit(Rule::Short));
        assert!(!given(&[(1, TooLong), (1, TooLong), (1, TooLong)]).is_a_habit(Rule::Short));
        assert!(given(&[(1, TooLong), (1, TooLong), (2, TooLong)]).is_a_habit(Rule::Short));
        let mixed = given(&[(1, TooComplicated), (1, ClearWords), (2, TooComplicated)]);
        assert!(mixed.is_a_habit(Rule::PlainWords));
        assert_eq!(
            mixed.said(Rule::PlainWords),
            (vec!["Too complicated", "Clear words"], 3)
        );
    }

    #[test]
    fn the_opposite_reason_takes_one_away() {
        use Reason::{TooLong, TooShort};
        let split = [(1, TooLong), (1, TooLong), (2, TooLong), (3, TooShort)];
        assert!(!given(&split).is_a_habit(Rule::Short));
        assert!(!given(&split).is_a_habit(Rule::Full));
    }

    #[test]
    fn a_reason_goes_with_its_own_thumb() {
        for reason in Reason::OF_TASTE {
            assert_eq!(Reason::parse(reason.as_str()), Some(reason));
            let rating = |good| Rating {
                good,
                reason: Some(reason),
                note: String::new(),
            };
            assert!(rating(reason.praises()).holds_together());
            assert!(!rating(!reason.praises()).holds_together());
        }
    }
}
