//! Live cards pinned to the admin home (refresh board 28, M283). A card is one of a closed catalogue of counts
//! (`domain::PinKind`); the owner pins and unpins them, and the site counts them on the card's own schedule.

use axum::Json;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::health::owner_report;
use crate::domain::{PinKind, Refresh};
use crate::infra::pinned::{self, Reading, StoredPin};

/// How often the worker looks for a card that is due. A card's own gap is an hour at the shortest.
const WORKER_TICK_SECS: u64 = 60;

#[derive(Serialize)]
pub struct PinOut {
    id: Uuid,
    kind: &'static str,
    title: &'static str,
    tone: &'static str,
    /// "live", "hourly" or "daily".
    refresh: &'static str,
    value: Option<i64>,
    note: Option<String>,
    /// When the number was counted, for a card that is not live.
    #[serde(with = "time::serde::rfc3339::option")]
    ran_at: Option<OffsetDateTime>,
}

#[derive(Serialize)]
pub struct Available {
    kind: &'static str,
    title: &'static str,
}

#[derive(Serialize)]
pub struct PinsOut {
    pins: Vec<PinOut>,
    /// The cards not pinned yet, for "+ Pin an answer".
    available: Vec<Available>,
}

fn out(pin: &StoredPin, kind: PinKind, live: Option<Reading>) -> PinOut {
    let (value, note, ran_at) = match live {
        Some(reading) => (Some(reading.value), reading.note, None),
        None => (pin.value, pin.note.clone(), pin.last_run_at),
    };
    PinOut {
        id: pin.id,
        kind: kind.as_str(),
        title: kind.title(),
        tone: kind.tone(),
        refresh: kind.refresh().label(),
        value,
        note,
        ran_at,
    }
}

/// Counts `kind` now.
async fn count(pool: &PgPool, kind: PinKind) -> Result<Reading, ApiError> {
    Ok(match kind {
        PinKind::BrokenLinks => Reading {
            value: i64::try_from(owner_report(pool).await?.broken_link_count()).unwrap_or(i64::MAX),
            note: None,
        },
        PinKind::DraftsIdle => pinned::idle_drafts(pool).await?,
        PinKind::ReadersWeek => pinned::readers_this_week(pool).await?,
        PinKind::Subscribers => pinned::confirmed_subscribers(pool).await?,
    })
}

/// Shows one stored card as it stands: a live card is counted now, any other reads what the last count left.
async fn show(pool: &PgPool, pin: &StoredPin) -> Result<Option<PinOut>, ApiError> {
    let Some(kind) = PinKind::parse(&pin.kind) else {
        return Ok(None);
    };
    let live = match kind.refresh() {
        Refresh::Live => Some(count(pool, kind).await?),
        Refresh::Every(_) => None,
    };
    Ok(Some(out(pin, kind, live)))
}

async fn list_all(pool: &PgPool) -> Result<PinsOut, ApiError> {
    let stored = pinned::list(pool).await?;
    let mut pins = Vec::with_capacity(stored.len());
    for pin in &stored {
        if let Some(card) = show(pool, pin).await? {
            pins.push(card);
        }
    }
    let available = PinKind::ALL
        .into_iter()
        .filter(|kind| stored.iter().all(|pin| pin.kind != kind.as_str()))
        .map(|kind| Available {
            kind: kind.as_str(),
            title: kind.title(),
        })
        .collect();
    Ok(PinsOut { pins, available })
}

pub async fn list(_user: AuthUser, State(pool): State<PgPool>) -> Result<Json<PinsOut>, ApiError> {
    Ok(Json(list_all(&pool).await?))
}

#[derive(Deserialize)]
pub struct PinIn {
    kind: String,
}

/// Pins a card and counts it at once, so it never shows an empty number.
pub async fn create(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(input): Json<PinIn>,
) -> Result<(StatusCode, Json<PinOut>), ApiError> {
    let kind = PinKind::parse(&input.kind).ok_or_else(|| {
        ApiError::BadRequest(format!("`{}` is not a card that can be pinned", input.kind))
    })?;
    let pin = pinned::add(&pool, kind).await?;
    let pin = run_now(&pool, pin, kind).await?;
    let card = show(&pool, &pin).await?.ok_or(ApiError::NotFound)?;
    Ok((StatusCode::CREATED, Json(card)))
}

pub async fn remove(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if !pinned::remove(&pool, id).await? {
        return Err(ApiError::NotFound);
    }
    Ok(StatusCode::NO_CONTENT)
}

/// Counts a card now instead of waiting for its schedule.
pub async fn run(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<Json<PinOut>, ApiError> {
    let pin = pinned::get(&pool, id).await?.ok_or(ApiError::NotFound)?;
    let kind = PinKind::parse(&pin.kind).ok_or(ApiError::NotFound)?;
    let pin = run_now(&pool, pin, kind).await?;
    Ok(Json(show(&pool, &pin).await?.ok_or(ApiError::NotFound)?))
}

async fn run_now(pool: &PgPool, pin: StoredPin, kind: PinKind) -> Result<StoredPin, ApiError> {
    let now = OffsetDateTime::now_utc();
    let reading = count(pool, kind).await?;
    pinned::store_reading(pool, pin.id, &reading, now).await?;
    Ok(StoredPin {
        last_run_at: Some(now),
        value: Some(reading.value),
        note: reading.note,
        ..pin
    })
}

/// Counts every card whose schedule says it is due, once a minute until the process ends.
pub fn spawn_refresh_worker(pool: PgPool) {
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(std::time::Duration::from_secs(WORKER_TICK_SECS));
        loop {
            interval.tick().await;
            if let Err(err) = refresh_due(&pool, OffsetDateTime::now_utc()).await {
                tracing::warn!("pinned card refresh failed: {err:?}");
            }
        }
    });
}

async fn refresh_due(pool: &PgPool, now: OffsetDateTime) -> Result<(), ApiError> {
    for pin in pinned::list(pool).await? {
        let Some(kind) = PinKind::parse(&pin.kind) else {
            continue;
        };
        if kind.refresh().is_due(pin.last_run_at, now) {
            run_now(pool, pin, kind).await?;
        }
    }
    Ok(())
}
