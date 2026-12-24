//! Settings → Packs and agents, "Outside servers": the tool servers (MCP) the owner connects (docs/AGENT-PLAN.md §54). The
//! assistant can put one on the list and nothing more: looking at one, choosing its tools and giving it a token are the
//! owner's, and no tool reaches those routes.

use std::collections::{BTreeMap, BTreeSet};

use agent_connect::{Condition, Offer};
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::routing::{get, post, put};
use axum::{Json, Router};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

use super::auth::AuthUser;
use super::journal_note::{JournalNote, NoteOnly, Noted};
use super::{ApiError, AppState};
use crate::infra::agent::servers::{self, Choice, NewToken, Pick, Server, Words};

pub(super) const SERVERS: &str = "/admin/agent/servers";
pub(super) const LOOK: &str = "/admin/agent/servers/look";
pub(super) const SUGGESTED: &str = "/admin/agent/servers/suggested";
pub(super) const SERVER: &str = "/admin/agent/servers/{id}";

pub fn routes() -> Router<AppState> {
    Router::new()
        .route(SERVERS, get(list).post(add))
        .route(LOOK, post(look))
        .route(SUGGESTED, put(suggest).delete(withdraw))
        .route(SERVER, put(change).delete(remove))
}

/// A server as Settings shows it. Its token is only ever named by its last characters.
#[derive(Serialize)]
struct ServerOut {
    id: Uuid,
    /// The name of its pack.
    name: String,
    title: String,
    url: String,
    note: String,
    token_hint: Option<String>,
    /// The assistant put it here and nothing of it is in use.
    suggested: bool,
    tools: Vec<ToolOut>,
    state: ServerState,
    /// Why it cannot be used, or which of its tools changed.
    detail: Vec<String>,
}

