//! The most-read posts, from the first-party page views.

use sqlx::PgPool;

use crate::domain::WRITING_PATH;
use crate::error::AppError;

/// A post and how many views it had in the window.
#[derive(sqlx::FromRow)]
pub struct PopularPost {
    pub slug: String,
    pub title: String,
    pub topic: Option<String>,
    pub views: i64,
}

/// The `limit` published posts with the most views in the last `days`, most
/// read first. A view counts against a post when its path is the post's URL.
pub async fn most_read_posts(
    pool: &PgPool,
    days: i32,
    limit: i64,
) -> Result<Vec<PopularPost>, AppError> {
    let rows = sqlx::query_as::<_, PopularPost>(
        "select d.slug, d.title, d.metadata->>'topic' as topic, count(*) as views \
         from page_views v \
         join documents d on v.path = $3 || '/' || d.slug \
         where d.kind = 'post' and d.status = 'published' \
           and v.occurred_at > now() - make_interval(days => $1) \
         group by d.slug, d.title, d.metadata->>'topic' \
         order by views desc, d.slug \
         limit $2",
    )
    .bind(days)
    .bind(limit)
    .bind(WRITING_PATH)
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

/// Up to `limit` published posts to point a new subscriber at: the most read of all time, and where
/// too few have been read, the newest, so the welcome email never has an empty slot to fill.
pub async fn best_posts(pool: &PgPool, limit: i64) -> Result<Vec<PopularPost>, AppError> {
    let rows = sqlx::query_as::<_, PopularPost>(
        "select d.slug, d.title, d.metadata->>'topic' as topic, \
                (select count(*) from page_views v where v.path = $2 || '/' || d.slug) as views \
         from documents d \
         where d.kind = 'post' and d.status = 'published' \
         order by views desc, d.published_at desc nulls last, d.slug \
         limit $1",
    )
    .bind(limit)
    .bind(WRITING_PATH)
    .fetch_all(pool)
    .await?;
    Ok(rows)
}
