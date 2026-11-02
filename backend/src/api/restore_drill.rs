//! Restore drills: the admin view and button, and the two calls the host's drill script makes.

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::Serialize;
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::ops::require_ops_token;
use crate::infra::notifications::NotificationHub;
use crate::infra::restore_drill::{self, DrillResult, DrillRun, DrillStatus, Trigger};

const DRILLS_SHOWN: i64 = 12;

#[derive(Serialize)]
pub struct Overview {
    status: DrillStatus,
    drills: Vec<DrillRun>,
}

async fn overview_of(pool: &PgPool) -> Result<Overview, ApiError> {
    Ok(Overview {
        status: restore_drill::status(pool, OffsetDateTime::now_utc()).await?,
        drills: restore_drill::recent(pool, DRILLS_SHOWN).await?,
    })
}

/// `GET /api/admin/restore-drills`: the verdict and the newest drills.
pub async fn overview(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Overview>, ApiError> {
    Ok(Json(overview_of(&pool).await?))
}

/// `POST /api/admin/restore-drills`: "Run a drill now". The content drill starts at once in the
/// background; the dump drill is queued for the server's next poll. The page polls `overview`.
pub async fn start(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
) -> Result<Json<Overview>, ApiError> {
    restore_drill::start(&pool, &hub, &crate::config::upload_dir(), Trigger::Manual).await?;
    Ok(Json(overview_of(&pool).await?))
}

#[derive(Serialize)]
pub struct Claimed {
    id: Uuid,
}

/// `POST /api/ops/restore-drills/claim`: the drill script asks for queued work. 204 when there is none.
pub async fn claim(
    State(pool): State<PgPool>,
    headers: HeaderMap,
) -> Result<Result<Json<Claimed>, StatusCode>, ApiError> {
    require_ops_token(&headers)?;
    Ok(match restore_drill::claim_queued_dump(&pool).await? {
        Some(id) => Ok(Json(Claimed { id })),
        None => Err(StatusCode::NO_CONTENT),
    })
}

/// `POST /api/ops/restore-drills/{id}/result`: the drill script reports what it found.
pub async fn record_result(
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(result): Json<DrillResult>,
) -> Result<StatusCode, ApiError> {
    require_ops_token(&headers)?;
    if restore_drill::record_dump_result(&pool, &hub, id, result).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}
