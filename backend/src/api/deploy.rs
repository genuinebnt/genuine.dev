//! The admin Deploy panel's API: what is live, what is waiting on master, and the buttons that ship or roll back.
//!
//! Starting anything needs the owner's passphrase again and is rate-limited; the audit middleware records each
//! `POST /api/admin/deploys/{target}` (the target is part of the logged path). "Deploy latest" runs through GitHub
//! Actions with the token saved here (`infra::deploy_dispatch`), so it needs no login to the server; the host-side
//! agent (`infra::deploy_agent`), when installed, adds a log, a chosen commit and roll back.

use std::time::Duration;

use axum::Json;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::api::auth::{AuthUser, confirm_passphrase};
use crate::api::state::AppState;
use crate::config;
use crate::infra::deploy_agent::{
    AgentState, DeployAgentClient, DeployAgentError, LogChunk, Upstream,
};
use crate::infra::deploy_dispatch;

/// A deploy takes minutes and restarts the site; this stops a stuck script or a stolen token from looping.
const STARTS_PER_HOUR: usize = 6;
const SHORTEST_SHA: usize = 7;
const LONGEST_SHA: usize = 40;

/// What a start request asks for, parsed from the URL segment.
#[derive(Debug, PartialEq, Eq)]
enum DeployTarget {
    Latest,
    Commit(String),
    Rollback,
}

impl DeployTarget {
    fn parse(segment: &str) -> Option<Self> {
        match segment {
            "latest" => Some(Self::Latest),
            "rollback" => Some(Self::Rollback),
            sha if (SHORTEST_SHA..=LONGEST_SHA).contains(&sha.len())
                && sha
                    .bytes()
                    .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)) =>
            {
                Some(Self::Commit(sha.to_owned()))
            }
            _ => None,
        }
    }
}

#[derive(Serialize)]
#[serde(tag = "status", rename_all = "snake_case")]
enum AgentAvailability {
    Ready,
    NotConfigured,
    Unreachable { reason: String },
}

/// The GitHub Actions route: where it runs, and whether a token is saved for it.
#[derive(Serialize)]
pub struct GithubRoute {
    repository: String,
    /// The saved token's last four characters; `None` when no token is saved.
    token_hint: Option<String>,
}

async fn github_route(pool: &PgPool) -> Result<GithubRoute, ApiError> {
    Ok(GithubRoute {
        repository: config::github_deploy_repository(),
        token_hint: deploy_dispatch::token_hint(pool).await?,
    })
}

#[derive(Serialize)]
pub struct DeployOverview {
    agent: AgentAvailability,
    github: GithubRoute,
    /// The commit this server was built from, known even without the agent.
    build: Option<String>,
    state: Option<AgentState>,
    upstream: Option<Upstream>,
}

/// `GET /api/admin/deploy`: everything the panel draws, in one round trip.
pub async fn overview(
    _user: AuthUser,
    State(agent): State<Option<DeployAgentClient>>,
    State(pool): State<PgPool>,
) -> Result<Json<DeployOverview>, ApiError> {
    let github = github_route(&pool).await?;
    let build = config::build_sha();
    let Some(agent) = agent else {
        return Ok(Json(DeployOverview {
            agent: AgentAvailability::NotConfigured,
            github,
            build,
            state: None,
            upstream: None,
        }));
    };
    let (state, upstream) = tokio::join!(agent.state(), agent.upstream());
    let (availability, state) = match state {
        Ok(state) => (AgentAvailability::Ready, Some(state)),
        Err(error) => (
            AgentAvailability::Unreachable {
                reason: error.to_string(),
            },
            None,
        ),
    };
    Ok(Json(DeployOverview {
        agent: availability,
        github,
        build,
        state,
        upstream: upstream.ok(),
    }))
}

#[derive(Deserialize)]
pub struct AutoRequest {
    on: bool,
    passphrase: String,
}

