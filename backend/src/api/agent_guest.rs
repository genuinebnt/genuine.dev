//! The guests' helper (docs/AGENT-PLAN.md §42.1): the one assistant route open to everyone. It is also the reading
//! companion's engine (§62 B6): a visitor on a post sends its slug, and the server reads the post itself.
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
use axum::routing::{get, post};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use super::ai::{check_ai_rate_limit, check_max_len, load};
use super::content::readable_doc;
use super::state::GuestHub;
use super::{ApiError, AppState};
use crate::domain::{AiAvailability, AiFeature};
use crate::infra::agent::assistant::{self, Audience};
use crate::infra::agent::domains::AgentDomains;
use crate::infra::agent::reader_context::{
    self, MAX_HEADING_LEN, MAX_QUESTION_LEN, MAX_SELECTION_LEN, ReaderRequest, Task,
};
use crate::infra::agent::run_index;
use crate::infra::ai::resolve_api_key;
use crate::infra::ai_usage;
use crate::infra::cache::SharedContentRepo;
use crate::infra::ratelimit::RateLimiter;

/// A burst guard under the owner's hourly allowance, so one visitor cannot spend it in a few seconds.
const BURST_PER_MINUTE: usize = 6;

const ASK: &str = "/agent/guest/ask";
const STATUS: &str = "/agent/guest/status";

/// The guest routes.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route(ASK, post(ask))
        .route(STATUS, get(status))
}

#[derive(Deserialize)]
pub struct AskReq {
    /// The visitor's question; optional for a summary or an explanation of a selection.
    question: Option<String>,
    /// The post being read. The server reads it; nothing else about the page is trusted.
    slug: Option<String>,
    #[serde(default)]
    task: Task,
    /// The passage the visitor selected.
    selection: Option<String>,
    /// Heading text of the section the visitor is in; a summary ends with that section.
    through: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "kebab-case")]
enum HelperState {
    /// Switched off, or no model key: the reader's panel hides the AI parts.
    Off,
    Ready,
    /// This month's cap is spent: the panel says so instead of failing.
    Paused,
}

#[derive(Serialize)]
pub struct HelperStatus {
    state: HelperState,
}

/// Whether the helper can answer right now, so the reader's panel knows what to show. The public panel learns only "off" or
/// "paused", never whether a key is missing.
pub async fn status(State(pool): State<PgPool>) -> Result<Json<HelperStatus>, ApiError> {
    let features = ai_usage::load_features(&pool).await;
    let key_present = resolve_api_key(&load(&pool).await?).is_some();
    let spent = ai_usage::month_spend(&pool).await?;
    let state = match features.availability(AiFeature::Companion, key_present, spent) {
        AiAvailability::Ready => HelperState::Ready,
        AiAvailability::CapReached => HelperState::Paused,
        AiAvailability::NoKey | AiAvailability::SwitchedOff => HelperState::Off,
    };
    Ok(Json(HelperStatus { state }))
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
        // What a tool is doing is the owner's to see; a visitor is only told the answer.
        Frame::Started { .. }
        | Frame::Effect { .. }
        | Frame::Progress { .. }
        | Frame::Partial { .. }
        | Frame::Heartbeat { .. }
        | Frame::ToolDone { .. } => None,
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
    State(domains): State<Arc<AgentDomains>>,
    State(content_repo): State<SharedContentRepo>,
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
    for (field, value, max) in [
        ("question", req.question.as_deref(), MAX_QUESTION_LEN),
        ("selection", req.selection.as_deref(), MAX_SELECTION_LEN),
        ("through", req.through.as_deref(), MAX_HEADING_LEN),
    ] {
        check_max_len(field, value.unwrap_or(""), max)?;
    }
    let question = req.question.as_deref().map(str::trim);
    let prompt = reader_context::task_prompt(&ReaderRequest {
        task: req.task,
        question,
        selection: req.selection.as_deref(),
    })
    .map_err(|error| ApiError::BadRequest(error.to_string()))?;
    ai_usage::admit(&pool, Audience::Guest.feature()).await?;
    let reading = match req.slug.as_deref() {
        Some(slug) => {
            let doc = readable_doc(&content_repo, slug).await?;
            let context = reader_context::post_context(&doc.body_markdown, req.through.as_deref());
            Some(reader_context::reading_note(&doc.title, &context))
        }
        None => None,
    };
    let settings = load(&pool).await?;
    let assistant =
        assistant::assemble(&pool, &settings, Audience::Guest, domains.guest_roster()).await?;

    let run = RunId(Uuid::now_v7());
    run_index::register(&pool, run.0, run_index::Audience::Guest, None, None).await?;
    let watch = hub
        .launch(
            assistant.runtime.clone(),
            run,
            assistant.opening(reading.as_deref(), None, &[], &prompt),
            assistant.config.clone(),
            |fault| tracing::error!(error = %fault, "a guest run could not be driven"),
        )
        .map_err(|error| match error {
            LaunchError::Busy => ApiError::AiRateLimited(
                "The helper is answering a lot of questions right now. Try again in a minute."
                    .into(),
            ),
            LaunchError::Draining => {
                ApiError::Unavailable("The server is restarting. Try again in a minute.".into())
            }
            LaunchError::Duplicate => ApiError::Internal,
        })?;

    if let Some(tap) = hub.watch(run, 0) {
        tokio::spawn(run_index::follow(pool.clone(), tap, run.0));
    }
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
        Frame::Finished { run: Box::new(run) }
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

    #[tokio::test]
    async fn a_request_about_a_post_must_carry_what_its_task_needs() {
        let pool = sqlx::postgres::PgPoolOptions::new()
            .acquire_timeout(Duration::from_millis(50))
            .connect_lazy("postgres://nobody@127.0.0.1:1/none")
            .expect("a lazy pool");
        let app = routes().with_state(AppState::new(pool));
        let explain_nothing = r#"{"slug": "queues", "task": "explain", "selection": " "}"#;
        assert_eq!(
            ask_with(&app, explain_nothing).await,
            StatusCode::BAD_REQUEST
        );
        let too_long = format!(
            r#"{{"slug": "queues", "selection": "{}"}}"#,
            "x".repeat(2_001)
        );
        assert_eq!(ask_with(&app, &too_long).await, StatusCode::BAD_REQUEST);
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
