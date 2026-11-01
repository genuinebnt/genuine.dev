//! Postgres storage for what a render found: `[[wikilink]]` edges and code blocks.

use sqlx::PgPool;
use uuid::Uuid;

use render::{CodeBlock, WikiLinkRef};

use crate::app::ports::DocumentIndexRepository;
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
