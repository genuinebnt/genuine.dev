//! Analytics → Server → Background jobs: what runs on its own, how it went, and Run now.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use time::OffsetDateTime;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::api::state::AppState;
use crate::api::{agent_workflows, drafting, pins};
use crate::infra::ai::model_check;
use crate::infra::ai::saved_pages::SavedPages;
use crate::infra::drafting::store as drafting_store;
use crate::infra::drafting::worker::JOB_KEY as DRAFTING;
use crate::infra::jobs::{DAY, HOUR, JobRow, JobSpec};
use crate::infra::{
    agent, content_backup, digest, github_publish, health, insights, outbox, restore_drill,
    scheduler, trash,
};

/// Starts every job. The order is the page's order, after the ones that failed.
pub async fn start(state: &AppState) {
    let jobs = &state.jobs;
    let every = |key, title, seconds| JobSpec {
        key,
        title,
        every: Duration::from_secs(seconds),
        first_after: Duration::ZERO,
        by_hand: false,
    };

    let of = state.clone();
    jobs.spawn(every("publish", "Publish scheduled posts", 30), move || {
        let state = of.clone();
        async move {
            scheduler::publish_due(&state.pool, &state.content_repo, &state.notifications).await
        }
    });
    let of = state.clone();
    jobs.spawn(every("email", "Send queued email", 10), move || {
        let state = of.clone();
        async move { outbox::send_queued(&state.pool, &state.notifications).await }
    });
    let of = state.clone();
    let links = JobSpec {
        key: "links",
        title: "Check outside links",
        every: 6 * HOUR,
        first_after: Duration::from_secs(60),
        by_hand: true,
    };
    jobs.spawn(links, move || {
        let state = of.clone();
        async move { health::check_once(&state.pool, &state.link_checker, &state.notifications).await }
    });
    let of = state.clone();
    let suggestions = JobSpec {
        key: insights::JOB_KEY,
        title: "Look for suggestions",
        every: HOUR,
        first_after: Duration::from_secs(90),
        by_hand: true,
    };
    jobs.spawn(suggestions, move || {
        let state = of.clone();
        async move {
            insights::run::look_again(
                &state.pool,
                &state.content_repo,
                &state.system_metrics,
                &state.notifications,
            )
            .await
        }
    });
    let of = state.clone();
    let models = JobSpec {
        key: "models",
        title: "Check that the chosen models are still offered",
        every: DAY,
        // Before the first look for suggestions, which reads what this finds.
        first_after: Duration::from_secs(45),
        by_hand: true,
    };
    jobs.spawn(models, move || {
        let state = of.clone();
        async move { model_check::run(&state.pool).await }
    });
    let of = state.clone();
    jobs.spawn(every("pins", "Refresh pinned answers", 60), move || {
        let state = of.clone();
        async move { pins::refresh_due(&state.pool, OffsetDateTime::now_utc()).await }
    });
    agent_workflows::close_interrupted(&state.pool).await;
    let of = state.clone();
    jobs.spawn(
        every("routines", "Start assistant routines", 15),
        move || {
            let state = of.clone();
            async move { agent_workflows::tick(&state).await }
        },
    );
    let saved_pages = Arc::new(SavedPages::new(
        state.pool.clone(),
        state.notifications.clone(),
    ));
    jobs.spawn(
        every("index", "Index saved pages for search by meaning", 60),
        move || {
            let saved_pages = saved_pages.clone();
            async move { saved_pages.run_due().await }
        },
    );
    if let Err(error) = drafting_store::release_interrupted(&state.pool).await {
        tracing::warn!(%error, "sections a restart interrupted are still marked as being written");
    }
    let of = state.clone();
    jobs.spawn(every(DRAFTING, "Write planned drafts", 30), move || {
        let worker = drafting::worker(&of);
        async move { worker.run_due().await }
    });
    let of = state.clone();
    let daily = |key, title, first_after| JobSpec {
        key,
        title,
        every: DAY,
        first_after: Duration::from_secs(first_after),
        by_hand: false,
    };
    jobs.spawn(daily("trash", "Empty old Trash", 60), move || {
        let state = of.clone();
        async move { trash::empty_old(&state.pool).await }
    });
    let of = state.clone();
    jobs.spawn(
        daily("assistant_logs", "Clear old assistant logs", 120),
        move || {
            let state = of.clone();
            async move { agent::retention::clear_old(&state.pool, &state.stores).await }
        },
    );
}

/// `GET /api/admin/jobs`: the ones that failed first.
pub async fn list(
    _user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Vec<JobRow>>, ApiError> {
    let now = OffsetDateTime::now_utc();
    let mut rows: Vec<JobRow> = state.jobs.list().into_iter().map(JobRow::from).collect();
    rows.extend(digest::as_job(&state.pool, now).await?);
    rows.extend(content_backup::as_job(&state.pool, now).await?);
    rows.extend(state.github_publisher.as_job().await?);
    rows.push(restore_drill::as_job(&state.pool, now).await?);
    rows.sort_by_key(|row| row.error.is_none());
    Ok(Json(rows))
}

/// `POST /api/admin/jobs/{key}/run`: starts a job at once and answers before it ends; the list says how it went.
pub async fn run_now(
    _user: AuthUser,
    State(state): State<AppState>,
    Path(key): Path<String>,
) -> Result<StatusCode, ApiError> {
    match key.as_str() {
        content_backup::JOB_KEY => {
            tokio::spawn(async move {
                if let Err(error) =
                    content_backup::run(&state.pool, content_backup::Trigger::Manual).await
                {
                    tracing::warn!(%error, "a backup asked for by hand did not start");
                }
            });
        }
        // The publisher notes how it went in its own history.
        github_publish::JOB_KEY => {
            tokio::spawn(async move { state.github_publisher.run("manual").await });
        }
        _ if state.jobs.run_now(&key) => {}
        _ => return Err(ApiError::NotFound),
    }
    Ok(StatusCode::ACCEPTED)
}
