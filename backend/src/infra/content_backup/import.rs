//! The files of a backup → database, adding what is missing and never overwriting the owner's
//! writing. The same function previews (counts only) and applies.

use std::collections::{BTreeMap, BTreeSet};

use serde::Serialize;
use serde_json::Value;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use render::{MarkdownRenderer, NoLinkTargets, Renderer};

use crate::app::ports::{ContentRepository, DocumentIndexRepository};
use crate::cpu;
use crate::domain::{Document, Kind, Lifecycle, SeriesPlacement, Slug};
use crate::error::AppError;
use crate::infra::document_index::PgDocumentIndexRepository;
use crate::infra::links::load_slug_index;
use crate::infra::repo::PgContentRepository;
use crate::infra::search_text::reader_text;

use super::collections::COLLECTIONS;
use super::format::{CONTENT_DIR, FrontMatter, parse_document};
use super::pending;

#[derive(Debug, Clone, Default, Serialize, PartialEq, Eq)]
pub struct ImportReport {
    /// True when the database had no writing of its own, so topics and settings are restored
    /// from the backup instead of left at their defaults.
    pub restoring_into_empty: bool,
    pub new_documents: Vec<String>,
    pub identical_documents: i64,
    /// Documents the backup and the database both have, with different content. The database's
    /// copy is kept.
    pub differing_documents: Vec<String>,
    /// Sample content the owner's own document of the same slug replaces.
    pub replaced_sample_documents: Vec<String>,
    pub new_collection_rows: i64,
    /// Images the backup holds that this server does not; they arrive after the rest.
    pub new_images: usize,
    pub problems: Vec<String>,
}

/// What the importer decided to do with one document.
#[derive(Debug, PartialEq, Eq)]
enum Verdict {
    Add,
    Identical,
    KeepExisting,
    ReplaceSample,
}

fn judge(existing: Option<&ExistingDocument>, incoming: &FrontMatter, body: &str) -> Verdict {
    match existing {
        None => Verdict::Add,
        Some(found) if found.origin == "seed" => Verdict::ReplaceSample,
        Some(found)
            if found.title == incoming.title
                && found.body_markdown == body
                && found.status == incoming.status =>
        {
            Verdict::Identical
        }
        Some(_) => Verdict::KeepExisting,
    }
}

#[derive(sqlx::FromRow)]
struct ExistingDocument {
    slug: String,
    origin: String,
    title: String,
    body_markdown: String,
    status: String,
}

/// Applies (`apply`) or only counts (`!apply`) the backup's files.
pub async fn import(
    pool: &PgPool,
    files: &BTreeMap<String, Vec<u8>>,
    apply: bool,
) -> Result<ImportReport, AppError> {
    let mut report = ImportReport {
        restoring_into_empty: owners_writing_count(pool).await? == 0,
        ..Default::default()
    };
    let existing: BTreeMap<String, ExistingDocument> = sqlx::query_as::<_, ExistingDocument>(
        "select slug, origin, title, body_markdown, status from documents",
    )
    .fetch_all(pool)
    .await?
    .into_iter()
    .map(|doc| (doc.slug.clone(), doc))
    .collect();

    import_collections(pool, files, apply, &mut report).await?;

    let mut imported: Vec<(Slug, Uuid)> = Vec::new();
    let mut same_as_backup: BTreeSet<String> = BTreeSet::new();
    for (path, bytes) in documents_in(files) {
        let (front_matter, body) = match parse_document(bytes) {
            Ok(parsed) => parsed,
            Err(err) => {
                report.problems.push(format!("{path}: {err}"));
                continue;
            }
        };
        let verdict = judge(existing.get(&front_matter.slug), &front_matter, &body);
        match verdict {
            Verdict::Identical => {
                report.identical_documents += 1;
                same_as_backup.insert(front_matter.slug.clone());
            }
            Verdict::KeepExisting => report.differing_documents.push(front_matter.slug.clone()),
            Verdict::Add | Verdict::ReplaceSample => {
                if verdict == Verdict::Add {
                    report.new_documents.push(front_matter.slug.clone());
                } else {
                    report
                        .replaced_sample_documents
                        .push(front_matter.slug.clone());
                }
                if apply {
                    match write_document(pool, &front_matter, &body).await {
                        Ok(written) => {
                            same_as_backup.insert(front_matter.slug.clone());
                            imported.push(written);
                        }
                        Err(err) => report.problems.push(format!("{path}: {err}")),
                    }
                }
            }
        }
    }
    if apply {
        resolve_links(pool, &imported).await?;
    }
    import_pending(pool, files, apply, &same_as_backup, &mut report).await?;
    Ok(report)
}

