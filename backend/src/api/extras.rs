//! The counts shown in the switcher across the Extras pages.

use axum::Json;
use axum::extract::State;
use sqlx::PgPool;

use crate::api::ApiError;
use crate::infra::extras::{self, ExtrasCounts};

pub async fn counts(State(pool): State<PgPool>) -> Result<Json<ExtrasCounts>, ApiError> {
    Ok(Json(extras::counts(&pool).await?))
}
