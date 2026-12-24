//! Pending changes on a post that is live (docs/AGENT-PLAN.md §39). The editor autosaves a live post here instead of on the
//! live row and shows "pending changes". "Publish changes" is the editor's ordinary save of the live post, which closes the
//! copy (see `admin::save`), so rendering, links, revisions and the slug, status and series rules stay in that one place. A
//! draft has no copy: it is saved directly, as it always was. The assistant prepares its changes to a live post here too, so
//! they reach readers only when the owner publishes them.

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::auth::AuthUser;
use crate::api::journal_note::JournalNote;
use crate::api::revision_origin::Origin;
use crate::api::{ApiError, parse_slug_or_404};
use crate::app::ports::{ChangeNote, ContentRepository};
use crate::domain::{Document, DocumentVersion, RevisionAuthor, Status};
use crate::infra::cache::SharedContentRepo;
use crate::infra::working_copies::{
    self, Along, Closed, CopyFields, SavedCopy, WorkingCopy, WrittenOn,
};

#[derive(Serialize)]
pub struct WorkingCopyOut {
    title: String,
    summary: String,
    body_markdown: String,
    cover_image: Option<String>,
    metadata: Value,
    /// The live version the copy's text was written against.
    base_version: String,
    /// The live version now: when it differs from `base_version` the live post changed under the copy.
    live_version: String,
    /// This save of the copy; the next one sends it back as `copy_version`.
    version: String,
    writer: Option<Uuid>,
    #[serde(with = "time::serde::rfc3339")]
    updated_at: OffsetDateTime,
    /// The journal row written with this save, when the assistant made a change.
    #[serde(skip_serializing_if = "Option::is_none")]
    journal: Option<Uuid>,
}

impl WorkingCopyOut {
    fn of(copy: WorkingCopy, live: &Document) -> Self {
        Self {
            version: copy.version().to_string(),
            writer: copy.writer,
            title: copy.title,
            summary: copy.summary,
            body_markdown: copy.body_markdown,
            cover_image: copy.cover_image,
            metadata: copy.metadata,
            base_version: copy.base_version,
            live_version: DocumentVersion::of(live.updated_at).to_string(),
            updated_at: copy.updated_at,
            journal: None,
        }
    }
}

async fn live_document(content_repo: &SharedContentRepo, slug: &str) -> Result<Document, ApiError> {
    let slug = parse_slug_or_404(slug)?;
    content_repo
        .get_by_slug(&slug)
        .await?
        .ok_or(ApiError::NotFound)
}

/// The open copy, or 404 when the owner has no pending changes on this post.
pub async fn get(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
) -> Result<Json<WorkingCopyOut>, ApiError> {
    let live = live_document(&content_repo, &slug).await?;
    let copy = working_copies::open_copy(&pool, &live.slug)
        .await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(WorkingCopyOut::of(copy, &live)))
}

#[derive(Deserialize)]
pub struct SaveCopyReq {
    title: String,
    #[serde(default)]
    summary: String,
    body: String,
    #[serde(default)]
    cover_image: Option<String>,
    #[serde(default)]
    metadata: Value,
    /// The live version the editor holds, which the text was written against.
    base_version: String,
    /// The copy the editor last read or wrote, when there was one.
    copy_version: Option<String>,
    /// The open editor, so its own earlier write is not taken for another device's.
    writer: Uuid,
    /// What the assistant's journal says about this save (see `admin::SaveReq::journal`).
    #[serde(default)]
    journal: Option<JournalNote>,
}

impl CopyFields {
    /// Whether readers already have all of this.
    fn are_live(&self, live: &Document) -> bool {
        self.title == live.title
            && self.summary == live.summary.as_deref().unwrap_or_default()
            && self.body_markdown == live.body_markdown
            && self.cover_image == live.cover_image
            && self.metadata == live.metadata
    }
}

fn version_or_400(text: &str) -> Result<DocumentVersion, ApiError> {
    DocumentVersion::parse(text)
        .ok_or_else(|| ApiError::BadRequest("not a version this server issued".to_owned()))
}

/// Autosaves the copy. Refused for a draft, which is saved directly, and over pending changes the editor has not seen.
pub async fn put(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    Json(req): Json<SaveCopyReq>,
) -> Result<Json<WorkingCopyOut>, ApiError> {
    let live = live_document(&content_repo, &slug).await?;
    if live.status() == Status::Draft {
        return Err(ApiError::Conflict(
            "a draft is saved directly; only a live or scheduled post has a working copy"
                .to_owned(),
        ));
    }
    let run = Origin::of_request(&headers, None, RevisionAuthor::You).run;
    let (note, journal) = JournalNote::resolve(req.journal, &headers)?;
    let on = WrittenOn {
        base: version_or_400(&req.base_version)?,
        copy: req
            .copy_version
            .as_deref()
            .map(version_or_400)
            .transpose()?,
        writer: req.writer,
        run,
    };
    let live_version = DocumentVersion::of(live.updated_at);
    // The assistant's change starts from the text readers have now. An editor may be behind: its Compare is where that is settled.
    if run.is_some() && on.copy.is_none() && on.base != live_version {
        return Err(ApiError::EditedElsewhere {
            current: live_version,
        });
    }
    let fields = CopyFields {
        title: req.title,
        summary: req.summary,
        body_markdown: req.body,
        cover_image: req.cover_image,
        metadata: if req.metadata.is_object() {
            req.metadata
        } else {
            Value::Object(serde_json::Map::new())
        },
    };
    let along = Along {
        note: note.as_ref(),
        nothing_left: matches!(note, Some(ChangeNote::TakenBack { .. })) && fields.are_live(&live),
    };
    match working_copies::save_copy(&pool, &live.slug, &fields, &on, along).await? {
        SavedCopy::Saved(copy) => Ok(Json(WorkingCopyOut {
            journal,
            ..WorkingCopyOut::of(copy, &live)
        })),
        SavedCopy::ReplacedElsewhere(copy) => Err(ApiError::EditedElsewhere {
            current: copy.version(),
        }),
        SavedCopy::NoSuchDocument => Err(ApiError::NotFound),
    }
}

/// "Discard changes": the copy is closed, not deleted, so the text is still in the table.
pub async fn discard(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(slug): Path<String>,
) -> Result<StatusCode, ApiError> {
    let slug = parse_slug_or_404(&slug)?;
    if working_copies::close_copy(&pool, slug.as_str(), Closed::Discarded).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}