/// The unpublished changes to live posts, last because each hangs on its document. A preview has not written the new
/// documents, so theirs are counted from the file.
async fn import_pending(
    pool: &PgPool,
    files: &BTreeMap<String, Vec<u8>>,
    apply: bool,
    same_as_backup: &BTreeSet<String>,
    report: &mut ImportReport,
) -> Result<(), AppError> {
    let Some(bytes) = files.get(pending::PENDING_FILE) else {
        return Ok(());
    };
    let rows: Value = match serde_json::from_slice(bytes) {
        Ok(rows) => rows,
        Err(err) => {
            report
                .problems
                .push(format!("{}: not valid JSON: {err}", pending::PENDING_FILE));
            return Ok(());
        }
    };
    let mut tx = pool.begin().await?;
    match pending::import(&mut tx, &rows, same_as_backup).await {
        Ok(added) => report.new_collection_rows += added,
        Err(err) => {
            report
                .problems
                .push(format!("{}: {err}", pending::PENDING_FILE));
            return Ok(());
        }
    }
    if apply {
        tx.commit().await?;
        return Ok(());
    }
    tx.rollback().await?;
    let on_new_documents = rows
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|row| row["slug"].as_str())
        .filter(|slug| report.new_documents.iter().any(|new| new == slug))
        .count();
    report.new_collection_rows += on_new_documents as i64;
    Ok(())
}

fn documents_in(files: &BTreeMap<String, Vec<u8>>) -> impl Iterator<Item = (&String, &Vec<u8>)> {
    files
        .iter()
        .filter(|(path, _)| path.starts_with(CONTENT_DIR) && path.ends_with(".md"))
}

async fn owners_writing_count(pool: &PgPool) -> Result<i64, AppError> {
    Ok(sqlx::query_scalar(
        "select count(*) from documents where origin = 'owner' and kind in ('post', 'wiki', 'til')",
    )
    .fetch_one(pool)
    .await?)
}

/// Runs inside one transaction; a preview rolls it back, so its counts are exactly what an import adds.
async fn import_collections(
    pool: &PgPool,
    files: &BTreeMap<String, Vec<u8>>,
    apply: bool,
    report: &mut ImportReport,
) -> Result<(), AppError> {
    let mut tx = pool.begin().await?;
    for collection in &COLLECTIONS {
        let Some(bytes) = files.get(collection.file) else {
            continue;
        };
        let rows: Value = match serde_json::from_slice(bytes) {
            Ok(rows) => rows,
            Err(err) => {
                report
                    .problems
                    .push(format!("{}: not valid JSON: {err}", collection.file));
                continue;
            }
        };
        // A failed statement aborts the transaction, so each collection gets a savepoint.
        let mut savepoint = sqlx::Acquire::begin(&mut *tx).await?;
        match collection
            .import(&mut savepoint, &rows, report.restoring_into_empty)
            .await
        {
            Ok(added) => {
                report.new_collection_rows += added;
                savepoint.commit().await?;
            }
            Err(err) => {
                report.problems.push(format!("{}: {err}", collection.file));
                savepoint.rollback().await?;
            }
        }
    }
    if apply {
        tx.commit().await?;
    } else {
        tx.rollback().await?;
    }
    Ok(())
}

