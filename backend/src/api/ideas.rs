//! The calendar's ideas lane: unscheduled idea cards, the publishing rhythm they are judged
//! against, and turning an idea into a draft. Admin-only.

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::{Date, OffsetDateTime, format_description::well_known::Iso8601};
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, NoteOnly, Noted};
use crate::api::revision_origin::Origin;
use crate::app::document_use_cases::{SaveDocument, SaveDocumentInput};
use crate::app::ports::ContentRepository;
use crate::domain::{Cadence, IdeaDraft, RevisionAuthor, Slug, cadence};
use crate::infra::agent::drafts_pack;
use crate::infra::cache::SharedContentRepo;
use crate::infra::document_index::PgDocumentIndexRepository;
use crate::infra::ideas::{PgIdeaRepository, StoredIdea};
use crate::infra::links::load_slug_index;
use crate::infra::repo::PgRevisionRepository;
use render::MarkdownRenderer;

/// More posts than the cadence reads, so the cap never matters.
const POSTS_FOR_CADENCE: i64 = 20;
/// How many `-2`, `-3`… suffixes to try before giving up on a title that keeps colliding.
const SLUG_ATTEMPTS: u32 = 20;

#[derive(Serialize)]
pub struct IdeaOut {
    id: Uuid,
    title: String,
    topic: Option<String>,
    target_date: Option<String>,
    note: String,
}

impl From<StoredIdea> for IdeaOut {
    fn from(idea: StoredIdea) -> Self {
        IdeaOut {
            id: idea.id,
            title: idea.title,
            topic: idea.topic,
            target_date: idea.target_date.map(|date| date.to_string()),
            note: idea.note,
        }
    }
}

#[derive(Serialize)]
pub struct IdeasOut {
    ideas: Vec<IdeaOut>,
    cadence: Cadence,
}

pub async fn list(_user: AuthUser, State(pool): State<PgPool>) -> Result<Json<IdeasOut>, ApiError> {
    let repo = PgIdeaRepository::new(pool);
    let ideas = repo
        .list_open()
        .await?
        .into_iter()
        .map(IdeaOut::from)
        .collect();
    let published = repo.recent_publish_times(POSTS_FOR_CADENCE).await?;
    Ok(Json(IdeasOut {
        ideas,
        cadence: cadence(&published, OffsetDateTime::now_utc()),
    }))
}

#[derive(Deserialize)]
pub struct IdeaIn {
    title: String,
    #[serde(default)]
    topic: Option<String>,
    /// `YYYY-MM-DD`.
    #[serde(default)]
    target_date: Option<String>,
    #[serde(default)]
    note: String,
    /// The new idea's id, for a caller that must name it before the answer (the assistant's journal row). Create only.
    #[serde(default)]
    id: Option<Uuid>,
}

impl TryFrom<IdeaIn> for IdeaDraft {
    type Error = ApiError;

    fn try_from(input: IdeaIn) -> Result<Self, ApiError> {
        let target_date = input
            .target_date
            .filter(|raw| !raw.trim().is_empty())
            .map(|raw| {
                Date::parse(raw.trim(), &Iso8601::DATE).map_err(|_| {
                    ApiError::BadRequest("the target date must be YYYY-MM-DD".to_owned())
                })
            })
            .transpose()?;
        Ok(IdeaDraft::new(
            &input.title,
            input.topic.as_deref(),
            target_date,
            &input.note,
        )?)
    }
}

pub async fn create(
    _user: AuthUser,
    State(pool): State<PgPool>,
    headers: HeaderMap,
    Json(Noted {
        body: input,
        journal,
    }): Json<Noted<IdeaIn>>,
) -> Result<(StatusCode, Json<IdeaOut>), ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    let id = input.id;
    let idea = IdeaDraft::try_from(input)?;
    let stored = PgIdeaRepository::new(pool)
        .create(&idea, id, note.as_ref())
        .await?;
    Ok((StatusCode::CREATED, Json(stored.into())))
}

