//! What the assistant may do alone (docs/AGENT-PLAN.md §59, §67 M286): the owner's choice for each kind of change, and what
//! *Do it* would have spared them lately, read before they choose it.

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::routing::{get, put};
use axum::{Json, Router};
use serde::Deserialize;
use sqlx::PgPool;
use uuid::Uuid;

use super::auth::AuthUser;
use super::{ApiError, AppState};
use crate::infra::agent::dials::{self, Dial, Lately, Row};
use crate::infra::agent::domains::Roster;
use crate::infra::ai_usage;

const DIALS: &str = "/admin/agent/dials";
const DIAL: &str = "/admin/agent/dials/{tool}";
const LATELY: &str = "/admin/agent/dials/{tool}/lately";

/// The routes of what the assistant may do alone.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route(DIALS, get(list))
        .route(DIAL, put(choose))
        .route(LATELY, get(lately))
}

/// What the owner's assistant has now, to know a tool that changed since it was chosen.
async fn roster(state: &AppState, owner: Uuid) -> Result<Roster, ApiError> {
    let token = super::auth::encode_jwt(owner).map_err(|_| ApiError::Internal)?;
    let domains = &state.agent_domains;
    let cardless = ai_usage::load_features(&state.pool)
        .await
        .settings_without_card;
    Ok(domains.owner_roster(&state.pool, domains.owner_port(token), None, cardless)?)
}

async fn list(user: AuthUser, State(state): State<AppState>) -> Result<Json<Vec<Row>>, ApiError> {
    let roster = roster(&state, user.user_id).await?;
    Ok(Json(
        dials::rows(&state.pool, user.user_id, &roster.descriptors()).await?,
    ))
}

#[derive(Deserialize)]
struct Choice {
    dial: Dial,
}

/// Counts from the next message on: a run keeps the rules it began with.
async fn choose(
    user: AuthUser,
    State(state): State<AppState>,
    Path(tool): Path<String>,
    Json(choice): Json<Choice>,
) -> Result<StatusCode, ApiError> {
    let roster = roster(&state, user.user_id).await?;
    let kept = dials::choose(
        &state.pool,
        user.user_id,
        &roster.descriptors(),
        &tool,
        choice.dial,
    )
    .await?;
    if kept {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

async fn lately(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(tool): Path<String>,
) -> Result<Json<Lately>, ApiError> {
    Ok(Json(dials::lately(&pool, &tool).await?))
}

#[cfg(test)]
mod tests {
    use axum::body::Body;
    use axum::http::{Method, Request};
    use tower::ServiceExt;

    use super::*;

    #[tokio::test]
    async fn every_route_refuses_a_request_without_the_owner() {
        let pool = PgPool::connect_lazy("postgres://nobody@127.0.0.1:1/none").expect("a lazy pool");
        let app = routes().with_state(AppState::new(pool));
        for (method, path) in [
            (Method::GET, DIALS.to_owned()),
            (Method::PUT, DIAL.replace("{tool}", "ideas.add")),
            (Method::GET, LATELY.replace("{tool}", "ideas.add")),
        ] {
            let request = Request::builder()
                .method(method.clone())
                .uri(&path)
                .header("content-type", "application/json")
                .body(Body::from(r#"{"dial":"do"}"#))
                .expect("a request");
            let answer = app.clone().oneshot(request).await.expect("an answer");
            assert_eq!(answer.status(), StatusCode::UNAUTHORIZED, "{method} {path}");
        }
    }
}
