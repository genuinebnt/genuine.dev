//! The guests' helper (docs/AGENT-PLAN.md §42.1): the one assistant route open to everyone. It is also the reading
//! companion's engine (§62 B6): a visitor on a post sends its slug, and the server reads the post itself.
//!
//! It runs the read-only `reader` spec under the guest caps, so the run can only look at published posts and cannot be
//! given a tool that writes. The visitor sees only the answer text and how the run ended: no tool calls, costs or run ids
//! leave the server. The switch is the Companion's (one source of truth), and the visitor's hourly allowance is the
//! owner's setting.

use std::convert::Infallible;
use std::sync::Arc;
use std::time::Duration;

use agent_core::{Effect, Frame, Provenance, RunId, RunState};
use agent_ports::Inbound;
use agent_runtime::capacity::Class;
use agent_runtime::hub::{Hub as AgentHub, LaunchError, Watch};
use axum::Json;
use axum::Router;
use axum::body::{Body, Bytes};
use axum::extract::State;
use axum::http::{HeaderMap, HeaderValue, header};
use axum::response::Response;
use axum::routing::{get, post};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use super::ai::{check_ai_rate_limit, check_max_len, load};
use super::content::readable_doc;
use super::parse_slug_or_404;
use super::state::{GuestHub, RunPool};
use super::{ApiError, AppState};
use crate::app::ports::ContentRepository;
use crate::domain::{AiAvailability, AiFeature, Document, metadata_topic, public_path};
use crate::infra::agent::assistant::{self, Audience, Opening};
use crate::infra::agent::domains::AgentDomains;
use crate::infra::agent::guest_answers;
use crate::infra::agent::quota;
use crate::infra::agent::reader_context::{
    self, CatalogueEntry, MAX_HEADING_LEN, MAX_QUESTION_LEN, MAX_SELECTION_LEN, ReaderRequest,
    SeriesPartText, Task,
};
use crate::infra::agent::run_index;
use crate::infra::agent::{fast_model_in_use, readers_can_be_answered};
use crate::infra::ai::load_extra_models;
use crate::infra::ai_usage::{self, Call, CallKind};
use crate::infra::cache::SharedContentRepo;
use crate::infra::ratelimit::RateLimiter;
use crate::infra::series::{PartVisibility, PgSeriesRepository};

/// A burst guard under the owner's hourly allowance, so one visitor cannot spend it in a few seconds.
const BURST_PER_MINUTE: usize = 6;

/// The most questions one sitting (a browser tab, by the id it made up for itself) may ask in a day. A visitor who sends no
/// id, or a new one each time, is still held by the limits on their address.
const SITTING_PER_DAY: usize = 30;
const MAX_SITTING_LEN: usize = 64;

const ASK: &str = "/agent/guest/ask";
const STATUS: &str = "/agent/guest/status";

/// The guest routes.
pub fn routes() -> Router<AppState> {
    Router::new()
        .route(ASK, post(ask))
        .route(STATUS, get(status))
}

#[derive(Deserialize)]
pub struct AskReq {
    /// The visitor's question; optional for a summary or an explanation of a selection.
    question: Option<String>,
    /// The post being read. The server reads it; nothing else about the page is trusted.
    slug: Option<String>,
    /// The series being read, instead of a post: the server reads its published parts.
    series: Option<String>,
    #[serde(default)]
    task: Task,
    /// The passage the visitor selected.
    selection: Option<String>,
    /// Heading text of the section the visitor is in; a summary ends with that section.
    through: Option<String>,
    /// A random id the reader's tab made up, which only ever counts questions.
    session: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "kebab-case")]
enum HelperState {
    /// Switched off, or no model key: the reader's panel hides the AI parts.
    Off,
    Ready,
    /// This month's cap is spent: the panel says so instead of failing.
    Paused,
}

#[derive(Serialize)]
pub struct HelperStatus {
    state: HelperState,
}

