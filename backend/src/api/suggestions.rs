//! What the site proposes next, for the dashed "ghost" cards at the end of a list (refresh board 28, M284).
//! Nothing here is written by a model: every suggestion is read from what readers did, so it costs nothing to
//! show and the owner can see where it came from.

use axum::Json;
use axum::extract::State;
use serde::Serialize;
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::domain::{FeaturedPosts, IdeaSuggestion, idea_suggestions};
use crate::infra::cache::SharedSiteSettingsRepo;
use crate::infra::discover::most_asked_questions;
use crate::infra::ideas::PgIdeaRepository;
use crate::infra::popular::most_read_posts;

/// Questions older than this say little about what readers want now.
const QUESTION_WINDOW_DAYS: i32 = 30;
/// Enough to find some that are not on the lane yet, without reading every question ever asked.
const QUESTIONS_READ: i64 = 20;
/// One ghost card is drawn at a time; a few spare ones let a tap bring the next without another request.
const IDEAS_SHOWN: usize = 3;
const READ_WINDOW_DAYS: i32 = 30;

/// A well-read post that Home does not feature yet.
#[derive(Serialize)]
pub struct FeaturedSuggestion {
    slug: String,
    title: String,
    views: i64,
}

#[derive(Serialize)]
pub struct Suggestions {
    ideas: Vec<IdeaSuggestion>,
    featured: Option<FeaturedSuggestion>,
}

pub async fn list(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<Suggestions>, ApiError> {
    let open_titles: Vec<String> = PgIdeaRepository::new(pool.clone())
        .list_open()
        .await?
        .into_iter()
        .map(|idea| idea.title)
        .collect();
    let questions = most_asked_questions(&pool, QUESTION_WINDOW_DAYS, QUESTIONS_READ).await?;
    let ideas = idea_suggestions(questions, &open_titles, IDEAS_SHOWN);

    let featured = crate::api::featured::load(&settings).await?;
    Ok(Json(Suggestions {
        ideas,
        featured: next_to_feature(&pool, &featured).await?,
    }))
}

/// The most-read post that is not featured, unless Home's row is full.
async fn next_to_feature(
    pool: &PgPool,
    featured: &FeaturedPosts,
) -> Result<Option<FeaturedSuggestion>, ApiError> {
    if featured.is_full() {
        return Ok(None);
    }
    let read = most_read_posts(
        pool,
        READ_WINDOW_DAYS,
        crate::domain::MAX_FEATURED as i64 * 2,
    )
    .await?;
    Ok(read
        .into_iter()
        .find(|post| !featured.slugs.contains(&post.slug))
        .map(|post| FeaturedSuggestion {
            slug: post.slug,
            title: post.title,
            views: post.views,
        }))
}
