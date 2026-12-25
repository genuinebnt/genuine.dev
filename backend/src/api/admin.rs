//! Admin content CRUD (JWT-guarded via the `AuthUser` extractor).

use axum::Json;
use axum::extract::{Multipart, Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::featured;
use crate::api::journal_note::{JournalNote, NoteOnly, Noted};
use crate::api::revision_origin::Origin;
use crate::api::series::SeriesPlacementOut;
use crate::api::site_blob;
use crate::api::trash::TrashedOut;
use crate::app::content_ordering::{ReorderBook, ReorderBookInput};
use crate::app::document_use_cases::{
    DuplicateDocument, SaveDocument, SaveDocumentInput, SeriesInput,
};
use crate::app::ports::{
    ChangeNote, ContentRepository, MediaRepository, RevisionRepository, StorageBackend,
};
use crate::cpu;
use crate::domain::media_settings::MediaSettings;
use crate::domain::metadata_registry::holds_imported_words;
use crate::domain::parts::{last_quote, parts_of};
use crate::domain::{DocumentVersion, Kind, RevisionAuthor, RevisionName, RevisionSource, Status};
use crate::error::AppError;
use crate::infra::agent::drafts_pack;
use crate::infra::cache::{SharedContentRepo, SharedSiteSettingsRepo};
use crate::infra::document_index::PgDocumentIndexRepository;
use crate::infra::image_uses;
use crate::infra::images;
use crate::infra::links::load_slug_index;
use crate::infra::redirects::PgRedirectRepository;
use crate::infra::repo::{self, PgMediaRepository, PgRevisionRepository};
use crate::infra::storage::{LocalDiskStorage, upload_file_name};
use crate::infra::trash::{self, PutBack, Restored};
use crate::infra::working_copies::{self, Closed, WorkingCopy};
use render::uploads::UploadImage;
use render::{Diagnostic, MarkdownRenderer, Renderer};

/// One Library row. Times are RFC 3339 so the browser can show them in the
/// owner's own time zone.
#[derive(Serialize)]
pub struct AdminItem {
    slug: String,
    title: String,
    kind: String,
    status: String,
    #[serde(with = "time::serde::rfc3339::option")]
    published_at: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339::option")]
    scheduled_at: Option<OffsetDateTime>,
    #[serde(with = "time::serde::rfc3339")]
    updated_at: OffsetDateTime,
    reading_min: i32,
    series: Option<SeriesPlacementOut>,
    metadata: serde_json::Value,
}

#[derive(Serialize)]
pub struct EditDoc {
    slug: String,
    kind: String,
    title: String,
    summary: Option<String>,
    status: String,
    #[serde(with = "time::serde::rfc3339::option")]
    scheduled_at: Option<OffsetDateTime>,
    body_markdown: String,
    reading_min: i32,
    cover_image: Option<String>,
    series: Option<SeriesPlacementOut>,
    metadata: serde_json::Value,
    /// Whether Home's featured list holds this document (the list, not metadata, is the record).
    featured: bool,
    /// The saved state the editor holds; sent back as `If-Match` so a save on top of someone else's is refused.
    version: String,
    /// When the document was last saved, for "pick up where I left off".
    #[serde(with = "time::serde::rfc3339")]
    updated_at: OffsetDateTime,
    /// The pending changes this text is, when it was opened with some.
    #[serde(skip_serializing_if = "Option::is_none")]
    pending: Option<PendingOut>,
}

/// The pending changes a live post has: which save of them this is, and whose.
#[derive(Serialize)]
pub struct PendingOut {
    version: String,
    /// Unix seconds, for "edited 2 min ago".
    saved_at: i64,
    by_assistant: bool,
    /// The editor that wrote them, so it knows its own.
    writer: Option<Uuid>,
}

impl PendingOut {
    fn of(copy: &WorkingCopy) -> Self {
        Self {
            version: copy.version().to_string(),
            saved_at: copy.updated_at.unix_timestamp(),
            by_assistant: copy.source == "agent",
            writer: copy.writer,
        }
    }
}

#[derive(Deserialize)]
pub struct SeriesIn {
    name: String,
    part: i32,
    #[serde(default)]
    label: Option<String>,
}

#[derive(Deserialize)]
pub struct SaveReq {
    slug: String,
    /// The address the editor opened this document at. When `slug` differs the document is
    /// renamed in place (and the old address redirects) instead of saving a second copy.
    #[serde(default)]
    previous_slug: Option<String>,
    kind: String,
    title: String,
    summary: String,
    status: String,
    /// Required when `status` is `scheduled`.
    #[serde(default, with = "time::serde::rfc3339::option")]
    scheduled_at: Option<OffsetDateTime>,
    body: String,
    #[serde(default)]
    cover_image: Option<String>,
    #[serde(default)]
    series: Option<SeriesIn>,
    #[serde(default)]
    metadata: serde_json::Value,
    /// Home's "Feature on home" switch; absent leaves the featured list alone.
    #[serde(default)]
    featured: Option<bool>,
    /// "assistant" when the assistant made this edit; anything else is the author's own.
    #[serde(default)]
    author: Option<String>,
    /// `autosave` when the editor saved a draft by itself, `restore` for a version put back from History; anything else is a
    /// plain save. The assistant's saves are told apart by their run header, not by this.
    #[serde(default)]
    source: Option<String>,
    /// What the assistant's journal says about this save, written in the same transaction as the document. Only the
    /// assistant sends it (with the `x-assistant-run` header naming its run); the save is refused when it cannot be written.
    #[serde(default)]
    journal: Option<JournalNote>,
    /// The version the text was worked out from, for a caller that sends no `If-Match` header (the assistant's tools).
    #[serde(default)]
    base_version: Option<String>,
}

/// Narrows the list for a caller that cannot read all of it: the assistant's reads are cut to a size, and a cut list loses
/// whatever sits past the cut.
#[derive(Deserialize)]
pub struct ListFilter {
    status: Option<String>,
    kind: Option<String>,
}

impl ListFilter {
    /// Refuses a word that names nothing, which would otherwise read as "there are none".
    fn parsed(&self) -> Result<(Option<Status>, Option<Kind>), ApiError> {
        let status = self.status.as_deref().map(|word| {
            Status::parse(word).ok_or_else(|| {
                ApiError::BadRequest("status is draft, scheduled or published".to_owned())
            })
        });
        let kind = self.kind.as_deref().map(|word| {
            Kind::parse(word)
                .ok_or_else(|| ApiError::BadRequest("kind is post, page, wiki or til".to_owned()))
        });
        Ok((status.transpose()?, kind.transpose()?))
    }
}

pub async fn list(
    _user: AuthUser,
    State(content_repo): State<SharedContentRepo>,
    Query(filter): Query<ListFilter>,
) -> Result<Json<Vec<AdminItem>>, ApiError> {
    let (status, kind) = filter.parsed()?;
    let docs = content_repo.list_all().await?;
    Ok(Json(
        docs.into_iter()
            .filter(|d| status.is_none_or(|status| d.status() == status))
            .filter(|d| kind.is_none_or(|kind| d.kind == kind))
            .map(|d| AdminItem {
                status: d.status().as_str().to_owned(),
                published_at: d.published_at(),
                scheduled_at: d.lifecycle.scheduled_at(),
                slug: d.slug,
                title: d.title,
                kind: d.kind.as_str().to_owned(),
                updated_at: d.updated_at,
                reading_min: d.reading_min,
                series: d.series.map(SeriesPlacementOut::from),
                metadata: d.metadata,
            })
            .collect(),
    ))
}

/// The post as it was last saved: for a live one, what readers have.
pub async fn get(
    _user: AuthUser,
    State(content_repo): State<SharedContentRepo>,
    State(settings): State<SharedSiteSettingsRepo>,
    Path(slug): Path<String>,
) -> Result<Json<EditDoc>, ApiError> {
    Ok(Json(edit_doc(&content_repo, &settings, &slug).await?))
}

/// The document as it is written on: a live post's pending changes laid over it when there are some, holding the live version
/// they were started from, so a save is still refused when the live post moved on.
pub async fn open(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    State(settings): State<SharedSiteSettingsRepo>,
    Path(slug): Path<String>,
) -> Result<Json<EditDoc>, ApiError> {
    Ok(Json(
        written_on(&pool, &content_repo, &settings, &slug).await?,
    ))
}

async fn written_on(
    pool: &PgPool,
    content_repo: &SharedContentRepo,
    settings: &SharedSiteSettingsRepo,
    slug: &str,
) -> Result<EditDoc, ApiError> {
    let doc = edit_doc(content_repo, settings, slug).await?;
    if doc.status == Status::Draft.as_str() {
        return Ok(doc);
    }
    let Some(copy) = working_copies::open_copy(pool, &doc.slug).await? else {
        return Ok(doc);
    };
    Ok(EditDoc {
        pending: Some(PendingOut::of(&copy)),
        title: copy.title,
        summary: Some(copy.summary),
        body_markdown: copy.body_markdown,
        cover_image: copy.cover_image,
        metadata: copy.metadata,
        version: copy.base_version,
        ..doc
    })
}

/// One part of a document, as the message box offers it and the assistant is given it.
#[derive(Serialize)]
pub struct PartOut {
    id: String,
    kind: String,
    title: String,
    text: String,
    after: Option<String>,
}

/// A document taken apart into what a message can point at.
#[derive(Serialize)]
pub struct PartsOut {
    slug: String,
    title: String,
    status: String,
    text: String,
    /// Whether its words may be someone else's: imported, and not published by the owner since (docs/AGENT-THREATS.md T1).
    outside: bool,
    /// Words after which something new stands at the end; `None` for a document with nothing in it yet.
    after: Option<String>,
    parts: Vec<PartOut>,
}

/// The document as it is written on, whole and in parts, for `@post` and `@post#part` in a message.
pub async fn parts(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    State(settings): State<SharedSiteSettingsRepo>,
    Path(slug): Path<String>,
) -> Result<Json<PartsOut>, ApiError> {
    let doc = written_on(&pool, &content_repo, &settings, &slug).await?;
    Ok(Json(PartsOut {
        outside: Status::parse(&doc.status)
            .is_none_or(|status| holds_imported_words(status, &doc.metadata)),
        after: last_quote(&doc.body_markdown),
        parts: parts_of(&doc.body_markdown)
            .into_iter()
            .map(|part| PartOut {
                id: part.id,
                // One id for a block, also where the post still has an earlier name of it.
                kind: render::catalogue::find(&part.kind)
                    .map_or(part.kind, |spec| spec.name.to_owned()),
                title: part.title,
                text: part.text,
                after: part.after,
            })
            .collect(),
        slug: doc.slug,
        title: doc.title,
        status: doc.status,
        text: doc.body_markdown,
    }))
}

async fn edit_doc(
    content_repo: &SharedContentRepo,
    settings: &SharedSiteSettingsRepo,
    slug: &str,
) -> Result<EditDoc, ApiError> {
    let slug = crate::api::parse_slug_or_404(slug)?;
    let doc = content_repo
        .get_by_slug(&slug)
        .await?
        .ok_or(ApiError::NotFound)?;
    let featured = featured::load(settings).await?;
    Ok(EditDoc {
        featured: featured.slugs.contains(&doc.slug),
        version: DocumentVersion::of(doc.updated_at).to_string(),
        updated_at: doc.updated_at,
        slug: doc.slug,
        kind: doc.kind.as_str().to_owned(),
        title: doc.title,
        summary: doc.summary,
        status: doc.lifecycle.status().as_str().to_owned(),
        scheduled_at: doc.lifecycle.scheduled_at(),
        body_markdown: doc.body_markdown,
        reading_min: doc.reading_min,
        cover_image: doc.cover_image,
        series: doc.series.map(SeriesPlacementOut::from),
        metadata: doc.metadata,
        pending: None,
    })
}

#[derive(Serialize)]
pub struct SaveOut {
    slug: String,
    /// The saved state now; the next save's `If-Match`.
    version: String,
    /// The journal row written with this save, when the assistant made a change.
    #[serde(skip_serializing_if = "Option::is_none")]
    journal: Option<Uuid>,
}

#[derive(Serialize)]
pub struct DuplicateOut {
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
///
/// The slug index is loaded per preview rather than cached: it makes a
/// `[[wikilink]]` to a page that doesn't exist show up as a dead stub *while
/// the author is writing it*, which is the whole value of the diagnostic, and
/// a preview that resolved against a stale snapshot would report a link the
/// author just fixed as still broken.
pub async fn preview(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<PreviewReq>,
) -> Result<Json<PreviewOut>, ApiError> {
    let targets = load_slug_index(&pool).await?;
    let rendered = cpu::in_place(|| MarkdownRenderer::new().render(&req.body, &targets));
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
    State(settings): State<SharedSiteSettingsRepo>,
    headers: HeaderMap,
    Json(req): Json<SaveReq>,
) -> Result<Json<SaveOut>, ApiError> {
    let expected_version = expected_version(&headers, req.base_version.as_deref())?;
    let featured = req.featured;
    let (note, journal) = JournalNote::resolve(req.journal, &headers)?;
    let origin = Origin::of_request(
        &headers,
        req.source.as_deref(),
        RevisionAuthor::from_request(req.author.as_deref()),
    );
    rename_if_slug_changed(
        &pool,
        &content_repo,
        &settings,
        req.previous_slug.as_deref(),
        &req.slug,
    )
    .await?;
    let renderer = MarkdownRenderer::new();
    let revision_repo = PgRevisionRepository::new(pool.clone());
    let link_repo = PgDocumentIndexRepository::new(pool.clone());
    let targets = load_slug_index(&pool).await?;
    let save = SaveDocument::new(content_repo.as_ref(), &renderer, &revision_repo, &link_repo)
        .authored_by(RevisionAuthor::from_request(req.author.as_deref()))
        .sourced(origin.source, origin.run)
        .expecting_version(expected_version);
    let save = match note {
        Some(note) if drafts_pack::made_by_the_save(&note) => save.noting_built(move |doc| {
            drafts_pack::noting_made(
                &note,
                vec![drafts_pack::snapshot_of_document(doc)],
                Some(&doc.slug),
            )
        }),
        note => save.noting(note),
    };
    let saved = save
        .execute(
            SaveDocumentInput {
                slug: req.slug,
                kind: req.kind,
                title: req.title,
                summary: req.summary,
                status: req.status,
                scheduled_at: req.scheduled_at,
                body_markdown: req.body,
                cover_image: req.cover_image,
                series: req.series.map(|series| SeriesInput {
                    name: series.name,
                    part: series.part,
                    label: series.label,
                }),
                metadata: req.metadata,
            },
            &targets,
        )
        .await?;

    // The owner's save of a live post is what "Publish changes" does: the pending text is now the post. The assistant's
    // save is not the owner's text, so it leaves the pending copy alone.
    if origin.source != RevisionSource::Agent {
        working_copies::close_copy(&pool, &saved.doc.slug, Closed::Published).await?;
    }

    if let (Some(entry), Some(revision)) = (journal, saved.revision) {
        crate::infra::agent::journal::attach_revision(&pool, entry, revision).await;
    }

    if let Some(featured) = featured {
        featured::set_featured(&settings, &saved.doc.slug, featured).await?;
    }

    if saved.went_live && saved.doc.emails_subscribers() {
        spawn_publish_notification(&pool, &saved.doc.slug);
    }
    Ok(Json(SaveOut {
        version: DocumentVersion::of(saved.doc.updated_at).to_string(),
        slug: saved.doc.slug,
        journal,
    }))
}

#[derive(Serialize)]
pub struct VersionOut {
    version: String,
    /// Unix seconds, for "edited 2 min ago".
    saved_at: i64,
    /// The live post's pending changes, when it has some.
    pending: Option<PendingOut>,
}

/// Where a document stands now, a few bytes: the editor asks while it is open to find out whether
/// another device, or the assistant, saved the post or its pending changes since it loaded.
pub async fn version(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
) -> Result<Json<VersionOut>, ApiError> {
    let slug = crate::api::parse_slug_or_404(&slug)?;
    let doc = content_repo
        .get_by_slug(&slug)
        .await?
        .ok_or(ApiError::NotFound)?;
    let pending = match doc.status() {
        Status::Draft => None,
        _ => working_copies::open_copy(&pool, &doc.slug).await?,
    };
    Ok(Json(VersionOut {
        version: DocumentVersion::of(doc.updated_at).to_string(),
        saved_at: doc.updated_at.unix_timestamp(),
        pending: pending.as_ref().map(PendingOut::of),
    }))
}

/// The version the caller worked from: `If-Match`, or else `base_version` in the request. Neither means a caller that
/// does not track versions (a new document, an import) and saves without the check.
fn expected_version(
    headers: &HeaderMap,
    base_version: Option<&str>,
) -> Result<Option<DocumentVersion>, ApiError> {
    let stated = match headers.get(axum::http::header::IF_MATCH) {
        Some(header) => Some(header.to_str().unwrap_or_default()),
        None => base_version,
    };
    let Some(stated) = stated else {
        return Ok(None);
    };
    DocumentVersion::parse(stated).map(Some).ok_or_else(|| {
        ApiError::BadRequest("If-Match is not a version this server issued".to_owned())
    })
}

/// Moves the document the editor opened to the slug now in the form, so the save that follows
/// updates it in place. Nothing happens for a new document or an unchanged slug.
async fn rename_if_slug_changed(
    pool: &PgPool,
    content_repo: &SharedContentRepo,
    settings: &SharedSiteSettingsRepo,
    previous: Option<&str>,
    requested: &str,
) -> Result<(), ApiError> {
    let (Some(previous), requested) = (previous.map(str::trim), requested.trim()) else {
        return Ok(());
    };
    if previous.is_empty() || requested.is_empty() || previous == requested {
        return Ok(());
    }
    let previous = crate::domain::Slug::parse(previous)
        .map_err(|_| ApiError::BadRequest("invalid previous slug".to_owned()))?;
    let requested = crate::domain::Slug::parse(requested)
        .map_err(|_| ApiError::BadRequest("invalid slug".to_owned()))?;
    let renamed = PgRedirectRepository::new(pool.clone())
        .rename_document(previous.as_str(), requested.as_str())
        .await?;
    if renamed {
        let mut featured = featured::load(settings).await?;
        featured.rename(previous.as_str(), requested.as_str());
        featured::store(settings, &featured, None).await?;
        content_repo.invalidate_all().await;
    }
    Ok(())
}

/// Fire-and-forget, a failure must not cost the save: queueing reads the post
/// and the subscriber list, and the save response shouldn't wait on either.
pub(crate) fn spawn_publish_notification(pool: &PgPool, slug: &str) {
    let pool = pool.clone();
    let slug = slug.to_owned();
    tokio::spawn(async move {
        crate::infra::newsletter::enqueue_new_post(&pool, &slug).await;
    });
}

// ── Revision history ────────────────────────────────────────────────────────────

#[derive(Serialize)]
pub struct RevisionItem {
    id: Uuid,
    title: String,
    status: String,
    /// Unix seconds — the frontend renders relative + absolute time.
    created_at: i64,
    /// What the author called this version.
    name: Option<String>,
    /// "you" or "assistant".
    author: &'static str,
    /// "owner", "autosave", "restore" or "agent".
    source: &'static str,
    /// The assistant's run that made it, when one did.
    run_id: Option<Uuid>,
    /// Words in the version's text, so History can say how far a version is from the next one.
    words: usize,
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
    name: Option<String>,
    author: &'static str,
    source: &'static str,
    run_id: Option<Uuid>,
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
                name: r.name,
                author: r.author.as_str(),
                source: r.source.as_str(),
                run_id: r.run_id,
                words: r.body_markdown.split_whitespace().count(),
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
        name: revision.name,
        author: revision.author.as_str(),
        source: revision.source.as_str(),
        run_id: revision.run_id,
    }))
}

