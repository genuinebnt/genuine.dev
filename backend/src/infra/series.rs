//! Postgres reads and writes for the series record (migration 0018).

use serde_json::Value as JsonValue;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::app::ports::ChangeNote;
use crate::domain::{Placement, Series, SeriesOutcome, SeriesStatus, Slug, Status, metadata_tags};
use crate::error::AppError;
use crate::infra::agent::journal;
use crate::infra::agent::memory_scope::{Scope, follow_rename};
use crate::infra::restored::Restored;

/// A series with its parts in reading order.
pub struct SeriesWithParts {
    pub series: Series,
    pub parts: Vec<SeriesPart>,
}

/// One part as the series pages list it.
pub struct SeriesPart {
    pub slug: String,
    pub title: String,
    pub summary: Option<String>,
    pub part: i32,
    pub label: Option<String>,
    pub reading_min: i32,
    pub status: Status,
    pub published_at: Option<OffsetDateTime>,
    pub topic: Option<String>,
    pub tags: Vec<String>,
}

/// Which parts a read includes.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum PartVisibility {
    PublishedOnly,
    IncludingDrafts,
}

#[derive(sqlx::FromRow)]
struct SeriesRow {
    id: Uuid,
    slug: String,
    name: String,
    description: String,
    status: String,
    planned_parts: Vec<String>,
    outcomes: JsonValue,
    completion: String,
}

#[derive(sqlx::FromRow)]
struct PartRow {
    series_id: Uuid,
    slug: String,
    title: String,
    summary: Option<String>,
    series_part: i32,
    series_label: Option<String>,
    reading_min: i32,
    status: String,
    published_at: Option<OffsetDateTime>,
    metadata: JsonValue,
}

impl TryFrom<SeriesRow> for Series {
    type Error = AppError;

    fn try_from(row: SeriesRow) -> Result<Self, AppError> {
        Ok(Series {
            slug: Slug::parse(&row.slug)
                .map_err(|_| AppError::Validation(format!("stored series slug {}", row.slug)))?,
            name: row.name,
            description: row.description,
            status: SeriesStatus::parse(&row.status)?,
            planned_parts: row.planned_parts,
            outcomes: serde_json::from_value::<Vec<SeriesOutcome>>(row.outcomes).map_err(
                |err| {
                    AppError::Validation(format!("stored outcomes of series {}: {err}", row.slug))
                },
            )?,
            completion: row.completion,
        })
    }
}

impl From<PartRow> for SeriesPart {
    fn from(row: PartRow) -> Self {
        SeriesPart {
            tags: metadata_tags(&row.metadata),
            topic: row
                .metadata
                .get("topic")
                .and_then(JsonValue::as_str)
                .map(str::to_owned),
            slug: row.slug,
            title: row.title,
            summary: row.summary,
            part: row.series_part,
            label: row.series_label,
            reading_min: row.reading_min,
            status: Status::parse(&row.status).unwrap_or(Status::Draft),
            published_at: row.published_at,
        }
    }
}

/// The journal side a change of parts keeps the places of the posts it moved under.
pub const PLACEMENTS_SIDE: &str = "placements";

/// Where every post that is in a series sits now.
pub async fn placements_in(
    conn: &mut sqlx::PgConnection,
) -> Result<std::collections::BTreeMap<String, Placement>, AppError> {
    let rows: Vec<StoredPlacement> = sqlx::query_as(
        "select d.slug, s.slug, d.series_part, d.series_label \
         from documents d join series s on s.id = d.series_id",
    )
    .fetch_all(&mut *conn)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(document, series, part, label)| {
            let placement = Placement {
                document: document.clone(),
                series,
                part,
                label,
            };
            (document, placement)
        })
        .collect())
}

/// The posts whose place differs between two readings, as (before, after) in the same order; a post in no series is a
/// placement with nothing set.
pub fn changed_between(
    before: &std::collections::BTreeMap<String, Placement>,
    after: &std::collections::BTreeMap<String, Placement>,
) -> (Vec<Placement>, Vec<Placement>) {
    let nowhere = |document: &str| Placement {
        document: document.to_owned(),
        series: None,
        part: None,
        label: None,
    };
    let documents: std::collections::BTreeSet<&String> =
        before.keys().chain(after.keys()).collect();
    let (mut was, mut now) = (Vec::new(), Vec::new());
    for document in documents {
        let from = before
            .get(document)
            .cloned()
            .unwrap_or_else(|| nowhere(document));
        let to = after
            .get(document)
            .cloned()
            .unwrap_or_else(|| nowhere(document));
        if from != to {
            was.push(from);
            now.push(to);
        }
    }
    (was, now)
}

