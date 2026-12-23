//! The Library and Calendar boards' own endpoints: lifecycle changes, views
//! per document and the suggested publishing slots. Admin-only.

use std::collections::HashMap;

use axum::Json;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::{Duration, OffsetDateTime};

use crate::api::admin::spawn_publish_notification;
use crate::api::auth::AuthUser;
use crate::api::discussions::SharedComments;
use crate::api::journal_note::{JournalNote, Noted};
use crate::api::{ApiError, parse_slug_or_404};
use crate::app::document_use_cases::{ChangeLifecycle, SetDueDate, SetSocialCard, set_drawn_cover};
use crate::app::ports::{AnalyticsRepository, ContentRepository, ContentStat, ViewFilter};
use crate::domain::{DrawnCover, RepoName, SocialCard, Status, best_slots, public_path};
use crate::infra::analytics_repo::PgAnalyticsRepository;
use crate::infra::cache::SharedContentRepo;
use crate::infra::github_app::load_app;
use crate::infra::github_discussions::{GithubDiscussions, RecentDiscussion};

#[derive(Deserialize)]
pub struct LifecycleReq {
    status: String,
    #[serde(default, with = "time::serde::rfc3339::option")]
    scheduled_at: Option<OffsetDateTime>,
    /// Set when an Undo puts a published document back: the date it was live since. Without it, `published` is a new
    /// publication, dated now and mailed to subscribers.
    #[serde(default, with = "time::serde::rfc3339::option")]
    published_at: Option<OffsetDateTime>,
    /// The owner's answer to "email readers?" for this publish only; the post's own switch still has the last word on
    /// a yes.
    #[serde(default = "yes")]
    email: bool,
}

fn yes() -> bool {
    true
}

/// Publish, schedule, reschedule or move back to draft, leaving the content as it is.
pub async fn change_lifecycle(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    Json(Noted {
        body: req,
        journal: note,
    }): Json<Noted<LifecycleReq>>,
) -> Result<StatusCode, ApiError> {
    let slug = parse_slug_or_404(&slug)?;
    let (note, _) = JournalNote::resolve(note, &headers)?;
    let requested = Status::parse(&req.status)
        .ok_or_else(|| ApiError::BadRequest(format!("unknown status {:?}", req.status)))?;
    let now = OffsetDateTime::now_utc();
    let change = ChangeLifecycle::new(content_repo.as_ref()).noting(note);
    let saved = match (requested, req.published_at) {
        (Status::Published, Some(since)) => change.back_to_published(&slug, since, now).await?,
        (_, Some(_)) => {
            return Err(ApiError::BadRequest(
                "a publish date is only for going back to published".to_owned(),
            ));
        }
        (_, None) => {
            change
                .execute(&slug, requested, req.scheduled_at, now)
                .await?
        }
    }
    .ok_or(ApiError::NotFound)?;
    if saved.went_live && req.email && saved.doc.emails_subscribers() {
        spawn_publish_notification(&pool, &saved.doc.slug);
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Serialize)]
pub struct DocumentViews {
    slug: String,
    views: i64,
    views_30d: i64,
    /// Share of measured views that scrolled to the end, in whole percent;
    /// `None` until a view of it has reported its depth.
    read_to_end: Option<u8>,
}

#[derive(Serialize)]
pub struct ViewsOut {
    documents: Vec<DocumentViews>,
    /// Every page view in the last 30 days and the 30 before, for the trend.
    views_30d: i64,
    views_previous_30d: i64,
}

/// Views per document, all time and over the last 30 days, and how many read
/// to the end. Views are stored by path, so each document is matched on the
/// path it's served at.
pub async fn views(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
) -> Result<Json<ViewsOut>, ApiError> {
    let repo = PgAnalyticsRepository::new(pool);
    let now = OffsetDateTime::now_utc();
    let month_ago = now - Duration::days(30);
    let (last_30d, previous_30d, docs) = tokio::try_join!(
        repo.views_by_path(month_ago, now),
        repo.views_by_path(month_ago - Duration::days(30), month_ago),
        content_repo.list_all(),
    )?;
    let views_30d: i64 = last_30d.iter().map(|(_, n)| n).sum();
    let last_30d: HashMap<String, i64> = last_30d.into_iter().collect();

    let served: Vec<(String, String)> = docs
        .into_iter()
        .filter_map(|doc| Some((public_path(doc.kind, &doc.slug, &doc.metadata)?, doc.slug)))
        .collect();
    let paths: Vec<String> = served.iter().map(|(path, _)| path.clone()).collect();
    let all_time = repo
        .top_content(
            &ViewFilter {
                start: OffsetDateTime::UNIX_EPOCH,
                end: now,
                paths: Some(&paths),
            },
            paths.len() as i64,
        )
        .await?;
    let all_time: HashMap<String, ContentStat> = all_time
        .into_iter()
        .map(|stat| (stat.path.clone(), stat))
        .collect();

    let documents = served
        .into_iter()
        .map(|(path, slug)| {
            let stat = all_time.get(&path);
            DocumentViews {
                views: stat.map_or(0, |s| s.views),
                views_30d: last_30d.get(&path).copied().unwrap_or(0),
                read_to_end: stat.and_then(|s| s.depth.read_to_end()),
                slug,
            }
        })
        .collect();
    Ok(Json(ViewsOut {
        documents,
        views_30d,
        views_previous_30d: previous_30d.iter().map(|(_, n)| n).sum(),
    }))
}

