//! The queries behind [`AnalyticsFacts`]: rollups of `page_views` and a few small tables, run once per insights pass.
//! Demo rows never count, and nothing here reads a visitor's identity.

use std::collections::HashMap;

use sqlx::PgPool;
use time::{Date, Duration, OffsetDateTime};

use super::analytics::{
    AnalyticsFacts, DaySource, DayViews, EmptySearch, MissingPage, NewSource, PartTraffic,
    PostDepth, PostTraffic, SeriesTraffic,
};
use super::owner_clock::OwnerClock;
use crate::app::ports::{AnalyticsRepository, PostViewFilter, ViewFilter};
use crate::domain::{HourlyViews, WRITING_PATH, post_path};
use crate::error::AppError;
use crate::infra::analytics_repo::PgAnalyticsRepository;

const DAILY_DAYS: i64 = 60;
const CLASS_DAYS: i64 = 40;
const HOST_DAYS: i64 = 14;
const WINDOW_DAYS: i64 = 28;
const NEW_SOURCE_DAYS: i64 = 7;
const READING_DAYS: i64 = 90;
const MISSING_DAYS: i64 = 14;
const EMPTY_SEARCH_DAYS: i64 = 30;
/// Posts whose depth is looked at, by views: more than this is a long tail of one-reader posts.
const DEPTH_POSTS: i64 = 40;
/// Posts whose most re-read section is fetched (one query each), taken from the best-read.
const REREAD_POSTS: usize = 8;

/// Reads everything the analytics detectors ask for.
pub async fn analytics(
    pool: &PgPool,
    now: OffsetDateTime,
    clock: &OwnerClock,
) -> Result<AnalyticsFacts, AppError> {
    let repo = PgAnalyticsRepository::new(pool.clone());
    let history_days = history_days(pool, now).await?;
    if history_days == 0 {
        return Ok(AnalyticsFacts::default());
    }
    let reading = ViewFilter {
        start: now - Duration::days(READING_DAYS),
        end: now,
        paths: None,
    };
    let paths_now = repo
        .views_by_path(now - Duration::days(WINDOW_DAYS), now)
        .await?;
    let paths_before = repo
        .views_by_path(
            now - Duration::days(2 * WINDOW_DAYS),
            now - Duration::days(WINDOW_DAYS),
        )
        .await?;
    let by_path = repo.views_by_path(reading.start, now).await?;
    Ok(AnalyticsFacts {
        history_days,
        daily_views: daily_views(pool, now).await?,
        day_classes: day_sources(pool, now, CLASS_DAYS, "referrer_class", false).await?,
        day_hosts: day_sources(pool, now, HOST_DAYS, "referrer_host", true).await?,
        posts: post_traffic(pool, &paths_now, &paths_before).await?,
        new_sources: new_sources(pool, now).await?,
        reading_hours: reading_hours(pool, &reading, clock).await?,
        series: series_traffic(pool, &by_path).await?,
        depth: post_depth(pool, &repo, &reading).await?,
        empty_searches: empty_searches(pool, now).await?,
        missing_pages: missing_pages(pool, now).await?,
    })
}

/// Whole days since the first view that is not a demo row.
async fn history_days(pool: &PgPool, now: OffsetDateTime) -> Result<i64, AppError> {
    let first: Option<OffsetDateTime> =
        sqlx::query_scalar("select min(occurred_at) from page_views where not is_demo")
            .fetch_one(pool)
            .await?;
    Ok(first.map_or(0, |first| (now - first).whole_days().max(0)))
}

/// Views per weekday and hour of the owner's zone. Bucketed here, not by Postgres, whose list of zone names need not
/// know every name a browser reports.
async fn reading_hours(
    pool: &PgPool,
    window: &ViewFilter<'_>,
    clock: &OwnerClock,
) -> Result<Vec<HourlyViews>, AppError> {
    let rows: Vec<(OffsetDateTime, i64)> = sqlx::query_as(
        "select to_timestamp(floor(extract(epoch from occurred_at) / 900) * 900), count(*)::int8 from page_views \
         where occurred_at >= $1 and occurred_at < $2 group by 1",
    )
    .bind(window.start)
    .bind(window.end)
    .fetch_all(pool)
    .await?;
    Ok(clock.hourly(&rows))
}

