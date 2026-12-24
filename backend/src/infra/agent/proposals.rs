//! Stored proposals (docs/AGENT-PLAN.md §7, §21): a change the assistant asks the owner to make, kept until they answer.
//!
//! A chat run asks with an Allow card and waits for the answer in its own log. A routine that runs in the background, or an
//! outside client such as Claude Desktop, cannot wait, so it leaves a proposal here and goes on. The owner answers from the
//! inbox; accepting makes the same save the chat's card makes and records the revision it created.

use agent_core::{RunId, ToolErrorClass};
use agent_ports::ToolError;
use agent_ports::stores::{
    self, NewProposal, ProposalFilter, ProposalId, ProposalState, ProposalStore, StoreFailed,
};
use serde::Serialize;
use serde_json::{Value, json};
use sqlx::PgPool;
use time::OffsetDateTime;
use uuid::Uuid;

use super::admin_pack::AdminDispatch;
use super::docs_pack::{self, Applied};
use super::glossary_pack;
use super::journal;
use super::stores::Stores;
use crate::cpu;
use crate::domain::term_harvest::TermSuggestion;
use crate::error::AppError;

/// The most proposals waiting at once unless the owner set another number, so a routine that loops cannot bury the inbox.
pub const MAX_PENDING: u32 = 50;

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

/// One proposal, as the inbox reads it.
#[derive(Debug, Clone, Serialize)]
pub struct Proposal {
    pub id: Uuid,
    pub run_id: Option<Uuid>,
    pub source: String,
    pub kind: String,
    pub slug: String,
    pub payload: Value,
    pub base_revision_id: Option<Uuid>,
    pub state: ProposalState,
    pub reason: Option<String>,
    pub journal_id: Option<Uuid>,
    pub applied_revision_id: Option<Uuid>,
    #[serde(with = "time::serde::rfc3339")]
    pub created_at: OffsetDateTime,
    #[serde(with = "time::serde::rfc3339::option")]
    pub decided_at: Option<OffsetDateTime>,
}

impl From<stores::Proposal> for Proposal {
    fn from(stored: stores::Proposal) -> Self {
        let stores::Proposal {
            id,
            asked,
            state,
            made,
            created_at_ms,
            decided_at_ms,
        } = stored;
        Self {
            id: id.0,
            run_id: asked.run.map(|run| run.0),
            source: asked.source,
            kind: asked.kind,
            slug: asked.target,
            payload: asked.payload,
            base_revision_id: asked.base_version,
            state,
            reason: made.note,
            journal_id: made.record,
            applied_revision_id: made.version,
            created_at: at(created_at_ms),
            decided_at: decided_at_ms.map(at),
        }
    }
}

fn at(ms: u64) -> OffsetDateTime {
    OffsetDateTime::UNIX_EPOCH + std::time::Duration::from_millis(ms)
}

/// The kind of a proposal to replace one passage.
const REPLACE_TEXT: &str = "replace_text";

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
    stores: &Stores,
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
        Ok(docs_pack::Plan::Save(_)) => {}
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
    Ok(submit_replace_text(pool, stores, run, source, proposal).await?)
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
/// validation error when as many as the owner lets wait already do.
pub async fn submit_replace_text(
    pool: &PgPool,
    stores: &Stores,
    run: Option<Uuid>,
    source: Source,
    proposal: &ReplaceText<'_>,
) -> Result<Proposal, AppError> {
    let same_target = ProposalFilter {
        kind: Some(REPLACE_TEXT.to_owned()),
        target: Some(proposal.slug.to_owned()),
        ..ProposalFilter::pending()
    };
    let waiting = stores.proposals.list(&same_target).await?;
    if let Some(same) = waiting.into_iter().find(|waiting| {
        let payload = &waiting.asked.payload;
        payload["quote"] == proposal.quote && payload["replacement"] == proposal.replacement
    }) {
        return Ok(same.into());
    }
    let settings = super::inbox_settings::load(pool).await;
    if let Some(reason) = settings.refusal(source) {
        return Err(AppError::Validation(reason.to_owned()));
    }
    let written_against: Option<Uuid> = sqlx::query_scalar(
        "select r.id from document_revisions r join documents d on d.id = r.document_id \
         where d.slug = $1 order by r.created_at desc limit 1",
    )
    .bind(proposal.slug)
    .fetch_optional(pool)
    .await?;
    let kept = stores
        .proposals
        .leave(
            NewProposal {
                run: run.map(RunId),
                source: source.as_str().to_owned(),
                kind: REPLACE_TEXT.to_owned(),
                target: proposal.slug.to_owned(),
                payload: json!({
                    "quote": proposal.quote,
                    "replacement": proposal.replacement,
                    "why": proposal.why,
                }),
                base_version: written_against,
            },
            Some(settings.cap),
        )
        .await?;
    kept.map(Proposal::from).ok_or_else(|| {
        AppError::Validation(format!(
            "{} proposals are already waiting; the owner needs to answer some first",
            settings.cap
        ))
    })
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
    stores: &Stores,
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
    stores
        .proposals
        .leave(
            NewProposal {
                run: None,
                source: Source::Publishing.as_str().to_owned(),
                kind: GLOSSARY_TERM.to_owned(),
                target: proposal.slug.to_owned(),
                payload,
                base_version: None,
            },
            None,
        )
        .await?;
    Ok(())
}

