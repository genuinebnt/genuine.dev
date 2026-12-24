//! Analytics: the public page-view beacon (writes `page_views`) and the two admin
//! payloads behind the Analytics board, Readers and Server. The beacon is
//! rate-limited and stores no IP; the admin endpoints need a signed-in owner.

use std::collections::HashMap;
use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::page_speed::SpeedReport;
use crate::app::ports::{
    AnalyticsRepository, ClosedView, ContentRepository, NewsletterIssue, OpenPage, OpenedView,
    PostViewFilter, ReaderTotals, ViewFilter, VisitorStep,
};
use crate::domain::{
    Bucket, DepthCounts, MIN_REREAD_VIEWS, ReadDepth, ReaderRange, Reread, ServerRange,
    average_by_step, best_reading_slot, is_site_path, post_path, post_topic, visible_referrers,
};
use crate::infra::analytics::{classify_device, classify_referrer, visitor_country, visitor_hash};
use crate::infra::analytics_live::{LiveEvent, LiveHub};
use crate::infra::analytics_repo::PgAnalyticsRepository;
use crate::infra::cache::SharedContentRepo;
use crate::infra::page_speed;
use crate::infra::ratelimit::{RateLimiter, client_ip};
use crate::infra::system_metrics::{HostSample, SystemMetrics};

fn analytics_repo(pool: &PgPool) -> PgAnalyticsRepository {
    PgAnalyticsRepository::new(pool.clone())
}

// ── The beacon ───────────────────────────────────────────────────────────────

/// A page view's two reports: when it opens, and when it closes.
#[derive(Deserialize)]
#[serde(tag = "event", rename_all = "snake_case")]
pub enum Beacon {
    Open {
        view_id: Uuid,
        path: String,
        #[serde(default)]
        referrer: Option<String>,
    },
    Close {
        view_id: Uuid,
        #[serde(default)]
        read_ms: Option<i32>,
        #[serde(default)]
        depth: Option<i16>,
        /// The paragraph the reader went back to most, and the heading it sits under.
        #[serde(default)]
        reread_para: Option<i16>,
        #[serde(default)]
        reread_section: Option<String>,
    },
    /// How fast the page was for the person who opened it, once they leave it.
    Speed(SpeedReport),
}

/// Records a page view. Best-effort: answers `204` even when the write fails, so
/// a failed write never surfaces to the reader.
pub async fn collect(
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    State(live): State<LiveHub>,
    owner: Result<AuthUser, ApiError>,
    headers: HeaderMap,
    Json(beacon): Json<Beacon>,
) -> StatusCode {
    let ip = client_ip(&headers);
    if limiter
        .check(&format!("beacon:{ip}"), 240, Duration::from_secs(60))
        .is_err()
    {
        return StatusCode::TOO_MANY_REQUESTS;
    }
    let repo = analytics_repo(&pool);
    let written = match beacon {
        Beacon::Open {
            view_id,
            path,
            referrer,
        } => {
            let Some(path) = normalize_path(&path) else {
                return StatusCode::NO_CONTENT;
            };
            let user_agent = headers
                .get("user-agent")
                .and_then(|value| value.to_str().ok());
            let (referrer_class, referrer_host) = classify_referrer(referrer.as_deref());
            let device = classify_device(user_agent);
            let visitor = visitor_hash(&ip, user_agent.unwrap_or_default());
            let country = visitor_country(&headers);
            let opened = repo
                .open_view(&OpenedView {
                    view_id,
                    path: &path,
                    referrer_class: &referrer_class,
                    referrer_host: referrer_host.as_deref(),
                    device: &device,
                    visitor_hash: &visitor,
                    country,
                })
                .await;
            if opened.is_ok() {
                live.emit(LiveEvent::View {
                    path,
                    country: country.map(str::to_owned),
                    referrer: referrer_host
                        .or(Some(referrer_class).filter(|class| class.as_str() != "direct")),
                });
            }
            opened
        }
        Beacon::Close {
            view_id,
            read_ms,
            depth,
            reread_para,
            reread_section,
        } => {
            // Nonsense read times (negative, or over six hours) are dropped, as is
            // any depth that isn't a whole quarter.
            let read_ms = read_ms.filter(|&ms| (0..6 * 60 * 60 * 1000).contains(&ms));
            let depth = depth.and_then(|d| ReadDepth::try_from(d).ok());
            let reread =
                reread_para.and_then(|para| Reread::parse(para, reread_section.as_deref()));
            let report = ClosedView {
                read_ms,
                depth,
                reread: reread.as_ref(),
            };
            repo.close_view(view_id, &report).await.map(|path| {
                if let (Some(path), Some(depth)) = (path, depth) {
                    live.emit(LiveEvent::Read {
                        path,
                        depth: depth.percent(),
                    });
                }
            })
        }
        Beacon::Speed(report) => {
            let visit = normalize_path(&report.path)
                .and_then(|path| report.checked(path, owner.is_ok(), &headers));
            match visit {
                Some(visit) => page_speed::record(&pool, &visit).await,
                None => Ok(()),
            }
        }
    };
    if let Err(err) = written {
        tracing::warn!(error = %err, "failed to record page view");
    }
    StatusCode::NO_CONTENT
}

