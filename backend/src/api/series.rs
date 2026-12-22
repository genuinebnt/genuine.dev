//! The series record: public reads for the Series and Writing pages, and the
//! owner's CRUD and part ordering for the Library.

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::journal_note::{JournalNote, NoteOnly, Noted};
use crate::api::revision_origin::Origin;
use crate::app::content_ordering::{SetSeriesParts, SetSeriesPartsInput};
use crate::app::document_use_cases::{
    SaveDocument, SaveDocumentInput, SeriesInput as PartPlacement,
};
use crate::app::ports::{ChangeNote, ContentRepository};
use crate::domain::metadata_registry::IMPORTED;
use crate::domain::series_split::{self, SplitPart};
use crate::domain::{
    Placement, RevisionAuthor, SERIES_TEMPLATES, Series, SeriesOutcome, SeriesPlacement,
    SeriesStatus, SeriesTemplate, Slug, plain_summary, template_by_key,
};
use crate::infra::agent::{ASSISTANT_RUN_HEADER, drafts_pack};
use crate::infra::cache::{SharedContentRepo, SharedSiteSettingsRepo};
use crate::infra::document_index::PgDocumentIndexRepository;
use crate::infra::epub::{Book, Chapter, build_epub};
use crate::infra::links::load_slug_index;
use crate::infra::repo::{PgContentOrderingRepository, PgRevisionRepository};
use crate::infra::restored::Restored;
use crate::infra::series::{PartVisibility, PgSeriesRepository, SeriesPart, SeriesWithParts};
use render::MarkdownRenderer;

/// A document's series, as every document DTO carries it.
#[derive(Serialize)]
pub struct SeriesPlacementOut {
    slug: String,
    name: String,
    part: i32,
    label: Option<String>,
}

impl From<SeriesPlacement> for SeriesPlacementOut {
    fn from(placement: SeriesPlacement) -> Self {
        SeriesPlacementOut {
            slug: placement.slug,
            name: placement.name,
            part: placement.part,
            label: placement.label,
        }
    }
}

#[derive(Serialize)]
pub struct SeriesOut {
    slug: String,
    name: String,
    description: String,
    status: &'static str,
    planned_parts: Vec<String>,
    outcomes: Vec<SeriesOutcome>,
    completion: String,
    parts: Vec<SeriesPartOut>,
}

#[derive(Serialize)]
pub struct SeriesPartOut {
    slug: String,
    title: String,
    summary: Option<String>,
    part: i32,
    label: Option<String>,
    reading_min: i32,
    status: &'static str,
    date: Option<String>,
    topic: Option<String>,
    tags: Vec<String>,
}

impl From<SeriesPart> for SeriesPartOut {
    fn from(part: SeriesPart) -> Self {
        SeriesPartOut {
            slug: part.slug,
            title: part.title,
            summary: part.summary.map(plain_summary),
            part: part.part,
            label: part.label,
            reading_min: part.reading_min,
            status: part.status.as_str(),
            date: part.published_at.map(|t| t.date().to_string()),
            topic: part.topic,
            tags: part.tags,
        }
    }
}

impl From<SeriesWithParts> for SeriesOut {
    fn from(found: SeriesWithParts) -> Self {
        SeriesOut {
            slug: found.series.slug.as_str().to_owned(),
            name: found.series.name,
            description: found.series.description,
            status: found.series.status.as_str(),
            planned_parts: found.series.planned_parts,
            outcomes: found.series.outcomes,
            completion: found.series.completion,
            parts: found.parts.into_iter().map(SeriesPartOut::from).collect(),
        }
    }
}

fn repo(pool: &PgPool) -> PgSeriesRepository {
    PgSeriesRepository::new(pool.clone())
}

/// Every series, with its published parts in reading order.
pub async fn list(State(pool): State<PgPool>) -> Result<Json<Vec<SeriesOut>>, ApiError> {
    let found = repo(&pool).list(PartVisibility::PublishedOnly).await?;
    Ok(Json(found.into_iter().map(SeriesOut::from).collect()))
}

