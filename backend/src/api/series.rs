//! The series record: public reads for the Series and Writing pages, and the
//! owner's CRUD and part ordering for the Library.

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{StatusCode, header};
use axum::response::{IntoResponse, Response};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::app::content_ordering::{SetSeriesParts, SetSeriesPartsInput};
use crate::app::ports::ContentRepository;
use crate::domain::{Series, SeriesOutcome, SeriesPlacement, SeriesStatus};
use crate::infra::cache::{SharedContentRepo, SharedSiteSettingsRepo};
use crate::infra::epub::{Book, Chapter, build_epub};
use crate::infra::repo::PgContentOrderingRepository;
use crate::infra::series::{PartVisibility, PgSeriesRepository, SeriesPart, SeriesWithParts};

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
            summary: part.summary,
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
    Json(input): Json<SeriesIn>,
) -> Result<(StatusCode, Json<SeriesOut>), ApiError> {
    let series = Series::try_from(input)?;
    let repo = repo(&pool);
    repo.create(&series).await?;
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
    Json(input): Json<SeriesIn>,
) -> Result<Json<SeriesOut>, ApiError> {
    let slug = crate::api::parse_slug_or_404(&slug)?;
    let series = Series::try_from(input)?;
    let repo = repo(&pool);
    if !repo.update(&slug, &series).await? {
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
) -> Result<StatusCode, ApiError> {
    let slug = crate::api::parse_slug_or_404(&slug)?;
    if !repo(&pool).delete(&slug).await? {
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
    Json(input): Json<PartsIn>,
) -> Result<StatusCode, ApiError> {
    let series = crate::api::parse_slug_or_404(&slug)?;
    let ordering = PgContentOrderingRepository::new(pool);
    SetSeriesParts::new(&ordering)
        .execute(SetSeriesPartsInput {
            series,
            slugs: input.slugs,
        })
        .await?;
    content_repo.invalidate_all().await;
    Ok(StatusCode::NO_CONTENT)
}
