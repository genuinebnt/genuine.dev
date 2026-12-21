//! The owner's signed-in devices (board 31, M207): list them, end one. "Sign out everywhere" stays the way to end all.

use axum::Json;
use axum::extract::{Path, Request, State};
use axum::http::StatusCode;
use axum::middleware::Next;
use axum::response::Response;
use serde::Serialize;
use sqlx::PgPool;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::{AuthUser, refuse_session, session_id_from_token};
use crate::infra::sessions::{PgSessionRepository, SessionRow, due_for_touch};

#[derive(Serialize)]
pub struct SessionOut {
    #[serde(flatten)]
    row: SessionRow,
    /// The one asking, so the list can say "This device" and not offer to end it.
    current: bool,
}

pub async fn list(
    user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<SessionOut>>, ApiError> {
    let rows = PgSessionRepository::new(pool).list(user.user_id).await?;
    Ok(Json(
        rows.into_iter()
            .map(|row| SessionOut {
                current: Some(row.id) == user.session_id,
                row,
            })
            .collect(),
    ))
}

/// Ends one device's sign-in. The token it holds is refused from the next request.
pub async fn end(
    user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if Some(id) == user.session_id {
        return Err(ApiError::BadRequest(
            "this is the device you are using; sign out from the account menu".to_owned(),
        ));
    }
    if !PgSessionRepository::new(pool)
        .revoke(user.user_id, id)
        .await?
    {
        return Err(ApiError::NotFound);
    }
    refuse_session(id);
    Ok(StatusCode::NO_CONTENT)
}

/// Marks the signed-in device as seen, at most every few minutes, on admin requests. Never refuses a request.
pub async fn note_activity(State(pool): State<PgPool>, request: Request, next: Next) -> Response {
    if request.uri().path().starts_with("/api/admin")
        && let Some(session) = request
            .headers()
            .get(axum::http::header::AUTHORIZATION)
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.strip_prefix("Bearer "))
            .and_then(session_id_from_token)
        && due_for_touch(session)
    {
        tokio::spawn(async move {
            if let Err(err) = PgSessionRepository::new(pool).touch(session).await {
                tracing::warn!("could not mark a session as seen: {err}");
            }
        });
    }
    next.run(request).await
}
