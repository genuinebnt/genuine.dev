//! Test cases drafted from runs that ended badly (docs/AGENT-PLAN.md §63 H3): the owner reads them and keeps or dismisses each.

use axum::Json;
use axum::Router;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::routing::{get, put};
use serde::Deserialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::auth::AuthUser;
use super::{ApiError, AppState};
use crate::infra::agent::eval_cases::{self, Decision, EvalCase};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/admin/agent/eval-cases", get(list))
        .route("/admin/agent/eval-cases/{id}", put(decide))
}

async fn list(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<EvalCase>>, ApiError> {
    Ok(Json(eval_cases::list(&pool).await?))
}

#[derive(Deserialize)]
struct Decide {
    /// `kept` or `dismissed`.
    state: String,
}

async fn decide(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
    Json(body): Json<Decide>,
) -> Result<StatusCode, ApiError> {
    let decision = match body.state.as_str() {
        "kept" => Decision::Keep,
        "dismissed" => Decision::Dismiss,
        _ => return Err(ApiError::BadRequest("state is kept or dismissed".into())),
    };
    if eval_cases::decide(&pool, id, decision).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}
