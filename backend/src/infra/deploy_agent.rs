//! Client for the host-side deploy agent (`deploy/agent/deploy_agent.py`).
//!
//! The agent runs on the VM outside Docker and is the only thing that can start a deploy. The API reaches it over a
//! unix socket that is bind-mounted into the container, so the container never gets the Docker socket.

use std::path::PathBuf;
use std::time::Duration;

use serde::{Deserialize, Serialize};

/// Why a call to the agent did not give an answer.
#[derive(Debug, thiserror::Error)]
pub enum DeployAgentError {
    #[error("the deploy agent could not be reached: {0}")]
    Unreachable(String),
    /// The agent answered but refused; `code` is its stable error name (`busy`, `unknown_ref`, ...).
    #[error("{message}")]
    Refused {
        status: u16,
        code: String,
        message: String,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct DeployRecord {
    pub id: String,
    /// `deploy` or `rollback`.
    pub action: String,
    pub sha: String,
    pub requested_by: String,
    pub started_at: String,
    pub finished_at: Option<String>,
    pub exit_code: Option<i32>,
    /// `running`, `succeeded`, `failed` or `interrupted`.
    pub status: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentState {
    pub head: Option<String>,
    pub previous_release: Option<String>,
    pub busy: bool,
    pub current: Option<DeployRecord>,
    pub history: Vec<DeployRecord>,
    /// Whether the agent deploys new commits on master by itself. Absent from agents older than the switch.
    #[serde(default)]
    pub auto: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpstreamCommit {
    pub sha: String,
    pub author: String,
    pub committed_at: String,
    pub subject: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Upstream {
    pub head: Option<String>,
    pub latest: Option<String>,
    pub behind: u32,
    pub commits: Vec<UpstreamCommit>,
    pub fetch_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogChunk {
    pub offset: u64,
    pub text: String,
    pub finished: bool,
    pub status: String,
}

#[derive(Debug, Deserialize)]
struct AgentRefusal {
    error: String,
    message: String,
}

#[derive(Clone)]
pub struct DeployAgentClient {
    http: reqwest::Client,
    token: String,
}

impl DeployAgentClient {
    /// `None` unless `DEPLOY_AGENT_TOKEN` is set: the admin UI then says the agent is not set up.
    pub fn from_env() -> Option<Self> {
        let (socket, token) = crate::config::deploy_agent_endpoint()?;
        Self::new(socket, token)
    }

    fn new(socket: PathBuf, token: String) -> Option<Self> {
        let http = reqwest::Client::builder()
            .unix_socket(socket)
            .connect_timeout(Duration::from_secs(2))
            .timeout(Duration::from_secs(20))
            .build()
            .ok()?;
        Some(Self { http, token })
    }

    pub async fn state(&self) -> Result<AgentState, DeployAgentError> {
        self.get("/v1/state").await
    }

    pub async fn upstream(&self) -> Result<Upstream, DeployAgentError> {
        self.get("/v1/upstream").await
    }

    pub async fn log(&self, deploy_id: &str, offset: u64) -> Result<LogChunk, DeployAgentError> {
        self.get(&format!("/v1/deploys/{deploy_id}/log?offset={offset}"))
            .await
    }

    /// `reference` is `latest` or a commit sha for a deploy, and unused for a rollback.
    pub async fn start(
        &self,
        action: &str,
        reference: Option<&str>,
        requested_by: &str,
    ) -> Result<DeployRecord, DeployAgentError> {
        let response = self
            .http
            .post(self.url("/v1/deploys"))
            .bearer_auth(&self.token)
            .json(&serde_json::json!({
                "action": action,
                "ref": reference,
                "requested_by": requested_by,
            }))
            .send()
            .await
            .map_err(unreachable)?;
        Self::decode(response).await
    }

    pub async fn set_auto(&self, on: bool) -> Result<(), DeployAgentError> {
        let response = self
            .http
            .post(self.url("/v1/auto"))
            .bearer_auth(&self.token)
            .json(&serde_json::json!({ "on": on }))
            .send()
            .await
            .map_err(unreachable)?;
        Self::decode::<serde_json::Value>(response)
            .await
            .map(|_| ())
    }

    fn url(&self, path: &str) -> String {
        format!("http://deploy-agent{path}")
    }

    async fn get<T: serde::de::DeserializeOwned>(&self, path: &str) -> Result<T, DeployAgentError> {
        let response = self
            .http
            .get(self.url(path))
            .bearer_auth(&self.token)
            .send()
            .await
            .map_err(unreachable)?;
        Self::decode(response).await
    }

    async fn decode<T: serde::de::DeserializeOwned>(
        response: reqwest::Response,
    ) -> Result<T, DeployAgentError> {
        let status = response.status();
        if status.is_success() {
            return response.json().await.map_err(unreachable);
        }
        let refusal = response.json::<AgentRefusal>().await.ok();
        Err(DeployAgentError::Refused {
            status: status.as_u16(),
            code: refusal
                .as_ref()
                .map_or_else(|| "refused".to_owned(), |r| r.error.clone()),
            message: refusal.map_or_else(
                || format!("the deploy agent answered {status}"),
                |r| r.message,
            ),
        })
    }
}

/// Strips the request URL from the message: it names the socket and says nothing the admin can act on.
fn unreachable(error: reqwest::Error) -> DeployAgentError {
    DeployAgentError::Unreachable(error.without_url().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::UnixListener;

    /// Answers one request on a unix socket with a canned response and hands back the raw request text.
    async fn serve_once(
        socket: PathBuf,
        status_line: &'static str,
        body: &'static str,
    ) -> tokio::task::JoinHandle<String> {
        let listener = UnixListener::bind(socket).expect("bind test socket");
        tokio::spawn(async move {
            let (mut stream, _) = listener.accept().await.expect("accept");
            let mut buffer = vec![0u8; 4096];
            let read = stream.read(&mut buffer).await.expect("read request");
            let response = format!(
                "HTTP/1.1 {status_line}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            );
            stream.write_all(response.as_bytes()).await.expect("write");
            String::from_utf8_lossy(&buffer[..read]).into_owned()
        })
    }

    /// A socket path in its own directory, short enough for the platform's unix socket limit.
    fn fresh_socket() -> PathBuf {
        let dir = std::env::temp_dir().join(format!("da-{}", uuid::Uuid::now_v7().simple()));
        std::fs::create_dir_all(&dir).expect("create socket dir");
        dir.join("agent.sock")
    }

    fn client_for(socket: PathBuf) -> (DeployAgentClient, PathBuf) {
        let client = DeployAgentClient::new(socket.clone(), "t".repeat(40)).expect("client");
        (client, socket)
    }

    #[tokio::test]
    async fn sends_the_token_and_reads_the_agents_state() {
        let (client, socket) = client_for(fresh_socket());
        let request = serve_once(
            socket,
            "200 OK",
            r#"{"head":"abc","previous_release":null,"busy":false,"current":null,"history":[]}"#,
        )
        .await;

        let state = client.state().await.expect("state");

        assert!(!state.busy);
        let raw = request.await.expect("request").to_lowercase();
        assert!(raw.contains(&format!("authorization: bearer {}", "t".repeat(40))));
    }

    #[tokio::test]
    async fn switching_auto_deploy_tells_the_agent_which_way() {
        let (client, socket) = client_for(fresh_socket());
        let request = serve_once(socket, "200 OK", r#"{"auto":true}"#).await;

        client.set_auto(true).await.expect("switched");

        let raw = request.await.expect("request");
        assert!(raw.starts_with("POST /v1/auto "), "{raw}");
        assert!(raw.ends_with(r#"{"on":true}"#), "{raw}");
    }

    #[tokio::test]
    async fn reports_the_agents_refusal_with_its_code() {
        let (client, socket) = client_for(fresh_socket());
        serve_once(
            socket,
            "409 Conflict",
            r#"{"error":"busy","message":"A deploy is already running."}"#,
        )
        .await;

        let error = client
            .start("deploy", Some("latest"), "owner")
            .await
            .expect_err("busy");

        assert!(
            matches!(error, DeployAgentError::Refused { status: 409, ref code, .. } if code == "busy")
        );
    }

    #[tokio::test]
    async fn a_missing_socket_is_unreachable_not_a_panic() {
        let (client, _) = client_for(fresh_socket());

        let error = client.state().await.expect_err("nothing listens");

        assert!(matches!(error, DeployAgentError::Unreachable(_)));
    }
}
