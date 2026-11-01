//! Public content endpoints (posts, projects, pages, search, comments).

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, Query, State};
use axum::http::HeaderMap;
use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;
use sqlx::PgPool;
use uuid::Uuid;

use crate::api::ApiError;
use crate::app::document_detail::{AssembleDocumentDetail, DocumentDetail};
use crate::app::ports::SubscriberRepository as _;
use crate::app::ports::{AdjacentDoc, CommentRepository, ContentRepository, ReactionRepository};
use crate::domain::{Document, Kind};
use crate::infra::cache::{SharedContentRepo, SharedSiteSettingsRepo};
use crate::infra::ratelimit::{RateLimiter, client_ip};
use crate::infra::repo::{
    self, PgCommentRepository, PgDocumentAdjacencyRepository, PgReactionRepository,
};
use crate::infra::subscribers::PgSubscriberRepository;

fn comment_repo(pool: &PgPool) -> PgCommentRepository {
    PgCommentRepository::new(pool.clone())
}

fn reaction_repo(pool: &PgPool) -> PgReactionRepository {
    PgReactionRepository::new(pool.clone())
}

async fn published_doc(content_repo: &SharedContentRepo, slug: &str) -> Result<Document, ApiError> {
    let slug = crate::api::parse_slug_or_404(slug)?;
    content_repo
        .get_published_by_slug(&slug)
        .await?
        .ok_or(ApiError::NotFound)
}

