//! The site's pages as the assistant looks things up in them (docs/AGENT-PLAN.md §71.1): `agent_ports::stores::PageIndex` over
//! `documents` and `document_embeddings`. The words are Postgres full text, with trigram spelling when nothing matches; the
//! meaning is the embedded chunks.

use agent_core::retrieval::Section;
use agent_ports::BoxFuture;
use agent_ports::stores::{NearPiece, PageIndex, PageScope, StoreFailed, StoredPage};
use sqlx::PgPool;

use crate::domain::search::{any_word_tsquery, fuzzy_phrase};
use crate::domain::{Kind, public_path};
use crate::infra::{embeddings_repo, search_text};

/// Below this word similarity a "close match" is a different word, not a typo (as reader search has it).
const CLOSE_MATCH_MIN_SIMILARITY: f32 = 0.4;

/// The pages in this app's database.
#[derive(Clone)]
pub struct PgPageIndex {
    pool: PgPool,
}

impl PgPageIndex {
    /// Reads through `pool`.
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

fn failed(error: impl std::fmt::Display) -> StoreFailed {
    StoreFailed(error.to_string())
}

fn at_most(most: usize) -> i64 {
    i64::try_from(most).unwrap_or(i64::MAX)
}

/// Slugs by full text, any word counting and pages holding all of them first; by close spelling when no word matches.
async fn ranked_by_words(
    pool: &PgPool,
    question: &str,
    scope: PageScope,
    most: usize,
) -> Result<Vec<String>, sqlx::Error> {
    let every = scope == PageScope::EveryPage;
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
            .bind(at_most(most))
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
        .bind(at_most(most))
        .fetch_all(pool)
        .await?;
    }
    Ok(slugs)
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

impl PageRow {
    /// The page with its address: the public one, whose headings can be linked to, or the editor for a page no reader can open.
    /// `None` for a published page with no address of its own (a wiki page outside a book).
    fn stored(self) -> Option<StoredPage> {
        let sections = search_text::sections(&self.body_html);
        let (address, sections) = if self.status == "published" {
            let address = public_path(Kind::parse(&self.kind)?, &self.slug, &self.metadata)?;
            (address, sections)
        } else {
            let unlinked = |section| Section {
                anchor: None,
                ..section
            };
            let address = format!("/admin/edit/{}", self.slug);
            (address, sections.into_iter().map(unlinked).collect())
        };
        Some(StoredPage {
            name: self.slug,
            kind: self.kind,
            title: self.title,
            summary: self.summary.unwrap_or_default(),
            status: self.status,
            address,
            sections,
        })
    }
}

impl PageIndex for PgPageIndex {
    fn by_words<'a>(
        &'a self,
        question: &'a str,
        scope: PageScope,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<String>, StoreFailed>> {
        Box::pin(async move {
            ranked_by_words(&self.pool, question, scope, most)
                .await
                .map_err(failed)
        })
    }

    fn by_meaning<'a>(
        &'a self,
        meaning: Vec<f32>,
        model: &'a str,
        scope: PageScope,
        most: usize,
    ) -> BoxFuture<'a, Result<Vec<NearPiece>, StoreFailed>> {
        Box::pin(async move {
            let chunks =
                embeddings_repo::nearest_chunks(&self.pool, meaning, model, at_most(most), scope)
                    .await
                    .map_err(failed)?;
            Ok(chunks
                .into_iter()
                .map(|chunk| NearPiece {
                    page: chunk.document_slug,
                    text: chunk.chunk_text,
                })
                .collect())
        })
    }

    fn pages<'a>(
        &'a self,
        names: &'a [String],
        scope: PageScope,
    ) -> BoxFuture<'a, Result<Vec<StoredPage>, StoreFailed>> {
        Box::pin(async move {
            let rows: Vec<PageRow> = sqlx::query_as(
                "select slug, kind, title, summary, status, metadata, body_html \
                 from documents where slug = any($1) and ($2 or status = 'published')",
            )
            .bind(names)
            .bind(scope == PageScope::EveryPage)
            .fetch_all(&self.pool)
            .await
            .map_err(failed)?;
            Ok(rows.into_iter().filter_map(PageRow::stored).collect())
        })
    }
}
