//! The assistant's HTTP surface (docs/AGENT-PLAN.md §4, §58.5). Every route is for the signed-in owner: each handler takes
//! [`AuthUser`] first, so a request without a valid token is refused before anything else is read, and a test below walks
//! the whole route list to keep it that way.

use std::convert::Infallible;

use agent_core::{CallId, Frame, RunId, ToolErrorClass};
use agent_ports::{Inbound, ToolError, ToolOutput};
use agent_runtime::hub::{DeliverError, Hub, LaunchError, Watch};
use axum::Json;
use axum::Router;
use axum::body::{Body, Bytes};
use axum::extract::{Path, Query, State};
use axum::http::{HeaderValue, StatusCode, header};
use axum::response::Response;
use axum::routing::{get, post};
use serde::Deserialize;
use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

use super::ai::load;
use super::auth::AuthUser;
use super::{ApiError, AppState};
use crate::domain::AiFeature;
use crate::infra::agent::admin_pack::AdminDispatch;
use crate::infra::agent::assistant::{self, Audience};
use crate::infra::agent::memory;
use crate::infra::agent::run_index;
use crate::infra::agent::threads::{self, Ending, Patch};
use crate::infra::ai_usage;

/// Long enough for a pasted section or brief (the editor's own instruction limit is the same);
/// 4,000 refused a paragraph pasted into the chat with "prompt must be at most 4000 characters".
const MAX_PROMPT_CHARS: usize = 20_000;

// The paths of every assistant route. The access test below posts to each one without a valid owner token, so a new
// route belongs here and in `paths()`.
const START: &str = "/admin/agent/runs";
const CANCEL: &str = "/admin/agent/runs/{id}/cancel";
const DECISION: &str = "/admin/agent/runs/{id}/decision";
const TOOL_RESULT: &str = "/admin/agent/runs/{id}/tool_result";
const EVENTS: &str = "/admin/agent/runs/{id}/events";
const THREADS: &str = "/admin/agent/threads";
const THREAD: &str = "/admin/agent/threads/{id}";
const MEMORIES: &str = "/admin/agent/memories";
const MEMORY: &str = "/admin/agent/memories/{id}";

/// The assistant's routes.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route(START, post(start))
        .route(CANCEL, post(cancel))
        .route(DECISION, post(decision))
        .route(TOOL_RESULT, post(tool_result))
        .route(EVENTS, get(events))
        .route(THREADS, get(list_threads))
        .route(THREAD, get(show_thread).patch(update_thread))
        .route(MEMORIES, get(list_memories).post(add_memory))
        .route(MEMORY, axum::routing::patch(update_memory))
}

#[derive(Deserialize)]
pub struct StartReq {
    prompt: String,
    /// The conversation to continue; a new one starts when it is left out.
    thread: Option<Uuid>,
}

/// Names the conversation a run belongs to, so the client can continue it.
const THREAD_HEADER: &str = "x-thread-id";

/// Collects what a run says so the thread keeps the answer, and records how the turn ended. It watches the run on its own,
/// apart from any browser, so the turn is recorded whether or not anyone is still looking. Dropped before the last frame
/// (the server is stopping) it records nothing: the turn stays running and the next start carries the run on (§62 B3).
struct TurnRecorder {
    pool: PgPool,
    run: Uuid,
    said: String,
    ended: bool,
}

impl TurnRecorder {
    fn hear(&mut self, frame: &Frame) {
        match frame {
            Frame::Text { text } => self.said.push_str(text),
            Frame::Finished { .. } => self.end(Ending::Finished),
            Frame::Failed { .. } => self.end(Ending::Failed),
            _ => {}
        }
    }

    fn end(&mut self, ending: Ending) {
        if std::mem::replace(&mut self.ended, true) {
            return;
        }
        let (pool, run, said) = (self.pool.clone(), self.run, std::mem::take(&mut self.said));
        tokio::spawn(async move {
            if let Err(error) = threads::end_turn(&pool, run, &said, ending).await {
                tracing::error!(%error, "a conversation turn could not be closed");
            }
        });
    }
}

/// Runs the assistant's admin reads through the app's own router, as the owner who started the run: the same handlers,
/// checks and errors as the admin pages, and no second implementation to drift (plan §60, decision 2). Reads only: it has no
/// way to send anything but GET.
pub struct RouterDispatch {
    router: Router,
    token: String,
}

/// The most of one response the assistant reads before cutting it down.
const MAX_DISPATCH_BODY: usize = 1024 * 1024;