/// Accept only this site's paths, because the owner's analytics link to them; strip query/fragment and cap the length.
fn normalize_path(raw: &str) -> Option<String> {
    let path = raw.split(['?', '#']).next().unwrap_or(raw).trim();
    if path.len() > 512 || !is_site_path(path) {
        return None;
    }
    let trimmed = path.trim_end_matches('/');
    Some(if trimmed.is_empty() {
        "/".to_owned()
    } else {
        trimmed.to_owned()
    })
}

// ── Readers ──────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct ReadersQuery {
    pub(crate) range: Option<String>,
    #[serde(default = "default_compare")]
    pub(crate) compare: bool,
    pub(crate) topic: Option<String>,
    /// The owner's IANA time zone, for "when people read".
    pub(crate) tz: Option<String>,
}

fn default_compare() -> bool {
    true
}

/// A figure, the same figure over the previous period, and its trend.
#[derive(Serialize)]
struct Figure<T> {
    value: T,
    previous: Option<T>,
    spark: Vec<f64>,
}

#[derive(Serialize)]
struct ReaderKpis {
    visitors: Figure<i64>,
    views: Figure<i64>,
    read_to_end: Figure<Option<u8>>,
    subscribers: Figure<i64>,
    subscribers_this_week: i64,
}

#[derive(Serialize)]
struct TopicViews {
    key: String,
    views: i64,
}

#[derive(Serialize)]
struct VisitorPoint {
    #[serde(with = "time::serde::rfc3339")]
    at: OffsetDateTime,
    visitors: i64,
    previous: Option<i64>,
    top_title: Option<String>,
}

#[derive(Serialize)]
struct ContentRow {
    title: String,
    path: String,
    topic: Option<String>,
    views: i64,
    read_to_end: Option<u8>,
    trend: Vec<i64>,
}

#[derive(Serialize)]
struct Referrer {
    label: String,
    views: i64,
}

/// Shares of the measured views that got past each point of the page.
#[derive(Serialize)]
struct DepthFunnel {
    opened: i64,
    measured: i64,
    past_intro: Option<u8>,
    halfway: Option<u8>,
    three_quarters: Option<u8>,
    end: Option<u8>,
}

#[derive(Serialize)]
struct ReadingHours {
    /// Views per weekday (Monday first) and hour, in the asked time zone.
    grid: [[i64; 24]; 7],
    /// The busiest two hours: weekday (Monday = 0) and starting hour.
    best: Option<(usize, usize)>,
}

#[derive(Serialize)]
pub(crate) struct OpenPageOut {
    pub(crate) title: String,
    pub(crate) path: String,
    pub(crate) topic: Option<String>,
    pub(crate) readers: i64,
    pub(crate) country: Option<String>,
}

/// The open pages with their titles and topics, as the Readers view and the live feed show them.
pub(crate) fn reading_now(index: &PageIndex, open: Vec<OpenPage>) -> Vec<OpenPageOut> {
    open.into_iter()
        .map(|page| OpenPageOut {
            title: index.title(&page.path),
            topic: index.topic(&page.path),
            path: page.path,
            readers: page.readers,
            country: page.country,
        })
        .collect()
}

/// The last new-post email, as Analytics and the Library's Newsletter panel show it.
#[derive(Serialize)]
pub(crate) struct IssueOut {
    title: String,
    #[serde(with = "time::serde::rfc3339")]
    queued_at: OffsetDateTime,
    recipients: i64,
    delivered: i64,
}

impl From<NewsletterIssue> for IssueOut {
    fn from(issue: NewsletterIssue) -> Self {
        IssueOut {
            title: issue.title,
            queued_at: issue.queued_at,
            recipients: issue.recipients,
            delivered: issue.delivered,
        }
    }
}

#[derive(Serialize)]
struct NewsletterOut {
    confirmed: i64,
    pending: i64,
    last_issue: Option<IssueOut>,
}

