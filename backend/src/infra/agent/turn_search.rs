//! Search over what was asked and answered in past chats and routine runs (docs/AGENT-PLAN.md §5, §9): the words and the
//! meaning of a question together, ranked by place as page search does (`infra::retrieval`). Owner only: a visitor's
//! questions are never kept as turns.

use pgvector::Vector;
use serde::Serialize;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::app::ports::EmbeddingProvider;
use crate::domain::retrieval::fuse;
use crate::domain::search::any_word_tsquery;
use crate::error::AppError;
use crate::infra::ai_usage::{self, CallKind};
use crate::infra::retrieval::{self, Meaning, QueryEmbedder};

/// How many turns each ranking may put forward before fusion.
const CANDIDATES: i64 = 20;
/// A turn less alike than this (cosine) is not a match by meaning, however few others there are: a search must be able to
/// find nothing. The same floor memory recall uses, and like it not yet measured on real questions.
const MIN_SIMILARITY: f64 = 0.45;
const MAX_QUESTION_CHARS: usize = 1_000;
/// What is embedded of one turn: the question, then the start of the answer, where it says what it is about.
const EMBED_PROMPT_CHARS: i32 = 1_000;
const EMBED_ANSWER_CHARS: i32 = 3_000;
const EMBED_BATCH: i64 = 20;
/// Batches one background pass embeds, so a long history is caught up over a few runs rather than in one burst.
const EMBED_BATCHES: usize = 5;

/// One past turn that answers a search, with the words around the match.
#[derive(Debug, Clone, Serialize, FromRow)]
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
    pool: &PgPool,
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
    let exact = is_exact(&query);
    let embedder = embedder.filter(|_| !exact);
    let (by_words, (meaning, by_meaning)) = tokio::join!(
        ranked_by_words(pool, &query, exact),
        ranked_by_meaning(pool, &query, embedder)
    );
    let runs: Vec<Uuid> = fuse(&[&by_words?, &by_meaning])
        .into_iter()
        .take(limit)
        .collect();
    Ok(Answer {
        turns: turns(pool, &runs, &query, exact).await?,
        meaning,
    })
}

/// Turns holding the words: exactly as typed for a search with syntax, else any of them, those holding all of them first.
async fn ranked_by_words(pool: &PgPool, query: &str, exact: bool) -> Result<Vec<Uuid>, AppError> {
    let any = any_word_tsquery(query).filter(|_| !exact);
    Ok(sqlx::query_scalar(
        "select u.run_id
         from agent_thread_turns u join agent_threads t on t.id = u.thread_id,
              (select websearch_to_tsquery('english', $1) as typed) typed,
              lateral (select coalesce(to_tsquery('english', $2), typed.typed) as wanted) q
         where u.status = 'finished' and t.deleted_at is null and u.search_tsv @@ q.wanted
         order by (u.search_tsv @@ typed.typed) desc, ts_rank_cd(u.search_tsv, q.wanted, 1) desc, u.created_at desc
         limit $3",
    )
    .bind(query)
    .bind(any)
    .bind(CANDIDATES)
    .fetch_all(pool)
    .await?)
}

/// Turns whose meaning is near the question's. Any failure is no turns: the words still answer.
async fn ranked_by_meaning<E: EmbeddingProvider>(
    pool: &PgPool,
    query: &str,
    embedder: Option<&QueryEmbedder<E>>,
) -> (Meaning, Vec<Uuid>) {
    let Some(embedder) = embedder else {
        return (Meaning::Off, Vec::new());
    };
    let Some(vector) =
        retrieval::question_vector(pool, query, embedder, "past chats · question").await
    else {
        return (Meaning::Failed, Vec::new());
    };
    let near: Result<Vec<Uuid>, sqlx::Error> = sqlx::query_scalar(
        "select v.run_id
         from agent_turn_vectors v
         join agent_thread_turns u on u.run_id = v.run_id
         join agent_threads t on t.id = u.thread_id
         where v.model = $1 and u.status = 'finished' and t.deleted_at is null
           and 1 - (v.embedding <=> $2) >= $3
         order by v.embedding <=> $2 limit $4",
    )
    .bind(&embedder.model)
    .bind(Vector::from(vector))
    .bind(MIN_SIMILARITY)
    .bind(CANDIDATES)
    .fetch_all(pool)
    .await;
    match near {
        Ok(runs) => (Meaning::Used, runs),
        Err(error) => {
            tracing::warn!(%error, "past chats could not be searched by meaning");
            (Meaning::Failed, Vec::new())
        }
    }
}

