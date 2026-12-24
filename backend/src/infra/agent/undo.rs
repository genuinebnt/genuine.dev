//! Taking an assistant change back (docs/AGENT-PLAN.md §56). Each tool knows how to reverse its own journal rows; this is the
//! part they share: a row is claimed once, the tool puts things back, and the inverse is written down so Redo is an undo
//! of the undo.

use sqlx::PgPool;

use agent_core::ToolErrorClass;
use agent_ports::ToolError;

use super::admin_pack::AdminDispatch;
use super::journal::{self, Entry};
use super::stores::Stores;
use super::{
    calendar_pack, docs_pack, drafts_pack, glossary_pack, grammar_pack, ideas_pack, lifecycle_pack,
    media_pack, memory_pack, metadata_pack, moderation_pack, notes_pack, notifications_pack,
    operations_pack, redirects_pack, removals_pack, reply_pack, resolve_pack, reviews_pack,
    sample_pack, series_pack, servers_pack, settings_pack, social_pack, tags_pack, views_pack,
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
    /// Put back, and the reversal wrote the inverse row itself in the same transaction as what it put back.
    Noted,
}

/// The row an earlier press with this key produced, as the answer to this one; `None` when the key is new.
async fn replay(pool: &PgPool, entry: &Entry, key: &str) -> Result<Option<Undo>, ToolError> {
    let earlier = journal::by_undo_key(pool, key)
        .await
        .map_err(|error| ToolError {
            class: ToolErrorClass::Failed,
            message: format!("the earlier undo could not be looked up: {error}"),
        })?;
    Ok(earlier.map(|made| {
        if made.parent_id == Some(entry.id) {
            Undo::Done(Box::new(made))
        } else {
            Undo::Refused(
                "that idempotency key was used for another change. Nothing was changed".to_owned(),
            )
        }
    }))
}

/// A refusal, unless the entry was taken back in the meantime (another press got there first): then the answer is that press's.
async fn refused(
    pool: &PgPool,
    entry: &Entry,
    key: Option<&str>,
    reason: String,
) -> Result<Undo, ToolError> {
    let now = journal::get(pool, entry.id).await.map_err(lookup_failed)?;
    if now.is_some_and(|now| now.state != "applied") {
        return match key {
            Some(key) => Ok(replay(pool, entry, key)
                .await?
                .unwrap_or(Undo::AlreadyUndone)),
            None => Ok(Undo::AlreadyUndone),
        };
    }
    Ok(Undo::Refused(reason))
}

/// The inverse a reversal wrote with its own change.
async fn noted(pool: &PgPool, entry: &Entry, key: Option<&str>) -> Result<Undo, ToolError> {
    let inverse = match key {
        Some(key) => journal::by_undo_key(pool, key).await,
        None => journal::inverse_of(pool, entry.id).await,
    }
    .map_err(lookup_failed)?;
    match inverse {
        Some(made) => Ok(Undo::Done(Box::new(made))),
        None => Err(ToolError {
            class: ToolErrorClass::Failed,
            message: "the change was taken back but its row could not be found".to_owned(),
        }),
    }
}

fn lookup_failed(error: sqlx::Error) -> ToolError {
    ToolError {
        class: ToolErrorClass::Failed,
        message: format!("the journal could not be read: {error}"),
    }
}

