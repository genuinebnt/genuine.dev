//! The owner's security views: the audit log, the rate-limit dashboard and the CSP violation
//! list, plus the public sink browsers post violation reports to.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Query, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use time::OffsetDateTime;

use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::infra::audit::{self, AuditEvent, AuditFilter};
use crate::infra::csp::{self, StoredViolation};
use crate::infra::login_guard::{LockedClient, LoginGuard};
use crate::infra::ratelimit::{RateLimitReport, RateLimiter, client_ip};

const AUDIT_PAGE_DEFAULT: i64 = 50;
const CSP_ROWS_SHOWN: i64 = 100;
/// A browser sends a handful of reports per page view; this stops one client flooding the table.
const CSP_REPORTS_PER_MINUTE: usize = 30;
pub(crate) const CSP_REPORT_BODY_MAX_BYTES: usize = 8 * 1024;

#[derive(Deserialize)]
pub struct AuditQuery {
    action: Option<String>,
    actor: Option<String>,
    #[serde(default, with = "time::serde::rfc3339::option")]
    before: Option<OffsetDateTime>,
    limit: Option<i64>,
}

pub async fn audit_log(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<AuditQuery>,
) -> Result<Json<Vec<AuditEvent>>, ApiError> {
    let filter = AuditFilter {
        action: query.action.filter(|text| !text.is_empty()),
        actor: query.actor.filter(|text| !text.is_empty()),
        before: query.before,
        limit: query.limit.unwrap_or(AUDIT_PAGE_DEFAULT),
    };
    Ok(Json(audit::list(&pool, &filter).await?))
}

#[derive(Serialize)]
pub struct RateLimitDashboard {
    rate_limits: RateLimitReport,
    sign_in_locked: Vec<LockedClient>,
}

pub async fn rate_limits(
    _user: AuthUser,
    State(limiter): State<Arc<RateLimiter>>,
    State(guard): State<Arc<LoginGuard>>,
) -> Json<RateLimitDashboard> {
    Json(RateLimitDashboard {
        rate_limits: limiter.report(),
        sign_in_locked: guard.locked(),
    })
}

#[derive(Deserialize)]
pub struct ReleaseReq {
    id: String,
}

/// Lets a blocked client or a locked sign-in form through again. Ids come from the dashboard.
pub async fn release(
    _user: AuthUser,
    State(limiter): State<Arc<RateLimiter>>,
    State(guard): State<Arc<LoginGuard>>,
    Json(body): Json<ReleaseReq>,
) -> Result<StatusCode, ApiError> {
    if limiter.release(&body.id) || guard.release(&body.id) {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

pub async fn csp_violations(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<StoredViolation>>, ApiError> {
    Ok(Json(csp::recent(&pool, CSP_ROWS_SHOWN).await?))
}

/// Receiver for `Content-Security-Policy-Report-Only` violation reports. Public and
/// unauthenticated by nature, so it is rate-limited and body-capped at the router.
pub async fn csp_report(
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    body: axum::body::Bytes,
) -> Result<StatusCode, ApiError> {
    let key = format!("csp-report:{}", client_ip(&headers));
    if limiter
        .check(&key, CSP_REPORTS_PER_MINUTE, Duration::from_secs(60))
        .is_ok()
    {
        csp::record(&pool, &csp::parse_reports(&body)).await?;
    }
    Ok(StatusCode::NO_CONTENT)
}