pub async fn get(
    State(pool): State<PgPool>,
    Path(slug): Path<String>,
) -> Result<Json<SeriesOut>, ApiError> {
    let slug = crate::api::parse_slug_or_404(&slug)?;
    let found = repo(&pool)
        .get(&slug, PartVisibility::PublishedOnly)
        .await?;
    found.map(|s| Json(s.into())).ok_or(ApiError::NotFound)
}

/// `GET /api/series/{slug}/epub`: the published parts as one book ("Take it with you").
/// A series with no published part is a 404 rather than an empty book.
pub async fn epub(
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    State(settings): State<SharedSiteSettingsRepo>,
    Path(slug): Path<String>,
) -> Result<Response, ApiError> {
    let slug = crate::api::parse_slug_or_404(&slug)?;
    let found = repo(&pool)
        .get(&slug, PartVisibility::PublishedOnly)
        .await?
        .filter(|found| !found.parts.is_empty())
        .ok_or(ApiError::NotFound)?;
    let posts = content_repo.list_published_posts().await?;
    let author = crate::api::profile::load(&settings).await?.brand;

    let chapters: Vec<Chapter<'_>> = found
        .parts
        .iter()
        .filter_map(|part| {
            let post = posts.iter().find(|post| post.slug == part.slug)?;
            Some(Chapter {
                title: &part.title,
                body_html: &post.body_html,
            })
        })
        .collect();
    let identifier = format!("urn:genuine-folio:series:{slug}");
    let book = Book {
        identifier: &identifier,
        title: &found.series.name,
        description: &found.series.description,
        author: &author,
        chapters,
    };
    let bytes = build_epub(&book, time::OffsetDateTime::now_utc())?;
    Ok((
        [
            (header::CONTENT_TYPE, "application/epub+zip".to_owned()),
            (
                header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"{slug}.epub\""),
            ),
        ],
        bytes,
    )
        .into_response())
}

/// Every series with drafts included, for the Library.
pub async fn admin_list(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<SeriesOut>>, ApiError> {
    let found = repo(&pool).list(PartVisibility::IncludingDrafts).await?;
    Ok(Json(found.into_iter().map(SeriesOut::from).collect()))
}

#[derive(Deserialize)]
pub struct SeriesIn {
    name: String,
    #[serde(default)]
    description: String,
    #[serde(default = "in_progress")]
    status: String,
    #[serde(default)]
    planned_parts: Vec<String>,
    /// Checked as it is read: `SeriesOutcome` only deserialises valid cards.
    #[serde(default)]
    outcomes: Vec<SeriesOutcome>,
    #[serde(default)]
    completion: String,
}

fn in_progress() -> String {
    SeriesStatus::InProgress.as_str().to_owned()
}

impl TryFrom<SeriesIn> for Series {
    type Error = ApiError;

    fn try_from(input: SeriesIn) -> Result<Self, ApiError> {
        let status = SeriesStatus::parse(&input.status)?;
        Ok(Series::new(
            &input.name,
            &input.description,
            status,
            input.planned_parts,
            input.outcomes,
        )?
        .with_completion(&input.completion)?)
    }
}

pub async fn create(
    _user: AuthUser,
    State(pool): State<PgPool>,
    headers: HeaderMap,
    Json(Noted {
        body: input,
        journal,
    }): Json<Noted<SeriesIn>>,
) -> Result<(StatusCode, Json<SeriesOut>), ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    let series = Series::try_from(input)?;
    let repo = repo(&pool);
    repo.create(&series, note.as_ref()).await?;
    let created = repo
        .get(&series.slug, PartVisibility::IncludingDrafts)
        .await?
        .ok_or(ApiError::NotFound)?;
    Ok((StatusCode::CREATED, Json(created.into())))
}

