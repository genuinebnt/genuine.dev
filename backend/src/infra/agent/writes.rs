//! What the assistant's write tools share when they call an admin route: one place that turns the route's answer into
//! either the answer or a message the model can act on.

use agent_ports::{ToolContext, ToolError};
use serde_json::Value;

use super::admin_pack::{AdminDispatch, fit};
use super::docs_pack::{failed, invalid};
use super::records::Request;
use super::undo::Reversal;

/// Sends `request` as the owner on behalf of this run. `what` finishes "… failed with status N" ("adding the note");
/// `missing` is said when the route finds nothing at that address.
pub(super) async fn send(
    dispatch: &dyn AdminDispatch,
    context: &ToolContext,
    request: Request,
    what: &str,
    missing: &str,
) -> Result<Value, ToolError> {
    send_as(dispatch, context.run.0.to_string(), request, what, missing).await
}

/// [`send`] for a change made outside a run, such as accepting a stored proposal: `actor` is what the audit log names.
pub(super) async fn send_as(
    dispatch: &dyn AdminDispatch,
    actor: String,
    request: Request,
    what: &str,
    missing: &str,
) -> Result<Value, ToolError> {
    let (status, answer) = dispatch
        .write(request.verb, request.uri, request.body, actor)
        .await
        .map_err(failed)?;
    match status {
        200..=299 => Ok(answer),
        404 => Err(invalid(missing)),
        400 | 409 | 422 => Err(invalid(format!("it was refused: {}", fit(answer, 300)))),
        _ => Err(failed(format!("{what} failed with status {status}"))),
    }
}

/// Writes a change to the journal. A journal that cannot be written is logged, never turned into a failure the model
/// would retry: the change is already made.
pub(super) async fn journal_change(
    pool: &sqlx::PgPool,
    context: &ToolContext,
    tool: &str,
    target: (&str, &str),
    before: &Value,
    after: &Value,
) -> Option<uuid::Uuid> {
    match super::journal::record(pool, context.run.0, tool, target, before, after).await {
        Ok(entry) => Some(entry),
        Err(error) => {
            tracing::error!(%error, tool, "an assistant change could not be journaled");
            None
        }
    }
}

/// Refuses another preference change (a setting, the dictionary, a saved view, a scheduled time, a notification state) once the assistant has made as many in the last day as the owner allows
/// (Settings → AI). Said before the Allow card is shown, so the owner is never asked about a change that will not be made.
pub(super) async fn within_daily_limit(pool: &sqlx::PgPool) -> Result<(), ToolError> {
    let limit = crate::infra::ai_usage::load_features(pool)
        .await
        .setting_changes_per_day;
    let since = time::OffsetDateTime::now_utc() - time::Duration::days(1);
    let made = super::journal::preference_changes_since(pool, since)
        .await
        .map_err(|error| failed(format!("the day's count could not be read: {error}")))?;
    if made >= i64::from(limit) {
        return Err(invalid(format!(
            "the assistant has already made {made} preference changes in the last day, which is the limit in Settings > AI. Tell the owner and try again later"
        )));
    }
    Ok(())
}

/// The sentence a preference tool ends its description with: whether the owner's Allow card stands in front of it.
pub fn asks_words(without_card: bool) -> &'static str {
    if without_card {
        "It is applied at once and the owner can Undo it, unless this run has read text strangers wrote; then the owner must allow it first."
    } else {
        "The owner sees it and must allow it."
    }
}

/// What a route is told so that its own transaction writes the journal row beside the change: this change was `tool`'s, to
/// `target`, going from `before` to `after`, and its row is to have `id` (so the tool can name it without waiting for an answer).
pub(super) fn made_note(
    id: uuid::Uuid,
    tool: &str,
    target: (&str, &str),
    before: &Value,
    after: &Value,
) -> Value {
    serde_json::json!({ "made": {
        "id": id,
        "tool": tool,
        "target_kind": target.0,
        "target_id": target.1,
        "before": before,
        "after": after,
    } })
}

/// `request` with `note` in its body under `journal`, for a route that takes a journal note (`api::journal_note`). The key is
/// not `note` because records have a `note` of their own (an idea's, a change note's).
pub(super) fn with_note(mut request: Request, note: Value) -> Request {
    match &mut request.body {
        Some(Value::Object(fields)) => {
            fields.insert("journal".to_owned(), note);
        }
        // A `DELETE` has no body of its own; the note is all it carries.
        None => request.body = Some(serde_json::json!({ "journal": note })),
        // A list has no room for a note, so it travels wrapped (`api::topics::TopicsIn`).
        Some(Value::Array(items)) => {
            let items = std::mem::take(items);
            request.body = Some(serde_json::json!({ "items": items, "journal": note }));
        }
        Some(_) => {}
    }
    request
}

/// Puts a journaled change back by sending the route the request that undoes it, with a note that makes the route take the
/// change back and write its inverse row in the same transaction (about `target` when putting it back gave the thing a new
/// address). `failure` finishes "… could not be put back (N)".
pub(super) async fn take_back(
    dispatch: &dyn AdminDispatch,
    entry: &super::journal::Entry,
    key: Option<&str>,
    target: Option<&str>,
    request: Request,
    failure: &str,
) -> Result<Reversal, ToolError> {
    let (status, _) = send_back(dispatch, entry, key, target, request).await?;
    Ok(if (200..300).contains(&status) {
        Reversal::Noted
    } else {
        Reversal::Refused(format!("{failure} ({status}). Nothing was changed"))
    })
}

/// The route's own answer to what [`take_back`] sends, for a caller that tells its refusals apart.
pub(super) async fn send_back(
    dispatch: &dyn AdminDispatch,
    entry: &super::journal::Entry,
    key: Option<&str>,
    target: Option<&str>,
    request: Request,
) -> Result<(u16, Value), ToolError> {
    let request = with_note(
        request,
        serde_json::json!({ "undo": { "entry": entry.id, "key": key, "target": target } }),
    );
    // The audit actor column is short: the run id alone fits, and the journal route's own audit row says it was an undo.
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    dispatch
        .write(request.verb, request.uri, request.body, run)
        .await
        .map_err(failed)
}
