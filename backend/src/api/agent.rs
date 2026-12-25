//! The assistant's HTTP surface (docs/AGENT-PLAN.md §4, §58.5). Every route is for the signed-in owner: each handler takes
//! [`AuthUser`] first, so a request without a valid token is refused before anything else is read, and a test below walks
//! the whole route list to keep it that way.

use std::convert::Infallible;
use std::sync::Arc;
use std::time::Duration;

use agent_core::{CallId, Finding, Frame, Provenance, RunId, RunState, ToolErrorClass};
use agent_ports::stores::ConversationFilter;
use agent_ports::{Inbound, RunStore, ToolError, ToolOutput};
use agent_runtime::capacity::{Class, Refusal};
use agent_runtime::hub::{DeliverError, Hub, LaunchError, Watch};
use axum::Json;
use axum::Router;
use axum::body::{Body, Bytes};
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use serde::Deserialize;
use serde_json::Value;
use sqlx::PgPool;
use uuid::Uuid;

use super::agent_waiting::WaitingBell;
use super::ai::{check_ai_rate_limit, load};
use super::auth::AuthUser;
use super::state::RunPool;
use super::{ApiError, AppState};
use crate::app::writing::{self, SHOWN};
use crate::domain::AiFeature;
use crate::infra::agent::answer_ratings::{self, Rating};
use crate::infra::agent::assistant::{self, Audience, Background, Opening};
use crate::infra::agent::based_on;
use crate::infra::agent::chat_mode::ChatMode;
use crate::infra::agent::context;
use crate::infra::agent::dials::{self, Standing};
use crate::infra::agent::domains::AgentDomains;
use crate::infra::agent::files;
use crate::infra::agent::findings::{self, TookIn};
use crate::infra::agent::finished;
use crate::infra::agent::given::{self, Given, GivenKind, LeftOut};
use crate::infra::agent::inbox::{self, Waiting};
use crate::infra::agent::interview_pack;
use crate::infra::agent::jobs;
use crate::infra::agent::journal;
use crate::infra::agent::kill_switches::Kind;
use crate::infra::agent::memory_scope::Scope;
use crate::infra::agent::quota;
use crate::infra::agent::reply::{self, Passage, Reply};
use crate::infra::agent::run_index;
use crate::infra::agent::run_requests::{self, Claim};
use crate::infra::agent::stores::Stores;
use crate::infra::agent::thread_clear;
use crate::infra::agent::thread_search::{self, Has, Search};
use crate::infra::agent::threads::{self, Asked, Ending, Patch, Place};
use crate::infra::agent::turn_search;
use crate::infra::agent::undo::{self, Undo};
use crate::infra::agent::waiting;
use crate::infra::agent::{
    memory, memory_cleanup, memory_export, memory_judge, memory_merge, memory_scope, reworded,
    style_sheet, voice,
};
use crate::infra::ai::model::MeteredModel;
use crate::infra::ai::model_list;
use crate::infra::ai_job_votes::{self, Say};
use crate::infra::ai_usage::{self, Call, CallKind};
use crate::infra::insights::owner_clock;
use crate::infra::ratelimit::RateLimiter;
use crate::infra::retrieval;

/// Long enough for a pasted section or brief (the editor's own instruction limit is the same);
/// 4,000 refused a paragraph pasted into the chat with "prompt must be at most 4000 characters".
const MAX_PROMPT_CHARS: usize = 20_000;

// The paths of every assistant route. The access test below posts to each one without a valid owner token, so a new
// route belongs here and in `paths()`.
const START: &str = "/admin/agent/runs";
const CANCEL: &str = "/admin/agent/runs/{id}/cancel";
const PAUSE: &str = "/admin/agent/runs/{id}/pause";
const RATING: &str = "/admin/agent/runs/{id}/rating";
const ANSWER_RULES: &str = "/admin/agent/answer-rules";
const ANSWER_RULES_UNDO: &str = "/admin/agent/answer-rules/undo";
const RESUME: &str = "/admin/agent/runs/{id}/resume";
const SAY: &str = "/admin/agent/runs/{id}/say";
const DECISION: &str = "/admin/agent/runs/{id}/decision";
const TOOL_RESULT: &str = "/admin/agent/runs/{id}/tool_result";
const FRAMES: &str = "/admin/agent/runs/{id}/frames";
const BASED_ON: &str = "/admin/agent/runs/{id}/based-on";
const ESTIMATE: &str = "/admin/agent/estimate";
const EVENTS: &str = "/admin/agent/runs/{id}/events";
const THREADS: &str = "/admin/agent/threads";
const THREAD: &str = "/admin/agent/threads/{id}";
const THREAD_HOLDS: &str = "/admin/agent/threads/{id}/holds";
const THREAD_COPY: &str = "/admin/agent/threads/{id}/copy";
const THREAD_WAYS: &str = "/admin/agent/threads/{id}/ways/{run}";
const THREAD_CLEAR: &str = "/admin/agent/threads/{id}/clear";
const MEMORIES: &str = "/admin/agent/memories";
const MEMORY: &str = "/admin/agent/memories/{id}";
const MEMORY_REVIEW: &str = "/admin/agent/memories/review";
const MEMORY_SCOPES: &str = "/admin/agent/memories/scopes";
const MEMORY_FORGET: &str = "/admin/agent/memories/forget";
const MEMORY_SUGGEST: &str = "/admin/agent/memories/suggest";
const STYLE_SHEET: &str = "/admin/agent/style-sheet";
const VOICE_READ: &str = "/admin/agent/voice/read";
const MEMORY_RECALLS: &str = "/admin/agent/memories/{id}/recalls";
const MEMORY_EXPORT: &str = "/admin/agent/memories/export";
const MEMORY_SEED: &str = "/admin/agent/memories/seed";
const MEMORY_CONFLICTS: &str = "/admin/agent/memories/conflicts";
const MEMORY_WORDING: &str = "/admin/agent/memories/wording";
const JOURNAL: &str = "/admin/agent/journal";
const PREFERENCE_CHANGES: &str = "/admin/agent/journal/preferences";
/// The runs that changed something, newest first.
const JOURNAL_RUNS: &str = "/admin/agent/journal/runs";
const EDITED: &str = "/admin/agent/edited";
const JOURNAL_UNDO: &str = "/admin/agent/journal/{id}/undo";
/// A draft as it would read with the waiting changes in it; saves nothing.
const FINISHED: &str = "/admin/agent/finished";
const INBOX: &str = "/admin/agent/inbox";
const JOBS: &str = "/admin/agent/jobs";
const PACKS: &str = "/admin/agent/packs";
const REACH: &str = "/admin/agent/reach";
const SETUP: &str = "/admin/agent/setup";
const TOOL_USAGE: &str = "/admin/agent/tools/usage";
const PACK_SWITCH: &str = "/admin/agent/packs/{name}/switch";
const PACKS_RELOAD: &str = "/admin/agent/packs/reload";
const SKILL_EXPORT: &str = "/admin/agent/skills/{name}/export";
const SKILLS_EXPORT: &str = "/admin/agent/skills.zip";
const SKILLS_CHECK: &str = "/admin/agent/skills/check";
const SKILLS: &str = "/admin/agent/skills";
const SKILLS_IMPORT: &str = "/admin/agent/skills/import";
const SKILL_ITEM: &str = "/admin/agent/skills/{name}";
const SKILL_SWITCH: &str = "/admin/agent/skills/{name}/switch";
const TOOL_SWITCH: &str = "/admin/agent/tools/{name}/switch";
const ROUTE_SWITCH: &str = "/admin/agent/routes/{name}/switch";
const MODELS_AVAILABLE: &str = "/admin/agent/models/available";
const SWARM: &str = "/admin/agent/swarm";
const AGENT_ROUTES: &str = "/admin/agent/routes";
const RUN_LIMITS: &str = "/admin/agent/limits";

/// The assistant's routes.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route(START, post(start))
        .route(CANCEL, post(cancel))
        .route(PAUSE, post(pause))
        .route(RESUME, post(resume))
        .route(SAY, post(say))
        .route(DECISION, post(decision))
        .route(TOOL_RESULT, post(tool_result))
        .route(EVENTS, get(events))
        .route(FRAMES, get(run_frames))
        .route(BASED_ON, get(based_on_of))
        .route(ESTIMATE, get(estimate))
        .route(THREADS, get(list_threads))
        .route(THREAD, get(show_thread).patch(update_thread))
        .route(THREAD_HOLDS, get(thread_holds))
        .route(THREAD_COPY, post(copy_thread))
        .route(THREAD_WAYS, get(thread_ways))
        .route(THREAD_CLEAR, post(clear_thread))
        .route(MEMORIES, get(list_memories).post(add_memory))
        .route(MEMORY_REVIEW, get(review_memories))
        .route(MEMORY_SCOPES, get(memory_scopes))
        .route(MEMORY_FORGET, post(forget_memories))
        .route(MEMORY_SUGGEST, post(suggest_memories))
        .route(MEMORY_SEED, post(seed_memories))
        .route(MEMORY_EXPORT, get(export_memories))
        .route(MEMORY_RECALLS, get(memory_recalls))
        .route(STYLE_SHEET, get(show_style_sheet).put(save_style_sheet))
        .route(VOICE_READ, post(read_voice))
        .route(MEMORY_CONFLICTS, post(memory_conflicts))
        .route(MEMORY_WORDING, post(memory_wording))
        .route(MEMORY, axum::routing::patch(update_memory))
        .route(JOURNAL, get(list_journal))
        .route(PREFERENCE_CHANGES, get(preference_changes))
        .route(JOURNAL_RUNS, get(list_changed_runs))
        .route(EDITED, get(edited))
        .route(
            RATING,
            axum::routing::put(rate_answer).delete(unrate_answer),
        )
        .route(ANSWER_RULES, post(decide_answer_rule))
        .route(ANSWER_RULES_UNDO, post(undo_answer_rule))
        .route(JOURNAL_UNDO, post(undo_change))
        .route(FINISHED, post(finished_draft))
        .route(INBOX, get(inbox))
        .route(JOBS, get(jobs))
        .route(PACKS, get(packs))
        .route(REACH, get(reach))
        .route(SETUP, get(setup))
        .route(TOOL_USAGE, get(tool_usage))
        .route(PACK_SWITCH, post(switch_pack))
        .route(SKILL_EXPORT, get(export_skill))
        .route(SKILLS_EXPORT, get(export_skills))
        .route(SKILLS_CHECK, post(check_skills))
        .route(SKILLS, get(list_skills))
        .route(PACKS_RELOAD, post(reload_packs))
        .route(MODELS_AVAILABLE, post(available_models))
        .route(SKILLS_IMPORT, post(import_skills))
        .route(SKILL_ITEM, axum::routing::delete(remove_skill))
        .route(SKILL_SWITCH, post(switch_skill))
        .route(TOOL_SWITCH, post(switch_tool))
        .route(ROUTE_SWITCH, post(switch_route))
        .route(SWARM, get(get_swarm).put(put_swarm))
        .route(AGENT_ROUTES, get(get_routes).put(put_routes))
        .route(RUN_LIMITS, get(get_run_limits).put(put_run_limits))
}

#[derive(Deserialize)]
pub struct StartReq {
    pub(super) prompt: String,
    /// The conversation to continue; a new one starts when it is left out.
    pub(super) thread: Option<Uuid>,
    /// The admin agent to run, by name; the owner's default assistant when left out. Agents come from the contracts.
    agent: Option<String>,
    /// What the owner has open (the draft in the editor). Background for this turn: used by the run and its log, not shown
    /// in the conversation. Cut to the context window like any long draft.
    #[serde(default)]
    context: Option<String>,
    /// Whether people other than the owner wrote any of `context`: a file, an imported draft. A client that does not say is
    /// taken to mean yes.
    #[serde(default = "yes")]
    context_outside: bool,
    /// The post or series open while the owner asks: its notes are recalled besides the ones for everything.
    #[serde(default)]
    open: memory_scope::Open,
    /// How much this turn may do: Ask, Edit (the default) or Auto. See [`ChatMode`].
    #[serde(default)]
    mode: ChatMode,
    /// Ask for a numbered plan first and use no tool until the owner says to go on (docs/AGENT-PLAN.md §53 C2).
    #[serde(default)]
    plan_first: bool,
    /// Answer this turn with the small model, offered when the main one could not be reached (§56).
    #[serde(default)]
    small_model: bool,
    /// The files that go with this message, by the id `POST /admin/agent/files` gave each.
    #[serde(default)]
    pub(super) files: Vec<Uuid>,
    /// Go on from this turn of `thread` instead of its last one ("Branch from here").
    #[serde(default)]
    after: Option<Uuid>,
    /// Ask again in the place of this turn of `thread` ("Edit and resend", "Regenerate"). The turn and what followed it stay.
    #[serde(default)]
    instead_of: Option<Uuid>,
    /// The earlier answer of `thread` this is about, with the words of it that are meant. It says nothing of where the message goes.
    #[serde(default)]
    pub(super) reply_to: Option<Reply>,
}

