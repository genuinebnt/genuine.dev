//! Endpoints the host's scripts call, and the admin view of what they reported.
//!
//! The scripts run outside the app with no sign-in, so `/api/ops/*` takes a shared secret
//! (`OPS_TOKEN`) instead of a JWT. Unset, the endpoints refuse everything.

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode, header};
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::infra::backups::{self, BackupRun, NewBackupRun, RestoreOutcome};
use crate::infra::notifications::NotificationHub;

const BACKUPS_SHOWN: i64 = 30;

pub(crate) fn require_ops_token(headers: &HeaderMap) -> Result<(), ApiError> {
    let expected = crate::config::ops_token().ok_or(ApiError::Unauthorized)?;
    let presented = headers
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "))
        .ok_or(ApiError::Unauthorized)?;
    if constant_time_equal(presented.as_bytes(), expected.as_bytes()) {
        Ok(())
    } else {
        Err(ApiError::Unauthorized)
    }
}

fn constant_time_equal(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |diff, (x, y)| diff | (x ^ y)) == 0
}

#[derive(Serialize)]
pub struct RecordedRun {
    id: Uuid,
}

/// `POST /api/ops/backups`: `scripts/backup.sh` reports a finished (or failed) dump.
pub async fn record_backup(
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
    headers: HeaderMap,
    Json(run): Json<NewBackupRun>,
) -> Result<(StatusCode, Json<RecordedRun>), ApiError> {
    require_ops_token(&headers)?;
    let id = backups::record_run(&pool, &hub, run).await?;
    Ok((StatusCode::CREATED, Json(RecordedRun { id })))
}

/// `POST /api/ops/backups/{id}/restore-check`: `scripts/restore-check.sh` reports its result.
pub async fn record_restore_check(
    State(pool): State<PgPool>,
    State(hub): State<NotificationHub>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
    Json(outcome): Json<RestoreOutcome>,
) -> Result<StatusCode, ApiError> {
    require_ops_token(&headers)?;
    if backups::record_restore_check(&pool, &hub, id, outcome).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

/// `GET /api/admin/backups`: the newest dumps and whether each was proven restorable.
pub async fn list_backups(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<BackupRun>>, ApiError> {
    Ok(Json(backups::recent(&pool, BACKUPS_SHOWN).await?))
}

#[cfg(test)]
mod tests {
    use super::constant_time_equal;

    #[test]
    fn tokens_of_different_length_never_match() {
        assert!(!constant_time_equal(b"abc", b"abcd"));
    }

    #[test]
    fn identical_tokens_match() {
        assert!(constant_time_equal(b"secret", b"secret"));
    }
}
