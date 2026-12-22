//! Public content endpoints (posts, pages, search, comments).

use std::sync::{Arc, LazyLock};
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, HeaderName, HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Response};
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use sqlx::PgPool;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::changes::ChangeOut;
use crate::api::error::GoneNotice;
use crate::api::series::SeriesPlacementOut;
use crate::app::document_detail::{AssembleDocumentDetail, DocumentDetail};
use crate::app::ports::DocumentAdjacencyRepository as _;
use crate::app::ports::SubscriberRepository as _;
use crate::app::ports::{
    AdjacentDoc, Comment, CommentRefused, CommentRepository, ContentRepository, NewComment,
    ReactionRepository, RevisionRepository,
};
use crate::domain::is_plausible_email;
use crate::domain::metadata_registry::for_readers;
use crate::domain::{
    Book, Change, Document, Kind, Retirement, Status, Version, page_history, plain_summary,
    public_path, shelve,
};
use crate::infra::cache::{SharedContentRepo, SharedSiteSettingsRepo};
use crate::infra::changes::PgDocumentChanges;
use crate::infra::notifications::{
    NotificationHub, PgNotificationRepository, insert_notification_about,
};
use crate::infra::ratelimit::{RateLimiter, client_ip};
use crate::infra::repo::{
    PgCommentRepository, PgDocumentAdjacencyRepository, PgReactionRepository, PgRevisionRepository,
    REVISION_RETENTION,
};
use crate::infra::subscribers::PgSubscriberRepository;
use render::MarkdownRenderer;

fn comment_repo(pool: &PgPool) -> PgCommentRepository {
    PgCommentRepository::new(pool.clone())
}

fn reaction_repo(pool: &PgPool) -> PgReactionRepository {
    PgReactionRepository::new(pool.clone())
}

/// A published document, or the reason a reader can't have it: 403 when the
/// address is a draft (so a reader holding the link is told to ask for a preview
/// link), 404 when nothing lives there.
async fn published_doc(content_repo: &SharedContentRepo, slug: &str) -> Result<Document, ApiError> {
    let slug = crate::api::parse_slug_or_404(slug)?;
    if let Some(doc) = content_repo.get_published_by_slug(&slug).await? {
        return Ok(doc);
    }
    match content_repo.get_by_slug(&slug).await? {
        Some(_) => Err(ApiError::Forbidden),
        None => Err(ApiError::NotFound),
    }
}

/// Like [`published_doc`], and 410 when the owner has retired the page.
pub(crate) async fn readable_doc(
    content_repo: &SharedContentRepo,
    slug: &str,
) -> Result<Document, ApiError> {
    ensure_not_retired(published_doc(content_repo, slug).await?)
}

/// 410 for a page the owner has retired, with the notice the gateway shows; the document otherwise.
fn ensure_not_retired(doc: Document) -> Result<Document, ApiError> {
    match Retirement::from_metadata(&doc.metadata) {
        Some(retirement) => Err(ApiError::Gone(GoneNotice {
            title: doc.title,
            retired_on: retirement.retired_on,
            note: retirement.note,
            see: retirement.see,
        })),
        None => Ok(doc),
    }
}

#[derive(Serialize)]
pub struct PostItem {
    slug: String,
    title: String,
    summary: Option<String>,
    reading_min: i32,
    date: Option<String>,
    series: Option<SeriesPlacementOut>,
    /// The day it was last saved, for "updated" labels and recency sorting.
    updated: String,
    /// When its newest "what changed" note was written (RFC 3339), for the cards'
    /// "● updated" badge.
    #[serde(with = "time::serde::rfc3339::option")]
    changed: Option<time::OffsetDateTime>,
    metadata: JsonValue,
}

#[derive(Serialize)]
pub struct PostNavItem {
    slug: String,
    title: String,
}

impl From<AdjacentDoc> for PostNavItem {
    fn from(a: AdjacentDoc) -> Self {
        PostNavItem {
            slug: a.slug,
            title: a.title,
        }
    }
}