/// The turns of `runs`, in that order, with the words of the query marked. A turn found by meaning alone has nothing to mark
/// and shows how it begins.
async fn turns(
    pool: &PgPool,
    runs: &[Uuid],
    query: &str,
    exact: bool,
) -> Result<Vec<Found>, AppError> {
    const ASKED: &str = "StartSel=[, StopSel=], MaxWords=30, MinWords=10";
    const ANSWERED: &str = "StartSel=[, StopSel=], MaxFragments=2, MaxWords=30, MinWords=10";
    let any = any_word_tsquery(query).filter(|_| !exact);
    Ok(sqlx::query_as(
        "select t.id as thread, t.title, u.run_id as run,
                ts_headline('english', u.prompt, q.wanted, $4) as asked,
                ts_headline('english', coalesce(u.answer, ''), q.wanted, $5) as answer,
                u.created_at as at, u.outside_text
         from unnest($1::uuid[]) with ordinality as chosen(run, place)
         join agent_thread_turns u on u.run_id = chosen.run
         join agent_threads t on t.id = u.thread_id,
         (select coalesce(to_tsquery('english', $3), websearch_to_tsquery('english', $2)) as wanted) q
         order by chosen.place",
    )
    .bind(runs)
    .bind(query)
    .bind(any)
    .bind(ASKED)
    .bind(ANSWERED)
    .fetch_all(pool)
    .await?)
}

/// Embeds one batch of finished turns that have no vector of the embedder's model, the newest first. Returns how many.
pub async fn embed_pending<E: EmbeddingProvider>(
    pool: &PgPool,
    embedder: &QueryEmbedder<E>,
) -> Result<usize, AppError> {
    let pending: Vec<(Uuid, String)> = sqlx::query_as(
        "select u.run_id, left(u.prompt, $2) || E'\\n\\n' || left(coalesce(u.answer, ''), $3)
         from agent_thread_turns u
         join agent_threads t on t.id = u.thread_id
         left join agent_turn_vectors v on v.run_id = u.run_id and v.model = $1
         where u.status = 'finished' and t.deleted_at is null and v.run_id is null
         order by u.created_at desc limit $4",
    )
    .bind(&embedder.model)
    .bind(EMBED_PROMPT_CHARS)
    .bind(EMBED_ANSWER_CHARS)
    .bind(EMBED_BATCH)
    .fetch_all(pool)
    .await?;
    if pending.is_empty() {
        return Ok(0);
    }
    let (runs, texts): (Vec<Uuid>, Vec<String>) = pending.into_iter().unzip();
    let embedded = embedder.provider.embed(texts).await?;
    ai_usage::record(
        pool,
        CallKind::Embeddings,
        "past chats · turns",
        &embedded.usage,
    )
    .await;
    let mut stored = 0;
    for (run, vector) in runs.iter().zip(embedded.vectors) {
        // A conversation purged while its turn was being embedded keeps nothing behind.
        let done = sqlx::query(
            "insert into agent_turn_vectors (run_id, model, embedding)
             select run_id, $2, $3 from agent_thread_turns where run_id = $1
             on conflict (run_id) do update
                set model = excluded.model, embedding = excluded.embedding, made_at = now()",
        )
        .bind(run)
        .bind(&embedder.model)
        .bind(Vector::from(vector))
        .execute(pool)
        .await?;
        stored += usize::try_from(done.rows_affected()).unwrap_or(0);
    }
    Ok(stored)
}

/// Starts embedding the turns that lack a vector, without making the caller wait. Nothing happens when searching by meaning
/// is not available (no key, switched off, the month's cap spent); a failure is logged and the next run tries again.
pub fn embed_in_background(pool: PgPool) {
    tokio::spawn(async move {
        let Some(embedder) = retrieval::configured_embedder(&pool).await else {
            return;
        };
        for _ in 0..EMBED_BATCHES {
            match embed_pending(&pool, &embedder).await {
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
