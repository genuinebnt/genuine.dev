//! Stored proposals (docs/AGENT-PLAN.md §7, §21): a change the assistant asks the owner to make, kept until they answer.
//!
//! A chat run asks with an Allow card and waits for the answer in its own log. A routine that runs in the background, or an
//! outside client such as Claude Desktop, cannot wait, so it leaves a proposal here and goes on. The owner answers from the
//! inbox; accepting makes the same save the chat's card makes and records the revision it created.

use agent_core::ToolErrorClass;
use agent_ports::ToolError;
use serde::Serialize;
use serde_json::{Value, json};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use super::admin_pack::AdminDispatch;
use super::docs_pack::{self, Applied};
use super::glossary_pack;
use super::journal;
use crate::cpu;
use crate::domain::term_harvest::TermSuggestion;
use crate::error::AppError;

/// The most proposals waiting at once unless the owner set another number, so a routine that loops cannot bury the inbox.
pub const MAX_PENDING: i64 = 50;

/// Where a proposal came from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Source {
    /// A conversation run that chose to leave a proposal instead of asking for a card.
    Chat,
    /// A saved routine's run.
    Background,
    /// An outside client, with no run of its own.
    Mcp,
    /// Publishing a post: the link suggestions it leaves, found without a model (`publish_links`).
    Publishing,
}

impl Source {
    pub fn as_str(self) -> &'static str {
        match self {
            Source::Chat => "chat",
            Source::Background => "background",
            Source::Mcp => "mcp",
            Source::Publishing => "publishing",
        }
    }
}

/// One proposal.
#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
pub struct Proposal {
    pub id: Uuid,
    pub run_id: Option<Uuid>,
    pub source: String,
    pub kind: String,
    pub slug: String,
    pub payload: Value,
    pub base_revision_id: Option<Uuid>,
    pub state: String,
    pub reason: Option<String>,
    pub journal_id: Option<Uuid>,
    pub applied_revision_id: Option<Uuid>,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339::option")]
    pub decided_at: Option<OffsetDateTime>,
}

impl Proposal {
    /// Whether accepting it is over and done: it names what it saved, or says why there was nothing to save.
    fn was_applied(&self) -> bool {
        self.state == "accepted"
            && (self.journal_id.is_some()
                || self.applied_revision_id.is_some()
                || self.reason.is_some())
    }
}

/// The columns of a [`Proposal`]; a macro because sqlx only takes SQL that is known at compile time.
macro_rules! columns {
    () => {
        "id, run_id, source, kind, slug, payload, base_revision_id, state, reason, journal_id, \
         applied_revision_id, created_at, decided_at"
    };
}

/// What a replace-text proposal says.
pub struct ReplaceText<'a> {
    pub slug: &'a str,
    pub quote: &'a str,
    pub replacement: &'a str,
    /// One line on why, for the owner.
    pub why: Option<&'a str>,
}

/// Why a proposal was not kept.
#[derive(Debug)]
pub enum LeaveError {
    /// The passage is not in the document exactly once, the document is not there, or there is nothing to change: words for the caller.
    Invalid(String),
    /// The document could not be read to check against.
    Failed(String),
    Storage(AppError),
}

impl From<AppError> for LeaveError {
    fn from(error: AppError) -> Self {
        match error {
            AppError::Validation(message) => LeaveError::Invalid(message),
            other => LeaveError::Storage(other),
        }
    }
}

/// Checks a change against its document as it is now, so the owner is never offered one that could not be made, then keeps it.
/// The caller says who is asking: a run, or an outside client with none.
pub async fn leave_replace_text(
    pool: &PgPool,
    dispatch: &dyn AdminDispatch,
    run: Option<Uuid>,
    source: Source,
    proposal: &ReplaceText<'_>,
) -> Result<Proposal, LeaveError> {
    match docs_pack::plan_change(
        dispatch,
        proposal.slug,
        proposal.quote,
        proposal.replacement,
    )
    .await
    {
        Ok(docs_pack::Plan::Save { .. } | docs_pack::Plan::Stage) => {}
        Ok(docs_pack::Plan::AlreadyDone) => {
            return Err(LeaveError::Invalid(
                "the document already has the replacement; there is nothing to change".to_owned(),
            ));
        }
        Err(error) if error.class == ToolErrorClass::InvalidInput => {
            return Err(LeaveError::Invalid(error.message));
        }
        Err(error) => return Err(LeaveError::Failed(error.message)),
    }
    match docs_pack::check_demo_of_passage(
        dispatch,
        proposal.slug,
        proposal.quote,
        proposal.replacement,
    )
    .await
    {
        Ok(()) => {}
        Err(error) if error.class == ToolErrorClass::InvalidInput => {
            return Err(LeaveError::Invalid(error.message));
        }
        Err(error) => return Err(LeaveError::Failed(error.message)),
    }
    refuse_broken_block(dispatch, proposal).await?;
    Ok(submit_replace_text(pool, run, source, proposal).await?)
}

