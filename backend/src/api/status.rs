//! `GET /api/status`: whether the site behind the sign-in page is answering.
//!
//! Public, so nothing about readers, subscribers or backups: only database latency and the deployed
//! build, which the status page and footer show anyway.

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
    build: Option<String>,
}

pub async fn get(State(pool): State<PgPool>) -> Result<Json<SiteStatus>, ApiError> {
    Ok(Json(SiteStatus {
        db_ms: site_status::database_latency_ms(&pool).await?,
        build: crate::config::build_sha().map(|sha| sha.chars().take(7).collect()),
    }))
}

/// `GET /api/status/history`: uptime, deploys and incidents for the public status page.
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