pub async fn update(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
    headers: HeaderMap,
    Json(Noted {
        body: input,
        journal,
    }): Json<Noted<IdeaIn>>,
) -> Result<Json<IdeaOut>, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    let idea = IdeaDraft::try_from(input)?;
    let stored = PgIdeaRepository::new(pool)
        .update(id, &idea, note.as_ref())
        .await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(stored.into()))
}

/// `DELETE` carries its journal note in the body, which a plain delete leaves empty.
pub async fn delete(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    if !PgIdeaRepository::new(pool)
        .delete(id, note.as_ref())
        .await?
    {
        return Err(ApiError::NotFound);
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Serialize)]
pub struct DraftOut {
    slug: String,
}

/// Turns an idea into an empty draft titled after it. The draft is never scheduled here: an
/// idea has no body, and the calendar's own drag schedules a draft once there is something to publish.
pub async fn make_draft(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(id): Path<Uuid>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<(StatusCode, Json<DraftOut>), ApiError> {
    let (note, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    let ideas = PgIdeaRepository::new(pool.clone());
    let idea = ideas.get_open(id).await?.ok_or(ApiError::NotFound)?;
    let slug = free_slug(content_repo.as_ref(), &idea.title).await?;

    let metadata = match &idea.topic {
        Some(topic) => serde_json::json!({ "topic": topic }),
        None => serde_json::json!({}),
    };
    let renderer = MarkdownRenderer::new();
    let revisions = PgRevisionRepository::new(pool.clone());
    let links = PgDocumentIndexRepository::new(pool.clone());
    let targets = load_slug_index(&pool).await?;
    let origin = Origin::of_request(&headers, None, RevisionAuthor::You);
    let mut save = SaveDocument::new(content_repo.as_ref(), &renderer, &revisions, &links)
        .sourced(origin.source, origin.run);
    if let Some(note) = note {
        // The draft's fields are settled by the save, so the journal row says what the draft turned out to be.
        save = save.noting_built(move |doc| {
            drafts_pack::noting_made(&note, vec![drafts_pack::snapshot_of_document(doc)], None)
        });
    }
    let saved = save
        .execute(
            SaveDocumentInput {
                slug,
                kind: "post".to_owned(),
                title: idea.title.clone(),
                summary: idea.note.clone(),
                status: "draft".to_owned(),
                scheduled_at: None,
                body_markdown: String::new(),
                cover_image: None,
                series: None,
                metadata,
            },
            &targets,
        )
        .await?;
    ideas.mark_promoted(id, &saved.doc.slug).await?;
    Ok((
        StatusCode::CREATED,
        Json(DraftOut {
            slug: saved.doc.slug,
        }),
    ))
}

/// The slug a title makes, or the first `-2`, `-3`… variant no document holds.
pub(crate) async fn free_slug(
    content_repo: &impl ContentRepository,
    title: &str,
) -> Result<String, ApiError> {
    let base = Slug::from_title(title)
        .map_err(|_| ApiError::BadRequest("the title needs a letter or digit".to_owned()))?;
    for attempt in 1..=SLUG_ATTEMPTS {
        let candidate = if attempt == 1 {
            base.as_str().to_owned()
        } else {
            format!("{}-{attempt}", base.as_str())
        };
        let parsed = Slug::parse(&candidate)
            .map_err(|_| ApiError::BadRequest("the title makes an invalid address".to_owned()))?;
        if content_repo.get_by_slug(&parsed).await?.is_none() {
            return Ok(candidate);
        }
    }
    Err(ApiError::BadRequest(
        "too many documents already use that title".to_owned(),
    ))
}

#[derive(Deserialize)]
pub struct UnpromoteIn {
    /// The draft the idea became; the idea only goes back to the lane while it still points there.
    slug: String,
}

/// Puts an idea back on the lane after the assistant's draft from it was taken back.
pub async fn unpromote(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
    Json(input): Json<UnpromoteIn>,
) -> Result<StatusCode, ApiError> {
    if !PgIdeaRepository::new(pool)
        .clear_promoted(id, &input.slug)
        .await?
    {
        return Err(ApiError::Conflict(
            "the idea no longer points at that draft, so it was left as it is".to_owned(),
        ));
    }
    Ok(StatusCode::NO_CONTENT)
}
