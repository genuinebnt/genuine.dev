//! The runner's HTTP face: one authenticated endpoint that streams a run as NDJSON.

use std::sync::Arc;

use axum::Router;
use axum::body::Body;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use serde_json::json;
use tokio::sync::{Semaphore, mpsc};
use tokio_stream::StreamExt;
use tokio_stream::wrappers::ReceiverStream;

use crate::budget::DailyBudget;
use crate::event::{RunRequest, Task};
use crate::execute::Executor;
use crate::language::Language;

pub struct RunnerState<E> {
    pub executor: E,
    /// The secret the API presents. Never empty: `main` refuses to start without one.
    pub token: String,
    /// One permit per container that may run at once; the rest are turned away, not queued.
    pub slots: Arc<Semaphore>,
    pub max_code_bytes: usize,
    pub daily_budget: DailyBudget,
}

pub fn router<E: Executor>(state: Arc<RunnerState<E>>) -> Router {
    Router::new()
        .route("/healthz", get(|| async { "ok" }))
        .route("/run", post(run::<E>))
        .with_state(state)
}

async fn run<E: Executor>(
    State(state): State<Arc<RunnerState<E>>>,
    headers: HeaderMap,
    axum::Json(request): axum::Json<RunRequest>,
) -> Response {
    if !is_authorized(&headers, &state.token) {
        return refuse(StatusCode::UNAUTHORIZED, "unauthorized");
    }
    if let Some(message) = request_problem(&request, state.max_code_bytes) {
        return refuse(StatusCode::BAD_REQUEST, message);
    }
    let Ok(slot) = state.slots.clone().try_acquire_owned() else {
        return refuse(
            StatusCode::SERVICE_UNAVAILABLE,
            "the sandbox is busy, try again in a moment",
        );
    };

    if !state.daily_budget.try_spend() {
        return refuse(
            StatusCode::TOO_MANY_REQUESTS,
            "today's run allowance is used up, try again tomorrow",
        );
    }

    let (events, received) = mpsc::channel(32);
    tokio::spawn(async move {
        state.executor.run(request, events).await;
        drop(slot);
    });
    let lines = ReceiverStream::new(received)
        .map(|event| Ok::<_, std::convert::Infallible>(event.to_line()));
    (
        [(header::CONTENT_TYPE, "application/x-ndjson")],
        Body::from_stream(lines),
    )
        .into_response()
}

/// Why a request cannot run: a block needs some source within the limit; a project needs files that
/// pass `Project::problem` and no loose `code` beside them.
fn request_problem(request: &RunRequest, max_code_bytes: usize) -> Option<&'static str> {
    if request.task == Task::Test {
        if !request.language.has_tests() {
            return Some("only Rust, Python and JavaScript have a test runner here");
        }
    } else if request.task != Task::Run {
        if request.language != Language::Rust {
            return Some("only Rust has checks and timings");
        }
        if request.project.is_some() {
            return Some("a check or a timing takes one block, not a project");
        }
    }
    match &request.project {
        Some(_) if !request.code.is_empty() => Some("send either code or a project, not both"),
        Some(project) => project.problem(),
        None if request.code.trim().is_empty() || request.code.len() > max_code_bytes => {
            Some("code is empty or too long")
        }
        None => None,
    }
}

fn refuse(status: StatusCode, message: &str) -> Response {
    (status, axum::Json(json!({ "error": message }))).into_response()
}

fn is_authorized(headers: &HeaderMap, token: &str) -> bool {
    let presented = headers
        .get(header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "))
        .unwrap_or("");
    constant_time_eq(presented.as_bytes(), token.as_bytes())
}

/// Compares without stopping at the first difference, so response time does not leak the token.
fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    a.iter().zip(b).fold(0u8, |diff, (x, y)| diff | (x ^ y)) == 0
}

#[cfg(test)]
mod tests {
    use axum::http::Request;
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    use super::*;
    use crate::event::RunEvent;
    use crate::language::Language;

    /// Answers every request with a fixed output, so the tests need no Docker.
    struct Echo;

    impl Executor for Echo {
        async fn run(&self, request: RunRequest, events: mpsc::Sender<RunEvent>) {
            let _ = events.send(RunEvent::Stdout { text: request.code }).await;
            let _ = events
                .send(RunEvent::Finished {
                    exit_code: Some(0),
                    timed_out: false,
                    output_truncated: false,
                    duration_ms: 1,
                })
                .await;
        }
    }

    fn app(slots: usize) -> Router {
        app_with_daily_runs(slots, 100)
    }

    fn app_with_daily_runs(slots: usize, daily_runs: u32) -> Router {
        router(Arc::new(RunnerState {
            executor: Echo,
            token: "secret".into(),
            slots: Arc::new(Semaphore::new(slots)),
            max_code_bytes: 32,
            daily_budget: DailyBudget::new(daily_runs),
        }))
    }

    fn post_run(token: Option<&str>, code: &str) -> Request<Body> {
        let mut request = Request::post("/run").header("content-type", "application/json");
        if let Some(token) = token {
            request = request.header("authorization", format!("Bearer {token}"));
        }
        let body = json!({ "language": Language::Python, "code": code }).to_string();
        request.body(Body::from(body)).expect("request")
    }

