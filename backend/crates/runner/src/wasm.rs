//! The sandboxed WebAssembly tools of the assistant's contracts (docs/AGENT-WASM.md): one authenticated endpoint that calls a
//! pinned module with JSON and answers with JSON. The module code runs here, in this service, never in the API.

use std::sync::Arc;

use agent_domain::{WasmCall, WasmLimits};
use agent_wasm::{CallError, Modules};
use axum::Router;
use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::post;
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::sync::Semaphore;

use crate::service::is_authorized;

/// The most any module may be given, whatever the API asks for: this service is the last line, and trusts no limit it was sent.
pub const CEILING: WasmLimits = WasmLimits {
    fuel: 200_000_000,
    memory_kib: 16 * 1024,
    input_bytes: 1024 * 1024,
    output_bytes: 256 * 1024,
};

/// What the wasm endpoint needs.
pub struct WasmState {
    /// The installed modules and the sandbox that runs them.
    pub modules: Arc<Modules>,
    /// The secret the API presents: the same one `/run` takes.
    pub token: String,
    /// One permit per module call running at once; the rest are turned away, not queued.
    pub slots: Arc<Semaphore>,
}

/// The endpoint a call arrives at.
pub fn router(state: Arc<WasmState>) -> Router {
    Router::new()
        .route("/wasm/call", post(call))
        .route("/wasm/verify", post(verify))
        .with_state(state)
}

#[derive(Deserialize)]
struct CallRequest {
    call: WasmCall,
    input: Value,
}

/// Why a call is not run at all.
fn problem(call: &WasmCall) -> Option<String> {
    let over: Vec<String> = [
        ("fuel", call.limits.fuel, CEILING.fuel),
        (
            "memory_kib",
            call.limits.memory_kib.into(),
            CEILING.memory_kib.into(),
        ),
        (
            "input_bytes",
            call.limits.input_bytes.into(),
            CEILING.input_bytes.into(),
        ),
        (
            "output_bytes",
            call.limits.output_bytes.into(),
            CEILING.output_bytes.into(),
        ),
    ]
    .into_iter()
    .filter(|(_, own, most)| own > most)
    .map(|(name, own, most)| format!("{name} {own} is above this service's {most}"))
    .collect();
    (!over.is_empty()).then(|| over.join("; "))
}

async fn call(
    State(state): State<Arc<WasmState>>,
    headers: HeaderMap,
    axum::Json(request): axum::Json<CallRequest>,
) -> Response {
    if !is_authorized(&headers, &state.token) {
        return (
            StatusCode::UNAUTHORIZED,
            axum::Json(json!({ "error": "unauthorized" })),
        )
            .into_response();
    }
    if let Some(message) = problem(&request.call) {
        return (
            StatusCode::BAD_REQUEST,
            axum::Json(json!({ "error": message })),
        )
            .into_response();
    }
    let Ok(slot) = state.slots.clone().try_acquire_owned() else {
        return (
            StatusCode::SERVICE_UNAVAILABLE,
            axum::Json(json!({ "error": "the sandbox is busy, try again in a moment" })),
        )
            .into_response();
    };
    let modules = state.modules.clone();
    // A sandbox call is a blocking computation bounded by its fuel, so it gets a thread meant for that.
    let outcome = tokio::task::spawn_blocking(move || {
        let outcome = modules.call(&request.call, &request.input);
        drop(slot);
        outcome
    })
    .await;
    // The reply is the same envelope the API reads for any target: a status in the host's numbering and a body.
    let reply = match outcome {
        Ok(Ok(done)) => json!({ "status": 200, "body": done.value }),
        Ok(Err(error)) => reply_for(&error),
        Err(_) => json!({ "status": 500, "body": "the sandbox stopped" }),
    };
    axum::Json(reply).into_response()
}

/// Runs the tests a module's contract declares against the installed bytes: what the owner's review of the module shows.
async fn verify(
    State(state): State<Arc<WasmState>>,
    headers: HeaderMap,
    axum::Json(module): axum::Json<agent_domain::ModuleDecl>,
) -> Response {
    if !is_authorized(&headers, &state.token) {
        return (
            StatusCode::UNAUTHORIZED,
            axum::Json(json!({ "error": "unauthorized" })),
        )
            .into_response();
    }
    if let Some(message) = problem(&agent_domain::WasmCall {
        module: module.name.clone(),
        sha256: module.sha256.clone(),
        export: String::new(),
        capabilities: Default::default(),
        limits: module.limits,
    }) {
        return (
            StatusCode::BAD_REQUEST,
            axum::Json(json!({ "error": message })),
        )
            .into_response();
    }
    let Ok(slot) = state.slots.clone().try_acquire_owned() else {
        return (
            StatusCode::SERVICE_UNAVAILABLE,
            axum::Json(json!({ "error": "the sandbox is busy, try again in a moment" })),
        )
            .into_response();
    };
    let modules = state.modules.clone();
    let failures = tokio::task::spawn_blocking(move || {
        let failures = agent_wasm::verify(&modules, &module);
        drop(slot);
        failures
    })
    .await;
    match failures {
        Ok(failures) => axum::Json(json!({
            "passed": failures.is_empty(),
            "failures": failures
                .iter()
                .map(|failure| json!({ "test": failure.test, "problem": failure.problem }))
                .collect::<Vec<_>>(),
        }))
        .into_response(),
        Err(_) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            axum::Json(json!({ "error": "the sandbox stopped" })),
        )
            .into_response(),
    }
}

