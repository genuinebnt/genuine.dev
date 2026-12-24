//! Draft review links and the comments left through them (migration 0031).

use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::app::ports::{ChangeNote, MadeChange};
use crate::domain::block_ops::paragraph_holding;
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
    pub views: i64,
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

/// The comment an open link's row quotes: the newest one waiting for an answer, else the newest one.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct QuotedComment {
    pub id: Uuid,
    pub anchor: String,
    pub body: String,
    pub author: String,
    pub created_at: OffsetDateTime,
}

/// An open link anywhere on the site, for the owner's one list (Author tools → Review requests).
#[derive(Debug, Clone)]
pub struct ReviewRequest {
    pub token: String,
    pub slug: String,
    pub title: String,
    pub views: i64,
    pub expires_at: OffsetDateTime,
    pub comments: i64,
    /// Comments neither resolved nor answered since.
    pub waiting: i64,
    pub comment: Option<QuotedComment>,
    /// Which paragraph of the draft the quoted comment is about, when it still holds those words.
    pub paragraph: Option<usize>,
}

#[derive(sqlx::FromRow)]
struct RequestRow {
    token: String,
    slug: String,
    title: String,
    body_markdown: String,
    views: i64,
    expires_at: OffsetDateTime,
    comments: i64,
    waiting: i64,
    comment_id: Option<Uuid>,
    anchor: Option<String>,
    body: Option<String>,
    author_name: Option<String>,
    commented_at: Option<OffsetDateTime>,
}

impl From<RequestRow> for ReviewRequest {
    fn from(row: RequestRow) -> Self {
        let comment = match (
            row.comment_id,
            row.anchor,
            row.body,
            row.author_name,
            row.commented_at,
        ) {
            (Some(id), Some(anchor), Some(body), Some(author), Some(created_at)) => {
                Some(QuotedComment {
                    id,
                    anchor,
                    body,
                    author,
                    created_at,
                })
            }
            _ => None,
        };
        Self {
            paragraph: comment
                .as_ref()
                .and_then(|comment| paragraph_holding(&row.body_markdown, &comment.anchor)),
            token: row.token,
            slug: row.slug,
            title: row.title,
            views: row.views,
            expires_at: row.expires_at,
            comments: row.comments,
            waiting: row.waiting,
            comment,
        }
    }
}

/// How long "Add 7 days" keeps a link open past the day it would have closed.
const EXTENSION_DAYS: i32 = 7;

/// A link about to close, with the document it shows, for the owner's reminder.
#[derive(Debug, Clone, sqlx::FromRow)]
pub struct ExpiringReviewLink {
    pub document_slug: String,
    pub document_title: String,
    pub expires_at: OffsetDateTime,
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
        "l.id, l.token, l.document_id, l.can_comment, l.expires_at, l.revoked_at, l.created_at, l.views"
    };
}

/// `note` with the token of the link the write made: the token is a secret the server draws, so only the write can name
/// it. A change made is about that link; one taken back puts a link there, so its row follows the new token.
fn noting_token(note: &ChangeNote, token: &str) -> ChangeNote {
    match note {
        ChangeNote::Made(made) => ChangeNote::Made(MadeChange {
            target_id: token.to_owned(),
            ..made.clone()
        }),
        ChangeNote::TakenBack { entry, key, .. } => ChangeNote::TakenBack {
            entry: *entry,
            key: key.clone(),
            target: Some(token.to_owned()),
        },
    }
}

impl PgReviewLinks {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Opens a new link on a document. The token is a random v4 UUID: it is the only
    /// thing standing between the draft and anyone who guesses it, so the assistant cannot choose it: `journal` is its
    /// journal row, written in this transaction with the token the link got.
    pub async fn create(
        &self,
        document_id: Uuid,
        access: ReviewAccess,
        expiry: ReviewExpiry,
        now: OffsetDateTime,
        journal: Option<&ChangeNote>,
    ) -> Result<ReviewLink, AppError> {
        let mut tx = self.pool.begin().await?;
        let link = sqlx::query_as::<_, ReviewLink>(
            "insert into review_links (id, token, document_id, can_comment, expires_at) \
             values ($1, $2, $3, $4, $5) \
             returning id, token, document_id, can_comment, expires_at, revoked_at, created_at, views",
        )
        .bind(Uuid::now_v7())
        .bind(Uuid::new_v4().simple().to_string())
        .bind(document_id)
        .bind(access == ReviewAccess::Comment)
        .bind(expiry.closes_at(now))
        .fetch_one(&mut *tx)
        .await?;
        let journal = journal.map(|note| noting_token(note, &link.token));
        crate::infra::agent::journal::commit_noted(tx, journal.as_ref()).await?;
        Ok(link)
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

    /// Every open link on any document: those with comments waiting first, the newest comment first among them, then the
    /// one that closes soonest.
    pub async fn open_requests(&self, now: OffsetDateTime) -> Result<Vec<ReviewRequest>, AppError> {
        let rows: Vec<RequestRow> = sqlx::query_as(
            "with said as ( \
               select c.*, c.resolved_at is null and not exists ( \
                   select 1 from review_comments r where r.link_id = c.link_id and r.from_owner \
                     and r.anchor = c.anchor and r.created_at > c.created_at) as waits \
               from review_comments c where not c.from_owner) \
             select l.token, d.slug, d.title, d.body_markdown, l.views, l.expires_at, \
               (select count(*) from said s where s.link_id = l.id) as comments, \
               (select count(*) from said s where s.link_id = l.id and s.waits) as waiting, \
               q.id as comment_id, q.anchor, q.body, q.author_name, q.created_at as commented_at \
             from review_links l join documents d on d.id = l.document_id \
             left join lateral (select s.* from said s where s.link_id = l.id \
               order by s.waits desc, s.created_at desc limit 1) q on true \
             where l.revoked_at is null and l.expires_at > $1 \
             order by coalesce(q.waits, false) desc, case when q.waits then q.created_at end desc nulls last, \
               l.expires_at",
        )
        .bind(now)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows.into_iter().map(ReviewRequest::from).collect())
    }

