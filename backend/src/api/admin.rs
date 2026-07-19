//! Admin content CRUD (JWT-guarded via the `AuthUser` extractor).

use axum::Json;
use axum::extract::{Multipart, Path, Query, State};
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::ports::{
    CommentRepository, ContentRepository, Diagnostic, MediaRepository, Renderer,
    RevisionRepository, StorageBackend,
};
use crate::domain::{Document, Kind, Slug, Status};
use crate::infra::cache::SharedContentRepo;
use crate::infra::notifications::{NotificationHub, insert_notification};
use crate::infra::render::MarkdownRenderer;
use crate::infra::repo::{self, PgCommentRepository, PgMediaRepository, PgRevisionRepository};
use crate::infra::storage::LocalDiskStorage;

#[derive(Serialize)]
pub struct AdminItem {
    slug: String,
    title: String,
    kind: String,
    status: String,
    published_at: Option<String>,
    metadata: serde_json::Value,
}

#[derive(Serialize)]
pub struct EditDoc {
    slug: String,
    kind: String,
    title: String,
    summary: Option<String>,
    status: String,
    body_markdown: String,
    cover_image: Option<String>,
    metadata: serde_json::Value,
}

#[derive(Deserialize)]
pub struct SaveReq {
    slug: String,
    kind: String,
    title: String,
    summary: String,
    status: String,
    body: String,
    #[serde(default)]
    cover_image: Option<String>,
    #[serde(default)]
    metadata: serde_json::Value,
}

pub async fn list(
    _user: AuthUser,
    State(content_repo): State<SharedContentRepo>,
) -> Result<Json<Vec<AdminItem>>, ApiError> {
    let docs = content_repo.list_all().await?;
    Ok(Json(
        docs.into_iter()
            .map(|d| AdminItem {
                slug: d.slug,
                title: d.title,
                kind: d.kind.as_str().to_owned(),
                status: d.status.as_str().to_owned(),
                published_at: d.published_at.map(|t| t.date().to_string()),
                metadata: d.metadata,
            })
            .collect(),
    ))
}

pub async fn get(
    _user: AuthUser,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
) -> Result<Json<EditDoc>, ApiError> {
    let doc = content_repo.get_by_slug(&slug).await?;
    doc.map(|d| {
        Json(EditDoc {
            slug: d.slug,
            kind: d.kind.as_str().to_owned(),
            title: d.title,
            summary: d.summary,
            status: d.status.as_str().to_owned(),
            body_markdown: d.body_markdown,
            cover_image: d.cover_image,
            metadata: d.metadata,
        })
    })
    .ok_or(ApiError::NotFound)
}

#[derive(Serialize)]
pub struct SaveOut {
    slug: String,
}

#[derive(Deserialize)]
pub struct PreviewReq {
    body: String,
}

#[derive(Serialize)]
pub struct PreviewOut {
    html: String,
    /// Directive problems the author should see; empty for a clean document.
    diagnostics: Vec<Diagnostic>,
}

/// Renders markdown through the same pipeline as publish — preview parity for the admin editor.
pub async fn preview(
    _user: AuthUser,
    Json(req): Json<PreviewReq>,
) -> Result<Json<PreviewOut>, ApiError> {
    let rendered = MarkdownRenderer::new().render(&req.body);
    Ok(Json(PreviewOut {
        html: rendered.html,
        diagnostics: rendered.diagnostics,
    }))
}