/// `PUT /api/admin/deploy/auto`: whether the agent ships new commits on master by itself. Asks for the passphrase
/// because it decides what reaches production from now on.
pub async fn set_auto(
    user: AuthUser,
    State(app): State<AppState>,
    headers: HeaderMap,
    Json(body): Json<AutoRequest>,
) -> Result<StatusCode, ApiError> {
    confirm_passphrase(
        &app.pool,
        &app.login_guard,
        &headers,
        &user,
        &body.passphrase,
    )
    .await?;
    let agent = app.deploy_agent.ok_or_else(agent_not_set_up)?;
    agent.set_auto(body.on).await.map_err(agent_failure)?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
pub struct TokenRequest {
    token: String,
}

/// `PUT /api/admin/deploy/token`: seal and keep the GitHub token. It is never sent back.
pub async fn save_token(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(body): Json<TokenRequest>,
) -> Result<Json<GithubRoute>, ApiError> {
    deploy_dispatch::save_token(&pool, &body.token).await?;
    Ok(Json(github_route(&pool).await?))
}

/// `DELETE /api/admin/deploy/token`
pub async fn remove_token(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<GithubRoute>, ApiError> {
    deploy_dispatch::remove_token(&pool).await?;
    Ok(Json(github_route(&pool).await?))
}

#[derive(Deserialize)]
pub struct LogQuery {
    #[serde(default)]
    offset: u64,
}

/// `GET /api/admin/deploys/{id}/log?offset=N`: the deploy's output from byte `offset`, for the live tail.
pub async fn log(
    _user: AuthUser,
    State(agent): State<Option<DeployAgentClient>>,
    Path(id): Path<String>,
    Query(query): Query<LogQuery>,
) -> Result<Json<LogChunk>, ApiError> {
    let agent = agent.ok_or_else(agent_not_set_up)?;
    Ok(Json(
        agent.log(&id, query.offset).await.map_err(agent_failure)?,
    ))
}

#[derive(Deserialize)]
pub struct StartRequest {
    passphrase: String,
    /// `github` runs the CI workflow instead of the host agent; only "latest" supports it.
    #[serde(default)]
    via: Route,
}

#[derive(Deserialize, Default, PartialEq, Eq, Clone, Copy)]
#[serde(rename_all = "snake_case")]
enum Route {
    #[default]
    Agent,
    Github,
}

#[derive(Serialize)]
pub struct Started {
    /// The agent's deploy id to follow with the log endpoint; `None` for a GitHub dispatch, which has no log here.
    deploy_id: Option<String>,
}

/// `POST /api/admin/deploys/{target}`: `latest`, a commit sha, or `rollback`.
pub async fn start(
    user: AuthUser,
    State(app): State<AppState>,
    headers: HeaderMap,
    Path(segment): Path<String>,
    Json(body): Json<StartRequest>,
) -> Result<(StatusCode, Json<Started>), ApiError> {
    let target = DeployTarget::parse(&segment)
        .ok_or_else(|| ApiError::BadRequest("expected latest, rollback or a commit sha".into()))?;
    confirm_passphrase(
        &app.pool,
        &app.login_guard,
        &headers,
        &user,
        &body.passphrase,
    )
    .await?;
    app.rate_limiter
        .check("deploy-start", STARTS_PER_HOUR, Duration::from_secs(3600))
        .map_err(|retry_after| ApiError::TooManyRequests { retry_after })?;

    if body.via == Route::Github {
        if target != DeployTarget::Latest {
            return Err(ApiError::BadRequest(
                "GitHub can only deploy the latest master".into(),
            ));
        }
        let trigger =
            deploy_dispatch::saved_trigger(&app.pool, &config::github_deploy_repository())
                .await?
                .ok_or_else(|| {
                    ApiError::Unavailable("add a GitHub token in Settings → Deploy first".into())
                })?;
        trigger.run_ci_and_deploy().await.map_err(|error| {
            tracing::warn!(%error, "GitHub deploy dispatch failed");
            ApiError::Unavailable(error.to_string())
        })?;
        return Ok((StatusCode::ACCEPTED, Json(Started { deploy_id: None })));
    }

    let agent = app.deploy_agent.ok_or_else(agent_not_set_up)?;
    let record = match &target {
        DeployTarget::Rollback => agent.start("rollback", None, "owner").await,
        DeployTarget::Latest => agent.start("deploy", Some("latest"), "owner").await,
        DeployTarget::Commit(sha) => agent.start("deploy", Some(sha), "owner").await,
    }
    .map_err(agent_failure)?;
    Ok((
        StatusCode::ACCEPTED,
        Json(Started {
            deploy_id: Some(record.id),
        }),
    ))
}

fn agent_not_set_up() -> ApiError {
    ApiError::Unavailable("the deploy agent is not set up (DEPLOY_AGENT_TOKEN)".into())
}

fn agent_failure(error: DeployAgentError) -> ApiError {
    match error {
        DeployAgentError::Unreachable(reason) => {
            tracing::warn!(%reason, "deploy agent unreachable");
            ApiError::Unavailable("the deploy agent is not answering".into())
        }
        DeployAgentError::Refused { code, message, .. } if code == "busy" => {
            ApiError::Conflict(message)
        }
        DeployAgentError::Refused {
            status, message, ..
        } if status < 500 => ApiError::BadRequest(message),
        DeployAgentError::Refused { message, .. } => ApiError::Unavailable(message),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_the_three_kinds_of_target() {
        assert_eq!(DeployTarget::parse("latest"), Some(DeployTarget::Latest));
        assert_eq!(
            DeployTarget::parse("rollback"),
            Some(DeployTarget::Rollback)
        );
        assert_eq!(
            DeployTarget::parse("2567361"),
            Some(DeployTarget::Commit("2567361".into()))
        );
    }

    #[test]
    fn refuses_anything_that_is_not_a_hex_sha() {
        for bad in [
            "",
            "master",
            "abc12",
            "2567361z",
            "--upload-pack=x",
            "ABCDEF1",
        ] {
            assert_eq!(DeployTarget::parse(bad), None, "{bad}");
        }
        assert_eq!(DeployTarget::parse(&"a".repeat(41)), None);
    }

    #[test]
    fn a_busy_agent_is_a_conflict_and_an_unreachable_one_is_unavailable() {
        let busy = DeployAgentError::Refused {
            status: 409,
            code: "busy".into(),
            message: "A deploy is already running.".into(),
        };
        assert!(matches!(agent_failure(busy), ApiError::Conflict(_)));
        let down = DeployAgentError::Unreachable("connection refused".into());
        assert!(matches!(agent_failure(down), ApiError::Unavailable(_)));
    }
}