#[derive(Serialize)]
pub struct SlotOut {
    /// ISO weekday, 1 = Monday, and hour, both UTC.
    weekday: u8,
    hour: u8,
    lift_percent: i64,
}

/// The two busiest reading hours of the last 90 days, empty until there's
/// enough traffic to rank them.
pub async fn best_publishing_slots(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<SlotOut>>, ApiError> {
    let now = OffsetDateTime::now_utc();
    let window = ViewFilter {
        start: now - Duration::days(90),
        end: now,
        paths: None,
    };
    let histogram = PgAnalyticsRepository::new(pool)
        .reading_hours(&window, "UTC")
        .await?;
    Ok(Json(
        best_slots(&histogram, 2)
            .into_iter()
            .map(|slot| SlotOut {
                weekday: slot.weekday,
                hour: slot.hour,
                lift_percent: slot.lift_percent,
            })
            .collect(),
    ))
}

/// The Author tools Social card: sets a post's share-image layout and wording.
pub async fn set_social_card(
    _user: AuthUser,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    Json(Noted {
        body: card,
        journal: note,
    }): Json<Noted<SocialCard>>,
) -> Result<Json<SocialCard>, ApiError> {
    let slug = parse_slug_or_404(&slug)?;
    let (note, _) = JournalNote::resolve(note, &headers)?;
    SetSocialCard::new(content_repo.as_ref())
        .noting(note)
        .execute(&slug, card, OffsetDateTime::now_utc())
        .await?
        .map(Json)
        .ok_or(ApiError::NotFound)
}

/// What the Calendar sends to set or clear a draft's due date.
#[derive(Deserialize)]
pub struct DueDateBody {
    /// `YYYY-MM-DD`, or `null` to clear it.
    due: Option<String>,
}

/// The Calendar's due date: when a draft should be ready, kept in the document's metadata.
pub async fn set_due_date(
    _user: AuthUser,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
    headers: HeaderMap,
    Json(Noted {
        body,
        journal: note,
    }): Json<Noted<DueDateBody>>,
) -> Result<StatusCode, ApiError> {
    let slug = parse_slug_or_404(&slug)?;
    let (note, _) = JournalNote::resolve(note, &headers)?;
    SetDueDate::new(content_repo.as_ref())
        .noting(note)
        .execute(&slug, body.due.as_deref(), OffsetDateTime::now_utc())
        .await?
        .map(|()| StatusCode::NO_CONTENT)
        .ok_or(ApiError::NotFound)
}

/// What the assistant's cover card sends when the owner picks a drawing, or takes the pick back.
#[derive(Deserialize)]
pub struct DrawnCoverBody {
    /// `null` leaves the choice to the site.
    cover: Option<DrawnCover>,
}

/// The drawing of a post's cover, kept in the document's metadata. The rest of the post is not touched, so it is safe on one
/// that is live.
pub async fn set_cover(
    _user: AuthUser,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
    Json(DrawnCoverBody { cover }): Json<DrawnCoverBody>,
) -> Result<StatusCode, ApiError> {
    let slug = parse_slug_or_404(&slug)?;
    set_drawn_cover(
        content_repo.as_ref(),
        &slug,
        cover,
        OffsetDateTime::now_utc(),
    )
    .await?
    .map(|()| StatusCode::NO_CONTENT)
    .ok_or(ApiError::NotFound)
}

/// The Discussions panel's data: `configured` is false until comments are set up in Settings → Site.
#[derive(Serialize)]
pub struct DiscussionsOut {
    configured: bool,
    repo: Option<String>,
    discussions: Vec<RecentDiscussion>,
}

/// Recent discussions of the comments repository.
pub async fn discussions(
    _user: AuthUser,
    State(comments): State<SharedComments>,
    State(settings): State<crate::infra::cache::SharedSiteSettingsRepo>,
) -> Result<Json<DiscussionsOut>, ApiError> {
    let repo = crate::api::profile::load(&settings).await?.discussions_repo;
    let app = load_app(settings.as_ref()).await?.credentials()?;
    let (Some(name), Some(app)) = (repo.clone(), app) else {
        return Ok(Json(DiscussionsOut {
            configured: false,
            repo,
            discussions: Vec::new(),
        }));
    };
    let parsed = RepoName::parse(&name).map_err(crate::error::AppError::from)?;
    let host = GithubDiscussions {
        github: &comments.github,
        app: &app,
    };
    Ok(Json(DiscussionsOut {
        configured: true,
        discussions: host.recent(&parsed).await?,
        repo,
    }))
}