#[tracing::instrument(skip_all, fields(slug = %req.slug, kind = %req.kind, status = %req.status))]
pub async fn save(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    State(hub): State<NotificationHub>,
    Json(req): Json<SaveReq>,
) -> Result<Json<SaveOut>, ApiError> {
    let slug = if req.slug.trim().is_empty() {
        Slug::from_title(&req.title)
    } else {
        Slug::parse(req.slug.trim())
    }
    .map_err(|_| ApiError::BadRequest("invalid slug/title".to_owned()))?
    .as_str()
    .to_owned();

    let status = Status::parse(&req.status).unwrap_or(Status::Draft);
    let rendered = MarkdownRenderer::new().render(&req.body);
    // A missing/`null` metadata payload normalizes to an empty object so the column
    // is always a JSON object rather than SQL null.
    let metadata = match req.metadata {
        serde_json::Value::Null => serde_json::Value::Object(Default::default()),
        other => other,
    };
    let cover_image = req
        .cover_image
        .map(|s| s.trim().to_owned())
        .filter(|s| !s.is_empty());
    // `upsert` matches by slug and never overwrites an existing row's `id` on
    // conflict — minting a fresh id unconditionally here would desync `doc.id`
    // from the row Postgres actually kept, and every downstream use of that id
    // (re-embedding's `document_id` foreign key, chiefly) would then fail on
    // every save of an already-existing document, not just the first one.
    let id = match content_repo.get_by_slug(&slug).await? {
        Some(existing) => existing.id,
        None => uuid::Uuid::now_v7(),
    };
    let doc = Document {
        id,
        slug,
        kind: Kind::parse(&req.kind).unwrap_or(Kind::Post),
        title: req.title,
        summary: (!req.summary.trim().is_empty()).then_some(req.summary),
        body_markdown: req.body,
        body_html: rendered.html,
        reading_min: rendered.reading_min,
        status,
        cover_image,
        metadata,
        published_at: match status {
            Status::Published => Some(time::OffsetDateTime::now_utc()),
            Status::Draft => None,
        },
    };

    content_repo.upsert(&doc).await?;
    spawn_reembed(&pool, &hub, &doc);

    // Snapshot the saved state into the revision history. A revision failing to
    // write must not fail the save itself.
    let snapshot = crate::app::ports::RevisionSnapshot {
        title: &doc.title,
        summary: doc.summary.as_deref(),
        body_markdown: &doc.body_markdown,
        cover_image: doc.cover_image.as_deref(),
        status: doc.status.as_str(),
        metadata: &doc.metadata,
    };
    if let Err(err) = PgRevisionRepository::new(pool.clone())
        .insert(&doc.slug, &snapshot)
        .await
    {
        tracing::warn!(error = %err, slug = %doc.slug, "failed to snapshot revision");
    }

    if matches!(doc.status, Status::Published) {
        let subscriber_repo = crate::infra::subscribers::PgSubscriberRepository::new(pool.clone());
        crate::infra::subscribers::notify_new_post(&subscriber_repo, &doc.title, &doc.slug).await;
    }
    Ok(Json(SaveOut { slug: doc.slug }))
}

// ── Revision history ────────────────────────────────────────────────────────────

#[derive(Serialize)]
pub struct RevisionItem {
    id: Uuid,
    title: String,
    status: String,
    /// Unix seconds — the frontend renders relative + absolute time.
    created_at: i64,
}

#[derive(Serialize)]
pub struct RevisionDetail {
    id: Uuid,
    title: String,
    summary: Option<String>,
    body_markdown: String,
    cover_image: Option<String>,
    status: String,
    metadata: serde_json::Value,
    created_at: i64,
}

pub async fn list_revisions(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(slug): Path<String>,
) -> Result<Json<Vec<RevisionItem>>, ApiError> {
    let revisions = PgRevisionRepository::new(pool).list(&slug).await?;
    Ok(Json(
        revisions
            .into_iter()
            .map(|r| RevisionItem {
                id: r.id,
                title: r.title,
                status: r.status,
                created_at: r.created_at.unix_timestamp(),
            })
            .collect(),
    ))
}

