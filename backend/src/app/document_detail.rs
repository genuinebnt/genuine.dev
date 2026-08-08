//! Assembles a document's public detail view — adjacency (prev/next), related
//! posts, series neighbors, and wiki-book neighbors — out of `api::content`'s
//! handler bodies, mirroring `document_use_cases.rs` (see
//! `docs/ROADMAP.md` §13 "Known gap: full hexagonal refactor").

use crate::app::ports::{AdjacentDoc, Backlink, DocumentAdjacencyRepository};
use crate::domain::{Document, Kind, build_tree, dfs_flatten};
use crate::error::AppError;

/// A document plus every navigation link its detail page can show. Kept
/// separate from `Document` itself — these links aren't part of the document,
/// they're derived from its relationship to the rest of the corpus at read time.
pub struct DocumentDetail {
    pub doc: Document,
    pub prev: Option<AdjacentDoc>,
    pub next: Option<AdjacentDoc>,
    pub related: Vec<AdjacentDoc>,
    /// Documents whose body links here with `[[this-slug]]` — the reverse of
    /// the links in this document's own body (ADR-032).
    pub backlinks: Vec<Backlink>,
    pub series_prev: Option<AdjacentDoc>,
    pub series_next: Option<AdjacentDoc>,
    pub wiki_prev: Option<AdjacentDoc>,
    pub wiki_next: Option<AdjacentDoc>,
}

/// Shared by the public detail endpoint and the admin draft-preview endpoint,
/// so both render a document identically.
pub struct AssembleDocumentDetail<'a, A> {
    adjacency: &'a A,
}

impl<'a, A> AssembleDocumentDetail<'a, A>
where
    A: DocumentAdjacencyRepository,
{
    pub fn new(adjacency: &'a A) -> Self {
        Self { adjacency }
    }

    pub async fn execute(&self, doc: Document) -> Result<DocumentDetail, AppError> {
        // Posts and projects both get prev/next within their own kind; related
        // posts and series links stay post-only. Pages have no adjacency.
        let (prev, next) = match doc.kind {
            Kind::Post | Kind::Project => {
                self.adjacency
                    .adjacent(&doc.slug, doc.kind.as_str())
                    .await?
            }
            _ => (None, None),
        };
        let (related, series_prev, series_next) = if doc.kind == Kind::Post {
            let related = self.adjacency.related_posts(&doc.slug, 4).await?;
            let (series_prev, series_next) = self.adjacency.series_neighbors(&doc.slug).await?;
            (related, series_prev, series_next)
        } else {
            (vec![], None, None)
        };
        // Every kind can be linked to, so backlinks aren't gated on kind the
        // way related/series are.
        let backlinks = self.adjacency.backlinks(&doc.slug).await?;
        let (wiki_prev, wiki_next) = if doc.kind == Kind::Wiki {
            self.wiki_neighbors(&doc).await?
        } else {
            (None, None)
        };
        Ok(DocumentDetail {
            doc,
            prev,
            next,
            related,
            backlinks,
            series_prev,
            series_next,
            wiki_prev,
            wiki_next,
        })
    }

    /// Book-wide prev/next in depth-first reading order. Unlike series' flat
    /// `part` comparison, DFS order isn't a sortable SQL column, so this
    /// fetches the whole book flat (one query) and walks the tree in
    /// process — the codebase has no recursive CTEs, and a book's chapter
    /// count is small enough that this is simpler than one.
    async fn wiki_neighbors(
        &self,
        doc: &Document,
    ) -> Result<(Option<AdjacentDoc>, Option<AdjacentDoc>), AppError> {
        let Some(book) = doc
            .metadata
            .get("wiki")
            .and_then(|w| w.get("book"))
            .and_then(|b| b.as_str())
        else {
            return Ok((None, None));
        };
        let pages = self.adjacency.wiki_book_pages(book).await?;
        let tree = build_tree(pages);
        let flat = dfs_flatten(&tree);
        let Some(idx) = flat.iter().position(|n| n.slug == doc.slug) else {
            return Ok((None, None));
        };
        let prev = idx
            .checked_sub(1)
            .and_then(|i| flat.get(i))
            .map(|n| AdjacentDoc {
                slug: n.slug.clone(),
                title: n.title.clone(),
            });
        let next = flat.get(idx + 1).map(|n| AdjacentDoc {
            slug: n.slug.clone(),
            title: n.title.clone(),
        });
        Ok((prev, next))
    }
}
