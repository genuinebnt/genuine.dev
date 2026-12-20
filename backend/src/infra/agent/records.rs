//! What the assistant's tools for plain records (ideas, glossary terms, redirects) share (docs/AGENT-PLAN.md §56, §60): how a
//! record is found, created, changed and removed through the admin routes, how a change is written to the journal, and how it
//! is taken back. A tool only says how its own record is addressed; the safety rule is here once: a record that is no longer
//! exactly as the change left it is left alone.

use agent_ports::{BoxFuture, ToolContext, ToolError};
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::failed;
use super::journal;
use super::undo::Reversal;

/// A request to an admin route.
pub struct Request {
    pub verb: WriteVerb,
    pub uri: String,
    pub body: Option<Value>,
}

/// One kind of record, as the admin routes address it. `fields` are what the owner can change, as the journal keeps them.
pub trait Record: Send + Sync {
    /// The journal side the fields are kept under, and the kind shown in messages ("idea").
    fn kind(&self) -> &'static str;

    /// The record's fields now, or `None` when it is not there.
    fn fetch<'a>(
        &'a self,
        dispatch: &'a dyn AdminDispatch,
        key: &'a str,
    ) -> BoxFuture<'a, Result<Option<Value>, ToolError>>;

    fn create(&self, fields: &Value) -> Request;
    fn update(&self, key: &str, fields: &Value) -> Request;
    fn delete(&self, key: &str) -> Request;

    /// The key a record has after `answer` created it. `None` when a record keeps its key (a redirect's is its path).
    fn key_in(&self, answer: &Value) -> Option<String>;
}

/// Writes a change to the journal. A journal that cannot be written is logged, never turned into a failure the model
/// would retry: the change is already made.
pub async fn journaled(
    pool: &PgPool,
    context: &ToolContext,
    tool: &str,
    record: &dyn Record,
    key: &str,
    before: Value,
    after: Value,
) -> Option<Uuid> {
    let side = record.kind();
    match journal::record(
        pool,
        context.run.0,
        tool,
        (side, key),
        &json!({ side: before }),
        &json!({ side: after }),
    )
    .await
    {
        Ok(entry) => Some(entry),
        Err(error) => {
            tracing::error!(%error, kind = side, key, "an assistant change could not be journaled");
            None
        }
    }
}

/// Puts a record back the way a journal row says it was before the change: `after` becomes `before`. The record must still
/// be exactly as the change left it; one edited since is refused and left alone.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    record: &dyn Record,
    entry: &journal::Entry,
) -> Result<Reversal, ToolError> {
    let side = record.kind();
    let (Some(now), Some(then)) = (entry.after.get(side), entry.before.get(side)) else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    let current = record
        .fetch(dispatch, &entry.target_id)
        .await?
        .unwrap_or(Value::Null);
    if &current == then {
        return Ok(Reversal::Reversed { target: None });
    }
    if &current != now {
        return Ok(Reversal::Refused(format!(
            "the {side} was changed since, so it was left as it is. Nothing was changed"
        )));
    }
    let key = &entry.target_id;
    let request = match (now.is_null(), then.is_null()) {
        (_, true) => record.delete(key),
        (true, false) => record.create(then),
        (false, false) => record.update(key, then),
    };
    let (status, answer) = dispatch
        .write(request.verb, request.uri, request.body, run)
        .await
        .map_err(failed)?;
    if !(200..300).contains(&status) {
        return Ok(Reversal::Refused(format!(
            "the {side} could not be put back ({status}). Nothing was changed"
        )));
    }
    // Putting a removed record back can give it a new key; the chain continues on that one.
    let target = if now.is_null() {
        record.key_in(&answer)
    } else {
        None
    };
    Ok(Reversal::Reversed { target })
}
