//! The AuthorTools import: a gist, a notebook or a Markdown file becomes a new draft.

use axum::Json;
use axum::extract::State;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::document_use_cases::{ImportDraft, SaveDocument};
use crate::domain::{ImportedDraft, from_gist, from_markdown, from_notebook, gist_id};
use crate::infra::cache::SharedContentRepo;
use crate::infra::document_index::PgDocumentIndexRepository;
use crate::infra::gist::fetch_gist;
use crate::infra::links::load_slug_index;
use crate::infra::notifications::NotificationHub;
use crate::infra::repo::{PgMediaRepository, PgRevisionRepository};
use crate::infra::storage::LocalDiskStorage;
use render::MarkdownRenderer;

/// Where the draft comes from. A file is read in the browser and sent as text, so the
/// server never handles an upload it would only parse and throw away.
#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum ImportReq {
    Gist { url: String },
    Notebook { name: String, content: String },
    Markdown { name: String, content: String },
}

#[derive(Serialize)]
pub struct ImportOut {
    slug: String,
    title: String,
    headings: usize,
    code_blocks: usize,
    paragraphs: usize,
    figures: usize,
}

pub async fn import(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    State(hub): State<NotificationHub>,
    Json(req): Json<ImportReq>,
) -> Result<Json<ImportOut>, ApiError> {
    let draft = read_source(req).await?;
    let renderer = MarkdownRenderer::new();
    let revision_repo = PgRevisionRepository::new(pool.clone());
    let link_repo = PgDocumentIndexRepository::new(pool.clone());
    let storage = LocalDiskStorage::new(crate::config::upload_dir());
    let media = PgMediaRepository::new(pool.clone());
    let targets = load_slug_index(&pool).await?;
    let save = SaveDocument::new(content_repo.as_ref(), &renderer, &revision_repo, &link_repo);
    let imported = ImportDraft::new(save, &storage, &media)
        .execute(draft, &targets)
        .await?;

    crate::api::admin::spawn_reembed(&pool, &hub, &imported.doc);
    Ok(Json(ImportOut {
        slug: imported.doc.slug,
        title: imported.doc.title,
        headings: imported.counts.headings,
        code_blocks: imported.counts.code_blocks,
        paragraphs: imported.counts.paragraphs,
        figures: imported.counts.figures,
    }))
}

async fn read_source(req: ImportReq) -> Result<ImportedDraft, ApiError> {
    Ok(match req {
        ImportReq::Gist { url } => {
            let (description, files) = fetch_gist(&gist_id(&url)?).await?;
            from_gist(description.as_deref(), &files)?
        }
        ImportReq::Notebook { name, content } => {
            let notebook = serde_json::from_str(&content).map_err(|_| {
                ApiError::BadRequest(format!("{name} is not a notebook (not JSON)"))
            })?;
            from_notebook(&name, &notebook)?
        }
        ImportReq::Markdown { name, content } => from_markdown(&name, &content)?,
    })
}