/// A suggested post, with the reason it is suggested.
#[derive(Serialize)]
pub struct RelatedItem {
    slug: String,
    title: String,
    reason: String,
}

impl From<crate::domain::Related> for RelatedItem {
    fn from(r: crate::domain::Related) -> Self {
        RelatedItem {
            slug: r.slug,
            title: r.title,
            reason: r.reason.label(),
        }
    }
}

/// A backlink carries its own path — see `ports::Backlink` for why prev/next
/// don't need to.
#[derive(Serialize)]
pub struct BacklinkItem {
    slug: String,
    title: String,
    href: String,
    kind: &'static str,
}

impl From<crate::app::ports::Backlink> for BacklinkItem {
    fn from(b: crate::app::ports::Backlink) -> Self {
        BacklinkItem {
            slug: b.slug,
            title: b.title,
            href: b.href,
            kind: b.kind.as_str(),
        }
    }
}

#[derive(Serialize)]
pub struct PostDetail {
    slug: String,
    title: String,
    summary: Option<String>,
    body_html: String,
    reading_min: i32,
    word_count: usize,
    /// The `h2`/`h3` outline, for the contents rail.
    headings: Vec<crate::infra::outline::Heading>,
    date: Option<String>,
    updated: String,
    kind: String,
    cover_image: Option<String>,
    series: Option<SeriesPlacementOut>,
    metadata: JsonValue,
    prev: Option<PostNavItem>,
    next: Option<PostNavItem>,
    related: Vec<RelatedItem>,
    backlinks: Vec<BacklinkItem>,
    /// The documents to read before this one, named by the author.
    read_first: Vec<BacklinkItem>,
    series_prev: Option<PostNavItem>,
    series_next: Option<PostNavItem>,
    /// "What changed" notes, newest first.
    changes: Vec<ChangeOut>,
}

fn item(d: Document) -> PostItem {
    PostItem {
        slug: d.slug,
        title: d.title,
        summary: d.summary.map(plain_summary),
        reading_min: d.reading_min,
        date: d.lifecycle.published_at().map(|t| t.date().to_string()),
        series: d.series.map(SeriesPlacementOut::from),
        updated: d.updated_at.date().to_string(),
        changed: None,
        metadata: for_readers(d.metadata),
    }
}

impl From<DocumentDetail> for PostDetail {
    fn from(d: DocumentDetail) -> Self {
        let doc = d.doc;
        // Prose words only: markup, directive syntax and code don't count.
        let word_count = crate::infra::search_text::reader_text(&doc.body_html)
            .split_whitespace()
            .count();
        let headings = crate::infra::outline::headings(&doc.body_html);
        PostDetail {
            slug: doc.slug,
            title: doc.title,
            summary: doc.summary,
            body_html: doc.body_html,
            reading_min: doc.reading_min,
            word_count,
            headings,
            date: doc.lifecycle.published_at().map(|t| t.date().to_string()),
            updated: doc.updated_at.date().to_string(),
            kind: doc.kind.as_str().to_owned(),
            cover_image: doc.cover_image,
            series: doc.series.map(SeriesPlacementOut::from),
            metadata: for_readers(doc.metadata),
            prev: d.prev.map(PostNavItem::from),
            next: d.next.map(PostNavItem::from),
            related: d.related.into_iter().map(RelatedItem::from).collect(),
            backlinks: d.backlinks.into_iter().map(BacklinkItem::from).collect(),
            read_first: d.read_first.into_iter().map(BacklinkItem::from).collect(),
            series_prev: d.series_prev.map(PostNavItem::from),
            series_next: d.series_next.map(PostNavItem::from),
            changes: Vec::new(),
        }
    }
}

pub async fn list_posts(
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
) -> Result<Json<Vec<PostItem>>, ApiError> {
    let docs = content_repo.list_published_posts().await?;
    let changed = PgDocumentChanges::new(pool).latest_by_document().await?;
    Ok(Json(
        docs.into_iter()
            .map(|d| PostItem {
                changed: changed.get(&d.id).copied(),
                ..item(d)
            })
            .collect(),
    ))
}