/// Reactions in a window, one count per kind (the kinds `api::content` accepts).
#[derive(Serialize, Default, Debug, PartialEq, Eq)]
struct ReactionCounts {
    like: i64,
    useful: i64,
    clear: i64,
    thought: i64,
}

impl From<Vec<(String, i64)>> for ReactionCounts {
    fn from(rows: Vec<(String, i64)>) -> Self {
        let mut counts = Self::default();
        for (kind, count) in rows {
            match kind.as_str() {
                "like" => counts.like = count,
                "useful" => counts.useful = count,
                "clear" => counts.clear = count,
                "thought" => counts.thought = count,
                _ => {}
            }
        }
        counts
    }
}

#[derive(Serialize)]
struct Engagement {
    reactions: ReactionCounts,
    comments: i64,
}

#[derive(Serialize)]
pub struct Readers {
    /// False until the first page view ever: the board shows its empty state.
    has_views: bool,
    range: String,
    compare: bool,
    topic: Option<String>,
    topics: Vec<TopicViews>,
    all_views: i64,
    kpis: ReaderKpis,
    bucket: &'static str,
    visitors: Vec<VisitorPoint>,
    top_content: Vec<ContentRow>,
    referrers: Vec<Referrer>,
    depth: DepthFunnel,
    hours: ReadingHours,
    reading_now: Vec<OpenPageOut>,
    newsletter: NewsletterOut,
    engagement: Engagement,
}

/// How long a view counts as being read without a closing report.
pub(crate) const OPEN_FOR: time::Duration = time::Duration::minutes(5);
const TOP_CONTENT: i64 = 5;
const TREND_SEGMENTS: i32 = 8;

/// What a published page is: its title and topic, by path.
pub(crate) struct PageIndex {
    pages: HashMap<String, (String, Option<String>)>,
}

impl PageIndex {
    pub(crate) async fn load(content_repo: &SharedContentRepo) -> Result<Self, ApiError> {
        let mut pages = HashMap::new();
        for doc in content_repo.list_published_posts().await?.iter() {
            pages.insert(
                post_path(&doc.slug),
                (doc.title.clone(), post_topic(&doc.metadata)),
            );
        }
        Ok(Self { pages })
    }

    pub(crate) fn title(&self, path: &str) -> String {
        if let Some((title, _)) = self.pages.get(path) {
            return title.clone();
        }
        match path {
            "/" => "Home".to_owned(),
            crate::domain::WRITING_PATH => "Articles".to_owned(),
            "/graph" => "Graph".to_owned(),
            other => other.to_owned(),
        }
    }

    pub(crate) fn topic(&self, path: &str) -> Option<String> {
        self.pages.get(path).and_then(|(_, topic)| topic.clone())
    }

    fn paths_in_topic(&self, topic: &str) -> Vec<String> {
        self.pages
            .iter()
            .filter(|(_, (_, page_topic))| page_topic.as_deref() == Some(topic))
            .map(|(path, _)| path.clone())
            .collect()
    }
}

/// The Readers view: who reads what, how far, when, and from where.
pub async fn readers(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Query(query): Query<ReadersQuery>,
) -> Result<Json<Readers>, ApiError> {
    load_readers(&pool, &content_repo, query).await.map(Json)
}