impl RouterDispatch {
    fn for_owner(
        state: &AppState,
        user: &AuthUser,
    ) -> Result<std::sync::Arc<dyn AdminDispatch>, ApiError> {
        let token = super::auth::encode_jwt(user.user_id).map_err(|_| ApiError::Internal)?;
        Ok(std::sync::Arc::new(Self {
            router: super::router().with_state(state.clone()),
            token,
        }))
    }
}

impl AdminDispatch for RouterDispatch {
    fn get(&self, uri: String) -> agent_ports::BoxFuture<'_, Result<(u16, Value), String>> {
        Box::pin(async move {
            use tower::ServiceExt;
            let request = axum::http::Request::get(&uri)
                .header(header::AUTHORIZATION, format!("Bearer {}", self.token))
                .body(Body::empty())
                .map_err(|error| error.to_string())?;
            // The router's error type is `Infallible`: a failing handler is a response, not an error.
            let Ok(response) = self.router.clone().oneshot(request).await;
            let status = response.status().as_u16();
            let bytes = axum::body::to_bytes(response.into_body(), MAX_DISPATCH_BODY)
                .await
                .map_err(|_| "the response was too large to read".to_owned())?;
            let body = serde_json::from_slice(&bytes)
                .unwrap_or_else(|_| Value::String(String::from_utf8_lossy(&bytes).into_owned()));
            Ok((status, body))
        })
    }
}

/// Starts a run and streams it as lines of JSON, one [`Frame`] per line. Closing the connection leaves the run going:
fn checked_prompt(raw: &str) -> Result<&str, ApiError> {
    let prompt = raw.trim();
    if prompt.is_empty() {
        return Err(ApiError::BadRequest("prompt must not be empty".into()));
    }
    if prompt.chars().count() > MAX_PROMPT_CHARS {
        return Err(ApiError::BadRequest(format!(
            "prompt must be at most {MAX_PROMPT_CHARS} characters"
        )));
    }
    Ok(prompt)
}

/// Stop is its own request, and [`events`] picks the stream up again.
pub async fn start(
    user: AuthUser,
    State(pool): State<PgPool>,
    State(hub): State<Hub>,
    State(state): State<AppState>,
    Json(req): Json<StartReq>,
) -> Result<Response, ApiError> {
    let prompt = checked_prompt(&req.prompt)?;
    ai_usage::admit(&pool, AiFeature::Agent).await?;
    let settings = load(&pool).await?;
    let assistant = assistant::assemble(
        &pool,
        &settings,
        &state.agent_domains,
        Audience::Admin,
        RouterDispatch::for_owner(&state, &user)?,
    )
    .await?;

    let (thread, earlier) = match req.thread {
        Some(thread) => {
            if !threads::exists(&pool, thread).await? {
                return Err(ApiError::NotFound);
            }
            (thread, threads::context(&pool, thread).await?)
        }
        None => (
            threads::create(&pool, &threads::title_from(prompt)).await?,
            Vec::new(),
        ),
    };
    let notes = memory::as_notes(
        &memory::recall(&pool, super::ai::leading_chars(prompt, 1_000), &[]).await?,
    );
    let run = RunId(Uuid::now_v7());
    run_index::register(&pool, run.0, run_index::Audience::Admin, Some(user.user_id)).await?;
    threads::begin_turn(&pool, thread, run.0, prompt).await?;
    let watch = hub
        .launch(
            assistant.runtime.clone(),
            run,
            assistant.opening(notes.as_deref(), &earlier, prompt),
            assistant.config.clone(),
            |fault| {
                tracing::error!(error = %fault, "an assistant run could not be driven");
            },
        )
        .map_err(|error| match error {
            LaunchError::Busy => ApiError::AiRateLimited(format!(
                "The assistant is already working on {} requests. Try again when one finishes.",
                hub.live_runs()
            )),
            LaunchError::Draining => {
                ApiError::Unavailable("The server is restarting. Try again in a minute.".into())
            }
            // A fresh time-ordered id cannot already be known.
            LaunchError::Duplicate => ApiError::Internal,
        })?;
    follow_run(&hub, &pool, run);

    let mut response = frame_stream(watch);
    if let Ok(value) = HeaderValue::from_str(&thread.to_string()) {
        response.headers_mut().insert(THREAD_HEADER, value);
    }
    Ok(response)
}