/// A TIL with the post it grew into, when one links to it.
#[derive(Serialize)]
pub struct TilItem {
    #[serde(flatten)]
    note: PostItem,
    grew_into: Option<PostNavItem>,
    /// The note itself: the list opens one in place.
    body_html: String,
}

/// Every published TIL, newest first. A note that a published post links to with `[[slug]]`
/// carries that post, so the list can say "Grew into a post".
pub async fn list_til(
    State(content_repo): State<SharedContentRepo>,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<TilItem>>, ApiError> {
    let mut notes = content_repo
        .list_published_by_kind(Kind::Til.as_str())
        .await?;
    notes.sort_by_key(|note| std::cmp::Reverse(note.published_at()));
    let slugs: Vec<String> = notes.iter().map(|note| note.slug.to_string()).collect();
    let mut grown = crate::infra::repo::first_post_linking_to(&pool, &slugs).await?;
    Ok(Json(
        notes
            .into_iter()
            .map(|note| {
                let grew_into = grown
                    .remove(&note.slug.to_string())
                    .map(|(slug, title)| PostNavItem { slug, title });
                TilItem {
                    body_html: note.body_html.clone(),
                    note: item(note),
                    grew_into,
                }
            })
            .collect(),
    ))
}

/// What the footer shows: confirmed readers, recent publishing pace, the newest post, and the
/// last year of posts (oldest first) for its timeline.
#[derive(Serialize)]
pub struct FooterSummary {
    subscribers: i64,
    posts_last_90_days: usize,
    latest: Option<PostItem>,
    year: Vec<PostItem>,
}

pub async fn footer_summary(
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
) -> Result<Json<FooterSummary>, ApiError> {
    let now = time::OffsetDateTime::now_utc();
    let mut posts = content_repo.list_published_posts().await?;
    posts.retain(|d| d.published_at().is_some_and(|at| at <= now));
    posts.sort_by_key(Document::published_at);
    let posts_last_90_days = crate::domain::published_within(&posts, now, time::Duration::days(90));
    let latest = posts.last().cloned().map(item);
    let year_ago = now - time::Duration::days(365);
    posts.retain(|d| d.published_at().is_some_and(|at| at > year_ago));
    let subscribers = PgSubscriberRepository::new(pool).count_confirmed().await?;
    Ok(Json(FooterSummary {
        subscribers,
        posts_last_90_days,
        latest,
        year: posts.into_iter().map(item).collect(),
    }))
}

/// Published slugs per header area, for the reader-progress rings (`domain::navigation`).
pub async fn nav_summary(
    State(content_repo): State<SharedContentRepo>,
) -> Result<Json<crate::domain::NavSummary>, ApiError> {
    let posts = content_repo.list_published_posts().await?;
    let wiki = content_repo.list_published_by_kind("wiki").await?;
    Ok(Json(crate::domain::NavSummary::build(
        &posts,
        &wiki,
        time::OffsetDateTime::now_utc(),
    )))
}

/// A wiki book with its pages in reading order. The title, summary and
/// metadata are the root page's, which is the book's title page.
#[derive(Serialize)]
pub struct WikiBookItem {
    slug: String,
    title: String,
    summary: Option<String>,
    metadata: JsonValue,
    /// The day any of its pages last changed.
    updated: Option<String>,
    pages: Vec<PostItem>,
}

impl From<Book<'_>> for WikiBookItem {
    fn from(book: Book<'_>) -> Self {
        let root = book.root();
        WikiBookItem {
            title: book.title().to_owned(),
            summary: root.and_then(|r| r.summary.clone()).map(plain_summary),
            metadata: root.map_or_else(
                || JsonValue::Object(Default::default()),
                |r| for_readers(r.metadata.clone()),
            ),
            updated: book
                .pages
                .iter()
                .map(|p| p.updated_at)
                .max()
                .map(|at| at.date().to_string()),
            pages: book.pages.into_iter().cloned().map(item).collect(),
            slug: book.slug,
        }
    }
}