/// Refuses a change that would break a `:::` block of the document. No card and no repair round stands between this and the
/// inbox, so the caller is told now, with how to put it right.
async fn refuse_broken_block(
    dispatch: &dyn AdminDispatch,
    proposal: &ReplaceText<'_>,
) -> Result<(), LeaveError> {
    let Ok(body) = docs_pack::read_body(dispatch, proposal.slug).await else {
        return Ok(());
    };
    let after = body.replacen(proposal.quote, proposal.replacement, 1);
    let broken: Vec<String> = cpu::in_place(|| render::lint::added_issues(&body, &after))
        .into_iter()
        .filter(|issue| issue.severity != render::lint::Severity::Note)
        .map(|issue| format!("{} ({})", issue.title, issue.detail))
        .collect();
    if broken.is_empty() {
        return Ok(());
    }
    Err(LeaveError::Invalid(format!(
        "that change would leave the document with a block problem: {}",
        broken.join("; ")
    )))
}

/// Keeps a replace-text proposal. The same change already waiting is returned instead of a second copy. Refused with a
/// validation error when [`MAX_PENDING`] are already waiting.
pub async fn submit_replace_text(
    pool: &PgPool,
    run: Option<Uuid>,
    source: Source,
    proposal: &ReplaceText<'_>,
) -> Result<Proposal, AppError> {
    let payload = json!({
        "quote": proposal.quote,
        "replacement": proposal.replacement,
        "why": proposal.why,
    });
    if let Some(waiting) = sqlx::query_as::<_, Proposal>(concat!(
        "select ",
        columns!(),
        " from agent_proposals where state = 'pending' and kind = 'replace_text' and slug = $1 \
         and payload->>'quote' = $2 and payload->>'replacement' = $3"
    ))
    .bind(proposal.slug)
    .bind(proposal.quote)
    .bind(proposal.replacement)
    .fetch_optional(pool)
    .await?
    {
        return Ok(waiting);
    }
    let settings = super::inbox_settings::load(pool).await;
    if let Some(reason) = settings.refusal(source) {
        return Err(AppError::Validation(reason.to_owned()));
    }
    let waiting: i64 =
        sqlx::query_scalar("select count(*) from agent_proposals where state = 'pending'")
            .fetch_one(pool)
            .await?;
    if waiting >= settings.cap {
        return Err(AppError::Validation(format!(
            "{} proposals are already waiting; the owner needs to answer some first",
            settings.cap
        )));
    }
    let created = sqlx::query_as::<_, Proposal>(concat!(
        "insert into agent_proposals (id, run_id, source, kind, slug, payload, base_revision_id) \
         values ($1, $2, $3, 'replace_text', $4, $5, \
                 (select r.id from document_revisions r join documents d on d.id = r.document_id \
                  where d.slug = $4 order by r.created_at desc limit 1)) \
         returning ",
        columns!()
    ))
    .bind(Uuid::now_v7())
    .bind(run)
    .bind(source.as_str())
    .bind(proposal.slug)
    .bind(payload)
    .fetch_one(pool)
    .await?;
    Ok(created)
}

/// The kind of a proposal to define a glossary term, or to redefine one.
pub const GLOSSARY_TERM: &str = "glossary_term";

/// What a glossary proposal says.
pub struct GlossaryTermProposal<'a> {
    /// The page it was found on.
    pub slug: &'a str,
    pub page: &'a str,
    pub suggestion: &'a TermSuggestion,
}

/// Keeps a glossary suggestion. Refused with a validation error when the inbox takes no more from publishing.
pub async fn submit_term(
    pool: &PgPool,
    proposal: &GlossaryTermProposal<'_>,
) -> Result<(), AppError> {
    let settings = super::inbox_settings::load(pool).await;
    if let Some(reason) = settings.refusal(Source::Publishing) {
        return Err(AppError::Validation(reason.to_owned()));
    }
    let suggestion = proposal.suggestion;
    let payload = json!({
        "term": suggestion.entry.term(),
        "definition": suggestion.entry.definition(),
        "quote": suggestion.quote,
        "replaces": suggestion.replaces,
        "page": proposal.page,
    });
    sqlx::query(
        "insert into agent_proposals (id, source, kind, slug, payload) values ($1, $2, $3, $4, $5)",
    )
    .bind(Uuid::now_v7())
    .bind(Source::Publishing.as_str())
    .bind(GLOSSARY_TERM)
    .bind(proposal.slug)
    .bind(payload)
    .execute(pool)
    .await?;
    Ok(())
}