fn reply_for(error: &CallError) -> Value {
    json!({ "status": error.status(), "body": error.to_string() })
}

#[cfg(test)]
mod tests {
    use axum::body::Body;
    use axum::http::Request;
    use http_body_util::BodyExt;
    use tower::ServiceExt;

    use super::*;

    const PINNED: &str = "3cd9dc48a0ce079e686c69701603e741af3a356843c1de2a9792ca0119a26e65";

    fn app(slots: usize) -> Router {
        let folder = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../agent-wasm/examples/sum-numbers");
        router(Arc::new(WasmState {
            modules: Arc::new(Modules::new(agent_wasm::ModuleStore::new(folder))),
            token: "secret".into(),
            slots: Arc::new(Semaphore::new(slots)),
        }))
    }

    fn post_call(token: Option<&str>, fuel: u64) -> Request<Body> {
        let mut request = Request::post("/wasm/call").header("content-type", "application/json");
        if let Some(token) = token {
            request = request.header("authorization", format!("Bearer {token}"));
        }
        let body = json!({
            "call": {
                "module": "sum_numbers",
                "sha256": PINNED,
                "export": "run",
                "capabilities": [],
                "limits": { "fuel": fuel, "memory_kib": 128, "input_bytes": 4096, "output_bytes": 256 }
            },
            "input": { "numbers": [1, 2, 3] }
        });
        request.body(Body::from(body.to_string())).expect("request")
    }

    async fn reply(response: Response) -> Value {
        let bytes = response
            .into_body()
            .collect()
            .await
            .expect("body")
            .to_bytes();
        serde_json::from_slice(&bytes).expect("json")
    }

    #[tokio::test]
    async fn answers_a_pinned_module_call_with_its_json() {
        let response = app(1)
            .oneshot(post_call(Some("secret"), 1_000_000))
            .await
            .expect("response");
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(
            reply(response).await,
            json!({ "status": 200, "body": { "sum": 6 } })
        );
    }

    #[tokio::test]
    async fn rejects_a_call_without_the_shared_secret() {
        let response = app(1)
            .oneshot(post_call(None, 1_000_000))
            .await
            .expect("response");
        assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
        let wrong = app(1)
            .oneshot(post_call(Some("guess"), 1_000_000))
            .await
            .expect("response");
        assert_eq!(wrong.status(), StatusCode::UNAUTHORIZED);
    }

    #[tokio::test]
    async fn trusts_no_limit_above_its_own_ceiling() {
        let response = app(1)
            .oneshot(post_call(Some("secret"), CEILING.fuel + 1))
            .await
            .expect("response");
        assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    }

    #[tokio::test]
    async fn reports_a_module_that_ran_out_of_fuel_as_a_timeout() {
        let response = app(1)
            .oneshot(post_call(Some("secret"), 20))
            .await
            .expect("response");
        assert_eq!(reply(response).await["status"], json!(504));
    }

    #[tokio::test]
    async fn verifies_the_tests_a_contract_declares() {
        let module = json!({
            "name": "sum_numbers",
            "description": "Adds.",
            "sha256": PINNED,
            "audiences": ["admin"],
            "limits": { "fuel": 1000000, "memory_kib": 128, "input_bytes": 4096, "output_bytes": 256 },
            "tests": [
                { "name": "adds", "input": { "numbers": [1, 2] }, "expect": { "sum": 3 } },
                { "name": "wrong", "input": { "numbers": [1, 2] }, "expect": { "sum": 4 } }
            ]
        });
        let request = Request::post("/wasm/verify")
            .header("content-type", "application/json")
            .header("authorization", "Bearer secret")
            .body(Body::from(module.to_string()))
            .expect("request");
        let verdict = reply(app(1).oneshot(request).await.expect("response")).await;
        assert_eq!(verdict["passed"], json!(false));
        assert_eq!(verdict["failures"][0]["test"], json!("wrong"));
        assert_eq!(verdict["failures"].as_array().map(Vec::len), Some(1));
    }

    #[tokio::test]
    async fn turns_calls_away_when_every_slot_is_taken() {
        let response = app(0)
            .oneshot(post_call(Some("secret"), 1_000_000))
            .await
            .expect("response");
        assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    }
}
