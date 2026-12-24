//! The site notice bar (Settings → Site notice, board 27, M214): what readers are told, and the
//! guard that holds the owner's admin writes while a deploy runs.

use axum::Json;
use axum::extract::{Request, State};
use axum::http::Method;
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use time::OffsetDateTime;

use crate::api::ApiError;
use crate::api::site_blob;
use crate::api::state::AppState;
use crate::domain::site_notice::{PublicNotice, SiteNotice};
use crate::infra::cache::SharedSiteSettingsRepo;

/// `GET /api/site-notice`: the notice readers see now, or `null`. The owner's switches and the
/// raw end date logic stay on the server; a notice past its end date is simply not sent.
pub async fn current(
    State(settings): State<SharedSiteSettingsRepo>,
) -> Result<Json<Option<PublicNotice>>, ApiError> {
    let notice = site_blob::load::<SiteNotice>(&settings).await?;
    Ok(Json(notice.showing_at(OffsetDateTime::now_utc())))
}

/// Admin routes that must keep working during a deploy: starting and watching it, and this
/// switch itself, so read-only mode can always be turned off.
const DEPLOY_PREFIX: &str = "/api/admin/deploy";
const NOTICE_PATH: &str = "/api/admin/site-notice";
/// Nor may a deploy keep the owner from opening a closed site.
const MAINTENANCE_PATH: &str = "/api/admin/maintenance";

fn is_admin_write(method: &Method, path: &str) -> bool {
    !matches!(*method, Method::GET | Method::HEAD | Method::OPTIONS)
        && path.starts_with("/api/admin/")
        && !path.starts_with(DEPLOY_PREFIX)
        && path != NOTICE_PATH
        && path != MAINTENANCE_PATH
}

/// Refuses an admin change while the deploy agent says a deploy is running and the owner asked
/// for read-only mode. Fails open when the agent cannot be reached, so a broken agent never
/// locks the owner out of their own site.
pub async fn hold_admin_writes_during_deploy(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> Response {
    if !is_admin_write(request.method(), request.uri().path()) {
        return next.run(request).await;
    }
    let wanted = site_blob::load::<SiteNotice>(&state.site_settings)
        .await
        .is_ok_and(|notice| notice.read_only_during_deploy);
    if wanted
        && let Some(agent) = &state.deploy_agent
        && agent.state().await.is_ok_and(|agent| agent.busy)
    {
        return ApiError::Unavailable(
            "A deploy is running, so changes wait. Try again in a minute.".to_owned(),
        )
        .into_response();
    }
    next.run(request).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_admin_changes_are_held_and_the_deploy_routes_are_not() {
        assert!(is_admin_write(&Method::PUT, "/api/admin/documents/x"));
        assert!(is_admin_write(&Method::POST, "/api/admin/media"));
        assert!(!is_admin_write(&Method::GET, "/api/admin/documents/x"));
        assert!(!is_admin_write(&Method::POST, "/api/admin/deploys/head"));
        assert!(!is_admin_write(&Method::PUT, "/api/admin/site-notice"));
        assert!(!is_admin_write(&Method::PUT, "/api/admin/maintenance"));
        assert!(!is_admin_write(&Method::POST, "/api/subscribe"));
        assert!(!is_admin_write(&Method::POST, "/api/auth/login"));
    }
}
