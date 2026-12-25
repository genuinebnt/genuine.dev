//! The audit log: an append-only record of sign-ins and successful admin changes.
//!
//! One middleware around the router writes every row, so a new admin route is audited the
//! moment it exists and no handler has to remember to. The log keeps the route pattern and
//! the concrete path but never a query string or a body, which is where secrets travel.

use axum::extract::{MatchedPath, Request, State};
use axum::http::{Method, StatusCode};
use axum::middleware::Next;
use axum::response::Response;
use serde::Serialize;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use crate::api::auth::user_id_from_token;
use crate::api::owner_cookie;
use crate::error::AppError;
use crate::infra::analytics::visitor_hash;
use crate::infra::ratelimit::client_ip;

/// Admin POSTs that read or compute and change nothing, or that fire on every keystroke.
/// Content edits are already recorded by revisions, so saving a document is not repeated here.
const NOT_A_CHANGE: &[&str] = &[
    "/api/admin/preview",
    "/api/admin/grammar-check",
    "/api/admin/ai/compose",
    "/api/admin/ai/review",
    "/api/admin/ai/review/sections",
    "/api/admin/ai/split",
    "/api/admin/ai/visual",
    "/api/admin/ai/visual/pass",
    "/api/admin/ai/test",
    "/api/admin/library/brief",
    "/api/admin/analytics/ask",
    "/api/admin/tags/preview",
    "/api/admin/references/lookup",
    "/api/admin/references/suggest",
    "/api/admin/references/health",
    "/api/admin/claims/verify",
    "/api/admin/claims/compare",
    "/api/admin/code/test",
    "/api/admin/code/run",
    "/api/admin/code/proposal",
    "/api/admin/code/fix",
    "/api/admin/code/cases",
    "/api/admin/code/cases/try",
    "/api/admin/code/cases/fix",
    "/api/admin/code/check",
    "/api/admin/code/bench",
    "/api/admin/docs",
    "/api/admin/docs/{slug}/cuttings/{id}",
    "/api/admin/docs/{slug}/item-talks/{id}",
];
const NOT_A_CHANGE_PREFIXES: &[&str] = &["/api/admin/notifications"];
/// Host scripts that report with the ops token instead of a signed-in owner.
const OPS_ACTIONS: &[&str] = &[
    "/api/ops/backups",
    "/api/ops/backups/{id}/restore-check",
    "/api/ops/deploys",
];

const LOGIN_PATH: &str = "/api/auth/login";
const PAGE_SIZE_MAX: i64 = 200;

/// What a request is worth recording as, decided from its method and route pattern alone.
#[derive(Debug, PartialEq, Eq)]
enum Audited {
    SignIn,
    AdminChange,
    HostReport,
}

fn classify(method: &Method, pattern: &str) -> Option<Audited> {
    if *method == Method::GET || *method == Method::HEAD || *method == Method::OPTIONS {
        return None;
    }
    if pattern == LOGIN_PATH {
        return Some(Audited::SignIn);
    }
    if OPS_ACTIONS.contains(&pattern) {
        return Some(Audited::HostReport);
    }
    let is_admin = pattern.starts_with("/api/admin/");
    let is_noise = NOT_A_CHANGE.contains(&pattern)
        || NOT_A_CHANGE_PREFIXES
            .iter()
            .any(|prefix| pattern.starts_with(prefix));
    (is_admin && !is_noise).then_some(Audited::AdminChange)
}

/// Saving a document is not recorded (autosave would drown the log, and revisions hold the text), except when the
/// assistant saved it: that is the one save the owner did not type, so the log says so.
fn classify_for(method: &Method, pattern: &str, by_assistant: bool) -> Option<Audited> {
    if by_assistant && *method == Method::POST && pattern == "/api/admin/docs" {
        return Some(Audited::AdminChange);
    }
    classify(method, pattern)
}

struct NewEvent {
    actor: String,
    action: String,
    target: String,
    detail: serde_json::Value,
    ip_hash: String,
}