#[derive(Deserialize)]
pub struct RevisionNameReq {
    /// The new name; empty or absent clears it.
    #[serde(default)]
    name: Option<String>,
}

/// Names a version, or clears its name. A named version is kept past the pruning of old autosaves.
pub async fn name_revision(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path((slug, revision_id)): Path<(String, Uuid)>,
    Json(req): Json<RevisionNameReq>,
) -> Result<StatusCode, ApiError> {
    let name = match req.name.as_deref().map(str::trim) {
        None | Some("") => None,
        Some(text) => Some(RevisionName::parse(text)?),
    };
    let found = PgRevisionRepository::new(pool)
        .set_name(&slug, revision_id, name.as_ref())
        .await?;
    if found {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

/// Moves a document to the Trash with its versions, comments and review links (JWT-guarded, idempotent).
pub async fn delete(
    _user: AuthUser,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<Json<TrashedOut>, ApiError> {
    let (note, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    // Deletion is already idempotent for a missing row; an unparsable slug
    // can't match one either, so it's just another no-op delete.
    let trash_id = match crate::domain::Slug::parse(&slug) {
        Ok(slug) => content_repo.move_to_trash(&slug, note.as_ref()).await?,
        Err(_) => None,
    };
    Ok(Json(TrashedOut { trash_id }))
}

/// Clone a document as a new draft with a unique `-copy` slug.
pub async fn duplicate(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<Json<DuplicateOut>, ApiError> {
    let (note, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    let renderer = MarkdownRenderer::new();
    let targets = load_slug_index(&pool).await?;
    let mut copy = DuplicateDocument::new(content_repo.as_ref(), &renderer);
    if let Some(note) = note {
        // The copy's address is settled by the copy, so the journal row says what the copy turned out to be.
        copy = copy.noting_built(move |doc| {
            drafts_pack::noting_made(
                &note,
                vec![drafts_pack::snapshot_of_document(doc)],
                Some(&doc.slug),
            )
        });
    }
    let doc = copy
        .execute(&slug, &targets)
        .await?
        .ok_or(ApiError::NotFound)?;

    Ok(Json(DuplicateOut { slug: doc.slug }))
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
    let nodes = req
        .nodes
        .into_iter()
        .map(|n| crate::app::ports::BookNode {
            slug: n.slug,
            parent: n.parent,
            order: n.order,
        })
        .collect();
    let ordering = repo::PgContentOrderingRepository::new(pool);
    ReorderBook::new(&ordering)
        .execute(ReorderBookInput {
            book: req.book,
            nodes,
        })
        .await?;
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
    State(site_settings): State<SharedSiteSettingsRepo>,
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

    let url = save_image(&pool, &site_settings, &data, &original_name, None).await?;
    Ok(Json(UploadOut { url }))
}

/// Checks `data` is a supported image, stores it with its resized copies and records it in the media library. The one way
/// a picture enters the library, whether uploaded or generated. `note` is the assistant's journal row for it.
pub(crate) async fn save_image(
    pool: &PgPool,
    site_settings: &SharedSiteSettingsRepo,
    data: &[u8],
    original_name: &str,
    note: Option<&ChangeNote>,
) -> Result<String, ApiError> {
    if data.len() > MAX_UPLOAD_BYTES {
        return Err(ApiError::BadRequest(
            "file exceeds the 5MB limit".to_owned(),
        ));
    }
    let extension = sniff_image_extension(data)
        .ok_or_else(|| ApiError::BadRequest("unsupported image type".to_owned()))?;
    let storage = LocalDiskStorage::new(crate::config::upload_dir());
    let (url, stored_bytes) = store_upload(&storage, site_settings, data, extension).await?;
    PgMediaRepository::new(pool.clone())
        .add(
            &url,
            original_name,
            &format!("image/{extension}"),
            stored_bytes as i64,
            note,
        )
        .await?;
    Ok(url)
}

/// Stores the original and, for raster formats, its resized AVIF/WebP copies and blur-up placeholder. The original's file
/// name carries its dimensions (see `render::uploads`) so rendered `<img>`s need no lookup.
async fn store_upload(
    storage: &LocalDiskStorage,
    site_settings: &SharedSiteSettingsRepo,
    data: &[u8],
    extension: &'static str,
) -> Result<(String, usize), AppError> {
    if !images::is_processable(extension) {
        return Ok((storage.put(data, extension).await?, data.len()));
    }
    let owned = data.to_vec();
    let settings = site_blob::load::<MediaSettings>(site_settings)
        .await
        .unwrap_or_default();
    let processed =
        tokio::task::spawn_blocking(move || images::process(&owned, extension, &settings))
            .await
            .map_err(|_| AppError::Validation("image processing was interrupted".to_owned()))??;
    let id = Uuid::now_v7().to_string();
    let original = UploadImage {
        id: &id,
        width: processed.width,
        height: processed.height,
        extension,
    };
    storage.put_copies(&original, &processed).await?;
    let stored = processed.original.as_deref().unwrap_or(data);
    Ok((
        storage.put_as(&original.file_name(), stored).await?,
        stored.len(),
    ))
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
    unused: bool,
    places: i64,
    /// Made by an image generator; the library shows a "generated" label.
    generated: bool,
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
                unused: a.unused,
                places: a.places,
                generated: a.generated,
            })
            .collect(),
    ))
}

/// Names one upload by its public address.
#[derive(Deserialize)]
pub struct MediaQuery {
    url: String,
}

#[derive(Serialize)]
pub struct ImageUseOut {
    title: String,
    at: String,
    slug: Option<String>,
}

/// `GET /api/admin/media/uses?url=…`: every place that shows an upload.
pub async fn media_uses(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<MediaQuery>,
) -> Result<Json<Vec<ImageUseOut>>, ApiError> {
    if upload_file_name(&query.url).is_none() {
        return Err(ApiError::BadRequest("not an upload address".to_owned()));
    }
    let uses = image_uses::uses_of(&pool, &query.url).await?;
    Ok(Json(
        uses.into_iter()
            .map(|found| ImageUseOut {
                title: found.title,
                at: found.at,
                slug: found.slug,
            })
            .collect(),
    ))
}

/// `DELETE /api/admin/media?url=…`: moves an upload to the Trash, out of the library and off the web.
pub async fn media_delete(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<MediaQuery>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<Json<TrashedOut>, ApiError> {
    let (note, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    let storage = LocalDiskStorage::new(crate::config::upload_dir());
    let trash_id = trash::discard_image(&pool, &storage, &query.url, note.as_ref())
        .await?
        .ok_or(ApiError::NotFound)?;
    tracing::info!(url = %query.url, "an upload was moved to the Trash");
    Ok(Json(TrashedOut {
        trash_id: Some(trash_id),
    }))
}

#[derive(Deserialize)]
pub struct MediaUnshelveBody {
    url: String,
    original_name: String,
    mime: String,
    byte_size: i64,
    #[serde(with = "time::serde::rfc3339")]
    created_at: OffsetDateTime,
}

/// `POST /api/admin/media/unshelve`: puts a shelved upload and its library row back as they were, from the Trash when it
/// is there. Uploads the assistant removed before there was a Trash have a shelf and no entry.
pub async fn media_unshelve(
    _user: AuthUser,
    State(pool): State<PgPool>,
    headers: HeaderMap,
    Json(Noted { body, journal }): Json<Noted<MediaUnshelveBody>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    let storage = LocalDiskStorage::new(crate::config::upload_dir());
    if put_back(
        &pool,
        trash::image_at(&pool, &body.url).await?,
        note.as_ref(),
    )
    .await?
    {
        return Ok(StatusCode::NO_CONTENT);
    }
    if !storage.unshelve(&body.url).await? {
        return Err(ApiError::NotFound);
    }
    let media = PgMediaRepository::new(pool);
    let restored = media
        .restore(
            &body.url,
            &body.original_name,
            &body.mime,
            body.byte_size,
            body.created_at,
            note.as_ref(),
        )
        .await?;
    if !restored {
        return Err(ApiError::Conflict(
            "the library already has a file at that address".to_owned(),
        ));
    }
    Ok(StatusCode::NO_CONTENT)
}

/// Restores a deleted image from the Trash. `false` when the Trash has no such thing.
async fn put_back(
    pool: &PgPool,
    entry: Option<Uuid>,
    note: Option<&ChangeNote>,
) -> Result<bool, ApiError> {
    let Some(entry) = entry else {
        return Ok(false);
    };
    let storage = LocalDiskStorage::new(crate::config::upload_dir());
    match trash::restore(pool, &storage, entry, PutBack::AsItWas, note).await? {
        Restored::Done(_) => Ok(true),
        Restored::NotThere => Ok(false),
        Restored::Refused(reason) => Err(ApiError::Conflict(reason.to_owned())),
    }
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