pub async fn update(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    Json(Noted {
        body: input,
        journal,
    }): Json<Noted<SeriesIn>>,
) -> Result<Json<SeriesOut>, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    let slug = crate::api::parse_slug_or_404(&slug)?;
    let series = Series::try_from(input)?;
    let repo = repo(&pool);
    if !repo.update(&slug, &series, note.as_ref()).await? {
        return Err(ApiError::NotFound);
    }
    // Every part carries the series' name and slug.
    content_repo.invalidate_all().await;
    let updated = repo
        .get(&series.slug, PartVisibility::IncludingDrafts)
        .await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(updated.into()))
}

pub async fn delete(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    let slug = crate::api::parse_slug_or_404(&slug)?;
    if !repo(&pool).delete(&slug, note.as_ref()).await? {
        return Err(ApiError::NotFound);
    }
    content_repo.invalidate_all().await;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct PartsIn {
    /// Every part after the change, in reading order.
    slugs: Vec<String>,
}

/// Sets the series' parts and their order in one write.
pub async fn set_parts(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    Json(Noted {
        body: input,
        journal,
    }): Json<Noted<PartsIn>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    let series = crate::api::parse_slug_or_404(&slug)?;
    let ordering = PgContentOrderingRepository::new(pool);
    SetSeriesParts::new(&ordering)
        .noting(note)
        .execute(SetSeriesPartsInput {
            series,
            slugs: input.slugs,
        })
        .await?;
    content_repo.invalidate_all().await;
    Ok(StatusCode::NO_CONTENT)
}

/// The part outlines "New series from template" offers.
pub async fn templates(_user: AuthUser) -> Json<&'static [SeriesTemplate]> {
    Json(SERIES_TEMPLATES)
}

#[derive(Deserialize)]
pub struct FromTemplateIn {
    template: String,
    name: String,
    #[serde(default)]
    description: Option<String>,
}

/// Creates a series and one draft per template part, ordered and labelled, and publishes nothing.
/// When any piece fails, the ones already made are removed so no half-built series is left.
pub async fn create_from_template(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    headers: HeaderMap,
    Json(input): Json<Noted<FromTemplateIn>>,
) -> Result<(StatusCode, Json<SeriesOut>), ApiError> {
    let (note, _) = JournalNote::resolve(input.journal, &headers)?;
    let input = input.body;
    let template = template_by_key(&input.template).ok_or(ApiError::NotFound)?;
    let description = input.description.as_deref().unwrap_or(template.description);
    let series = Series::new(
        &input.name,
        description,
        SeriesStatus::InProgress,
        Vec::new(),
        Vec::new(),
    )?;
    let plans = template
        .parts
        .iter()
        .map(|part| {
            let title = format!("{}: {}", series.name, part.title);
            Ok(DraftPlan {
                slug: slug_of(&title)?,
                title,
                label: part.label.to_owned(),
                body: part.outline.to_owned(),
                outside: false,
            })
        })
        .collect::<Result<Vec<_>, ApiError>>()?;
    let created = make_series_with_drafts(
        &pool,
        &content_repo,
        &series,
        &plans,
        note.as_ref(),
        Origin::of_request(&headers, None, RevisionAuthor::You),
    )
    .await?;
    Ok((StatusCode::CREATED, Json(created.into())))
}

fn slug_of(title: &str) -> Result<Slug, ApiError> {
    Slug::from_title(title)
        .map_err(|_| ApiError::BadRequest("a title needs a letter or digit".to_owned()))
}

/// One draft to make for a series part.
struct DraftPlan {
    slug: Slug,
    title: String,
    label: String,
    body: String,
    /// Whether the text may hold words the owner has not vouched for (`IMPORTED`).
    outside: bool,
}