async fn write_document(
    pool: &PgPool,
    front_matter: &FrontMatter,
    body: &str,
) -> Result<(Slug, Uuid), AppError> {
    let slug = Slug::parse(&front_matter.slug).map_err(|_| {
        AppError::Validation(format!("`{}` is not a valid slug", front_matter.slug))
    })?;
    let kind = Kind::parse(&front_matter.kind)
        .ok_or_else(|| AppError::Validation(format!("unknown kind `{}`", front_matter.kind)))?;
    let now = OffsetDateTime::now_utc();
    let lifecycle = match front_matter.status.as_str() {
        "published" => Lifecycle::Published {
            at: front_matter.published_at.unwrap_or(now),
        },
        "scheduled" => Lifecycle::Scheduled {
            at: front_matter
                .scheduled_at
                .ok_or_else(|| AppError::Validation("scheduled without a time".to_owned()))?,
        },
        _ => Lifecycle::Draft,
    };
    let repo = PgContentRepository::new(pool.clone());
    let id = repo
        .get_by_slug(&slug)
        .await?
        .map_or_else(Uuid::now_v7, |existing| existing.id);
    let rendered = cpu::in_place(|| MarkdownRenderer::new().render(body, &NoLinkTargets));
    let doc = Document {
        id,
        slug: slug.as_str().to_owned(),
        kind,
        title: front_matter.title.clone(),
        summary: front_matter.summary.clone(),
        body_markdown: body.to_owned(),
        body_html: rendered.html,
        reading_min: rendered.reading_min,
        lifecycle,
        cover_image: front_matter.cover_image.clone(),
        series: front_matter.series.as_ref().map(|series| SeriesPlacement {
            slug: series.slug.clone(),
            name: series.name.clone(),
            part: series.part,
            label: series.label.clone(),
        }),
        metadata: front_matter.metadata.clone(),
        updated_at: now,
    };
    repo.upsert(&doc).await?;
    Ok((slug, id))
}

/// Once every document exists, re-renders the imported ones so links between them resolve and
/// are recorded. Raw updates, not saves: an import is not an edit, so nothing else changes.
async fn resolve_links(pool: &PgPool, imported: &[(Slug, Uuid)]) -> Result<(), AppError> {
    if imported.is_empty() {
        return Ok(());
    }
    let targets = load_slug_index(pool).await?;
    let renderer = MarkdownRenderer::new();
    let index = PgDocumentIndexRepository::new(pool.clone());
    for (_, id) in imported {
        let markdown: String =
            sqlx::query_scalar("select body_markdown from documents where id = $1")
                .bind(id)
                .fetch_one(pool)
                .await?;
        let rendered = cpu::in_place(|| renderer.render(&markdown, &targets));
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
            .replace_claims(*id, &render::claims::extract(&markdown))
            .await?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn incoming() -> FrontMatter {
        FrontMatter {
            slug: "a".to_owned(),
            kind: "post".to_owned(),
            title: "A".to_owned(),
            summary: None,
            status: "published".to_owned(),
            published_at: None,
            scheduled_at: None,
            cover_image: None,
            series: None,
            metadata: json!({}),
        }
    }

    fn stored(origin: &str, title: &str, body: &str) -> ExistingDocument {
        ExistingDocument {
            slug: "a".to_owned(),
            origin: origin.to_owned(),
            title: title.to_owned(),
            body_markdown: body.to_owned(),
            status: "published".to_owned(),
        }
    }

    #[test]
    fn adds_a_document_the_database_lacks() {
        assert_eq!(judge(None, &incoming(), "body"), Verdict::Add);
    }

    #[test]
    fn leaves_a_matching_document_alone() {
        let found = stored("owner", "A", "body");
        assert_eq!(judge(Some(&found), &incoming(), "body"), Verdict::Identical);
    }

    #[test]
    fn keeps_the_databases_copy_when_the_content_differs() {
        let found = stored("owner", "A", "edited here since the backup");
        assert_eq!(
            judge(Some(&found), &incoming(), "body"),
            Verdict::KeepExisting
        );
    }

    #[test]
    fn the_owners_slug_replaces_sample_content_with_the_same_slug() {
        let found = stored("seed", "A", "sample body");
        assert_eq!(
            judge(Some(&found), &incoming(), "body"),
            Verdict::ReplaceSample
        );
    }
}
