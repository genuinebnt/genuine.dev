//! The questions pinned to the admin home with their answers (`infra::agent::pinned_answers`). One is asked again only when the
//! owner presses for it: every answer costs a call.

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use serde::Deserialize;
use serde_json::json;
use sqlx::PgPool;
use uuid::Uuid;

use super::agent_waiting::{WaitingBell, put_in_line};
use super::auth::AuthUser;
use super::state::RunPool;
use super::{ApiError, AppState};
use crate::infra::agent::files;
use crate::infra::agent::pinned_answers::{self, Pinned, PinnedAnswer};
use crate::infra::agent::reply;
use crate::infra::agent::stores::Stores;

const PINNED: &str = "/admin/agent/pinned";
const PINNED_ONE: &str = "/admin/agent/pinned/{run}";
const PINNED_ASK: &str = "/admin/agent/pinned/{run}/ask";

/// The routes of the pinned answers.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route(PINNED, get(list).post(pin))
        .route(PINNED_ONE, delete(unpin))
        .route(PINNED_ASK, post(ask_again))
}

async fn list(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<PinnedAnswer>>, ApiError> {
    Ok(Json(pinned_answers::list(&pool).await?))
}

#[derive(Deserialize)]
struct PinReq {
    run: Uuid,
}

async fn pin(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(request): Json<PinReq>,
) -> Result<Json<Pinned>, ApiError> {
    let pinned = pinned_answers::pin(&pool, request.run).await?;
    pinned
        .map(Json)
        .ok_or_else(|| ApiError::Conflict("Only a finished answer can be pinned.".to_owned()))
}

async fn unpin(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(run): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    match pinned_answers::unpin(&pool, run).await? {
        true => Ok(StatusCode::NO_CONTENT),
        false => Err(ApiError::NotFound),
    }
}

/// Asks a pinned question again, with the files it had. It waits its turn with the owner's other messages, and only reads:
/// nobody is in the conversation to look at a change it might propose.
async fn ask_again(
    user: AuthUser,
    State(RunPool(pool)): State<RunPool>,
    State(stores): State<Stores>,
    State(bell): State<WaitingBell>,
    Path(run): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let cards = pinned_answers::list(&pool).await?;
    let card = cards
        .into_iter()
        .find(|card| card.run_id == run)
        .ok_or(ApiError::NotFound)?;
    if card.asking {
        return Ok(StatusCode::ACCEPTED);
    }
    pinned_answers::forget_failed_tries(&pool, run).await?;
    let of_thread = files::of_thread(&pool, card.thread_id).await?;
    let kept: Vec<Uuid> = of_thread
        .get(&run)
        .into_iter()
        .flatten()
        .map(|file| file.id)
        .collect();
    let request = json!({
        "prompt": card.prompt,
        "thread": card.thread_id,
        "instead_of": run,
        "files": kept,
        "reply_to": reply::of(&stores, run).await?,
        "mode": "ask",
    });
    put_in_line(&pool, &stores, user.user_id, Uuid::now_v7(), &request).await?;
    bell.ring();
    Ok(StatusCode::ACCEPTED)
}
