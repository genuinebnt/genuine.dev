//! The Agent specs editor's routes (docs/redesign board A11, docs/AGENT-PLAN.md §36): check a draft against the installed packs
//! and the host's caps, turn a form's spec into TOML, and keep versions of the text.
//!
//! A stored spec is a draft until the owner turns a version on; then it is an agent under its own name, compiled by the same
//! rules and under the same ceiling as the ones the contracts declare (docs/AGENT-PLAN.md §60 P4).

use std::collections::BTreeSet;

use agent_pack::HostCaps;
use agent_pack::spec_check::{self, SpecReport, Stored};
use agent_spec::AgentSpec;
use axum::extract::{Path, State};
use axum::routing::{get, post, put};
use axum::{Json, Router};
use serde::{Deserialize, Serialize};

use super::auth::{self, AuthUser};
use super::{ApiError, AppState};
use crate::infra::agent::assistant::Audience;
use crate::infra::agent_specs::{self, StoredSpec, StoredVersion};
use crate::infra::ai_usage;

pub(super) const SPECS: &str = "/admin/agent/specs";
pub(super) const CHECK: &str = "/admin/agent/specs/check";
pub(super) const RENDER: &str = "/admin/agent/specs/render";
pub(super) const ONE: &str = "/admin/agent/specs/{name}/{version}";
pub(super) const ON: &str = "/admin/agent/spec-agents";
pub(super) const ON_ONE: &str = "/admin/agent/spec-agents/{name}";

/// The spec routes.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route(SPECS, get(list).post(save))
        .route(CHECK, post(check))
        .route(RENDER, post(render))
        .route(ONE, get(read))
        .route(ON, get(turned_on))
        .route(ON_ONE, put(turn_on).delete(turn_off))
}

/// What the owner's assistant may be given is the ceiling for any spec.
fn host_caps() -> HostCaps {
    let caps = Audience::Admin.caps();
    HostCaps {
        max_tier: caps.max_tier,
        max_effect: caps.max_effect,
        limits: caps.limits,
    }
}

/// Checks `text` against the packs the owner's assistant is built from.
async fn report_for(
    state: &AppState,
    owner: &AuthUser,
    text: &str,
) -> Result<(SpecReport, Option<i32>), ApiError> {
    let token = auth::encode_jwt(owner.user_id).map_err(|_| ApiError::Internal)?;
    let domains = &state.agent_domains;
    let cardless = ai_usage::load_features(&state.pool)
        .await
        .settings_without_card;
    let roster = domains.owner_roster(&state.pool, domains.owner_port(token), None, cardless)?;
    // A turned-on spec of the same name is not in the way: saving its next version is how it changes.
    let taken: BTreeSet<String> = [Audience::Admin, Audience::Guest]
        .into_iter()
        .flat_map(|audience| domains.declared_agent_names(audience))
        .collect();
    // The version rule needs the newest stored version of whichever name the draft carries, so it is read first.
    let (latest, stored) = match AgentSpec::from_toml(text) {
        Ok(spec) => {
            let latest = agent_specs::latest_version(&state.pool, &spec.name).await?;
            let same_text = match (latest, spec.to_toml()) {
                (Some(version), Ok(canonical)) => {
                    agent_specs::get(&state.pool, &spec.name, version)
                        .await?
                        .is_some_and(|row| {
                            row.content_hash == agent_specs::content_hash(&canonical)
                        })
                }
                _ => false,
            };
            let stored = latest
                .and_then(|version| u32::try_from(version).ok())
                .map(|version| Stored { version, same_text });
            (latest, stored)
        }
        Err(_) => (None, None),
    };
    let report = spec_check::check(text, &roster.packs, &host_caps(), &taken, |_| stored);
    Ok((report, latest))
}

#[derive(Deserialize)]
struct Draft {
    toml: String,
}

#[derive(Serialize)]
struct Checked {
    #[serde(flatten)]
    report: SpecReport,
    /// The spec as the editor's TOML pane shows it, so a form edit and a text edit meet in one shape.
    canonical: Option<String>,
    content_hash: Option<String>,
    /// The highest version already stored under this name.
    stored_version: Option<i32>,
}

async fn check(
    owner: AuthUser,
    State(state): State<AppState>,
    Json(draft): Json<Draft>,
) -> Result<Json<Checked>, ApiError> {
    let (report, stored_version) = report_for(&state, &owner, &draft.toml).await?;
    let canonical = report.spec.as_ref().and_then(|spec| spec.to_toml().ok());
    let content_hash = canonical.as_deref().map(agent_specs::content_hash);
    Ok(Json(Checked {
        report,
        canonical,
        content_hash,
        stored_version,
    }))
}

#[derive(Deserialize)]
struct FormSpec {
    spec: AgentSpec,
}

#[derive(Serialize)]
struct Rendered {
    toml: String,
}