/// Every published wiki page, shelved into books.
pub async fn list_wiki(
    State(content_repo): State<SharedContentRepo>,
) -> Result<Json<Vec<WikiBookItem>>, ApiError> {
    let pages = content_repo.list_published_by_kind("wiki").await?;
    Ok(Json(
        shelve(&pages).into_iter().map(WikiBookItem::from).collect(),
    ))
}

/// One entry in a wiki page's public history.
#[derive(Serialize)]
pub struct HistoryItem {
    date: String,
    #[serde(flatten)]
    change: Change,
}

/// What a published wiki page's readers saw change, newest first. Only
/// versions saved while published count: drafts before publication were
/// never public.
pub async fn wiki_history(
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
) -> Result<Json<Vec<HistoryItem>>, ApiError> {
    let doc = published_doc(&content_repo, &slug).await?;
    if doc.kind != Kind::Wiki {
        return Err(ApiError::NotFound);
    }
    let revisions = PgRevisionRepository::new(pool).list(&doc.slug).await?;
    // The list is capped at the retention limit; a full list may have lost
    // its oldest versions, including the one that published the page.
    let starts_at_creation = i64::try_from(revisions.len()).is_ok_and(|n| n < REVISION_RETENTION);
    let versions: Vec<Version<'_>> = revisions
        .iter()
        .rev()
        .filter(|r| r.status == Status::Published.as_str())
        .map(|r| Version {
            saved_at: r.created_at,
            title: &r.title,
            body_markdown: &r.body_markdown,
        })
        .collect();
    Ok(Json(
        page_history(&versions, starts_at_creation)
            .into_iter()
            .map(|entry| HistoryItem {
                date: entry.saved_at.date().to_string(),
                change: entry.change,
            })
            .collect(),
    ))
}

/// Detail for any published doc by slug (posts, pages, wiki).
pub async fn get_doc(
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
) -> Result<Json<PostDetail>, ApiError> {
    let doc = readable_doc(&content_repo, &slug).await?;
    Ok(Json(assemble_detail(pool, doc).await?))
}

/// The text of a post as one Markdown file: its title as the heading, then the body with every `:::` block written as
/// plain Markdown (a callout as a labelled quote, tabs as headings), so the file reads anywhere. "Copy post as Markdown"
/// copies this same text, so the file and the button never differ.
fn markdown_document(title: &str, body_markdown: &str) -> String {
    format!(
        "# {title}\n\n{}",
        render::fallback::plain_markdown(body_markdown)
    )
}

/// A published post's own Markdown (`/writing/<slug>.md`). Only public posts: a draft, a page or an
/// unknown slug is a 404, so the file never reveals that a draft exists. Marked `noindex` with the post
/// as canonical, so search engines keep indexing the page and not this copy.
pub async fn get_post_markdown(
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
) -> Result<Response, ApiError> {
    let slug = crate::api::parse_slug_or_404(&slug)?;
    let doc = content_repo
        .get_published_by_slug(&slug)
        .await?
        .filter(|doc| doc.kind == Kind::Post)
        .ok_or(ApiError::NotFound)?;
    let doc = ensure_not_retired(doc)?;
    let canonical = format!(
        "{}{}",
        crate::config::site_url(),
        crate::domain::post_path(&doc.slug)
    );
    let headers = [
        (
            header::CONTENT_TYPE,
            HeaderValue::from_static("text/markdown; charset=utf-8"),
        ),
        (
            HeaderName::from_static("x-robots-tag"),
            HeaderValue::from_static("noindex"),
        ),
        (
            header::LINK,
            HeaderValue::from_str(&format!("<{canonical}>; rel=\"canonical\""))
                .map_err(|_| ApiError::NotFound)?,
        ),
    ];
    Ok((headers, markdown_document(&doc.title, &doc.body_markdown)).into_response())
}

/// One retired page, as the frontend's gateway needs it to answer 410 itself.
#[derive(Serialize)]
pub struct RetiredPage {
    path: String,
    #[serde(flatten)]
    notice: GoneNotice,
}

