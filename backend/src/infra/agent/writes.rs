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