impl StartReq {
    pub(super) fn place(&self) -> Result<Place, ApiError> {
        match (self.after, self.instead_of) {
            (None, None) => Ok(Place::End),
            (Some(run), None) => Ok(Place::After(run)),
            (None, Some(run)) => Ok(Place::InsteadOf(run)),
            (Some(_), Some(_)) => Err(ApiError::BadRequest(
                "a message goes after a turn or in its place, not both".into(),
            )),
        }
    }
}

fn yes() -> bool {
    true
}

/// What the model is told when the owner asked to see a plan before anything runs.
const PLAN_FIRST_NOTE: &str = "The owner asked to see a plan first. Do not call any tool in this turn. Reply with a short \
numbered plan: one line per step, naming the tool you would use and what for, then one line saying what you expect to change, \
if anything. Stop there and wait for the owner to say go on or to change the plan.";

/// Names the conversation a run belongs to, so the client can continue it.
const THREAD_HEADER: &str = "x-thread-id";

/// How many of the frames in an [`events`] stream were sent before it began, so a page that joins a run late does not do a
/// second time what the run asked of the page that was open then.
const BEHIND_HEADER: &str = "x-frames-behind";

/// Collects what a run says so the thread keeps the answer, and records how the turn ended. It watches the run on its own,
/// apart from any browser, so the turn is recorded whether or not anyone is still looking. Dropped before the last frame
/// (the server is stopping) it records nothing: the turn stays running and the next start carries the run on (§62 B3).
struct TurnRecorder {
    pool: PgPool,
    stores: Stores,
    run: Uuid,
    said: String,
    ended: bool,
}

impl TurnRecorder {
    fn hear(&mut self, frame: &Frame) {
        match frame {
            Frame::Text { text } => self.said.push_str(text),
            Frame::Finished { run } => self.end(turn_ending(&run.state)),
            Frame::Failed { .. } => self.end(Ending::Failed),
            _ => {}
        }
    }

    fn end(&mut self, ending: Ending) {
        if std::mem::replace(&mut self.ended, true) {
            return;
        }
        let (pool, stores) = (self.pool.clone(), self.stores.clone());
        let (run, said) = (self.run, std::mem::take(&mut self.said));
        tokio::spawn(async move {
            let took_in = took_in(&pool, run).await;
            if let Err(error) = threads::end_turn(&stores, run, &said, ending, &took_in).await {
                tracing::error!(%error, "a conversation turn could not be closed");
            } else if let Err(error) = summarise_older_turns(&pool, &stores, run).await {
                tracing::warn!(?error, "a conversation's summary could not be written");
            }
            turn_search::embed_in_background(pool, stores.turns);
        });
    }
}

/// How a turn ended. A run that says `finished` may still have been stopped by a rule or a failing model with nothing
/// said; kept as a finished turn it would reopen as an empty answer with no reason and no Retry.
fn turn_ending(state: &RunState) -> Ending {
    match run_index::ending_of(state) {
        "finished" => Ending::Finished,
        "failed" => Ending::Failed,
        _ => Ending::Stopped,
    }
}

/// Folds what the next question will no longer be shown whole into the conversation's summary, one of the small jobs. Does
/// nothing when the assistant cannot be asked (no key, switched off, over its cap).
async fn summarise_older_turns(pool: &PgPool, stores: &Stores, run: Uuid) -> Result<(), ApiError> {
    let Some(thread) = threads::thread_of(stores, run).await? else {
        return Ok(());
    };
    let settings = load(pool).await?.for_small_jobs();
    let label = "conversation summary";
    if let Some(model) =
        MeteredModel::admitted(pool, Arc::new(settings), AiFeature::Agent, label).await
    {
        context::compact(stores, &model, thread, run).await?;
    }
    Ok(())
}

/// What the run took in, read from its log. A log that cannot be read costs the turn its findings, not its answer, and the
/// answer then counts as one that may repeat text from outside.
async fn took_in(pool: &PgPool, run: Uuid) -> TookIn {
    match crate::infra::agent::run_store(pool.clone())
        .load(RunId(run))
        .await
    {
        Ok(records) => findings::took_in(&records),
        Err(error) => {
            tracing::warn!(%error, %run, "what a turn took in could not be read from its log");
            TookIn {
                outside_text: true,
                ..TookIn::default()
            }
        }
    }
}

