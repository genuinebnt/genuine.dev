//! Draft review links: the owner opens, lists and revokes them and answers comments;
//! a reviewer with the link reads the draft and, if allowed, comments on a passage.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, HeaderName, HeaderValue, StatusCode, header};
use axum::response::Response;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, NoteOnly, Noted};
use crate::app::ports::ContentRepository;
use crate::domain::{
    Document, ReviewAccess, ReviewComment, ReviewExpiry, ReviewLinkState, metadata_topic,
};
use crate::infra::cache::{SharedContentRepo, SharedSiteSettingsRepo};
use crate::infra::notifications::{
    NotificationHub, PgNotificationRepository, insert_notification, settle_and_refresh,
};
use crate::infra::ratelimit::{RateLimiter, client_ip};
use crate::infra::reviews::{PgReviewLinks, ReviewLink, StoredReviewComment};

#[derive(Serialize)]
pub struct LinkOut {
    token: String,
    access: ReviewAccess,
    state: ReviewLinkState,
    #[serde(with = "time::serde::rfc3339")]
    expires_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339")]
    created_at: OffsetDateTime,
    comments: i64,
    unresolved: i64,
    views: i64,
}

impl LinkOut {
    fn new(link: ReviewLink, comments: i64, unresolved: i64, now: OffsetDateTime) -> Self {
        Self {
            state: link.state(now),
            access: link.access(),
            token: link.token,
            expires_at: link.expires_at,
            created_at: link.created_at,
            views: link.views,
            comments,
            unresolved,
        }
    }
}

#[derive(Serialize)]
pub struct CommentOut {
    id: Uuid,
    anchor: String,
    body: String,
    author: String,
    from_owner: bool,
    resolved: bool,
    #[serde(with = "time::serde::rfc3339")]
    created_at: OffsetDateTime,
}

impl From<StoredReviewComment> for CommentOut {
    fn from(c: StoredReviewComment) -> Self {
        Self {
            id: c.id,
            anchor: c.anchor,
            body: c.body,
            author: c.author_name,
            from_owner: c.from_owner,
            resolved: c.resolved_at.is_some(),
            created_at: c.created_at,
        }
    }
}

async fn document(content: &SharedContentRepo, slug: &str) -> Result<Document, ApiError> {
    let slug = crate::api::parse_slug_or_404(slug)?;
    content.get_by_slug(&slug).await?.ok_or(ApiError::NotFound)
}

// ── Owner ─────────────────────────────────────────────────────────────────────

pub async fn list_links(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content): State<SharedContentRepo>,
    Path(slug): Path<String>,
) -> Result<Json<Vec<LinkOut>>, ApiError> {
    let doc = document(&content, &slug).await?;
    let now = OffsetDateTime::now_utc();
    let links = PgReviewLinks::new(pool).list_for_document(doc.id).await?;
    Ok(Json(
        links
            .into_iter()
            .map(|s| LinkOut::new(s.link, s.comments, s.unresolved, now))
            .collect(),
    ))
}

#[derive(Serialize)]
pub struct QuotedOut {
    id: Uuid,
    anchor: String,
    body: String,
    author: String,
    #[serde(with = "time::serde::rfc3339")]
    created_at: OffsetDateTime,
    /// Which paragraph of the draft it is about; null for the whole draft or words that are gone.
    paragraph: Option<usize>,
}

#[derive(Serialize)]
pub struct RequestOut {
    token: String,
    slug: String,
    title: String,
    views: i64,
    #[serde(with = "time::serde::rfc3339")]
    expires_at: OffsetDateTime,
    comments: i64,
    /// Comments neither resolved nor answered.
    waiting: i64,
    /// The newest one waiting, else the newest one.
    comment: Option<QuotedOut>,
}