    /// Keeps an open link open seven days longer, and lets the owner be reminded again. False when it is closed or unknown.
    pub async fn extend(&self, token: &str, now: OffsetDateTime) -> Result<bool, AppError> {
        let result = sqlx::query(
            "update review_links set expires_at = expires_at + make_interval(days => $2), expiry_reminded_at = null \
             where token = $1 and revoked_at is null and expires_at > $3",
        )
        .bind(token)
        .bind(EXTENSION_DAYS)
        .bind(now)
        .execute(&self.pool)
        .await?;
        Ok(result.rows_affected() > 0)
    }

    /// Counts one reviewer opening the link.
    pub async fn record_view(&self, link_id: Uuid) -> Result<(), AppError> {
        sqlx::query("update review_links set views = views + 1 where id = $1")
            .bind(link_id)
            .execute(&self.pool)
            .await?;
        Ok(())
    }

    /// Open links closing within `window` that the owner has not been warned about yet,
    /// each claimed in the same statement so a second worker tick cannot warn twice.
    pub async fn claim_expiring(
        &self,
        now: OffsetDateTime,
        window: time::Duration,
    ) -> Result<Vec<ExpiringReviewLink>, AppError> {
        Ok(sqlx::query_as::<_, ExpiringReviewLink>(
            "update review_links l set expiry_reminded_at = $1 \
             from documents d \
             where d.id = l.document_id and l.revoked_at is null \
               and l.expiry_reminded_at is null and l.expires_at > $1 and l.expires_at <= $2 \
             returning d.slug as document_slug, d.title as document_title, l.expires_at",
        )
        .bind(now)
        .bind(now + window)
        .fetch_all(&self.pool)
        .await?)
    }

    /// Closes a link early. Returns false for an unknown token. `journal` is the assistant's row, written in the same
    /// transaction.
    pub async fn revoke(
        &self,
        token: &str,
        journal: Option<&ChangeNote>,
    ) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let result = sqlx::query(
            "update review_links set revoked_at = coalesce(revoked_at, now()) where token = $1",
        )
        .bind(token)
        .execute(&mut *tx)
        .await?;
        if result.rows_affected() == 0 {
            return Ok(false);
        }
        crate::infra::agent::journal::commit_noted(tx, journal).await?;
        Ok(true)
    }

    /// Opens a link that was closed early again. Returns false for an unknown token. `journal` is the assistant's row,
    /// written in the same transaction.
    pub async fn reopen(
        &self,
        token: &str,
        journal: Option<&ChangeNote>,
    ) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let result = sqlx::query("update review_links set revoked_at = null where token = $1")
            .bind(token)
            .execute(&mut *tx)
            .await?;
        if result.rows_affected() == 0 {
            return Ok(false);
        }
        crate::infra::agent::journal::commit_noted(tx, journal).await?;
        Ok(true)
    }

    /// Adds a comment to a link's thread. The assistant names its own reply (`id`) and sends its journal row (`journal`),
    /// written in the same transaction.
    pub async fn add_comment(
        &self,
        link_id: Uuid,
        comment: &ReviewComment,
        from_owner: bool,
        id: Option<Uuid>,
        journal: Option<&ChangeNote>,
    ) -> Result<StoredReviewComment, AppError> {
        let mut tx = self.pool.begin().await?;
        let stored = sqlx::query_as::<_, StoredReviewComment>(
            "insert into review_comments (id, link_id, anchor, body, author_name, from_owner) \
             values ($1, $2, $3, $4, $5, $6) \
             returning id, anchor, body, author_name, from_owner, resolved_at, created_at",
        )
        .bind(id.unwrap_or_else(Uuid::now_v7))
        .bind(link_id)
        .bind(&comment.anchor)
        .bind(&comment.body)
        .bind(&comment.author)
        .bind(from_owner)
        .fetch_one(&mut *tx)
        .await?;
        crate::infra::agent::journal::commit_noted(tx, journal).await?;
        Ok(stored)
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

    /// Takes one of the owner's own replies out of a link's thread. A reviewer's comment is never removed here: it is theirs.
    /// Returns false when there is no such reply. `journal` is the assistant's row, written in the same transaction.
    pub async fn delete_owner_reply(
        &self,
        comment_id: Uuid,
        journal: Option<&ChangeNote>,
    ) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let result = sqlx::query("delete from review_comments where id = $1 and from_owner")
            .bind(comment_id)
            .execute(&mut *tx)
            .await?;
        if result.rows_affected() == 0 {
            return Ok(false);
        }
        crate::infra::agent::journal::commit_noted(tx, journal).await?;
        Ok(true)
    }

    /// Marks a comment dealt with, or open again. Returns false for an unknown comment. `journal` is the assistant's row,
    /// written in the same transaction.
    pub async fn set_resolved(
        &self,
        comment_id: Uuid,
        resolved: bool,
        journal: Option<&ChangeNote>,
    ) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let result = sqlx::query(
            "update review_comments set resolved_at = case when $2 then coalesce(resolved_at, now()) end \
             where id = $1",
        )
        .bind(comment_id)
        .bind(resolved)
        .execute(&mut *tx)
        .await?;
        if result.rows_affected() == 0 {
            return Ok(false);
        }
        crate::infra::agent::journal::commit_noted(tx, journal).await?;
        Ok(true)
    }
}