pub(super) fn checked_prompt(raw: &str) -> Result<&str, ApiError> {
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

/// Starts a run and streams it as lines of JSON, one [`Frame`] per line. Closing the connection leaves the run going:
/// Stop is its own request, and [`events`] picks the stream up again. A request that carries an `Idempotency-Key` starts
/// one run however often it is sent: the repeat gets the first run's stream (plan §63 H1).
pub async fn start(
    user: AuthUser,
    State(RunPool(pool)): State<RunPool>,
    State(hub): State<Hub>,
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(req): Json<StartReq>,
) -> Result<Response, ApiError> {
    let key = idempotency_key(&headers)?;
    let run = RunId(Uuid::now_v7());
    if let Some(key) = &key
        && let Claim::Repeat(earlier) = run_requests::claim(&pool, user.user_id, key, run.0).await?
    {
        return reattach(&hub, &state.run_stores, RunId(earlier)).await;
    }
    // Asking here again is going on with it.
    if let Some(thread) = req.thread {
        threads::set_paused(&state.run_stores, thread, false).await?;
    }
    let started = begin(user.user_id, pool.clone(), hub, state, req, run).await;
    if started.is_err()
        && let Some(key) = &key
        && let Err(error) = run_requests::release(&pool, user.user_id, key, run.0).await
    {
        tracing::warn!(%error, "a request key of a start that failed could not be given back");
    }
    started
}

/// The stream of the run an earlier request with the same key started, from its first frame. A run that ended a while ago
/// is gone from here; its answer is in the conversation.
async fn reattach(hub: &Hub, stores: &Stores, run: RunId) -> Result<Response, ApiError> {
    let watch = hub.watch(run, 0).ok_or_else(|| {
        ApiError::Conflict(
            "that message was already sent; the answer is in the conversation".to_owned(),
        )
    })?;
    let mut response = frame_stream(watch);
    if let Some(thread) = threads::thread_of(stores, run.0).await?
        && let Ok(value) = HeaderValue::from_str(&thread.to_string())
    {
        response.headers_mut().insert(THREAD_HEADER, value);
    }
    Ok(response)
}

/// What an interview turn is told: the skill, and everything the owner has said in the conversation, this message last.
async fn interview_note(
    stores: &Stores,
    domains: &AgentDomains,
    before: Option<Uuid>,
    prompt: &str,
) -> Result<String, ApiError> {
    let skill = domains
        .owner_skills()
        .into_iter()
        .find(|skill| skill.name == interview_pack::SKILL)
        .ok_or(ApiError::Internal)?;
    let mut said = threads::said(stores, before).await?;
    said.push(prompt.to_owned());
    Ok(interview_pack::mode_note(&skill.body, &said))
}

/// What the model is given for a turn, in the order the owner reads it.
fn given_for(
    sheet: &str,
    recalled: &[memory::Memory],
    earlier: Vec<Given>,
    background: Option<&str>,
) -> Vec<Given> {
    let sheet_chars = sheet.trim().chars().count();
    let memory_chars = recalled.iter().map(|one| one.body.chars().count()).sum();
    let page = background.unwrap_or_default().trim();
    [
        Given::of(GivenKind::StyleSheet, 1, sheet_chars, []),
        Given::of(
            GivenKind::Memories,
            recalled.len(),
            memory_chars,
            recalled.iter().map(|one| one.body.clone()),
        ),
    ]
    .into_iter()
    .flatten()
    .chain(earlier)
    .chain(Given::of(
        GivenKind::Page,
        1,
        page.chars().count(),
        page.lines().next().map(str::to_owned),
    ))
    .collect()
}

/// What the usage log says of an owner's run: a question they asked, or a routine that started by itself.
pub(super) fn call_of(pool: &PgPool, class: Class) -> Call {
    let kind = CallKind::Feature(AiFeature::Agent);
    match class {
        Class::Background => Call::by_itself(pool, kind, "Routine"),
        _ => Call::by_owner(pool, kind, "Answer in a conversation"),
    }
}

/// Starts the run `run` for `owner`.
pub(super) async fn begin(
    owner: Uuid,
    pool: PgPool,
    hub: Hub,
    state: AppState,
    req: StartReq,
    run: RunId,
) -> Result<Response, ApiError> {
    let prompt = checked_prompt(&req.prompt)?;
    ai_usage::admit(&pool, AiFeature::Agent).await?;
    let settings = load(&pool).await?;
    let domains = &state.agent_domains;
    if let Some(agent) = req.agent.as_deref()
        && !domains.has_agent(Audience::Admin, agent)
    {
        return Err(ApiError::BadRequest(format!(
            "there is no assistant agent called `{agent}`"
        )));
    }
    let token = super::auth::encode_jwt(owner).map_err(|_| ApiError::Internal)?;
    let cardless = ai_usage::load_features(&pool).await.settings_without_card;
    let mut roster = domains.owner_roster(
        &pool,
        domains.owner_port(token),
        req.agent.as_deref(),
        cardless,
    )?;
    let standing = dials::standing(&pool, owner, &roster.descriptors()).await?;
    roster.only_route = req.small_model.then_some(assistant::SMALL_ROUTE);
    quota::admit_start(&pool, Audience::Admin, &roster.quota).await?;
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
    req.mode.shape(&mut assistant.config, &domains.auto_tools());
    standing.shape(&mut assistant.config);
    let attached = files::chosen(&pool, &req.files).await?;

    let mut scopes = memory_scope::scopes_of(&pool, &req.open).await?;
    let place = req.place()?;
    let (thread, opened, before, ended_at) = match req.thread {
        Some(thread) => {
            if !threads::exists(&state.run_stores, thread).await? {
                return Err(ApiError::NotFound);
            }
            let ended_at = threads::turn_before(&state.run_stores, thread, Place::End)
                .await?
                .flatten();
            let before = threads::turn_before(&state.run_stores, thread, place)
                .await?
                .ok_or(ApiError::NotFound)?;
            (thread, None, before, ended_at)
        }
        None if place != Place::End => return Err(ApiError::NotFound),
        None => {
            let thread = threads::create(&state.run_stores, &threads::title_from(prompt)).await?;
            (thread, Some(thread), None, None)
        }
    };
    let passage = match &req.reply_to {
        Some(reply) => Some(
            reply::passage(&state.run_stores, thread, reply)
                .await?
                .ok_or(ApiError::NotFound)?,
        ),
        None => None,
    };
    match scopes.first() {
        Some(open) => threads::set_about(&state.run_stores, thread, open).await?,
        // Asked from the Assistant page: it goes on being about what it was started over.
        None => {
            if let Some(about) = threads::about(&state.run_stores, thread).await? {
                scopes = memory_scope::scopes_of(&pool, &about.into()).await?;
            }
        }
    }
    let left_out = LeftOut::from_names(&threads::left_out(&state.run_stores, thread).await?);
    let mut earlier = context::assemble(&state.run_stores, thread, before, &left_out).await?;
    let background = req
        .context
        .as_deref()
        .map(|context| writing::fit_draft(context, SHOWN));
    let recalled = if left_out.has(GivenKind::Memories) {
        Vec::new()
    } else {
        let asked = writing::start_of(prompt, 1_000);
        let by_meaning = memory::embed_question(&pool, &state.run_stores, asked, run.0).await;
        memory::recall_by_meaning(
            &state.run_stores,
            Some(run.0),
            asked,
            &scopes,
            by_meaning.as_ref(),
        )
        .await?
    };
    let sheet = if left_out.has(GivenKind::StyleSheet) {
        String::new()
    } else {
        style_sheet::get(&pool).await?
    };
    // The files of a turn the owner left, or took out with the rest of the conversation, are not shown again.
    let follows = before.filter(|_| !left_out.has(GivenKind::Earlier));
    let shown = files::shown_with(&pool, follows, &attached).await?;
    let mut given = given_for(
        &sheet,
        &recalled,
        std::mem::take(&mut earlier.given),
        background.as_deref(),
    );
    given.extend(passage.as_ref().and_then(Passage::as_given));
    given.extend(files::as_given(&pool, &shown).await?);
    let notes = style_sheet::with_notes(&sheet, memory::as_notes(&recalled));
    let mode_note = match req.mode {
        ChatMode::Interview => {
            Some(interview_note(&state.run_stores, domains, before, prompt).await?)
        }
        mode => mode.note().map(str::to_owned),
    };
    // Ask mode and an interview say already that no change can be made.
    let standing_note = match req.mode {
        ChatMode::Edit | ChatMode::Auto => standing.note(),
        ChatMode::Ask | ChatMode::Interview => None,
    };
    let notes = [notes, mode_note, standing_note]
        .into_iter()
        .flatten()
        .reduce(|before, more| format!("{before}\n\n{more}"));
    // Without it a model takes the day its training ended for today, and "next Friday" lands years back.
    let today = owner_clock::load(&pool)
        .await?
        .today(time::OffsetDateTime::now_utc());
    let notes = Some(match notes {
        Some(notes) => format!("{today}\n\n{notes}"),
        None => today,
    });
    let notes = if req.plan_first {
        match notes {
            Some(notes) => Some(format!("{notes}\n\n{PLAN_FIRST_NOTE}")),
            None => Some(PLAN_FIRST_NOTE.to_owned()),
        }
    } else {
        notes
    };
    // Memories kept since the last run get their vector now, for the next one.
    memory::embed_in_background(pool.clone(), state.run_stores.clone());
    run_index::register_chat(
        &pool,
        run.0,
        owner,
        req.agent.as_deref(),
        req.mode,
        &standing,
    )
    .await?;
    let asked = Asked {
        prompt,
        replies_to: passage.as_ref().map(|passage| passage.of.clone()),
        given: &given,
    };
    threads::begin_turn_after(&state.run_stores, thread, run.0, before, asked).await?;
    files::keep_with_turn(&pool, run.0, &attached).await?;
    let opening = assistant.opening(Opening {
        asker: Some(Provenance::Owner),
        notes: notes.as_deref(),
        open_work: background.as_deref().map(|text| Background {
            text,
            outside_text: req.context_outside,
        }),
        reply_to: passage.as_ref().map(Passage::as_background),
        earlier,
        prompt,
    });
    let launched = hub.launch(
        assistant.class,
        assistant.runtime.clone(),
        run,
        files::beside_the_question(opening, files::parts_for(&pool, shown).await?),
        assistant.config.clone(),
        |fault| {
            tracing::error!(error = %fault, "an assistant run could not be driven");
        },
    );
    let watch = match launched {
        Ok(watch) => watch,
        Err(refused) => {
            run_index::finish(&pool, run.0, "interrupted", None).await?;
            threads::withdraw_turn(&state.run_stores, run.0, opened, ended_at).await?;
            return Err(not_launched(&hub, refused));
        }
    };
    follow_run(&hub, &pool, &state.run_stores, run);

    let mut response = frame_stream(watch);
    if let Ok(value) = HeaderValue::from_str(&thread.to_string()) {
        response.headers_mut().insert(THREAD_HEADER, value);
    }
    Ok(response)
}

/// Why a run of the owner's that the hub did not start was not started.
pub(super) fn not_launched(hub: &Hub, refused: LaunchError) -> ApiError {
    match refused {
        LaunchError::Refused { reason, .. } => assistant_busy(
            reason,
            format!(
                "The assistant is already working on {} requests. Try again when one finishes.",
                hub.working_runs()
            ),
        ),
        LaunchError::Draining => {
            ApiError::Unavailable("The server is restarting. Try again in a minute.".into())
        }
        // A fresh time-ordered id cannot already be known.
        LaunchError::Duplicate => ApiError::Internal,
    }
}

/// The refusal of a run the hub would not take: what to tell the person and when to try again.
pub(super) fn assistant_busy(reason: Refusal, when_full: String) -> ApiError {
    let message = match reason {
        Refusal::Full => when_full,
        Refusal::Memory => {
            "The assistant is holding a lot of conversation in memory right now. Try again in half a minute."
                .to_owned()
        }
    };
    ApiError::AssistantBusy {
        message,
        retry_after: Duration::from_secs(reason.retry_after_secs()),
    }
}

/// Keeps the turn's answer and the run index's ending, each from its own watch so neither depends on a browser.
pub(super) fn follow_run(hub: &Hub, pool: &PgPool, stores: &Stores, run: RunId) {
    if let Some(tap) = hub.watch(run, 0) {
        tokio::spawn(record_turn(tap, pool.clone(), stores.clone(), run.0));
    }
    if let Some(tap) = hub.watch(run, 0) {
        tokio::spawn(run_index::follow(
            pool.clone(),
            run_index::Audience::Admin,
            tap,
            run.0,
        ));
    }
}

/// How long a carried-on run has to go on before the restart it survived no longer counts against it.
const CARRIED_ON_WELL_AFTER: Duration = Duration::from_secs(5 * 60);

/// At start-up, carries on the owner's runs a stop cut off (plan §62 B3): each is claimed once, so a second process
/// starting at the same moment leaves it alone, then driven from its log in the owner's hub. A run the assistant can no
/// longer take (switched off, no key) is closed as interrupted. Failures are logged; start-up goes on.
pub async fn resume_unfinished(state: AppState) {
    if let Err(error) = resume_all(&state).await {
        tracing::error!(?error, "unfinished assistant runs could not be carried on");
    }
}

async fn resume_all(state: &AppState) -> Result<(), ApiError> {
    let (pool, stores) = (&state.run_pool.0, &state.run_stores);
    let runs = run_index::unfinished(pool).await?;
    let keep: Vec<Uuid> = runs.iter().map(|run| run.id).collect();
    let closed = threads::stop_unfinished_except(stores, &keep).await?;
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
            // Over the cap is no reason to close it: the run waits for budget by itself, and may only be waiting for the owner.
            let features = ai_usage::load_features(pool).await;
            if !features.is_on(AiFeature::Agent) {
                return Err(ApiError::BadRequest(
                    "the assistant is switched off".to_owned(),
                ));
            }
            let owner = AuthUser {
                user_id: run.owner_id,
                session_id: None,
            };
            let token = super::auth::encode_jwt(owner.user_id).map_err(|_| ApiError::Internal)?;
            let domains = &state.agent_domains;
            // It goes on as the agent it began with; one that has gone from the contracts closes the run as interrupted.
            let cardless = features.settings_without_card;
            let roster = domains.owner_roster(
                pool,
                domains.owner_port(token),
                run.agent.as_deref(),
                cardless,
            )?;
            let class = if run.background {
                Class::Background
            } else {
                Class::Interactive
            };
            let mut assistant = assistant::assemble(
                pool,
                &settings,
                Audience::Admin,
                roster,
                class,
                domains.governor(),
                call_of(pool, class).in_run(id),
            )
            .await?;
            // The log is replayed under these rules, so they have to be the ones it was written under.
            ChatMode::kept(run.mode.as_deref()).shape(&mut assistant.config, &domains.auto_tools());
            Standing::kept(run.standing.clone()).shape(&mut assistant.config);
            state
                .agent_hub
                .resume(class, assistant.runtime, RunId(id), assistant.config, |fault| {
                    tracing::error!(error = %fault, "a resumed assistant run could not be driven");
                })
                .map_err(|_| ApiError::Internal)?;
            Ok::<_, ApiError>(())
        }
        .await;
        match resumed {
            Ok(()) => {
                tracing::info!(run = %id, "carried on an assistant run after a restart");
                follow_run(&state.agent_hub, pool, stores, RunId(id));
                let pool = pool.clone();
                tokio::spawn(async move {
                    tokio::time::sleep(CARRIED_ON_WELL_AFTER).await;
                    if let Err(error) = run_index::carried_on_well(&pool, id).await {
                        tracing::warn!(%error, run = %id, "a carried-on run could not be marked as healthy");
                    }
                });
            }
            Err(error) => {
                tracing::warn!(run = %id, ?error, "an unfinished assistant run was closed instead of carried on");
                run_index::finish(pool, id, "interrupted", None).await?;
                let took_in = took_in(pool, id).await;
                threads::end_turn(stores, id, "", Ending::Stopped, &took_in).await?;
            }
        }
    }
    Ok(())
}

