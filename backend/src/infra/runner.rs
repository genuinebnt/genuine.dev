//! Client for the sandbox runner service (`crates/runner`), the only thing that touches Docker.

use std::time::Duration;

use runner::{RunEvent, RunRequest};

use crate::app::ports::{CodeRunError, CodeRunner, RunReport};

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
        Self::new(base_url, token)
    }

    /// A client for the runner at `base_url`, which expects `token` as its bearer secret.
    pub fn new(base_url: String, token: String) -> Option<Self> {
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

/// The most output a collected run keeps; the runner stops a program at its own cap long before this, so it only
/// guards memory against a runner that misbehaves.
const MAX_COLLECTED_BYTES: usize = 1 << 20;

impl CodeRunner for RunnerClient {
    async fn run(&self, request: &RunRequest) -> Result<RunReport, CodeRunError> {
        let response = self.start(request).await.map_err(|error| match error {
            RunnerError::Busy => CodeRunError::Busy,
            RunnerError::Unavailable(reason) => CodeRunError::Unavailable(reason),
        })?;
        let body = response
            .bytes()
            .await
            .map_err(|error| CodeRunError::Unavailable(error.to_string()))?;
        report_from_ndjson(&body)
    }
}

/// Folds the runner's NDJSON events into one report. A response that ends without `finished` or `failed` means the
/// runner went away mid-run, which is not a result.
fn report_from_ndjson(body: &[u8]) -> Result<RunReport, CodeRunError> {
    let mut stdout = String::new();
    let mut stderr = String::new();
    for line in body.split(|byte| *byte == b'\n').filter(|l| !l.is_empty()) {
        let Ok(event) = serde_json::from_slice::<RunEvent>(line) else {
            continue;
        };
        match event {
            RunEvent::Stdout { text } if stdout.len() < MAX_COLLECTED_BYTES => {
                stdout.push_str(&text)
            }
            RunEvent::Stderr { text } if stderr.len() < MAX_COLLECTED_BYTES => {
                stderr.push_str(&text)
            }
            RunEvent::Stdout { .. } | RunEvent::Stderr { .. } => {}
            RunEvent::Finished {
                exit_code,
                timed_out,
                output_truncated,
                duration_ms,
            } => {
                return Ok(RunReport {
                    stdout,
                    stderr,
                    exit_code,
                    timed_out,
                    output_truncated,
                    duration_ms,
                });
            }
            RunEvent::Failed { message } => return Err(CodeRunError::SandboxFailed(message)),
        }
    }
    Err(CodeRunError::Unavailable(
        "the runner stopped answering before the run finished".to_owned(),
    ))
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;
    use std::time::Duration;

    use render::runnable_entries;
    use runner::budget::DailyBudget;
    use runner::execute::Executor;
    use runner::service::{RunnerState, router};
    use tokio::sync::{Semaphore, mpsc};

    use super::*;
    use crate::app::code_check::{Status, test_block};

    #[test]
    fn events_fold_into_the_report_in_order() {
        let body = concat!(
            "{\"event\":\"stdout\",\"text\":\"a\\n\"}\n",
            "{\"event\":\"stderr\",\"text\":\"warn\\n\"}\n",
            "{\"event\":\"stdout\",\"text\":\"b\\n\"}\n",
            "{\"event\":\"finished\",\"exit_code\":0,\"timed_out\":false,\"output_truncated\":false,\"duration_ms\":310}\n",
        );
        let report = report_from_ndjson(body.as_bytes()).expect("finished");
        assert_eq!(
            (report.stdout.as_str(), report.stderr.as_str()),
            ("a\nb\n", "warn\n")
        );
        assert!(report.succeeded());
        assert_eq!(report.duration_ms, 310);
    }

    #[test]
    fn a_failed_event_is_the_sandbox_failing_not_the_program() {
        let body = "{\"event\":\"failed\",\"message\":\"image missing\"}\n";
        assert_eq!(
            report_from_ndjson(body.as_bytes()),
            Err(CodeRunError::SandboxFailed("image missing".to_owned()))
        );
    }

    #[test]
    fn a_response_cut_off_before_the_end_is_no_result() {
        let body = "{\"event\":\"stdout\",\"text\":\"a\"}\n";
        assert!(matches!(
            report_from_ndjson(body.as_bytes()),
            Err(CodeRunError::Unavailable(_))
        ));
    }

    /// Stands in for Docker: prints the program's own text, fails on `panic`, and takes a moment so a
    /// second request arriving meanwhile finds the one slot taken.
    struct EchoSandbox;

    impl Executor for EchoSandbox {
        async fn run(&self, request: RunRequest, events: mpsc::Sender<RunEvent>) {
            tokio::time::sleep(Duration::from_millis(60)).await;
            let panics = request.code.contains("panic");
            let _ = events
                .send(if panics {
                    RunEvent::Stderr {
                        text: "panicked at line 9\n".to_owned(),
                    }
                } else {
                    RunEvent::Stdout {
                        text: request.code.clone(),
                    }
                })
                .await;
            let _ = events
                .send(RunEvent::Finished {
                    exit_code: Some(if panics { 101 } else { 0 }),
                    timed_out: false,
                    output_truncated: false,
                    duration_ms: 60,
                })
                .await;
        }
    }

    /// The real runner service (its router, auth, slots and 503) over a socket, with `EchoSandbox` behind it.
    async fn stub_runner(slots: usize) -> RunnerClient {
        let app = router(Arc::new(RunnerState {
            executor: EchoSandbox,
            token: "secret".to_owned(),
            slots: Arc::new(Semaphore::new(slots)),
            max_code_bytes: 4_096,
            daily_budget: DailyBudget::new(1_000),
        }));
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
            .await
            .expect("bind");
        let address = listener.local_addr().expect("address");
        tokio::spawn(async move { axum::serve(listener, app).await });
        RunnerClient::new(format!("http://{address}"), "secret".to_owned()).expect("client")
    }

    const PAGE: &str = "```py run=\"true\"\nhello\n```\n\n```output\nhello\n```\n\n```py run=\"true\"\npanic\n```\n";

    #[tokio::test]
    async fn testing_a_draft_against_a_runner_speaking_the_real_protocol() {
        let runner = stub_runner(2).await;
        let entries = runnable_entries(PAGE);
        let passing = test_block(&runner, 0, &entries[0], Duration::from_millis(20)).await;
        assert_eq!(passing.tested.status, Status::Passed, "{passing:?}");
        assert_eq!(passing.tested.runs.len(), 2);
        let failing = test_block(&runner, 1, &entries[1], Duration::from_millis(20)).await;
        assert_eq!(failing.tested.status, Status::Failed);
        assert_eq!(failing.tested.runs[0].exit_code, Some(101));
    }

    #[tokio::test]
    async fn a_one_slot_runner_turns_the_second_caller_away_and_waiting_gets_it_through() {
        let runner = stub_runner(1).await;
        let request = RunRequest {
            language: runner::Language::Python,
            code: "hi".to_owned(),
            project: None,
            task: runner::Task::Run,
        };
        let (first, second) = tokio::join!(runner.run(&request), runner.run(&request));
        let results = [first, second];
        assert_eq!(
            results
                .iter()
                .filter(|r| matches!(r, Err(CodeRunError::Busy)))
                .count(),
            1,
            "{results:?}"
        );

        let entries = runnable_entries(PAGE);
        let (a, b) = tokio::join!(
            test_block(&runner, 0, &entries[0], Duration::from_millis(40)),
            test_block(&runner, 0, &entries[0], Duration::from_millis(40)),
        );
        assert_eq!(
            (a.tested.status, b.tested.status),
            (Status::Passed, Status::Passed)
        );
    }

    #[tokio::test]
    async fn a_wrong_secret_is_unavailable_not_a_result() {
        let runner = stub_runner(1).await;
        let wrong = RunnerClient::new(runner.base_url.clone(), "guess".to_owned()).expect("client");
        let entries = runnable_entries(PAGE);
        let outcome = test_block(&wrong, 0, &entries[0], Duration::ZERO).await;
        assert_eq!(outcome.tested.status, Status::Unavailable);
    }
}
