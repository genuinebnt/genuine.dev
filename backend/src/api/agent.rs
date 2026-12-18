//! The assistant's HTTP surface (docs/AGENT-PLAN.md §4, §58.5). Every route is for the signed-in owner: each handler takes
//! [`AuthUser`] first, so a request without a valid token is refused before anything else is read, and a test below walks
//! the whole route list to keep it that way.

use std::convert::Infallible;

use agent_core::{CallId, Frame, RunId, ToolErrorClass};
use agent_ports::{Inbound, ToolError, ToolOutput};
use agent_runtime::hub::{DeliverError, Hub};
use axum::Json;
use axum::Router;
use axum::body::{Body, Bytes};
use axum::extract::{Path, State};
use axum::http::{HeaderValue, StatusCode, header};
use axum::response::Response;
use axum::routing::post;
use serde::Deserialize;
use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

use super::ai::load;
use super::auth::AuthUser;
use super::{ApiError, AppState};
use crate::domain::AiFeature;
use crate::infra::agent::assistant::{self, Assistant, Audience};
use crate::infra::ai_usage;

const MAX_PROMPT_CHARS: usize = 4_000;

// The paths of every assistant route. The access test below posts to each one without a valid owner token, so a new
// route belongs here and in `paths()`.
const START: &str = "/admin/agent/runs";
const CANCEL: &str = "/admin/agent/runs/{id}/cancel";
const DECISION: &str = "/admin/agent/runs/{id}/decision";
const TOOL_RESULT: &str = "/admin/agent/runs/{id}/tool_result";

/// The assistant's routes.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route(START, post(start))
        .route(CANCEL, post(cancel))
        .route(DECISION, post(decision))
        .route(TOOL_RESULT, post(tool_result))
}

#[derive(Deserialize)]
pub struct StartReq {
    prompt: String,
}

/// Starts a run and streams it as lines of JSON, one [`Frame`] per line. Closing the connection stops the run.
pub async fn start(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(hub): State<Hub>,
    Json(req): Json<StartReq>,
) -> Result<Response, ApiError> {
    let prompt = req.prompt.trim();
    if prompt.is_empty() {
        return Err(ApiError::BadRequest("prompt must not be empty".into()));
    }
    if prompt.chars().count() > MAX_PROMPT_CHARS {
        return Err(ApiError::BadRequest(format!(
            "prompt must be at most {MAX_PROMPT_CHARS} characters"
        )));
    }
    ai_usage::admit(&pool, AiFeature::Agent).await?;
    let settings = load(&pool).await?;
    let Assistant { runtime, config } =
        assistant::assemble(&pool, &settings, Audience::Admin).await?;

    let run = RunId(Uuid::now_v7());
    let watch = hub
        .launch(
            runtime,
            run,
            Assistant::opening(Audience::Admin, prompt),
            config,
            |fault| {
                tracing::error!(error = %fault, "an assistant run could not be driven");
            },
        )
        // A fresh time-ordered id cannot already be live.
        .ok_or(ApiError::Internal)?;

    let lines = futures_util::stream::unfold(Some(watch), |state| async move {
        let mut watch = state?;
        let frame = watch.next().await?;
        let last = matches!(frame, Frame::Finished { .. } | Frame::Failed { .. });
        let line = Bytes::from(frame.to_line());
        Some((Ok::<_, Infallible>(line), (!last).then_some(watch)))
    });

    let mut response = Response::new(Body::from_stream(lines));
    let headers = response.headers_mut();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/x-ndjson"),
    );
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    headers.insert("x-accel-buffering", HeaderValue::from_static("no"));
    Ok(response)
}

fn delivered(result: Result<(), DeliverError>) -> Result<StatusCode, ApiError> {
    match result {
        Ok(()) => Ok(StatusCode::NO_CONTENT),
        Err(DeliverError::NotLive) => Err(ApiError::NotFound),
        Err(DeliverError::Full) => Err(ApiError::BadRequest(
            "the run has too many unread answers".into(),
        )),
    }
}

fn call_id(raw: &str) -> Result<CallId, ApiError> {
    CallId::new(raw).map_err(|error| ApiError::BadRequest(format!("call: {error}")))
}

/// The owner pressed Stop.
pub async fn cancel(
    _user: AuthUser,
    State(hub): State<Hub>,
    Path(run): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    delivered(hub.deliver(RunId(run), Inbound::Cancel))
}