/// Everything the Readers view shows; also what "Ask your analytics" answers from.
pub(crate) async fn load_readers(
    pool: &PgPool,
    content_repo: &SharedContentRepo,
    query: ReadersQuery,
) -> Result<Readers, ApiError> {
    let range = query
        .range
        .as_deref()
        .and_then(ReaderRange::parse)
        .unwrap_or(ReaderRange::Month);
    let now = OffsetDateTime::now_utc();
    let span = range.span();
    let (start, previous_start) = (now - span, now - span - span);
    let index = PageIndex::load(content_repo).await?;
    let topic = query.topic.filter(|topic| !topic.is_empty());
    let topic_paths = topic.as_deref().map(|topic| index.paths_in_topic(topic));
    let current = ViewFilter {
        start,
        end: now,
        paths: topic_paths.as_deref(),
    };
    let previous = ViewFilter {
        start: previous_start,
        end: start,
        paths: topic_paths.as_deref(),
    };
    let zone = query.tz.unwrap_or_else(|| "UTC".to_owned());
    let repo = analytics_repo(pool);

    let previous_totals = async {
        match query.compare {
            true => Ok(Some(repo.reader_totals(&previous).await?)),
            false => Ok(None),
        }
    };
    let previous_steps = async {
        match query.compare {
            true => repo.visitors_by_step(&previous, range.bucket()).await,
            false => Ok(Vec::new()),
        }
    };
    let (
        totals,
        previous_totals,
        steps,
        previous_steps,
        top,
        referrers,
        hours,
        by_path,
        open,
        newsletter,
        (reactions, comments),
        has_views,
    ) = tokio::try_join!(
        repo.reader_totals(&current),
        previous_totals,
        repo.visitors_by_step(&current, range.bucket()),
        previous_steps,
        repo.top_content(&current, TOP_CONTENT),
        repo.referrers(&current, 6),
        repo.reading_hours(&current, &zone),
        repo.views_by_path(start, now),
        repo.open_pages(now - OPEN_FOR),
        repo.newsletter_stats(start, now),
        repo.engagement(start, now),
        repo.has_views(),
    )?;
    let top_paths: Vec<String> = top.iter().map(|row| row.path.clone()).collect();
    let segments = repo
        .views_by_segment(&current, &top_paths, TREND_SEGMENTS)
        .await?;

    let step_times = step_starts(start, now, range.bucket());
    let current_steps = align_steps(&step_times, &steps);
    let previous_times: Vec<OffsetDateTime> = step_times.iter().map(|at| *at - span).collect();
    let previous_steps = align_steps(&previous_times, &previous_steps);

    let visitors = step_times
        .iter()
        .zip(&current_steps)
        .zip(&previous_steps)
        .map(|((at, step), previous)| VisitorPoint {
            at: *at,
            visitors: step.map_or(0, |s| s.visitors),
            previous: query.compare.then(|| previous.map_or(0, |s| s.visitors)),
            top_title: step
                .and_then(|s| s.top_path.as_deref())
                .map(|path| index.title(path)),
        })
        .collect();

    let kpis = reader_kpis(
        &totals,
        previous_totals.as_ref(),
        &current_steps,
        &newsletter.confirmed_by_day,
        newsletter.confirmed,
    );
    let subscribers_this_week = newsletter.confirmed_since;

    let mut trends: HashMap<&str, Vec<i64>> = HashMap::new();
    for (path, segment, views) in &segments {
        let trend = trends
            .entry(path.as_str())
            .or_insert_with(|| vec![0; TREND_SEGMENTS as usize]);
        if let Some(slot) = usize::try_from(*segment)
            .ok()
            .and_then(|s| trend.get_mut(s))
        {
            *slot = *views;
        }
    }
    let top_content = top
        .iter()
        .map(|row| ContentRow {
            title: index.title(&row.path),
            topic: index.topic(&row.path),
            views: row.views,
            read_to_end: row.depth.read_to_end(),
            trend: trends
                .get(row.path.as_str())
                .cloned()
                .unwrap_or_else(|| vec![0; TREND_SEGMENTS as usize]),
            path: row.path.clone(),
        })
        .collect();

    let mut topic_views: HashMap<String, i64> = HashMap::new();
    for (path, views) in &by_path {
        if let Some(topic) = index.topic(path) {
            *topic_views.entry(topic).or_default() += views;
        }
    }
    let mut topics: Vec<TopicViews> = topic_views
        .into_iter()
        .map(|(key, views)| TopicViews { key, views })
        .collect();
    topics.sort_by(|a, b| b.views.cmp(&a.views).then_with(|| a.key.cmp(&b.key)));

    let mut grid = [[0i64; 24]; 7];
    for slot in hours {
        // ISO weekdays start at Monday = 1; the grid's rows start at Monday = 0.
        if let Some(row) = grid.get_mut(usize::from(slot.weekday).wrapping_sub(1))
            && let Some(cell) = row.get_mut(usize::from(slot.hour))
        {
            *cell = slot.views;
        }
    }

    Ok(Readers {
        has_views,
        range: range.key(),
        compare: query.compare,
        topic,
        topics,
        all_views: by_path.iter().map(|(_, views)| views).sum(),
        kpis: ReaderKpis {
            subscribers_this_week,
            ..kpis
        },
        bucket: range.bucket().as_sql(),
        visitors,
        top_content,
        referrers: referrers
            .into_iter()
            .map(|(source, is_class, views)| Referrer {
                label: referrer_label(&source, is_class),
                views,
            })
            .collect(),
        depth: depth_funnel(totals.views, &totals.depth),
        hours: ReadingHours {
            best: best_reading_slot(&grid),
            grid,
        },
        reading_now: reading_now(&index, open),
        newsletter: NewsletterOut {
            confirmed: newsletter.confirmed,
            pending: newsletter.pending,
            last_issue: newsletter.last_issue.map(IssueOut::from),
        },
        engagement: Engagement {
            reactions: reactions.into(),
            comments,
        },
    })
}

