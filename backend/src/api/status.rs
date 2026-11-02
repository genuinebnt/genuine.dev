//! `GET /api/status`: what the sign-in page shows of the site behind it.
//!
//! Public, so only figures that are already public or harmless: database latency, how
//! many people read today, subscriber counts and the deployed build. Nothing about
//! drafts or scheduled posts, which must not be visible before sign-in.

use axum::Json;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use serde::Serialize;
use sqlx::PgPool;

use crate::api::{ApiError, ops};
use crate::infra::notifications::NotificationHub;
use crate::infra::site_status::{self, NewDeploy, NewProbe};

#[derive(Serialize)]
pub struct SiteStatus {
    db_ms: f64,
    readers_today: i64,
    /// The same weekday a week ago, up to the same time of day, for a fair comparison.
    readers_week_ago: i64,
    subscribers: i64,
    subscribers_this_week: i64,
    build: Option<String>,
}

pub async fn get(State(pool): State<PgPool>) -> Result<Json<SiteStatus>, ApiError> {
    let figures = site_status::load(&pool).await?;
    Ok(Json(SiteStatus {
        db_ms: figures.db_ms,
        readers_today: figures.readers_today,
        readers_week_ago: figures.readers_week_ago,
        subscribers: figures.subscribers,
        subscribers_this_week: figures.subscribers_this_week,
        build: std::env::var("BUILD_SHA")
            .ok()
            .filter(|sha| !sha.is_empty())
            .map(|sha| sha.chars().take(7).collect()),
    }))
}

/// `GET /api/status/history`: uptime, deploys, incidents and backup health for the public status page.
/// Shows a short sha, times and outcomes only; no hostnames, dependency versions or error text.
pub async fn history(
    State(pool): State<PgPool>,
) -> Result<Json<site_status::StatusHistory>, ApiError> {
    Ok(Json(site_status::load_history(&pool).await?))
}

/// `POST /api/ops/probes`: `scripts/probe.sh` posts its queued checks, oldest or newest first.
pub async fn record_probes(
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
    headers: HeaderMap,
    Json(probes): Json<Vec<NewProbe>>,
) -> Result<StatusCode, ApiError> {
    ops::require_ops_token(&headers)?;
    if probes.len() > site_status::MAX_PROBES_PER_BATCH {
        return Err(ApiError::BadRequest(
            "too many checks in one request".into(),
        ));
    }
    site_status::record_probes(&pool, &hub, probes).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `POST /api/ops/deploys`: `deploy/deploy.sh` reports how a release ended.
pub async fn record_deploy(
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
    headers: HeaderMap,
    Json(deploy): Json<NewDeploy>,
) -> Result<StatusCode, ApiError> {
    ops::require_ops_token(&headers)?;
    site_status::record_deploy(&pool, &hub, deploy).await?;
    Ok(StatusCode::CREATED)
}