/// Every open review link on any draft, those with comments to answer first.
pub async fn requests(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<RequestOut>>, ApiError> {
    let open = PgReviewLinks::new(pool)
        .open_requests(OffsetDateTime::now_utc())
        .await?;
    Ok(Json(
        open.into_iter()
            .map(|request| {
                let paragraph = request.paragraph;
                RequestOut {
                    token: request.token,
                    slug: request.slug,
                    title: request.title,
                    views: request.views,
                    expires_at: request.expires_at,
                    comments: request.comments,
                    waiting: request.waiting,
                    comment: request.comment.map(|comment| QuotedOut {
                        id: comment.id,
                        anchor: comment.anchor,
                        body: comment.body,
                        author: comment.author,
                        created_at: comment.created_at,
                        paragraph,
                    }),
                }
            })
            .collect(),
    ))
}

/// Keeps an open link open a week longer.
pub async fn extend_link(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(token): Path<String>,
) -> Result<StatusCode, ApiError> {
    if PgReviewLinks::new(pool)
        .extend(&token, OffsetDateTime::now_utc())
        .await?
    {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

#[derive(Deserialize)]
pub struct CreateLink {
    expires: ReviewExpiry,
    access: ReviewAccess,
}

pub async fn create_link(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content): State<SharedContentRepo>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    Json(req): Json<Noted<CreateLink>>,
) -> Result<Json<LinkOut>, ApiError> {
    let (journal, _) = JournalNote::resolve(req.journal, &headers)?;
    let req = req.body;
    let doc = document(&content, &slug).await?;
    let now = OffsetDateTime::now_utc();
    let link = PgReviewLinks::new(pool)
        .create(doc.id, req.access, req.expires, now, journal.as_ref())
        .await?;
    Ok(Json(LinkOut::new(link, 0, 0, now)))
}

pub async fn revoke_link(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(token): Path<String>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<StatusCode, ApiError> {
    let (journal, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    if PgReviewLinks::new(pool)
        .revoke(&token, journal.as_ref())
        .await?
    {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

/// Opens a link that was closed early again: the Undo of revoking one.
pub async fn reopen_link(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(token): Path<String>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<StatusCode, ApiError> {
    let (journal, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    if PgReviewLinks::new(pool)
        .reopen(&token, journal.as_ref())
        .await?
    {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

pub async fn link_comments(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(token): Path<String>,
) -> Result<Json<Vec<CommentOut>>, ApiError> {
    let links = PgReviewLinks::new(pool);
    let found = links.find(&token).await?.ok_or(ApiError::NotFound)?;
    let comments = links.comments(found.link.id).await?;
    Ok(Json(comments.into_iter().map(CommentOut::from).collect()))
}

#[derive(Deserialize)]
pub struct OwnerReply {
    #[serde(default)]
    anchor: String,
    body: String,
    /// The assistant names its reply so its journal row can point at it before the answer is back.
    #[serde(default)]
    id: Option<Uuid>,
}

/// The owner answers in the link's thread, under the site's name.
pub async fn reply(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(settings): State<SharedSiteSettingsRepo>,
    Path(token): Path<String>,
    headers: HeaderMap,
    Json(req): Json<Noted<OwnerReply>>,
) -> Result<Json<CommentOut>, ApiError> {
    let (journal, _) = JournalNote::resolve(req.journal, &headers)?;
    let req = req.body;
    let links = PgReviewLinks::new(pool);
    let found = links.find(&token).await?.ok_or(ApiError::NotFound)?;
    let brand = crate::api::profile::load(&settings).await?.brand;
    let comment = ReviewComment::new(&brand, &req.anchor, &req.body)?;
    let stored = links
        .add_comment(found.link.id, &comment, true, req.id, journal.as_ref())
        .await?;
    Ok(Json(stored.into()))
}

/// Withdraws one of the owner's replies, which the assistant's Undo does; a reviewer's own comment is refused.
pub async fn withdraw_reply(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<StatusCode, ApiError> {
    let (journal, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    if PgReviewLinks::new(pool)
        .delete_owner_reply(id, journal.as_ref())
        .await?
    {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

#[derive(Deserialize)]
pub struct Resolve {
    resolved: bool,
}

pub async fn set_resolved(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
    Path(id): Path<Uuid>,
    headers: HeaderMap,
    Json(req): Json<Noted<Resolve>>,
) -> Result<StatusCode, ApiError> {
    let (journal, _) = JournalNote::resolve(req.journal, &headers)?;
    if PgReviewLinks::new(pool.clone())
        .set_resolved(id, req.body.resolved, journal.as_ref())
        .await?
    {
        settle_and_refresh(pool, &hub).await;
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

// ── Reviewer ──────────────────────────────────────────────────────────────────

/// Marks every reviewer response private: tokens are bearer secrets, so nothing between
/// the reviewer and us may keep a copy, and a crawler that finds one must not index it.
pub async fn mark_private(mut response: Response) -> Response {
    let headers = response.headers_mut();
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    headers.insert(
        HeaderName::from_static("x-robots-tag"),
        HeaderValue::from_static("noindex, nofollow"),
    );
    response
}

/// What a review link shows while it is open. A closed link is a 404, like an unknown one.
#[derive(Serialize)]
pub struct OpenReview {
    title: String,
    summary: Option<String>,
    topic: String,
    reading_min: i32,
    body_html: String,
    access: ReviewAccess,
    #[serde(with = "time::serde::rfc3339")]
    expires_at: OffsetDateTime,
    /// Shown only on links that take comments, so a read-only reviewer sees the draft alone.
    comments: Vec<CommentOut>,
}

pub async fn open_review(
    State(pool): State<PgPool>,
    State(content): State<SharedContentRepo>,
    State(limiter): State<Arc<RateLimiter>>,
    Path(token): Path<String>,
    headers: HeaderMap,
) -> Result<Json<OpenReview>, ApiError> {
    // Per client, not per token: a guesser cycles tokens, so keying on the token would
    // never trip.
    limiter
        .check(
            &format!("review-open:{}", client_ip(&headers)),
            60,
            Duration::from_secs(60),
        )
        .map_err(|retry_after| ApiError::TooManyRequests { retry_after })?;
    let links = PgReviewLinks::new(pool);
    let found = links.find(&token).await?.ok_or(ApiError::NotFound)?;
    if found.link.state(OffsetDateTime::now_utc()) != ReviewLinkState::Open {
        return Err(ApiError::NotFound);
    }
    links.record_view(found.link.id).await?;
    let doc = document(&content, &found.document_slug).await?;
    let comments = if found.link.can_comment {
        links.comments(found.link.id).await?
    } else {
        Vec::new()
    };
    Ok(Json(OpenReview {
        topic: metadata_topic(&doc.metadata),
        title: doc.title,
        summary: doc.summary,
        reading_min: doc.reading_min,
        body_html: doc.body_html,
        access: found.link.access(),
        expires_at: found.link.expires_at,
        comments: comments.into_iter().map(CommentOut::from).collect(),
    }))
}

#[derive(Deserialize)]
pub struct ReviewerComment {
    name: String,
    #[serde(default)]
    anchor: String,
    body: String,
    /// Honeypot, hidden in the form: a value means a bot.
    #[serde(default)]
    website: String,
}

pub async fn leave_comment(
    State(pool): State<PgPool>,
    State(content): State<SharedContentRepo>,
    State(limiter): State<Arc<RateLimiter>>,
    State(hub): State<NotificationHub>,
    Path(token): Path<String>,
    headers: HeaderMap,
    Json(req): Json<ReviewerComment>,
) -> Result<Json<CommentOut>, ApiError> {
    let comment = ReviewComment::new(&req.name, &req.anchor, &req.body)?;
    let links = PgReviewLinks::new(pool.clone());
    let found = links.find(&token).await?.ok_or(ApiError::NotFound)?;
    // A closed or read-only link refuses as if the token were unknown: the reviewer
    // learns nothing from probing it.
    if found.link.state(OffsetDateTime::now_utc()) != ReviewLinkState::Open
        || !found.link.can_comment
    {
        return Err(ApiError::NotFound);
    }
    if !req.website.trim().is_empty() {
        return Ok(Json(CommentOut {
            id: Uuid::now_v7(),
            anchor: comment.anchor,
            body: comment.body,
            author: comment.author,
            from_owner: false,
            resolved: false,
            created_at: OffsetDateTime::now_utc(),
        }));
    }
    limiter
        .check(
            &format!("review:{}", client_ip(&headers)),
            10,
            Duration::from_secs(60),
        )
        .map_err(|retry_after| ApiError::TooManyRequests { retry_after })?;

    let stored = links
        .add_comment(found.link.id, &comment, false, None, None)
        .await?;
    notify_owner(&pool, &hub, &content, &found.document_slug, &comment).await;
    Ok(Json(stored.into()))
}

/// The bell's "Maya left 1 comment on your review link". A failure is logged: the
/// comment is already saved, and the owner still sees it on the link.
async fn notify_owner(
    pool: &PgPool,
    hub: &NotificationHub,
    content: &SharedContentRepo,
    slug: &str,
    comment: &ReviewComment,
) {
    let title = match document(content, slug).await {
        Ok(doc) => doc.title,
        Err(_) => slug.to_owned(),
    };
    let href = format!("/admin/tools?doc={slug}");
    let result = insert_notification(
        &PgNotificationRepository::new(pool.clone()),
        hub,
        "review_comment",
        &format!("{} left a comment on your review link", comment.author),
        &format!("\"{title}\""),
        Some(&href),
        Some(slug),
    )
    .await;
    if let Err(err) = result {
        tracing::warn!(
            slug,
            "could not record the review-comment notification: {err}"
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::body::Body;
    use axum::http::Request;
    use axum::middleware::map_response;
    use axum::routing::get;
    use tower::ServiceExt;

    #[tokio::test]
    async fn reviewer_responses_are_uncacheable_and_noindex_even_for_errors() {
        let app = axum::Router::new()
            .route("/missing", get(|| async { StatusCode::NOT_FOUND }))
            .layer(map_response(mark_private));

        let response = app
            .oneshot(Request::get("/missing").body(Body::empty()).unwrap())
            .await
            .unwrap();

        assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
        assert_eq!(response.headers()["x-robots-tag"], "noindex, nofollow");
    }
}
