//! The owner approving the schema an outside MCP server changed a tool to (docs/redesign board A8, docs/AGENT-PLAN.md §58).
//!
//! The assistant has no tool for this: letting it bless a server's new schema would let a server widen its own reach. The request
//! names the hash the screen showed, and the connector refuses it unless that is still what the server offers.

use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::post;
use axum::{Json, Router};
use serde::Deserialize;

use super::auth::AuthUser;
use super::{ApiError, AppState};

pub(super) const APPROVE: &str = "/admin/agent/connectors/approve";

/// The connector routes.
pub fn routes() -> Router<AppState> {
    Router::new().route(APPROVE, post(approve))
}

#[derive(Deserialize)]
struct Approval {
    domain: String,
    connector: String,
    tool: String,
    schema_sha256: String,
}

async fn approve(
    _owner: AuthUser,
    State(state): State<AppState>,
    Json(approval): Json<Approval>,
) -> Result<StatusCode, ApiError> {
    if approval.schema_sha256.len() != 64
        || !approval
            .schema_sha256
            .bytes()
            .all(|b| b.is_ascii_hexdigit())
    {
        return Err(ApiError::BadRequest("that is not a schema hash".to_owned()));
    }
    state
        .agent_domains
        .approve_connector_tool(
            &state.pool,
            &approval.domain,
            &approval.connector,
            &approval.tool,
            &approval.schema_sha256,
        )
        .await
        .map_err(ApiError::Conflict)?;
    Ok(StatusCode::NO_CONTENT)
}