/// Keeps the turn's answer and the run index's ending, each from its own watch so neither depends on a browser.
fn follow_run(hub: &Hub, pool: &PgPool, run: RunId) {
    if let Some(tap) = hub.watch(run, 0) {
        tokio::spawn(record_turn(tap, pool.clone(), run.0));
    }
    if let Some(tap) = hub.watch(run, 0) {
        tokio::spawn(run_index::follow(pool.clone(), tap, run.0));
    }
}

/// At start-up, carries on the owner's runs a stop cut off (plan §62 B3): each is claimed once, so a second process
/// starting at the same moment leaves it alone, then driven from its log in the owner's hub. A run the assistant can no
/// longer take (switched off, capped, no key) is closed as interrupted. Failures are logged; start-up goes on.
pub async fn resume_unfinished(state: AppState) {
    if let Err(error) = resume_all(&state).await {
        tracing::error!(?error, "unfinished assistant runs could not be carried on");
    }
}

async fn resume_all(state: &AppState) -> Result<(), ApiError> {
    let pool = &state.pool;
    let runs = run_index::unfinished(pool).await?;
    let keep: Vec<Uuid> = runs.iter().map(|run| run.id).collect();
    let closed = threads::stop_unfinished_except(pool, &keep).await?;
    if closed > 0 {
        tracing::info!(closed, "closed conversation turns a stop cut off");
    }
    if runs.is_empty() {
        return Ok(());
    }
    let settings = load(pool).await?;
    for run in runs {
        if !run_index::claim(pool, &run).await? {
            continue;
        }
        let id = run.id;
        let resumed = async {
            ai_usage::admit(pool, AiFeature::Agent).await?;
            let owner = AuthUser {
                user_id: run.owner_id,
            };
            let assistant = assistant::assemble(
                pool,
                &settings,
                &state.agent_domains,
                Audience::Admin,
                RouterDispatch::for_owner(state, &owner)?,
            )
            .await?;
            state
                .agent_hub
                .resume(assistant.runtime, RunId(id), assistant.config, |fault| {
                    tracing::error!(error = %fault, "a resumed assistant run could not be driven");
                })
                .map_err(|_| ApiError::Internal)?;
            Ok::<_, ApiError>(())
        }
        .await;
        match resumed {
            Ok(()) => {
                tracing::info!(run = %id, "carried on an assistant run after a restart");
                follow_run(&state.agent_hub, pool, RunId(id));
            }
            Err(error) => {
                tracing::warn!(run = %id, ?error, "an unfinished assistant run was closed instead of carried on");
                run_index::finish(pool, id, "interrupted").await?;
                threads::end_turn(pool, id, "", Ending::Stopped).await?;
            }
        }
    }
    Ok(())
}

/// Follows a run to its end and keeps the answer in its conversation.
async fn record_turn(mut watch: Watch, pool: PgPool, run: Uuid) {
    let mut recorder = TurnRecorder {
        pool,
        run,
        said: String::new(),
        ended: false,
    };
    while let Some(frame) = watch.next().await {
        recorder.hear(&frame);
    }
}

/// A run's frames from where `watch` stands, as lines of JSON, ending after the last frame.
fn frame_stream(watch: Watch) -> Response {
    let lines = futures_util::stream::unfold(Some(watch), |state| async move {
        let mut watch = state?;
        let frame = watch.next().await?;
        let last = matches!(frame, Frame::Finished { .. } | Frame::Failed { .. });
        let line = Bytes::from(frame.to_line());
        Some((Ok::<_, Infallible>(line), (!last).then_some(watch)))
    });
    let mut response = Response::new(Body::from_stream(lines));
    let headers = response.headers_mut();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/x-ndjson"),
    );
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    headers.insert("x-accel-buffering", HeaderValue::from_static("no"));
    response
}

#[derive(Deserialize)]
pub struct EventsQuery {
    /// How many frames the client already has, counting from the run's first.
    #[serde(default)]
    after: usize,
}

/// Picks a run's stream up again from frame `after`: after a dropped connection, or when the phone comes back to the app.
/// A run that ended more than two minutes ago is gone from here; its answer is in the conversation.
pub async fn events(
    _user: AuthUser,
    State(hub): State<Hub>,
    Path(run): Path<Uuid>,
    Query(query): Query<EventsQuery>,
) -> Result<Response, ApiError> {
    let watch = hub
        .watch(RunId(run), query.after)
        .ok_or(ApiError::NotFound)?;
    Ok(frame_stream(watch))
}

#[derive(Deserialize)]
pub struct ListQuery {
    q: Option<String>,
    #[serde(default)]
    archived: bool,
}

