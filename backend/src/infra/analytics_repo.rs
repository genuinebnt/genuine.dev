//! `PgAnalyticsRepository`: the Analytics board's queries over `page_views`,
//! `request_logs`, `subscribers` and the outbox.

use sqlx::{AssertSqlSafe, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::app::ports::{
    AnalyticsRepository, ClosedView, ContentStat, DatabaseStats, LogRow, MostReread,
    NewsletterIssue, NewsletterStats, OpenPage, OpenedView, PostReferrers, PostTotals,
    PostViewFilter, ReaderTotals, RequestStep, RequestTotals, RouteLatency, ViewFilter,
    VisitorStep,
};
use crate::domain::{Bucket, DepthCounts, HourlyViews, ReadDepth, ServerRange};
use crate::error::AppError;
use crate::infra::outbox;

/// The `where` clause every Readers query shares: `$1`/`$2` bound the window,
/// `$3` is the optional path list a topic narrows it to.
const VIEW_FILTER: &str =
    "occurred_at >= $1 and occurred_at < $2 and ($3::text[] is null or path = any($3))";

/// The `where` clause of one post's queries: `$1` is its path, `$2`/`$3` the
/// window, `$4` whether demo rows count.
const POST_FILTER: &str =
    "path = $1 and occurred_at >= $2 and occurred_at < $3 and ($4 or not is_demo)";

/// Whether a view counts as a read under Settings → Analytics: it got at least as deep, and stayed
/// at least as long, as the saved rule asks. Read from the settings row inside the query so the
/// library, the board and the editor can never disagree; with no row saved it is the whole page.
/// A macro so that `DEPTH_COLUMNS` can be a `const` built from it.
macro_rules! is_read {
    () => {
        "(depth >= coalesce((select (value->>'read_depth')::int from site_settings \
             where key = 'analytics_rules'), 100) \
          and coalesce(read_ms, 0) >= 1000 * coalesce((select (value->>'read_seconds')::int \
             from site_settings where key = 'analytics_rules'), 0))"
    };
}

const IS_READ: &str = is_read!();

/// The depth columns every depth summary selects, in `DepthRow`'s shape.
const DEPTH_COLUMNS: &str = concat!(
    "count(depth)::int8 as measured, \
     count(*) filter (where depth >= 25)::int8 as past_quarter, \
     count(*) filter (where depth >= 50)::int8 as past_half, \
     count(*) filter (where depth >= 75)::int8 as past_three_quarters, \
     count(*) filter (where depth = 100)::int8 as reached_end, \
     count(*) filter (where ",
    is_read!(),
    ")::int8 as finished"
);

#[derive(sqlx::FromRow)]
struct DepthRow {
    measured: i64,
    past_quarter: i64,
    past_half: i64,
    past_three_quarters: i64,
    reached_end: i64,
    finished: i64,
}

impl From<DepthRow> for DepthCounts {
    fn from(row: DepthRow) -> Self {
        DepthCounts {
            measured: row.measured,
            past_quarter: row.past_quarter,
            past_half: row.past_half,
            past_three_quarters: row.past_three_quarters,
            reached_end: row.reached_end,
            finished: row.finished,
        }
    }
}

pub struct PgAnalyticsRepository {
    pool: PgPool,
}

impl PgAnalyticsRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl AnalyticsRepository for PgAnalyticsRepository {
    async fn open_view(&self, view: &OpenedView<'_>) -> Result<(), AppError> {
        sqlx::query(
            "insert into page_views \
             (view_id, path, referrer_class, referrer_host, device, visitor_hash, country) \
             values ($1, $2, $3, $4, $5, $6, $7) \
             on conflict (view_id) where view_id is not null do nothing",
        )
        .bind(view.view_id)
        .bind(view.path)
        .bind(view.referrer_class)
        .bind(view.referrer_host)
        .bind(view.device)
        .bind(view.visitor_hash)
        .bind(view.country)
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    async fn close_view(
        &self,
        view_id: Uuid,
        report: &ClosedView<'_>,
    ) -> Result<Option<String>, AppError> {
        let path = sqlx::query_scalar::<_, String>(
            "update page_views set read_ms = coalesce($2, read_ms), depth = coalesce($3, depth), \
             reread_para = coalesce($4, reread_para), reread_section = coalesce($5, reread_section) \
             where view_id = $1 returning path",
        )
        .bind(view_id)
        .bind(report.read_ms)
        .bind(report.depth.map(ReadDepth::percent))
        .bind(report.reread.map(|reread| reread.paragraph))
        .bind(report.reread.and_then(|reread| reread.section.as_deref()))
        .fetch_optional(&self.pool)
        .await?;
        Ok(path)
    }

    async fn views_per_minute(
        &self,
        since: OffsetDateTime,
    ) -> Result<Vec<(OffsetDateTime, i64)>, AppError> {
        let rows = sqlx::query_as::<_, (OffsetDateTime, i64)>(
            "select date_trunc('minute', occurred_at), count(*)::int8 from page_views \
             where occurred_at >= $1 group by 1 order by 1",
        )
        .bind(since)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn has_views(&self) -> Result<bool, AppError> {
        let any = sqlx::query_scalar::<_, bool>("select exists (select 1 from page_views)")
            .fetch_one(&self.pool)
            .await?;
        Ok(any)
    }

    async fn reader_totals(&self, filter: &ViewFilter<'_>) -> Result<ReaderTotals, AppError> {
        #[derive(sqlx::FromRow)]
        struct Row {
            visitors: i64,
            views: i64,
            #[sqlx(flatten)]
            depth: DepthRow,
        }
        let row = sqlx::query_as::<_, Row>(AssertSqlSafe(format!(
            "select count(distinct visitor_hash)::int8 as visitors, count(*)::int8 as views, \
             {DEPTH_COLUMNS} from page_views where {VIEW_FILTER}"
        )))
        .bind(filter.start)
        .bind(filter.end)
        .bind(filter.paths)
        .fetch_one(&self.pool)
        .await?;
        Ok(ReaderTotals {
            visitors: row.visitors,
            views: row.views,
            depth: row.depth.into(),
        })
    }

    async fn post_totals(&self, filter: &PostViewFilter<'_>) -> Result<PostTotals, AppError> {
        #[derive(sqlx::FromRow)]
        struct Row {
            visitors: i64,
            views: i64,
            median_read_ms: Option<f64>,
            #[sqlx(flatten)]
            depth: DepthRow,
        }
        let row = sqlx::query_as::<_, Row>(AssertSqlSafe(format!(
            "select count(distinct visitor_hash)::int8 as visitors, count(*)::int8 as views, \
             (percentile_cont(0.5) within group (order by read_ms))::float8 as median_read_ms, \
             {DEPTH_COLUMNS} from page_views where {POST_FILTER}"
        )))
        .bind(filter.path)
        .bind(filter.start)
        .bind(filter.end)
        .bind(filter.include_demo)
        .fetch_one(&self.pool)
        .await?;
        Ok(PostTotals {
            visitors: row.visitors,
            views: row.views,
            depth: row.depth.into(),
            median_read_ms: row.median_read_ms.map(|ms| ms.round() as i32),
        })
    }

    async fn post_most_reread(
        &self,
        filter: &PostViewFilter<'_>,
    ) -> Result<Option<MostReread>, AppError> {
        let row = sqlx::query_as::<_, (i16, Option<String>, i64)>(AssertSqlSafe(format!(
            "select reread_para, max(reread_section), count(*)::int8 as views from page_views \
             where {POST_FILTER} and reread_para is not null \
             group by reread_para order by views desc, reread_para limit 1"
        )))
        .bind(filter.path)
        .bind(filter.start)
        .bind(filter.end)
        .bind(filter.include_demo)
        .fetch_optional(&self.pool)
        .await?;
        Ok(row.map(|(paragraph, section, views)| MostReread {
            paragraph,
            section,
            views,
        }))
    }

    async fn post_readers_by_step(
        &self,
        filter: &PostViewFilter<'_>,
        bucket: Bucket,
    ) -> Result<Vec<(OffsetDateTime, i64)>, AppError> {
        let rows = sqlx::query_as::<_, (OffsetDateTime, i64)>(AssertSqlSafe(format!(
            "select date_trunc($5, occurred_at, 'UTC') as step, \
                    count(distinct visitor_hash)::int8 \
             from page_views where {POST_FILTER} group by step order by step"
        )))
        .bind(filter.path)
        .bind(filter.start)
        .bind(filter.end)
        .bind(filter.include_demo)
        .bind(bucket.as_sql())
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn post_referrers(&self, filter: &PostViewFilter<'_>) -> Result<PostReferrers, AppError> {
        let classes = sqlx::query_as::<_, (String, i64)>(AssertSqlSafe(format!(
            "select referrer_class, count(*)::int8 as views from page_views \
             where {POST_FILTER} group by 1 order by views desc, 1"
        )))
        .bind(filter.path)
        .bind(filter.start)
        .bind(filter.end)
        .bind(filter.include_demo)
        .fetch_all(&self.pool)
        .await?;
        let hosts = sqlx::query_as::<_, (String, i64)>(AssertSqlSafe(format!(
            "select referrer_host, count(*)::int8 as views from page_views \
             where {POST_FILTER} and referrer_host is not null \
             group by 1 order by views desc, 1 limit 12"
        )))
        .bind(filter.path)
        .bind(filter.start)
        .bind(filter.end)
        .bind(filter.include_demo)
        .fetch_all(&self.pool)
        .await?;
        Ok(PostReferrers { classes, hosts })
    }

    async fn subscribers_confirmed_between(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<i64, AppError> {
        let confirmed = sqlx::query_scalar::<_, i64>(
            "select count(*)::int8 from subscribers \
             where status = 'confirmed' and confirmed_at >= $1 and confirmed_at < $2",
        )
        .bind(start)
        .bind(end)
        .fetch_one(&self.pool)
        .await?;
        Ok(confirmed)
    }

    async fn visitors_by_step(
        &self,
        filter: &ViewFilter<'_>,
        bucket: Bucket,
    ) -> Result<Vec<VisitorStep>, AppError> {
        let rows = sqlx::query_as::<_, VisitorStep>(AssertSqlSafe(format!(
            "with v as ( \
                 select date_trunc($4, occurred_at, 'UTC') as bucket, visitor_hash, path, depth, read_ms \
                 from page_views where {VIEW_FILTER} \
             ), top as ( \
                 select distinct on (bucket) bucket, path from ( \
                     select bucket, path, count(*) as views from v group by 1, 2 \
                 ) counted order by bucket, views desc, path \
             ) \
             select v.bucket, count(distinct v.visitor_hash)::int8 as visitors, \
                    count(*)::int8 as views, count(v.depth)::int8 as measured, \
                    count(*) filter (where {IS_READ})::int8 as finished, \
                    top.path as top_path \
             from v left join top using (bucket) \
             group by v.bucket, top.path order by v.bucket"
        )))
        .bind(filter.start)
        .bind(filter.end)
        .bind(filter.paths)
        .bind(bucket.as_sql())
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn top_content(
        &self,
        filter: &ViewFilter<'_>,
        limit: i64,
    ) -> Result<Vec<ContentStat>, AppError> {
        #[derive(sqlx::FromRow)]
        struct Row {
            path: String,
            views: i64,
            #[sqlx(flatten)]
            depth: DepthRow,
        }
        let rows = sqlx::query_as::<_, Row>(AssertSqlSafe(format!(
            "select path, count(*)::int8 as views, {DEPTH_COLUMNS} \
             from page_views where {VIEW_FILTER} \
             group by path order by views desc, path limit $4"
        )))
        .bind(filter.start)
        .bind(filter.end)
        .bind(filter.paths)
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows
            .into_iter()
            .map(|row| ContentStat {
                path: row.path,
                views: row.views,
                depth: row.depth.into(),
            })
            .collect())
    }

    async fn views_by_segment(
        &self,
        filter: &ViewFilter<'_>,
        paths: &[String],
        segments: i32,
    ) -> Result<Vec<(String, i32, i64)>, AppError> {
        // width_bucket numbers the slices 1..=segments; shift to 0-based.
        let rows = sqlx::query_as::<_, (String, i32, i64)>(AssertSqlSafe(format!(
            "select path, \
                    (width_bucket(extract(epoch from occurred_at), \
                                  extract(epoch from $1::timestamptz), \
                                  extract(epoch from $2::timestamptz), $5) - 1)::int4 as segment, \
                    count(*)::int8 \
             from page_views where {VIEW_FILTER} and path = any($4) \
             group by 1, 2"
        )))
        .bind(filter.start)
        .bind(filter.end)
        .bind(filter.paths)
        .bind(paths)
        .bind(segments)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn referrers(
        &self,
        filter: &ViewFilter<'_>,
        limit: i64,
    ) -> Result<Vec<(String, bool, i64)>, AppError> {
        let rows = sqlx::query_as::<_, (String, bool, i64)>(AssertSqlSafe(format!(
            "select coalesce(referrer_host, referrer_class) as source, \
                    referrer_host is null as is_class, count(*)::int8 as views \
             from page_views where {VIEW_FILTER} \
             group by 1, 2 order by views desc, source limit $4"
        )))
        .bind(filter.start)
        .bind(filter.end)
        .bind(filter.paths)
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn reading_hours(
        &self,
        filter: &ViewFilter<'_>,
        zone: &str,
    ) -> Result<Vec<HourlyViews>, AppError> {
        // An unknown zone falls back to UTC instead of failing the whole board.
        let rows = sqlx::query_as::<_, (i32, i32, i64)>(AssertSqlSafe(format!(
            "with zone as ( \
                 select coalesce((select name from pg_timezone_names where name = $4 limit 1), 'UTC') as name \
             ) \
             select extract(isodow from occurred_at at time zone zone.name)::int4, \
                    extract(hour from occurred_at at time zone zone.name)::int4, \
                    count(*)::int8 \
             from page_views, zone where {VIEW_FILTER} group by 1, 2"
        )))
        .bind(filter.start)
        .bind(filter.end)
        .bind(filter.paths)
        .bind(zone)
        .fetch_all(&self.pool)
        .await?;
        // isodow is 1..=7 and the hour 0..=23, so the narrowing can't truncate.
        Ok(rows
            .into_iter()
            .map(|(weekday, hour, views)| HourlyViews {
                weekday: weekday as u8,
                hour: hour as u8,
                views,
            })
            .collect())
    }

    async fn views_by_path(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(String, i64)>, AppError> {
        let rows = sqlx::query_as::<_, (String, i64)>(
            "select path, count(*)::int8 from page_views \
             where occurred_at >= $1 and occurred_at < $2 group by path",
        )
        .bind(start)
        .bind(end)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn open_pages(&self, since: OffsetDateTime) -> Result<Vec<OpenPage>, AppError> {
        // A view is open from its opening report until its closing one sets read_ms.
        let rows = sqlx::query_as::<_, OpenPage>(
            "select path, count(*)::int8 as readers, \
                    (array_agg(country order by occurred_at desc))[1] as country \
             from page_views \
             where view_id is not null and read_ms is null and occurred_at >= $1 \
             group by path order by readers desc, path limit 8",
        )
        .bind(since)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn newsletter_stats(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<NewsletterStats, AppError> {
        let (confirmed, pending, confirmed_since) = sqlx::query_as::<_, (i64, i64, i64)>(
            "select count(*) filter (where status = 'confirmed')::int8, \
                        count(*) filter (where status = 'pending')::int8, \
                        count(*) filter (where status = 'confirmed' and confirmed_at >= $1)::int8 \
                 from subscribers",
        )
        .bind(start)
        .fetch_one(&self.pool)
        .await?;
        let confirmed_by_day = sqlx::query_scalar::<_, i64>(
            "select (select count(*) from subscribers \
                     where status = 'confirmed' and confirmed_at < day + interval '1 day')::int8 \
             from generate_series(date_trunc('day', $1::timestamptz), $2::timestamptz, interval '1 day') as day \
             order by day",
        )
        .bind(start)
        .bind(end)
        .fetch_all(&self.pool)
        .await?;
        let last_issue = self.last_newsletter_issue().await?;
        Ok(NewsletterStats {
            confirmed,
            pending,
            confirmed_since,
            confirmed_by_day,
            last_issue,
        })
    }

    async fn last_newsletter_issue(&self) -> Result<Option<NewsletterIssue>, AppError> {
        let issue = sqlx::query_as::<_, NewsletterIssue>(concat!(
            "select ",
            outbox::new_post_title_sql!(),
            " as title, min(created_at) as queued_at, \
                    count(*)::int8 as recipients, count(published_at)::int8 as delivered \
                 from outbox where event_type = $1 group by ",
            outbox::new_post_slug_sql!(),
            ", ",
            outbox::new_post_title_sql!(),
            " order by queued_at desc limit 1"
        ))
        .bind(outbox::NEW_POST)
        .fetch_optional(&self.pool)
        .await?;
        Ok(issue)
    }

    async fn engagement(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<(Vec<(String, i64)>, i64), AppError> {
        let reactions = sqlx::query_as::<_, (String, i64)>(
            "select kind, count(*)::int8 from reactions \
             where created_at >= $1 and created_at < $2 group by kind",
        )
        .bind(start)
        .bind(end)
        .fetch_all(&self.pool)
        .await?;
        let comments = sqlx::query_scalar::<_, i64>(
            "select count(*)::int8 from comment_tally where posted_at >= $1 and posted_at < $2",
        )
        .bind(start)
        .bind(end)
        .fetch_one(&self.pool)
        .await?;
        Ok((reactions, comments))
    }

    async fn post_reactions(
        &self,
        slug: &str,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<Vec<(String, i64)>, AppError> {
        Ok(sqlx::query_as::<_, (String, i64)>(
            "select r.kind, count(*)::int8 from reactions r \
             join documents d on d.id = r.document_id \
             where d.slug = $1 and r.created_at >= $2 and r.created_at < $3 group by r.kind",
        )
        .bind(slug)
        .bind(start)
        .bind(end)
        .fetch_all(&self.pool)
        .await?)
    }

    async fn request_steps(
        &self,
        range: ServerRange,
        end: OffsetDateTime,
    ) -> Result<Vec<RequestStep>, AppError> {
        let start = end - range.span();
        let rows = sqlx::query_as::<_, RequestStep>(
            "select floor(extract(epoch from occurred_at - $1) / $3)::int8 as step, \
                    count(*)::int8 as requests, \
                    count(*) filter (where status >= 500)::int8 as errors, \
                    percentile_cont(0.50) within group (order by latency_ms)::float8 as p50_ms, \
                    percentile_cont(0.95) within group (order by latency_ms)::float8 as p95_ms, \
                    percentile_cont(0.99) within group (order by latency_ms)::float8 as p99_ms \
             from request_logs where occurred_at >= $1 and occurred_at < $2 \
             group by 1 order by 1",
        )
        .bind(start)
        .bind(end)
        .bind(range.step().as_seconds_f64())
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn request_totals(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
    ) -> Result<RequestTotals, AppError> {
        let row = sqlx::query_as::<_, RequestTotals>(
            "select count(*)::int8 as requests, \
                    count(*) filter (where status >= 500)::int8 as errors, \
                    coalesce(avg(latency_ms), 0)::float8 as avg_ms \
             from request_logs where occurred_at >= $1 and occurred_at < $2",
        )
        .bind(start)
        .bind(end)
        .fetch_one(&self.pool)
        .await?;
        Ok(row)
    }

    async fn slowest_routes(
        &self,
        start: OffsetDateTime,
        end: OffsetDateTime,
        limit: i64,
    ) -> Result<Vec<RouteLatency>, AppError> {
        // A route hit once or twice says nothing about its tail; leave it out.
        let rows = sqlx::query_as::<_, RouteLatency>(
            "select method, path, \
                    percentile_cont(0.95) within group (order by latency_ms)::float8 as p95_ms, \
                    percentile_cont(0.99) within group (order by latency_ms)::float8 as p99_ms, \
                    count(*)::int8 as calls \
             from request_logs where occurred_at >= $1 and occurred_at < $2 \
             group by method, path having count(*) >= 3 \
             order by p95_ms desc, calls desc limit $3",
        )
        .bind(start)
        .bind(end)
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn recent_requests(&self, limit: i64) -> Result<Vec<LogRow>, AppError> {
        let rows = sqlx::query_as::<_, LogRow>(
            "select method, path, status, latency_ms from request_logs \
             order by occurred_at desc limit $1",
        )
        .bind(limit)
        .fetch_all(&self.pool)
        .await?;
        Ok(rows)
    }

    async fn database_stats(&self) -> Result<DatabaseStats, AppError> {
        let row = sqlx::query_as::<_, DatabaseStats>(
            "select pg_database_size(current_database())::int8 as size_bytes, \
                    (select count(*) from documents)::int8 as documents, \
                    (select count(*) from document_embeddings)::int8 as chunks, \
                    (select count(*) from page_views)::int8 as page_views",
        )
        .fetch_one(&self.pool)
        .await?;
        Ok(row)
    }
}
