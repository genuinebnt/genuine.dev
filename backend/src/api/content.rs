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
use crate::app::ports::{CommentRepository, ContentRepository, ReactionRepository};
use crate::domain::{Document, Slug};
use crate::infra::cache::SharedContentRepo;
use crate::infra::ratelimit::{RateLimiter, client_ip};
use crate::infra::repo::{self, AdjacentPost, PgCommentRepository, PgReactionRepository};

fn comment_repo(pool: &PgPool) -> PgCommentRepository {
    PgCommentRepository::new(pool.clone())
}

fn reaction_repo(pool: &PgPool) -> PgReactionRepository {
    PgReactionRepository::new(pool.clone())
}

async fn published_doc(content_repo: &SharedContentRepo, slug: &str) -> Result<Document, ApiError> {
    let slug = Slug::parse(slug).map_err(|_| ApiError::NotFound)?;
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

impl From<AdjacentPost> for PostNavItem {
    fn from(a: AdjacentPost) -> Self {
        PostNavItem {
            slug: a.slug,
            title: a.title,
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

#[allow(clippy::too_many_arguments)]
fn detail(
    d: Document,
    prev: Option<AdjacentPost>,
    next: Option<AdjacentPost>,
    related: Vec<AdjacentPost>,
    series_prev: Option<AdjacentPost>,
    series_next: Option<AdjacentPost>,
    wiki_prev: Option<PostNavItem>,
    wiki_next: Option<PostNavItem>,
) -> PostDetail {
    PostDetail {
        slug: d.slug.clone(),
        title: d.title,
        summary: d.summary,
        body_html: d.body_html,
        reading_min: d.reading_min,
        date: d.published_at.map(|t| t.date().to_string()),
        kind: d.kind.as_str().to_owned(),
        cover_image: d.cover_image,
        metadata: d.metadata,
        prev: prev.map(PostNavItem::from),
        next: next.map(PostNavItem::from),
        related: related.into_iter().map(PostNavItem::from).collect(),
        series_prev: series_prev.map(PostNavItem::from),
        series_next: series_next.map(PostNavItem::from),
        wiki_prev,
        wiki_next,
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
    Ok(Json(assemble_detail(&pool, doc).await?))
}

/// Rendered detail for a doc of any status — the admin draft preview. Guarded by
/// `AuthUser`, so a draft is never reachable without a valid session.
pub async fn get_doc_admin(
    _user: crate::api::auth::AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
) -> Result<Json<PostDetail>, ApiError> {
    let slug = Slug::parse(&slug).map_err(|_| ApiError::NotFound)?;
    let doc = content_repo
        .get_by_slug(&slug)
        .await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(assemble_detail(&pool, doc).await?))
}

/// Attach adjacency/related/series links and build the response. Shared so the public
/// and admin-preview endpoints render a doc identically.
async fn assemble_detail(pool: &PgPool, doc: Document) -> Result<PostDetail, ApiError> {
    // Posts and projects both get prev/next within their own kind; related posts
    // and series links stay post-only. Pages have no adjacency.
    let (prev, next) = match doc.kind {
        crate::domain::Kind::Post | crate::domain::Kind::Project => {
            repo::get_adjacent_docs(pool, &doc.slug, doc.kind.as_str()).await?
        }
        _ => (None, None),
    };
    let (related, series_prev, series_next) = if doc.kind == crate::domain::Kind::Post {
        let related = repo::get_related_posts(pool, &doc.slug, 4).await?;
        let (series_prev, series_next) = repo::get_series_neighbors(pool, &doc.slug).await?;
        (related, series_prev, series_next)
    } else {
        (vec![], None, None)
    };
    let (wiki_prev, wiki_next) = if doc.kind == crate::domain::Kind::Wiki {
        wiki_neighbors(pool, &doc).await?
    } else {
        (None, None)
    };
    Ok(detail(
        doc,
        prev,
        next,
        related,
        series_prev,
        series_next,
        wiki_prev,
        wiki_next,
    ))
}

/// Book-wide prev/next in depth-first reading order. Unlike series' flat
/// `part` comparison, DFS order isn't a sortable SQL column, so this fetches
/// the whole book flat (one non-recursive query) and walks the tree in
/// process — the codebase has no recursive CTEs, and a book's chapter count
/// is small enough that this is simpler than one.
async fn wiki_neighbors(
    pool: &PgPool,
    doc: &Document,
) -> Result<(Option<PostNavItem>, Option<PostNavItem>), ApiError> {
    let Some(book) = doc
        .metadata
        .get("wiki")
        .and_then(|w| w.get("book"))
        .and_then(|b| b.as_str())
    else {
        return Ok((None, None));
    };
    let rows = repo::list_book_flat(pool, book).await?;
    let wiki_rows: Vec<crate::domain::WikiRow> = rows
        .into_iter()
        .map(|r| crate::domain::WikiRow {
            slug: r.slug,
            title: r.title,
            parent: r.parent,
            order: r.order,
        })
        .collect();
    let tree = crate::domain::build_tree(wiki_rows);
    let flat = crate::domain::dfs_flatten(&tree);
    let Some(idx) = flat.iter().position(|n| n.slug == doc.slug) else {
        return Ok((None, None));
    };
    let prev = idx
        .checked_sub(1)
        .and_then(|i| flat.get(i))
        .map(|n| PostNavItem {
            slug: n.slug.clone(),
            title: n.title.clone(),
        });
    let next = flat.get(idx + 1).map(|n| PostNavItem {
        slug: n.slug.clone(),
        title: n.title.clone(),
    });
    Ok((prev, next))
}

#[derive(Deserialize)]
pub struct SearchQ {
    q: String,
}

pub async fn search(
    State(content_repo): State<SharedContentRepo>,
    Query(query): Query<SearchQ>,
) -> Result<Json<Vec<PostItem>>, ApiError> {
    let docs = content_repo.search_published(&query.q).await?;
    Ok(Json(docs.into_iter().map(item).collect()))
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
    Path(slug): Path<String>,
    headers: HeaderMap,
    Json(body): Json<CommentIn>,
) -> Result<Json<CommentOut>, ApiError> {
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
    if req.reactor.trim().is_empty() || req.reactor.len() > 100 {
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