/// The owner's conversations, pinned first, then latest first.
pub async fn list_threads(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<ListQuery>,
) -> Result<Json<Vec<threads::ThreadRow>>, ApiError> {
    Ok(Json(
        threads::list(&pool, query.q.as_deref(), query.archived).await?,
    ))
}

#[derive(serde::Serialize)]
pub struct ThreadView {
    #[serde(flatten)]
    thread: threads::ThreadRow,
    turns_list: Vec<threads::TurnRow>,
}

/// One conversation with all its turns.
pub async fn show_thread(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
) -> Result<Json<ThreadView>, ApiError> {
    let (thread, turns_list) = threads::get(&pool, id).await?.ok_or(ApiError::NotFound)?;
    Ok(Json(ThreadView { thread, turns_list }))
}

#[derive(Deserialize)]
pub struct PatchReq {
    title: Option<String>,
    pinned: Option<bool>,
    archived: Option<bool>,
}

/// Renames, pins or archives a conversation.
pub async fn update_thread(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
    Json(req): Json<PatchReq>,
) -> Result<StatusCode, ApiError> {
    if req.title.as_deref().is_some_and(|t| t.trim().is_empty()) {
        return Err(ApiError::BadRequest("a title must not be empty".into()));
    }
    let patch = Patch {
        title: req.title,
        pinned: req.pinned,
        archived: req.archived,
    };
    if threads::update(&pool, id, patch).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

#[derive(Deserialize)]
pub struct MemoryListQuery {
    q: Option<String>,
    #[serde(default)]
    trashed: bool,
}

/// What the assistant has been asked to remember.
pub async fn list_memories(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<MemoryListQuery>,
) -> Result<Json<Vec<memory::Memory>>, ApiError> {
    Ok(Json(
        memory::list(&pool, query.q.as_deref(), query.trashed).await?,
    ))
}

#[derive(Deserialize)]
pub struct AddMemoryReq {
    body: String,
    #[serde(default)]
    always: bool,
}

/// The owner adds a memory by hand.
pub async fn add_memory(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<AddMemoryReq>,
) -> Result<StatusCode, ApiError> {
    match memory::keep(&pool, &req.body, req.always, None).await? {
        Ok(_) => Ok(StatusCode::CREATED),
        Err(refusal) => Err(ApiError::BadRequest(refusal.to_string())),
    }
}

#[derive(Deserialize)]
pub struct MemoryPatchReq {
    body: Option<String>,
    always: Option<bool>,
    trashed: Option<bool>,
}

/// Edits, pins or trashes (and restores) a memory.
pub async fn update_memory(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(id): Path<Uuid>,
    Json(req): Json<MemoryPatchReq>,
) -> Result<StatusCode, ApiError> {
    let patch = memory::Patch {
        body: req.body,
        always: req.always,
        trashed: req.trashed,
    };
    match memory::update(&pool, id, patch).await? {
        Ok(true) => Ok(StatusCode::NO_CONTENT),
        Ok(false) => Err(ApiError::NotFound),
        Err(refusal) => Err(ApiError::BadRequest(refusal.to_string())),
    }
}

fn delivered(result: Result<(), DeliverError>) -> Result<StatusCode, ApiError> {
    match result {
        Ok(()) => Ok(StatusCode::NO_CONTENT),
        Err(DeliverError::NotLive) => Err(ApiError::NotFound),
        Err(DeliverError::Full) => Err(ApiError::BadRequest(
            "the run has too many unread answers".into(),
        )),
        Err(DeliverError::NotWaiting) => Err(ApiError::Conflict(
            "The assistant is not waiting for that answer: it was answered already or never asked."
                .into(),
        )),
    }
}

fn call_id(raw: &str) -> Result<CallId, ApiError> {
    CallId::new(raw).map_err(|error| ApiError::BadRequest(format!("call: {error}")))
}

/// The owner pressed Stop.
pub async fn cancel(
    _user: AuthUser,
    State(hub): State<Hub>,
    Path(run): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    delivered(hub.deliver(RunId(run), Inbound::Cancel))
}

#[derive(Deserialize)]
pub struct DecisionReq {
    call: String,
    approve: bool,
}

/// The owner answered a request for permission.
pub async fn decision(
    _user: AuthUser,
    State(hub): State<Hub>,
    Path(run): Path<Uuid>,
    Json(req): Json<DecisionReq>,
) -> Result<StatusCode, ApiError> {
    let call = call_id(&req.call)?;
    delivered(hub.deliver(
        RunId(run),
        Inbound::OwnerDecision {
            call,
            approve: req.approve,
        },
    ))
}

#[derive(Deserialize)]
pub struct ToolResultReq {
    call: String,
    /// Whether the browser's tool ran.
    ok: bool,
    /// What it returned, when it ran.
    #[serde(default)]
    content: Value,
    /// Why it could not run, when it did not.
    #[serde(default)]
    message: Option<String>,
}

/// A tool that runs in the browser reports back.
pub async fn tool_result(
    _user: AuthUser,
    State(hub): State<Hub>,
    Path(run): Path<Uuid>,
    Json(req): Json<ToolResultReq>,
) -> Result<StatusCode, ApiError> {
    let call = call_id(&req.call)?;
    let result = if req.ok {
        Ok(ToolOutput::content(req.content))
    } else {
        Err(ToolError {
            class: ToolErrorClass::Unavailable,
            message: req
                .message
                .unwrap_or_else(|| "the browser could not run the tool".to_owned()),
        })
    };
    delivered(hub.deliver(RunId(run), Inbound::ClientToolResult { call, result }))
}

#[cfg(test)]
mod tests {
    use super::{MAX_PROMPT_CHARS, checked_prompt};

    #[test]
    fn a_pasted_section_is_a_valid_prompt_and_a_flood_is_not() {
        assert!(checked_prompt(&"a".repeat(9_000)).is_ok());
        assert!(checked_prompt(&"a".repeat(MAX_PROMPT_CHARS + 1)).is_err());
        assert!(checked_prompt("   ").is_err());
    }

    use axum::body::Body;
    use axum::http::{Method, Request, StatusCode};
    use tower::ServiceExt;

    use super::*;

    const RUN: &str = "00000000-0000-0000-0000-000000000001";

    fn paths() -> Vec<(Method, String)> {
        let posts = [START, CANCEL, DECISION, TOOL_RESULT].map(|p| (Method::POST, p));
        let others = [
            (Method::GET, EVENTS),
            (Method::GET, THREADS),
            (Method::GET, THREAD),
            (Method::PATCH, THREAD),
        ];
        posts
            .into_iter()
            .chain(others)
            .map(|(method, path)| (method, path.replace("{id}", RUN)))
            .collect()
    }

    async fn app() -> Router {
        let pool = PgPool::connect_lazy("postgres://nobody@127.0.0.1:1/none").expect("a lazy pool");
        routes().with_state(AppState::new(pool))
    }

    async fn status(app: &Router, method: &Method, path: &str, token: Option<&str>) -> StatusCode {
        let mut request = Request::builder()
            .method(method.clone())
            .uri(path)
            .header("content-type", "application/json");
        if let Some(token) = token {
            request = request.header("authorization", format!("Bearer {token}"));
        }
        let request = request.body(Body::from("{}")).expect("a request");
        app.clone()
            .oneshot(request)
            .await
            .expect("a response")
            .status()
    }

    #[tokio::test]
    async fn every_assistant_route_refuses_a_request_without_a_valid_owner_token() {
        let app = app().await;
        for (method, path) in paths() {
            assert_eq!(
                status(&app, &method, &path, None).await,
                StatusCode::UNAUTHORIZED,
                "{method} {path} with no token"
            );
            assert_eq!(
                status(&app, &method, &path, Some("forged")).await,
                StatusCode::UNAUTHORIZED,
                "{method} {path} with a forged token"
            );
        }
    }

    fn owner_token() -> String {
        crate::api::auth::encode_jwt(Uuid::now_v7()).expect("a token")
    }

    async fn post_json(app: &Router, path: &str, body: &str) -> StatusCode {
        let request = Request::post(path)
            .header("content-type", "application/json")
            .header("authorization", format!("Bearer {}", owner_token()))
            .body(Body::from(body.to_owned()))
            .expect("a request");
        app.clone()
            .oneshot(request)
            .await
            .expect("a response")
            .status()
    }

    #[tokio::test]
    async fn the_owner_is_told_when_a_prompt_is_empty_or_a_run_is_not_live() {
        let app = app().await;
        assert_eq!(
            post_json(&app, START, r#"{"prompt": "   "}"#).await,
            StatusCode::BAD_REQUEST
        );
        assert_eq!(
            post_json(&app, &CANCEL.replace("{id}", RUN), "{}").await,
            StatusCode::NOT_FOUND
        );
        assert_eq!(
            post_json(
                &app,
                &DECISION.replace("{id}", RUN),
                r#"{"call": "c1", "approve": true}"#
            )
            .await,
            StatusCode::NOT_FOUND
        );
    }
}
