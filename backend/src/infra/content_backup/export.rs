//! Database → the files of a backup.

use std::collections::BTreeMap;

use serde_json::json;
use sqlx::PgPool;

use crate::app::ports::ContentRepository;
use crate::domain::Document;
use crate::error::AppError;
use crate::infra::repo::PgContentRepository;

use super::collections::COLLECTIONS;
use super::format::{
    FORMAT_VERSION, FrontMatter, SeriesReference, document_path, render_document, render_json,
};
use super::pending;

/// Every file of the backup, keyed by repository path. Sample content is left out: it is rebuilt
/// from the application itself, and backing it up would bring it back as the owner's.
pub async fn snapshot(pool: &PgPool) -> Result<BTreeMap<String, Vec<u8>>, AppError> {
    let owners_slugs: Vec<String> =
        sqlx::query_scalar("select slug from documents where origin = 'owner'")
            .fetch_all(pool)
            .await?;
    let documents: Vec<Document> = PgContentRepository::new(pool.clone())
        .list_all()
        .await?
        .into_iter()
        .filter(|doc| owners_slugs.contains(&doc.slug))
        .collect();

    let mut files = BTreeMap::new();
    for doc in &documents {
        files.insert(
            document_path(doc.kind.as_str(), &doc.slug),
            render_document(&front_matter_of(doc), &doc.body_markdown)?,
        );
    }
    let mut conn = pool.acquire().await?;
    for collection in &COLLECTIONS {
        files.insert(
            collection.file.to_owned(),
            render_json(collection.export(&mut conn).await?)?,
        );
    }
    files.insert(
        pending::PENDING_FILE.to_owned(),
        render_json(pending::export(&mut conn).await?)?,
    );
    let media: serde_json::Value = sqlx::query_scalar(
        "select coalesce(jsonb_agg(to_jsonb(m) order by m.url), '[]'::jsonb) from \
         (select url, original_name, mime, byte_size, created_at from media) m",
    )
    .fetch_one(&mut *conn)
    .await?;
    files.insert("content/media.json".to_owned(), render_json(media)?);
    files.insert(
        "content/manifest.json".to_owned(),
        render_json(json!({
            "format": FORMAT_VERSION,
            "documents": documents.len(),
            "note": "Written by genuine.dev. Restore with Settings → Backup → Import. Images are listed in media.json; the files are in images/ when copying them is on.",
        }))?,
    );
    Ok(files)
}

fn front_matter_of(doc: &Document) -> FrontMatter {
    FrontMatter {
        slug: doc.slug.clone(),
        kind: doc.kind.as_str().to_owned(),
        title: doc.title.clone(),
        summary: doc.summary.clone(),
        status: doc.status().as_str().to_owned(),
        published_at: doc.published_at(),
        scheduled_at: doc.lifecycle.scheduled_at(),
        cover_image: doc.cover_image.clone(),
        series: doc.series.as_ref().map(|placement| SeriesReference {
            slug: placement.slug.clone(),
            name: placement.name.clone(),
            part: placement.part,
            label: placement.label.clone(),
        }),
        metadata: doc.metadata.clone(),
    }
}
