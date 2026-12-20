//! Assembles a document's public detail view — adjacency (prev/next), related
//! posts, series neighbors and backlinks — out of `api::content`'s
//! handler bodies, mirroring `document_use_cases.rs` (see
//! `docs/ROADMAP.md` §13 "Known gap: full hexagonal refactor").

use crate::app::ports::{AdjacentDoc, Backlink, DocumentAdjacencyRepository};
use crate::domain::{Document, Kind, Related};
use crate::error::AppError;

/// A document plus every navigation link its detail page can show. Kept
/// separate from `Document` itself — these links aren't part of the document,
/// they're derived from its relationship to the rest of the corpus at read time.
pub struct DocumentDetail {
    pub doc: Document,
    pub prev: Option<AdjacentDoc>,
    pub next: Option<AdjacentDoc>,
    pub related: Vec<Related>,
    /// Documents whose body links here with `[[this-slug]]` — the reverse of
    /// the links in this document's own body (ADR-032).
    pub backlinks: Vec<Backlink>,
    pub series_prev: Option<AdjacentDoc>,
    pub series_next: Option<AdjacentDoc>,
    /// What the author says to read before this one (`metadata.readFirst`), published documents only.
    pub read_first: Vec<Backlink>,
}

/// Most "read first" links a document shows: more than this is a reading list, not a prerequisite.
const READ_FIRST_LIMIT: usize = 4;

/// The slugs named in `metadata.readFirst`, without this document's own, duplicates or blanks.
fn read_first_slugs(metadata: &serde_json::Value, own_slug: &str) -> Vec<String> {
    let mut slugs: Vec<String> = Vec::new();
    for value in metadata
        .get("readFirst")
        .and_then(|v| v.as_array())
        .into_iter()
        .flatten()
    {
        let Some(slug) = value.as_str().map(str::trim) else {
            continue;
        };
        if !slug.is_empty() && slug != own_slug && !slugs.iter().any(|seen| seen == slug) {
            slugs.push(slug.to_owned());
        }
    }
    slugs.truncate(READ_FIRST_LIMIT);
    slugs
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
        // Posts get prev/next, related posts and series links. Pages have no adjacency.
        let (prev, next) = match doc.kind {
            Kind::Post => {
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
        let read_first = self
            .adjacency
            .published_by_slugs(&read_first_slugs(&doc.metadata, &doc.slug))
            .await?;
        Ok(DocumentDetail {
            doc,
            prev,
            next,
            related,
            backlinks,
            series_prev,
            series_next,
            read_first,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::read_first_slugs;
    use serde_json::json;

    #[test]
    fn read_first_drops_itself_blanks_and_duplicates() {
        let metadata = json!({ "readFirst": ["a", " a ", "", "me", "b", 7] });
        assert_eq!(read_first_slugs(&metadata, "me"), vec!["a", "b"]);
    }

    #[test]
    fn read_first_is_capped_and_absent_means_none() {
        let metadata = json!({ "readFirst": ["a", "b", "c", "d", "e"] });
        assert_eq!(read_first_slugs(&metadata, "x").len(), 4);
        assert!(read_first_slugs(&json!({}), "x").is_empty());
    }
}