/// The start of every step in the window, oldest first, so a step with no views
/// still has its place on the chart.
fn step_starts(start: OffsetDateTime, end: OffsetDateTime, bucket: Bucket) -> Vec<OffsetDateTime> {
    let (first, step) = match bucket {
        Bucket::Hour => (
            start.replace_minute(0).and_then(|t| t.replace_second(0)),
            time::Duration::hours(1),
        ),
        Bucket::Day => (
            Ok(start.replace_time(time::Time::MIDNIGHT)),
            time::Duration::days(1),
        ),
    };
    let first = first
        .map(|t| t.replace_nanosecond(0).unwrap_or(t))
        .unwrap_or(start);
    std::iter::successors(Some(first), |at| Some(*at + step))
        .take_while(|at| *at < end)
        .collect()
}

fn align_steps<'a>(
    times: &[OffsetDateTime],
    steps: &'a [VisitorStep],
) -> Vec<Option<&'a VisitorStep>> {
    let by_time: HashMap<OffsetDateTime, &VisitorStep> =
        steps.iter().map(|step| (step.bucket, step)).collect();
    times.iter().map(|at| by_time.get(at).copied()).collect()
}

fn reader_kpis(
    totals: &ReaderTotals,
    previous: Option<&ReaderTotals>,
    steps: &[Option<&VisitorStep>],
    confirmed_by_day: &[i64],
    confirmed: i64,
) -> ReaderKpis {
    let spark = |pick: fn(&VisitorStep) -> f64| -> Vec<f64> {
        steps.iter().map(|step| step.map_or(0.0, pick)).collect()
    };
    ReaderKpis {
        visitors: Figure {
            value: totals.visitors,
            previous: previous.map(|p| p.visitors),
            spark: spark(|s| s.visitors as f64),
        },
        views: Figure {
            value: totals.views,
            previous: previous.map(|p| p.views),
            spark: spark(|s| s.views as f64),
        },
        read_to_end: Figure {
            value: totals.depth.read_to_end(),
            previous: previous.map(|p| p.depth.read_to_end()),
            spark: spark(|s| {
                if s.measured > 0 {
                    s.finished as f64 / s.measured as f64 * 100.0
                } else {
                    0.0
                }
            }),
        },
        subscribers: Figure {
            value: confirmed,
            previous: None,
            spark: confirmed_by_day.iter().map(|&n| n as f64).collect(),
        },
        subscribers_this_week: 0,
    }
}

fn depth_funnel(opened: i64, depth: &DepthCounts) -> DepthFunnel {
    DepthFunnel {
        opened,
        measured: depth.measured,
        past_intro: depth.share(depth.past_quarter),
        halfway: depth.share(depth.past_half),
        three_quarters: depth.share(depth.past_three_quarters),
        end: depth.share(depth.reached_end),
    }
}

/// A referrer as a person reads it: the host, or for views with no referrer at
/// all, where those come from.
fn referrer_label(source: &str, is_class: bool) -> String {
    match (is_class, source) {
        (true, "direct") => "Direct · RSS readers".to_owned(),
        _ => source.to_owned(),
    }
}

// ── One post ─────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct PostPerformanceQuery {
    range: Option<String>,
    /// Demo rows are left out unless asked for.
    #[serde(default)]
    include_demo: bool,
}

#[derive(Serialize)]
struct ReaderStep {
    #[serde(with = "time::serde::rfc3339")]
    at: OffsetDateTime,
    readers: i64,
}

#[derive(Serialize)]
struct DepthStep {
    /// The deepest quarter reached: 0, 25, 50, 75 or 100.
    percent: u8,
    views: i64,
}

#[derive(Serialize)]
struct ReadTime {
    median_seconds: Option<i64>,
    estimate_seconds: i64,
}

/// One post's performance: the drilldown behind a row of the Readers view's top content.
#[derive(Serialize)]
pub struct PostPerformance {
    slug: String,
    title: String,
    path: String,
    topic: Option<String>,
    range: String,
    include_demo: bool,
    views: i64,
    readers: i64,
    /// Share of measured views that reached the end; `None` with nothing measured.
    read_through: Option<u8>,
    measured: i64,
    depth: Vec<DepthStep>,
    read_time: ReadTime,
    bucket: &'static str,
    readers_over_time: Vec<ReaderStep>,
    referrer_classes: Vec<Referrer>,
    referrer_hosts: Vec<Referrer>,
    /// Referrers under the privacy floor are left out of both lists.
    min_referrer_visits: i64,
    /// Subscribers confirmed in the 24 hours after publishing; `None` before it is live.
    subscribers_first_day: Option<i64>,
    reactions: ReactionCounts,
    /// The paragraph several readers went back to; `None` until enough of them did.
    most_reread: Option<MostRereadOut>,
}