/// The proposals waiting for an answer, newest first.
pub async fn pending(proposals: &dyn ProposalStore) -> Result<Vec<Proposal>, AppError> {
    let waiting = proposals.list(&ProposalFilter::pending()).await?;
    Ok(waiting.into_iter().map(Proposal::from).collect())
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

impl From<StoreFailed> for AcceptError {
    fn from(error: StoreFailed) -> Self {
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
) -> Result<stores::Made, Refused> {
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
            stores::Made {
                record: entry,
                version: revision,
                note: None,
            }
        }
        Applied::Pending(entry) => stores::Made {
            record: entry,
            note: Some("in the post's pending changes, for you to publish".to_owned()),
            ..stores::Made::default()
        },
        Applied::AlreadyDone => stores::Made {
            note: Some("the document already had it".to_owned()),
            ..stores::Made::default()
        },
    })
}

async fn define(
    dispatch: &dyn AdminDispatch,
    actor: String,
    proposal: &Proposal,
) -> Result<stores::Made, Refused> {
    let (term, definition) = (text_of(proposal, "term"), text_of(proposal, "definition"));
    let made = match proposal.payload.get("replaces").and_then(Value::as_str) {
        Some(known) => {
            let args = json!({ "term": known, "definition": definition });
            glossary_pack::change_term(dispatch, actor, &args).await
        }
        None => glossary_pack::add_term(dispatch, actor, &term, &definition).await,
    };
    let (_, journal) = made.map_err(Refused::Tool)?;
    Ok(stores::Made {
        record: Some(journal),
        ..stores::Made::default()
    })
}

/// Makes the change `id` asks for, as the owner on behalf of the assistant. One press wins. Accepting what was accepted (the
/// first reply was lost) says what that press made and changes nothing; a press while the first is still at work, or on a
/// proposal answered another way, is [`AcceptError::NotWaiting`].
pub async fn accept(
    pool: &PgPool,
    stores: &Stores,
    dispatch: &dyn AdminDispatch,
    id: Uuid,
) -> Result<Proposal, AcceptError> {
    let store = &stores.proposals;
    let id = ProposalId(id);
    let stored = store.get(id).await?.ok_or(AcceptError::NotFound)?;
    if stored.is_made() {
        return Ok(stored.into());
    }
    if stored.state != ProposalState::Pending {
        return Err(AcceptError::NotWaiting(format!(
            "that proposal is {}, not waiting",
            stored.state.as_str()
        )));
    }
    if !store.claim(id).await? {
        return Err(AcceptError::NotWaiting(
            "that proposal was just answered".to_owned(),
        ));
    }
    let proposal = Proposal::from(stored);
    // The journal and the audit log name a run: the proposing run, or the proposal itself when there is none.
    let actor = proposal.run_id.unwrap_or(proposal.id).to_string();
    let made = match proposal.kind.as_str() {
        GLOSSARY_TERM => define(dispatch, actor, &proposal).await,
        _ => replace(pool, dispatch, actor, &proposal).await,
    };
    match made {
        Ok(made) => store.made(id, made).await?,
        Err(Refused::Tool(error)) if error.class == ToolErrorClass::InvalidInput => {
            store.went_stale(id, &error.message).await?;
            return Err(AcceptError::Stale(error.message));
        }
        Err(Refused::Tool(error)) => {
            store.release(id).await?;
            return Err(AcceptError::Failed(error.message));
        }
        Err(Refused::Storage(error)) => return Err(AcceptError::Storage(error)),
    }
    let accepted = store.get(id).await?.ok_or(AcceptError::NotFound)?;
    Ok(accepted.into())
}
