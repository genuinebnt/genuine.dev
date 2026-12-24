//! Search over what was asked and answered in past chats and routine runs (docs/AGENT-PLAN.md §5, §9): the words and the
//! meaning of a question together, ranked by place as page search does (`infra::retrieval`). Owner only: a visitor's
//! questions are never kept as turns.

use std::sync::Arc;

use agent_core::RunId;
use agent_core::retrieval::fuse;
use agent_ports::stores::{FoundTurn, Turn, TurnSearch, Wanted};
use serde::Serialize;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use super::threads::moment;
use crate::app::ports::EmbeddingProvider;
use crate::error::AppError;
use crate::infra::ai_usage::{Call, CallKind};
use crate::infra::retrieval::{self, Meaning, QueryEmbedder};

/// How many turns each ranking may put forward before fusion.
const CANDIDATES: usize = 20;
/// A turn less alike than this (cosine) is not a match by meaning, however few others there are: a search must be able to
/// find nothing. The same floor memory recall uses, and like it not yet measured on real questions.
const MIN_SIMILARITY: f64 = 0.45;
const MAX_QUESTION_CHARS: usize = 1_000;
/// What is embedded of one turn: the question, then the start of the answer, where it says what it is about.
const EMBED_PROMPT_CHARS: usize = 1_000;
const EMBED_ANSWER_CHARS: usize = 3_000;
const EMBED_BATCH: usize = 20;
/// Batches one background pass embeds, so a long history is caught up over a few runs rather than in one burst.
const EMBED_BATCHES: usize = 5;

/// One past turn that answers a search, with the words around the match.
#[derive(Debug, Clone, Serialize)]
pub struct Found {
    pub thread: Uuid,
    pub title: String,
    pub run: Uuid,
    pub asked: String,
    pub answer: String,
    #[serde(with = "time::serde::rfc3339")]
    pub at: OffsetDateTime,
    /// Whether the turn's run held text people outside wrote, which these words may repeat.
    pub outside_text: bool,
}

impl From<FoundTurn> for Found {
    fn from(turn: FoundTurn) -> Self {
        Self {
            thread: turn.conversation.0,
            title: turn.title,
            run: turn.run.0,
            asked: turn.question,
            answer: turn.answer,
            at: moment(turn.asked_at_ms),
            outside_text: turn.outside_text,
        }
    }
}

/// Turns that answer a search, best first, and whether meaning took part.
#[derive(Debug)]
pub struct Answer {
    pub turns: Vec<Found>,
    pub meaning: Meaning,
}

/// Whether the owner typed search syntax, a "quoted phrase" or a -word: they mean the words, so meaning stays out of it.
fn is_exact(query: &str) -> bool {
    query.contains('"')
        || query
            .split_whitespace()
            .any(|word| word.len() > 1 && word.starts_with('-'))
}

/// The finished turns that best answer `query`, the matching words marked as `[word]`. A turn that was stopped or failed is
/// not searched: half an answer would read as something the assistant said.
pub async fn search<E: EmbeddingProvider>(
    turns: &dyn TurnSearch,
    query: &str,
    limit: usize,
    embedder: Option<&QueryEmbedder<E>>,
) -> Result<Answer, AppError> {
    let query: String = query.trim().chars().take(MAX_QUESTION_CHARS).collect();
    if query.is_empty() {
        return Ok(Answer {
            turns: Vec::new(),
            meaning: Meaning::Off,
        });
    }
    let wanted = Wanted {
        words: &query,
        exact: is_exact(&query),
    };
    let embedder = embedder.filter(|_| !wanted.exact);
    let (by_words, (meaning, by_meaning)) = tokio::join!(
        turns.by_words(wanted, CANDIDATES),
        ranked_by_meaning(turns, &query, embedder)
    );
    let runs: Vec<RunId> = fuse(&[&by_words?, &by_meaning])
        .into_iter()
        .take(limit)
        .collect();
    let found = turns.found(&runs, wanted).await?;
    Ok(Answer {
        turns: found.into_iter().map(Found::from).collect(),
        meaning,
    })
}

/// Turns whose meaning is near the question's. Any failure is no turns: the words still answer.
async fn ranked_by_meaning<E: EmbeddingProvider>(
    turns: &dyn TurnSearch,
    query: &str,
    embedder: Option<&QueryEmbedder<E>>,
) -> (Meaning, Vec<RunId>) {
    let Some(embedder) = embedder else {
        return (Meaning::Off, Vec::new());
    };
    let Some(vector) = retrieval::question_vector(query, embedder).await else {
        return (Meaning::Failed, Vec::new());
    };
    let near = turns
        .by_meaning(vector, &embedder.model, MIN_SIMILARITY, CANDIDATES)
        .await;
    match near {
        Ok(runs) => (Meaning::Used, runs),
        Err(error) => {
            tracing::warn!(%error, "past chats could not be searched by meaning");
            (Meaning::Failed, Vec::new())
        }
    }
}

/// What is embedded of a turn.
fn to_embed(turn: &Turn) -> String {
    let start = |text: &str, chars| text.chars().take(chars).collect::<String>();
    let answer = turn.answer.as_deref().unwrap_or_default();
    format!(
        "{}\n\n{}",
        start(&turn.asked.question, EMBED_PROMPT_CHARS),
        start(answer, EMBED_ANSWER_CHARS)
    )
}

/// Embeds one batch of finished turns that have no vector of the embedder's model, the newest first. Returns how many.
pub async fn embed_pending<E: EmbeddingProvider>(
    turns: &dyn TurnSearch,
    embedder: &QueryEmbedder<E>,
) -> Result<usize, AppError> {
    let pending = turns.without_meaning(&embedder.model, EMBED_BATCH).await?;
    if pending.is_empty() {
        return Ok(0);
    }
    let embedded = embedder
        .provider
        .embed(pending.iter().map(to_embed).collect())
        .await?;
    let mut stored = 0;
    for (turn, vector) in pending.iter().zip(embedded.vectors) {
        let kept = turns
            .keep_meaning(turn.asked.run, &embedder.model, vector)
            .await?;
        stored += usize::from(kept);
    }
    Ok(stored)
}

/// Starts embedding the turns that lack a vector, without making the caller wait. Nothing happens when searching by meaning
/// is not available (no key, switched off, the month's cap spent); a failure is logged and the next run tries again.
pub fn embed_in_background(pool: PgPool, turns: Arc<dyn TurnSearch>) {
    tokio::spawn(async move {
        let Some(embedder) = retrieval::configured_embedder(
            &pool,
            Call::by_itself(&pool, CallKind::Embeddings, "Indexed past chats"),
        )
        .await
        else {
            return;
        };
        for _ in 0..EMBED_BATCHES {
            match embed_pending(&*turns, &embedder).await {
                Ok(0) => return,
                Ok(_) => {}
                Err(error) => {
                    tracing::warn!(%error, "past chats could not be embedded");
                    return;
                }
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::is_exact;

    #[test]
    fn quotes_and_a_leading_minus_mean_the_words_themselves() {
        assert!(is_exact("\"copper cover\""));
        assert!(is_exact("digest -monday"));
        assert!(!is_exact("lock-free queues"));
        assert!(!is_exact("what did we say - if anything - on covers"));
    }
}
