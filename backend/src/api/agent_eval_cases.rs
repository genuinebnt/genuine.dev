//! Test cases drafted from runs that ended badly (docs/AGENT-PLAN.md §63 H3), which the owner keeps or dismisses, and the runs
//! they saved as tests themselves (§14).

use axum::Json;
use axum::Router;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::routing::{delete, get, post, put};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use uuid::Uuid;

use super::auth::AuthUser;
use super::{ApiError, AppState};
use crate::infra::agent::eval_cases::{self, Decision, EvalCase};
use crate::infra::agent::run_tests::{self, RunTest, SaveError};
use crate::infra::ai_usage;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/admin/agent/eval-cases", get(list))
        .route("/admin/agent/eval-cases/{id}", put(decide))
        .route("/admin/agent/run-tests", get(tests))
        .route("/admin/agent/run-tests/{id}", delete(remove_test))
        .route("/admin/agent/runs/{id}/test", post(save_test))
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
        match decision {
            Decision::Keep => {
                let cardless = ai_usage::load_features(&pool).await.settings_without_card;
                run_tests::save_case(&pool, cardless, id).await?;
            }
            Decision::Dismiss => run_tests::remove_case(&pool, id).await?,
        }
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

/// Every saved test, played again just now.
async fn tests(
    _user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Vec<RunTest>>, ApiError> {
    Ok(Json(
        run_tests::list(&state.pool, &state.agent_domains).await?,
    ))
}

#[derive(Serialize)]
struct Saved {
    id: Uuid,
}

async fn save_test(
    _user: AuthUser,
    State(state): State<AppState>,
    Path(run): Path<Uuid>,
) -> Result<Json<Saved>, ApiError> {
    let cardless = ai_usage::load_features(&state.pool)
        .await
        .settings_without_card;
    match run_tests::save(&state.pool, &state.agent_domains, cardless, run).await {
        Ok(id) => Ok(Json(Saved { id })),
        Err(SaveError::NotFound) => Err(ApiError::NotFound),
        Err(SaveError::NotATest(why)) => Err(ApiError::BadRequest(why)),
        Err(SaveError::App(error)) => Err(error.into()),
    }
}

async fn remove_test(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if run_tests::remove(&pool, id).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}