/// Every retired page and its address. Next can only set a response status from its
/// proxy, so that asks this list (cached for a minute) before routing a request.
pub async fn list_retired(
    State(content_repo): State<SharedContentRepo>,
) -> Result<Json<Vec<RetiredPage>>, ApiError> {
    let retired = content_repo
        .list_all()
        .await?
        .into_iter()
        .filter(|doc| doc.status() == Status::Published)
        .filter_map(|doc| {
            let retirement = Retirement::from_metadata(&doc.metadata)?;
            Some(RetiredPage {
                path: public_path(doc.kind, &doc.slug, &doc.metadata)?,
                notice: GoneNotice {
                    title: doc.title,
                    retired_on: retirement.retired_on,
                    note: retirement.note,
                    see: retirement.see,
                },
            })
        })
        .collect();
    Ok(Json(retired))
}

/// Rendered detail for a doc of any status — the admin draft preview. Guarded by
/// `AuthUser`, so a draft is never reachable without a valid session.
pub async fn get_doc_admin(
    _user: crate::api::auth::AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
) -> Result<Json<PostDetail>, ApiError> {
    let slug = crate::api::parse_slug_or_404(&slug)?;
    let doc = content_repo
        .get_by_slug(&slug)
        .await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(assemble_detail(pool, doc).await?))
}

/// How many posts the editor's "More like this" offers.
const EDITOR_RELATED: usize = 6;

/// Published posts close to a document as last saved, for the editor to link: nearest in
/// meaning when the document has an embedding, shared tags otherwise (so it works with AI off).
pub async fn get_related_admin(
    _user: crate::api::auth::AuthUser,
    State(pool): State<PgPool>,
    Path(slug): Path<String>,
) -> Result<Json<Vec<RelatedItem>>, ApiError> {
    let slug = crate::api::parse_slug_or_404(&slug)?;
    let related = PgDocumentAdjacencyRepository::new(pool)
        .related_posts(slug.as_str(), EDITOR_RELATED)
        .await?;
    Ok(Json(related.into_iter().map(RelatedItem::from).collect()))
}

/// Attach adjacency/related/series links and build the response. Shared so the public
/// and admin-preview endpoints render a doc identically.
async fn assemble_detail(pool: PgPool, doc: Document) -> Result<PostDetail, ApiError> {
    let changes = PgDocumentChanges::new(pool.clone()).list(doc.id).await?;
    let adjacency = PgDocumentAdjacencyRepository::new(pool);
    let detail = AssembleDocumentDetail::new(&adjacency).execute(doc).await?;
    Ok(PostDetail {
        changes: changes.into_iter().map(ChangeOut::from).collect(),
        ..detail.into()
    })
}

// ── Comments ──────────────────────────────────────────────────────────────────

#[derive(Serialize)]
pub struct CommentOut {
    id: Uuid,
    name: String,
    body: String,
    /// The body as safe HTML (Markdown, highlighted code), see `MarkdownRenderer::render_comment`.
    html: String,
    date: String,
    /// The top-level comment this answers.
    parent_id: Option<Uuid>,
    by_owner: bool,
    /// The comment is saved but waits for the owner; only the author's own answer to a post says so.
    held: bool,
}

impl CommentOut {
    fn from_comment(c: Comment) -> Self {
        Self {
            html: COMMENT_RENDERER.render_comment(&c.body),
            id: c.id,
            name: c.name,
            body: c.body,
            date: c.created_at.date().to_string(),
            parent_id: c.parent_id,
            by_owner: c.by_owner,
            held: c.held,
        }
    }
}

/// One renderer for every comment: building the highlighter is the cost, not rendering.
static COMMENT_RENDERER: LazyLock<MarkdownRenderer> = LazyLock::new(MarkdownRenderer::new);

#[derive(Deserialize)]
pub struct CommentIn {
    name: String,
    body: String,
    /// The comment this answers.
    #[serde(default)]
    parent_id: Option<Uuid>,
    /// Asks for an email when someone replies (confirmed first, like the newsletter).
    #[serde(default)]
    notify_email: Option<String>,
    /// Honeypot — hidden in the UI, so a non-empty value means a bot.
    #[serde(default)]
    website: String,
}

