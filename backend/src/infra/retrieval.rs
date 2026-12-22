//! Hybrid search over the site's pages for the assistant (docs/AGENT-PLAN.md §9, §8.5): the words and the meaning of a
//! question are searched at the same time, the two rankings are fused by place, and each page comes back as the passage
//! that answers, with the anchor of its heading.
//!
//! The words are Postgres full text (trigram spelling when nothing matches); the meaning is the embedded chunks. Meaning is
//! the part that depends on an outside service, so it is best effort: without it the words answer alone.
//!
//! Who may see what is decided by [`Scope`], which is part of every query here. A passage is always cut from the page as it
//! is stored now, never from a stored chunk, so an embedding left over from an earlier text cannot be quoted.

use std::time::Duration;

use serde::Serialize;
use sqlx::PgPool;

use crate::app::ports::EmbeddingProvider;
use crate::domain::retrieval::{PASSAGE_MAX_CHARS, Section, best_passage, fuse, query_terms};
use crate::domain::search::{any_word_tsquery, fuzzy_phrase};
use crate::domain::{AiFeature, Kind, public_path};
use crate::error::AppError;
use crate::infra::ai::embeddings::{self, RigEmbeddingProvider};
use crate::infra::ai_usage::{self, CallKind};
use crate::infra::embeddings_repo::{self, RetrievedChunk, Scope};
use crate::infra::search_text;

/// How many pages the words may put forward before fusion.
const WORD_CANDIDATES: i64 = 20;
/// How many chunks the meaning may put forward; several of one page count once.
const MEANING_CANDIDATES: i64 = 40;
/// A question longer than this is cut before it is embedded or searched.
const MAX_QUESTION_CHARS: usize = 1_000;
/// Longer than this and the words answer alone: a slow embedding service must not stall a run.
const EMBED_TIMEOUT: Duration = Duration::from_secs(4);
/// Below this word similarity a "close match" is a different word, not a typo (as reader search has it).
const CLOSE_MATCH_MIN_SIMILARITY: f32 = 0.4;

/// What turns a question into a vector in the same space as the stored chunks.
pub struct QueryEmbedder<E> {
    pub provider: E,
    /// Only chunks embedded with this model are compared.
    pub model: String,
}

/// The configured embedding model, when the owner lets meaning be matched: `None` with no key, with the switch off or
/// with the monthly cap spent.
pub async fn configured_embedder(pool: &PgPool) -> Option<QueryEmbedder<RigEmbeddingProvider>> {
    if let Err(error) = ai_usage::admit(pool, AiFeature::Passages).await {
        tracing::debug!(%error, "searching by words only");
        return None;
    }
    let settings = embeddings::load_settings(pool).await;
    embeddings::resolve_api_key(&settings)?;
    Some(QueryEmbedder {
        model: settings.model.clone(),
        provider: RigEmbeddingProvider::new(settings),
    })
}

/// Whether meaning took part in a search.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Meaning {
    Used,
    /// No embedding model is available (no key, switched off, or the monthly cap is spent).
    Off,
    /// One is, and it did not answer in time or at all.
    Failed,
}

/// A stretch of one page that answers the question.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Passage {
    pub title: String,
    pub slug: String,
    pub kind: String,
    /// "published", or what keeps a page private ("draft", "scheduled"). Only an owner's search returns the latter.
    pub status: String,
    /// Where to read it: the public address with the heading's anchor, or the editor for a page no reader can open.
    pub url: String,
    /// The heading it sits under; `None` for a page's opening.
    pub section: Option<String>,
    pub text: String,
}

/// What a search found, best first.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Found {
    pub passages: Vec<Passage>,
    pub meaning: Meaning,
}

#[derive(sqlx::FromRow)]
struct PageRow {
    slug: String,
    kind: String,
    title: String,
    summary: Option<String>,
    status: String,
    metadata: serde_json::Value,
    body_html: String,
}

/// The `limit` pages that best answer `question` within `scope`, one passage each.
pub async fn passages<E: EmbeddingProvider>(
    pool: &PgPool,
    question: &str,
    scope: Scope,
    limit: usize,
    embedder: Option<&QueryEmbedder<E>>,
) -> Result<Found, AppError> {
    let question: String = question.trim().chars().take(MAX_QUESTION_CHARS).collect();
    let (by_words, (meaning, chunks)) = tokio::join!(
        ranked_by_words(pool, &question, scope),
        nearest_by_meaning(pool, &question, scope, embedder),
    );
    let by_words = by_words?;
    let by_meaning: Vec<String> = chunks
        .iter()
        .map(|chunk| chunk.document_slug.clone())
        .collect();

    let slugs: Vec<String> = fuse(&[&by_words, &by_meaning])
        .into_iter()
        .take(limit)
        .collect();
    let pages = pages(pool, &slugs, scope).await?;
    let terms = query_terms(&question);
    let passages = slugs
        .iter()
        .filter_map(|slug| pages.iter().find(|page| &page.slug == slug))
        .filter_map(|page| {
            let near = chunks
                .iter()
                .find(|chunk| chunk.document_slug == page.slug)
                .map(|chunk| chunk.chunk_text.as_str());
            passage_of(page, &terms, near)
        })
        .collect();
    Ok(Found { passages, meaning })
}