/// The proposals waiting for an answer, newest first.
pub async fn pending(pool: &PgPool) -> Result<Vec<Proposal>, AppError> {
    Ok(sqlx::query_as(concat!(
        "select ",
        columns!(),
        " from agent_proposals where state = 'pending' order by created_at desc"
    ))
    .fetch_all(pool)
    .await?)
}

/// One proposal, whatever its state.
pub async fn get(pool: &PgPool, id: Uuid) -> Result<Option<Proposal>, AppError> {
    Ok(sqlx::query_as(concat!(
        "select ",
        columns!(),
        " from agent_proposals where id = $1"
    ))
    .bind(id)
    .fetch_optional(pool)
    .await?)
}

/// Takes the right to answer a pending proposal: `true` for the one press that gets it, `false` for a second press or a
/// proposal already answered, so a double tap cannot make the change twice.
pub async fn claim(pool: &PgPool, id: Uuid) -> Result<bool, AppError> {
    Ok(sqlx::query(
        "update agent_proposals set state = 'accepted', decided_at = now() where id = $1 and state = 'pending'",
    )
    .bind(id)
    .execute(pool)
    .await?
    .rows_affected()
        == 1)
}

/// Records what accepting a claimed proposal made.
pub async fn applied(
    pool: &PgPool,
    id: Uuid,
    journal: Option<Uuid>,
    revision: Option<Uuid>,
    note: Option<&str>,
) -> Result<(), AppError> {
    sqlx::query(
        "update agent_proposals set journal_id = $2, applied_revision_id = $3, reason = $4 where id = $1",
    )
    .bind(id)
    .bind(journal)
    .bind(revision)
    .bind(note)
    .execute(pool)
    .await?;
    Ok(())
}

/// A claimed proposal that could not be made: it goes stale with the reason, and the owner can only discard it.
pub async fn went_stale(pool: &PgPool, id: Uuid, reason: &str) -> Result<(), AppError> {
    sqlx::query("update agent_proposals set state = 'stale', reason = $2 where id = $1")
        .bind(id)
        .bind(reason)
        .execute(pool)
        .await?;
    Ok(())
}

/// A claimed proposal whose application failed for a reason that may pass (the app was busy): back to waiting.
pub async fn release(pool: &PgPool, id: Uuid) -> Result<(), AppError> {
    sqlx::query(
        "update agent_proposals set state = 'pending', decided_at = null where id = $1 and state = 'accepted' and journal_id is null",
    )
    .bind(id)
    .execute(pool)
    .await?;
    Ok(())
}

/// The owner turns a proposal down; turning it down again changes nothing. `false` when it was answered another way.
pub async fn reject(pool: &PgPool, id: Uuid) -> Result<bool, AppError> {
    Ok(sqlx::query(
        "update agent_proposals set state = 'rejected', decided_at = coalesce(decided_at, now()) where id = $1 and state in ('pending', 'stale', 'rejected')",
    )
    .bind(id)
    .execute(pool)
    .await?
    .rows_affected()
        == 1)
}

/// Whether `run` belongs to a saved routine, which is how a proposal from a run says it came from the background.
pub async fn source_of_run(pool: &PgPool, run: Uuid) -> Result<Source, AppError> {
    let in_routine: bool = sqlx::query_scalar(
        "select exists (select 1 from agent_workflow_slots where $1 = any(run_ids))",
    )
    .bind(run)
    .fetch_one(pool)
    .await?;
    Ok(if in_routine {
        Source::Background
    } else {
        Source::Chat
    })
}

