//! Settings → Publish: the public GitHub mirror's settings, manual sync, preview and history,
//! plus the public links a post page shows.

use axum::Json;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use serde::Serialize;
use sqlx::PgPool;

use crate::api::auth::AuthUser;
use crate::api::{ApiError, parse_slug_or_404};
use crate::app::github_mirror::SyncOutcome;
use crate::app::ports::ContentRepository;
use crate::infra::cache::SharedContentRepo;
use crate::infra::github_publish::{
    self, GithubPublisher, PostLinks, PreviewEntry, PublishSettingsUpdate, PublishSettingsView,
    RepoCheck, SyncRun,
};

const HISTORY_SHOWN: i64 = 20;

pub async fn get_settings(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<PublishSettingsView>, ApiError> {
    Ok(Json((&github_publish::load_settings(&pool).await?).into()))
}

pub async fn put_settings(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(publisher): State<GithubPublisher>,
    Json(update): Json<PublishSettingsUpdate>,
) -> Result<StatusCode, ApiError> {
    let settings = github_publish::load_settings(&pool).await?.apply(update)?;
    github_publish::save_settings(&pool, &settings).await?;
    // A changed repository or mode needs the mirror rebuilt, not just future edits.
    publisher.request_sync();
    Ok(StatusCode::NO_CONTENT)
}

pub async fn test_connection(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<RepoCheck>, ApiError> {
    let settings = github_publish::load_settings(&pool).await?;
    Ok(Json(github_publish::check_repository(&settings).await?))
}

#[derive(Serialize)]
pub struct SyncResult {
    committed: bool,
    commit_url: Option<String>,
    files_changed: usize,
}

pub async fn sync_now(
    _user: AuthUser,
    State(publisher): State<GithubPublisher>,
) -> Result<Json<SyncResult>, ApiError> {
    Ok(Json(match publisher.run("manual").await? {
        SyncOutcome::Unchanged => SyncResult {
            committed: false,
            commit_url: None,
            files_changed: 0,
        },
        SyncOutcome::Committed {
            commit,
            files_changed,
        } => SyncResult {
            committed: true,
            commit_url: Some(commit.url),
            files_changed,
        },
    }))
}

pub async fn preview(
    _user: AuthUser,
    State(publisher): State<GithubPublisher>,
) -> Result<Json<Vec<PreviewEntry>>, ApiError> {
    Ok(Json(github_publish::preview(&publisher).await?))
}

pub async fn history(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<SyncRun>>, ApiError> {
    Ok(Json(
        github_publish::recent_runs(&pool, HISTORY_SHOWN).await?,
    ))
}

/// Public: where a published post lives on GitHub, or `null` when the mirror is off or does not
/// carry the post.
pub async fn post_links(
    State(pool): State<PgPool>,
    State(content_repo): State<SharedContentRepo>,
    Path(slug): Path<String>,
) -> Result<Json<Option<PostLinks>>, ApiError> {
    let slug = parse_slug_or_404(&slug)?;
    let Some(post) = content_repo.get_published_by_slug(&slug).await? else {
        return Err(ApiError::NotFound);
    };
    Ok(Json(github_publish::post_links(&pool, &post).await?))
}
