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

    /// The request that puts a removed record back under its old `key`. Records whose key is part of their fields (a
    /// redirect's path) need nothing more than `create`.
    fn restore(&self, _key: &str, fields: &Value) -> Request {
        self.create(fields)
    }

    fn update(&self, key: &str, fields: &Value) -> Request;
    fn delete(&self, key: &str) -> Request;

    /// The key a record has after `answer` created it. `None` when a record keeps its key (a redirect's is its path, and a
    /// record whose routes take a journal note is created under a key the caller chose).
    fn key_in(&self, _answer: &Value) -> Option<String> {
        None
    }

    /// The key a record has once it holds `fields`, for a record whose key follows one of them (a series' address follows its
    /// name). `None` when the key never moves.
    fn key_for(&self, _fields: &Value) -> Option<String> {
        None
    }

    /// Why the record may not be removed right now (a series that has parts), or `None` when it may.
    fn removal_blocked<'a>(
        &'a self,
        _dispatch: &'a dyn AdminDispatch,
        _key: &'a str,
    ) -> BoxFuture<'a, Result<Option<String>, ToolError>> {
        Box::pin(async { Ok(None) })
    }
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

/// The journal note a change to a record carries to its route (`writes::made_note` with the record's kind as the side): the
/// route writes the row, with `entry` as its id, in the same transaction as the change.
pub fn made_note_for(
    record: &dyn Record,
    entry: Uuid,
    tool: &str,
    key: &str,
    before: &Value,
    after: &Value,
) -> Value {
    let side = record.kind();
    super::writes::made_note(
        entry,
        tool,
        (side, key),
        &json!({ side: before }),
        &json!({ side: after }),
    )
}

/// What putting a record back needs sent, or why nothing is.
enum Plan {
    Done(Reversal),
    Send {
        request: Request,
        side: &'static str,
        /// The record's address once it is back, when that is not where the change was made.
        target: Option<String>,
    },
}

/// Works out the request that puts a record back the way a journal row says it was before the change: `after` becomes
/// `before`. The record must still be exactly as the change left it; one edited since is refused and left alone.
async fn plan_reversal(
    dispatch: &dyn AdminDispatch,
    record: &dyn Record,
    entry: &journal::Entry,
    restore: impl Fn(&dyn Record, &str, &Value) -> Request,
) -> Result<Plan, ToolError> {
    let side = record.kind();
    let (Some(now), Some(then)) = (entry.after.get(side), entry.before.get(side)) else {
        return Ok(Plan::Done(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        )));
    };
    let current = record
        .fetch(dispatch, &entry.target_id)
        .await?
        .unwrap_or(Value::Null);
    if &current == then {
        return Ok(Plan::Done(Reversal::Reversed { target: None }));
    }
    if &current != now {
        return Ok(Plan::Done(Reversal::Refused(format!(
            "the {side} was changed since, so it was left as it is. Nothing was changed"
        ))));
    }
    let key = &entry.target_id;
    if then.is_null()
        && let Some(reason) = record.removal_blocked(dispatch, key).await?
    {
        return Ok(Plan::Done(Reversal::Refused(format!(
            "{reason}. Nothing was changed"
        ))));
    }
    let request = match (now.is_null(), then.is_null()) {
        (_, true) => record.delete(key),
        (true, false) => restore(record, key, then),
        (false, false) => record.update(key, then),
    };
    // A change to a field the key follows moves the record; the chain continues on its new key.
    let target = if now.is_null() || then.is_null() {
        None
    } else {
        record
            .key_for(then)
            .filter(|moved| *moved != entry.target_id)
    };
    Ok(Plan::Send {
        request,
        side,
        target,
    })
}

/// Puts a record back the way a journal row says it was before the change, for a record whose routes do not take a journal
/// note: the caller writes the inverse row afterwards.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    record: &dyn Record,
    entry: &journal::Entry,
) -> Result<Reversal, ToolError> {
    let (request, side) = match plan_reversal(dispatch, record, entry, |record, _, then| {
        record.create(then)
    })
    .await?
    {
        Plan::Done(reversal) => return Ok(reversal),
        Plan::Send { request, side, .. } => (request, side),
    };
    let was_removed = entry.after.get(side).is_some_and(Value::is_null);
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    let (status, answer) = dispatch
        .write(request.verb, request.uri, request.body, run)
        .await
        .map_err(failed)?;
    if !(200..300).contains(&status) {
        return Ok(Reversal::Refused(format!(
            "the {side} could not be put back ({status}). Nothing was changed"
        )));
    }
    // Putting a removed record back can give it a new key, and so can a change to a field the key follows; the chain
    // continues on that one.
    let target = if was_removed {
        record.key_in(&answer)
    } else {
        let then = entry.before.get(side).filter(|then| !then.is_null());
        then.and_then(|then| record.key_for(then))
            .filter(|moved| *moved != entry.target_id)
    };
    Ok(Reversal::Reversed { target })
}

/// `reverse` for a record whose routes take a journal note: the route puts the record back and writes the inverse row in the
/// same transaction, so the two cannot disagree. A record put back keeps its key (a removed one is restored under it).
pub async fn reverse_noted(
    dispatch: &dyn AdminDispatch,
    record: &dyn Record,
    entry: &journal::Entry,
    key: Option<&str>,
) -> Result<Reversal, ToolError> {
    match plan_reversal(dispatch, record, entry, |record, key, then| {
        record.restore(key, then)
    })
    .await?
    {
        Plan::Done(reversal) => Ok(reversal),
        Plan::Send {
            request,
            side,
            target,
        } => {
            super::writes::take_back(
                dispatch,
                entry,
                key,
                target.as_deref(),
                request,
                &format!("the {side} could not be put back"),
            )
            .await
        }
    }
}
