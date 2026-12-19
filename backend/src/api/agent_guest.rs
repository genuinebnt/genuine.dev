//! The guests' helper (docs/AGENT-PLAN.md §42.1): the one assistant route open to everyone.
//!
//! It runs the read-only `reader` spec under the guest caps, so the run can only look at published posts and cannot be
//! given a tool that writes. The visitor sees only the answer text and how the run ended: no tool calls, costs or run ids
//! leave the server. The switch is the Companion's (one source of truth), and the visitor's hourly allowance is the
//! owner's setting.

use std::convert::Infallible;
use std::sync::Arc;
use std::time::Duration;

use agent_core::{Frame, RunId, RunState};
use agent_runtime::hub::LaunchError;
use axum::Json;
use axum::Router;
use axum::body::{Body, Bytes};
use axum::extract::State;
use axum::http::{HeaderMap, HeaderValue, header};
use axum::response::Response;
use axum::routing::post;
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use super::ai::{check_ai_rate_limit, check_max_len, load};
use super::state::GuestHub;
use super::{ApiError, AppState};
use crate::infra::agent::assistant::{self, Assistant, Audience};
use crate::infra::ai_usage;
use crate::infra::ratelimit::RateLimiter;

const MAX_QUESTION_CHARS: usize = 500;
/// A burst guard under the owner's hourly allowance, so one visitor cannot spend it in a few seconds.
const BURST_PER_MINUTE: usize = 6;

const ASK: &str = "/agent/guest/ask";

/// The guest route.
pub fn routes() -> Router<AppState> {
    Router::new().route(ASK, post(ask))
}

#[derive(Deserialize)]
pub struct AskReq {
    question: String,
}

/// What a visitor is told about a frame, if anything.
fn guest_event(frame: &Frame) -> Option<Value> {
    match frame {
        Frame::Text { text } => Some(json!({ "t": "text", "text": text })),
        Frame::Finished { run } => Some(match &run.state {
            RunState::Done => json!({ "t": "done" }),
            RunState::BudgetStopped => json!({
                "t": "error",
                "message": "The helper is resting for now. The posts are all still there to read."
            }),
            _ => json!({
                "t": "error",
                "message": "I could not finish that. Try asking in a different way."
            }),
        }),
        Frame::Failed { .. } => Some(json!({
            "t": "error",
            "message": "The helper did not answer. Try again in a moment."
        })),
        // A guest run has no client tools and nothing to approve; the id is for a client that can cancel.
        Frame::Started { .. } | Frame::Effect { .. } => None,
    }
}

fn event_line(event: &Value) -> Bytes {
    let mut line = event.to_string();
    line.push('\n');
    Bytes::from(line)
}

