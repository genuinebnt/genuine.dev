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
use crate::infra::agent::mcp_wire::Mirrored;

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

/// Whether a browser on another site made the request. Clients that are not browsers send no `Origin`; one on this site is
/// welcome.
fn from_another_site(headers: &HeaderMap, site: &str) -> bool {
    headers
        .get(header::ORIGIN)
        .is_some_and(|origin| origin.as_bytes() != site.trim_end_matches('/').as_bytes())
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
    if from_another_site(&headers, &crate::config::site_url()) {
        return Ok(StatusCode::FORBIDDEN.into_response());
    }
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
    let said = |name: &str| headers.get(name).and_then(|value| value.to_str().ok());
    let mirrored = Mirrored {
        version: said("mcp-protocol-version"),
        method: said("mcp-method"),
        name: said("mcp-name"),
    };
    let answer = mcp_server::handle(&pool, &state.stores, &*port, scope, &mirrored, &message).await;
    let status = StatusCode::from_u16(answer.status).map_err(|_| ApiError::Internal)?;
    Ok(match answer.body {
        Some(body) => (status, Json(body)).into_response(),
        None => status.into_response(),
    })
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_page_of_another_site_is_turned_away_and_a_client_without_an_origin_is_not() {
        let site = "https://blog.example.com/";
        let from = |origin: &'static str| {
            HeaderMap::from_iter([(header::ORIGIN, HeaderValue::from_static(origin))])
        };
        assert!(!from_another_site(&HeaderMap::new(), site));
        assert!(!from_another_site(&from("https://blog.example.com"), site));
        assert!(from_another_site(&from("https://evil.example"), site));
        assert!(from_another_site(&from("null"), site));
    }
}
