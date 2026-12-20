//! `GET /api/popular`: "Most read this month" on Home and the Writing rail.

use axum::Json;
use axum::extract::{Query, State};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::domain::post_path;
use crate::infra::popular::most_read_posts;

#[derive(Deserialize)]
pub struct PopularQuery {
    #[serde(default = "default_days")]
    days: i32,
    #[serde(default = "default_limit")]
    limit: i64,
}

fn default_days() -> i32 {
    30
}

fn default_limit() -> i64 {
    3
}

/// What the Home "Most read" rows show: rank, the post's view count and `share`,
/// its views relative to the most read post (1.0 for #1), which draws the bars.
#[derive(Serialize)]
pub struct PopularItem {
    slug: String,
    title: String,
    topic: Option<String>,
    href: String,
    rank: usize,
    views: i64,
    share: f64,
}

pub async fn get(
    State(pool): State<PgPool>,
    Query(query): Query<PopularQuery>,
) -> Result<Json<Vec<PopularItem>>, ApiError> {
    let posts = most_read_posts(&pool, query.days.clamp(1, 365), query.limit.clamp(1, 20)).await?;
    let top = posts.first().map_or(1, |post| post.views.max(1)) as f64;
    Ok(Json(
        posts
            .into_iter()
            .enumerate()
            .map(|(index, post)| PopularItem {
                href: post_path(&post.slug),
                share: post.views as f64 / top,
                slug: post.slug,
                title: post.title,
                topic: post.topic,
                rank: index + 1,
                views: post.views,
            })
            .collect(),
    ))
}