#[derive(Serialize)]
pub struct PostItem {
    slug: String,
    title: String,
    summary: Option<String>,
    reading_min: i32,
    date: Option<String>,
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

/// A backlink carries its own path — see `ports::Backlink` for why prev/next
/// don't need to.
#[derive(Serialize)]
pub struct BacklinkItem {
    slug: String,
    title: String,
    href: String,
}

impl From<crate::app::ports::Backlink> for BacklinkItem {
    fn from(b: crate::app::ports::Backlink) -> Self {
        BacklinkItem {
            slug: b.slug,
            title: b.title,
            href: b.href,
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
    date: Option<String>,
    kind: String,
    cover_image: Option<String>,
    metadata: JsonValue,
    prev: Option<PostNavItem>,
    next: Option<PostNavItem>,
    related: Vec<PostNavItem>,
    backlinks: Vec<BacklinkItem>,
    series_prev: Option<PostNavItem>,
    series_next: Option<PostNavItem>,
    wiki_prev: Option<PostNavItem>,
    wiki_next: Option<PostNavItem>,
}

fn item(d: Document) -> PostItem {
    PostItem {
        slug: d.slug,
        title: d.title,
        summary: d.summary,
        reading_min: d.reading_min,
        date: d.published_at.map(|t| t.date().to_string()),
        metadata: d.metadata,
    }
}

impl From<DocumentDetail> for PostDetail {
    fn from(d: DocumentDetail) -> Self {
        let doc = d.doc;
        PostDetail {
            slug: doc.slug,
            title: doc.title,
            summary: doc.summary,
            body_html: doc.body_html,
            reading_min: doc.reading_min,
            date: doc.published_at.map(|t| t.date().to_string()),
            kind: doc.kind.as_str().to_owned(),
            cover_image: doc.cover_image,
            metadata: doc.metadata,
            prev: d.prev.map(PostNavItem::from),
            next: d.next.map(PostNavItem::from),
            related: d.related.into_iter().map(PostNavItem::from).collect(),
            backlinks: d.backlinks.into_iter().map(BacklinkItem::from).collect(),
            series_prev: d.series_prev.map(PostNavItem::from),
            series_next: d.series_next.map(PostNavItem::from),
            wiki_prev: d.wiki_prev.map(PostNavItem::from),
            wiki_next: d.wiki_next.map(PostNavItem::from),
        }
    }
}

pub async fn list_posts(
    State(content_repo): State<SharedContentRepo>,
) -> Result<Json<Vec<PostItem>>, ApiError> {
    let docs = content_repo.list_published_posts().await?;
    Ok(Json(docs.into_iter().map(item).collect()))
}

pub async fn list_projects(
    State(content_repo): State<SharedContentRepo>,
) -> Result<Json<Vec<PostItem>>, ApiError> {
    let docs = content_repo.list_published_by_kind("project").await?;
    Ok(Json(docs.into_iter().map(item).collect()))
}

/// What the footer shows: confirmed readers, recent publishing pace, and the newest post.
#[derive(Serialize)]
pub struct FooterSummary {
    subscribers: i64,
    posts_last_90_days: usize,
    latest: Option<PostItem>,
}

pub async fn footer_summary(
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
) -> Result<Json<FooterSummary>, ApiError> {
    let posts = content_repo.list_published_posts().await?;
    let now = time::OffsetDateTime::now_utc();
    let posts_last_90_days = crate::domain::published_within(&posts, now, time::Duration::days(90));
    let latest = posts
        .into_iter()
        .filter(|d| d.published_at.is_some_and(|at| at <= now))
        .max_by_key(|d| d.published_at)
        .map(item);
    let subscribers = PgSubscriberRepository::new(pool).count_confirmed().await?;
    Ok(Json(FooterSummary {
        subscribers,
        posts_last_90_days,
        latest,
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

pub async fn list_wiki(
    State(content_repo): State<SharedContentRepo>,
) -> Result<Json<Vec<PostItem>>, ApiError> {
    let docs = content_repo.list_published_by_kind("wiki").await?;
    Ok(Json(docs.into_iter().map(item).collect()))
}

/// Detail for any published doc by slug (posts, projects, pages).
pub async fn get_doc(
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
) -> Result<Json<PostDetail>, ApiError> {
    let doc = published_doc(&content_repo, &slug).await?;
    Ok(Json(assemble_detail(pool, doc).await?))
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

/// Attach adjacency/related/series links and build the response. Shared so the public
/// and admin-preview endpoints render a doc identically.
async fn assemble_detail(pool: PgPool, doc: Document) -> Result<PostDetail, ApiError> {
    let adjacency = PgDocumentAdjacencyRepository::new(pool);
    let detail = AssembleDocumentDetail::new(&adjacency).execute(doc).await?;
    Ok(detail.into())
}

#[derive(Deserialize)]
pub struct SearchQ {
    q: String,
}

/// A search hit: everything a listing needs, plus why it matched and where it
/// lives. `href`/`location` are resolved here rather than in the browser
/// because only the server knows a wiki chapter's book.
#[derive(Serialize)]
pub struct SearchItem {
    slug: String,
    title: String,
    summary: Option<String>,
    reading_min: i32,
    date: Option<String>,
    metadata: JsonValue,
    kind: String,
    href: String,
    /// Matched passage, with matches wrapped in `repo::MATCH_START`/`MATCH_END`
    /// control characters. `None` when the match was in the title only.
    snippet: Option<String>,
    /// Human-readable place in the corpus — "Wiki · Rust interview prep",
    /// "Series · Crafting a parser", or just the kind.
    location: String,
}

pub async fn search(
    State(pool): State<PgPool>,
    Query(query): Query<SearchQ>,
) -> Result<Json<Vec<SearchItem>>, ApiError> {
    let hits = repo::search_published_with_snippets(&pool, &query.q).await?;
    Ok(Json(
        hits.into_iter()
            .filter_map(|hit| {
                let doc = hit.document;
                Some(SearchItem {
                    href: crate::domain::public_path(doc.kind, &doc.slug, &doc.metadata)?,
                    location: location_of(&doc),
                    kind: doc.kind.as_str().to_owned(),
                    slug: doc.slug,
                    title: doc.title,
                    summary: doc.summary,
                    reading_min: doc.reading_min,
                    date: doc.published_at.map(|t| t.date().to_string()),
                    metadata: doc.metadata,
                    snippet: hit.snippet,
                })
            })
            .collect(),
    ))
}

/// Where a hit sits in the corpus, as the reader would say it.
fn location_of(doc: &Document) -> String {
    if let Some(book) = doc
        .metadata
        .get("wiki")
        .and_then(|w| w.get("book"))
        .and_then(|b| b.as_str())
    {
        return format!("Wiki · {book}");
    }
    if let Some(series) = doc
        .metadata
        .get("series")
        .and_then(|s| s.get("name"))
        .and_then(|n| n.as_str())
    {
        return format!("Series · {series}");
    }
    match doc.kind {
        Kind::Post => "Article".to_owned(),
        Kind::Project => "Project".to_owned(),
        Kind::Page => "Page".to_owned(),
        Kind::Wiki => "Wiki".to_owned(),
    }
}

// ── Comments ──────────────────────────────────────────────────────────────────

#[derive(Serialize)]
pub struct CommentOut {
    id: Uuid,
    name: String,
    body: String,
    date: String,
}

#[derive(Deserialize)]
pub struct CommentIn {
    name: String,
    body: String,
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
    let out = comments
        .into_iter()
        .map(|c| CommentOut {
            id: c.id,
            name: c.name,
            body: c.body,
            date: c.created_at.date().to_string(),
        })
        .collect();
    Ok(Json(out))
}

pub async fn create_comment(
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    State(limiter): State<Arc<RateLimiter>>,
    State(settings): State<SharedSiteSettingsRepo>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    Json(body): Json<CommentIn>,
) -> Result<Json<CommentOut>, ApiError> {
    // The frontend already hides the form when disabled — this is the real
    // gate, so a direct API call can't post a comment nobody can see anyway.
    if !crate::api::profile::load(&settings).await?.comments_enabled {
        return Err(ApiError::NotFound);
    }
    // Honeypot filled → accept-but-drop, so the bot doesn't learn it was caught.
    if !body.website.trim().is_empty() {
        return Ok(Json(CommentOut {
            id: Uuid::now_v7(),
            name: body.name.trim().to_owned(),
            body: body.body.trim().to_owned(),
            date: time::OffsetDateTime::now_utc().date().to_string(),
        }));
    }
    if !limiter.allow(
        &format!("comment:{}", client_ip(&headers)),
        10,
        Duration::from_secs(60),
    ) {
        return Err(ApiError::TooManyRequests);
    }
    // Basic validation — keep it simple, no auth required.
    if body.name.trim().is_empty() || body.body.trim().is_empty() {
        return Err(ApiError::BadRequest("name and body are required".into()));
    }
    if body.name.len() > 80 || body.body.len() > 4000 {
        return Err(ApiError::BadRequest("name or body too long".into()));
    }

    let doc = published_doc(&content_repo, &slug).await?;

    let comment = comment_repo(&pool)
        .insert(doc.id, body.name.trim(), body.body.trim())
        .await?;
    Ok(Json(CommentOut {
        id: comment.id,
        name: comment.name,
        body: comment.body,
        date: comment.created_at.date().to_string(),
    }))
}

// ── Reactions ─────────────────────────────────────────────────────────────────

const REACTION_KINDS: &[&str] = &["like"];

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
    if !limiter.allow(&format!("react:{ip}"), 60, Duration::from_secs(60)) {
        return Err(ApiError::TooManyRequests);
    }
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
