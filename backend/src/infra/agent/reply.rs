//! A message that replies to an earlier answer, or to some words of one (board `ReplyRateSearch.html`). It goes to the end of the
//! conversation like any other; what it replies to goes along, so the model knows which part is meant even when that answer
//! is no longer in what it is shown of the conversation.

use agent_core::RunId;
use agent_ports::stores::{ConversationId, NewTurn, RepliesTo, Turn, TurnState};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::assistant::Background;
use super::given::{Given, GivenKind};
use super::stores::Stores;
use crate::error::AppError;

/// The most words of an answer that go along.
const MAX_WORDS_CHARS: usize = 2_000;
/// The most of a whole answer that goes along.
const MAX_ANSWER_CHARS: usize = 4_000;
/// The most of it that is repeated with the question in later turns, where the answer itself usually stands too.
const LATER_CHARS: usize = 160;

/// What a message replies to, as it is sent and shown.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Reply {
    /// The run that gave the answer.
    pub run: Uuid,
    /// The words that are meant; none for the whole answer.
    #[serde(default)]
    pub quote: Option<String>,
}

impl From<RepliesTo> for Reply {
    fn from(to: RepliesTo) -> Self {
        Self {
            run: to.run.0,
            quote: to.words,
        }
    }
}

/// The words a message replies to.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Passage {
    pub of: RepliesTo,
    text: String,
    /// The answer may repeat words the owner did not write.
    outside_text: bool,
}

impl Passage {
    pub fn as_background(&self) -> Background<'_> {
        Background {
            text: &self.text,
            outside_text: self.outside_text,
        }
    }

    pub fn as_given(&self) -> Option<Given> {
        let chars = self.text.chars().count();
        Given::of(GivenKind::Reply, 1, chars, [self.text.clone()])
    }
}

/// What `reply` points at in the conversation; none when it is not a finished answer of it. Whether outside text may be in
/// it is read from the answer's own turn, never taken from who sends the message.
pub async fn passage(
    stores: &Stores,
    thread: Uuid,
    reply: &Reply,
) -> Result<Option<Passage>, AppError> {
    let held = stores.conversations.turns(ConversationId(thread)).await?;
    let Some((turn, answer)) = answered(&held, RunId(reply.run)) else {
        return Ok(None);
    };
    let words = reply.quote.as_deref().map(str::trim);
    let words = words
        .filter(|words| !words.is_empty())
        .map(|words| words.chars().take(MAX_WORDS_CHARS).collect::<String>());
    Ok(Some(Passage {
        text: words
            .clone()
            .unwrap_or_else(|| answer.chars().take(MAX_ANSWER_CHARS).collect()),
        outside_text: turn.outside_text,
        of: RepliesTo {
            run: turn.asked.run,
            words,
        },
    }))
}

/// What the message answered in `run` replied to, for asking it again.
pub async fn of(stores: &Stores, run: Uuid) -> Result<Option<Reply>, AppError> {
    let turns = stores.conversations.by_run(&[RunId(run)]).await?;
    let turn = turns.into_iter().next();
    Ok(turn.and_then(|turn| turn.asked.replies_to).map(Reply::from))
}

/// The question of `asked`, saying what it replied to when it did. `held` are the turns of its conversation.
pub fn with_quote(held: &[Turn], asked: &NewTurn) -> String {
    let question = &asked.question;
    let Some(to) = &asked.replies_to else {
        return question.clone();
    };
    let words = to.words.as_deref();
    let Some(words) = words.or_else(|| answered(held, to.run).map(|(_, answer)| answer)) else {
        return question.clone();
    };
    let line = words.split_whitespace().collect::<Vec<_>>().join(" ");
    let cut = match line.char_indices().nth(LATER_CHARS) {
        Some((end, _)) => format!("{}…", &line[..end]),
        None => line,
    };
    format!("(About these words of an earlier answer: “{cut}”)\n{question}")
}

fn answered(held: &[Turn], run: RunId) -> Option<(&Turn, &str)> {
    let turn = held.iter().find(|turn| turn.asked.run == run)?;
    let answer = turn
        .answer
        .as_deref()
        .filter(|answer| !answer.trim().is_empty())?;
    (turn.state == TurnState::Finished).then_some((turn, answer))
}
