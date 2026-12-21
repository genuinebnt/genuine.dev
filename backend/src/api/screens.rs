//! The Library → Screens routes (docs/redesign AgentScreens, docs/AGENT-PLAN.md §55): take the screenshot reviewer's report, list
//! what it found, and let the owner mark a finding "not a bug". Read-first: nothing here changes the app.

use axum::extract::State;
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::Deserialize;

use super::auth::AuthUser;
use super::{ApiError, AppState};
use crate::infra::screens::{self, Outcome, Overview, Report};

pub(super) const SCREENS: &str = "/admin/screens";
pub(super) const REPORT: &str = "/admin/screens/report";
pub(super) const DISMISS: &str = "/admin/screens/dismiss";

/// The Screens routes.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route(SCREENS, get(overview))
        .route(REPORT, post(upload))
        .route(DISMISS, post(dismiss))
}

async fn overview(
    _owner: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Overview>, ApiError> {
    Ok(Json(screens::overview(&state.pool).await?))
}

async fn upload(
    _owner: AuthUser,
    State(state): State<AppState>,
    Json(report): Json<Report>,
) -> Result<Json<Outcome>, ApiError> {
    Ok(Json(screens::ingest(&state.pool, &report).await?))
}

#[derive(Deserialize)]
struct Dismiss {
    cause: String,
    dismissed: bool,
}

async fn dismiss(
    _owner: AuthUser,
    State(state): State<AppState>,
    Json(body): Json<Dismiss>,
) -> Result<Json<serde_json::Value>, ApiError> {
    if !screens::set_dismissed(&state.pool, &body.cause, body.dismissed).await? {
        return Err(ApiError::NotFound);
    }
    Ok(Json(serde_json::json!({ "ok": true })))
}
