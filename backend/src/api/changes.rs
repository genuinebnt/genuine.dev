//! "What changed" notes: the owner adds and removes them on a published document; readers
//! get them with the document (`content::get_doc`), can open each note's diff, and see
//! every note on the site in the changelog.

use axum::Json;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, NoteOnly, Noted};
use crate::app::ports::ContentRepository;
use crate::domain::{
    ChangeNote, Document, DomainError, Kind, Status, TextDiffResult, diff_paragraphs,
    metadata_topic, post_path,
};
use crate::infra::cache::SharedContentRepo;
use crate::infra::changes::{ChangelogCursor, ChangelogRow, PgDocumentChanges, StoredChange};

/// One note as the reader and the editor see it.
#[derive(Serialize)]
pub struct ChangeOut {
    id: Uuid,
    /// `YYYY-MM-DD`, the day it shows under.
    date: String,
    note: String,
    /// When it was written, to tell whether a reader read the page before it.
    #[serde(with = "time::serde::rfc3339")]
    at: OffsetDateTime,
    /// Whether "Show changes" has something to show for this note.
    has_diff: bool,
}

impl From<StoredChange> for ChangeOut {
    fn from(change: StoredChange) -> Self {
        Self {
            id: change.id,
            date: change.noted_on.to_string(),
            note: change.note,
            at: change.created_at,
            has_diff: change.has_diff,
        }
    }
}

#[derive(Deserialize)]
pub struct ChangeIn {
    note: String,
    /// The assistant names the note it adds, so its journal row can point at it before the answer is back.
    #[serde(default)]
    id: Option<Uuid>,
}

async fn document(content: &SharedContentRepo, slug: &str) -> Result<Document, ApiError> {
    let slug = crate::api::parse_slug_or_404(slug)?;
    content.get_by_slug(&slug).await?.ok_or(ApiError::NotFound)
}

pub async fn list(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content): State<SharedContentRepo>,
    Path(slug): Path<String>,
) -> Result<Json<Vec<ChangeOut>>, ApiError> {
    let doc = document(&content, &slug).await?;
    let changes = PgDocumentChanges::new(pool).list(doc.id).await?;
    Ok(Json(changes.into_iter().map(ChangeOut::from).collect()))
}

pub async fn add(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content): State<SharedContentRepo>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    Json(req): Json<Noted<ChangeIn>>,
) -> Result<Json<ChangeOut>, ApiError> {
    let (journal, _) = JournalNote::resolve(req.journal, &headers)?;
    let req = req.body;
    let doc = document(&content, &slug).await?;
    // Before publication there is no reader to tell, and the first entry of the list is
    // always "Published." on the publication day.
    if doc.status() != Status::Published {
        return Err(
            DomainError::Validation("change notes are for published documents".to_owned()).into(),
        );
    }
    let note = ChangeNote::parse(&req.note)?;
    let change = PgDocumentChanges::new(pool)
        .add(
            doc.id,
            &note,
            OffsetDateTime::now_utc(),
            req.id,
            journal.as_ref(),
        )
        .await?;
    Ok(Json(change.into()))
}