pub async fn list_comments(
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
) -> Result<Json<Vec<CommentOut>>, ApiError> {
    let doc = published_doc(&content_repo, &slug).await?;

    let comments = comment_repo(&pool).list(doc.id).await?;
    Ok(Json(
        comments.into_iter().map(CommentOut::from_comment).collect(),
    ))
}

/// A body is checked the same way to preview and to post.
fn check_comment_body(body: &str) -> Result<&str, ApiError> {
    let body = body.trim();
    if body.is_empty() {
        return Err(ApiError::BadRequest("write something first".into()));
    }
    if body.len() > MAX_COMMENT_BYTES {
        return Err(ApiError::BadRequest("that comment is too long".into()));
    }
    Ok(body)
}

const MAX_COMMENT_BYTES: usize = 4000;

#[derive(Deserialize)]
pub struct CommentPreviewIn {
    body: String,
}

#[derive(Serialize)]
pub struct CommentPreviewOut {
    html: String,
}

/// What a comment will look like, for the form's Preview tab. Public, so it is limited like posting is.
pub async fn preview_comment(
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<CommentPreviewIn>,
) -> Result<Json<CommentPreviewOut>, ApiError> {
    limiter
        .check(
            &format!("comment-preview:{}", client_ip(&headers)),
            60,
            Duration::from_secs(60),
        )
        .map_err(|retry_after| ApiError::TooManyRequests { retry_after })?;
    // An empty preview is not an error: the tab says there is nothing to show.
    let body = req.body.trim();
    if body.len() > MAX_COMMENT_BYTES {
        return Err(ApiError::BadRequest("that comment is too long".into()));
    }
    Ok(Json(CommentPreviewOut {
        html: COMMENT_RENDERER.render_comment(body),
    }))
}

// One extractor per thing the handler reads, which is how axum hands them over.
#[allow(clippy::too_many_arguments)]
pub async fn create_comment(
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    State(limiter): State<Arc<RateLimiter>>,
    State(settings): State<SharedSiteSettingsRepo>,
    State(hub): State<NotificationHub>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    Json(body): Json<CommentIn>,
) -> Result<Json<CommentOut>, ApiError> {
    // The frontend already hides the form when disabled — this is the real
    // gate, so a direct API call can't post a comment nobody can see anyway.
    let profile = crate::api::profile::load(&settings).await?;
    if !profile.comments_enabled {
        return Err(ApiError::NotFound);
    }
    // Honeypot filled → accept-but-drop, so the bot doesn't learn it was caught.
    if !body.website.trim().is_empty() {
        return Ok(Json(CommentOut {
            id: Uuid::now_v7(),
            name: body.name.trim().to_owned(),
            body: body.body.trim().to_owned(),
            html: String::new(),
            date: time::OffsetDateTime::now_utc().date().to_string(),
            parent_id: None,
            by_owner: false,
            held: profile.comments_hold,
        }));
    }
    limiter
        .check(
            &format!("comment:{}", client_ip(&headers)),
            10,
            Duration::from_secs(60),
        )
        .map_err(|retry_after| ApiError::TooManyRequests { retry_after })?;
    // Basic validation — keep it simple, no auth required.
    let name = body.name.trim();
    if name.is_empty() {
        return Err(ApiError::BadRequest("name and body are required".into()));
    }
    if name.len() > 80 {
        return Err(ApiError::BadRequest("name or body too long".into()));
    }
    let text = check_comment_body(&body.body)?;
    let notify_email = match body.notify_email.as_deref().map(str::trim) {
        None | Some("") => None,
        Some(address) if is_plausible_email(address) => Some(address.to_lowercase()),
        Some(_) => {
            return Err(ApiError::BadRequest(
                "that email does not look right".into(),
            ));
        }
    };

    let doc = published_doc(&content_repo, &slug).await?;

    let stored = comment_repo(&pool)
        .insert(
            doc.id,
            &NewComment {
                name,
                body: text,
                parent_id: body.parent_id,
                held: profile.comments_hold,
                by_owner: false,
                notify_email: notify_email.as_deref(),
            },
        )
        .await?;
    let comment = match stored {
        Ok(comment) => comment,
        Err(CommentRefused::NoSuchParent) => return Err(ApiError::NotFound),
    };
    if comment.held {
        let told = insert_notification_about(
            &PgNotificationRepository::new(pool),
            &hub,
            comment.id,
            "comment",
            &format!("{} commented on {}", comment.name, doc.title),
            "Waiting for your approval",
            Some("/admin/comments"),
            Some(&doc.slug),
        )
        .await;
        if let Err(err) = told {
            tracing::warn!("could not record the comment notification: {err}");
        }
    }
    Ok(Json(CommentOut::from_comment(comment)))
}