/// Whether the helper can answer right now, so the reader's panel knows what to show. The public panel learns only "off" or
/// "paused", never whether a key is missing.
pub async fn status(State(pool): State<PgPool>) -> Result<Json<HelperStatus>, ApiError> {
    let features = ai_usage::load_features(&pool).await;
    let can_answer = readers_can_be_answered(&load(&pool).await?);
    let spent = ai_usage::month_by_audience(&pool).await?;
    let state = match features.availability(AiFeature::Companion, can_answer, spent) {
        AiAvailability::Ready => HelperState::Ready,
        AiAvailability::CapReached => HelperState::Paused,
        AiAvailability::NoKey | AiAvailability::SwitchedOff => HelperState::Off,
    };
    Ok(Json(HelperStatus { state }))
}

/// What a visitor is told about a frame, if anything.
fn guest_event(frame: &Frame) -> Option<Value> {
    match frame {
        Frame::Text { text } => Some(json!({ "t": "text", "text": text })),
        Frame::Finished { run } => Some(match &run.state {
            RunState::Done => json!({ "t": "done" }),
            _ => json!({
                "t": "error",
                "message": "I could not finish that. Try asking in a different way."
            }),
        }),
        Frame::Failed { .. } => Some(json!({
            "t": "error",
            "message": "The helper did not answer. Try again in a moment."
        })),
        Frame::Effect {
            effect: Effect::Suspend,
        } => Some(json!({
            "t": "error",
            "message": "The helper is resting for now. The posts are all still there to read."
        })),
        // A guest run has no client tools and nothing to approve; the id is for a client that can cancel.
        // What a tool is doing is the owner's to see; a visitor is only told the answer.
        Frame::Started { .. }
        | Frame::Effect { .. }
        | Frame::Progress { .. }
        | Frame::Partial { .. }
        | Frame::Heartbeat { .. }
        | Frame::Waiting { .. }
        | Frame::Answering { .. }
        | Frame::Checking { .. }
        | Frame::Checked { .. }
        | Frame::Composing { .. }
        | Frame::ToolDone { .. } => None,
    }
}

/// Whether nothing more is said to the visitor after this frame. A run the budget stopped is not waited for: the visitor is
/// told, and the run is ended ([`end_when_out_of_budget`]).
fn is_last(frame: &Frame) -> bool {
    matches!(
        frame,
        Frame::Finished { .. }
            | Frame::Failed { .. }
            | Frame::Effect {
                effect: Effect::Suspend
            }
    )
}

/// Ends a visitor's run when the budget stops it, whether or not the visitor is still there: nobody will be reading by the
/// time there is budget again.
async fn end_when_out_of_budget(hub: AgentHub, mut watch: Watch) {
    while let Some(frame) = watch.next().await {
        if matches!(
            frame,
            Frame::Effect {
                effect: Effect::Suspend
            }
        ) {
            // Not live any more means it ended by itself.
            let _ = hub.deliver(watch.run(), Inbound::Cancel);
            return;
        }
    }
}

fn event_line(event: &Value) -> Bytes {
    let mut line = event.to_string();
    line.push('\n');
    Bytes::from(line)
}

