//! Runs the owner saved as tests (docs/AGENT-PLAN.md §14). A test holds the run's own log and what the code decided in it, and
//! is played again under the rules of today whenever it is looked at (`replay`), so a change to a contract, a limit or the
//! policy shows up on a run the owner cared about. No model is called and nothing is changed.

use agent_core::{Config, DenyReason, DetectorConfig, Policy, RunId, ToolErrorClass};
use agent_ports::{RunStore, StepRecord};
use serde::Serialize;
use sqlx::types::Json;
use sqlx::{FromRow, PgPool};
use time::OffsetDateTime;
use uuid::Uuid;

use super::chat_mode::ChatMode;
use super::dials::Standing;
use super::domains::AgentDomains;
use super::failure_causes::describe;
use super::replay::{self, Course, FURTHER, Fate, Recording, Treated};
use super::run_limits;
use crate::error::AppError;

/// The longest log kept with a test. One this long holds a pasted book, not a question worth repeating.
const MAX_LOG_BYTES: usize = 2_000_000;

/// How a saved run goes today.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "result", content = "what", rename_all = "snake_case")]
pub enum Verdict {
    Passes,
    /// It went well when it was saved and goes another way now.
    Changed(String),
    /// It was saved because it ended badly, and it still ends that way.
    StillFails(String),
    /// Its log cannot be played any more.
    Unplayable(String),
}

/// A test as the owner sees it.
#[derive(Debug, Serialize)]
pub struct RunTest {
    pub id: Uuid,
    pub source_run: Uuid,
    pub prompt: String,
    /// The shared cause it was drafted from; none for a run the owner saved by hand.
    pub cause: Option<String>,
    /// How many tool calls it holds.
    pub calls: usize,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
    #[serde(flatten)]
    pub verdict: Verdict,
}

#[derive(FromRow)]
struct Row {
    id: Uuid,
    source_run: Uuid,
    cause: Option<String>,
    prompt: String,
    agent: Option<String>,
    mode: Option<String>,
    standing: Option<serde_json::Value>,
    cardless: bool,
    log: Json<Vec<StepRecord>>,
    course: Json<Course>,
    created_at: OffsetDateTime,
}

/// Why a run was not saved.
#[derive(Debug, thiserror::Error)]
pub enum SaveError {
    #[error("this run is not one of your conversations")]
    NotFound,
    /// The sentence is for the owner.
    #[error("{0}")]
    NotATest(String),
    #[error(transparent)]
    App(#[from] AppError),
}

impl From<sqlx::Error> for SaveError {
    fn from(error: sqlx::Error) -> Self {
        Self::App(error.into())
    }
}

/// What a run was started with, as far as the code's decisions depend on it.
#[derive(Clone, Copy)]
struct Terms<'a> {
    agent: Option<&'a str>,
    mode: Option<&'a str>,
    standing: Option<&'a serde_json::Value>,
    cardless: bool,
}

#[derive(FromRow)]
struct Source {
    state: String,
    cause: Option<String>,
    agent: Option<String>,
    mode: Option<String>,
    standing: Option<serde_json::Value>,
    prompt: String,
}

async fn source(pool: &PgPool, run: Uuid) -> Result<Option<Source>, sqlx::Error> {
    sqlx::query_as(
        "select run.state, run.cause, run.agent, run.mode, run.standing, turn.prompt
         from agent_runs run join agent_thread_turns turn on turn.run_id = run.id
         where run.id = $1 and run.audience = 'admin'",
    )
    .bind(run)
    .fetch_optional(pool)
    .await
}

/// Saves one of the owner's finished runs as a test and returns its id; saving it again returns the same one. A run that does
/// not go today the way it went then is refused, because it would be a test that fails from its first day.
pub async fn save(
    pool: &PgPool,
    domains: &AgentDomains,
    cardless: bool,
    run: Uuid,
) -> Result<Uuid, SaveError> {
    let source = source(pool, run).await?.ok_or(SaveError::NotFound)?;
    let ends = match (source.state.as_str(), source.cause.as_deref()) {
        ("finished", _) => "finished".to_owned(),
        ("failed", Some(cause)) if !cause.starts_with("model:") => cause.to_owned(),
        ("failed", _) => {
            return Err(refused(
                "The model provider failed in this run, and a test cannot show that again.",
            ));
        }
        ("running", _) => return Err(refused("This answer is still being written.")),
        _ => {
            return Err(refused(
                "This run was stopped before it ended, so there is no ending to test.",
            ));
        }
    };
    let log = log_of(pool, run).await?;
    let course = replay::recorded(&log, ends).map_err(unreadable)?;
    let terms = Terms {
        agent: source.agent.as_deref(),
        mode: source.mode.as_deref(),
        standing: source.standing.as_ref(),
        cardless,
    };
    let now = play(pool, domains, &log, terms).await?;
    if let Some(difference) = first_difference(&course, &now) {
        return Err(refused(&format!(
            "Played again, this run already goes another way: {difference}."
        )));
    }
    Ok(insert(pool, run, None, &source, cardless, &log, &course).await?)
}

