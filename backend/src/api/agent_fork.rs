//! Going on from a step of an answer that is over (docs/AGENT-PLAN.md §15, §56).

use agent_core::{EffectClass, Run, RunId, fold};
use agent_runtime::capacity::Class;
use agent_runtime::hub::Hub;
use axum::extract::{Path, State};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::agent::{call_of, follow_run, not_launched};
use super::ai::load;
use super::auth::AuthUser;
use super::{ApiError, AppState};
use crate::domain::AiFeature;
use crate::infra::agent::assistant::{self, Audience};
use crate::infra::agent::chat_mode::ChatMode;
use crate::infra::agent::dials::Standing;
use crate::infra::agent::fork;
use crate::infra::agent::quota;
use crate::infra::agent::{run_index, threads};
use crate::infra::ai_usage;

const FORK: &str = "/admin/agent/runs/{id}/fork";
const STEPS: &str = "/admin/agent/runs/{id}/steps";

/// The steps of an answer that is over, and the new run that begins at one of them.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route(FORK, post(fork_run))
        .route(STEPS, get(steps))
}

/// What an answer of the owner's did, for a conversation opened after it ended.
async fn steps(
    _owner: AuthUser,
    State(state): State<AppState>,
    Path(run): Path<Uuid>,
) -> Result<Json<Vec<fork::Step>>, ApiError> {
    if !fork::is_owners_turn(&state.pool, run).await? {
        return Err(ApiError::NotFound);
    }
    let log = fork::log_of(&state.pool, run).await?;
    fork::steps(&log)
        .map(Json)
        .map_err(|refused| ApiError::BadRequest(refused.to_string()))
}

#[derive(Deserialize)]
struct ForkReq {
    /// The conversation it is asked in: a copied one shows answers that belong to the one it was copied from.
    thread: Uuid,
    #[serde(flatten)]
    from: fork::From,
}

#[derive(Serialize)]
struct Forked {
    run: Uuid,
    thread: Uuid,
}

/// Goes on from a step of a run that is over, as a new run beside it (docs/AGENT-PLAN.md §15, §56): the same question, under
/// the rules it was asked under, with everything up to that step already done.
async fn fork_run(
    user: AuthUser,
    State(state): State<AppState>,
    State(hub): State<Hub>,
    Path(old): Path<Uuid>,
    Json(ForkReq { thread, from }): Json<ForkReq>,
) -> Result<Json<Forked>, ApiError> {
    let pool = state.run_pool.0.clone();
    let source = fork::source(&pool, thread, old)
        .await?
        .ok_or(ApiError::NotFound)?;
    if source.state == "running" {
        return Err(ApiError::BadRequest(
            "This answer is still being written. Stop it first, or wait for it.".to_owned(),
        ));
    }
    if from == fork::From::Stop
        && source
            .cause
            .as_deref()
            .is_some_and(|cause| cause.starts_with("budget:"))
    {
        return Err(ApiError::BadRequest(
            "This answer used up what one answer may use, so it would stop again at once. Raise the limit in Settings, AI, \
             Permissions, or ask for less at a time."
                .to_owned(),
        ));
    }
    ai_usage::admit(&pool, AiFeature::Agent).await?;
    let settings = load(&pool).await?;
    let domains = &state.agent_domains;
    let token = super::auth::encode_jwt(user.user_id).map_err(|_| ApiError::Internal)?;
    let cardless = ai_usage::load_features(&pool).await.settings_without_card;
    let roster = domains.owner_roster(
        &pool,
        domains.owner_port(token),
        source.agent.as_deref(),
        cardless,
    )?;
    quota::admit_start(&pool, Audience::Admin, &roster.quota).await?;
    let run = RunId(Uuid::now_v7());
    let mut assistant = assistant::assemble(
        &pool,
        &settings,
        Audience::Admin,
        roster,
        Class::Interactive,
        domains.governor(),
        call_of(&pool, Class::Interactive).in_run(run.0),
    )
    .await?;
    ChatMode::kept(source.mode.as_deref()).shape(&mut assistant.config, &domains.auto_tools());
    Standing::kept(source.standing.clone()).shape(&mut assistant.config);

    let log = fork::log_of(&pool, old).await?;
    let registry = &assistant.config.registry;
    let kept = fork::cut(&log, &from, |call| {
        registry
            .get(&call.tool)
            .is_some_and(|tool| tool.effect == EffectClass::Read)
    })
    .map_err(|refused| ApiError::BadRequest(refused.to_string()))?;
    // Played through today's rules before anything is laid down, so a log they no longer fit is refused and not half done.
    let events = kept
        .iter()
        .map(|record| record.decode().map(|(event, _)| event))
        .collect::<Result<Vec<_>, _>>()
        .map_err(|_| ApiError::Internal)?;
    if fold(Run::new(run), &events, &assistant.config).is_err() {
        return Err(ApiError::BadRequest(
            "What the assistant may do has changed since, so this answer can't be gone on from there. Ask the question again \
             instead."
                .to_owned(),
        ));
    }
    // Going on from here is going on with a conversation the owner paused.
    threads::set_paused(&state.run_stores, thread, false).await?;
    fork::lay_down(&pool, user.user_id, old, &source, run, &kept).await?;
    let launched = hub.resume(
        Class::Interactive,
        assistant.runtime,
        run,
        assistant.config,
        |fault| tracing::error!(error = %fault, "a run gone on from a step could not be driven"),
    );
    if let Err(refused) = launched {
        run_index::finish(&pool, run.0, "interrupted", None).await?;
        threads::withdraw_turn(&state.run_stores, run.0, None, source.tip_run).await?;
        return Err(not_launched(&hub, refused));
    }
    follow_run(&hub, &pool, &state.run_stores, run);
    Ok(Json(Forked {
        run: run.0,
        thread: source.thread_id,
    }))
}

#[cfg(test)]
mod tests {
    use axum::body::Body;
    use axum::http::{Request, StatusCode};
    use sqlx::PgPool;
    use tower::ServiceExt;

    use super::*;

    #[tokio::test]
    async fn only_the_owner_sees_the_steps_and_goes_on_from_one() {
        let pool = PgPool::connect_lazy("postgres://nobody@127.0.0.1:1/none").expect("a lazy pool");
        let app = routes().with_state(AppState::new(pool));
        for (method, route) in [("POST", FORK), ("GET", STEPS)] {
            let request = Request::builder()
                .method(method)
                .uri(route.replace("{id}", &Uuid::nil().to_string()))
                .header("content-type", "application/json")
                .body(Body::from(
                    r#"{"thread":"00000000-0000-0000-0000-000000000000","from":"stop"}"#,
                ))
                .expect("a request");
            let answer = app.clone().oneshot(request).await.expect("an answer");
            assert_eq!(answer.status(), StatusCode::UNAUTHORIZED);
        }
    }

    #[test]
    fn a_request_names_the_conversation_beside_where_to_go_on_from() {
        let thread = Uuid::now_v7();
        let sent = serde_json::json!({ "thread": thread, "from": "after", "call": "call-3" });
        let read: ForkReq = serde_json::from_value(sent).expect("what the page sends");
        assert_eq!(read.thread, thread);
        assert!(matches!(read.from, fork::From::After { .. }));
    }
}