pub async fn remove(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content): State<SharedContentRepo>,
    Path((slug, id)): Path<(String, Uuid)>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<StatusCode, ApiError> {
    let (journal, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    let doc = document(&content, &slug).await?;
    if PgDocumentChanges::new(pool)
        .remove(doc.id, id, journal.as_ref())
        .await?
    {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

#[derive(Deserialize)]
pub struct ChangeRestoreIn {
    id: Uuid,
    /// `YYYY-MM-DD`, the day it showed under.
    date: String,
    note: String,
    #[serde(with = "time::serde::rfc3339")]
    at: OffsetDateTime,
}

/// Puts a removed note back as it was. The Undo of removing one; the page has no button for it.
pub async fn restore(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content): State<SharedContentRepo>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    Json(Noted { body: req, journal }): Json<Noted<ChangeRestoreIn>>,
) -> Result<StatusCode, ApiError> {
    let (journal, _) = JournalNote::resolve(journal, &headers)?;
    let doc = document(&content, &slug).await?;
    let noted_on = time::Date::parse(
        &req.date,
        &time::format_description::well_known::Iso8601::DATE,
    )
    .map_err(|_| DomainError::Validation("`date` is not a day (YYYY-MM-DD)".to_owned()))?;
    let note = ChangeNote::parse(&req.note)?;
    let change = StoredChange {
        id: req.id,
        noted_on,
        note: note.as_str().to_owned(),
        created_at: req.at,
        has_diff: false,
    };
    if PgDocumentChanges::new(pool)
        .restore(doc.id, &change, journal.as_ref())
        .await?
    {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::Conflict(
            "a note with that id is there already".to_owned(),
        ))
    }
}

/// `GET /api/changes/{id}/diff`: what changed in the document between the note's two kept
/// revisions. A note whose revisions were not kept is a 404, which the page words as "no
/// diff kept".
pub async fn diff(
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<Json<TextDiffResult>, ApiError> {
    let texts = PgDocumentChanges::new(pool)
        .texts(id)
        .await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(diff_paragraphs(&texts.before, &texts.after)))
}

const CHANGELOG_PAGE: i64 = 30;

#[derive(Deserialize)]
pub struct ChangelogQuery {
    topic: Option<String>,
    cursor: Option<String>,
}

/// One changelog line: a note and the page it belongs to.
#[derive(Serialize)]
pub struct ChangelogItem {
    id: Uuid,
    date: String,
    note: String,
    title: String,
    path: String,
    topic: String,
}

#[derive(Serialize)]
pub struct ChangelogPage {
    items: Vec<ChangelogItem>,
    /// Pass back as `cursor` for the next page; absent on the last one.
    next_cursor: Option<String>,
}

pub(crate) fn document_path(kind: &str, slug: &str) -> String {
    if kind == Kind::Til.as_str() {
        format!("/til/{slug}")
    } else {
        post_path(slug)
    }
}

impl From<ChangelogRow> for ChangelogItem {
    fn from(row: ChangelogRow) -> Self {
        Self {
            id: row.id,
            date: row.noted_on.to_string(),
            note: row.note,
            path: document_path(&row.kind, &row.slug),
            topic: metadata_topic(&row.metadata),
            title: row.title,
        }
    }
}

/// Cursors are `<unix microseconds>.<note id>` of the last note on the previous page; keyed
/// on the note rather than an offset so new notes arriving don't shift later pages.
fn encode_cursor(row: &ChangelogRow) -> String {
    format!(
        "{}.{}",
        row.created_at.unix_timestamp_nanos() / 1000,
        row.id
    )
}

fn decode_cursor(cursor: &str) -> Option<ChangelogCursor> {
    let (micros, id) = cursor.split_once('.')?;
    let nanos = i128::from(micros.parse::<i64>().ok()?) * 1000;
    Some(ChangelogCursor {
        created_at: OffsetDateTime::from_unix_timestamp_nanos(nanos).ok()?,
        id: id.parse().ok()?,
    })
}

/// `GET /api/changes`: every note on a published post, newest first, optionally one topic's.
pub async fn changelog(
    State(pool): State<PgPool>,
    Query(query): Query<ChangelogQuery>,
) -> Result<Json<ChangelogPage>, ApiError> {
    let after = match query.cursor.as_deref() {
        Some(cursor) => Some(
            decode_cursor(cursor)
                .ok_or_else(|| DomainError::Validation("unreadable cursor".to_owned()))?,
        ),
        None => None,
    };
    let topic = query
        .topic
        .as_deref()
        .map(|topic| topic.trim().to_lowercase())
        .filter(|topic| !topic.is_empty());
    let mut rows = PgDocumentChanges::new(pool)
        .changelog(topic.as_deref(), after, CHANGELOG_PAGE + 1)
        .await?;
    let has_more = rows.len() > usize::try_from(CHANGELOG_PAGE).unwrap_or(usize::MAX);
    rows.truncate(usize::try_from(CHANGELOG_PAGE).unwrap_or(usize::MAX));
    let next_cursor = has_more.then(|| rows.last().map(encode_cursor)).flatten();
    Ok(Json(ChangelogPage {
        items: rows.into_iter().map(ChangelogItem::from).collect(),
        next_cursor,
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cursor_round_trips_and_rejects_garbage() {
        let row = ChangelogRow {
            id: Uuid::new_v4(),
            noted_on: time::macros::date!(2026 - 10 - 31),
            note: String::new(),
            created_at: time::macros::datetime!(2026-10-31 12:30:45.123456 UTC),
            slug: String::new(),
            title: String::new(),
            kind: String::new(),
            metadata: serde_json::json!({}),
        };
        let cursor = decode_cursor(&encode_cursor(&row)).unwrap();
        assert_eq!(cursor.created_at, row.created_at);
        assert_eq!(cursor.id, row.id);
        assert!(decode_cursor("nope").is_none());
    }
}