/// Takes `entry` back. `key` is the caller's idempotency key for this press: asked again with the same key the answer is the
/// row the first press produced, whether the first answer was lost or the second request raced it, and the tool's reversal is
/// not run a second time. A key that belongs to another change is refused.
pub async fn undo(
    dispatch: &dyn AdminDispatch,
    pool: &PgPool,
    stores: &Stores,
    entry: &Entry,
    key: Option<&str>,
) -> Result<Undo, ToolError> {
    if let Some(key) = key
        && let Some(made) = replay(pool, entry, key).await?
    {
        return Ok(made);
    }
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
        docs_pack::TOOL_NAME | docs_pack::APPEND_TOOL_NAME => {
            docs_pack::reverse(dispatch, entry, key).await?
        }
        ideas_pack::ADD | ideas_pack::UPDATE => ideas_pack::reverse(dispatch, entry, key).await?,
        glossary_pack::ADD | glossary_pack::UPDATE => {
            glossary_pack::reverse(dispatch, entry, key).await?
        }
        redirects_pack::SET => redirects_pack::reverse(dispatch, entry, key).await?,
        servers_pack::SUGGEST => servers_pack::reverse(dispatch, entry, key).await?,
        series_pack::CREATE | series_pack::UPDATE | series_pack::SET_PARTS => {
            series_pack::reverse(dispatch, entry, key).await?
        }
        drafts_pack::START_DRAFT
        | drafts_pack::DUPLICATE
        | drafts_pack::MAKE_DRAFT
        | drafts_pack::FROM_TEMPLATE
        | drafts_pack::SPLIT
        | drafts_pack::NEW_PART => drafts_pack::reverse(dispatch, entry, key).await?,
        notes_pack::ADD => notes_pack::reverse(dispatch, entry, key).await?,
        social_pack::SET => social_pack::reverse(dispatch, entry, key).await?,
        metadata_pack::SET => metadata_pack::reverse(dispatch, entry, key).await?,
        reviews_pack::CREATE_LINK => reviews_pack::reverse(dispatch, entry, key).await?,
        tags_pack::MERGE | tags_pack::REMOVE => tags_pack::reverse(dispatch, entry, key).await?,
        lifecycle_pack::SET_STATUS | calendar_pack::MOVE => {
            lifecycle_pack::reverse_status(dispatch, entry, key).await?
        }
        memory_pack::REMEMBER => memory_pack::reverse(stores, entry, key).await?,
        calendar_pack::SET_DUE => calendar_pack::reverse_due(dispatch, entry, key).await?,
        reply_pack::REPLY => reply_pack::reverse(dispatch, entry, key).await?,
        notifications_pack::MARK_READ => notifications_pack::reverse(dispatch, entry, key).await?,
        lifecycle_pack::DELETE => lifecycle_pack::reverse_delete(dispatch, entry, key).await?,
        removals_pack::IDEAS => ideas_pack::reverse(dispatch, entry, key).await?,
        removals_pack::GLOSSARY => glossary_pack::reverse(dispatch, entry, key).await?,
        removals_pack::REDIRECTS => redirects_pack::reverse(dispatch, entry, key).await?,
        removals_pack::SERIES => series_pack::reverse(dispatch, entry, key).await?,
        resolve_pack::RESOLVE => resolve_pack::reverse(dispatch, entry, key).await?,
        sample_pack::SET_SHOWN => sample_pack::reverse(dispatch, entry, key).await?,
        views_pack::SAVE => views_pack::reverse(dispatch, entry, key).await?,
        media_pack::DELETE | media_pack::ADD_ATTACHED => {
            media_pack::reverse(dispatch, entry, key).await?
        }
        tool if moderation_pack::owns(tool) => {
            moderation_pack::reverse(dispatch, entry, key).await?
        }
        tool if operations_pack::owns(tool) => operations_pack::reverse(tool),
        tool if grammar_pack::owns(tool) => grammar_pack::reverse(dispatch, entry, key).await?,
        tool if settings_pack::owns(tool) => settings_pack::reverse(dispatch, entry, key).await?,
        other => Reversal::Refused(format!("`{other}` changes cannot be taken back yet")),
    };
    let target = match reversal {
        Reversal::Reversed { target } => target,
        Reversal::Refused(reason) => return refused(pool, entry, key, reason).await,
        Reversal::Noted => return noted(pool, entry, key).await,
    };
    match journal::mark_undone(pool, entry, target.as_deref(), key).await {
        Ok(Some(inverse)) => Ok(Undo::Done(Box::new(inverse))),
        // Another request took the change back first; with the same key that request was this press.
        Ok(None) => match key {
            Some(key) => Ok(replay(pool, entry, key)
                .await?
                .unwrap_or(Undo::AlreadyUndone)),
            None => Ok(Undo::AlreadyUndone),
        },
        Err(error) => Err(ToolError {
            class: ToolErrorClass::Failed,
            message: format!("the change was taken back but could not be written down: {error}"),
        }),
    }
}
