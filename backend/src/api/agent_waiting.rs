//! Messages that wait to be started (`infra::agent::waiting`): the page leaves them here when every place is taken, while the
//! conversation is still being answered or paused, and may then be closed. [`start_waiting`] starts each when its turn comes.

use std::convert::Infallible;
use std::sync::Arc;
use std::time::Duration;

use agent_core::RunId;
use agent_runtime::capacity::Class;
use agent_runtime::hub::Hub;
use axum::body::{Body, Bytes};
use axum::extract::{Path, State};
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::response::Response;
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use serde::Serialize;
use serde_json::Value;
use sqlx::PgPool;
use tokio::sync::Notify;
use uuid::Uuid;

use super::agent::{self, StartReq};
use super::auth::AuthUser;
use super::state::RunPool;
use super::{ApiError, AppState};
use crate::infra::agent::files;
use crate::infra::agent::reply;
use crate::infra::agent::run_requests::{self, Claim};
use crate::infra::agent::stores::Stores;
use crate::infra::agent::threads;
use crate::infra::agent::waiting::{self, InLine, MOST_WAITING, TakenBack};

const WAITING: &str = "/admin/agent/waiting";
const WAITING_ONE: &str = "/admin/agent/waiting/{run}";
const WAITING_LINE: &str = "/admin/agent/waiting/{run}/line";

/// How often the line is looked at while something is in it.
const LOOK_EVERY: Duration = Duration::from_millis(500);
/// How long an empty line goes unlooked at when nobody rings: a message left by a server that went down is found then.
const REST: Duration = Duration::from_secs(60);
/// How long the stream stays quiet before a blank line says the server is still there.
const KEEPALIVE_EVERY: Duration = Duration::from_secs(10);

/// Rung when a message is added or a conversation goes on, so an empty line need not be polled.
#[derive(Clone, Default)]
pub struct WaitingBell(Arc<Notify>);

impl WaitingBell {
    /// Has the line looked at now.
    pub fn ring(&self) {
        self.0.notify_one();
    }
}

/// The routes of the messages that wait.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route(WAITING, post(add))
        .route(WAITING_ONE, delete(take_back))
        .route(WAITING_LINE, get(follow))
}

/// Where a message was put.
#[derive(Serialize)]
struct Added {
    /// The run it starts when its turn comes.
    run: Uuid,
    thread: Uuid,
}

/// Leaves a message to be started when its turn comes. The body is that of a start, and so is the request key: sent twice, it
/// waits once. A first message opens its conversation now, so it is found in the history when the tab is closed.
async fn add(
    user: AuthUser,
    State(RunPool(pool)): State<RunPool>,
    State(stores): State<Stores>,
    State(bell): State<WaitingBell>,
    headers: HeaderMap,
    Json(request): Json<Value>,
) -> Result<Json<Added>, ApiError> {
    let run = Uuid::now_v7();
    let key = agent::idempotency_key(&headers)?;
    if let Some(key) = &key
        && let Claim::Repeat(earlier) = run_requests::claim(&pool, user.user_id, key, run).await?
    {
        let thread = waiting::thread_of(&pool, earlier).await?;
        let thread = match thread {
            Some(thread) => thread,
            None => threads::thread_of(&stores, earlier)
                .await?
                .ok_or(ApiError::NotFound)?,
        };
        return Ok(Json(Added {
            run: earlier,
            thread,
        }));
    }
    let added = put_in_line(&pool, &stores, user.user_id, run, &request).await;
    match (&added, &key) {
        (Ok(_), _) => bell.ring(),
        (Err(_), Some(key)) => run_requests::release(&pool, user.user_id, key, run).await?,
        (Err(_), None) => {}
    }
    Ok(Json(Added {
        run,
        thread: added?,
    }))
}