/// Streams a visitor's answer as lines of JSON: `{"t":"text"}` pieces, then `{"t":"done"}` or `{"t":"error"}`.
/// A visitor who leaves does not stop the run; its own time and cost limits end it.
pub async fn ask(
    State(pool): State<PgPool>,
    State(GuestHub(hub)): State<GuestHub>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<AskReq>,
) -> Result<Response, ApiError> {
    let features = ai_usage::load_features(&pool).await;
    check_ai_rate_limit(
        &limiter,
        &headers,
        "guest",
        BURST_PER_MINUTE,
        Duration::from_secs(60),
    )?;
    check_ai_rate_limit(
        &limiter,
        &headers,
        "guest-hour",
        features.guest_per_ip_per_hour as usize,
        Duration::from_secs(60 * 60),
    )?;
    let question = req.question.trim();
    if question.is_empty() {
        return Err(ApiError::BadRequest("question must not be empty".into()));
    }
    check_max_len("question", question, MAX_QUESTION_CHARS)?;
    ai_usage::admit(&pool, Audience::Guest.feature()).await?;
    let settings = load(&pool).await?;
    let Assistant { runtime, config } =
        assistant::assemble(&pool, &settings, Audience::Guest, None).await?;

    let run = RunId(Uuid::now_v7());
    let watch = hub
        .launch(
            runtime,
            run,
            Assistant::opening(Audience::Guest, None, &[], question),
            config,
            |fault| tracing::error!(error = %fault, "a guest run could not be driven"),
        )
        .map_err(|error| match error {
            LaunchError::Busy => ApiError::AiRateLimited(
                "The helper is answering a lot of questions right now. Try again in a minute."
                    .into(),
            ),
            LaunchError::Duplicate => ApiError::Internal,
        })?;

    let lines = futures_util::stream::unfold(Some(watch), |state| async move {
        let mut watch = state?;
        loop {
            let frame = watch.next().await?;
            let last = matches!(frame, Frame::Finished { .. } | Frame::Failed { .. });
            if let Some(event) = guest_event(&frame) {
                return Some((
                    Ok::<_, Infallible>(event_line(&event)),
                    (!last).then_some(watch),
                ));
            }
            if last {
                return None;
            }
        }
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

#[cfg(test)]
mod tests {
    use super::*;
    use agent_core::{Effect, Run};
    use axum::http::{Request, StatusCode};
    use tower::ServiceExt;

    fn finished(state: RunState) -> Frame {
        let mut run = Run::new(RunId(Uuid::nil()));
        run.state = state;
        Frame::Finished { run }
    }

    #[test]
    fn a_visitor_sees_the_answer_text_and_nothing_about_the_run() {
        let text = guest_event(&Frame::Text { text: "Hi".into() });
        assert_eq!(text, Some(json!({ "t": "text", "text": "Hi" })));
        assert_eq!(
            guest_event(&finished(RunState::Done)),
            Some(json!({ "t": "done" }))
        );
        let started = Frame::Started {
            run: RunId(Uuid::nil()),
            contract: "x".into(),
        };
        assert_eq!(guest_event(&started), None);
        let effect = Frame::Effect {
            effect: Effect::CallModel {
                step: 1,
                nudge: None,
            },
        };
        assert_eq!(guest_event(&effect), None);
    }

    #[test]
    fn a_run_that_ended_badly_is_reported_in_plain_words_without_details() {
        for state in [RunState::BudgetStopped, RunState::Cancelled] {
            let line = guest_event(&finished(state)).expect("an event").to_string();
            assert!(line.contains("\"t\":\"error\""), "{line}");
            assert!(!line.contains("usage") && !line.contains("cost"), "{line}");
        }
    }

    async fn ask_with(app: &Router, body: &str) -> StatusCode {
        let request = Request::post(ASK)
            .header("content-type", "application/json")
            .header("x-forwarded-for", "203.0.113.9")
            .body(Body::from(body.to_owned()))
            .expect("a request");
        app.clone()
            .oneshot(request)
            .await
            .expect("a response")
            .status()
    }

    #[tokio::test]
    async fn the_route_is_open_to_visitors_but_a_burst_from_one_address_is_slowed() {
        // Nothing listens here: the settings fall back to their defaults and the pool gives up quickly.
        let pool = sqlx::postgres::PgPoolOptions::new()
            .acquire_timeout(Duration::from_millis(50))
            .connect_lazy("postgres://nobody@127.0.0.1:1/none")
            .expect("a lazy pool");
        let app = routes().with_state(AppState::new(pool));
        // An empty question is refused before anything is spent, and with no token that is a 400, not a 401.
        for _ in 0..BURST_PER_MINUTE {
            assert_eq!(
                ask_with(&app, r#"{"question": " "}"#).await,
                StatusCode::BAD_REQUEST
            );
        }
        assert_eq!(
            ask_with(&app, r#"{"question": " "}"#).await,
            StatusCode::TOO_MANY_REQUESTS
        );
    }

    #[test]
    fn guests_answer_to_the_companion_switch_and_the_owner_to_the_assistants() {
        assert_eq!(
            Audience::Guest.feature(),
            crate::domain::AiFeature::Companion
        );
        assert_eq!(Audience::Admin.feature(), crate::domain::AiFeature::Agent);
    }
}