async fn render(_owner: AuthUser, Json(form): Json<FormSpec>) -> Result<Json<Rendered>, ApiError> {
    let toml = form
        .spec
        .to_toml()
        .map_err(|error| ApiError::BadRequest(error.to_string()))?;
    Ok(Json(Rendered { toml }))
}

#[derive(Deserialize)]
struct Save {
    toml: String,
    #[serde(default)]
    note: String,
}

#[derive(Serialize)]
struct Saved {
    name: String,
    version: u32,
    content_hash: String,
}

/// Stores the draft as a new version. It must read as a spec and carry a version above the stored ones; the other checks are
/// advice, because a draft may name a pack that is not installed yet.
async fn save(
    _owner: AuthUser,
    State(state): State<AppState>,
    Json(request): Json<Save>,
) -> Result<Json<Saved>, ApiError> {
    let spec = AgentSpec::from_toml(&request.toml)
        .map_err(|error| ApiError::BadRequest(error.to_string()))?;
    let latest = agent_specs::latest_version(&state.pool, &spec.name).await?;
    if let Some(stored) = latest
        && i64::from(spec.version) <= i64::from(stored)
    {
        return Err(ApiError::Conflict(format!(
            "version {stored} of `{}` is already stored; this change needs version {}",
            spec.name,
            stored + 1
        )));
    }
    let canonical = spec
        .to_toml()
        .map_err(|error| ApiError::BadRequest(error.to_string()))?;
    let hash = agent_specs::content_hash(&canonical);
    let version = i32::try_from(spec.version)
        .map_err(|_| ApiError::BadRequest("the version is too large".to_owned()))?;
    let note: String = request.note.trim().chars().take(200).collect();
    agent_specs::insert(
        &state.pool,
        &spec.name,
        version,
        &request.toml,
        &hash,
        &note,
    )
    .await?;
    Ok(Json(Saved {
        name: spec.name,
        version: spec.version,
        content_hash: hash,
    }))
}

async fn list(
    _owner: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Vec<StoredVersion>>, ApiError> {
    Ok(Json(agent_specs::list(&state.pool).await?))
}

async fn read(
    _owner: AuthUser,
    State(state): State<AppState>,
    Path((name, version)): Path<(String, i32)>,
) -> Result<Json<StoredSpec>, ApiError> {
    agent_specs::get(&state.pool, &name, version)
        .await?
        .map(Json)
        .ok_or(ApiError::NotFound)
}

/// The versions that are turned on, by spec name.
async fn turned_on(
    _owner: AuthUser,
    State(state): State<AppState>,
) -> Json<std::collections::BTreeMap<String, i32>> {
    Json(
        state
            .agent_domains
            .spec_agents()
            .all()
            .into_iter()
            .map(|(name, on)| (name, on.version))
            .collect(),
    )
}

#[derive(Deserialize)]
struct TurnOn {
    version: i32,
}

/// Turns a stored version on as an agent of the owner's assistant. Every check must pass, as they do when the agent is
/// compiled; the version that was on under the name is replaced, and runs already going keep what they started with.
async fn turn_on(
    owner: AuthUser,
    State(state): State<AppState>,
    Path(name): Path<String>,
    Json(request): Json<TurnOn>,
) -> Result<Json<std::collections::BTreeMap<String, i32>>, ApiError> {
    let stored = agent_specs::get(&state.pool, &name, request.version)
        .await?
        .ok_or(ApiError::NotFound)?;
    let (report, _) = report_for(&state, &owner, &stored.toml).await?;
    let spec = match report.spec.clone().filter(|_| report.ok) {
        Some(spec) => spec,
        None => {
            let failed: Vec<&str> = report
                .checks
                .iter()
                .filter(|check| check.state == spec_check::CheckState::Fail)
                .map(|check| check.text.as_str())
                .collect();
            return Err(ApiError::Conflict(format!(
                "`{name}` version {} cannot be turned on: {}",
                request.version,
                failed.join("; ")
            )));
        }
    };
    let routes = crate::api::agent::route_names(&state).await?;
    for route in std::iter::once(&spec.route.primary).chain(&spec.route.fallback) {
        if !routes.contains(route) {
            return Err(ApiError::Conflict(format!(
                "`{name}` asks for the model `{route}`, which this site does not have"
            )));
        }
    }
    state
        .agent_domains
        .spec_agents()
        .turn_on(&state.pool, request.version, spec)
        .await?;
    Ok(turned_on(owner, State(state)).await)
}

/// Turns the agent off. Its stored versions stay.
async fn turn_off(
    owner: AuthUser,
    State(state): State<AppState>,
    Path(name): Path<String>,
) -> Result<Json<std::collections::BTreeMap<String, i32>>, ApiError> {
    if !state
        .agent_domains
        .spec_agents()
        .turn_off(&state.pool, &name)
        .await?
    {
        return Err(ApiError::NotFound);
    }
    Ok(turned_on(owner, State(state)).await)
}
