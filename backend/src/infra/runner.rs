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