/// Checks what can be checked now, so that the owner hears of it while they are here, and returns the message's conversation.
pub(super) async fn put_in_line(
    pool: &PgPool,
    stores: &Stores,
    owner: Uuid,
    run: Uuid,
    request: &Value,
) -> Result<Uuid, ApiError> {
    let start: StartReq = serde_json::from_value(request.clone())
        .map_err(|error| ApiError::BadRequest(format!("the message: {error}")))?;
    let prompt = agent::checked_prompt(&start.prompt)?;
    files::chosen(pool, &start.files).await?;
    let place = start.place()?;
    let (thread, opened) = match start.thread {
        Some(thread) => {
            if !threads::exists(stores, thread).await?
                || threads::turn_before(stores, thread, place).await?.is_none()
            {
                return Err(ApiError::NotFound);
            }
            if let Some(reply) = &start.reply_to
                && reply::passage(stores, thread, reply).await?.is_none()
            {
                return Err(ApiError::NotFound);
            }
            (thread, false)
        }
        None => (
            threads::create(stores, &threads::title_from(prompt)).await?,
            true,
        ),
    };
    if waiting::add(pool, run, owner, thread, request).await? {
        return Ok(thread);
    }
    if opened {
        threads::remove_empty(stores, thread).await?;
    }
    Err(ApiError::AssistantBusy {
        message: format!(
            "{MOST_WAITING} messages are waiting already. Try again when one of them has started."
        ),
        retry_after: LOOK_EVERY * 10,
    })
}

/// Takes a message back before it starts. Refused once it has: Stop is then the way.
async fn take_back(
    _user: AuthUser,
    State(RunPool(pool)): State<RunPool>,
    State(stores): State<Stores>,
    Path(run): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    match waiting::take_back(&pool, &stores, run).await? {
        TakenBack::Yes => Ok(StatusCode::NO_CONTENT),
        TakenBack::Started => Err(ApiError::Conflict("It has started already.".to_owned())),
    }
}

/// Where a waiting message stands.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "is", rename_all = "snake_case")]
enum Standing {
    /// It waits for a free place among the owner's runs.
    InLine {
        /// How many messages that could start too came before it.
        ahead: usize,
        /// How many requests the assistant is working on.
        working: usize,
    },
    /// Its own conversation is still being answered, or an earlier message of it waits.
    Behind,
    /// Its conversation is paused.
    Paused,
    /// Its run has begun, or it was taken back: the line has no more to say.
    Out,
    /// It could not be started.
    Failed { problem: String },
}

impl Standing {
    fn is_last(&self) -> bool {
        matches!(self, Self::Out | Self::Failed { .. })
    }
}

/// Says each change of where a message stands as a line of JSON, until it has started.
async fn follow(
    _user: AuthUser,
    State(RunPool(pool)): State<RunPool>,
    State(hub): State<Hub>,
    Path(run): Path<Uuid>,
) -> Result<Response, ApiError> {
    let first = standing(&pool, &hub, run).await?;
    let state = Some((pool, hub, Some(first), None));
    let lines = futures_util::stream::unfold(state, move |state| async move {
        let (pool, hub, next, said) = state?;
        let next = match next {
            Some(next) => Some(next),
            None => next_standing(&pool, &hub, run, said.as_ref()).await?,
        };
        let Some(next) = next else {
            let quiet = Bytes::from_static(b"\n");
            return Some((Ok::<_, Infallible>(quiet), Some((pool, hub, None, said))));
        };
        let line = line_of(&next);
        let state = (!next.is_last()).then_some((pool, hub, None, Some(next)));
        Some((Ok(line), state))
    });
    let mut response = Response::new(Body::from_stream(lines));
    let headers = response.headers_mut();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/x-ndjson"),
    );
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    headers.insert("x-accel-buffering", HeaderValue::from_static("no"));
    Ok(response)
}

/// The next standing that differs from the one `said`; `Some(None)` when none came for a while. `None` ends the stream: the
/// server takes no more runs or cannot read the line, and the page asks again.
async fn next_standing(
    pool: &PgPool,
    hub: &Hub,
    run: Uuid,
    said: Option<&Standing>,
) -> Option<Option<Standing>> {
    let quiet_until = tokio::time::Instant::now() + KEEPALIVE_EVERY;
    while tokio::time::Instant::now() < quiet_until {
        tokio::time::sleep(LOOK_EVERY).await;
        if hub.is_draining() {
            return None;
        }
        let now = standing(pool, hub, run).await.ok()?;
        if said != Some(&now) {
            return Some(Some(now));
        }
    }
    Some(None)
}

