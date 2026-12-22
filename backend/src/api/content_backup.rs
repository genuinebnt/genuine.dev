//! Settings → Backup: the GitHub repository for content backups, running one, and restoring.

use axum::Json;
use axum::body::Body;
use axum::extract::{Query, State};
use axum::http::header;
use axum::response::IntoResponse;
use serde::{Deserialize, Serialize};

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::state::AppState;
use crate::infra::content_backup::import::ImportReport;
use crate::infra::content_backup::{self, BackupRun, BackupSettings, Schedule, Trigger};

pub async fn get(
    _user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<BackupSettings>, ApiError> {
    Ok(Json(content_backup::settings(&state.pool).await?))
}

#[derive(Deserialize)]
pub struct SaveRequest {
    repo: String,
    /// Omitted or blank keeps the stored token; the stored token is never sent back.
    token: Option<String>,
    schedule: Schedule,
    /// Omitted keeps what was chosen.
    copy_images: Option<bool>,
}

pub async fn put(
    _user: AuthUser,
    State(state): State<AppState>,
    Json(request): Json<SaveRequest>,
) -> Result<Json<BackupSettings>, ApiError> {
    content_backup::save_settings(
        &state.pool,
        &request.repo,
        request.token.as_deref(),
        request.schedule,
        request.copy_images,
    )
    .await?;
    Ok(Json(content_backup::settings(&state.pool).await?))
}

#[derive(Serialize)]
pub struct ConnectionStatus {
    private: bool,
    can_push: bool,
    default_branch: String,
}

/// A GET: it only reads from GitHub, and should not be logged as a change.
pub async fn test(
    _user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<ConnectionStatus>, ApiError> {
    let access = content_backup::test_connection(&state.pool).await?;
    Ok(Json(ConnectionStatus {
        private: access.private,
        can_push: access.can_push,
        default_branch: access.default_branch,
    }))
}

pub async fn run_now(
    _user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<BackupRun>, ApiError> {
    Ok(Json(
        content_backup::run(&state.pool, Trigger::Manual).await?.run,
    ))
}

pub async fn import_preview(
    _user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<ImportReport>, ApiError> {
    Ok(Json(
        content_backup::import_from_repository(&state.pool, false).await?,
    ))
}

pub async fn import_apply(
    _user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<ImportReport>, ApiError> {
    let report = content_backup::import_from_repository(&state.pool, true).await?;
    state.content_repo.invalidate_all().await;
    Ok(Json(report))
}

#[derive(Deserialize)]
pub struct DownloadQuery {
    #[serde(default)]
    images: bool,
}

/// `GET /admin/backup/download`: everything written, as one zip, with every image when asked (`?images=true`). The same
/// files the GitHub backup copies, so a download can be unpacked and imported like a repository.
pub async fn download(
    _user: AuthUser,
    State(state): State<AppState>,
    Query(query): Query<DownloadQuery>,
) -> Result<impl IntoResponse, ApiError> {
    let files = content_backup::export::snapshot(&state.pool).await?;
    let images = if query.images {
        content_backup::images::on_disk(&state.pool).await?
    } else {
        Vec::new()
    };
    let day = time::OffsetDateTime::now_utc().date();
    Ok((
        [
            (header::CONTENT_TYPE, "application/zip".to_owned()),
            (
                header::CONTENT_DISPOSITION,
                format!("attachment; filename=\"genuine-dev-export-{day}.zip\""),
            ),
        ],
        Body::from_stream(content_backup::archive::stream(files, images)),
    ))
}
