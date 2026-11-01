//! Assembles a document's public detail view — adjacency (prev/next), related
//! posts, series neighbors and backlinks — out of `api::content`'s
//! handler bodies, mirroring `document_use_cases.rs` (see
//! `docs/ROADMAP.md` §13 "Known gap: full hexagonal refactor").

use crate::app::ports::{AdjacentDoc, Backlink, DocumentAdjacencyRepository};
use crate::domain::{Document, Kind};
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
        Ok(DocumentDetail {
            doc,
            prev,
            next,
            related,
            backlinks,
            series_prev,
            series_next,
        })
    }
}
