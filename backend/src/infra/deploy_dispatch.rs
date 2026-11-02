//! Optional second way to deploy: ask GitHub Actions to run the CI workflow on master, whose deploy job then ships it.
//!
//! Needs a token with the `actions: write` permission on the repository. It can only deploy master's latest commit,
//! which is why the host-side agent (`infra::deploy_agent`) is the primary route.

use std::time::Duration;

const WORKFLOW_FILE: &str = "ci.yml";
const BRANCH: &str = "master";

#[derive(Debug, thiserror::Error)]
pub enum DispatchError {
    #[error("GitHub could not be reached: {0}")]
    Unreachable(String),
    #[error("GitHub refused the request ({0}); check the token's Actions permission")]
    Refused(u16),
}

#[derive(Clone)]
pub struct GithubDeployTrigger {
    http: reqwest::Client,
    token: String,
    repository: String,
}

impl GithubDeployTrigger {
    /// `None` unless `GITHUB_DEPLOY_TOKEN` is set.
    pub fn from_env() -> Option<Self> {
        let (token, repository) = crate::config::github_deploy_target()?;
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(15))
            .build()
            .ok()?;
        Some(Self {
            http,
            token,
            repository,
        })
    }

    pub fn repository(&self) -> &str {
        &self.repository
    }

    pub async fn run_ci_and_deploy(&self) -> Result<(), DispatchError> {
        let response = self
            .http
            .post(format!(
                "https://api.github.com/repos/{}/actions/workflows/{WORKFLOW_FILE}/dispatches",
                self.repository
            ))
            .bearer_auth(&self.token)
            .header("Accept", "application/vnd.github+json")
            .header("X-GitHub-Api-Version", "2022-11-28")
            .header("User-Agent", "genuine-dev-deploy")
            .json(&serde_json::json!({ "ref": BRANCH }))
            .send()
            .await
            .map_err(|error| DispatchError::Unreachable(error.without_url().to_string()))?;
        match response.status() {
            status if status.is_success() => Ok(()),
            status => Err(DispatchError::Refused(status.as_u16())),
        }
    }
}
