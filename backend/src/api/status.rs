//! `GET /api/status`: what the sign-in page shows of the site behind it.
//!
//! Public, so only figures that are already public or harmless: database latency, how
//! many people read today, subscriber counts and the deployed build. Nothing about
//! drafts or scheduled posts, which must not be visible before sign-in.

use axum::Json;
use axum::extract::State;
use serde::Serialize;
use sqlx::PgPool;

use crate::api::ApiError;
use crate::infra::site_status;

#[derive(Serialize)]
pub struct SiteStatus {
    db_ms: f64,
    readers_today: i64,
    /// The same weekday a week ago, up to the same time of day, for a fair comparison.
    readers_week_ago: i64,
    subscribers: i64,
    subscribers_this_week: i64,
    build: Option<String>,
}

pub async fn get(State(pool): State<PgPool>) -> Result<Json<SiteStatus>, ApiError> {
    let figures = site_status::load(&pool).await?;
    Ok(Json(SiteStatus {
        db_ms: figures.db_ms,
        readers_today: figures.readers_today,
        readers_week_ago: figures.readers_week_ago,
        subscribers: figures.subscribers,
        subscribers_this_week: figures.subscribers_this_week,
        build: std::env::var("BUILD_SHA")
            .ok()
            .filter(|sha| !sha.is_empty())
            .map(|sha| sha.chars().take(7).collect()),
    }))
}