/// Saves the run a kept case was drafted from, so the case is played like any other. Its steps may be gone already (they are
/// kept for 30 days); the case then stays a line to read, and this returns `None`.
pub async fn save_case(
    pool: &PgPool,
    cardless: bool,
    case: Uuid,
) -> Result<Option<Uuid>, AppError> {
    let case: Option<(String, Option<Uuid>)> =
        sqlx::query_as("select cause, source_run from agent_eval_cases where id = $1")
            .bind(case)
            .fetch_optional(pool)
            .await?;
    let Some((cause, Some(run))) = case else {
        return Ok(None);
    };
    if cause.starts_with("model:") {
        return Ok(None);
    }
    let (Some(source), Ok(log)) = (source(pool, run).await?, log_of(pool, run).await) else {
        return Ok(None);
    };
    let Ok(course) = replay::recorded(&log, cause.clone()) else {
        return Ok(None);
    };
    insert(pool, run, Some(&cause), &source, cardless, &log, &course)
        .await
        .map(Some)
}

/// Deletes the test a case was saved as, once the owner dismisses the case after all.
pub async fn remove_case(pool: &PgPool, case: Uuid) -> Result<(), AppError> {
    sqlx::query(
        "delete from agent_run_tests test using agent_eval_cases one
         where one.id = $1 and test.cause = one.cause and test.source_run = one.source_run",
    )
    .bind(case)
    .execute(pool)
    .await?;
    Ok(())
}

/// Every test with how it goes today, the ones that do not pass first.
pub async fn list(pool: &PgPool, domains: &AgentDomains) -> Result<Vec<RunTest>, AppError> {
    let rows: Vec<Row> = sqlx::query_as(
        "select id, source_run, cause, prompt, agent, mode, standing, cardless, log, course, created_at
         from agent_run_tests order by created_at desc",
    )
    .fetch_all(pool)
    .await?;
    let mut tests = Vec::with_capacity(rows.len());
    for row in rows {
        let terms = Terms {
            agent: row.agent.as_deref(),
            mode: row.mode.as_deref(),
            standing: row.standing.as_ref(),
            cardless: row.cardless,
        };
        let verdict = match play(pool, domains, &row.log, terms).await {
            Ok(now) => verdict(row.cause.is_some(), &row.course, &now),
            Err(error) => Verdict::Unplayable(error.to_string()),
        };
        tests.push(RunTest {
            id: row.id,
            source_run: row.source_run,
            prompt: row.prompt,
            cause: row.cause,
            calls: row.course.calls.len(),
            created_at: row.created_at,
            verdict,
        });
    }
    tests.sort_by_key(|test| test.verdict == Verdict::Passes);
    Ok(tests)
}

/// Deletes a test. The run it came from is not touched.
pub async fn remove(pool: &PgPool, id: Uuid) -> Result<bool, AppError> {
    let gone = sqlx::query("delete from agent_run_tests where id = $1")
        .bind(id)
        .execute(pool)
        .await?;
    Ok(gone.rows_affected() == 1)
}

fn refused(why: &str) -> SaveError {
    SaveError::NotATest(why.to_owned())
}

fn unreadable(error: replay::ReplayError) -> SaveError {
    SaveError::NotATest(format!("This run cannot be played again: {error}."))
}

async fn log_of(pool: &PgPool, run: Uuid) -> Result<Vec<StepRecord>, SaveError> {
    let log = super::run_store(pool.clone())
        .load(RunId(run))
        .await
        .map_err(|error| AppError::Config(format!("the run's log could not be read: {error}")))?;
    if log.is_empty() {
        return Err(refused(
            "The steps of this run are already deleted; they are kept for a while only.",
        ));
    }
    if serde_json::to_vec(&log).map_or(usize::MAX, |bytes| bytes.len()) > MAX_LOG_BYTES {
        return Err(refused("This run is too long to keep as a test."));
    }
    Ok(log)
}

async fn insert(
    pool: &PgPool,
    run: Uuid,
    cause: Option<&str>,
    source: &Source,
    cardless: bool,
    log: &[StepRecord],
    course: &Course,
) -> Result<Uuid, AppError> {
    // The update changes nothing; without it a second save would return no row.
    Ok(sqlx::query_scalar(
        "insert into agent_run_tests (source_run, cause, prompt, agent, mode, standing, cardless, log, course)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         on conflict (source_run) do update set source_run = excluded.source_run
         returning id",
    )
    .bind(run)
    .bind(cause)
    .bind(&source.prompt)
    .bind(&source.agent)
    .bind(&source.mode)
    .bind(&source.standing)
    .bind(cardless)
    .bind(Json(log))
    .bind(Json(course))
    .fetch_one(pool)
    .await?)
}

