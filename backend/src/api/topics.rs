//! The topic record: a public read (every page colours its topics) and the
//! owner's whole-list write from Settings → Topics.

use axum::Json;
use axum::extract::State;
use axum::http::StatusCode;
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::domain::{Topic, validate_topics};
use crate::infra::topics::PgTopicRepository;

pub async fn list(State(pool): State<PgPool>) -> Result<Json<Vec<Topic>>, ApiError> {
    Ok(Json(PgTopicRepository::new(pool).list().await?))
}

/// Replaces the whole topic list.
pub async fn replace_all(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(topics): Json<Vec<Topic>>,
) -> Result<StatusCode, ApiError> {
    validate_topics(&topics)?;
    PgTopicRepository::new(pool).replace_all(&topics).await?;
    Ok(StatusCode::NO_CONTENT)
}
