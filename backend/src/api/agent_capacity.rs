//! The Capacity page's read route and what the browser reports about the keyboard: that the owner types in a draft, and that
//! a question is on its way (docs/redesign board 23, docs/AGENT-PLAN.md §8 and §37).

use agent_runtime::stall::StallMonitor;
use axum::Json;
use axum::Router;
use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::{get, post};
use sqlx::PgPool;

use super::auth::AuthUser;
use super::state::GuestHub;
use super::{ApiError, AppState};
use crate::domain::AiFeature;
use crate::infra::agent::capacity::{self, Capacity, SHOWN_DECISIONS};
use crate::infra::ai::resolve_api_key;
use crate::infra::ai_usage;

pub(super) const CAPACITY: &str = "/admin/agent/capacity";
pub(super) const TYPING: &str = "/admin/agent/typing";
const ASKING: &str = "/admin/agent/asking";

/// The capacity routes.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route(CAPACITY, get(show))
        .route(TYPING, post(typing))
        .route(ASKING, post(asking))
}

/// What the assistant is doing to the server right now. Read from memory, so it is cheap to ask every few seconds.
async fn show(
    _owner: AuthUser,
    State(state): State<AppState>,
    State(visitors): State<GuestHub>,
    State(stall): State<StallMonitor>,
) -> Json<Capacity> {
    let governor = state.agent_domains.governor();
    Json(capacity::assemble(
        &state.agent_hub.load(),
        &visitors.0.load(),
        governor.model_limit().level(),
        stall.worst_in_last_hour(),
        governor.activity().is_typing(),
        &governor.decisions().recent(SHOWN_DECISIONS),
        &[
            ("posts and pages", state.content_repo.memory()),
            ("finished books", state.books.memory()),
            ("search titles", state.search_index.memory()),
        ],
    ))
}

/// The owner is typing: background runs hold still until they stop. Sent every couple of seconds while keys are pressed.
async fn typing(_owner: AuthUser, State(state): State<AppState>) -> Result<StatusCode, ApiError> {
    state.agent_domains.governor().activity().typed();
    Ok(StatusCode::NO_CONTENT)
}

/// The owner began to write a question: the connection to the provider is opened now, so the answer starts sooner. Says
/// yes before it is open, and does nothing while the assistant is off, over its cap or without a key.
async fn asking(
    _owner: AuthUser,
    State(state): State<AppState>,
    State(pool): State<PgPool>,
) -> Result<StatusCode, ApiError> {
    if ai_usage::admit(&pool, AiFeature::Agent).await.is_ok() {
        let settings = super::ai::load(&pool).await?;
        if resolve_api_key(&settings).is_some() {
            let domains = state.agent_domains.clone();
            tokio::spawn(async move {
                domains.governor().early_connection().open(&settings).await;
            });
        }
    }
    Ok(StatusCode::NO_CONTENT)
}

#[cfg(test)]
mod tests {
    use axum::body::Body;
    use axum::http::{Method, Request};
    use sqlx::PgPool;
    use tower::ServiceExt;

    use super::*;

    async fn app() -> Router {
        let pool = PgPool::connect_lazy("postgres://nobody@127.0.0.1:1/none").expect("a lazy pool");
        routes().with_state(AppState::new(pool))
    }

    #[tokio::test]
    async fn both_routes_refuse_a_request_without_a_valid_owner_token() {
        let app = app().await;
        for (method, path) in [(Method::GET, CAPACITY), (Method::POST, TYPING)] {
            for token in [None, Some("forged")] {
                let mut request = Request::builder().method(method.clone()).uri(path);
                if let Some(token) = token {
                    request = request.header("authorization", format!("Bearer {token}"));
                }
                let response = app
                    .clone()
                    .oneshot(request.body(Body::empty()).expect("a request"))
                    .await
                    .expect("a response");
                assert_eq!(
                    response.status(),
                    StatusCode::UNAUTHORIZED,
                    "{method} {path}"
                );
            }
        }
    }

    #[tokio::test]
    async fn the_owner_reads_the_page_and_a_typing_report_turns_the_flag_on() {
        let app = app().await;
        let token = crate::api::auth::encode_jwt(uuid::Uuid::now_v7()).expect("a token");
        let get_page = || {
            Request::get(CAPACITY)
                .header("authorization", format!("Bearer {token}"))
                .body(Body::empty())
                .expect("a request")
        };
        let read = |body: axum::body::Bytes| -> serde_json::Value {
            serde_json::from_slice(&body).expect("json")
        };
        let before = app.clone().oneshot(get_page()).await.expect("a response");
        assert_eq!(before.status(), StatusCode::OK);
        let body = axum::body::to_bytes(before.into_body(), usize::MAX)
            .await
            .expect("body");
        assert_eq!(read(body)["owner_typing"], false);

        let ping = Request::post(TYPING)
            .header("authorization", format!("Bearer {token}"))
            .body(Body::empty())
            .expect("a request");
        assert_eq!(
            app.clone()
                .oneshot(ping)
                .await
                .expect("a response")
                .status(),
            StatusCode::NO_CONTENT
        );
        let after = app.clone().oneshot(get_page()).await.expect("a response");
        let body = axum::body::to_bytes(after.into_body(), usize::MAX)
            .await
            .expect("body");
        assert_eq!(read(body)["owner_typing"], true);
    }
}
