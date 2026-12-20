//! What the assistant's write tools share when they call an admin route: one place that turns the route's answer into
//! either the answer or a message the model can act on.

use agent_ports::{ToolContext, ToolError};
use serde_json::Value;

use super::admin_pack::{AdminDispatch, fit};
use super::docs_pack::{failed, invalid};
use super::records::Request;

/// Sends `request` as the owner on behalf of this run. `what` finishes "… failed with status N" ("adding the note");
/// `missing` is said when the route finds nothing at that address.
pub(super) async fn send(
    dispatch: &dyn AdminDispatch,
    context: &ToolContext,
    request: Request,
    what: &str,
    missing: &str,
) -> Result<Value, ToolError> {
    let (status, answer) = dispatch
        .write(
            request.verb,
            request.uri,
            request.body,
            context.run.0.to_string(),
        )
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
