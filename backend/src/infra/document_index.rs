//! Postgres storage for what a render found: `[[wikilink]]` edges, code blocks and the claims a body makes.

use sqlx::PgPool;
use uuid::Uuid;

use render::claims::{Claim, ClaimKind};
use render::{CodeBlock, WikiLinkRef};

use crate::app::ports::{DocumentIndexRepository, IndexedClaim};
use crate::error::AppError;

pub struct PgDocumentIndexRepository {
    pool: PgPool,
}

impl PgDocumentIndexRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl DocumentIndexRepository for PgDocumentIndexRepository {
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

    async fn replace_code_blocks(
        &self,
        document_id: Uuid,
        blocks: &[CodeBlock],
    ) -> Result<(), AppError> {
        // Same delete-then-insert in one transaction as the links above.
        let mut tx = self.pool.begin().await?;
        sqlx::query("delete from document_code_blocks where document_id = $1")
            .bind(document_id)
            .execute(&mut *tx)
            .await?;
        for (position, block) in (0_i32..).zip(blocks) {
            sqlx::query(
                "insert into document_code_blocks (document_id, position, language, filename, code) \
                 values ($1, $2, $3, $4, $5)",
            )
            .bind(document_id)
            .bind(position)
            .bind(&block.language)
            .bind(&block.filename)
            .bind(&block.code)
            .execute(&mut *tx)
            .await?;
        }
        tx.commit().await?;
        Ok(())
    }

    async fn replace_claims(&self, document_id: Uuid, claims: &[Claim]) -> Result<(), AppError> {
        // Same delete-then-insert in one transaction as the links above.
        let mut tx = self.pool.begin().await?;
        sqlx::query("delete from document_claims where document_id = $1")
            .bind(document_id)
            .execute(&mut *tx)
            .await?;
        for claim in claims {
            // The same sentence twice has the same id: one row is enough to compare against.
            sqlx::query(
                "insert into document_claims \
                 (document_id, claim_id, kind, claim_text, figures, cited, paragraph, line) \
                 values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict do nothing",
            )
            .bind(document_id)
            .bind(&claim.id)
            .bind(claim.kind.as_str())
            .bind(&claim.text)
            .bind(&claim.figures)
            .bind(&claim.cited)
            .bind(i32::try_from(claim.paragraph).unwrap_or(i32::MAX))
            .bind(i32::try_from(claim.line).unwrap_or(i32::MAX))
            .execute(&mut *tx)
            .await?;
        }
        tx.commit().await?;
        Ok(())
    }

    async fn published_claims_except(&self, own_slug: &str) -> Result<Vec<IndexedClaim>, AppError> {
        let rows: Vec<ClaimRow> = sqlx::query_as(
            "select d.slug, d.title, c.claim_id, c.kind, c.claim_text, c.figures, c.cited, c.paragraph, c.line \
             from document_claims c \
             join documents d on d.id = c.document_id \
             where d.status = 'published' and d.slug <> $1 \
             order by d.slug, c.paragraph, c.claim_id",
        )
        .bind(own_slug)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows
            .into_iter()
            .filter_map(ClaimRow::into_indexed)
            .collect())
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

#[derive(sqlx::FromRow)]
struct ClaimRow {
    slug: String,
    title: String,
    claim_id: String,
    kind: String,
    claim_text: String,
    figures: Vec<String>,
    cited: Vec<String>,
    paragraph: i32,
    line: i32,
}

impl ClaimRow {
    /// `None` for a kind this build does not know (a row written by a newer one): skipping it is safer than guessing.
    fn into_indexed(self) -> Option<IndexedClaim> {
        let kind = ClaimKind::from_name(&self.kind)?;
        Some(IndexedClaim {
            slug: self.slug,
            title: self.title,
            claim: Claim {
                id: self.claim_id,
                kind,
                text: self.claim_text,
                figures: self.figures,
                cited: self.cited,
                paragraph: usize::try_from(self.paragraph).unwrap_or_default(),
                line: usize::try_from(self.line).unwrap_or_default(),
            },
        })
    }
}