/// Records the request after the handler ran, and only when it worked: a refused change
/// changed nothing. Failed sign-ins are the exception, since they are what an attacker leaves.
pub async fn capture(State(pool): State<PgPool>, request: Request, next: Next) -> Response {
    let method = request.method().clone();
    let pattern = request
        .extensions()
        .get::<MatchedPath>()
        .map(|matched| matched.as_str().to_owned());
    let run = assistant_run(&request);
    let by_assistant = run.is_some();
    let kind = pattern
        .as_deref()
        .and_then(|p| classify_for(&method, p, by_assistant));
    let Some(kind) = kind else {
        return next.run(request).await;
    };
    let pattern = pattern.unwrap_or_default();
    let path = request.uri().path().to_owned();
    let actor = match kind {
        Audited::HostReport => "ops".to_owned(),
        Audited::SignIn | Audited::AdminChange => signed_in_actor(&request),
    };
    let ip_hash = visitor_hash(&client_ip(request.headers()), "audit");

    let response = next.run(request).await;
    let status = response.status();
    let mut event = match kind {
        Audited::SignIn if status.is_success() => {
            event("login", &pattern, &path, "owner", status, ip_hash)
        }
        Audited::SignIn => event("login_failed", &pattern, &path, "unknown", status, ip_hash),
        _ if status.is_success() => {
            let action = format!("{method} {}", pattern_without_api_prefix(&pattern));
            event(&action, &pattern, &path, &actor, status, ip_hash)
        }
        _ => return response,
    };
    if let Some(run) = run {
        event.detail["run"] = serde_json::Value::String(run);
    }
    // Off the response path: a slow insert must not slow the admin, and a failed one is logged.
    tokio::spawn(async move {
        if let Err(error) = insert(&pool, &event).await {
            tracing::error!(%error, action = %event.action, "could not write audit event");
        }
    });
    response
}

/// An event with no request behind it, such as the scheduled content backup. A failed write is logged.
pub async fn record_system_event(
    pool: &PgPool,
    action: &str,
    target: &str,
    detail: serde_json::Value,
) {
    let event = NewEvent {
        actor: "scheduler".to_owned(),
        action: action.to_owned(),
        target: target.to_owned(),
        detail,
        ip_hash: String::new(),
    };
    if let Err(error) = insert(pool, &event).await {
        tracing::error!(%error, action, "could not write audit event");
    }
}

fn event(
    action: &str,
    pattern: &str,
    path: &str,
    actor: &str,
    status: StatusCode,
    ip_hash: String,
) -> NewEvent {
    NewEvent {
        actor: actor.to_owned(),
        action: action.to_owned(),
        target: redact_secrets_in_path(pattern, path),
        detail: serde_json::json!({ "status": status.as_u16() }),
        ip_hash,
    }
}

fn pattern_without_api_prefix(pattern: &str) -> &str {
    pattern.strip_prefix("/api").unwrap_or(pattern)
}

/// Review-link tokens are bearer secrets and sit in the path; log the pattern instead.
fn redact_secrets_in_path(pattern: &str, path: &str) -> String {
    if pattern.contains("{token}") {
        pattern.to_owned()
    } else {
        path.to_owned()
    }
}

/// The signed-in owner, and the assistant's run when it sent the request for them (so the log never shows an
/// assistant's change as the owner's own typing).
fn signed_in_actor(request: &Request) -> String {
    let owner = owner_cookie::token(request.method(), request.headers())
        .and_then(user_id_from_token)
        .map_or_else(|| "anonymous".to_owned(), |id| id.to_string());
    match request
        .headers()
        .get(crate::infra::agent::ASSISTANT_RUN_HEADER)
        .and_then(|value| value.to_str().ok())
    {
        Some(run) => format!("{owner} via assistant run {}", leading(run, 40)),
        None => owner,
    }
}

/// The assistant's run that sent the request, when one did, so the detail of what it changed can be followed back to its log.
fn assistant_run(request: &Request) -> Option<String> {
    request
        .headers()
        .get(crate::infra::agent::ASSISTANT_RUN_HEADER)
        .and_then(|value| value.to_str().ok())
        .map(|run| leading(run, 40))
}

fn leading(text: &str, chars: usize) -> String {
    text.chars().take(chars).collect()
}