/// What a request is about: one post, one series, the whole site (for a reading path), or nothing in particular.
enum Scope<'a> {
    Post(&'a str),
    Series(&'a str),
    Site,
    Nothing,
}

impl<'a> Scope<'a> {
    /// A request names one scope; naming two, or a task that does not fit the scope, is refused before anything is spent.
    fn of(req: &'a AskReq) -> Result<Self, ApiError> {
        let refuse = |words: &str| Err(ApiError::BadRequest(words.to_owned()));
        match (req.slug.as_deref(), req.series.as_deref(), req.task) {
            (Some(_), Some(_), _) => refuse("ask about a post or a series, not both"),
            (None, None, Task::Path) => Ok(Self::Site),
            (_, _, Task::Path) => refuse("a reading path is made from the whole site"),
            (None, Some(series), Task::Ask) => Ok(Self::Series(series)),
            (None, Some(_), _) => refuse("ask a question about the series"),
            (Some(slug), None, _) => Ok(Self::Post(slug)),
            (None, None, _) => Ok(Self::Nothing),
        }
    }
}

/// The note that gives the helper a series' published parts, in reading order.
async fn series_reading(
    pool: &PgPool,
    content_repo: &SharedContentRepo,
    slug: &str,
) -> Result<String, ApiError> {
    let found = PgSeriesRepository::new(pool.clone())
        .get(&parse_slug_or_404(slug)?, PartVisibility::PublishedOnly)
        .await?
        .ok_or(ApiError::NotFound)?;
    let mut docs = Vec::with_capacity(found.parts.len());
    for part in &found.parts {
        // A part the owner has retired is left out rather than failing the whole series.
        if let Ok(doc) = readable_doc(content_repo, &part.slug).await {
            docs.push((part.part, doc));
        }
    }
    if docs.is_empty() {
        return Err(ApiError::NotFound);
    }
    let hrefs: Vec<String> = docs.iter().map(|(_, doc)| href_of(doc)).collect();
    let parts: Vec<SeriesPartText<'_>> = docs
        .iter()
        .zip(&hrefs)
        .map(|((part, doc), href)| SeriesPartText {
            part: *part,
            title: &doc.title,
            href,
            markdown: &doc.body_markdown,
        })
        .collect();
    let context = reader_context::series_context(&parts);
    Ok(reader_context::series_note(
        &found.series.name,
        &found.series.description,
        &context,
    ))
}

/// The note that gives the helper every published post, one line each, to build a reading path from.
async fn catalogue_reading(content_repo: &SharedContentRepo) -> Result<String, ApiError> {
    let published = content_repo.list_published_posts().await?;
    let posts: Vec<&Document> = published
        .iter()
        .filter(|doc| crate::domain::Retirement::from_metadata(&doc.metadata).is_none())
        .collect();
    let hrefs: Vec<String> = posts.iter().map(|doc| href_of(doc)).collect();
    let topics: Vec<String> = posts
        .iter()
        .map(|doc| metadata_topic(&doc.metadata))
        .collect();
    let entries: Vec<CatalogueEntry<'_>> = posts
        .iter()
        .zip(hrefs.iter().zip(&topics))
        .map(|(doc, (href, topic))| CatalogueEntry {
            title: &doc.title,
            href,
            topic,
            reading_min: doc.reading_min,
            summary: doc.summary.as_deref(),
        })
        .collect();
    Ok(reader_context::catalogue_note(
        &reader_context::catalogue_context(&entries),
    ))
}

fn href_of(doc: &Document) -> String {
    public_path(doc.kind, &doc.slug, &doc.metadata)
        .unwrap_or_else(|| format!("/writing/{}", doc.slug))
}

fn stream_of(body: Body) -> Response {
    let mut response = Response::new(body);
    let headers = response.headers_mut();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/x-ndjson"),
    );
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    headers.insert("x-accel-buffering", HeaderValue::from_static("no"));
    response
}

/// An answer given before, said the way a fresh one is.
fn told_again(answer: &str) -> Response {
    let mut lines = event_line(&json!({ "t": "text", "text": answer })).to_vec();
    lines.extend_from_slice(&event_line(&json!({ "t": "done" })));
    stream_of(Body::from(lines))
}