#[derive(Serialize)]
struct MostRereadOut {
    paragraph: i16,
    section: Option<String>,
    views: i64,
}

/// The seconds a post's reading estimate covers.
fn estimate_seconds(reading_min: i32) -> i64 {
    i64::from(reading_min.max(1)) * 60
}

/// A post's performance over a window: readers, read-through, depth, time on page,
/// sources and the daily trend. Visitors stay daily salted hashes, so nothing here
/// follows one reader across days.
pub async fn post_performance(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
    Query(query): Query<PostPerformanceQuery>,
) -> Result<Json<PostPerformance>, ApiError> {
    let post = content_repo
        .get_by_slug(&crate::api::error::parse_slug_or_404(&slug)?)
        .await?
        .filter(|doc| doc.kind == crate::domain::Kind::Post)
        .ok_or(ApiError::NotFound)?;
    let range = query
        .range
        .as_deref()
        .and_then(ReaderRange::parse)
        .unwrap_or(ReaderRange::Month);
    let now = OffsetDateTime::now_utc();
    let start = now - range.span();
    let path = post_path(&post.slug);
    let filter = PostViewFilter {
        path: &path,
        start,
        end: now,
        include_demo: query.include_demo,
    };
    let repo = analytics_repo(&pool);
    let first_day = post
        .published_at()
        .filter(|published| *published < now)
        .map(|published| (published, published + time::Duration::hours(24)));
    let (totals, most_reread, steps, referrers, subscribers_first_day, reactions) = tokio::try_join!(
        repo.post_totals(&filter),
        repo.post_most_reread(&filter),
        repo.post_readers_by_step(&filter, range.bucket()),
        repo.post_referrers(&filter),
        async {
            match first_day {
                Some((from, until)) => repo
                    .subscribers_confirmed_between(from, until)
                    .await
                    .map(Some),
                None => Ok(None),
            }
        },
        repo.post_reactions(&post.slug, start, now),
    )?;

    let readers_by_start: HashMap<OffsetDateTime, i64> = steps.into_iter().collect();
    let readers_over_time = step_starts(start, now, range.bucket())
        .into_iter()
        .map(|at| ReaderStep {
            at,
            readers: readers_by_start.get(&at).copied().unwrap_or(0),
        })
        .collect();
    let referrer_rows = |rows| {
        visible_referrers(rows)
            .into_iter()
            .map(|(label, views)| Referrer {
                label: referrer_label(&label, false),
                views,
            })
            .collect()
    };
    Ok(Json(PostPerformance {
        title: post.title,
        topic: post_topic(&post.metadata),
        slug: post.slug,
        path,
        range: range.key(),
        include_demo: query.include_demo,
        views: totals.views,
        readers: totals.visitors,
        read_through: totals.depth.read_to_end(),
        measured: totals.depth.measured,
        depth: [0u8, 25, 50, 75, 100]
            .into_iter()
            .zip(totals.depth.distribution())
            .map(|(percent, views)| DepthStep { percent, views })
            .collect(),
        read_time: ReadTime {
            median_seconds: totals.median_read_ms.map(|ms| i64::from(ms) / 1000),
            estimate_seconds: estimate_seconds(post.reading_min),
        },
        bucket: range.bucket().as_sql(),
        readers_over_time,
        referrer_classes: referrer_rows(referrers.classes),
        referrer_hosts: referrer_rows(referrers.hosts),
        min_referrer_visits: crate::domain::MIN_REFERRER_VISITS,
        subscribers_first_day,
        reactions: reactions.into(),
        most_reread: most_reread
            .filter(|found| found.views >= MIN_REREAD_VIEWS)
            .map(|found| MostRereadOut {
                paragraph: found.paragraph,
                section: found.section,
                views: found.views,
            }),
    }))
}

// ── Server ───────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
pub struct ServerQuery {
    range: Option<String>,
}

#[derive(Serialize)]
struct HostOut {
    name: Option<String>,
    os: Option<String>,
    kernel: Option<String>,
    cpus: usize,
    build: Option<String>,
    #[serde(with = "time::serde::rfc3339")]
    started_at: OffsetDateTime,
}

#[derive(Serialize)]
struct HealthOut {
    database: bool,
    connections: u32,
    max_connections: u32,
    mailer: bool,
}

