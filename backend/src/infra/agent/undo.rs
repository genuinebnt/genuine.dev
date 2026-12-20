//! Taking an assistant change back (docs/AGENT-PLAN.md §56). Each tool knows how to reverse its own journal rows; this is the
//! part they share: a row is claimed once, the tool puts things back, and the inverse is written down so Redo is an undo
//! of the undo.

use sqlx::PgPool;

use agent_core::ToolErrorClass;
use agent_ports::ToolError;

use super::admin_pack::AdminDispatch;
use super::journal::{self, Entry};
use super::{
    calendar_pack, docs_pack, drafts_pack, glossary_pack, grammar_pack, ideas_pack, lifecycle_pack,
    media_pack, moderation_pack, notes_pack, notifications_pack, operations_pack, redirects_pack,
    removals_pack, reply_pack, resolve_pack, reviews_pack, sample_pack, series_pack, settings_pack,
    social_pack, tags_pack, views_pack,
};

/// How taking a change back ended.
#[derive(Debug)]
pub enum Undo {
    /// The change is taken back; this is the row that records it, which Redo takes back again.
    Done(Box<Entry>),
    /// Somebody already took this change back.
    AlreadyUndone,
    /// Nothing was touched, and why.
    Refused(String),
}

/// What a tool's own reversal found.
#[derive(Debug)]
pub enum Reversal {
    /// The thing is as it was. `target` is its new address when putting it back gave it a new one.
    Reversed {
        target: Option<String>,
    },
    Refused(String),
}

pub async fn undo(
    dispatch: &dyn AdminDispatch,
    pool: &PgPool,
    entry: &Entry,
) -> Result<Undo, ToolError> {
    if entry.state != "applied" {
        return Ok(Undo::AlreadyUndone);
    }
    let keep = crate::infra::ai_usage::load_features(pool)
        .await
        .journal_keep_days;
    if journal::is_compacted(entry) || journal::is_expired(entry, keep) {
        return Ok(Undo::Refused(format!(
            "This change is more than {keep} days old, so it can't be undone any more. Nothing was changed"
        )));
    }
    let reversal = match entry.tool.as_str() {
        docs_pack::TOOL_NAME => docs_pack::reverse(dispatch, entry).await?,
        ideas_pack::ADD | ideas_pack::UPDATE => ideas_pack::reverse(dispatch, entry).await?,
        glossary_pack::ADD | glossary_pack::UPDATE => {
            glossary_pack::reverse(dispatch, entry).await?
        }
        redirects_pack::SET => redirects_pack::reverse(dispatch, entry).await?,
        series_pack::CREATE | series_pack::UPDATE | series_pack::SET_PARTS => {
            series_pack::reverse(dispatch, entry).await?
        }
        drafts_pack::DUPLICATE | drafts_pack::MAKE_DRAFT | drafts_pack::FROM_TEMPLATE => {
            drafts_pack::reverse(dispatch, entry).await?
        }
        notes_pack::ADD => notes_pack::reverse(dispatch, entry).await?,
        social_pack::SET => social_pack::reverse(dispatch, entry).await?,
        reviews_pack::CREATE_LINK => reviews_pack::reverse(dispatch, entry).await?,
        tags_pack::MERGE | tags_pack::REMOVE => tags_pack::reverse(dispatch, entry).await?,
        lifecycle_pack::SET_STATUS | calendar_pack::MOVE => {
            lifecycle_pack::reverse_status(dispatch, entry).await?
        }
        reply_pack::REPLY => reply_pack::reverse(dispatch, entry).await?,
        notifications_pack::MARK_READ => notifications_pack::reverse(dispatch, entry).await?,
        lifecycle_pack::DELETE => lifecycle_pack::reverse_delete(dispatch, entry).await?,
        removals_pack::IDEAS => ideas_pack::reverse(dispatch, entry).await?,
        removals_pack::GLOSSARY => glossary_pack::reverse(dispatch, entry).await?,
        removals_pack::REDIRECTS => redirects_pack::reverse(dispatch, entry).await?,
        removals_pack::SERIES => series_pack::reverse(dispatch, entry).await?,
        resolve_pack::RESOLVE => resolve_pack::reverse(dispatch, entry).await?,
        sample_pack::SET_SHOWN => sample_pack::reverse(dispatch, entry).await?,
        views_pack::SAVE => views_pack::reverse(dispatch, entry).await?,
        media_pack::DELETE => media_pack::reverse(dispatch, entry).await?,
        tool if moderation_pack::owns(tool) => moderation_pack::reverse(dispatch, entry).await?,
        tool if operations_pack::owns(tool) => operations_pack::reverse(tool),
        tool if grammar_pack::owns(tool) => grammar_pack::reverse(dispatch, entry).await?,
        tool if settings_pack::owns(tool) => settings_pack::reverse(dispatch, entry).await?,
        other => Reversal::Refused(format!("`{other}` changes cannot be taken back yet")),
    };
    let target = match reversal {
        Reversal::Reversed { target } => target,
        Reversal::Refused(reason) => return Ok(Undo::Refused(reason)),
    };
    match journal::mark_undone(pool, entry, target.as_deref()).await {
        Ok(Some(inverse)) => Ok(Undo::Done(Box::new(inverse))),
        Ok(None) => Ok(Undo::AlreadyUndone),
        Err(error) => Err(ToolError {
            class: ToolErrorClass::Failed,
            message: format!("the change was taken back but could not be written down: {error}"),
        }),
    }
}
