//! The MCP server's edge (docs/AGENT-PLAN.md §36): the endpoint an outside client calls with its token, and the owner's routes
//! to make, list and revoke tokens.

use axum::Json;
use axum::Router;
use axum::extract::{Path, State};
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, post};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use super::auth::AuthUser;
use super::{ApiError, AppState};
use crate::infra::agent::mcp_server;
use crate::infra::agent::mcp_tokens::{self, Scope, TokenInfo};

/// The most one message may carry, in bytes.
const BODY_LIMIT: usize = 64 * 1024;

/// The MCP endpoint (no sign-in: the token is the credential) and the owner's token routes.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/mcp", post(endpoint).get(not_a_stream))
        .route("/admin/mcp/tokens", get(tokens).post(make_token))
        .route("/admin/mcp/tokens/{id}", delete(revoke_token))
}

/// This server answers each message itself and offers no stream of its own, which MCP allows.
async fn not_a_stream() -> StatusCode {
    StatusCode::METHOD_NOT_ALLOWED
}

fn unauthorized() -> Response {
    let mut response = StatusCode::UNAUTHORIZED.into_response();
    response
        .headers_mut()
        .insert(header::WWW_AUTHENTICATE, HeaderValue::from_static("Bearer"));
    response
}

async fn endpoint(
    State(pool): State<PgPool>,
    State(state): State<AppState>,
    headers: HeaderMap,
    body: axum::body::Bytes,
) -> Result<Response, ApiError> {
    let Some(token) = headers
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "))
    else {
        return Ok(unauthorized());
    };
    let Some(scope) = mcp_tokens::authenticate(&pool, token).await? else {
        return Ok(unauthorized());
    };
    if body.len() > BODY_LIMIT {
        return Err(ApiError::BadRequest(format!(
            "a message is at most {BODY_LIMIT} bytes"
        )));
    }
    let Ok(message) = serde_json::from_slice::<Value>(&body) else {
        let parse_error = json!({ "jsonrpc": "2.0", "id": null, "error": { "code": -32700, "message": "not JSON" } });
        return Ok(Json(parse_error).into_response());
    };
    let owner: Uuid = sqlx::query_scalar("select id from users order by username limit 1")
        .fetch_optional(&pool)
        .await
        .map_err(|_| ApiError::Internal)?
        .ok_or(ApiError::Internal)?;
    let jwt = super::auth::encode_jwt(owner).map_err(|_| ApiError::Internal)?;
    let port = state.agent_domains.owner_port(jwt);
    Ok(
        match mcp_server::handle(&pool, &*port, scope, &message).await {
            Some(answer) => Json(answer).into_response(),
            None => StatusCode::ACCEPTED.into_response(),
        },
    )
}

async fn tokens(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<TokenInfo>>, ApiError> {
    Ok(Json(mcp_tokens::list(&pool).await?))
}

#[derive(Deserialize)]
struct MakeReq {
    label: String,
    scope: String,
    #[serde(default = "default_days")]
    days: i64,
}

fn default_days() -> i64 {
    30
}

#[derive(Serialize)]
struct Made {
    #[serde(flatten)]
    info: TokenInfo,
    /// Shown once: only its hash is kept.
    token: String,
}

async fn make_token(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<MakeReq>,
) -> Result<(StatusCode, Json<Made>), ApiError> {
    let scope = Scope::parse(&req.scope)
        .ok_or_else(|| ApiError::BadRequest("`scope` is `read` or `propose`".to_owned()))?;
    let (info, token) = mcp_tokens::make(&pool, &req.label, scope, req.days).await?;
    Ok((StatusCode::CREATED, Json(Made { info, token })))
}

async fn revoke_token(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if mcp_tokens::revoke(&pool, id).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}