async fn daily_views(pool: &PgPool, now: OffsetDateTime) -> Result<Vec<DayViews>, AppError> {
    let rows: Vec<(Date, i64)> = sqlx::query_as(
        "select (occurred_at at time zone 'UTC')::date, count(*)::int8 from page_views \
         where occurred_at >= $1 and not is_demo group by 1 order by 1",
    )
    .bind(now - Duration::days(DAILY_DAYS))
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(day, views)| DayViews { day, views })
        .collect())
}

/// Views per day by one of the two referrer columns. `column` is one of two fixed names, never caller text.
async fn day_sources(
    pool: &PgPool,
    now: OffsetDateTime,
    days: i64,
    column: &'static str,
    skip_empty: bool,
) -> Result<Vec<DaySource>, AppError> {
    debug_assert!(matches!(column, "referrer_class" | "referrer_host"));
    let sql = format!(
        "select (occurred_at at time zone 'UTC')::date, {column}, count(*)::int8 from page_views \
         where occurred_at >= $1 and not is_demo {} group by 1, 2",
        if skip_empty {
            format!("and {column} is not null")
        } else {
            String::new()
        }
    );
    let rows: Vec<(Date, String, i64)> = sqlx::query_as(sqlx::AssertSqlSafe(sql))
        .bind(now - Duration::days(days))
        .fetch_all(pool)
        .await?;
    Ok(rows
        .into_iter()
        .map(|(day, name, views)| DaySource { day, name, views })
        .collect())
}

/// Published posts with the views each had in the last four weeks and the four before.
async fn post_traffic(
    pool: &PgPool,
    now_window: &[(String, i64)],
    before_window: &[(String, i64)],
) -> Result<Vec<PostTraffic>, AppError> {
    let recent: HashMap<&str, i64> = now_window.iter().map(|(p, n)| (p.as_str(), *n)).collect();
    let prior: HashMap<&str, i64> = before_window
        .iter()
        .map(|(p, n)| (p.as_str(), *n))
        .collect();
    let rows: Vec<(String, String, OffsetDateTime)> = sqlx::query_as(
        "select slug, title, published_at from documents \
         where kind = 'post' and status = 'published' and published_at is not null",
    )
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(slug, title, published_at)| {
            let path = post_path(&slug);
            PostTraffic {
                recent: recent.get(path.as_str()).copied().unwrap_or(0),
                prior: prior.get(path.as_str()).copied().unwrap_or(0),
                slug,
                title,
                published_at,
            }
        })
        .collect())
}

/// Hosts that sent readers this week and never appeared before, with the post most of them opened.
async fn new_sources(pool: &PgPool, now: OffsetDateTime) -> Result<Vec<NewSource>, AppError> {
    let rows: Vec<(String, i64, Option<String>)> = sqlx::query_as(
        "select v.referrer_host, count(*)::int8, \
                (select d.title from page_views w join documents d on w.path = $3 || '/' || d.slug \
                 where w.referrer_host = v.referrer_host and w.occurred_at >= $1 and not w.is_demo \
                 group by d.title order by count(*) desc limit 1) \
         from page_views v \
         where v.referrer_host is not null and not v.is_demo and v.occurred_at >= $2 \
         group by v.referrer_host \
         having min(v.occurred_at) >= $1 \
         order by 2 desc limit 5",
    )
    .bind(now - Duration::days(NEW_SOURCE_DAYS))
    .bind(now - Duration::days(READING_DAYS))
    .bind(WRITING_PATH)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(host, views, landing_title)| NewSource {
            host,
            views,
            landing_title,
        })
        .collect())
}