#[derive(Serialize)]
struct ProcessOut {
    cpu_pct: f32,
    mem_bytes: u64,
    threads: Option<usize>,
    open_files: Option<usize>,
}

#[derive(Serialize)]
struct NowOut {
    cpu_pct: f32,
    mem_used_bytes: u64,
    mem_total_bytes: u64,
    swap_used_bytes: u64,
    swap_total_bytes: u64,
    load: Option<[f64; 3]>,
    disk_used_bytes: u64,
    disk_total_bytes: u64,
    data_disk: Option<DiskOut>,
    host_uptime_secs: Option<u64>,
}

#[derive(Serialize)]
struct DiskOut {
    used_bytes: u64,
    total_bytes: u64,
}

#[derive(Serialize)]
struct HostSeries {
    cpu_pct: Vec<Option<f64>>,
    load: Vec<Option<f64>>,
    mem_pct: Vec<Option<f64>>,
    swap_pct: Vec<Option<f64>>,
}

#[derive(Serialize, Default, Clone, Copy)]
struct RequestPoint {
    requests: i64,
    errors: i64,
    p50_ms: Option<f64>,
    p95_ms: Option<f64>,
    p99_ms: Option<f64>,
}

#[derive(Serialize)]
struct RequestsOut {
    steps: Vec<RequestPoint>,
    total: i64,
    errors: i64,
    avg_ms: f64,
    last_day: i64,
}

#[derive(Serialize)]
struct RouteOut {
    method: String,
    path: String,
    p95_ms: f64,
    p99_ms: f64,
    calls: i64,
}

#[derive(Serialize)]
struct DatabaseOut {
    size_bytes: i64,
    documents: i64,
    chunks: i64,
    page_views: i64,
}

#[derive(Serialize)]
struct LogOut {
    status: i16,
    method: String,
    path: String,
    latency_ms: i32,
}

#[derive(Serialize)]
pub struct Server {
    range: &'static str,
    host: Option<HostOut>,
    health: HealthOut,
    now: Option<NowOut>,
    series: HostSeries,
    requests: RequestsOut,
    routes: Vec<RouteOut>,
    database: Option<DatabaseOut>,
    process: Option<ProcessOut>,
    log: Vec<LogOut>,
}

/// The Server view: the host, the API's process, the database and the API's traffic.
pub async fn server(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(metrics): State<SystemMetrics>,
    Query(query): Query<ServerQuery>,
) -> Result<Json<Server>, ApiError> {
    let range = query
        .range
        .as_deref()
        .and_then(ServerRange::parse)
        .unwrap_or(ServerRange::Hour);
    let now = OffsetDateTime::now_utc();
    let start = now - range.span();
    let repo = analytics_repo(&pool);
    let (steps, totals, last_day, routes, log, database, host, current, history) = tokio::join!(
        repo.request_steps(range, now),
        repo.request_totals(start, now),
        repo.request_totals(now - time::Duration::days(1), now),
        repo.slowest_routes(start, now, 5),
        repo.recent_requests(10),
        repo.database_stats(),
        metrics.host(),
        metrics.current(),
        metrics.history_since(start),
    );
    let (steps, totals, last_day, routes, log) = (steps?, totals?, last_day?, routes?, log?);
    let database = database
        .inspect_err(|err| tracing::warn!("database stats unavailable: {err}"))
        .ok();

    let mut points = vec![RequestPoint::default(); ServerRange::POINTS as usize];
    for step in steps {
        if let Some(point) = usize::try_from(step.step)
            .ok()
            .and_then(|i| points.get_mut(i))
        {
            *point = RequestPoint {
                requests: step.requests,
                errors: step.errors,
                p50_ms: Some(step.p50_ms),
                p95_ms: Some(step.p95_ms),
                p99_ms: Some(step.p99_ms),
            };
        }
    }

    Ok(Json(Server {
        range: range.key(),
        host: host.map(|host| HostOut {
            name: host.host_name,
            os: host.os,
            kernel: host.kernel,
            cpus: host.cpus,
            build: crate::config::build_sha().map(|sha| sha.chars().take(7).collect()),
            started_at: metrics.started_at(),
        }),
        health: HealthOut {
            database: database.is_some(),
            connections: pool.size(),
            max_connections: pool.options().get_max_connections(),
            mailer: std::env::var("SMTP_HOST").is_ok_and(|host| !host.is_empty()),
        },
        now: current.map(|now| NowOut {
            cpu_pct: now.cpu_pct,
            mem_used_bytes: now.mem_used_bytes,
            mem_total_bytes: now.mem_total_bytes,
            swap_used_bytes: now.swap_used_bytes,
            swap_total_bytes: now.swap_total_bytes,
            load: now.load,
            disk_used_bytes: now.disk_used_bytes,
            disk_total_bytes: now.disk_total_bytes,
            data_disk: now.data_disk.map(|disk| DiskOut {
                used_bytes: disk.used_bytes,
                total_bytes: disk.total_bytes,
            }),
            host_uptime_secs: now.uptime_secs,
        }),
        series: host_series(&history, start, range),
        requests: RequestsOut {
            steps: points,
            total: totals.requests,
            errors: totals.errors,
            avg_ms: totals.avg_ms,
            last_day: last_day.requests,
        },
        routes: routes
            .into_iter()
            .map(|route| RouteOut {
                method: route.method,
                path: route.path,
                p95_ms: route.p95_ms,
                p99_ms: route.p99_ms,
                calls: route.calls,
            })
            .collect(),
        database: database.map(|db| DatabaseOut {
            size_bytes: db.size_bytes,
            documents: db.documents,
            chunks: db.chunks,
            page_views: db.page_views,
        }),
        process: current
            .and_then(|now| now.process)
            .map(|process| ProcessOut {
                cpu_pct: process.cpu_pct,
                mem_bytes: process.mem_bytes,
                threads: process.threads,
                open_files: process.open_files,
            }),
        log: log
            .into_iter()
            .map(|row| LogOut {
                status: row.status,
                method: row.method,
                path: row.path,
                latency_ms: row.latency_ms,
            })
            .collect(),
    }))
}

