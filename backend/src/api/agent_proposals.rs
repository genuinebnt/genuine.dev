//! Stored proposals (docs/AGENT-PLAN.md §7, §21): the routes a routine, an outside client and the inbox page use. A proposal
//! changes nothing until the owner accepts it; accepting makes the same save the chat's Allow card makes.

use axum::Json;
use axum::Router;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use axum::routing::{get, post};
use serde::Deserialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::auth::AuthUser;
use super::{ApiError, AppState};
use crate::infra::agent::ASSISTANT_RUN_HEADER;
use crate::infra::agent::docs_pack::{self, Plan};
use crate::infra::agent::proposals::{self, AcceptError, Proposal, ReplaceText, Source};

const PROPOSALS: &str = "/admin/agent/proposals";
const ACCEPT: &str = "/admin/agent/proposals/{id}/accept";
const REJECT: &str = "/admin/agent/proposals/{id}/reject";

/// The proposal routes.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route(PROPOSALS, get(waiting).post(submit))
        .route(ACCEPT, post(accept))
        .route(REJECT, post(reject))
}

/// Everything waiting for the owner's answer, newest first.
async fn waiting(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<Proposal>>, ApiError> {
    Ok(Json(proposals::pending(&pool).await?))
}

#[derive(Deserialize)]
struct SubmitReq {
    slug: String,
    quote: String,
    replacement: String,
    #[serde(default)]
    why: Option<String>,
}

/// Keeps a proposal to change one passage of a document. The passage must be in the document now, exactly once, so the
/// owner is never offered a change that could not be made. A run that names itself in `x-assistant-run` is recorded as the
/// proposer; a request without one is an outside client.
async fn submit(
    user: AuthUser,
    State(pool): State<PgPool>,
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<SubmitReq>,
) -> Result<(StatusCode, Json<Proposal>), ApiError> {
    let port = owner_port(&state, &user)?;
    match docs_pack::plan_change(&*port, &req.slug, &req.quote, &req.replacement).await {
        Ok(Plan::Save { .. } | Plan::Stage) => {}
        Ok(Plan::AlreadyDone) => {
            return Err(ApiError::BadRequest(
                "the document already has the replacement; there is nothing to change".to_owned(),
            ));
        }
        Err(error) if error.class == agent_core::ToolErrorClass::InvalidInput => {
            return Err(ApiError::BadRequest(error.message));
        }
        Err(error) => {
            tracing::error!(%error.message, "a proposal could not be checked against its document");
            return Err(ApiError::Internal);
        }
    }
    let run = headers
        .get(ASSISTANT_RUN_HEADER)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| Uuid::parse_str(value.trim()).ok());
    let source = match run {
        Some(run) => proposals::source_of_run(&pool, run).await?,
        None => Source::Mcp,
    };
    let why = req
        .why
        .as_deref()
        .map(str::trim)
        .filter(|why| !why.is_empty());
    let stored = proposals::submit_replace_text(
        &pool,
        run,
        source,
        &ReplaceText {
            slug: &req.slug,
            quote: &req.quote,
            replacement: &req.replacement,
            why,
        },
    )
    .await?;
    Ok((StatusCode::CREATED, Json(stored)))
}

/// Makes the change a proposal asks for: a draft is saved (with a journal row, so Undo works, and the revision recorded on
/// the proposal), a live or scheduled post is staged in the editor as the chat's card does, and a passage that is no longer
/// there makes the proposal stale and says why.
async fn accept(
    user: AuthUser,
    State(pool): State<PgPool>,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<Proposal>, ApiError> {
    let port = owner_port(&state, &user)?;
    match proposals::accept(&pool, &*port, id).await {
        Ok(accepted) => Ok(Json(accepted)),
        Err(AcceptError::NotFound) => Err(ApiError::NotFound),
        Err(AcceptError::NotWaiting(reason) | AcceptError::Stale(reason)) => {
            Err(ApiError::Conflict(reason))
        }
        Err(AcceptError::Failed(reason)) => {
            tracing::error!(%reason, "accepting a proposal failed");
            Err(ApiError::Internal)
        }
        Err(AcceptError::Storage(error)) => Err(error.into()),
    }
}

/// The owner turns a proposal down.
async fn reject(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if proposals::reject(&pool, id).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::Conflict(
            "that proposal is not waiting".to_owned(),
        ))
    }
}

fn owner_port(
    state: &AppState,
    user: &AuthUser,
) -> Result<std::sync::Arc<crate::infra::agent::router_port::RouterPort>, ApiError> {
    let token = super::auth::encode_jwt(user.user_id).map_err(|_| ApiError::Internal)?;
    Ok(state.agent_domains.owner_port(token))
}