    #[tokio::test]
    async fn rejects_a_request_without_the_shared_secret() {
        let response = app(1)
            .oneshot(post_run(None, "print(1)"))
            .await
            .expect("response");
        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
        let wrong = app(1)
            .oneshot(post_run(Some("guess"), "print(1)"))
            .await
            .expect("response");
        assert_eq!(wrong.status(), StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn rejects_oversized_or_empty_code() {
        let long = "x".repeat(33);
        let too_long = app(1)
            .oneshot(post_run(Some("secret"), &long))
            .await
            .expect("response");
        assert_eq!(too_long.status(), StatusCode::BAD_REQUEST);
        let empty = app(1)
            .oneshot(post_run(Some("secret"), "  \n"))
            .await
            .expect("response");
        assert_eq!(empty.status(), StatusCode::BAD_REQUEST);
    }

    #[tokio::test]
    async fn turns_requests_away_when_every_slot_is_taken() {
        let response = app(0)
            .oneshot(post_run(Some("secret"), "print(1)"))
            .await
            .expect("response");
        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    }

    #[tokio::test]
    async fn refuses_with_429_once_the_daily_budget_is_spent() {
        let app = app_with_daily_runs(2, 1);
        let first = app
            .clone()
            .oneshot(post_run(Some("secret"), "print(1)"))
            .await
            .expect("response");
        assert_eq!(first.status(), StatusCode::OK);
        let second = app
            .oneshot(post_run(Some("secret"), "print(1)"))
            .await
            .expect("response");
        assert_eq!(second.status(), StatusCode::TOO_MANY_REQUESTS);
    }

    #[tokio::test]
    async fn streams_events_as_one_json_object_per_line() {
        let response = app(1)
            .oneshot(post_run(Some("secret"), "print(1)"))
            .await
            .expect("response");
        assert_eq!(response.status(), StatusCode::OK);
        let body = response
            .into_body()
            .collect()
            .await
            .expect("body")
            .to_bytes();
        let lines: Vec<RunEvent> = String::from_utf8(body.to_vec())
            .expect("utf8")
            .lines()
            .map(|line| serde_json::from_str(line).expect("event"))
            .collect();
        assert_eq!(lines.len(), 2);
        assert_eq!(
            lines[0],
            RunEvent::Stdout {
                text: "print(1)".into()
            }
        );
    }

    #[test]
    fn token_comparison_requires_equal_length_and_content() {
        assert!(constant_time_eq(b"abc", b"abc"));
        assert!(!constant_time_eq(b"abc", b"abd"));
        assert!(!constant_time_eq(b"abc", b"abcd"));
    }

    #[test]
    fn a_request_is_either_code_or_a_project_and_a_project_must_be_sound() {
        let project = |entry: &str| crate::project::Project {
            entry: entry.to_owned(),
            files: vec![crate::project::ProjectFile {
                path: "main.py".to_owned(),
                content: "print(1)".to_owned(),
            }],
        };
        let request = |code: &str, project: Option<crate::project::Project>| RunRequest {
            language: crate::language::Language::Python,
            code: code.to_owned(),
            project,
            task: Task::Run,
        };
        assert_eq!(request_problem(&request("print(1)", None), 100), None);
        assert!(request_problem(&request("", None), 100).is_some());
        assert_eq!(
            request_problem(&request("", Some(project("main.py"))), 100),
            None
        );
        assert!(request_problem(&request("print(1)", Some(project("main.py"))), 100).is_some());
        assert!(request_problem(&request("", Some(project("../main.py"))), 100).is_some());
    }
    #[test]
    fn a_check_or_timing_is_only_for_one_rust_block() {
        let rust = |task, project| RunRequest {
            language: Language::Rust,
            code: if project {
                String::new()
            } else {
                "fn main() {}".to_owned()
            },
            project: project.then(|| crate::project::Project {
                entry: "main.rs".to_owned(),
                files: vec![crate::project::ProjectFile {
                    path: "main.rs".to_owned(),
                    content: "fn main() {}".to_owned(),
                }],
            }),
            task,
        };
        assert_eq!(request_problem(&rust(Task::Bench, false), 100), None);
        assert!(request_problem(&rust(Task::Clippy, true), 100).is_some());
        let python = RunRequest {
            language: Language::Python,
            code: "print(1)".to_owned(),
            project: None,
            task: Task::Check,
        };
        assert!(request_problem(&python, 100).is_some());
    }

    #[test]
    fn tests_run_for_a_block_or_a_project_where_the_language_has_a_test_runner() {
        let request = |language, project: bool| RunRequest {
            language,
            code: if project { "" } else { "x" }.to_owned(),
            project: project.then(|| crate::project::Project {
                entry: "main.py".to_owned(),
                files: vec![crate::project::ProjectFile {
                    path: "main.py".to_owned(),
                    content: "x".to_owned(),
                }],
            }),
            task: Task::Test,
        };
        assert_eq!(
            request_problem(&request(Language::JavaScript, false), 100),
            None
        );
        assert_eq!(request_problem(&request(Language::Python, true), 100), None);
        assert!(request_problem(&request(Language::Shell, false), 100).is_some());
    }
}