/// Makes the series and one draft per plan, in order, or nothing: when any piece fails the ones already made are removed,
/// so no half-built series is left. Publishes nothing.
async fn make_series_with_drafts(
    pool: &PgPool,
    content_repo: &SharedContentRepo,
    series: &Series,
    plans: &[DraftPlan],
    note: Option<&ChangeNote>,
    origin: Origin,
) -> Result<SeriesWithParts, ApiError> {
    let repo = repo(pool);
    if repo
        .get(&series.slug, PartVisibility::IncludingDrafts)
        .await?
        .is_some()
    {
        return Err(ApiError::BadRequest(format!(
            "a series named \"{}\" already exists",
            series.name
        )));
    }
    for (index, plan) in plans.iter().enumerate() {
        let taken = plans[..index]
            .iter()
            .any(|earlier| earlier.slug == plan.slug)
            || content_repo.get_by_slug(&plan.slug).await?.is_some();
        if taken {
            return Err(ApiError::BadRequest(format!(
                "`{}` already exists; pick a different title",
                plan.slug.as_str()
            )));
        }
    }

    repo.create(series, None).await?;
    let mut made: Vec<Slug> = Vec::new();
    if let Err(err) = build_drafts(pool, content_repo, series, plans, note, origin, &mut made).await
    {
        for slug in &made {
            let _ = content_repo.delete(slug).await;
        }
        let _ = repo.delete(&series.slug, None).await;
        content_repo.invalidate_all().await;
        return Err(err);
    }
    content_repo.invalidate_all().await;
    repo.get(&series.slug, PartVisibility::IncludingDrafts)
        .await?
        .ok_or(ApiError::NotFound)
}

async fn build_drafts(
    pool: &PgPool,
    content_repo: &SharedContentRepo,
    series: &Series,
    plans: &[DraftPlan],
    note: Option<&ChangeNote>,
    origin: Origin,
    made: &mut Vec<Slug>,
) -> Result<(), ApiError> {
    let renderer = MarkdownRenderer::new();
    let revisions = PgRevisionRepository::new(pool.clone());
    let links = PgDocumentIndexRepository::new(pool.clone());
    let mut snapshots: Vec<serde_json::Value> = Vec::new();
    for (index, plan) in plans.iter().enumerate() {
        let targets = load_slug_index(pool).await?;
        let mut save = SaveDocument::new(content_repo.as_ref(), &renderer, &revisions, &links)
            .sourced(origin.source, origin.run);
        // The journal row goes in with the last draft: it describes every draft, and a row that cannot be written fails
        // that save, which removes everything made so far, so a series that stands always has its row.
        if index + 1 == plans.len()
            && let Some(note) = note
        {
            let (note, earlier) = (note.clone(), snapshots.clone());
            save = save.noting_built(move |doc| {
                let mut all = earlier.clone();
                all.push(drafts_pack::snapshot_of_document(doc));
                drafts_pack::noting_made(&note, all, None)
            });
        }
        let saved = save
            .execute(
                SaveDocumentInput {
                    slug: plan.slug.as_str().to_owned(),
                    kind: "post".to_owned(),
                    title: plan.title.clone(),
                    summary: String::new(),
                    status: "draft".to_owned(),
                    scheduled_at: None,
                    body_markdown: plan.body.clone(),
                    cover_image: None,
                    series: Some(PartPlacement {
                        name: series.name.clone(),
                        part: i32::try_from(index + 1).unwrap_or(i32::MAX),
                        label: Some(plan.label.clone()),
                    }),
                    metadata: if plan.outside {
                        serde_json::json!({ IMPORTED: true })
                    } else {
                        serde_json::json!({})
                    },
                },
                &targets,
            )
            .await?;
        snapshots.push(drafts_pack::snapshot_of_document(&saved.doc));
        made.push(plan.slug.clone());
    }
    Ok(())
}

#[derive(Deserialize)]
pub struct SplitIn {
    name: String,
    #[serde(default)]
    description: String,
    parts: Vec<SplitPartIn>,
    /// Whether the post that is split may hold words the owner has not vouched for. A client that does not say is taken to
    /// mean yes.
    #[serde(default = "yes")]
    outside: bool,
}

