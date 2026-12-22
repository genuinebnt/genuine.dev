//! Deploying from Settings without logging in to the server: ask GitHub Actions to run the CI workflow on master,
//! whose deploy job then ships it.
//!
//! The owner saves a token with `actions: write` on the repository in Settings → Deploy; it is kept sealed
//! (`infra::secret_box`). This route only ships master's latest commit. The host-side agent
//! (`infra::deploy_agent`) adds a live log, a chosen commit and roll back.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::error::AppError;
use crate::infra::secret_box;

/// The `site_settings` key the sealed token is kept under.
pub const SETTINGS_KEY: &str = "deploy_github";
const API_BASE: &str = "https://api.github.com";
const WORKFLOW_FILE: &str = "ci.yml";
const BRANCH: &str = "master";
const TOKEN_LENGTH: std::ops::RangeInclusive<usize> = 20..=255;

#[derive(Debug, thiserror::Error)]
pub enum DispatchError {
    #[error("GitHub could not be reached: {0}")]
    Unreachable(String),
    #[error("GitHub refused the request ({0}); check the token's Actions permission")]
    Refused(u16),
}

#[derive(Serialize, Deserialize)]
struct StoredToken {
    sealed: String,
    hint: String,
}

async fn stored_token(pool: &PgPool) -> Result<Option<StoredToken>, AppError> {
    let value: Option<serde_json::Value> =
        sqlx::query_scalar("select value from site_settings where key = $1")
            .bind(SETTINGS_KEY)
            .fetch_optional(pool)
            .await?;
    Ok(value.and_then(|value| serde_json::from_value(value).ok()))
}

/// The last four characters of the saved token, or `None` when none is saved.
pub async fn token_hint(pool: &PgPool) -> Result<Option<String>, AppError> {
    Ok(stored_token(pool).await?.map(|stored| stored.hint))
}

/// Seals and stores a token, replacing any earlier one.
pub async fn save_token(pool: &PgPool, token: &str) -> Result<(), AppError> {
    let token = token.trim();
    if !TOKEN_LENGTH.contains(&token.len()) || !token.bytes().all(|b| b.is_ascii_graphic()) {
        return Err(AppError::Validation(
            "that does not look like a GitHub token; paste the whole token".to_owned(),
        ));
    }
    let stored = StoredToken {
        sealed: secret_box::seal(token)?,
        hint: token[token.len() - 4..].to_owned(),
    };
    sqlx::query(
        "insert into site_settings (key, value) values ($1, $2) \
         on conflict (key) do update set value = excluded.value, updated_at = now()",
    )
    .bind(SETTINGS_KEY)
    .bind(serde_json::json!(stored))
    .execute(pool)
    .await?;
    Ok(())
}

pub async fn remove_token(pool: &PgPool) -> Result<(), AppError> {
    sqlx::query("delete from site_settings where key = $1")
        .bind(SETTINGS_KEY)
        .execute(pool)
        .await?;
    Ok(())
}

/// A trigger using the saved token, or `None` when none is saved.
pub async fn saved_trigger(
    pool: &PgPool,
    repository: &str,
) -> Result<Option<GithubDeployTrigger>, AppError> {
    let Some(stored) = stored_token(pool).await? else {
        return Ok(None);
    };
    let token = secret_box::open(&stored.sealed)?;
    Ok(Some(GithubDeployTrigger::new(repository, &token)?))
}

pub struct GithubDeployTrigger {
    http: reqwest::Client,
    api_base: String,
    token: String,
    repository: String,
}

impl GithubDeployTrigger {
    pub fn new(repository: &str, token: &str) -> Result<Self, AppError> {
        let http = reqwest::Client::builder()
            .timeout(Duration::from_secs(15))
            .build()
            .map_err(|error| AppError::Config(format!("HTTP client: {error}")))?;
        Ok(Self {
            http,
            api_base: API_BASE.to_owned(),
            token: token.to_owned(),
            repository: repository.to_owned(),
        })
    }

    /// Sends the requests somewhere other than GitHub, for tests.
    pub fn at(mut self, api_base: &str) -> Self {
        self.api_base = api_base.to_owned();
        self
    }

    pub async fn run_ci_and_deploy(&self) -> Result<(), DispatchError> {
        let response = self
            .http
            .post(format!(
                "{}/repos/{}/actions/workflows/{WORKFLOW_FILE}/dispatches",
                self.api_base, self.repository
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