async fn insert(pool: &PgPool, event: &NewEvent) -> Result<(), AppError> {
    sqlx::query(
        "insert into audit_events (id, actor, action, target, detail, ip_hash)
         values ($1, $2, $3, $4, $5, $6)",
    )
    .bind(Uuid::now_v7())
    .bind(&event.actor)
    .bind(&event.action)
    .bind(&event.target)
    .bind(&event.detail)
    .bind(&event.ip_hash)
    .execute(pool)
    .await?;
    Ok(())
}

#[derive(Debug, Serialize, FromRow)]
pub struct AuditEvent {
    pub id: Uuid,
    #[serde(with = "time::serde::rfc3339")]
    pub at: OffsetDateTime,
    pub actor: String,
    pub action: String,
    pub target: String,
    pub detail: serde_json::Value,
    pub ip_hash: String,
}

/// Narrows the list; every field left out matches everything.
#[derive(Debug, Default)]
pub struct AuditFilter {
    /// Substring of the action, e.g. `DELETE` or `login`.
    pub action: Option<String>,
    pub actor: Option<String>,
    /// Only events strictly older than this, for paging backwards.
    pub before: Option<OffsetDateTime>,
    pub limit: i64,
}

/// Newest first.
pub async fn list(pool: &PgPool, filter: &AuditFilter) -> Result<Vec<AuditEvent>, AppError> {
    let rows = sqlx::query_as::<_, AuditEvent>(
        "select id, at, actor, action, target, detail, ip_hash
         from audit_events
         where ($1::text is null or action ilike '%' || $1 || '%')
           and ($2::text is null or actor = $2)
           and ($3::timestamptz is null or at < $3)
         order by at desc
         limit $4",
    )
    .bind(&filter.action)
    .bind(&filter.actor)
    .bind(filter.before)
    .bind(filter.limit.clamp(1, PAGE_SIZE_MAX))
    .fetch_all(pool)
    .await?;
    Ok(rows)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_are_never_audited() {
        assert_eq!(classify(&Method::GET, "/api/admin/docs"), None);
    }

    #[test]
    fn deleting_a_document_is_an_admin_change() {
        assert_eq!(
            classify(&Method::DELETE, "/api/admin/docs/{slug}"),
            Some(Audited::AdminChange)
        );
    }

    #[test]
    fn a_save_is_recorded_only_when_the_assistant_made_it() {
        assert_eq!(classify_for(&Method::POST, "/api/admin/docs", false), None);
        assert_eq!(
            classify_for(&Method::POST, "/api/admin/docs", true),
            Some(Audited::AdminChange)
        );
    }

    #[test]
    fn autosaving_and_previewing_are_not_changes() {
        assert_eq!(classify(&Method::POST, "/api/admin/docs"), None);
        assert_eq!(classify(&Method::POST, "/api/admin/preview"), None);
        assert_eq!(
            classify(&Method::POST, "/api/admin/notifications/read"),
            None
        );
    }

    #[test]
    fn sign_in_is_audited_but_public_posts_are_not() {
        assert_eq!(classify(&Method::POST, LOGIN_PATH), Some(Audited::SignIn));
        assert_eq!(classify(&Method::POST, "/api/newsletter/subscribe"), None);
    }

    #[test]
    fn host_scripts_are_audited_but_the_frequent_probe_is_not() {
        assert_eq!(
            classify(&Method::POST, "/api/ops/backups"),
            Some(Audited::HostReport)
        );
        assert_eq!(classify(&Method::POST, "/api/ops/probes"), None);
    }

    #[test]
    fn a_request_from_an_assistant_run_names_the_run() {
        let request = Request::builder()
            .header(crate::infra::agent::ASSISTANT_RUN_HEADER, "run-123")
            .body(axum::body::Body::empty())
            .expect("a request");
        assert_eq!(assistant_run(&request).as_deref(), Some("run-123"));
        let typed = Request::builder()
            .body(axum::body::Body::empty())
            .expect("a request");
        assert_eq!(assistant_run(&typed), None);
    }

    #[test]
    fn a_path_holding_a_review_token_is_logged_as_its_pattern() {
        let pattern = "/api/admin/review-links/{token}";
        let logged = redact_secrets_in_path(pattern, "/api/admin/review-links/s3cret");
        assert_eq!(logged, pattern);
    }
}