pub async fn get_revision(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path((slug, revision_id)): Path<(String, Uuid)>,
) -> Result<Json<RevisionDetail>, ApiError> {
    let revision = PgRevisionRepository::new(pool)
        .get(&slug, revision_id)
        .await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(RevisionDetail {
        id: revision.id,
        title: revision.title,
        summary: revision.summary,
        body_markdown: revision.body_markdown,
        cover_image: revision.cover_image,
        status: revision.status,
        metadata: revision.metadata,
        created_at: revision.created_at.unix_timestamp(),
    }))
}

pub async fn delete(
    _user: AuthUser,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
) -> Result<StatusCode, ApiError> {
    content_repo.delete(&slug).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Clone a document as a new draft with a unique `-copy` slug.
pub async fn duplicate(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    State(hub): State<NotificationHub>,
    Path(slug): Path<String>,
) -> Result<Json<SaveOut>, ApiError> {
    let source = content_repo
        .get_by_slug(&slug)
        .await?
        .ok_or(ApiError::NotFound)?;

    let base = format!("{}-copy", source.slug);
    let mut candidate = base.clone();
    let mut n = 2u32;
    while content_repo.get_by_slug(&candidate).await?.is_some() {
        candidate = format!("{base}-{n}");
        n += 1;
    }

    let rendered = MarkdownRenderer::new().render(&source.body_markdown);
    let doc = Document {
        id: uuid::Uuid::now_v7(),
        slug: candidate.clone(),
        kind: source.kind,
        title: format!("{} (copy)", source.title),
        summary: source.summary,
        body_markdown: source.body_markdown,
        body_html: rendered.html,
        reading_min: rendered.reading_min,
        status: Status::Draft,
        cover_image: source.cover_image,
        metadata: source.metadata,
        published_at: None,
    };

    content_repo.upsert(&doc).await?;
    // The copy is a new `document_id` with no embeddings row of its own yet —
    // without this it silently sits out of retrieval until the owner happens
    // to save it again.
    spawn_reembed(&pool, &hub, &doc);

    Ok(Json(SaveOut { slug: candidate }))
}

/// Fire-and-forget: a stale/missing embedding degrades retrieval, it doesn't
/// corrupt anything, so re-embedding doesn't need to block the caller's
/// response or be transactional with the write that triggered it. A failure
/// here has no other visibility to the owner besides a server log, so it's
/// also worth a notification — not just `tracing::debug!`.
fn spawn_reembed(pool: &PgPool, hub: &NotificationHub, doc: &Document) {
    let embed_pool = pool.clone();
    let embed_hub = hub.clone();
    let embed_doc = doc.clone();
    let embed_doc_id = doc.id;
    let embed_doc_slug = doc.slug.clone();
    let embed_doc_title = doc.title.clone();
    tokio::spawn(async move {
        let settings = crate::infra::ai::embeddings::load_settings(&embed_pool).await;
        if let Err(err) =
            crate::infra::ai::pipeline::reembed_document(&embed_pool, &settings, &embed_doc).await
        {
            tracing::debug!(document_id = %embed_doc_id, error = %err, "re-embedding failed");
            let body = format!("{embed_doc_title} — {err}");
            let notification_repo =
                crate::infra::notifications::PgNotificationRepository::new(embed_pool.clone());
            if let Err(notify_err) = insert_notification(
                &notification_repo,
                &embed_hub,
                "reembed_failed",
                "Re-embedding failed",
                &body,
                Some(&format!("/admin/edit/{embed_doc_slug}")),
                Some(&embed_doc_slug),
            )
            .await
            {
                tracing::warn!(error = %notify_err, "failed to record re-embed-failed notification");
            }
        }
    });
}

#[derive(Deserialize)]
pub struct SeriesReorderReq {
    name: String,
    /// Complete, ordered slug list for this series after the move.
    slugs: Vec<String>,
}

/// Bulk-sets series membership + part order for a name in one atomic
/// statement. Used for in-series reorder and for inserting a post into a
/// series at a position (the moved slug is included in `slugs` at its index).
pub async fn reorder_series(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<SeriesReorderReq>,
) -> Result<StatusCode, ApiError> {
    let name = req.name.trim();
    if name.is_empty() {
        return Err(ApiError::BadRequest("series name required".to_owned()));
    }
    if req.slugs.is_empty() {
        return Err(ApiError::BadRequest("slugs required".to_owned()));
    }
    repo::set_series_order(&pool, name, &req.slugs).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct BookNodeReq {
    slug: String,
    parent: Option<String>,
    order: i32,
}

#[derive(Deserialize)]
pub struct BookReorderReq {
    book: String,
    nodes: Vec<BookNodeReq>,
}

/// Bulk-sets wiki tree placement (book/parent/order) for every node in one
/// atomic statement. Used for in-book reorder, indent/outdent, and
/// cross-book moves alike — see `repo::set_book_order`.
pub async fn reorder_book(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<BookReorderReq>,
) -> Result<StatusCode, ApiError> {
    let book = req.book.trim();
    if book.is_empty() {
        return Err(ApiError::BadRequest("book required".to_owned()));
    }
    if req.nodes.is_empty() {
        return Err(ApiError::BadRequest("nodes required".to_owned()));
    }
    if req
        .nodes
        .iter()
        .any(|n| n.parent.as_deref() == Some(n.slug.as_str()))
    {
        return Err(ApiError::BadRequest(
            "a chapter cannot be its own parent".to_owned(),
        ));
    }
    let nodes: Vec<repo::BookNode> = req
        .nodes
        .into_iter()
        .map(|n| repo::BookNode {
            slug: n.slug,
            parent: n.parent,
            order: n.order,
        })
        .collect();
    repo::set_book_order(&pool, book, &nodes).await?;
    Ok(StatusCode::NO_CONTENT)
}

// ── Image upload ────────────────────────────────────────────────────────────────

/// Hard cap regardless of the route body limit (defence in depth).
const MAX_UPLOAD_BYTES: usize = 5 * 1024 * 1024;

#[derive(Serialize)]
pub struct UploadOut {
    url: String,
}

/// Accepts a single multipart file field, validates it is a supported image by
/// sniffing its magic bytes, stores it via the `StorageBackend` port, and records
/// it in the media library.
pub async fn upload(
    _user: AuthUser,
    State(pool): State<PgPool>,
    mut multipart: Multipart,
) -> Result<Json<UploadOut>, ApiError> {
    let field = multipart
        .next_field()
        .await
        .map_err(|_| ApiError::BadRequest("invalid multipart body".to_owned()))?
        .ok_or_else(|| ApiError::BadRequest("no file field in request".to_owned()))?;

    // `bytes()` consumes the field, so take the client-supplied name first.
    let original_name = field
        .file_name()
        .map(sanitize_upload_name)
        .unwrap_or_else(|| "untitled".to_owned());

    let data = field
        .bytes()
        .await
        .map_err(|_| ApiError::BadRequest("file too large or unreadable".to_owned()))?;

    if data.len() > MAX_UPLOAD_BYTES {
        return Err(ApiError::BadRequest(
            "file exceeds the 5MB limit".to_owned(),
        ));
    }
    let extension = sniff_image_extension(&data)
        .ok_or_else(|| ApiError::BadRequest("unsupported image type".to_owned()))?;

    let storage = LocalDiskStorage::new(crate::config::upload_dir());
    let url = storage.put(&data, extension).await?;
    PgMediaRepository::new(pool)
        .insert(
            &url,
            &original_name,
            &format!("image/{extension}"),
            data.len() as i64,
        )
        .await?;
    Ok(Json(UploadOut { url }))
}

/// The client controls this string, so keep only the file's own name and cap it.
/// It is display-only metadata; the stored filename is always a random uuid.
fn sanitize_upload_name(raw: &str) -> String {
    let base = raw.rsplit(['/', '\\']).next().unwrap_or(raw).trim();
    let cleaned: String = base.chars().filter(|c| !c.is_control()).take(120).collect();
    if cleaned.is_empty() {
        "untitled".to_owned()
    } else {
        cleaned
    }
}

// ── Media library ───────────────────────────────────────────────────────────────

#[derive(Serialize)]
pub struct MediaOut {
    url: String,
    original_name: String,
    mime: String,
    byte_size: i64,
    #[serde(with = "time::serde::rfc3339")]
    created_at: OffsetDateTime,
}

pub async fn media_list(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<MediaOut>>, ApiError> {
    let assets = PgMediaRepository::new(pool).list().await?;
    Ok(Json(
        assets
            .into_iter()
            .map(|a| MediaOut {
                url: a.url,
                original_name: a.original_name,
                mime: a.mime,
                byte_size: a.byte_size,
                created_at: a.created_at,
            })
            .collect(),
    ))
}

#[derive(Deserialize)]
pub struct MediaDeleteQuery {
    url: String,
}

/// Deletes the row and then the file. Row first: if unlinking fails we'd rather
/// leak a file on disk than keep a library entry pointing at nothing.
pub async fn media_delete(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<MediaDeleteQuery>,
) -> Result<StatusCode, ApiError> {
    if !PgMediaRepository::new(pool).delete(&query.url).await? {
        return Err(ApiError::NotFound);
    }
    LocalDiskStorage::new(crate::config::upload_dir())
        .delete(&query.url)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Identify a supported image from its leading bytes; `None` rejects the upload.
fn sniff_image_extension(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47]) {
        return Some("png");
    }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Some("jpg");
    }
    if bytes.starts_with(b"GIF8") {
        return Some("gif");
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some("webp");
    }
    // SVG is text/XML — check the leading non-whitespace markup.
    if let Ok(text) = std::str::from_utf8(&bytes[..bytes.len().min(256)]) {
        let head = text.trim_start_matches('\u{feff}').trim_start();
        if head.starts_with("<?xml") || head.starts_with("<svg") {
            return Some("svg");
        }
    }
    None
}

// ── Comment moderation ──────────────────────────────────────────────────────────

#[derive(Serialize)]
pub struct AdminCommentOut {
    id: Uuid,
    name: String,
    body: String,
    date: String,
    post_slug: String,
    post_title: String,
}

/// Every comment across all posts, newest first (JWT-guarded).
pub async fn list_comments(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<AdminCommentOut>>, ApiError> {
    let comments = PgCommentRepository::new(pool).list_all_with_post().await?;
    let out = comments
        .into_iter()
        .map(|c| AdminCommentOut {
            id: c.id,
            name: c.name,
            body: c.body,
            date: c.created_at.date().to_string(),
            post_slug: c.post_slug,
            post_title: c.post_title,
        })
        .collect();
    Ok(Json(out))
}

/// Remove a comment (JWT-guarded, idempotent).
pub async fn delete_comment(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    PgCommentRepository::new(pool).delete(id).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use super::sniff_image_extension;

    #[test]
    fn recognizes_supported_image_magic_bytes() {
        assert_eq!(
            sniff_image_extension(&[0x89, 0x50, 0x4E, 0x47, 0x0D]),
            Some("png")
        );
        assert_eq!(
            sniff_image_extension(&[0xFF, 0xD8, 0xFF, 0xE0]),
            Some("jpg")
        );
        assert_eq!(sniff_image_extension(b"GIF89a..."), Some("gif"));
        assert_eq!(sniff_image_extension(b"RIFF\0\0\0\0WEBPVP8 "), Some("webp"));
        assert_eq!(sniff_image_extension(b"  <svg xmlns=\"\">"), Some("svg"));
    }

    #[test]
    fn rejects_non_image_payloads() {
        assert_eq!(sniff_image_extension(b"#!/bin/sh\nrm -rf /"), None);
        assert_eq!(sniff_image_extension(b""), None);
        assert_eq!(sniff_image_extension(b"%PDF-1.7"), None);
    }
}