/// Streams a visitor's answer as lines of JSON: `{"t":"text"}` pieces, then `{"t":"done"}` or `{"t":"error"}`.
/// A visitor who leaves does not stop the run; its own time and cost limits end it.
pub async fn ask(
    State(RunPool(pool)): State<RunPool>,
    State(GuestHub(hub)): State<GuestHub>,
    State(domains): State<Arc<AgentDomains>>,
    State(content_repo): State<SharedContentRepo>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(req): Json<AskReq>,
) -> Result<Response, ApiError> {
    let features = ai_usage::load_features(&pool).await;
    check_ai_rate_limit(
        &limiter,
        &headers,
        "guest",
        BURST_PER_MINUTE,
        Duration::from_secs(60),
    )?;
    check_ai_rate_limit(
        &limiter,
        &headers,
        "guest-hour",
        features.guest_per_ip_per_hour as usize,
        Duration::from_secs(60 * 60),
    )?;
    for (field, value, max) in [
        ("question", req.question.as_deref(), MAX_QUESTION_LEN),
        ("selection", req.selection.as_deref(), MAX_SELECTION_LEN),
        ("through", req.through.as_deref(), MAX_HEADING_LEN),
        ("session", req.session.as_deref(), MAX_SITTING_LEN),
    ] {
        check_max_len(field, value.unwrap_or(""), max)?;
    }
    check_ai_rate_limit(
        &limiter,
        &headers,
        &format!("guest-sitting:{}", req.session.as_deref().unwrap_or("")),
        SITTING_PER_DAY,
        Duration::from_secs(24 * 60 * 60),
    )?;
    let question = req.question.as_deref().map(str::trim);
    let prompt = reader_context::task_prompt(&ReaderRequest {
        task: req.task,
        question,
        selection: req.selection.as_deref(),
    })
    .map_err(|error| ApiError::BadRequest(error.to_string()))?;
    let scope = Scope::of(&req)?;
    ai_usage::admit(&pool, Audience::Guest.feature()).await?;
    let reading = match scope {
        Scope::Post(slug) => {
            let doc = readable_doc(&content_repo, slug).await?;
            let context = reader_context::post_context(&doc.body_markdown, req.through.as_deref());
            Some(reader_context::reading_note(&doc.title, &context))
        }
        Scope::Series(slug) => Some(series_reading(&pool, &content_repo, slug).await?),
        Scope::Site => Some(catalogue_reading(&content_repo).await?),
        Scope::Nothing => None,
    };
    let settings = load(&pool).await?;
    let roster = domains.guest_roster();
    let plain = question.map(guest_answers::plain_question);
    let same_question = reader_context::task_prompt(&ReaderRequest {
        task: req.task,
        question: plain.as_deref(),
        selection: req.selection.as_deref(),
    })
    .unwrap_or_else(|_| prompt.clone());
    let answer_key = guest_answers::key(
        &pool,
        &guest_answers::Asked {
            instructions: &roster.system_prompt,
            model: &fast_model_in_use(&settings, &load_extra_models(&pool).await?),
            reading: reading.as_deref(),
            prompt: &same_question,
        },
    )
    .await?;
    if let Some(answer) = guest_answers::find(&pool, &answer_key).await? {
        return Ok(told_again(&answer));
    }
    quota::admit_start(&pool, Audience::Guest, &roster.quota).await?;
    let run = RunId(Uuid::now_v7());
    let assistant = assistant::assemble(
        &pool,
        &settings,
        Audience::Guest,
        roster,
        Class::Interactive,
        domains.governor(),
        Call::by_reader(
            &pool,
            CallKind::Feature(Audience::Guest.feature()),
            "Question from a reader",
        )
        .in_run(run.0)
        .about_slug(req.slug.as_deref().unwrap_or_default()),
    )
    .await?;

    let in_line = run_index::InLine::join(&pool, run.0).await?;
    // A burst of visitors waits a few seconds in line for a slot instead of being turned away at once.
    let watch = hub
        .when_room(|| {
            hub.launch(
                assistant.class,
                assistant.runtime.clone(),
                run,
                assistant.opening(Opening {
                    asker: Some(Provenance::Guest),
                    notes: reading.as_deref(),
                    prompt: &prompt,
                    ..Opening::default()
                }),
                assistant.config.clone(),
                |fault| tracing::error!(error = %fault, "a guest run could not be driven"),
            )
        })
        .await
        .map_err(|error| match error {
            LaunchError::Refused { reason, .. } => super::agent::assistant_busy(
                reason,
                "The helper is answering a lot of questions right now. Try again in a minute."
                    .into(),
            ),
            LaunchError::Draining => {
                ApiError::Unavailable("The server is restarting. Try again in a minute.".into())
            }
            LaunchError::Duplicate => ApiError::Internal,
        })?;
    in_line.started();

    if let Some(tap) = hub.watch(run, 0) {
        tokio::spawn(run_index::follow(
            pool.clone(),
            run_index::Audience::Guest,
            tap,
            run.0,
        ));
    }
    if let Some(tap) = hub.watch(run, 0) {
        tokio::spawn(end_when_out_of_budget(hub.clone(), tap));
    }
    if let Some(tap) = hub.watch(run, 0) {
        tokio::spawn(guest_answers::keep_when_done(pool.clone(), answer_key, tap));
    }
    let lines = futures_util::stream::unfold(Some(watch), |state| async move {
        let mut watch = state?;
        loop {
            let frame = watch.next().await?;
            let last = is_last(&frame);
            if let Some(event) = guest_event(&frame) {
                return Some((
                    Ok::<_, Infallible>(event_line(&event)),
                    (!last).then_some(watch),
                ));
            }
            if last {
                return None;
            }
        }
    });

    Ok(stream_of(Body::from_stream(lines)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use agent_core::Run;
    use axum::http::{Request, StatusCode};
    use tower::ServiceExt;

    fn finished(state: RunState) -> Frame {
        let mut run = Run::new(RunId(Uuid::nil()));
        run.state = state;
        Frame::Finished { run: Box::new(run) }
    }

    #[test]
    fn a_visitor_sees_the_answer_text_and_nothing_about_the_run() {
        let text = guest_event(&Frame::Text { text: "Hi".into() });
        assert_eq!(text, Some(json!({ "t": "text", "text": "Hi" })));
        assert_eq!(
            guest_event(&finished(RunState::Done)),
            Some(json!({ "t": "done" }))
        );
        let started = Frame::Started {
            run: RunId(Uuid::nil()),
            contract: "x".into(),
        };
        assert_eq!(guest_event(&started), None);
        let effect = Frame::Effect {
            effect: Effect::CallModel {
                step: 1,
                nudge: None,
            },
        };
        assert_eq!(guest_event(&effect), None);
    }

    #[test]
    fn a_run_that_ended_badly_is_reported_in_plain_words_without_details() {
        let out_of_budget = Frame::Effect {
            effect: Effect::Suspend,
        };
        for frame in [finished(RunState::Cancelled), out_of_budget] {
            assert!(is_last(&frame), "the visitor is not left waiting");
            let line = guest_event(&frame).expect("an event").to_string();
            assert!(line.contains("\"t\":\"error\""), "{line}");
            assert!(!line.contains("usage") && !line.contains("cost"), "{line}");
        }
    }

    async fn ask_with(app: &Router, body: &str) -> StatusCode {
        let request = Request::post(ASK)
            .header("content-type", "application/json")
            .header("x-forwarded-for", "203.0.113.9")
            .body(Body::from(body.to_owned()))
            .expect("a request");
        app.clone()
            .oneshot(request)
            .await
            .expect("a response")
            .status()
    }

    #[tokio::test]
    async fn the_route_is_open_to_visitors_but_a_burst_from_one_address_is_slowed() {
        // Nothing listens here: the settings fall back to their defaults and the pool gives up quickly.
        let pool = sqlx::postgres::PgPoolOptions::new()
            .acquire_timeout(Duration::from_millis(50))
            .connect_lazy("postgres://nobody@127.0.0.1:1/none")
            .expect("a lazy pool");
        let app = routes().with_state(AppState::new(pool));
        // An empty question is refused before anything is spent, and with no token that is a 400, not a 401.
        for _ in 0..BURST_PER_MINUTE {
            assert_eq!(
                ask_with(&app, r#"{"question": " "}"#).await,
                StatusCode::BAD_REQUEST
            );
        }
        assert_eq!(
            ask_with(&app, r#"{"question": " "}"#).await,
            StatusCode::TOO_MANY_REQUESTS
        );
    }

    #[tokio::test]
    async fn a_forged_or_expired_token_on_the_visitors_route_is_just_a_visitor() {
        let pool = sqlx::postgres::PgPoolOptions::new()
            .acquire_timeout(Duration::from_millis(50))
            .connect_lazy("postgres://nobody@127.0.0.1:1/none")
            .expect("a lazy pool");
        let app = routes().with_state(AppState::new(pool));
        for token in ["forged", "eyJhbGciOiJIUzI1NiJ9.e30.not-a-signature"] {
            let request = Request::post(ASK)
                .header("content-type", "application/json")
                .header("authorization", format!("Bearer {token}"))
                .header("x-forwarded-for", "203.0.113.77")
                .body(Body::from(r#"{"question": " "}"#))
                .expect("a request");
            let status = app
                .clone()
                .oneshot(request)
                .await
                .expect("a response")
                .status();
            // The same answer a visitor with no token gets: the token is never read, so it cannot be refused or promoted.
            assert_eq!(status, StatusCode::BAD_REQUEST, "token {token}");
        }
    }

    #[tokio::test]
    async fn a_request_about_a_post_must_carry_what_its_task_needs() {
        let pool = sqlx::postgres::PgPoolOptions::new()
            .acquire_timeout(Duration::from_millis(50))
            .connect_lazy("postgres://nobody@127.0.0.1:1/none")
            .expect("a lazy pool");
        let app = routes().with_state(AppState::new(pool));
        let explain_nothing = r#"{"slug": "queues", "task": "explain", "selection": " "}"#;
        assert_eq!(
            ask_with(&app, explain_nothing).await,
            StatusCode::BAD_REQUEST
        );
        let too_long = format!(
            r#"{{"slug": "queues", "selection": "{}"}}"#,
            "x".repeat(2_001)
        );
        assert_eq!(ask_with(&app, &too_long).await, StatusCode::BAD_REQUEST);
    }

    fn request(json: &str) -> AskReq {
        serde_json::from_str(json).expect("a request")
    }

    #[test]
    fn a_request_names_one_scope_and_a_task_that_fits_it() {
        let scope = |json: &str| {
            Scope::of(&request(json)).map(|scope| match scope {
                Scope::Post(_) => "post",
                Scope::Series(_) => "series",
                Scope::Site => "site",
                Scope::Nothing => "nothing",
            })
        };
        assert_eq!(scope(r#"{"slug": "a"}"#).ok(), Some("post"));
        assert_eq!(
            scope(r#"{"series": "s", "question": "q"}"#).ok(),
            Some("series")
        );
        assert_eq!(
            scope(r#"{"task": "path", "question": "q"}"#).ok(),
            Some("site")
        );
        assert_eq!(scope(r#"{"question": "q"}"#).ok(), Some("nothing"));
        assert!(
            scope(r#"{"slug": "a", "series": "s"}"#).is_err(),
            "one scope at a time"
        );
        assert!(
            scope(r#"{"series": "s", "task": "tldr"}"#).is_err(),
            "a series is asked about, not summarised"
        );
        assert!(
            scope(r#"{"slug": "a", "task": "path"}"#).is_err(),
            "a path is not about one post"
        );
    }

    #[test]
    fn guests_answer_to_the_companion_switch_and_the_owner_to_the_assistants() {
        assert_eq!(
            Audience::Guest.feature(),
            crate::domain::AiFeature::Companion
        );
        assert_eq!(Audience::Admin.feature(), crate::domain::AiFeature::Agent);
    }
}