/// The page behind the confirmation mail's link.
pub async fn confirm_comment_alert(
    State(pool): State<PgPool>,
    Path(token): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if comment_repo(&pool).confirm_reply_alert(token).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

/// The stop link of a reply mail, and what a mail client POSTs from its own unsubscribe button.
pub async fn stop_comment_alert(
    State(pool): State<PgPool>,
    Path(token): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if comment_repo(&pool).stop_reply_alert(token).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

// ── Reactions ─────────────────────────────────────────────────────────────────

const REACTION_KINDS: &[&str] = &["like", "useful", "clear", "thought"];

#[derive(Serialize)]
pub struct ReactionSummary {
    counts: std::collections::HashMap<String, i64>,
    mine: Vec<String>,
}

fn reaction_summary(counts: Vec<(String, i64)>, mine: Vec<String>) -> ReactionSummary {
    ReactionSummary {
        counts: counts.into_iter().collect(),
        mine,
    }
}

#[derive(Deserialize)]
pub struct ReactorQ {
    reactor: Option<String>,
}

pub async fn list_reactions(
    State(pool): State<PgPool>,
    Path(slug): Path<String>,
    Query(q): Query<ReactorQ>,
) -> Result<Json<ReactionSummary>, ApiError> {
    let (counts, mine) = reaction_repo(&pool)
        .summary(&slug, q.reactor.as_deref().unwrap_or(""))
        .await?;
    Ok(Json(reaction_summary(counts, mine)))
}

#[derive(Deserialize)]
pub struct ReactionReq {
    kind: String,
    reactor: String,
}

pub async fn create_reaction(
    State(pool): State<PgPool>,
    State(limiter): State<std::sync::Arc<RateLimiter>>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    Json(req): Json<ReactionReq>,
) -> Result<Json<ReactionSummary>, ApiError> {
    if !REACTION_KINDS.contains(&req.kind.as_str()) {
        return Err(ApiError::BadRequest("unknown reaction".to_owned()));
    }
    // The frontend generates a `crypto.randomUUID()` (36 chars) as this identity, so a
    // reasonable minimum blocks a non-browser caller from picking a trivially guessable
    // value (e.g. "a") that another visitor's own generated id might collide with.
    if req.reactor.len() < 16 || req.reactor.len() > 100 {
        return Err(ApiError::BadRequest("invalid reactor".to_owned()));
    }
    let ip = client_ip(&headers);
    limiter
        .check(&format!("react:{ip}"), 60, Duration::from_secs(60))
        .map_err(|retry_after| ApiError::TooManyRequests { retry_after })?;
    let reactions = reaction_repo(&pool);
    if reactions
        .toggle(&slug, &req.kind, &req.reactor)
        .await?
        .is_none()
    {
        return Err(ApiError::NotFound);
    }
    let (counts, mine) = reactions.summary(&slug, &req.reactor).await?;
    Ok(Json(reaction_summary(counts, mine)))
}

#[cfg(test)]
mod tests {
    use super::markdown_document;

    #[test]
    fn markdown_document_puts_the_title_over_the_body_and_ends_with_one_newline() {
        let text = markdown_document(
            "Hazard pointers",
            "\nFirst paragraph.\n\n```rust\nlet x = 1;\n```\n\n",
        );
        assert_eq!(
            text,
            "# Hazard pointers\n\nFirst paragraph.\n\n```rust\nlet x = 1;\n```\n"
        );
    }
}
