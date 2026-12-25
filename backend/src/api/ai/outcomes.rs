//! The owner's accept and reject choices on AI proposals, and the table the kill criteria read them from (board A10).

use axum::Json;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::load;
use crate::api::ApiError;
use crate::api::auth::AuthUser;
use crate::domain::SmallJob;
use crate::infra::agent::assistant::Audience;
use crate::infra::ai_job_votes::{self, JobScore};
use crate::infra::ai_outcomes::{self, AgentOutcomes, KindOutcomes, Outcome};

/// How far back the table looks: the plan judges a feature on its first month.
const WINDOW_DAYS: i32 = 30;

#[derive(Deserialize)]
pub struct Decision {
    kind: String,
    outcome: Outcome,
    /// Whose work it was, when the light model did all of it.
    #[serde(default)]
    by: Option<LightWork>,
}

#[derive(Deserialize)]
struct LightWork {
    job: SmallJob,
    model: String,
}

/// `POST /admin/ai/outcomes`: one accept or reject.
pub async fn record(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(decision): Json<Decision>,
) -> Result<StatusCode, ApiError> {
    ai_outcomes::record(&pool, &decision.kind, decision.outcome).await?;
    if let Some(by) = decision.by {
        let good = decision.outcome == Outcome::Accepted;
        ai_job_votes::vote(&pool, by.job, &by.model, good).await?;
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Serialize)]
pub struct Outcomes {
    days: i32,
    kinds: Vec<KindOutcomes>,
    /// The assistant's own proposals, by the agent that made them, with what it cost.
    agents: Vec<AgentOutcomes>,
}

/// `GET /admin/ai/outcomes`: the last 30 days by kind of proposal.
pub async fn summary(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Outcomes>, ApiError> {
    Ok(Json(Outcomes {
        days: WINDOW_DAYS,
        kinds: ai_outcomes::summary(&pool, WINDOW_DAYS).await?,
        agents: ai_outcomes::by_agent(&pool, WINDOW_DAYS, Audience::Admin.agent_name()).await?,
    }))
}

/// `GET /admin/ai/jobs`: how the light model does at each kind of job, by what the owner made of its work.
pub async fn jobs(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<JobScore>>, ApiError> {
    let settings = load(&pool).await?;
    Ok(Json(ai_job_votes::scores(&pool, &settings).await?))
}

/// `POST /admin/ai/jobs/{job}/give-back`: the light model starts on this kind of job again.
pub async fn give_back(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(job): Path<SmallJob>,
) -> Result<StatusCode, ApiError> {
    ai_job_votes::give_back(&pool, job).await?;
    Ok(StatusCode::NO_CONTENT)
}