async fn standing(pool: &PgPool, hub: &Hub, run: Uuid) -> Result<Standing, ApiError> {
    Ok(match waiting::problem_of(pool, run).await? {
        None => Standing::Out,
        Some(Some(problem)) => Standing::Failed { problem },
        Some(None) => place_in(&waiting::line(pool).await?, run, hub.working_runs()),
    })
}

fn place_in(line: &[InLine], run: Uuid, working: usize) -> Standing {
    match line.iter().find(|one| one.run_id == run) {
        Some(one) if one.paused => Standing::Paused,
        Some(one) if one.behind => Standing::Behind,
        // Not listed: it left the line since it was looked up, and the next look says how.
        _ => Standing::InLine {
            ahead: line
                .iter()
                .take_while(|one| one.run_id != run)
                .filter(|one| one.ready())
                .count(),
            working,
        },
    }
}

fn line_of(standing: &Standing) -> Bytes {
    // Numbers and words always serialize.
    let mut line = serde_json::to_vec(standing).unwrap_or_default();
    line.push(b'\n');
    line.into()
}

/// Starts waiting messages for as long as the server runs, each when its conversation is free and the hub has room.
pub async fn start_waiting(state: AppState) {
    loop {
        let more = match start_due(&state).await {
            Ok(more) => more,
            Err(error) => {
                tracing::error!(?error, "the messages that wait could not be looked at");
                false
            }
        };
        if state.agent_hub.is_draining() {
            return;
        }
        let next = if more { LOOK_EVERY } else { REST };
        // Rung or not, the line is looked at again.
        let _ = tokio::time::timeout(next, state.waiting_bell.0.notified()).await;
    }
}

/// Starts what can start now; true while something is left that will be able to.
async fn start_due(state: &AppState) -> Result<bool, ApiError> {
    let pool = &state.run_pool.0;
    let line = waiting::line(pool).await?;
    if line.is_empty() {
        return Ok(false);
    }
    waiting::forget_started(pool).await?;
    for due in line.iter().filter(|one| one.ready()) {
        if state.agent_hub.is_draining() || state.agent_hub.no_room(Class::Interactive).is_some() {
            break;
        }
        start_one(state, due.run_id).await?;
    }
    Ok(line.iter().any(|one| !one.paused))
}

async fn start_one(state: &AppState, run: Uuid) -> Result<(), ApiError> {
    let pool = &state.run_pool.0;
    let Some((owner, request)) = waiting::claim(pool, run).await? else {
        return Ok(());
    };
    let started = async {
        let start: StartReq = serde_json::from_value(request)
            .map_err(|error| ApiError::BadRequest(format!("the message: {error}")))?;
        agent::begin(
            owner,
            pool.clone(),
            state.agent_hub.clone(),
            state.clone(),
            start,
            RunId(run),
        )
        .await
    };
    match started.await {
        Ok(_) => waiting::started(pool, run).await?,
        // The place was taken in between, or the server is going down: its turn comes again.
        Err(ApiError::AssistantBusy { .. } | ApiError::Unavailable(_)) => {
            waiting::release(pool, run).await?;
        }
        Err(error) => {
            tracing::warn!(%run, ?error, "a waiting message could not be started");
            waiting::fail(pool, run, &error.words()).await?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_messages_that_could_start_too_count_as_ahead() {
        let [paused, first, behind, last] = std::array::from_fn(|_| Uuid::now_v7());
        let one = |run_id, paused, behind| InLine {
            run_id,
            paused,
            behind,
        };
        let line = [
            one(paused, true, false),
            one(first, false, false),
            one(behind, false, true),
            one(last, false, false),
        ];
        let at = |run| place_in(&line, run, 4);
        assert_eq!(at(paused), Standing::Paused);
        assert_eq!(
            at(first),
            Standing::InLine {
                ahead: 0,
                working: 4
            }
        );
        assert_eq!(at(behind), Standing::Behind);
        assert_eq!(
            at(last),
            Standing::InLine {
                ahead: 1,
                working: 4
            }
        );
    }
}