/// Why a proposal was not accepted.
#[derive(Debug, thiserror::Error)]
pub enum AcceptError {
    #[error("there is no such proposal")]
    NotFound,
    /// Answered already, or answered by another press a moment ago.
    #[error("{0}")]
    NotWaiting(String),
    /// The change can no longer be made; the proposal is now stale and says why.
    #[error("{0}")]
    Stale(String),
    /// The app could not make the change right now; the proposal is waiting again.
    #[error("{0}")]
    Failed(String),
    #[error(transparent)]
    Storage(#[from] AppError),
}

impl From<sqlx::Error> for AcceptError {
    fn from(error: sqlx::Error) -> Self {
        AcceptError::Storage(error.into())
    }
}

fn text_of(proposal: &Proposal, field: &str) -> String {
    proposal
        .payload
        .get(field)
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_owned()
}

/// What accepting a proposal made.
#[derive(Default)]
struct Made {
    journal: Option<Uuid>,
    revision: Option<Uuid>,
    note: Option<&'static str>,
}

enum Refused {
    Tool(ToolError),
    Storage(AppError),
}

/// What a stored proposal is called where a run's change has the id of its call.
pub fn call_of(proposal: &Proposal) -> String {
    format!("proposal:{}", proposal.id)
}

async fn replace(
    pool: &PgPool,
    dispatch: &dyn AdminDispatch,
    actor: String,
    proposal: &Proposal,
) -> Result<Made, Refused> {
    let (quote, replacement) = (text_of(proposal, "quote"), text_of(proposal, "replacement"));
    let note = json!({ "made": {
        "call": call_of(proposal),
        "tool": docs_pack::TOOL_NAME,
        "target_kind": "document",
        "target_id": proposal.slug,
        "before": { "text": quote },
        "after": { "text": replacement },
    } });
    let outcome = docs_pack::change_draft(
        dispatch,
        &proposal.slug,
        &quote,
        &replacement,
        actor,
        Some(note),
    )
    .await
    .map_err(Refused::Tool)?;
    Ok(match outcome {
        Applied::Changed(entry) => {
            let revision = match entry {
                Some(entry) => journal::get(pool, entry)
                    .await
                    .map_err(|error| Refused::Storage(error.into()))?
                    .and_then(|row| row.revision_id),
                None => None,
            };
            Made {
                journal: entry,
                revision,
                note: None,
            }
        }
        Applied::Staged => Made {
            note: Some("waiting in the editor for you to apply and save"),
            ..Made::default()
        },
        Applied::AlreadyDone => Made {
            note: Some("the document already had it"),
            ..Made::default()
        },
    })
}

async fn define(
    dispatch: &dyn AdminDispatch,
    actor: String,
    proposal: &Proposal,
) -> Result<Made, Refused> {
    let (term, definition) = (text_of(proposal, "term"), text_of(proposal, "definition"));
    let made = match proposal.payload.get("replaces").and_then(Value::as_str) {
        Some(known) => {
            let args = json!({ "term": known, "definition": definition });
            glossary_pack::change_term(dispatch, actor, &args).await
        }
        None => glossary_pack::add_term(dispatch, actor, &term, &definition).await,
    };
    let (_, journal) = made.map_err(Refused::Tool)?;
    Ok(Made {
        journal: Some(journal),
        ..Made::default()
    })
}

/// Makes the change `id` asks for, as the owner on behalf of the assistant. One press wins. Accepting what was accepted (the
/// first reply was lost) says what that press made and changes nothing; a press while the first is still at work, or on a
/// proposal answered another way, is [`AcceptError::NotWaiting`].
pub async fn accept(
    pool: &PgPool,
    dispatch: &dyn AdminDispatch,
    id: Uuid,
) -> Result<Proposal, AcceptError> {
    let proposal = get(pool, id).await?.ok_or(AcceptError::NotFound)?;
    if proposal.was_applied() {
        return Ok(proposal);
    }
    if proposal.state != "pending" {
        return Err(AcceptError::NotWaiting(format!(
            "that proposal is {}, not waiting",
            proposal.state
        )));
    }
    if !claim(pool, id).await? {
        return Err(AcceptError::NotWaiting(
            "that proposal was just answered".to_owned(),
        ));
    }
    // The journal and the audit log name a run: the proposing run, or the proposal itself when there is none.
    let actor = proposal.run_id.unwrap_or(proposal.id).to_string();
    let made = match proposal.kind.as_str() {
        GLOSSARY_TERM => define(dispatch, actor, &proposal).await,
        _ => replace(pool, dispatch, actor, &proposal).await,
    };
    match made {
        Ok(made) => applied(pool, id, made.journal, made.revision, made.note).await?,
        Err(Refused::Tool(error)) if error.class == ToolErrorClass::InvalidInput => {
            went_stale(pool, id, &error.message).await?;
            return Err(AcceptError::Stale(error.message));
        }
        Err(Refused::Tool(error)) => {
            release(pool, id).await?;
            return Err(AcceptError::Failed(error.message));
        }
        Err(Refused::Storage(error)) => return Err(AcceptError::Storage(error)),
    }
    get(pool, id).await?.ok_or(AcceptError::NotFound)
}