/// Slugs by full text, any word counting and pages holding all of them first; by close spelling when no word matches.
async fn ranked_by_words(
    pool: &PgPool,
    question: &str,
    scope: Scope,
) -> Result<Vec<String>, AppError> {
    let every = scope == Scope::EveryDocument;
    let mut slugs: Vec<String> = match any_word_tsquery(question) {
        Some(any) => {
            sqlx::query_scalar(
                "select slug from documents, \
                        (select to_tsquery('english', $1) as any_word, plainto_tsquery('english', $2) as all_words) q \
                 where ($3 or status = 'published') and search_tsv @@ q.any_word \
                 order by (search_tsv @@ q.all_words) desc, ts_rank_cd(search_tsv, q.any_word, 1) desc, \
                          published_at desc nulls last \
                 limit $4",
            )
            .bind(any)
            .bind(question)
            .bind(every)
            .bind(WORD_CANDIDATES)
            .fetch_all(pool)
            .await?
        }
        None => Vec::new(),
    };
    if slugs.is_empty()
        && let Some(phrase) = fuzzy_phrase(question)
    {
        slugs = sqlx::query_scalar(
            "select slug from documents, \
                  lateral (select word_similarity($1, lower(title)) as in_title, \
                                  word_similarity($1, lower(search_text)) as in_text) sim \
             where ($2 or status = 'published') and greatest(sim.in_title, sim.in_text) >= $3 \
             order by sim.in_title desc, sim.in_text desc, published_at desc nulls last \
             limit $4",
        )
        .bind(phrase)
        .bind(every)
        .bind(CLOSE_MATCH_MIN_SIMILARITY)
        .bind(WORD_CANDIDATES)
        .fetch_all(pool)
        .await?;
    }
    Ok(slugs)
}

/// `question` as a vector, or `None` when the service failed or was slower than [`EMBED_TIMEOUT`]. `label` names the search
/// in the usage log.
pub async fn question_vector<E: EmbeddingProvider>(
    pool: &PgPool,
    question: &str,
    embedder: &QueryEmbedder<E>,
    label: &str,
) -> Option<Vec<f32>> {
    let asked = embedder.provider.embed(vec![question.to_owned()]);
    match tokio::time::timeout(EMBED_TIMEOUT, asked).await {
        Ok(Ok(mut embedded)) => {
            ai_usage::record(pool, CallKind::Embeddings, label, &embedded.usage).await;
            embedded.vectors.pop()
        }
        Ok(Err(error)) => {
            tracing::warn!(%error, "the question could not be embedded; searching by words");
            None
        }
        Err(_) => {
            tracing::warn!("embedding the question took too long; searching by words");
            None
        }
    }
}

/// The chunks nearest the question's meaning. Every failure, the service's or the query's, is no chunks.
async fn nearest_by_meaning<E: EmbeddingProvider>(
    pool: &PgPool,
    question: &str,
    scope: Scope,
    embedder: Option<&QueryEmbedder<E>>,
) -> (Meaning, Vec<RetrievedChunk>) {
    let Some(embedder) = embedder.filter(|_| !question.is_empty()) else {
        return (Meaning::Off, Vec::new());
    };
    let Some(vector) = question_vector(pool, question, embedder, "retrieval · question").await
    else {
        return (Meaning::Failed, Vec::new());
    };
    match embeddings_repo::nearest_chunks(pool, vector, &embedder.model, MEANING_CANDIDATES, scope)
        .await
    {
        Ok(chunks) => (Meaning::Used, chunks),
        Err(error) => {
            tracing::warn!(%error, "the meaning search failed; searching by words");
            (Meaning::Failed, Vec::new())
        }
    }
}

/// The pages behind `slugs`. The scope is asked again: a page unpublished since it was ranked is not returned.
async fn pages(pool: &PgPool, slugs: &[String], scope: Scope) -> Result<Vec<PageRow>, AppError> {
    Ok(sqlx::query_as(
        "select slug, kind, title, summary, status, metadata, body_html \
         from documents where slug = any($1) and ($2 or status = 'published')",
    )
    .bind(slugs)
    .bind(scope == Scope::EveryDocument)
    .fetch_all(pool)
    .await?)
}

/// The page's best passage. A page matched by its title alone, with no words in its body, answers with its summary.
fn passage_of(page: &PageRow, terms: &[String], near: Option<&str>) -> Option<Passage> {
    let candidates: Vec<Section> = search_text::sections(&page.body_html)
        .into_iter()
        .flat_map(|section| section.passages(PASSAGE_MAX_CHARS))
        .collect();
    let (anchor, section, text) = match best_passage(&candidates, terms, near) {
        Some(best) => (best.anchor.clone(), best.heading.clone(), best.text.clone()),
        None => (None, None, page.summary.clone().unwrap_or_default()),
    };
    let address = Kind::parse(&page.kind)
        .filter(|_| page.status == "published")
        .and_then(|kind| public_path(kind, &page.slug, &page.metadata));
    let url = match (address, &anchor) {
        (Some(path), Some(anchor)) => format!("{path}#{anchor}"),
        (Some(path), None) => path,
        // A published page with no address of its own (a wiki page outside a book) has nowhere to send a reader.
        (None, _) if page.status == "published" => return None,
        (None, _) => format!("/admin/edit/{}", page.slug),
    };
    Some(Passage {
        title: page.title.clone(),
        slug: page.slug.clone(),
        kind: page.kind.clone(),
        status: page.status.clone(),
        url,
        section,
        text,
    })
}
