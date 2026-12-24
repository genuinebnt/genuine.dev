//! Stored proposals (docs/AGENT-PLAN.md §7, §21): the routes a routine, an outside client and the inbox page use. A proposal
//! changes nothing until the owner accepts it; accepting makes the same save the chat's Allow card makes.

use agent_core::ToolErrorClass;
use agent_ports::stores::ProposalId;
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
use crate::error::AppError;
use crate::infra::agent::ASSISTANT_RUN_HEADER;
use crate::infra::agent::inbox_settings::{self, InboxSettings};
use crate::infra::agent::proposals::{
    self, AcceptError, LeaveError, Proposal, ReplaceText, Source,
};
use crate::infra::agent::replace_pack::{self, Reworded};
use crate::infra::agent::stores::Stores;

const PROPOSALS: &str = "/admin/agent/proposals";
const ACCEPT: &str = "/admin/agent/proposals/{id}/accept";
const REJECT: &str = "/admin/agent/proposals/{id}/reject";
const WORDING: &str = "/admin/agent/wording";
const SETTINGS: &str = "/admin/agent/inbox/settings";

/// The proposal routes.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route(PROPOSALS, get(waiting).post(submit))
        .route(ACCEPT, post(accept))
        .route(REJECT, post(reject))
        .route(WORDING, post(reword))
        .route(SETTINGS, get(get_settings).put(put_settings))
}

/// Everything waiting for the owner's answer, newest first.
async fn waiting(
    _user: AuthUser,
    State(stores): State<Stores>,
) -> Result<Json<Vec<Proposal>>, ApiError> {
    Ok(Json(proposals::pending(&*stores.proposals).await?))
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
    let stored = proposals::leave_replace_text(
        &pool,
        &state.stores,
        &*port,
        run,
        source,
        &ReplaceText {
            slug: &req.slug,
            quote: &req.quote,
            replacement: &req.replacement,
            why,
        },
    )
    .await
    .map_err(|error| match error {
        LeaveError::Invalid(message) => ApiError::BadRequest(message),
        LeaveError::Failed(reason) => {
            tracing::error!(%reason, "a proposal could not be checked against its document");
            ApiError::Internal
        }
        LeaveError::Storage(error) => error.into(),
    })?;
    Ok((StatusCode::CREATED, Json(stored)))
}

/// Makes the change a proposal asks for: a draft is saved (with a journal row, so Undo works, and the revision recorded on
/// the proposal), a live or scheduled post gets it in its pending changes, and a passage that is no longer
/// there makes the proposal stale and says why.
async fn accept(
    user: AuthUser,
    State(pool): State<PgPool>,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<Json<Proposal>, ApiError> {
    let port = owner_port(&state, &user)?;
    match proposals::accept(&pool, &state.stores, &*port, id).await {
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
    State(stores): State<Stores>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if stores
        .proposals
        .reject(ProposalId(id))
        .await
        .map_err(AppError::from)?
    {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::Conflict(
            "that proposal is not waiting".to_owned(),
        ))
    }
}

#[derive(Deserialize)]
struct RewordReq {
    slug: String,
    find: String,
    replacement: String,
}

/// Changes one name for a thing in another post, from the editor of the part that calls it something else. A live post gets
/// it in its pending changes.
async fn reword(
    user: AuthUser,
    State(state): State<AppState>,
    Json(req): Json<RewordReq>,
) -> Result<Json<Reworded>, ApiError> {
    let port = owner_port(&state, &user)?;
    let run = Uuid::now_v7().to_string();
    match replace_pack::reword(&*port, &req.slug, &req.find, &req.replacement, run).await {
        Ok(Some(made)) => Ok(Json(made)),
        Ok(None) => Err(ApiError::Conflict(
            "it does not say that any more".to_owned(),
        )),
        Err(error) if error.class == ToolErrorClass::InvalidInput => {
            Err(ApiError::BadRequest(error.message))
        }
        Err(error) => {
            tracing::error!(reason = %error.message, "a name could not be changed in another part");
            Err(ApiError::Internal)
        }
    }
}

fn owner_port(
    state: &AppState,
    user: &AuthUser,
) -> Result<std::sync::Arc<crate::infra::agent::router_port::RouterPort>, ApiError> {
    let token = super::auth::encode_jwt(user.user_id).map_err(|_| ApiError::Internal)?;
    Ok(state.agent_domains.owner_port(token))
}

async fn get_settings(_user: AuthUser, State(pool): State<PgPool>) -> Json<InboxSettings> {
    Json(inbox_settings::load(&pool).await)
}

async fn put_settings(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(settings): Json<InboxSettings>,
) -> Result<Json<InboxSettings>, ApiError> {
    if let Some(problem) = settings.problem() {
        return Err(ApiError::BadRequest(problem));
    }
    inbox_settings::save(&pool, &settings)
        .await
        .map_err(|error| {
            tracing::error!(%error, "the inbox settings could not be saved");
            ApiError::Internal
        })?;
    Ok(Json(settings))
}
