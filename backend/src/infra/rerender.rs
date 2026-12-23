//! Brings stored documents up to the current renderer.
//!
//! A document's HTML, search text, links, code blocks and claims are rendered once, at
//! save. A renderer change would leave every stored page as the old renderer
//! made it until its next edit, so startup re-renders the corpus whenever
//! [`RENDERER_VERSION`] differs from the version it was last rendered with.

use sqlx::PgPool;
use uuid::Uuid;

use render::Renderer;

use crate::cpu;
use crate::infra::search_text::reader_text;

use crate::app::ports::{DocumentIndexRepository, SiteSettingsRepository};
use crate::error::AppError;
use crate::infra::document_index::PgDocumentIndexRepository;
use crate::infra::links::load_slug_index;
use crate::infra::repo::PgSiteSettingsRepository;
use render::{MarkdownRenderer, RENDERER_VERSION};

const SETTINGS_KEY: &str = "renderer_version";

/// Runs in the background so a re-render never delays startup; until it
/// finishes, readers see the pages as the previous renderer made them.
pub fn spawn_refresh(pool: PgPool) {
    tokio::spawn(async move {
        if let Err(err) = refresh_if_renderer_changed(&pool).await {
            tracing::error!(error = %err, "re-rendering the corpus failed");
        }
    });
}

async fn refresh_if_renderer_changed(pool: &PgPool) -> Result<(), AppError> {
    let settings = PgSiteSettingsRepository::new(pool.clone());
    let rendered_with = settings.get(SETTINGS_KEY).await?.and_then(|v| v.as_i64());
    if rendered_with == Some(RENDERER_VERSION) {
        return Ok(());
    }

    let renderer = MarkdownRenderer::new();
    let targets = load_slug_index(pool).await?;
    let index = PgDocumentIndexRepository::new(pool.clone());
    let documents: Vec<(Uuid, String)> = sqlx::query_as("select id, body_markdown from documents")
        .fetch_all(pool)
        .await?;
    for (id, markdown) in &documents {
        let rendered = cpu::in_place(|| renderer.render(markdown, &targets));
        // Not `upsert`: this isn't an edit, so `updated_at` stays as the author left it.
        sqlx::query(
            "update documents set body_html = $2, search_text = $3, reading_min = $4 where id = $1",
        )
        .bind(id)
        .bind(&rendered.html)
        .bind(reader_text(&rendered.html))
        .bind(rendered.reading_min)
        .execute(pool)
        .await?;
        index.replace_outgoing(*id, &rendered.links).await?;
        index
            .replace_code_blocks(*id, &rendered.code_blocks)
            .await?;
        index
            .replace_claims(*id, &cpu::in_place(|| render::claims::extract(markdown)))
            .await?;
    }

    settings
        .put(SETTINGS_KEY, &serde_json::json!(RENDERER_VERSION))
        .await?;
    tracing::info!(
        documents = documents.len(),
        version = RENDERER_VERSION,
        "re-rendered the corpus for a new renderer"
    );
    Ok(())
}
