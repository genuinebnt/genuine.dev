//! How fast each opened page was for the person who opened it: written by the browsers' own reports, read by Analytics → Speed
//! (docs/redesign/SpeedPage.html). A row says which page, where its time went and what kind of device; never who.

pub mod report;

use sqlx::types::Json;
use sqlx::{AssertSqlSafe, PgPool};
use time::{Duration, OffsetDateTime};

use crate::domain::page_speed::{Parts, Step};
use crate::error::AppError;

/// How long the steps of a visit are kept. Its totals stay as long as the other analytics.
const STEPS_KEPT_DAYS: i32 = 30;
const VISITS_KEPT_DAYS: i32 = 90;

/// The most visits one page of figures reads, newest first: far more than percentiles need, and little enough to hold in memory.
const MOST_READ: i64 = 20_000;

/// One opened page as a browser reports it, already checked.
#[derive(Debug, Clone)]
pub struct NewVisit {
    pub path: String,
    pub first: bool,
    pub by_owner: bool,
    pub phone: bool,
    pub country: Option<String>,
    pub parts: Parts,
    pub trips: i16,
    pub trip_ms: Option<f32>,
    pub press_ms: Option<f32>,
    pub frames_kept: Option<f32>,
    pub shift: Option<f32>,
    pub steps: Vec<Step>,
}

/// One opened page as it is read back, without its steps.
#[derive(Debug, Clone)]
pub struct Visit {
    pub id: i64,
    pub at: OffsetDateTime,
    pub path: String,
    pub first: bool,
    pub by_owner: bool,
    pub phone: bool,
    pub country: Option<String>,
    pub parts: Parts,
    pub trips: i16,
    pub trip_ms: Option<f32>,
    pub press_ms: Option<f32>,
    pub frames_kept: Option<f32>,
    pub shift: Option<f32>,
}

#[derive(sqlx::FromRow)]
struct VisitRow {
    id: i64,
    occurred_at: OffsetDateTime,
    path: String,
    first_page: bool,
    by_owner: bool,
    phone: bool,
    country: Option<String>,
    connecting_ms: f32,
    network_ms: f32,
    server_ms: f32,
    database_ms: f32,
    code_ms: f32,
    drawing_ms: f32,
    trips: i16,
    trip_ms: Option<f32>,
    press_ms: Option<f32>,
    frames_kept: Option<f32>,
    shift: Option<f32>,
}

impl From<VisitRow> for Visit {
    fn from(row: VisitRow) -> Self {
        Visit {
            id: row.id,
            at: row.occurred_at,
            path: row.path,
            first: row.first_page,
            by_owner: row.by_owner,
            phone: row.phone,
            country: row.country,
            parts: Parts {
                connecting: row.connecting_ms,
                network: row.network_ms,
                server: row.server_ms,
                database: row.database_ms,
                code: row.code_ms,
                drawing: row.drawing_ms,
            },
            trips: row.trips,
            trip_ms: row.trip_ms,
            press_ms: row.press_ms,
            frames_kept: row.frames_kept,
            shift: row.shift,
        }
    }
}

pub async fn record(pool: &PgPool, visit: &NewVisit) -> Result<(), AppError> {
    let parts = &visit.parts;
    sqlx::query(
        "insert into page_speed (path, first_page, by_owner, phone, country, connecting_ms, network_ms, server_ms, \
             database_ms, code_ms, drawing_ms, trips, trip_ms, press_ms, frames_kept, shift, steps) \
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)",
    )
    .bind(&visit.path)
    .bind(visit.first)
    .bind(visit.by_owner)
    .bind(visit.phone)
    .bind(&visit.country)
    .bind(parts.connecting)
    .bind(parts.network)
    .bind(parts.server)
    .bind(parts.database)
    .bind(parts.code)
    .bind(parts.drawing)
    .bind(visit.trips)
    .bind(visit.trip_ms)
    .bind(visit.press_ms)
    .bind(visit.frames_kept)
    .bind(visit.shift)
    .bind(Json(&visit.steps))
    .execute(pool)
    .await?;
    Ok(())
}

/// Demo visits stand in only until a real one is kept: made-up times among real ones would answer the wrong question.
const COUNTED: &str = "is_demo = not exists (select 1 from page_speed where not is_demo)";

/// The visits since a moment, newest first.
pub async fn since(pool: &PgPool, start: OffsetDateTime) -> Result<Vec<Visit>, AppError> {
    let rows: Vec<VisitRow> = sqlx::query_as(AssertSqlSafe(format!(
        "select id, occurred_at, path, first_page, by_owner, phone, country, connecting_ms, network_ms, server_ms, \
             database_ms, code_ms, drawing_ms, trips, trip_ms, press_ms, frames_kept, shift \
         from page_speed where occurred_at >= $1 and {COUNTED} order by occurred_at desc, id desc limit $2",
    )))
    .bind(start)
    .bind(MOST_READ)
    .fetch_all(pool)
    .await?;
    Ok(rows.into_iter().map(Visit::from).collect())
}

/// When the first visit still kept was. `None` while nobody opened a page since this began.
pub async fn first_at(pool: &PgPool) -> Result<Option<OffsetDateTime>, AppError> {
    Ok(sqlx::query_scalar(AssertSqlSafe(format!(
        "select min(occurred_at) from page_speed where {COUNTED}"
    )))
    .fetch_one(pool)
    .await?)
}

/// The steps of some visits, by the visit's id. One whose steps are gone is left out.
pub async fn steps_of(pool: &PgPool, ids: &[i64]) -> Result<Vec<(i64, Vec<Step>)>, AppError> {
    let rows: Vec<(i64, Json<Vec<Step>>)> =
        sqlx::query_as("select id, steps from page_speed where id = any($1) and steps is not null")
            .bind(ids)
            .fetch_all(pool)
            .await?;
    Ok(rows
        .into_iter()
        .map(|(id, Json(steps))| (id, steps))
        .collect())
}

/// Empties the steps of older visits and drops the oldest visits.
pub async fn forget_old(pool: &PgPool) -> Result<(), AppError> {
    sqlx::query(
        "update page_speed set steps = null \
         where steps is not null and occurred_at < now() - make_interval(days => $1)",
    )
    .bind(STEPS_KEPT_DAYS)
    .execute(pool)
    .await?;
    sqlx::query("delete from page_speed where occurred_at < now() - make_interval(days => $1)")
        .bind(VISITS_KEPT_DAYS)
        .execute(pool)
        .await?;
    Ok(())
}

/// How far back "usual" is judged from.
pub(crate) const USUAL_OVER: Duration = Duration::days(30);