/// Follows a run to its end and keeps the answer in its conversation.
async fn record_turn(mut watch: Watch, pool: PgPool, stores: Stores, run: Uuid) {
    let mut recorder = TurnRecorder {
        pool,
        stores,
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
        let (line, last) = next_line(watch.next(), KEEPALIVE_EVERY).await?;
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

/// How long a run's stream stays quiet before it says the server is still there. Under half of the 30 s the screen waits
/// before it calls a run stalled, so one late line does not raise the alarm.
const KEEPALIVE_EVERY: Duration = Duration::from_secs(10);

/// The next line of a run's stream and whether it is the last: its next frame, or a blank line when none came within
/// `quiet`. A model can think for minutes and send nothing, which the reader could not tell from a dead connection.
/// Readers skip a blank line and a reconnect's `after` does not count it.
async fn next_line(
    next: impl Future<Output = Option<Frame>>,
    quiet: Duration,
) -> Option<(Bytes, bool)> {
    let Ok(frame) = tokio::time::timeout(quiet, next).await else {
        return Some((Bytes::from_static(b"\n"), false));
    };
    let frame = frame?;
    let last = matches!(frame, Frame::Finished { .. } | Frame::Failed { .. });
    Some((Bytes::from(frame.to_line()), last))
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
    let behind = HeaderValue::from(watch.behind());
    let mut response = frame_stream(watch);
    response.headers_mut().insert(BEHIND_HEADER, behind);
    Ok(response)
}

/// What a run's tools said while it ran (progress, partial results, changed heartbeats), for a trace read after the live
/// stream has gone.
pub async fn run_frames(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(run): Path<Uuid>,
) -> Result<Json<Vec<crate::infra::agent::frame_log::KeptFrame>>, ApiError> {
    Ok(Json(
        crate::infra::agent::frame_log::of_run(&pool, RunId(run))
            .await
            .map_err(crate::error::AppError::from)?,
    ))
}

/// What the history list is asked for. Several of one kind are written with commas between them.
#[derive(Deserialize)]
pub struct ListQuery {
    q: Option<String>,
    #[serde(default)]
    archived: bool,
    #[serde(default)]
    deleted: bool,
    /// `document:<slug>` or `series:<slug>`; any of them.
    #[serde(default, rename = "in")]
    about: String,
    /// `drawing`, `code`, `file`, `link`, `change`; all of them, in one turn.
    #[serde(default)]
    has: String,
    /// `liked`, `wrong`, `waiting`; all of them.
    #[serde(default)]
    is: String,
    /// Asked from this time on, in milliseconds since 1970: only the browser knows when the owner's day begins.
    after: Option<u64>,
    before: Option<u64>,
}

/// The parts of a list written with commas, each read by `read`.
fn listed_parts<T>(list: &str, read: impl Fn(&str) -> Option<T>) -> Result<Vec<T>, ApiError> {
    list.split(',')
        .filter(|part| !part.is_empty())
        .map(|part| {
            read(part)
                .ok_or_else(|| ApiError::BadRequest(format!("There is no filter called {part:?}.")))
        })
        .collect()
}

impl ListQuery {
    fn search(self) -> Result<Search, ApiError> {
        let mut search = Search {
            listing: match (self.deleted, self.archived) {
                (true, _) => threads::Listing::Deleted,
                (false, true) => threads::Listing::Archived,
                (false, false) => threads::Listing::Chats,
            },
            about: listed_parts(&self.about, |part| {
                let (kind, slug) = part.split_once(':')?;
                Scope::from_stored(kind, Some(slug))
            })?,
            has: listed_parts(&self.has, Has::parse)?,
            asked_from_ms: self.after,
            asked_before_ms: self.before,
            words: self.q,
            ..Search::default()
        };
        for is in self.is.split(',').filter(|part| !part.is_empty()) {
            match is {
                "liked" => search.liked = true,
                "wrong" => search.marked_wrong = true,
                "waiting" => search.needs_you = true,
                _ => {
                    return Err(ApiError::BadRequest(format!(
                        "There is no filter called {is:?}."
                    )));
                }
            }
        }
        Ok(search)
    }
}

/// A conversation in the list, with how it stands right now.
#[derive(serde::Serialize)]
pub struct ListedThread {
    #[serde(flatten)]
    thread: threads::ThreadRow,
    state: threads::Standing,
}

/// Conversations holding the typed words that make a search by meaning unnecessary.
const ENOUGH_MATCHES: usize = 5;
/// The most conversations a search by meaning adds.
const ALIKE_THREADS: usize = 8;

/// Conversations about the same thing as `question` that do not hold its exact words, each with the passage that matched; the
/// rest of `filter` holds for them too. One word is a lookup, not a question, so callers ask only about more.
async fn alike_threads(
    pool: &PgPool,
    stores: &Stores,
    question: &str,
    filter: ConversationFilter,
    known: &[threads::ThreadRow],
) -> Result<Vec<threads::ThreadRow>, ApiError> {
    let embedder = retrieval::configured_embedder(
        pool,
        Call::by_owner(pool, CallKind::Embeddings, "Looked up past chats"),
    )
    .await;
    let found =
        turn_search::search(&*stores.turns, question, ALIKE_THREADS, embedder.as_ref()).await?;
    let runs: Vec<Uuid> = found.turns.iter().map(|turn| turn.run).collect();
    let mut rows = thread_search::holding(pool, stores, filter, &runs).await?;
    rows.retain(|row| !known.iter().any(|other| other.id == row.id));
    for row in &mut rows {
        let turn = found
            .turns
            .iter()
            .find(|turn| Some(turn.run) == row.hit_run);
        // The marks are for the model; the list marks the typed words itself.
        row.hit = turn.map(|turn| turn.answer.replace(['[', ']'], ""));
    }
    Ok(rows)
}

/// The owner's conversations, pinned first, then latest first, narrowed by what is asked for. A search of more than one word
/// that few conversations hold word for word also finds the ones about the same thing.
pub async fn list_threads(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(stores): State<Stores>,
    State(hub): State<Hub>,
    Query(query): Query<ListQuery>,
) -> Result<Json<Vec<ListedThread>>, ApiError> {
    let search = query.search()?;
    let live = hub.live();
    let runs: Vec<Uuid> = live.iter().map(|run| run.run.0).collect();
    let names = jobs::names(&stores, &runs).await?;
    let asking: Vec<Uuid> = live
        .iter()
        .filter(|run| run.waiting)
        .filter_map(|run| names.get(&run.run.0))
        .map(|name| name.thread_id)
        .collect();
    let filter = search.filter(&pool, &stores, &asking).await?;
    let mut rows = threads::find(&pool, &stores, filter.clone()).await?;
    if let Some(question) = filter.text.clone()
        && search.listing == threads::Listing::Chats
        && rows.len() < ENOUGH_MATCHES
        && question.split_whitespace().nth(1).is_some()
    {
        rows.extend(alike_threads(&pool, &stores, &question, filter, &rows).await?);
    }
    let now = time::OffsetDateTime::now_utc();
    Ok(Json(
        rows.into_iter()
            .map(|thread| {
                let its_run = live.iter().find(|run| {
                    names
                        .get(&run.run.0)
                        .is_some_and(|name| name.thread_id == thread.id)
                });
                let state = thread.standing(
                    its_run.map(|run| threads::Live {
                        waiting: run.waiting,
                        held: run.paused || run.out_of_budget,
                    }),
                    now,
                );
                ListedThread { thread, state }
            })
            .collect(),
    ))
}

/// What a conversation holds, for the dialog that clears it.
pub async fn thread_holds(
    _user: AuthUser,
    State(stores): State<Stores>,
    Path(id): Path<Uuid>,
) -> Result<Json<thread_clear::Holds>, ApiError> {
    let holds = thread_clear::holds(&stores, id).await?;
    holds.map(Json).ok_or(ApiError::NotFound)
}

/// Clears the ticked parts of a conversation. `PATCH` the conversation with `deleted: false` to put them back within 30 days.
pub async fn clear_thread(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(stores): State<Stores>,
    State(hub): State<Hub>,
    Path(id): Path<Uuid>,
    Json(parts): Json<thread_clear::Parts>,
) -> Result<StatusCode, ApiError> {
    if parts.is_empty() {
        return Err(ApiError::BadRequest(
            "tick at least one thing to clear".to_owned(),
        ));
    }
    for run in hub.live() {
        if threads::thread_of(&stores, run.run.0).await? == Some(id) {
            return Err(ApiError::Conflict(
                "The assistant is still answering in this conversation. Clear it when it finishes, or stop it first."
                    .to_owned(),
            ));
        }
    }
    if thread_clear::clear(&pool, &stores, id, parts).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

#[derive(serde::Serialize)]
pub struct ThreadView {
    #[serde(flatten)]
    thread: threads::ThreadRow,
    /// The turns of the way the conversation now goes; `versions` on each says where another way exists.
    turns_list: Vec<threads::TurnRow>,
    /// Its messages that have not been started yet, in the order they go.
    waiting_list: Vec<waiting::WaitingMessage>,
    /// What the owner took out of its context, by name.
    left_out: Vec<String>,
    /// The most characters of context one message can carry; what the context meter is measured against.
    context_limit_chars: usize,
}

/// One conversation with all its turns.
pub async fn show_thread(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(stores): State<Stores>,
    Path(id): Path<Uuid>,
) -> Result<Json<ThreadView>, ApiError> {
    let (thread, turns_list) = threads::get(&pool, &stores, id)
        .await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(ThreadView {
        thread,
        turns_list,
        waiting_list: waiting::of_thread(&pool, id).await?,
        left_out: threads::left_out(&stores, id).await?,
        context_limit_chars: given::LIMIT_CHARS + SHOWN,
    }))
}

#[derive(Deserialize)]
pub struct PatchReq {
    title: Option<String>,
    pinned: Option<bool>,
    archived: Option<bool>,
    deleted: Option<bool>,
    /// Pause it: a run going on in it holds, and nothing that waits in it starts. `false` lets it go on.
    paused: Option<bool>,
    /// Show the way that goes through this turn, where the conversation went more than one.
    show: Option<Uuid>,
    /// What to leave out of its context from now on: `style_sheet`, `memories`, `earlier`, `found`. The whole list.
    left_out: Option<Vec<String>>,
}

/// Renames, pins, pauses, archives or deletes a conversation, shows another way it went, or changes what the model is given;
/// `deleted: false` brings a deleted one back.
pub async fn update_thread(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(stores): State<Stores>,
    State(hub): State<Hub>,
    State(bell): State<WaitingBell>,
    Path(id): Path<Uuid>,
    Json(req): Json<PatchReq>,
) -> Result<StatusCode, ApiError> {
    if req.title.as_deref().is_some_and(|t| t.trim().is_empty()) {
        return Err(ApiError::BadRequest("a title must not be empty".into()));
    }
    if let Some(unknown) = req
        .left_out
        .iter()
        .flatten()
        .find(|name| GivenKind::removable(name).is_none())
    {
        return Err(ApiError::BadRequest(format!(
            "`{unknown}` cannot be left out"
        )));
    }
    if let Some(run) = req.show
        && !threads::show(&stores, id, run).await?
    {
        return Err(ApiError::NotFound);
    }
    let patch = Patch {
        title: req.title,
        pinned: req.pinned,
        archived: req.archived,
        deleted: req.deleted,
        paused: req.paused,
        left_out: req.left_out,
    };
    if !threads::update(&pool, &stores, id, patch).await? {
        return Err(ApiError::NotFound);
    }
    if let Some(paused) = req.paused {
        for run in hub.live() {
            if threads::thread_of(&stores, run.run.0).await? == Some(id) {
                // One that ended meanwhile needs no telling.
                let _ = hub.deliver(
                    run.run,
                    if paused {
                        Inbound::Pause
                    } else {
                        Inbound::Resume
                    },
                );
            }
        }
        bell.ring();
    }
    Ok(StatusCode::NO_CONTENT)
}

/// Every way the conversation went at one of its turns, each with what followed, to be read side by side.
pub async fn thread_ways(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(stores): State<Stores>,
    Path((id, run)): Path<(Uuid, Uuid)>,
) -> Result<Json<Vec<threads::Way>>, ApiError> {
    let ways = threads::ways(&pool, &stores, id, run).await?;
    if ways.is_empty() {
        return Err(ApiError::NotFound);
    }
    Ok(Json(ways))
}

/// Starts a conversation that goes on from where this one stands; this one stays as it is.
pub async fn copy_thread(
    _user: AuthUser,
    State(stores): State<Stores>,
    Path(id): Path<Uuid>,
) -> Result<Json<Value>, ApiError> {
    match threads::copy(&stores, id).await? {
        Some(copy) => Ok(Json(serde_json::json!({ "id": copy }))),
        None => Err(ApiError::Conflict(
            "There is no answer here to go on from yet.".to_owned(),
        )),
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
    State(stores): State<Stores>,
    Query(query): Query<MemoryListQuery>,
) -> Result<Json<Vec<memory::Memory>>, ApiError> {
    Ok(Json(
        memory::list(&stores, query.q.as_deref(), query.trashed).await?,
    ))
}

/// What looks worth tidying among the memories (duplicates, unused for 90 days); nothing is changed.
pub async fn review_memories(
    _user: AuthUser,
    State(stores): State<Stores>,
) -> Result<Json<memory_cleanup::Review>, ApiError> {
    Ok(Json(memory_cleanup::review(&stores).await?))
}

/// A model check costs a call per pair, so a runaway tab is stopped.
const MEMORY_JUDGEMENTS_PER_MINUTE: usize = 4;
/// One call for a group of notes the owner is looking at.
const MEMORY_WORDINGS_PER_MINUTE: usize = 20;

/// What a model-backed memory route answers when no model can be asked (no key, assistant switched off, or over its cap).
fn model_unavailable() -> Json<Value> {
    Json(serde_json::json!({ "available": false }))
}

/// Which proposing run a route starts.
enum Proposing {
    Chats,
    Posts,
}

/// Asks the model for memories to propose, on the owner's button so the spend is never silent.
async fn propose_memories(
    pool: PgPool,
    stores: Stores,
    limiter: Arc<RateLimiter>,
    headers: HeaderMap,
    which: Proposing,
) -> Result<Json<Value>, ApiError> {
    let (limit_key, label) = match which {
        Proposing::Chats => ("memory-suggest", "memory suggestions"),
        Proposing::Posts => ("memory-seed", "memory seeding"),
    };
    check_ai_rate_limit(
        &limiter,
        &headers,
        limit_key,
        MEMORY_JUDGEMENTS_PER_MINUTE,
        Duration::from_secs(60),
    )?;
    let settings = Arc::new(load(&pool).await?);
    let Some(model) = MeteredModel::admitted(&pool, settings, AiFeature::Agent, label).await else {
        return Ok(model_unavailable());
    };
    let done = match which {
        Proposing::Chats => memory_judge::suggest(&pool, &stores, &model).await?,
        Proposing::Posts => memory_judge::seed(&pool, &stores, &model).await?,
    };
    Ok(match done {
        Some(done) => Json(
            serde_json::json!({ "available": true, "read": done.read, "proposed": done.proposed }),
        ),
        None => Json(serde_json::json!({ "available": true, "failed": true })),
    })
}

/// Reads what the owner said since the last time and proposes lasting preferences as memories to approve or reject.
pub async fn suggest_memories(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(stores): State<Stores>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
) -> Result<Json<Value>, ApiError> {
    propose_memories(pool, stores, limiter, headers, Proposing::Chats).await
}

/// Reads the owner's latest published posts and proposes habits of their writing as memories to approve or reject.
pub async fn seed_memories(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(stores): State<Stores>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
) -> Result<Json<Value>, ApiError> {
    propose_memories(pool, stores, limiter, headers, Proposing::Posts).await
}

/// Memories that contradict a newer one, or that a pinned one already says; nothing is changed.
pub async fn memory_conflicts(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(stores): State<Stores>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
) -> Result<Json<Value>, ApiError> {
    check_ai_rate_limit(
        &limiter,
        &headers,
        "memory-conflicts",
        MEMORY_JUDGEMENTS_PER_MINUTE,
        Duration::from_secs(60),
    )?;
    let settings = Arc::new(load(&pool).await?);
    let Some(model) =
        MeteredModel::admitted(&pool, settings, AiFeature::Agent, "memory conflicts").await
    else {
        return Ok(model_unavailable());
    };
    let found = memory_judge::conflicts(&pool, &stores, &model).await?;
    Ok(Json(
        serde_json::json!({ "available": true, "found": found }),
    ))
}

#[derive(Deserialize)]
pub struct WordingReq {
    /// The notes that say the same thing.
    notes: Vec<Uuid>,
}

/// One wording for several notes that say the same thing, for the owner to keep or not; nothing is changed.
pub async fn memory_wording(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(stores): State<Stores>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<WordingReq>,
) -> Result<Json<Value>, ApiError> {
    if req.notes.len() > memory_merge::MOST_NOTES {
        return Err(ApiError::BadRequest(format!(
            "at most {} notes at once",
            memory_merge::MOST_NOTES
        )));
    }
    let notes = memory_merge::notes(&stores, &req.notes).await?;
    if notes.len() < 2 {
        return Err(ApiError::Conflict(
            "Those notes have changed. Look at the list again.".to_owned(),
        ));
    }
    check_ai_rate_limit(
        &limiter,
        &headers,
        "memory-wording",
        MEMORY_WORDINGS_PER_MINUTE,
        Duration::from_secs(60),
    )?;
    let settings = Arc::new(load(&pool).await?);
    let Some(model) =
        MeteredModel::admitted(&pool, settings, AiFeature::Agent, "memory wording").await
    else {
        return Ok(model_unavailable());
    };
    let wording = memory_merge::wording(&model, &notes).await?;
    Ok(Json(
        serde_json::json!({ "available": true, "wording": wording }),
    ))
}

/// The owner's style sheet: what is put in front of every run.
pub async fn show_style_sheet(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Value>, ApiError> {
    Ok(Json(serde_json::json!({
        "text": style_sheet::get(&pool).await?,
        "max_bytes": style_sheet::MAX_BYTES,
    })))
}

#[derive(Deserialize)]
pub struct StyleSheetReq {
    text: String,
}

/// Saves the style sheet; an empty one clears it.
pub async fn save_style_sheet(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<StyleSheetReq>,
) -> Result<Json<Value>, ApiError> {
    match style_sheet::put(&pool, &req.text).await? {
        Ok(text) => Ok(Json(
            serde_json::json!({ "text": text, "max_bytes": style_sheet::MAX_BYTES }),
        )),
        Err(refusal) => Err(ApiError::BadRequest(refusal.to_string())),
    }
}

/// Reads the owner's published posts and returns how they are written and a style sheet to start from. Nothing is saved, and
/// no model is asked.
pub async fn read_voice(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Value>, ApiError> {
    let found = voice::read(&pool).await?;
    let sheet = voice::sheet(&found);
    Ok(Json(serde_json::json!({ "voice": found, "sheet": sheet })))
}

/// How many past questions "why was this recalled" lists.
const RECALLS_SHOWN: usize = 5;

/// The latest questions a memory was shown for.
pub async fn memory_recalls(
    _user: AuthUser,
    State(stores): State<Stores>,
    Path(id): Path<Uuid>,
) -> Result<Json<Vec<memory::Recalled>>, ApiError> {
    Ok(Json(
        memory::recalled_for(&stores, id, RECALLS_SHOWN).await?,
    ))
}

#[derive(Deserialize)]
pub struct ExportQuery {
    /// `md` (the default) or `json`.
    #[serde(default)]
    format: Option<String>,
}

/// Every note the assistant holds, as a file to keep: Markdown by default, or JSON.
pub async fn export_memories(
    _user: AuthUser,
    State(stores): State<Stores>,
    Query(query): Query<ExportQuery>,
) -> Result<Response, ApiError> {
    let notes = memory_export::all(&stores).await?;
    let day = time::OffsetDateTime::now_utc().date();
    let (content_type, extension, body) = match query.format.as_deref() {
        None | Some("md") => (
            "text/markdown; charset=utf-8",
            "md",
            memory_export::markdown(&notes, day),
        ),
        Some("json") => (
            "application/json",
            "json",
            serde_json::to_string_pretty(
                &serde_json::json!({ "exported": day.to_string(), "memories": notes }),
            )
            .map_err(|_| ApiError::Internal)?,
        ),
        Some(_) => return Err(ApiError::BadRequest("format is `md` or `json`".to_owned())),
    };
    Response::builder()
        .header(header::CONTENT_TYPE, content_type)
        .header(
            header::CONTENT_DISPOSITION,
            format!("attachment; filename=\"assistant-memory-{day}.{extension}\""),
        )
        .body(Body::from(body))
        .map_err(|_| ApiError::Internal)
}

/// How many memories each scope holds, for the Forget buttons' counts.
pub async fn memory_scopes(
    _user: AuthUser,
    State(stores): State<Stores>,
) -> Result<Json<Vec<memory_cleanup::ScopeCount>>, ApiError> {
    Ok(Json(memory_cleanup::scopes(&stores).await?))
}

#[derive(Deserialize)]
pub struct ForgetReq {
    /// `all`, `global`, `series` or `document`.
    scope: String,
    /// The series name or document slug, for those two scopes.
    #[serde(default)]
    reference: Option<String>,
}

/// Moves a scope's memories (or all of them) to the Trash and drops their vectors; they are deleted for good after 30 days.
pub async fn forget_memories(
    _user: AuthUser,
    State(stores): State<Stores>,
    Json(req): Json<ForgetReq>,
) -> Result<Json<serde_json::Value>, ApiError> {
    let reference = req.reference.as_deref().filter(|r| !r.is_empty());
    let what = match (req.scope.as_str(), reference) {
        ("all", None) => Some(memory_cleanup::Forgetting::Everything),
        (kind, reference) => {
            memory_scope::Scope::from_stored(kind, reference).map(memory_cleanup::Forgetting::About)
        }
    };
    let what = what.ok_or_else(|| {
        ApiError::BadRequest(
            "name `all`, `global`, or a `series` or `document` with its reference".to_owned(),
        )
    })?;
    let forgotten = memory_cleanup::forget(&stores, &what).await?;
    Ok(Json(serde_json::json!({ "forgotten": forgotten })))
}

#[derive(Deserialize)]
pub struct JournalQuery {
    run: Uuid,
}

/// What a run changed, oldest first, with the undos and redos that followed (docs/AGENT-PLAN.md §56).
pub async fn list_journal(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<JournalQuery>,
) -> Result<Json<Vec<journal::Entry>>, ApiError> {
    Ok(Json(
        journal::for_run(&pool, query.run)
            .await
            .map_err(crate::error::AppError::from)?,
    ))
}

/// How far back the preview of "Turn on and tell me" looks.
const PREVIEW_DAYS: i32 = 30;

/// What the owner would have been spared: how many preference changes the assistant made lately.
#[derive(serde::Serialize)]
pub struct PreferenceChanges {
    days: i32,
    changes: i64,
}

/// The preference changes of the last 30 days, shown beside "Turn on and tell me" so the owner sees what the switch is about
/// before loosening it (docs/AGENT-PLAN.md §42).
pub async fn preference_changes(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<PreferenceChanges>, ApiError> {
    let since = time::OffsetDateTime::now_utc() - time::Duration::days(i64::from(PREVIEW_DAYS));
    Ok(Json(PreferenceChanges {
        days: PREVIEW_DAYS,
        changes: journal::preference_changes_since(&pool, since)
            .await
            .map_err(crate::error::AppError::from)?,
    }))
}

/// Where the page before this one ended: both halves of its last line, or neither for the first page.
#[derive(Deserialize)]
pub struct ChangedRunsQuery {
    #[serde(default, with = "time::serde::rfc3339::option")]
    before: Option<time::OffsetDateTime>,
    run: Option<Uuid>,
}

/// The runs that changed something, the latest change first, a page at a time (docs/AGENT-PLAN.md §56).
pub async fn list_changed_runs(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<ChangedRunsQuery>,
) -> Result<Json<Vec<journal::ChangedRun>>, ApiError> {
    Ok(Json(
        journal::changed_runs(&pool, query.before.zip(query.run))
            .await
            .map_err(crate::error::AppError::from)?,
    ))
}

/// How far back "edited by the assistant" looks.
const EDITED_DAYS: i32 = 14;

/// The items the assistant changed lately and whose changes still stand, for the "edited by the assistant" mark on their cards.
pub async fn edited(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<journal::Edited>>, ApiError> {
    Ok(Json(
        journal::recently_edited(&pool, EDITED_DAYS)
            .await
            .map_err(crate::error::AppError::from)?,
    ))
}

/// Every change the assistant has asked the owner to allow that nobody has answered yet, across all runs.
pub async fn inbox(
    user: AuthUser,
    State(pool): State<PgPool>,
    State(state): State<AppState>,
) -> Result<Json<Vec<Waiting>>, ApiError> {
    Ok(Json(waiting_for_owner(&pool, &state, &user, true).await?))
}

#[derive(Deserialize)]
pub struct BasedOnQuery {
    /// When the suggestion was made, for a run that may have read more since.
    #[serde(default, with = "time::serde::rfc3339::option")]
    until: Option<time::OffsetDateTime>,
}

/// What a run had read of words the owner did not write, for the card of a change it suggests.
pub async fn based_on_of(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Path(run): Path<Uuid>,
    Query(query): Query<BasedOnQuery>,
) -> Result<Json<Vec<based_on::Source>>, ApiError> {
    Ok(Json(based_on::of_run(&pool, run, query.until).await?))
}

/// The most changes one reading holds.
const MAX_FINISHED_CHANGES: usize = 100;

#[derive(Deserialize)]
pub struct FinishedReq {
    /// The document the changes are about, as the owner's screen has it.
    document: finished::Words,
    changes: Vec<finished::Suggested>,
}

/// The document with the kept changes in it, and where each one stands. Nothing is read or saved: the owner's screen asks
/// again whenever a change is left out or taken back in.
pub async fn finished_draft(
    _user: AuthUser,
    Json(req): Json<FinishedReq>,
) -> Result<Json<finished::Finished>, ApiError> {
    if req.changes.len() > MAX_FINISHED_CHANGES {
        return Err(ApiError::BadRequest(format!(
            "at most {MAX_FINISHED_CHANGES} changes are read at once"
        )));
    }
    Ok(Json(finished::finished(req.document, req.changes).await?))
}

/// `check_current` asks each tool whether its change can still be made, marks the ones that cannot as out of date, and says
/// what each was based on. The inbox page wants that; the jobs tray, which is read every few seconds, does not.
async fn waiting_for_owner(
    pool: &PgPool,
    state: &AppState,
    user: &AuthUser,
    check_current: bool,
) -> Result<Vec<Waiting>, ApiError> {
    let token = super::auth::encode_jwt(user.user_id).map_err(|_| ApiError::Internal)?;
    let cardless = ai_usage::load_features(pool).await.settings_without_card;
    let roster = state.agent_domains.owner_roster(
        pool,
        state.agent_domains.owner_port(token),
        None,
        cardless,
    )?;
    let needs_owner: std::collections::HashSet<String> = roster
        .tools
        .iter()
        .filter(|tool| tool.descriptor().requires_owner || tool.descriptor().owner_when_tainted)
        .map(|tool| tool.descriptor().name.to_string())
        .collect();
    let mut waiting = inbox::waiting(pool, |tool| needs_owner.contains(tool)).await?;
    inbox::add_proposals(pool, &state.stores, &mut waiting).await?;
    if check_current {
        inbox::mark_out_of_date(&mut waiting, &roster.tools).await;
        based_on::note_on(pool, &mut waiting).await?;
    }
    Ok(waiting)
}

/// One change waiting for the owner, with the conversation it came from so the tray can open it.
#[derive(serde::Serialize)]
pub struct NeedsYou {
    #[serde(flatten)]
    waiting: Waiting,
    thread: Option<Uuid>,
}

/// The jobs tray's list: runs going now, changes waiting for the owner, and what finished lately.
#[derive(serde::Serialize)]
pub struct Jobs {
    running: Vec<jobs::Running>,
    needs_you: Vec<NeedsYou>,
    recent: Vec<jobs::Recent>,
}

/// A snapshot of the assistant's work for the jobs tray (docs/redesign board 16). Cheap enough to ask every few seconds
/// while something runs: the live part is read from memory, the rest from three small queries.
pub async fn jobs(
    user: AuthUser,
    State(pool): State<PgPool>,
    State(hub): State<Hub>,
    State(state): State<AppState>,
) -> Result<Json<Jobs>, ApiError> {
    let running = jobs::running(&state.stores, hub.live()).await?;
    let waiting = waiting_for_owner(&pool, &state, &user, false).await?;
    let runs: Vec<Uuid> = waiting.iter().map(|item| item.run).collect();
    let names = jobs::names(&state.stores, &runs).await?;
    let needs_you = waiting
        .into_iter()
        .map(|waiting| NeedsYou {
            thread: names.get(&waiting.run).map(|name| name.thread_id),
            waiting,
        })
        .collect();
    Ok(Json(Jobs {
        running,
        needs_you,
        recent: jobs::recent(&pool).await?,
    }))
}

/// The idempotency key the caller sent, when it sent one: a line of printable characters, at most 100.
pub(super) fn idempotency_key(headers: &HeaderMap) -> Result<Option<String>, ApiError> {
    let Some(value) = headers.get("idempotency-key") else {
        return Ok(None);
    };
    let key = value
        .to_str()
        .ok()
        .map(str::trim)
        .filter(|key| !key.is_empty() && key.len() <= 100)
        .ok_or_else(|| ApiError::BadRequest("the Idempotency-Key is not usable".to_owned()))?;
    Ok(Some(key.to_owned()))
}

/// Takes one change back, or puts back a change that was taken back (the same call: Redo undoes the undo). A passage the
/// owner has edited since is refused with the reason and left as it is.
pub async fn undo_change(
    user: AuthUser,
    State(pool): State<PgPool>,
    State(state): State<AppState>,
    headers: HeaderMap,
    Path(id): Path<Uuid>,
) -> Result<Json<journal::Entry>, ApiError> {
    let key = idempotency_key(&headers)?;
    let entry = journal::get(&pool, id)
        .await
        .map_err(crate::error::AppError::from)?
        .ok_or(ApiError::NotFound)?;
    let token = super::auth::encode_jwt(user.user_id).map_err(|_| ApiError::Internal)?;
    let port = state.agent_domains.owner_port(token);
    match undo::undo(&*port, &pool, &state.stores, &entry, key.as_deref()).await {
        Ok(Undo::Done(inverse)) => Ok(Json(*inverse)),
        Ok(Undo::AlreadyUndone) => Err(ApiError::Conflict(
            "that change was already taken back".to_owned(),
        )),
        Ok(Undo::Refused(reason)) => Err(ApiError::Conflict(reason)),
        Err(error) => {
            tracing::error!(%error.message, "taking an assistant change back failed");
            Err(ApiError::Internal)
        }
    }
}

#[derive(Deserialize)]
pub struct AddMemoryReq {
    body: String,
    #[serde(default)]
    always: bool,
    /// `global` (when left out), `series` or `document`.
    #[serde(default)]
    scope: Option<String>,
    /// The slug of the series or document, for those two scopes.
    #[serde(default)]
    reference: Option<String>,
}

#[derive(serde::Serialize)]
pub struct AddedMemory {
    id: Uuid,
    /// The same words were already remembered there, so nothing was added.
    already: bool,
}

/// The owner adds a memory by hand.
pub async fn add_memory(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(stores): State<Stores>,
    Json(req): Json<AddMemoryReq>,
) -> Result<(StatusCode, Json<AddedMemory>), ApiError> {
    let kind = req.scope.as_deref().unwrap_or("global");
    let scope =
        memory_scope::Scope::from_stored(kind, req.reference.as_deref()).ok_or_else(|| {
            ApiError::BadRequest(
                "a note is `global`, or about a `series` or `document` named in `reference`"
                    .to_owned(),
            )
        })?;
    if !scope.exists(&pool).await? {
        return Err(ApiError::BadRequest(
            "that series or post does not exist".to_owned(),
        ));
    }
    let kept = memory::keep_for(&stores, &scope, &req.body, req.always, None)
        .await?
        .map_err(|refusal| ApiError::BadRequest(refusal.to_string()))?;
    let (status, id, already) = match kept {
        memory::Kept::New(id) => (StatusCode::CREATED, id, false),
        memory::Kept::Already(id) => (StatusCode::OK, id, true),
    };
    Ok((status, Json(AddedMemory { id, already })))
}

#[derive(Deserialize)]
pub struct MemoryPatchReq {
    body: Option<String>,
    always: Option<bool>,
    trashed: Option<bool>,
    /// `approved` or `rejected`, for a memory the assistant proposed.
    decision: Option<String>,
}

/// Edits, pins or trashes (and restores) a memory, or decides a proposed one.
pub async fn update_memory(
    _user: AuthUser,
    State(stores): State<Stores>,
    Path(id): Path<Uuid>,
    Json(req): Json<MemoryPatchReq>,
) -> Result<StatusCode, ApiError> {
    let decision = match req.decision.as_deref() {
        None => None,
        Some("approved") => Some(memory::Decision::Approved),
        Some("rejected") => Some(memory::Decision::Rejected),
        Some(_) => {
            return Err(ApiError::BadRequest(
                "`decision` is `approved` or `rejected`".to_owned(),
            ));
        }
    };
    let patch = memory::Patch {
        body: req.body,
        always: req.always,
        trashed: req.trashed,
        decision,
    };
    match memory::update(&stores, id, patch).await? {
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

/// Counts what the owner said of an answer for or against the light model. The answer to them does not wait on it: a score that is
/// one short changes little.
async fn count_for_light_model(pool: &PgPool, run: Uuid, say: Say) {
    let counted = async {
        let settings = crate::infra::ai::load_settings(pool).await?;
        ai_job_votes::vote_on_run(pool, &settings, run, say).await
    };
    if let Err(error) = counted.await {
        tracing::warn!(%error, "what the owner said of an answer was not counted");
    }
}

/// What a rating came to: how the rule behind its reason stands, when there is one.
#[derive(serde::Serialize)]
pub struct Rated {
    rule: Option<answer_ratings::Standing>,
}

/// Keeps what the owner thought of an answer, in place of what they thought before.
pub async fn rate_answer(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(stores): State<Stores>,
    Path(run): Path<Uuid>,
    Json(rating): Json<Rating>,
) -> Result<Json<Rated>, ApiError> {
    if !rating.holds_together() {
        return Err(ApiError::BadRequest(
            "that reason goes with the other thumb".to_owned(),
        ));
    }
    if !answer_ratings::rate(&pool, &stores, run, &rating).await? {
        return Err(ApiError::NotFound);
    }
    count_for_light_model(&pool, run, Say::Whole(rating.good)).await;
    let rule = match rating.reason {
        Some(reason) => answer_ratings::standing(&pool, &stores, reason).await?,
        None => None,
    };
    Ok(Json(Rated { rule }))
}

/// Takes the thumb back.
pub async fn unrate_answer(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(stores): State<Stores>,
    Path(run): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    if answer_ratings::take_back(&pool, &stores, run).await? {
        ai_job_votes::take_back(&pool, run).await?;
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

/// What the owner decides about the rule behind a reason.
#[derive(Deserialize)]
#[serde(rename_all = "snake_case")]
enum RuleDecision {
    Keep,
    Refuse,
}

#[derive(Deserialize)]
pub struct AnswerRuleReq {
    reason: answer_ratings::Reason,
    decision: RuleDecision,
}

/// Makes the rule behind a reason hold from now on, or turns it down for good.
pub async fn decide_answer_rule(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(stores): State<Stores>,
    Json(req): Json<AnswerRuleReq>,
) -> Result<Json<answer_ratings::Decided>, ApiError> {
    let decided = match req.decision {
        RuleDecision::Keep => answer_ratings::keep(&pool, &stores, req.reason).await?,
        RuleDecision::Refuse => answer_ratings::refuse(&pool, &stores, req.reason).await?,
    };
    decided.map(Json).ok_or(ApiError::NotFound)
}

/// Takes that decision back.
pub async fn undo_answer_rule(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(stores): State<Stores>,
    Json(before): Json<Vec<answer_ratings::Before>>,
) -> Result<StatusCode, ApiError> {
    answer_ratings::undo(&pool, &stores, &before).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// The owner pressed Pause: what is running finishes, nothing new starts.
pub async fn pause(
    _user: AuthUser,
    State(stores): State<Stores>,
    State(hub): State<Hub>,
    Path(run): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let paused = delivered(hub.deliver(RunId(run), Inbound::Pause))?;
    hold_conversation(&stores, run, true).await?;
    Ok(paused)
}

/// What waits behind a run is held and let go with it: a conversation is paused or it is not.
async fn hold_conversation(stores: &Stores, run: Uuid, paused: bool) -> Result<(), ApiError> {
    if let Some(thread) = threads::thread_of(stores, run).await? {
        threads::set_paused(stores, thread, paused).await?;
    }
    Ok(())
}

/// The owner pressed Resume on a paused run.
pub async fn resume(
    _user: AuthUser,
    State(stores): State<Stores>,
    State(hub): State<Hub>,
    Path(run): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let resumed = delivered(hub.deliver(RunId(run), Inbound::Resume))?;
    hold_conversation(&stores, run, false).await?;
    Ok(resumed)
}

#[derive(Deserialize)]
pub struct SayReq {
    text: String,
}

/// The owner typed another message while the run is working. The run adds it at its next step boundary.
pub async fn say(
    _user: AuthUser,
    State(hub): State<Hub>,
    Path(run): Path<Uuid>,
    Json(req): Json<SayReq>,
) -> Result<StatusCode, ApiError> {
    let text = req.text.trim();
    if text.is_empty() {
        return Err(ApiError::BadRequest("text: write something to send".into()));
    }
    if text.chars().count() > MAX_PROMPT_CHARS {
        return Err(ApiError::BadRequest(format!(
            "text: at most {MAX_PROMPT_CHARS} characters"
        )));
    }
    delivered(hub.deliver(RunId(run), Inbound::Say(text.to_owned())))
}

#[derive(Deserialize)]
pub struct DecisionReq {
    call: String,
    approve: bool,
    /// What the browser's own check found wrong with a proposal that cannot be accepted. With it a "no" is the check's, so
    /// the model is told what to correct.
    #[serde(default)]
    findings: Vec<Finding>,
    /// The owner's words in place of the assistant's, when they edited the change before allowing it.
    #[serde(default)]
    words: Option<String>,
}

const MAX_CLIENT_FINDINGS: usize = 4;
const MAX_FINDING_CHARS: usize = 1_000;

/// The owner answered a request for permission.
pub async fn decision(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(hub): State<Hub>,
    Path(run): Path<Uuid>,
    Json(req): Json<DecisionReq>,
) -> Result<StatusCode, ApiError> {
    let call = call_id(&req.call)?;
    if !req.approve && !req.findings.is_empty() {
        let findings = req
            .findings
            .into_iter()
            .take(MAX_CLIENT_FINDINGS)
            .map(|found| Finding {
                rule: found.rule.chars().take(MAX_FINDING_CHARS).collect(),
                detail: found.detail.chars().take(MAX_FINDING_CHARS).collect(),
            })
            .collect();
        return delivered(hub.deliver(RunId(run), Inbound::TurnedBack { call, findings }));
    }
    let edited = match req.words.filter(|_| req.approve) {
        Some(words) => {
            if words.chars().count() > MAX_PROMPT_CHARS {
                return Err(ApiError::BadRequest(format!(
                    "words: at most {MAX_PROMPT_CHARS} characters"
                )));
            }
            let Some(asked) = hub.asked(RunId(run), &call) else {
                return delivered(Err(DeliverError::NotWaiting));
            };
            Some(
                reworded::reworded(&asked, &words)
                    .map_err(|why| ApiError::BadRequest(format!("words: {why}")))?,
            )
        }
        None => None,
    };
    let decided = delivered(hub.deliver(
        RunId(run),
        Inbound::OwnerDecision {
            call,
            approve: req.approve,
            edited,
        },
    ))?;
    count_for_light_model(&pool, run, Say::OneChange(req.approve)).await;
    Ok(decided)
}

#[derive(Deserialize)]
pub struct ToolResultReq {
    call: String,
    /// Whether the browser's tool ran.
    ok: bool,
    /// What it returned, when it ran.
    #[serde(default)]
    content: Value,
    /// Whether the answer holds text people outside wrote, as a page with comments on it does. A browser that does not say is
    /// taken to mean yes.
    #[serde(default = "yes")]
    outside: bool,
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
        Ok(ToolOutput {
            outside_text: req.outside,
            ..ToolOutput::content(req.content)
        })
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

/// What the assistant is made of: the contracts, their agents and connectors, and any contract that was refused.
pub async fn packs(
    _user: AuthUser,
    State(state): State<AppState>,
) -> Json<crate::infra::agent::catalogue::Catalogue> {
    Json(state.agent_domains.catalogue())
}

/// How far the assistant's tools reach over the admin endpoints: what it can read, what is planned, what is left out and why.
pub async fn reach(_user: AuthUser) -> Json<crate::infra::agent::admin_ops::Reach> {
    Json(crate::infra::agent::admin_ops::reach())
}

/// What the "Set up the assistant" card shows: whether the assistant can run, and which first steps are already done.
pub async fn setup(
    _user: AuthUser,
    State(pool): State<PgPool>,
    State(stores): State<Stores>,
) -> Result<Json<crate::infra::agent::first_run::Setup>, ApiError> {
    let settings = load(&pool).await?;
    let features = ai_usage::load_features(&pool).await;
    let spent = ai_usage::month_by_audience(&pool).await?;
    let key_present = crate::infra::ai::resolve_api_key(&settings).is_some();
    Ok(Json(
        crate::infra::agent::first_run::read(
            &pool,
            &stores,
            features.availability(AiFeature::Agent, key_present, spent),
            features.monthly_cap_cents,
            (spent.total_usd * 100.0).round() as u32,
            features.settings_without_card,
        )
        .await?,
    ))
}

#[derive(Deserialize)]
pub struct EstimateQuery {
    /// The agent, by name; the owner's default assistant when left out.
    agent: Option<String>,
}

/// How long the agent's longer runs usually take and cost, or nothing while there is too little history to say.
pub async fn estimate(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Query(query): Query<EstimateQuery>,
) -> Result<Json<Option<crate::infra::agent::run_stats::Estimate>>, ApiError> {
    let agent = query
        .agent
        .as_deref()
        .unwrap_or(Audience::Admin.agent_name());
    Ok(Json(
        crate::infra::agent::run_stats::of_agent(&pool, agent).await?,
    ))
}

/// Which tools the assistant asked for in the last 30 days, and how often.
pub async fn tool_usage(
    _user: AuthUser,
    State(pool): State<PgPool>,
) -> Result<Json<Vec<crate::infra::agent::tool_usage::ToolUse>>, ApiError> {
    Ok(Json(crate::infra::agent::tool_usage::lately(&pool).await?))
}

#[derive(Deserialize)]
pub struct SwitchReq {
    on: bool,
}

/// A tool's or model's switch, with the share of runs it is on for when it is on.
#[derive(Deserialize)]
pub struct ShareReq {
    on: bool,
    /// How many runs in a hundred it is on for, 1 to 100. Left out means all of them.
    #[serde(default)]
    percent: Option<u8>,
}

impl ShareReq {
    /// The share, or a sentence about why it cannot be one.
    fn share(&self) -> Result<u8, ApiError> {
        match self.percent {
            None => Ok(100),
            Some(percent @ 1..=100) => Ok(percent),
            Some(_) => Err(ApiError::BadRequest(
                "percent: a share of runs is from 1 to 100".into(),
            )),
        }
    }
}

/// Switches a pack on or off for the owner's assistant; the next run is built without its tools.
pub async fn switch_pack(
    _user: AuthUser,
    State(state): State<AppState>,
    Path(name): Path<String>,
    Json(req): Json<SwitchReq>,
) -> Result<StatusCode, ApiError> {
    use crate::infra::agent::domains::SwitchError;
    match state
        .agent_domains
        .set_pack(&state.pool, &name, req.on)
        .await
    {
        Ok(()) => Ok(StatusCode::NO_CONTENT),
        Err(SwitchError::Unknown(_)) => Err(ApiError::NotFound),
        Err(error @ SwitchError::HoldsAnAgent(_)) => Err(ApiError::BadRequest(error.to_string())),
        Err(SwitchError::Store(error)) => Err(crate::error::AppError::from(error).into()),
    }
}

/// One skill as an agentskills.io `SKILL.md`, to keep in the owner's own repository or open in another tool.
pub async fn export_skill(
    _user: AuthUser,
    State(state): State<AppState>,
    Path(name): Path<String>,
) -> Result<impl IntoResponse, ApiError> {
    let skill = state
        .agent_domains
        .owner_skills()
        .into_iter()
        .chain(
            state
                .agent_domains
                .imported_skills()
                .all()
                .into_iter()
                .map(|imported| imported.skill),
        )
        .find(|skill| skill.name == name)
        .ok_or(ApiError::NotFound)?;
    Ok((
        [(header::CONTENT_TYPE, "text/markdown; charset=utf-8")],
        skill.to_agentskills(),
    ))
}

/// Every skill the owner's assistant may load, as one archive with a folder per skill.
pub async fn export_skills(
    _user: AuthUser,
    State(state): State<AppState>,
) -> Result<impl IntoResponse, ApiError> {
    let bytes = crate::infra::agent::skill_archive::zip_of(&state.agent_domains.owner_skills())
        .map_err(|error| ApiError::BadRequest(error.to_string()))?;
    Ok((
        [
            (header::CONTENT_TYPE, "application/zip"),
            (
                header::CONTENT_DISPOSITION,
                "attachment; filename=\"skills.zip\"",
            ),
        ],
        bytes,
    ))
}

/// What one skill in an upload came to.
#[derive(serde::Serialize)]
pub struct CheckedSkill {
    /// The folder it sat in; empty for a bare `SKILL.md`.
    folder: String,
    name: Option<String>,
    /// What is wrong with it, in sentences; empty when it passes every check.
    problems: Vec<String>,
}

/// Runs the checks a skill must pass on an upload (one `SKILL.md`, or a zip archive of folders holding one each) and says what
/// each came to. Nothing is stored or turned on: this is the dry run.
pub async fn check_skills(
    _user: AuthUser,
    State(state): State<AppState>,
    body: axum::body::Bytes,
) -> Result<Json<Vec<CheckedSkill>>, ApiError> {
    use crate::infra::agent::skill_archive::{Found, looks_like_zip, skills_from_zip};
    let found = if looks_like_zip(&body) {
        skills_from_zip(&body).map_err(|error| ApiError::BadRequest(error.to_string()))?
    } else {
        let text = String::from_utf8(body.to_vec())
            .map_err(|_| ApiError::BadRequest("the upload is not text".to_owned()))?;
        vec![Found {
            folder: String::new(),
            text,
        }]
    };
    let known = state.agent_domains.known_tool_names();
    let built_in = built_in_skill_names(&state);
    Ok(Json(
        found
            .into_iter()
            .map(|file| checked(file.folder, &file.text, &known, &built_in))
            .collect(),
    ))
}

fn built_in_skill_names(state: &AppState) -> std::collections::BTreeSet<String> {
    state
        .agent_domains
        .owner_skills()
        .into_iter()
        .map(|skill| skill.name)
        .collect()
}

/// What the owner sees for each skill: built in or imported, and whether the assistant has it.
#[derive(serde::Serialize)]
pub struct SkillRow {
    name: String,
    description: String,
    /// `built_in` or `imported`.
    source: &'static str,
    on: bool,
}

/// The skills the owner's assistant may load, and the imported ones waiting to be turned on.
pub async fn list_skills(_user: AuthUser, State(state): State<AppState>) -> Json<Vec<SkillRow>> {
    let built_in = state
        .agent_domains
        .owner_skills()
        .into_iter()
        .map(|skill| SkillRow {
            name: skill.name,
            description: skill.description,
            source: "built_in",
            on: true,
        });
    let imported = state
        .agent_domains
        .imported_skills()
        .all()
        .into_iter()
        .map(|imported| SkillRow {
            name: imported.skill.name,
            description: imported.skill.description,
            source: "imported",
            on: imported.on,
        });
    Json(built_in.chain(imported).collect())
}

/// What importing one skill came to: the checks, and whether it was kept (switched off).
#[derive(serde::Serialize)]
pub struct ImportedSkillResult {
    #[serde(flatten)]
    checked: CheckedSkill,
    kept: bool,
}

/// Checks an upload like `check_skills` and keeps every skill that passes, switched off. Nothing reaches the assistant
/// until the owner turns the skill on.
pub async fn import_skills(
    _user: AuthUser,
    State(state): State<AppState>,
    body: Bytes,
) -> Result<Json<Vec<ImportedSkillResult>>, ApiError> {
    use crate::infra::agent::skill_archive::{Found, looks_like_zip, skills_from_zip};
    let found = if looks_like_zip(&body) {
        skills_from_zip(&body).map_err(|error| ApiError::BadRequest(error.to_string()))?
    } else {
        let text = String::from_utf8(body.to_vec())
            .map_err(|_| ApiError::BadRequest("the upload is not text".to_owned()))?;
        vec![Found {
            folder: String::new(),
            text,
        }]
    };
    let known = state.agent_domains.known_tool_names();
    let built_in = built_in_skill_names(&state);
    let mut results = Vec::new();
    for file in found {
        let result = checked(file.folder, &file.text, &known, &built_in);
        let kept = match (
            result.problems.is_empty(),
            agent_spec::skill::Skill::parse(&file.text),
        ) {
            (true, Ok(skill)) => {
                state
                    .agent_domains
                    .imported_skills()
                    .keep(&state.pool, &file.text, skill)
                    .await
                    .map_err(crate::error::AppError::from)?;
                true
            }
            _ => false,
        };
        results.push(ImportedSkillResult {
            checked: result,
            kept,
        });
    }
    Ok(Json(results))
}

/// Reads the extra packs folder again and says what happened to each pack. Runs already going are not touched.
pub async fn reload_packs(
    _user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<crate::infra::agent::domains::ReloadReport>, ApiError> {
    let domains = state.agent_domains.clone();
    let pool = state.pool.clone();
    let report = tokio::task::spawn_blocking(move || domains.reload(&pool))
        .await
        .map_err(|_| ApiError::Internal)?
        .map_err(ApiError::BadRequest)?;
    state
        .agent_domains
        .restore_connector_approvals(&state.pool)
        .await;
    Ok(Json(report))
}

#[derive(Deserialize)]
pub struct AvailableModelsReq {
    provider: crate::domain::AiProviderKind,
    #[serde(default)]
    base_url: Option<String>,
    /// The key typed in the form. Left out, the key stored for `route` is used.
    #[serde(default)]
    api_key: Option<String>,
    /// An extra model already saved, whose own key may be used.
    #[serde(default)]
    route: Option<String>,
}

/// The models a provider offers for a key, for the picker in Settings. The key is used for this one request and not kept.
pub async fn available_models(
    _user: AuthUser,
    State(pool): State<PgPool>,
    Json(req): Json<AvailableModelsReq>,
) -> Result<Json<Vec<model_list::Offered>>, ApiError> {
    let typed = req.api_key.filter(|key| !key.trim().is_empty());
    let key = match (typed, req.route) {
        (Some(key), _) => key,
        (None, Some(route)) => crate::infra::ai::load_extra_models(&pool)
            .await?
            .into_iter()
            .find(|extra| extra.route == route)
            .and_then(|extra| extra.api_key)
            .ok_or_else(|| ApiError::BadRequest("api_key: that model has no key saved".into()))?,
        (None, None) => return Err(ApiError::BadRequest("api_key: enter the key first".into())),
    };
    let account = model_list::Account {
        provider: req.provider,
        base_url: req.base_url,
        key: key.trim().to_owned(),
    };
    model_list::listed(&account)
        .await
        .map(|models| Json(model_list::for_chat(models)))
        .map_err(ApiError::BadRequest)
}

/// Turns an imported skill on or off for the owner's assistant. It applies from the next run.
pub async fn switch_skill(
    _user: AuthUser,
    State(state): State<AppState>,
    Path(name): Path<String>,
    Json(req): Json<SwitchReq>,
) -> Result<StatusCode, ApiError> {
    let found = state
        .agent_domains
        .imported_skills()
        .set_on(&state.pool, &name, req.on)
        .await
        .map_err(crate::error::AppError::from)?;
    if found {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

/// Forgets an imported skill. A built-in skill cannot be removed.
pub async fn remove_skill(
    _user: AuthUser,
    State(state): State<AppState>,
    Path(name): Path<String>,
) -> Result<StatusCode, ApiError> {
    let found = state
        .agent_domains
        .imported_skills()
        .remove(&state.pool, &name)
        .await
        .map_err(crate::error::AppError::from)?;
    if found {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError::NotFound)
    }
}

fn checked(
    folder: String,
    text: &str,
    known_tools: &std::collections::BTreeSet<String>,
    built_in: &std::collections::BTreeSet<String>,
) -> CheckedSkill {
    match agent_spec::skill::Skill::parse(text) {
        Ok(skill) => {
            let mut problems: Vec<String> = skill
                .check_tools(known_tools)
                .iter()
                .map(ToString::to_string)
                .collect();
            if built_in.contains(&skill.name) {
                problems.push(format!(
                    "a built-in skill is already called `{}`",
                    skill.name
                ));
            }
            if !folder.is_empty() && folder != skill.name {
                problems.push(format!(
                    "the folder is called `{folder}` but the skill is called `{}`",
                    skill.name
                ));
            }
            CheckedSkill {
                folder,
                name: Some(skill.name),
                problems,
            }
        }
        Err(issues) => CheckedSkill {
            folder,
            name: None,
            problems: issues.iter().map(ToString::to_string).collect(),
        },
    }
}

/// Switches one tool on or off for everyone's runs. A call to a switched-off tool is refused at once, in runs that are going.
pub async fn switch_tool(
    _user: AuthUser,
    State(state): State<AppState>,
    Path(name): Path<String>,
    Json(req): Json<ShareReq>,
) -> Result<StatusCode, ApiError> {
    if !state.agent_domains.declares_tool(&name) {
        return Err(ApiError::NotFound);
    }
    let share = req.share()?;
    let switches = state.agent_domains.kill_switches();
    switches
        .set_tool(&state.pool, &name, !req.on)
        .await
        .map_err(crate::error::AppError::from)?;
    // Switching on sets the share (all runs when none is given); switching off leaves the share as it was.
    if req.on {
        switches
            .set_share(&state.pool, Kind::Tool, &name, share)
            .await
            .map_err(crate::error::AppError::from)?;
    }
    Ok(StatusCode::NO_CONTENT)
}

/// Switches one model on or off for everyone's agents; from the next run each agent uses the next model behind it.
pub async fn switch_route(
    _user: AuthUser,
    State(state): State<AppState>,
    Path(name): Path<String>,
    Json(req): Json<ShareReq>,
) -> Result<StatusCode, ApiError> {
    if !routes_view(&state).await?.routes.contains(&name) {
        return Err(ApiError::NotFound);
    }
    let share = req.share()?;
    let switches = state.agent_domains.kill_switches();
    switches
        .set_route(&state.pool, &name, !req.on)
        .await
        .map_err(crate::error::AppError::from)?;
    if req.on {
        switches
            .set_share(&state.pool, Kind::Route, &name, share)
            .await
            .map_err(crate::error::AppError::from)?;
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(serde::Serialize)]
pub struct SwarmView {
    /// How many models may sit on a panel; 1 means none.
    size: usize,
    /// The most the owner may set.
    max: usize,
    /// How many models are set up: the main one and the extras.
    models: usize,
}

async fn swarm_view(state: &AppState) -> Result<SwarmView, ApiError> {
    let extras = crate::infra::ai::load_extra_models(&state.pool).await?;
    Ok(SwarmView {
        size: state.agent_domains.swarm_size(),
        max: crate::infra::agent::panel_pack::MAX_SWARM_SIZE,
        models: 1 + extras.len(),
    })
}

/// The swarm size and what it can draw on.
pub async fn get_swarm(
    _user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<SwarmView>, ApiError> {
    Ok(Json(swarm_view(&state).await?))
}

#[derive(Deserialize)]
pub struct SwarmReq {
    size: usize,
}

/// Sets how many models may sit on a panel, from 1 (no panel) up. Applies from the next run.
pub async fn put_swarm(
    _user: AuthUser,
    State(state): State<AppState>,
    Json(req): Json<SwarmReq>,
) -> Result<Json<SwarmView>, ApiError> {
    state
        .agent_domains
        .set_swarm_size(&state.pool, req.size)
        .await
        .map_err(crate::error::AppError::from)?;
    Ok(Json(swarm_view(&state).await?))
}

#[derive(serde::Serialize)]
pub struct RoutesView {
    /// The owner's choices: agent name to route name.
    choices: std::collections::BTreeMap<String, String>,
    /// The model each agent tries first when its own fails: agent name to route name.
    fallbacks: std::collections::BTreeMap<String, String>,
    /// The owner's agents, by name.
    agents: Vec<String>,
    /// The routes that can be chosen: the built-in ones and each extra model.
    routes: Vec<String>,
    /// The routes the owner switched off.
    off: Vec<String>,
    /// The agents that ask the next size up for a step when their tools have failed twice in a row.
    escalate: Vec<String>,
    /// The models that are on for only some runs: how many in a hundred.
    shares: std::collections::BTreeMap<String, u8>,
}

/// The model routes that can be named: the built-in ones and each extra model.
pub(super) async fn route_names(state: &AppState) -> Result<Vec<String>, ApiError> {
    let extras = crate::infra::ai::load_extra_models(&state.pool).await?;
    Ok(crate::domain::RESERVED_ROUTES
        .iter()
        .map(|route| (*route).to_owned())
        .chain(extras.into_iter().map(|extra| extra.route))
        .collect())
}

async fn routes_view(state: &AppState) -> Result<RoutesView, ApiError> {
    let routes = route_names(state).await?;
    let saved = crate::infra::agent::route_choice::load(&state.pool).await;
    Ok(RoutesView {
        choices: saved.models,
        fallbacks: saved.fallbacks,
        escalate: saved.escalate.into_iter().collect(),
        shares: state.agent_domains.kill_switches().shares().routes,
        agents: state.agent_domains.agent_names(Audience::Admin),
        routes,
        off: state
            .agent_domains
            .kill_switches()
            .routes_off()
            .into_iter()
            .collect(),
    })
}

/// Which model each of the owner's agents uses, and what can be chosen.
pub async fn get_routes(
    _user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<RoutesView>, ApiError> {
    Ok(Json(routes_view(&state).await?))
}

#[derive(Deserialize)]
pub struct RoutesReq {
    choices: std::collections::BTreeMap<String, String>,
    /// Absent from a client that predates fallbacks; read as none chosen.
    #[serde(default)]
    fallbacks: std::collections::BTreeMap<String, String>,
    /// Absent from a client that predates escalation; read as none.
    #[serde(default)]
    escalate: std::collections::BTreeSet<String>,
}

/// Replaces the owner's choices, fallbacks and escalations. An agent or route that does not exist is refused. Applies from the next run.
pub async fn put_routes(
    _user: AuthUser,
    State(state): State<AppState>,
    Json(req): Json<RoutesReq>,
) -> Result<Json<RoutesView>, ApiError> {
    let view = routes_view(&state).await?;
    for agent in &req.escalate {
        if !view.agents.contains(agent) {
            return Err(ApiError::BadRequest(format!(
                "there is no agent called `{agent}`"
            )));
        }
    }
    for (agent, route) in req.choices.iter().chain(&req.fallbacks) {
        if !view.agents.contains(agent) {
            return Err(ApiError::BadRequest(format!(
                "there is no agent called `{agent}`"
            )));
        }
        if !view.routes.contains(route) {
            return Err(ApiError::BadRequest(format!(
                "there is no model called `{route}`"
            )));
        }
    }
    let chosen = crate::infra::agent::route_choice::Choices {
        models: req.choices,
        fallbacks: req.fallbacks,
        escalate: req.escalate,
    };
    crate::infra::agent::route_choice::save(&state.pool, &chosen)
        .await
        .map_err(crate::error::AppError::from)?;
    Ok(Json(routes_view(&state).await?))
}

/// The limits the owner set for one run of their agents; a blank number is the agent's own.
pub async fn get_run_limits(
    _user: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<crate::infra::agent::run_limits::RunLimits>, ApiError> {
    Ok(Json(
        crate::infra::agent::run_limits::load(&state.pool).await,
    ))
}

/// Replaces the limits. A number a run could not sensibly have is refused with a sentence saying which. Applies from the next run.
pub async fn put_run_limits(
    _user: AuthUser,
    State(state): State<AppState>,
    Json(limits): Json<crate::infra::agent::run_limits::RunLimits>,
) -> Result<Json<crate::infra::agent::run_limits::RunLimits>, ApiError> {
    if let Some(problem) = limits.problem() {
        return Err(ApiError::BadRequest(problem));
    }
    crate::infra::agent::run_limits::save(&state.pool, &limits)
        .await
        .map_err(crate::error::AppError::from)?;
    Ok(Json(limits))
}

#[cfg(test)]
mod tests {
    use super::{MAX_PROMPT_CHARS, StartReq, ToolResultReq, checked, checked_prompt, turn_ending};
    use crate::infra::agent::threads::Ending;
    use agent_core::{Failure, RunState, StopReason};
    use serde_json::json;

    #[test]
    fn what_a_client_does_not_say_is_from_the_owner_counts_as_a_strangers_words() {
        let start: StartReq = serde_json::from_value(json!({ "prompt": "hi" })).expect("a start");
        assert!(start.context_outside);
        let answer: ToolResultReq =
            serde_json::from_value(json!({ "call": "c1", "ok": true })).expect("an answer");
        assert!(answer.outside);
    }

    #[test]
    fn a_run_a_rule_stopped_is_not_kept_as_a_finished_turn() {
        // What a live model did: rate limits held the run past its time limit, and it ended with nothing said.
        let out_of_time = RunState::Failed(Failure::Stopped {
            reason: StopReason::WallTime,
        });
        assert!(matches!(turn_ending(&out_of_time), Ending::Failed));
        assert!(matches!(turn_ending(&RunState::Cancelled), Ending::Stopped));
        assert!(matches!(turn_ending(&RunState::Done), Ending::Finished));
    }

    #[test]
    fn an_uploaded_skill_is_checked_for_its_tools_and_for_the_folder_it_sits_in() {
        let known = std::collections::BTreeSet::from(["site.search".to_owned()]);
        let text = "---\nname: voice\ndescription: d\nallowed-tools: site.search shell.run\n---\n## Verification\nok\n";
        let none = std::collections::BTreeSet::new();
        let result = checked("other".to_owned(), text, &known, &none);
        assert_eq!(result.name.as_deref(), Some("voice"));
        assert_eq!(result.problems.len(), 2, "{:?}", result.problems);
        assert!(result.problems.iter().any(|p| p.contains("shell.run")));
        assert!(result.problems.iter().any(|p| p.contains("`other`")));
        let fixed = text.replace(" shell.run", "");
        assert!(
            checked("voice".to_owned(), &fixed, &known, &none)
                .problems
                .is_empty()
        );
        assert!(
            checked(String::new(), "not a skill", &known, &none)
                .name
                .is_none()
        );
        let taken = std::collections::BTreeSet::from(["voice".to_owned()]);
        assert!(
            checked(String::new(), &fixed, &known, &taken)
                .problems
                .iter()
                .any(|problem| problem.contains("already called"))
        );
    }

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
        let posts = [
            START,
            CANCEL,
            PAUSE,
            RESUME,
            SAY,
            DECISION,
            TOOL_RESULT,
            JOURNAL_UNDO,
        ]
        .map(|p| (Method::POST, p));
        let others = [
            (Method::GET, EVENTS),
            (Method::GET, FRAMES),
            (Method::GET, BASED_ON),
            (Method::GET, ESTIMATE),
            (Method::GET, SKILLS),
            (Method::POST, PACKS_RELOAD),
            (Method::POST, MODELS_AVAILABLE),
            (Method::GET, SKILL_EXPORT),
            (Method::GET, SKILLS_EXPORT),
            (Method::GET, SWARM),
            (Method::PUT, SWARM),
            (Method::GET, AGENT_ROUTES),
            (Method::PUT, AGENT_ROUTES),
            (Method::GET, RUN_LIMITS),
            (Method::PUT, RUN_LIMITS),
            (Method::GET, THREADS),
            (Method::GET, THREAD),
            (Method::PATCH, THREAD),
            (Method::GET, THREAD_HOLDS),
            (Method::POST, THREAD_CLEAR),
            (Method::POST, THREAD_COPY),
            (Method::GET, THREAD_WAYS),
            (Method::GET, JOURNAL),
            (Method::GET, PREFERENCE_CHANGES),
            (Method::GET, JOURNAL_RUNS),
            (Method::GET, INBOX),
            (Method::GET, JOBS),
            (Method::GET, EDITED),
            (Method::GET, MEMORY_REVIEW),
            (Method::GET, REACH),
            (Method::GET, SETUP),
            (Method::GET, TOOL_USAGE),
            (Method::GET, MEMORY_SCOPES),
            (Method::POST, MEMORY_FORGET),
            (Method::POST, MEMORY_SUGGEST),
            (Method::POST, MEMORY_SEED),
            (Method::GET, MEMORY_EXPORT),
            (Method::GET, MEMORY_RECALLS),
            (Method::GET, STYLE_SHEET),
            (Method::PUT, STYLE_SHEET),
            (Method::POST, VOICE_READ),
            (Method::POST, MEMORY_CONFLICTS),
            (Method::POST, MEMORY_WORDING),
            (Method::PUT, RATING),
            (Method::DELETE, RATING),
            (Method::POST, ANSWER_RULES),
            (Method::POST, ANSWER_RULES_UNDO),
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
    async fn a_quiet_run_still_sends_a_blank_line_and_goes_on() {
        let line = next_line(std::future::pending(), Duration::from_millis(5)).await;
        assert_eq!(line, Some((Bytes::from_static(b"\n"), false)));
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
