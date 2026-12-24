//! What the assistant keeps and for how long (docs/AGENT-PLAN.md §49): the numbers behind "Data and privacy", the export to
//! take first, and moving every conversation to Deleted, which can be taken back.

use axum::body::Body;
use axum::extract::State;
use axum::http::{StatusCode, header};
use axum::response::IntoResponse;
use axum::routing::{get, post, put};
use axum::{Json, Router};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;

use super::auth::AuthUser;
use super::{ApiError, AppState};
use crate::infra::agent::data_export;
use crate::infra::agent::keeping::{self, DeletedAll, Keeping, Kept};
use crate::infra::agent::receivers::{self, Receiver};
use crate::infra::content_backup::archive;

const DATA: &str = "/admin/agent/data";
const KEEPING: &str = "/admin/agent/data/keeping";
const EXPORT: &str = "/admin/agent/data/export";
const STEPS: &str = "/admin/agent/data/steps";
const DELETE_ALL: &str = "/admin/agent/data/conversations/delete";
const RESTORE_ALL: &str = "/admin/agent/data/conversations/restore";
const DELETE_RUNS: &str = "/admin/agent/data/runs/delete";

/// The routes of the assistant's data.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route(DATA, get(overview))
        .route(KEEPING, put(set_keeping))
        .route(EXPORT, get(export))
        .route(STEPS, get(export_steps))
        .route(DELETE_ALL, post(delete_all))
        .route(RESTORE_ALL, post(restore_all))
        .route(DELETE_RUNS, post(delete_runs))
}

#[derive(Serialize)]
pub struct DataOverview {
    keeping: Keeping,
    kept: Vec<Kept>,
    /// How many conversations "Delete every conversation" would move to Deleted.
    conversations_to_delete: i64,
    /// How many answers "Delete the steps of every answer" would take the steps of.
    runs_with_details: i64,
    /// Who outside this server is sent something, and what.
    receivers: Vec<Receiver>,
}

/// The keep times, how much there is of each kind of data, and who else is sent any of it.
pub async fn overview(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<DataOverview>, ApiError> {
    Ok(Json(DataOverview {
        keeping: keeping::load(&pool).await?,
        kept: keeping::kept(&pool).await?,
        conversations_to_delete: keeping::conversations_to_delete(&pool).await?,
        runs_with_details: keeping::runs_with_details(&pool).await?,
        receivers: receivers::now(&pool).await?,
    }))
}

pub async fn set_keeping(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(chosen): Json<Keeping>,
) -> Result<StatusCode, ApiError> {
    keeping::save(&pool, chosen).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Everything the assistant keeps, as one zip.
pub async fn export(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<impl IntoResponse, ApiError> {
    let files = data_export::files(&pool).await?;
    let day = OffsetDateTime::now_utc().date();
    Ok((
        [
            (header::CONTENT_TYPE, "application/zip".to_owned()),
            (
                header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"assistant-export-{day}.zip\""),
            ),
        ],
        Body::from_stream(archive::stream(files, Vec::new())),
    ))
}

/// The steps of every run, one JSON object a line: what `delete_runs` takes away for good.
pub async fn export_steps(_user: AuthUser, State(pool): State<PgPool>) -> impl IntoResponse {
    let day = OffsetDateTime::now_utc().date();
    (
        [
            (header::CONTENT_TYPE, "application/x-ndjson".to_owned()),
            (
                header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"assistant-steps-{day}.jsonl\""),
            ),
        ],
        Body::from_stream(data_export::steps(pool)),
    )
}

/// Moves every conversation to Deleted. The answer's `deleted_at` is what `restore` takes to bring them all back.
pub async fn delete_all(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<DeletedAll>, ApiError> {
    Ok(Json(keeping::delete_conversations(&pool).await?))
}

#[derive(Deserialize)]
pub struct RestoreReq {
    #[serde(with = "time::serde::rfc3339")]
    deleted_at: OffsetDateTime,
}

#[derive(Serialize)]
pub struct Restored {
    conversations: u64,
}

pub async fn restore_all(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<RestoreReq>,
) -> Result<Json<Restored>, ApiError> {
    Ok(Json(Restored {
        conversations: keeping::restore_conversations(&pool, req.deleted_at).await?,
    }))
}

#[derive(Serialize)]
pub struct DeletedSteps {
    steps: u64,
}

/// Deletes the steps of every run that is over. Unlike conversations, they cannot be brought back.
pub async fn delete_runs(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<DeletedSteps>, ApiError> {
    Ok(Json(DeletedSteps {
        steps: keeping::delete_run_details(&pool).await?,
    }))
}

#[cfg(test)]
mod tests {
    use axum::http::Request;
    use tower::ServiceExt;

    use super::*;

    #[tokio::test]
    async fn none_of_it_answers_without_the_owners_session() {
        let pool = PgPool::connect_lazy("postgres://nobody@127.0.0.1:1/none").expect("a lazy pool");
        let app = routes().with_state(AppState::new(pool));
        for (method, path) in [
            ("GET", DATA),
            ("PUT", KEEPING),
            ("GET", EXPORT),
            ("GET", STEPS),
            ("POST", DELETE_ALL),
            ("POST", RESTORE_ALL),
            ("POST", DELETE_RUNS),
        ] {
            let request = Request::builder()
                .method(method)
                .uri(path)
                .header("content-type", "application/json")
                .body(Body::from("{}"))
                .expect("a request");
            let status = app
                .clone()
                .oneshot(request)
                .await
                .expect("a response")
                .status();
            assert_eq!(status, StatusCode::UNAUTHORIZED, "{method} {path}");
        }
    }
}