fn yes() -> bool {
    true
}

#[derive(Deserialize)]
struct SplitPartIn {
    title: String,
    #[serde(default)]
    recap: String,
    body: String,
}

#[derive(Serialize)]
pub struct SplitOut {
    series: SeriesOut,
    /// The action-journal row that Undo takes back; absent when the assistant, which journals its own changes, made the call.
    pub journal: Option<Uuid>,
}

/// Splits a long post into a series: the proposed parts become drafts, in order, each opening with its recap and linking to
/// its neighbours, in a new series. Nothing is published and the original post is not touched. All or nothing.
pub async fn split_post(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    headers: HeaderMap,
    Json(input): Json<Noted<SplitIn>>,
) -> Result<(StatusCode, Json<SplitOut>), ApiError> {
    // Only the assistant's Redo of a split sends a note; the editor's own call journals itself below.
    let (note, _) = JournalNote::resolve(input.journal, &headers)?;
    let input = input.body;
    let parts: Vec<SplitPart> = input
        .parts
        .into_iter()
        .map(|part| SplitPart {
            title: part.title,
            recap: part.recap,
            body: part.body,
        })
        .collect();
    series_split::validate_parts(&parts)?;
    let series = Series::new(
        &input.name,
        &input.description,
        SeriesStatus::InProgress,
        Vec::new(),
        Vec::new(),
    )?;
    let slugs = parts
        .iter()
        .map(|part| slug_of(&part.title))
        .collect::<Result<Vec<_>, ApiError>>()?;
    let plans: Vec<DraftPlan> = parts
        .iter()
        .enumerate()
        .map(|(index, part)| DraftPlan {
            slug: slugs[index].clone(),
            title: part.title.trim().to_owned(),
            label: format!("Part {}", index + 1),
            body: series_split::part_markdown(&parts, &slugs, index),
            outside: input.outside,
        })
        .collect();
    let created = make_series_with_drafts(
        &pool,
        &content_repo,
        &series,
        &plans,
        note.as_ref(),
        Origin::of_request(&headers, None, RevisionAuthor::You),
    )
    .await?;
    let journal = if headers.contains_key(ASSISTANT_RUN_HEADER) {
        None
    } else {
        let mut made = Vec::new();
        for plan in &plans {
            if let Some(draft) = content_repo.get_by_slug(&plan.slug).await? {
                made.push(drafts_pack::snapshot_of_document(&draft));
            }
        }
        let again = serde_json::json!({
            "name": series.name,
            "description": series.description,
            "outside": input.outside,
            "parts": parts.iter().map(|part| serde_json::json!({ "title": part.title, "recap": part.recap, "body": part.body })).collect::<Vec<_>>(),
        });
        drafts_pack::journal_split(&pool, &series.slug, made, again).await
    };
    Ok((
        StatusCode::CREATED,
        Json(SplitOut {
            series: created.into(),
            journal,
        }),
    ))
}

/// A change to the parts of series taken back: every listed post must still sit exactly where `expect` says, and is
/// moved to where `set` says.
#[derive(Deserialize)]
pub struct PlacementsRestoreIn {
    expect: Vec<Placement>,
    set: Vec<Placement>,
}

#[derive(Serialize)]
pub struct PlacementsRestored {
    restored: usize,
}

pub async fn restore_placements(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    headers: HeaderMap,
    Json(Noted {
        body: input,
        journal,
    }): Json<Noted<PlacementsRestoreIn>>,
) -> Result<Json<PlacementsRestored>, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    match repo(&pool)
        .restore_placements(&input.expect, &input.set, note.as_ref())
        .await?
    {
        Restored::Done => {
            content_repo.invalidate_all().await;
            Ok(Json(PlacementsRestored {
                restored: input.set.len(),
            }))
        }
        Restored::Changed(reason) => Err(ApiError::Conflict(reason)),
    }
}
