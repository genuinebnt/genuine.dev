//! `[[wikilink]]` resolution and persistence (ADR-032).
//!
//! Two halves of the same feature: [`SlugIndex`] is the in-memory lookup the
//! renderer resolves links against, and [`PgDocumentLinkRepository`] stores
//! the edges a render found so backlinks and `/graph` can read them back.

use std::collections::HashMap;

use sqlx::PgPool;
use uuid::Uuid;

use crate::app::ports::{DocumentLinkRepository, LinkTarget, LinkTargets, WikiLinkRef};
use crate::domain::{Document, Kind, public_path};
use crate::error::AppError;

/// Every linkable document, keyed by slug — the corpus a render resolves
/// `[[wikilinks]]` against.
///
/// Built once per render pass rather than queried per link: a document with
/// thirty wikilinks would otherwise be thirty round trips, and the caller
/// already has to load the corpus for other reasons (seeding is about to
/// insert it; a save needs the target's title anyway).
///
/// Drafts are included deliberately. A garden is written by linking forward:
/// the target usually exists as a draft before the referring page is
/// published, and rendering that link as a dead stub until publish day would
/// make the author's own preview lie to them. Whether the target is *visible*
/// is the reader-facing routes' call, not the renderer's.
pub struct SlugIndex {
    targets: HashMap<String, LinkTarget>,
}

impl SlugIndex {
    pub fn new(
        documents: impl IntoIterator<Item = (String, Kind, String, serde_json::Value)>,
    ) -> Self {
        let targets = documents
            .into_iter()
            .filter_map(|(slug, kind, title, metadata)| {
                let href = public_path(kind, &slug, &metadata)?;
                Some((slug, LinkTarget { href, title }))
            })
            .collect();
        Self { targets }
    }

    pub fn from_documents<'a>(documents: impl IntoIterator<Item = &'a Document>) -> Self {
        Self::new(documents.into_iter().map(|doc| {
            (
                doc.slug.clone(),
                doc.kind,
                doc.title.clone(),
                doc.metadata.clone(),
            )
        }))
    }
}

impl LinkTargets for SlugIndex {
    fn resolve(&self, slug: &str) -> Option<LinkTarget> {
        self.targets.get(slug).map(|target| LinkTarget {
            href: target.href.clone(),
            title: target.title.clone(),
        })
    }
}

/// Loads every document's linkable identity — slug, kind, title, and the
/// metadata `public_path` needs to route it. Deliberately not the full
/// `Document`: bodies are the bulk of the table and none of them are read
/// here.
pub async fn load_slug_index(pool: &PgPool) -> Result<SlugIndex, AppError> {
    let rows: Vec<(String, String, String, serde_json::Value)> =
        sqlx::query_as("select slug, kind, title, metadata from documents")
            .fetch_all(pool)
            .await?;

    Ok(SlugIndex::new(rows.into_iter().filter_map(
        |(slug, kind, title, metadata)| Some((slug, Kind::parse(&kind)?, title, metadata)),
    )))
}

pub struct PgDocumentLinkRepository {
    pool: PgPool,
}

impl PgDocumentLinkRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl DocumentLinkRepository for PgDocumentLinkRepository {
    async fn replace_outgoing(
        &self,
        from_document_id: Uuid,
        links: &[WikiLinkRef],
    ) -> Result<(), AppError> {
        // Delete-then-insert in one transaction: a save that removed the last
        // link on a page must leave no rows behind, and a reader hitting
        // backlinks mid-save must never see the empty window between the two
        // statements.
        let mut tx = self.pool.begin().await?;
        sqlx::query("delete from document_links where from_document_id = $1")
            .bind(from_document_id)
            .execute(&mut *tx)
            .await?;

        for link in links {
            sqlx::query(
                "insert into document_links (from_document_id, to_slug, label) \
                 values ($1, $2, $3) on conflict do nothing",
            )
            .bind(from_document_id)
            .bind(&link.target_slug)
            .bind(&link.label)
            .execute(&mut *tx)
            .await?;
        }

        tx.commit().await?;
        Ok(())
    }

    async fn slugs_linking_to(&self, to_slug: &str) -> Result<Vec<String>, AppError> {
        let rows: Vec<(String,)> = sqlx::query_as(
            "select d.slug from document_links l \
             join documents d on d.id = l.from_document_id \
             where l.to_slug = $1",
        )
        .bind(to_slug)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(|(slug,)| slug).collect())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn index() -> SlugIndex {
        SlugIndex::new([
            (
                "ownership".to_owned(),
                Kind::Wiki,
                "Ownership".to_owned(),
                serde_json::json!({ "wiki": { "book": "rust" } }),
            ),
            (
                "orphan-chapter".to_owned(),
                Kind::Wiki,
                "Orphan".to_owned(),
                serde_json::json!({}),
            ),
            (
                "hello".to_owned(),
                Kind::Post,
                "Hello".to_owned(),
                serde_json::json!({}),
            ),
        ])
    }

    #[test]
    fn resolves_a_slug_to_its_public_path_and_title() {
        let target = index().resolve("ownership").unwrap();
        assert_eq!(target.href, "/wiki/rust/ownership");
        assert_eq!(target.title, "Ownership");
    }

    #[test]
    fn skips_a_document_with_no_public_path() {
        // A wiki chapter with no book has no URL, so linking to it can't
        // produce an href — it must stay unresolved rather than link to `/`.
        assert!(index().resolve("orphan-chapter").is_none());
    }

    #[test]
    fn unknown_slug_does_not_resolve() {
        assert!(index().resolve("never-written").is_none());
    }
}
