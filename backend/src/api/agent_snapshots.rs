//! Exported runs (docs/AGENT-PLAN.md §63 H7): the owner exports a finished run, and anyone may read the copy by its hash.

use std::sync::Arc;

use agent_core::RunId;
use agent_ports::RunStore;
use agent_runtime::hooks::Scrubber;
use axum::Json;
use axum::Router;
use axum::extract::{Path, State};
use axum::http::{HeaderValue, header};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::auth::AuthUser;
use super::{ApiError, AppState};
use crate::infra::agent::domains::AgentDomains;
use crate::infra::agent::run_snapshots;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/admin/agent/runs/{id}/export", post(export))
        .route("/admin/agent/snapshots", get(recent))
        .route("/agent/snapshots/{hash}", get(read))
}

#[derive(Serialize)]
struct Exported {
    hash: String,
    steps: usize,
}

/// The newest copies, for the editor's "Recorded run" picker.
async fn recent(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<run_snapshots::Exported>>, ApiError> {
    Ok(Json(run_snapshots::recent(&pool, 30).await?))
}

/// Makes the scrubbed, content-addressed copy of a run and returns its hash. Exporting the same run again gives the same hash.
async fn export(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(domains): State<Arc<AgentDomains>>,
    Path(run): Path<Uuid>,
) -> Result<Json<Exported>, ApiError> {
    let records = crate::infra::agent::run_store(pool.clone())
        .load(RunId(run))
        .await
        .map_err(|_| ApiError::Internal)?;
    if records.is_empty() {
        return Err(ApiError::NotFound);
    }
    let settings = crate::infra::ai::load_settings(&pool).await?;
    let extras = crate::infra::ai::load_extra_models(&pool).await?;
    let scrubber = Scrubber::new(
        crate::infra::ai::resolve_api_key(&settings)
            .into_iter()
            .chain(
                extras
                    .iter()
                    .filter_map(crate::infra::ai::resolve_extra_key),
            )
            .chain(domains.held_credentials()),
    );
    let snapshot = run_snapshots::snapshot_of(&records, &|text| scrubber.mask(text))
        .map_err(|_| ApiError::Internal)?;
    let steps = snapshot.steps.len();
    let hash = run_snapshots::store(&pool, &snapshot).await?;
    Ok(Json(Exported { hash, steps }))
}

/// A copy never changes, so it may be kept forever by whoever holds it.
async fn read(State(pool): State<PgPool>, Path(hash): Path<String>) -> Result<Response, ApiError> {
    if hash.len() != 64 || !hash.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err(ApiError::NotFound);
    }
    let snapshot = run_snapshots::get(&pool, &hash)
        .await?
        .ok_or(ApiError::NotFound)?;
    let mut response = Json(snapshot).into_response();
    response.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=31536000, immutable"),
    );
    Ok(response)
}