/// `note` with the places the write moved as its before and after: a change of parts moves posts between series and
/// renumbers the series they left, which only the write can know. An undo note is as it was.
pub fn noting_moved(note: &ChangeNote, was: Vec<Placement>, now: Vec<Placement>) -> ChangeNote {
    match note {
        ChangeNote::Made(made) => ChangeNote::Made(crate::app::ports::MadeChange {
            before: serde_json::json!({ PLACEMENTS_SIDE: was }),
            after: serde_json::json!({ PLACEMENTS_SIDE: now }),
            ..made.clone()
        }),
        taken_back @ ChangeNote::TakenBack { .. } => taken_back.clone(),
    }
}

/// A document's place as stored: its slug, then the series slug, position and label.
type StoredPlacement = (String, Option<String>, Option<i32>, Option<String>);

pub struct PgSeriesRepository {
    pool: PgPool,
}

impl PgSeriesRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    /// Every series, by name, each with its parts in reading order.
    pub async fn list(&self, visibility: PartVisibility) -> Result<Vec<SeriesWithParts>, AppError> {
        let rows = sqlx::query_as::<_, SeriesRow>(
            "select id, slug, name, description, status, planned_parts, outcomes, completion from series \
             order by lower(name)",
        )
        .fetch_all(&self.pool)
        .await?;
        self.with_parts(rows, visibility).await
    }

    pub async fn get(
        &self,
        slug: &Slug,
        visibility: PartVisibility,
    ) -> Result<Option<SeriesWithParts>, AppError> {
        let rows = sqlx::query_as::<_, SeriesRow>(
            "select id, slug, name, description, status, planned_parts, outcomes, completion from series \
             where slug = $1",
        )
        .bind(slug.as_str())
        .fetch_all(&self.pool)
        .await?;
        Ok(self.with_parts(rows, visibility).await?.pop())
    }

    /// `Validation` when a series with the same slug already exists. `note` is the assistant's journal row, written in the
    /// same transaction.
    pub async fn create(&self, series: &Series, note: Option<&ChangeNote>) -> Result<(), AppError> {
        let mut tx = self.pool.begin().await?;
        let inserted = sqlx::query(
            "insert into series (slug, name, description, status, planned_parts, outcomes, completion) \
             values ($1, $2, $3, $4, $5, $6, $7) on conflict (slug) do nothing",
        )
        .bind(series.slug.as_str())
        .bind(&series.name)
        .bind(&series.description)
        .bind(series.status.as_str())
        .bind(&series.planned_parts)
        .bind(sqlx::types::Json(&series.outcomes))
        .bind(&series.completion)
        .execute(&mut *tx)
        .await?
        .rows_affected();
        if inserted == 0 {
            return Err(AppError::Validation(format!(
                "a series called {} already exists",
                series.name
            )));
        }
        journal::commit_noted(tx, note).await
    }

    /// Replaces the series at `slug`; renaming moves it to the new name's slug.
    /// `false` when there is no series at `slug`, in which case nothing is written, the journal row included.
    pub async fn update(
        &self,
        slug: &Slug,
        series: &Series,
        note: Option<&ChangeNote>,
    ) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        let result = sqlx::query(
            "update series set slug = $2, name = $3, description = $4, status = $5, \
               planned_parts = $6, outcomes = $7, completion = $8, updated_at = now() \
             where slug = $1",
        )
        .bind(slug.as_str())
        .bind(series.slug.as_str())
        .bind(&series.name)
        .bind(&series.description)
        .bind(series.status.as_str())
        .bind(&series.planned_parts)
        .bind(sqlx::types::Json(&series.outcomes))
        .bind(&series.completion)
        .execute(&mut *tx)
        .await;
        match result {
            Ok(done) if done.rows_affected() > 0 => {
                if slug != &series.slug {
                    let old = Scope::Series(slug.as_str().to_owned());
                    follow_rename(&mut tx, &old, series.slug.as_str()).await?;
                }
                journal::commit_noted(tx, note).await?;
                Ok(true)
            }
            Ok(_) => Ok(false),
            Err(sqlx::Error::Database(err)) if err.is_unique_violation() => Err(
                AppError::Validation(format!("a series called {} already exists", series.name)),
            ),
            Err(err) => Err(err.into()),
        }
    }

    /// Puts documents back where `set` says they sit in a series, but only if each is still exactly where `expect` says
    /// (what the change left): a post moved, renumbered or relabelled since is a reason to change nothing at all.
    pub async fn restore_placements(
        &self,
        expect: &[Placement],
        set: &[Placement],
        note: Option<&ChangeNote>,
    ) -> Result<Restored, AppError> {
        let mut tx = self.pool.begin().await?;
        let documents: Vec<String> = expect
            .iter()
            .map(|placement| placement.document.clone())
            .collect();
        let current: Vec<StoredPlacement> = sqlx::query_as(
            "select d.slug, s.slug, d.series_part, d.series_label \
             from documents d left join series s on s.id = d.series_id \
             where d.slug = any($1) for update of d",
        )
        .bind(&documents)
        .fetch_all(&mut *tx)
        .await?;
        for wanted in expect {
            let found = current.iter().find(|(slug, ..)| *slug == wanted.document);
            let as_stored = found.map(|(_, series, part, label)| Placement {
                document: wanted.document.clone(),
                series: series.clone(),
                part: *part,
                label: label.clone(),
            });
            if as_stored.as_ref() != Some(wanted) {
                return Ok(Restored::Changed(
                    "a post was moved or renumbered in its series since, so the series were left as they are".to_owned(),
                ));
            }
        }
        for placement in set {
            if let Some(series) = &placement.series {
                let exists: Option<Uuid> =
                    sqlx::query_scalar("select id from series where slug = $1")
                        .bind(series)
                        .fetch_optional(&mut *tx)
                        .await?;
                if exists.is_none() {
                    return Ok(Restored::Changed(format!(
                        "the series {series} no longer exists, so the parts were left as they are"
                    )));
                }
            }
        }
        for placement in set {
            sqlx::query(
                "update documents set series_id = (select id from series where slug = $2), \
                   series_part = $3, series_label = $4 where slug = $1",
            )
            .bind(&placement.document)
            .bind(&placement.series)
            .bind(placement.part)
            .bind(&placement.label)
            .execute(&mut *tx)
            .await?;
        }
        journal::commit_noted(tx, note).await?;
        Ok(Restored::Done)
    }

    /// Deletes the series; its parts stay as standalone posts. `false` when
    /// there is no series at `slug`, in which case nothing is written, the journal row included.
    pub async fn delete(&self, slug: &Slug, note: Option<&ChangeNote>) -> Result<bool, AppError> {
        let mut tx = self.pool.begin().await?;
        sqlx::query(
            "update documents set series_id = null, series_part = null, series_label = null \
             where series_id = (select id from series where slug = $1)",
        )
        .bind(slug.as_str())
        .execute(&mut *tx)
        .await?;
        let deleted = sqlx::query("delete from series where slug = $1")
            .bind(slug.as_str())
            .execute(&mut *tx)
            .await?
            .rows_affected();
        if deleted > 0 {
            journal::commit_noted(tx, note).await?;
        }
        Ok(deleted > 0)
    }

    async fn with_parts(
        &self,
        rows: Vec<SeriesRow>,
        visibility: PartVisibility,
    ) -> Result<Vec<SeriesWithParts>, AppError> {
        let ids: Vec<Uuid> = rows.iter().map(|row| row.id).collect();
        let parts = sqlx::query_as::<_, PartRow>(
            "select series_id, slug, title, summary, series_part, series_label, reading_min, status, \
               published_at, metadata \
             from documents \
             where series_id = any($1) and ($2 or status = 'published') \
             order by series_part",
        )
        .bind(&ids)
        .bind(visibility == PartVisibility::IncludingDrafts)
        .fetch_all(&self.pool)
        .await?;
        let mut by_series: std::collections::HashMap<Uuid, Vec<SeriesPart>> =
            std::collections::HashMap::new();
        for part in parts {
            by_series
                .entry(part.series_id)
                .or_default()
                .push(part.into());
        }
        rows.into_iter()
            .map(|row| {
                let parts = by_series.remove(&row.id).unwrap_or_default();
                Ok(SeriesWithParts {
                    series: Series::try_from(row)?,
                    parts,
                })
            })
            .collect()
    }
}