fn host_series(history: &[HostSample], start: OffsetDateTime, range: ServerRange) -> HostSeries {
    let series = |value: &dyn Fn(&HostSample) -> Option<f64>| {
        let readings: Vec<(OffsetDateTime, f64)> = history
            .iter()
            .filter_map(|sample| value(sample).map(|v| (sample.at, v)))
            .collect();
        average_by_step(&readings, start, range.step(), ServerRange::POINTS as usize)
    };
    let percent = |used: u64, total: u64| (total > 0).then_some(used as f64 / total as f64 * 100.0);
    HostSeries {
        cpu_pct: series(&|s| Some(f64::from(s.cpu_pct))),
        load: series(&|s| s.load.map(|load| load[0])),
        mem_pct: series(&|s| percent(s.mem_used_bytes, s.mem_total_bytes)),
        swap_pct: series(&|s| percent(s.swap_used_bytes, s.swap_total_bytes)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use time::macros::datetime;

    #[test]
    fn a_page_view_names_a_page_of_this_site_or_nothing() {
        assert_eq!(
            normalize_path("/writing/queues/?utm=x").as_deref(),
            Some("/writing/queues")
        );
        assert_eq!(normalize_path("/").as_deref(), Some("/"));
        assert_eq!(normalize_path("//evil.example/admin"), None);
        assert_eq!(normalize_path("https://evil.example/"), None);
    }

    #[test]
    fn reaction_rows_fill_their_kind_and_ignore_unknown_ones() {
        let counts = ReactionCounts::from(vec![
            ("like".to_owned(), 4),
            ("clear".to_owned(), 2),
            ("retired".to_owned(), 9),
        ]);
        assert_eq!(
            counts,
            ReactionCounts {
                like: 4,
                useful: 0,
                clear: 2,
                thought: 0
            }
        );
    }

    #[test]
    fn daily_steps_start_at_midnight_and_cover_the_window() {
        let steps = step_starts(
            datetime!(2026-10-01 15:20 UTC),
            datetime!(2026-10-04 09:00 UTC),
            Bucket::Day,
        );
        assert_eq!(steps.first(), Some(&datetime!(2026-10-01 00:00 UTC)));
        assert_eq!(steps.len(), 4);
    }

    #[test]
    fn hourly_steps_start_on_the_hour() {
        let steps = step_starts(
            datetime!(2026-10-01 15:20:31.5 UTC),
            datetime!(2026-10-01 18:00 UTC),
            Bucket::Hour,
        );
        assert_eq!(
            steps,
            vec![
                datetime!(2026-10-01 15:00 UTC),
                datetime!(2026-10-01 16:00 UTC),
                datetime!(2026-10-01 17:00 UTC),
            ]
        );
    }

    #[test]
    fn views_without_a_referrer_are_direct_or_feed_readers() {
        assert_eq!(referrer_label("direct", true), "Direct · RSS readers");
        assert_eq!(referrer_label("google", true), "google");
        assert_eq!(
            referrer_label("news.ycombinator.com", false),
            "news.ycombinator.com"
        );
    }
}