#[derive(Serialize)]
struct ToolOut {
    /// Its name on the server.
    name: String,
    /// What the assistant calls it.
    called: String,
    description: String,
    asks: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
enum ServerState {
    Suggested,
    Off,
    Ready,
    NotTried,
    Unavailable,
    Changed,
}

fn shown(
    server: Server,
    conditions: &BTreeMap<String, Condition>,
    off: &BTreeSet<String>,
) -> ServerOut {
    let (state, detail) = if server.is_suggestion() {
        (ServerState::Suggested, Vec::new())
    } else if off.contains(&server.name) {
        (ServerState::Off, Vec::new())
    } else {
        match conditions.get(&server.name) {
            Some(Condition::Ready) => (ServerState::Ready, Vec::new()),
            Some(Condition::NotTried) => (ServerState::NotTried, Vec::new()),
            Some(Condition::Changed(tools)) => (ServerState::Changed, tools.clone()),
            Some(Condition::Unavailable(why)) => (ServerState::Unavailable, vec![why.clone()]),
            None => (
                ServerState::Unavailable,
                vec!["it could not be added to your assistant; look at its tools again".to_owned()],
            ),
        }
    };
    ServerOut {
        id: server.id,
        suggested: server.is_suggestion(),
        tools: server
            .tools()
            .map(|(called, tool)| ToolOut {
                name: tool.name.clone(),
                called,
                description: tool.description.clone(),
                asks: tool.asks,
            })
            .collect(),
        name: server.name,
        title: server.title,
        url: server.url,
        note: server.note,
        token_hint: server.token_hint,
        state,
        detail,
    }
}

async fn list(
    _owner: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Vec<ServerOut>>, ApiError> {
    let conditions = state.agent_domains.server_conditions();
    let off = state.agent_domains.switched_off();
    Ok(Json(
        servers::all(&state.pool)
            .await?
            .into_iter()
            .map(|server| shown(server, &conditions, &off))
            .collect(),
    ))
}

#[derive(Deserialize)]
struct LookIn {
    url: String,
    /// Left out: the one saved for `id`, if the address is still on that server.
    #[serde(default)]
    token: Option<String>,
    #[serde(default)]
    id: Option<Uuid>,
}

#[derive(Serialize)]
struct LookOut {
    /// What the server calls itself.
    server: Option<String>,
    tools: Vec<Choice>,
}

async fn look(
    _owner: AuthUser,
    State(state): State<AppState>,
    Json(input): Json<LookIn>,
) -> Result<Json<LookOut>, ApiError> {
    let before = match input.id {
        Some(id) => Some(kept(&state, id).await?),
        None => None,
    };
    let url = servers::address(&input.url)?;
    let token = NewToken::from_form(input.token)?;
    let offer = offered(&state, before.as_ref(), &url, &token).await?;
    Ok(Json(LookOut {
        tools: offer.tools.iter().map(Choice::from).collect(),
        server: offer.server,
    }))
}

async fn kept(state: &AppState, id: Uuid) -> Result<Server, ApiError> {
    servers::all(&state.pool)
        .await?
        .into_iter()
        .find(|server| server.id == id)
        .ok_or(ApiError::NotFound)
}

async fn offered(
    state: &AppState,
    before: Option<&Server>,
    url: &str,
    token: &NewToken,
) -> Result<Offer, ApiError> {
    state
        .agent_domains
        .look_at_server(url, token.credential(before, url)?)
        .await
        .map_err(|why| ApiError::Conflict(format!("The server did not show its tools: {why}.")))
}

#[derive(Deserialize)]
struct ServerIn {
    title: String,
    url: String,
    #[serde(default)]
    note: String,
    /// Left out to keep the one saved, empty to remove it.
    #[serde(default)]
    token: Option<String>,
    tools: Vec<Pick>,
}

async fn add(
    _owner: AuthUser,
    State(state): State<AppState>,
    Json(input): Json<ServerIn>,
) -> Result<StatusCode, ApiError> {
    store(&state, None, input).await?;
    Ok(StatusCode::CREATED)
}

async fn change(
    _owner: AuthUser,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
    Json(input): Json<ServerIn>,
) -> Result<StatusCode, ApiError> {
    let before = kept(&state, id).await?;
    store(&state, Some(before), input).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Asks the server again what it offers and keeps the picked tools only if they are still what the owner read.
async fn store(state: &AppState, before: Option<Server>, input: ServerIn) -> Result<(), ApiError> {
    let words = Words::new(&input.title, &input.url, &input.note)?;
    let token = NewToken::from_form(input.token)?;
    let offer = offered(state, before.as_ref(), &words.url, &token).await?;
    let tools = servers::choose(&offer, &input.tools)?;
    let server = servers::drafted(before.as_ref(), &taken(state).await?, words, &token, tools)?;
    state
        .agent_domains
        .accepts_server(&state.pool, &server)
        .map_err(ApiError::Conflict)?;
    servers::save(&state.pool, &server).await?;
    state.agent_domains.mount_servers(&state.pool).await?;
    Ok(())
}

/// The pack names in use, a waiting suggestion's included.
async fn taken(state: &AppState) -> Result<BTreeSet<String>, ApiError> {
    let mut names = state.agent_domains.pack_names();
    names.extend(
        servers::all(&state.pool)
            .await?
            .into_iter()
            .map(|server| server.name),
    );
    Ok(names)
}

async fn remove(
    _owner: AuthUser,
    State(state): State<AppState>,
    Path(id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if !servers::remove(&state.pool, id).await? {
        return Err(ApiError::NotFound);
    }
    state.agent_domains.mount_servers(&state.pool).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
struct SuggestedIn {
    title: String,
    url: String,
    #[serde(default)]
    note: String,
}

async fn suggest(
    _owner: AuthUser,
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(Noted { body, journal }): Json<Noted<SuggestedIn>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(journal, &headers)?;
    let words = Words::new(&body.title, &body.url, &body.note)?;
    servers::suggest(&state.pool, &taken(&state).await?, words, note.as_ref()).await?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
struct SuggestedKey {
    url: String,
}

async fn withdraw(
    _owner: AuthUser,
    State(state): State<AppState>,
    Query(key): Query<SuggestedKey>,
    headers: HeaderMap,
    body: Option<Json<NoteOnly>>,
) -> Result<StatusCode, ApiError> {
    let (note, _) = JournalNote::resolve(body.and_then(|Json(body)| body.journal), &headers)?;
    if !servers::withdraw(&state.pool, &key.url, note.as_ref()).await? {
        return Err(ApiError::NotFound);
    }
    Ok(StatusCode::NO_CONTENT)
}