async fn play(
    pool: &PgPool,
    domains: &AgentDomains,
    log: &[StepRecord],
    terms: Terms<'_>,
) -> Result<Course, SaveError> {
    // Every tool is replaced by its recording before anything runs, so the port is never used and needs no token.
    let port = domains.owner_port(String::new());
    let roster = domains.owner_roster(pool, port, terms.agent, terms.cardless)?;
    let agent = roster.agent;
    let limits = run_limits::load(pool).await.over(agent.limits);
    let recording = Recording::from_log(log).map_err(unreadable)?;
    recording
        .play(&roster.tools, |tools| {
            let mut config = Config {
                role: agent.role.clone(),
                limits,
                policy: Policy::new().with_role(agent.role.clone(), agent.role_policy.clone()),
                registry: tools.registry().clone(),
                detectors: DetectorConfig::default(),
                untrusted_context: false,
            };
            ChatMode::kept(terms.mode).shape(&mut config, &domains.auto_tools());
            Standing::kept(terms.standing.cloned()).shape(&mut config);
            config
        })
        .await
        .map_err(unreadable)
}

fn verdict(ended_badly: bool, then: &Course, now: &Course) -> Verdict {
    if ended_badly {
        return if then.ends == now.ends {
            Verdict::StillFails(describe(&now.ends))
        } else {
            Verdict::Passes
        };
    }
    first_difference(then, now).map_or(Verdict::Passes, Verdict::Changed)
}

/// The first thing that goes another way, in words for the owner.
fn first_difference(then: &Course, now: &Course) -> Option<String> {
    let changed = then
        .calls
        .iter()
        .zip(&now.calls)
        .find(|(then, now)| then != now);
    // A call the run no longer got to is the ending's doing, so the ending is what is told.
    let cut_off = |treated: &Treated| treated.fate == Fate::Open && !treated.asked;
    if let Some((then, now)) = changed.filter(|(_, now)| !cut_off(now)) {
        let tool = &now.tool;
        return Some(match (&then.fate, &now.fate) {
            _ if now.asked && !then.asked => format!("`{tool}` now asks you first"),
            (_, Fate::Refused(reason)) => {
                format!("`{tool}` is now refused, {}", refusal_words(*reason))
            }
            (_, Fate::Failed(ToolErrorClass::InvalidInput)) => {
                format!("`{tool}` no longer accepts what it was sent")
            }
            _ if then.asked && !now.asked => format!("`{tool}` no longer asks you first"),
            (Fate::Refused(_), Fate::Ran) => format!("`{tool}` was refused and now runs"),
            _ => format!("`{tool}` ends another way"),
        });
    }
    (then.ends != now.ends).then(|| match now.ends.as_str() {
        FURTHER => "it goes on where it used to stop".to_owned(),
        "finished" => "it now ends with an answer".to_owned(),
        ends => format!("it now ends early, because {}", describe(ends)),
    })
}

fn refusal_words(reason: DenyReason) -> &'static str {
    match reason {
        DenyReason::UnknownTool => "because there is no such tool any more",
        DenyReason::UnknownRole | DenyReason::NotAllowedForRole | DenyReason::EffectNotAllowed => {
            "because it may not be used in this mode"
        }
        DenyReason::UntrustedContext => "because the run had read outside text",
        DenyReason::BudgetExhausted | DenyReason::RunNotActive => {
            "because the run had used its budget"
        }
        DenyReason::OwnerDenied => "because you said no",
    }
}

#[cfg(test)]
mod tests {
    use agent_core::ToolName;

    use super::*;

    fn course(asked: bool, fate: Fate, ends: &str) -> Course {
        Course {
            calls: vec![Treated {
                tool: ToolName::new("docs.append_text").expect("tool"),
                asked,
                fate,
            }],
            ends: ends.to_owned(),
        }
    }

    #[test]
    fn a_call_that_asks_now_is_named_ahead_of_the_ending_it_caused() {
        let then = course(false, Fate::Ran, "finished");
        let now = course(true, Fate::Open, "stopped");
        assert_eq!(
            verdict(false, &then, &now),
            Verdict::Changed("`docs.append_text` now asks you first".to_owned())
        );
    }

    #[test]
    fn a_run_saved_for_how_badly_it_ended_passes_once_it_no_longer_does() {
        let then = course(false, Fate::Ran, "budget:steps");
        assert_eq!(
            verdict(true, &then, &then),
            Verdict::StillFails("it used every step it was allowed".to_owned())
        );
        let now = course(false, Fate::Ran, FURTHER);
        assert_eq!(verdict(true, &then, &now), Verdict::Passes);
    }
}