/// Each series with the views of its published parts, in part order.
async fn series_traffic(
    pool: &PgPool,
    views_by_path: &[(String, i64)],
) -> Result<Vec<SeriesTraffic>, AppError> {
    let views: HashMap<&str, i64> = views_by_path
        .iter()
        .map(|(path, n)| (path.as_str(), *n))
        .collect();
    let rows: Vec<(String, String, i32, String, String)> = sqlx::query_as(
        "select s.slug, s.name, d.series_part, d.slug, d.title \
         from documents d join series s on s.id = d.series_id \
         where d.status = 'published' and d.series_part is not null \
         order by s.slug, d.series_part",
    )
    .fetch_all(pool)
    .await?;
    let mut series: Vec<SeriesTraffic> = Vec::new();
    for (series_slug, name, part, slug, title) in rows {
        let traffic = PartTraffic {
            part,
            title,
            views: views.get(post_path(&slug).as_str()).copied().unwrap_or(0),
        };
        match series.last_mut() {
            Some(last) if last.slug == series_slug => last.parts.push(traffic),
            _ => series.push(SeriesTraffic {
                slug: series_slug,
                name,
                parts: vec![traffic],
            }),
        }
    }
    Ok(series)
}

/// How deep readers got in the best-read posts, and where the best-read ones are re-read.
async fn post_depth(
    pool: &PgPool,
    repo: &PgAnalyticsRepository,
    window: &ViewFilter<'_>,
) -> Result<Vec<PostDepth>, AppError> {
    let stats = repo.top_content(window, DEPTH_POSTS).await?;
    let titles: HashMap<String, (String, String)> = sqlx::query_as::<_, (String, String)>(
        "select slug, title from documents where kind = 'post' and status = 'published'",
    )
    .fetch_all(pool)
    .await?
    .into_iter()
    .map(|(slug, title)| (post_path(&slug), (slug, title)))
    .collect();
    let mut depth = Vec::new();
    for (index, stat) in stats.into_iter().enumerate() {
        let Some((slug, title)) = titles.get(&stat.path) else {
            continue;
        };
        let most_reread_section = if index < REREAD_POSTS {
            repo.post_most_reread(&PostViewFilter {
                path: &stat.path,
                start: window.start,
                end: window.end,
                include_demo: false,
            })
            .await?
            .and_then(|reread| reread.section)
        } else {
            None
        };
        depth.push(PostDepth {
            slug: slug.clone(),
            title: title.clone(),
            views: stat.views,
            depth: stat.depth,
            most_reread_section,
        });
    }
    Ok(depth)
}

async fn empty_searches(pool: &PgPool, now: OffsetDateTime) -> Result<Vec<EmptySearch>, AppError> {
    let rows: Vec<(String, i32)> = sqlx::query_as(
        "select query, asked from search_suggestions where last_asked >= $1 order by asked desc limit 10",
    )
    .bind(now - Duration::days(EMPTY_SEARCH_DAYS))
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(query, asked)| EmptySearch {
            query,
            asked: i64::from(asked),
        })
        .collect())
}

/// Addresses under the writing path that no document lives at and no redirect covers, opened lately.
async fn missing_pages(pool: &PgPool, now: OffsetDateTime) -> Result<Vec<MissingPage>, AppError> {
    let rows: Vec<(String, i64, Option<String>)> = sqlx::query_as(
        "select v.path, count(*)::int8, \
                mode() within group (order by v.referrer_host) filter (where v.referrer_host is not null) \
         from page_views v \
         where v.occurred_at >= $1 and not v.is_demo and v.path like $2 || '/%' \
           and not exists (select 1 from documents d where v.path = $2 || '/' || d.slug) \
           and not exists (select 1 from redirects r where r.from_path = v.path) \
         group by v.path order by 2 desc limit 10",
    )
    .bind(now - Duration::days(MISSING_DAYS))
    .bind(WRITING_PATH)
    .fetch_all(pool)
    .await?;
    Ok(rows
        .into_iter()
        .map(|(path, views, from_host)| MissingPage {
            path,
            views,
            from_host,
        })
        .collect())
}
