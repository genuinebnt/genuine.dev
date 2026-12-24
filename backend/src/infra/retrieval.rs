//! Hybrid search over the site's pages for the assistant (docs/AGENT-PLAN.md §9, §8.5): the words and the meaning of a
//! question are searched at the same time, the two rankings are fused by place, and each page comes back as the passage
//! that answers, with the anchor of its heading.
//!
//! The rankings and the pages come from a [`PageIndex`]. Meaning is the part that depends on an outside service, so it is best
//! effort: without it the words answer alone.
//!
//! Who may see what is decided by [`PageScope`], which is part of every question asked of the index. A passage is always cut
//! from the page as it is stored now, never from a stored chunk, so an embedding left over from an earlier text cannot be
//! quoted.

use std::time::Duration;

use agent_core::retrieval::{PASSAGE_MAX_CHARS, Section, best_passage, fuse, query_terms};
use agent_ports::stores::{NearPiece, PageIndex, PageScope, StoredPage};
use serde::Serialize;
use sqlx::PgPool;

use crate::app::ports::EmbeddingProvider;
use crate::domain::AiFeature;
use crate::error::AppError;
use crate::infra::ai::embeddings::{self, RigEmbeddingProvider};
use crate::infra::ai_usage::{self, Call};

/// How many pages the words may put forward before fusion.
const WORD_CANDIDATES: usize = 20;
/// How many chunks the meaning may put forward; several of one page count once.
const MEANING_CANDIDATES: usize = 40;
/// A question longer than this is cut before it is embedded or searched.
const MAX_QUESTION_CHARS: usize = 1_000;
/// Longer than this and the words answer alone: a slow embedding service must not stall a run.
const EMBED_TIMEOUT: Duration = Duration::from_secs(4);

/// What turns a question into a vector in the same space as the stored chunks.
pub struct QueryEmbedder<E> {
    pub provider: E,
    /// Only chunks embedded with this model are compared.
    pub model: String,
}

/// The configured embedding model, when the owner lets meaning be matched: `None` with no key, with the switch off or
/// with the monthly cap spent.
pub async fn configured_embedder(
    pool: &PgPool,
    call: Call,
) -> Option<QueryEmbedder<RigEmbeddingProvider>> {
    if let Err(error) = ai_usage::admit(pool, AiFeature::Passages).await {
        tracing::debug!(%error, "searching by words only");
        return None;
    }
    let settings = embeddings::load_settings(pool).await;
    embeddings::resolve_api_key(&settings)?;
    Some(QueryEmbedder {
        model: settings.model.clone(),
        provider: RigEmbeddingProvider::new(settings, call),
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

/// The `limit` pages that best answer `question` within `scope`, one passage each.
pub async fn passages<E: EmbeddingProvider>(
    index: &dyn PageIndex,
    question: &str,
    scope: PageScope,
    limit: usize,
    embedder: Option<&QueryEmbedder<E>>,
) -> Result<Found, AppError> {
    let question: String = question.trim().chars().take(MAX_QUESTION_CHARS).collect();
    let (by_words, (meaning, pieces)) = tokio::join!(
        index.by_words(&question, scope, WORD_CANDIDATES),
        nearest_by_meaning(index, &question, scope, embedder),
    );
    let by_words = by_words?;
    let by_meaning: Vec<String> = pieces.iter().map(|piece| piece.page.clone()).collect();

    let names: Vec<String> = fuse(&[&by_words, &by_meaning])
        .into_iter()
        .take(limit)
        .collect();
    let mut pages = index.pages(&names, scope).await?;
    pages.sort_by_key(|page| names.iter().position(|name| *name == page.name));
    let terms = query_terms(&question);
    let passages = pages
        .into_iter()
        .map(|page| {
            let near = pieces.iter().find(|piece| piece.page == page.name);
            passage_of(page, &terms, near.map(|piece| piece.text.as_str()))
        })
        .collect();
    Ok(Found { passages, meaning })
}

/// `question` as a vector, or `None` when the service failed or was slower than [`EMBED_TIMEOUT`].
pub async fn question_vector<E: EmbeddingProvider>(
    question: &str,
    embedder: &QueryEmbedder<E>,
) -> Option<Vec<f32>> {
    let asked = embedder.provider.embed(vec![question.to_owned()]);
    match tokio::time::timeout(EMBED_TIMEOUT, asked).await {
        Ok(Ok(mut embedded)) => embedded.vectors.pop(),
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

/// The pieces nearest the question's meaning. Every failure, the service's or the index's, is no pieces.
async fn nearest_by_meaning<E: EmbeddingProvider>(
    index: &dyn PageIndex,
    question: &str,
    scope: PageScope,
    embedder: Option<&QueryEmbedder<E>>,
) -> (Meaning, Vec<NearPiece>) {
    let Some(embedder) = embedder.filter(|_| !question.is_empty()) else {
        return (Meaning::Off, Vec::new());
    };
    let Some(vector) = question_vector(question, embedder).await else {
        return (Meaning::Failed, Vec::new());
    };
    match index
        .by_meaning(vector, &embedder.model, scope, MEANING_CANDIDATES)
        .await
    {
        Ok(pieces) => (Meaning::Used, pieces),
        Err(error) => {
            tracing::warn!(%error, "the meaning search failed; searching by words");
            (Meaning::Failed, Vec::new())
        }
    }
}

/// The page's best passage. A page matched by its title alone, with no words in its body, answers with its summary.
fn passage_of(page: StoredPage, terms: &[String], near: Option<&str>) -> Passage {
    let candidates: Vec<Section> = page
        .sections
        .into_iter()
        .flat_map(|section| section.passages(PASSAGE_MAX_CHARS))
        .collect();
    let (anchor, section, text) = match best_passage(&candidates, terms, near) {
        Some(best) => (best.anchor.clone(), best.heading.clone(), best.text.clone()),
        None => (None, None, page.summary),
    };
    Passage {
        url: match anchor {
            Some(anchor) => format!("{}#{anchor}", page.address),
            None => page.address,
        },
        title: page.title,
        slug: page.name,
        kind: page.kind,
        status: page.status,
        section,
        text,
    }
}
