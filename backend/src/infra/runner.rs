//! Client for the sandbox runner service (`crates/runner`), the only thing that touches Docker.

use std::time::Duration;

use runner::RunRequest;

/// Why the runner did not start a run.
#[derive(Debug, thiserror::Error)]
pub enum RunnerError {
    /// Every sandbox slot is taken; the reader can try again in a moment.
    #[error("the sandbox is busy")]
    Busy,
    #[error("the runner could not be reached or refused the request: {0}")]
    Unavailable(String),
}

#[derive(Clone)]
pub struct RunnerClient {
    http: reqwest::Client,
    base_url: String,
    token: String,
}

impl RunnerClient {
    /// `None` unless both `RUNNER_URL` and `RUNNER_TOKEN` are set.
    pub fn from_env() -> Option<Self> {
        let (base_url, token) = crate::config::runner_endpoint()?;
        let http = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(3))
            // Longer than the slowest language's budget, so the runner's own timeout decides.
            .timeout(Duration::from_secs(60))
            .build()
            .ok()?;
        Some(Self {
            http,
            base_url,
            token,
        })
    }

    /// Starts a run and returns the runner's NDJSON response to be relayed as it arrives.
    pub async fn start(&self, request: &RunRequest) -> Result<reqwest::Response, RunnerError> {
        let response = self
            .http
            .post(format!("{}/run", self.base_url))
            .bearer_auth(&self.token)
            .json(request)
            .send()
            .await
            .map_err(|error| RunnerError::Unavailable(error.to_string()))?;
        match response.status() {
            status if status.is_success() => Ok(response),
            reqwest::StatusCode::SERVICE_UNAVAILABLE => Err(RunnerError::Busy),
            status => Err(RunnerError::Unavailable(format!(
                "runner answered {status}"
            ))),
        }
    }
}

impl std::fmt::Debug for RunnerClient {
    /// Names the service and never the token.
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("RunnerClient")
            .field("base_url", &self.base_url)
            .finish_non_exhaustive()
    }
}

impl RunnerClient {
    /// Calls a pinned module in the runner's sandbox (docs/AGENT-WASM.md). The runner answers with an envelope of a status and a
    /// body in the numbering `agent-domain` reads for any target; a busy or unreachable runner is reported the same way.
    pub async fn call_wasm(
        &self,
        call: &agent_domain::WasmCall,
        input: serde_json::Value,
    ) -> Result<agent_domain::Response, String> {
        let response = self
            .http
            .post(format!("{}/wasm/call", self.base_url))
            .bearer_auth(&self.token)
            .json(&serde_json::json!({ "call": call, "input": input }))
            .send()
            .await
            .map_err(|error| format!("the sandbox runner could not be reached: {error}"))?;
        let status = response.status();
        if status == reqwest::StatusCode::SERVICE_UNAVAILABLE {
            return Ok(agent_domain::Response {
                status: 503,
                body: serde_json::Value::String(
                    "the sandbox is busy, try again in a moment".into(),
                ),
            });
        }
        if status == reqwest::StatusCode::NOT_FOUND {
            return Err(
                "the sandbox runner has no wasm tools installed (RUNNER_WASM_DIR is not set there)"
                    .into(),
            );
        }
        if !status.is_success() {
            return Err(format!("the sandbox runner answered {status}"));
        }
        let envelope: serde_json::Value = response
            .json()
            .await
            .map_err(|error| format!("the sandbox runner's answer was not JSON: {error}"))?;
        let code = envelope
            .get("status")
            .and_then(serde_json::Value::as_u64)
            .and_then(|code| u16::try_from(code).ok())
            .ok_or("the sandbox runner's answer had no status")?;
        Ok(agent_domain::Response {
            status: code,
            body: envelope.get("body").cloned().unwrap_or_default(),
        })
    }
}
