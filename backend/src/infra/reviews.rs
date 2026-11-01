//! Draft review links and the comments left through them (migration 0031).

use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::domain::{ReviewAccess, ReviewComment, ReviewExpiry, ReviewLinkState};
use crate::error::AppError;

pub struct PgReviewLinks {
    pool: PgPool,
}

/// A review link as stored.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct ReviewLink {
    pub id: Uuid,
    pub token: String,
    pub document_id: Uuid,
    pub can_comment: bool,
    pub expires_at: OffsetDateTime,
    pub revoked_at: Option<OffsetDateTime>,
    pub created_at: OffsetDateTime,
}

impl ReviewLink {
    pub fn state(&self, now: OffsetDateTime) -> ReviewLinkState {
        ReviewLinkState::at(now, self.expires_at, self.revoked_at)
    }

    pub fn access(&self) -> ReviewAccess {
        if self.can_comment {
            ReviewAccess::Comment
        } else {
            ReviewAccess::Read
        }
    }
}

/// A link found by its token, with the slug of the document it shows.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct FoundReviewLink {
    #[sqlx(flatten)]
    pub link: ReviewLink,
    pub document_slug: String,
}

/// A link with how many comments it collected, for the owner's list.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct ReviewLinkSummary {
    #[sqlx(flatten)]
    pub link: ReviewLink,
    pub comments: i64,
    pub unresolved: i64,
}

#[derive(Debug, Clone, sqlx::FromRow)]
pub struct StoredReviewComment {
    pub id: Uuid,
    pub anchor: String,
    pub body: String,
    pub author_name: String,
    pub from_owner: bool,
    pub resolved_at: Option<OffsetDateTime>,
    pub created_at: OffsetDateTime,
}

/// The link columns every query selects, as a macro so `concat!` keeps the SQL static.
macro_rules! link_columns {
    () => {
        "l.id, l.token, l.document_id, l.can_comment, l.expires_at, l.revoked_at, l.created_at"
    };
}

impl PgReviewLinks {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Opens a new link on a document. The token is a random v4 UUID: it is the only
    /// thing standing between the draft and anyone who guesses it.
    pub async fn create(
        &self,
        document_id: Uuid,
        access: ReviewAccess,
        expiry: ReviewExpiry,
        now: OffsetDateTime,
    ) -> Result<ReviewLink, AppError> {
        Ok(sqlx::query_as::<_, ReviewLink>(
            "insert into review_links (id, token, document_id, can_comment, expires_at) \
             values ($1, $2, $3, $4, $5) \
             returning id, token, document_id, can_comment, expires_at, revoked_at, created_at",
        )
        .bind(Uuid::now_v7())
        .bind(Uuid::new_v4().simple().to_string())
        .bind(document_id)
        .bind(access == ReviewAccess::Comment)
        .bind(expiry.closes_at(now))
        .fetch_one(&self.pool)
        .await?)
    }

    pub async fn find(&self, token: &str) -> Result<Option<FoundReviewLink>, AppError> {
        Ok(sqlx::query_as::<_, FoundReviewLink>(concat!(
            "select ",
            link_columns!(),
            ", d.slug as document_slug \
             from review_links l join documents d on d.id = l.document_id where l.token = $1"
        ))
        .bind(token)
        .fetch_optional(&self.pool)
        .await?)
    }

    /// Every link on a document, newest first, with its comment counts.
    pub async fn list_for_document(
        &self,
        document_id: Uuid,
    ) -> Result<Vec<ReviewLinkSummary>, AppError> {
        Ok(sqlx::query_as::<_, ReviewLinkSummary>(concat!(
            "select ",
            link_columns!(),
            ", \
               count(c.id) filter (where not c.from_owner) as comments, \
               count(c.id) filter (where not c.from_owner and c.resolved_at is null) as unresolved \
             from review_links l left join review_comments c on c.link_id = l.id \
             where l.document_id = $1 \
             group by l.id order by l.created_at desc"
        ))
        .bind(document_id)
        .fetch_all(&self.pool)
        .await?)
    }

    /// Closes a link early. Returns false for an unknown token.
    pub async fn revoke(&self, token: &str) -> Result<bool, AppError> {
        let result = sqlx::query(
            "update review_links set revoked_at = coalesce(revoked_at, now()) where token = $1",
        )
        .bind(token)
        .execute(&self.pool)
        .await?;
        Ok(result.rows_affected() > 0)
    }

    pub async fn add_comment(
        &self,
        link_id: Uuid,
        comment: &ReviewComment,
        from_owner: bool,
    ) -> Result<StoredReviewComment, AppError> {
        Ok(sqlx::query_as::<_, StoredReviewComment>(
            "insert into review_comments (id, link_id, anchor, body, author_name, from_owner) \
             values ($1, $2, $3, $4, $5, $6) \
             returning id, anchor, body, author_name, from_owner, resolved_at, created_at",
        )
        .bind(Uuid::now_v7())
        .bind(link_id)
        .bind(&comment.anchor)
        .bind(&comment.body)
        .bind(&comment.author)
        .bind(from_owner)
        .fetch_one(&self.pool)
        .await?)
    }

    /// A link's comments in the order they were left.
    pub async fn comments(&self, link_id: Uuid) -> Result<Vec<StoredReviewComment>, AppError> {
        Ok(sqlx::query_as::<_, StoredReviewComment>(
            "select id, anchor, body, author_name, from_owner, resolved_at, created_at \
             from review_comments where link_id = $1 order by created_at",
        )
        .bind(link_id)
        .fetch_all(&self.pool)
        .await?)
    }

    /// Marks a comment dealt with, or open again. Returns false for an unknown comment.
    pub async fn set_resolved(&self, comment_id: Uuid, resolved: bool) -> Result<bool, AppError> {
        let result = sqlx::query(
            "update review_comments set resolved_at = case when $2 then coalesce(resolved_at, now()) end \
             where id = $1",
        )
        .bind(comment_id)
        .bind(resolved)
        .execute(&self.pool)
        .await?;
        Ok(result.rows_affected() > 0)
    }
}