#[derive(Deserialize)]
pub struct DecisionReq {
    call: String,
    approve: bool,
}

/// The owner answered a request for permission.
pub async fn decision(
    _user: AuthUser,
    State(hub): State<Hub>,
    Path(run): Path<Uuid>,
    Json(req): Json<DecisionReq>,
) -> Result<StatusCode, ApiError> {
    let call = call_id(&req.call)?;
    delivered(hub.deliver(
        RunId(run),
        Inbound::OwnerDecision {
            call,
            approve: req.approve,
        },
    ))
}

#[derive(Deserialize)]
pub struct ToolResultReq {
    call: String,
    /// Whether the browser's tool ran.
    ok: bool,
    /// What it returned, when it ran.
    #[serde(default)]
    content: Value,
    /// Why it could not run, when it did not.
    #[serde(default)]
    message: Option<String>,
}

/// A tool that runs in the browser reports back.
pub async fn tool_result(
    _user: AuthUser,
    State(hub): State<Hub>,
    Path(run): Path<Uuid>,
    Json(req): Json<ToolResultReq>,
) -> Result<StatusCode, ApiError> {
    let call = call_id(&req.call)?;
    let result = if req.ok {
        Ok(ToolOutput::content(req.content))
    } else {
        Err(ToolError {
            class: ToolErrorClass::Unavailable,
            message: req
                .message
                .unwrap_or_else(|| "the browser could not run the tool".to_owned()),
        })
    };
    delivered(hub.deliver(RunId(run), Inbound::ClientToolResult { call, result }))
}

#[cfg(test)]
mod tests {
    use axum::body::Body;
    use axum::http::{Request, StatusCode};
    use tower::ServiceExt;

    use super::*;

    const RUN: &str = "00000000-0000-0000-0000-000000000001";

    fn paths() -> Vec<String> {
        [START, CANCEL, DECISION, TOOL_RESULT]
            .iter()
            .map(|path| path.replace("{id}", RUN))
            .collect()
    }

    async fn app() -> Router {
        let pool = PgPool::connect_lazy("postgres://nobody@127.0.0.1:1/none").expect("a lazy pool");
        routes().with_state(AppState::new(pool))
    }

    async fn status(app: &Router, path: &str, token: Option<&str>) -> StatusCode {
        let mut request = Request::post(path).header("content-type", "application/json");
        if let Some(token) = token {
            request = request.header("authorization", format!("Bearer {token}"));
        }
        let request = request.body(Body::from("{}")).expect("a request");
        app.clone()
            .oneshot(request)
            .await
            .expect("a response")
            .status()
    }

    #[tokio::test]
    async fn every_assistant_route_refuses_a_request_without_a_valid_owner_token() {
        let app = app().await;
        for path in paths() {
            assert_eq!(
                status(&app, &path, None).await,
                StatusCode::UNAUTHORIZED,
                "{path} with no token"
            );
            assert_eq!(
                status(&app, &path, Some("forged")).await,
                StatusCode::UNAUTHORIZED,
                "{path} with a forged token"
            );
        }
    }

    fn owner_token() -> String {
        crate::api::auth::encode_jwt(Uuid::now_v7()).expect("a token")
    }

    async fn post_json(app: &Router, path: &str, body: &str) -> StatusCode {
        let request = Request::post(path)
            .header("content-type", "application/json")
            .header("authorization", format!("Bearer {}", owner_token()))
            .body(Body::from(body.to_owned()))
            .expect("a request");
        app.clone()
            .oneshot(request)
            .await
            .expect("a response")
            .status()
    }

    #[tokio::test]
    async fn the_owner_is_told_when_a_prompt_is_empty_or_a_run_is_not_live() {
        let app = app().await;
        assert_eq!(
            post_json(&app, START, r#"{"prompt": "   "}"#).await,
            StatusCode::BAD_REQUEST
        );
        assert_eq!(
            post_json(&app, &CANCEL.replace("{id}", RUN), "{}").await,
            StatusCode::NOT_FOUND
        );
        assert_eq!(
            post_json(
                &app,
                &DECISION.replace("{id}", RUN),
                r#"{"call": "c1", "approve": true}"#
            )
            .await,
            StatusCode::NOT_FOUND
        );
    }
}
