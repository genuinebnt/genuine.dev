//! Removing a record (docs/AGENT-PLAN.md §60 batch 2, tier T3): `ideas.delete`, `glossary.delete`, `redirects.delete` and
//! `series.delete`. Each finds the record the way its update tool does, shows the owner what goes on the Allow card, deletes
//! it through the app's own route and journals the whole record, so Undo makes it again (the shared record rule: only while
//! nothing else holds its place). A series that still has parts is not removed: that would turn the parts into single posts.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use super::admin_ops::safe_segment;
use super::admin_pack::AdminDispatch;
use super::docs_pack::invalid;
use super::glossary_pack::{self, Terms};
use super::ideas_pack::Ideas;
use super::records::{self, Record};
use super::redirects_pack::{self, Redirects};
use super::series_pack::SeriesRecord;
use super::writes::{send, with_note};

pub const IDEAS: &str = "ideas.delete";
pub const GLOSSARY: &str = "glossary.delete";
pub const REDIRECTS: &str = "redirects.delete";
pub const SERIES: &str = "series.delete";

const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

#[derive(Clone, Copy)]
enum Kind {
    Idea,
    Term,
    Redirect,
    Series,
}

impl Kind {
    fn tool(self) -> &'static str {
        match self {
            Kind::Idea => IDEAS,
            Kind::Term => GLOSSARY,
            Kind::Redirect => REDIRECTS,
            Kind::Series => SERIES,
        }
    }

    fn record(self) -> &'static dyn Record {
        match self {
            Kind::Idea => &Ideas,
            Kind::Term => &Terms,
            Kind::Redirect => &Redirects,
            Kind::Series => &SeriesRecord,
        }
    }

    /// Whether the record's delete route writes the journal row itself (in its own transaction); the rest are journaled after.
    fn journaled_by_route(self) -> bool {
        !matches!(self, Kind::Series)
    }

    /// The argument that names the record, and what to say it is.
    fn argument(self) -> (&'static str, &'static str) {
        match self {
            Kind::Idea => ("id", "The idea's id, from admin.read ideas.list"),
            Kind::Term => (
                "term",
                "The term, spelled as in the glossary (case is ignored)",
            ),
            Kind::Redirect => (
                "from",
                "The old path the redirect starts from, e.g. /old-post",
            ),
            Kind::Series => ("slug", "The series' slug"),
        }
    }

    fn description(self) -> &'static str {
        match self {
            Kind::Idea => "Proposes deleting an idea from the calendar's ideas lane.",
            Kind::Term => "Proposes deleting a term from the glossary.",
            Kind::Redirect => {
                "Proposes removing a redirect you added by hand, so its old address stops working. A redirect the app made for a rename is not removed here."
            }
            Kind::Series => {
                "Proposes deleting a series that has no parts left. A series with parts is not removed."
            }
        }
    }
}

/// The key the record has and what it holds, or why there is nothing to remove.
async fn locate(
    kind: Kind,
    dispatch: &dyn AdminDispatch,
    args: &Value,
) -> Result<(String, Value), ToolError> {
    let (name, _) = kind.argument();
    let given = args
        .get(name)
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|given| !given.is_empty())
        .ok_or_else(|| invalid(format!("`{name}` is missing")))?;
    let (key, fields) = match kind {
        Kind::Term => glossary_pack::list(dispatch)
            .await?
            .into_iter()
            .find(|(_, fields)| glossary_pack::matches(fields, given))
            .ok_or_else(|| invalid(format!("`{given}` is not in the glossary")))?,
        Kind::Redirect => {
            let Some((fields, rule_kind)) = redirects_pack::rule_for(dispatch, given).await? else {
                return Err(invalid(format!("there is no redirect from `{given}`")));
            };
            if rule_kind == "rename" {
                return Err(invalid(format!(
                    "`{given}` is an automatic redirect from a rename; remove it in Settings"
                )));
            }
            (given.to_owned(), fields)
        }
        Kind::Idea | Kind::Series => {
            if !safe_segment(given) {
                return Err(invalid(format!("`{name}` is not an address")));
            }
            let fields = kind
                .record()
                .fetch(dispatch, given)
                .await?
                .ok_or_else(|| invalid(format!("there is nothing at `{given}`")))?;
            (given.to_owned(), fields)
        }
    };
    if let Some(reason) = kind.record().removal_blocked(dispatch, &key).await? {
        return Err(invalid(reason));
    }
    Ok((key, fields))
}

struct Remove {
    kind: Kind,
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

impl Tool for Remove {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move { locate(self.kind, &*self.dispatch, args).await.map(|_| ()) })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let (key, fields) = locate(self.kind, &*self.dispatch, &args).await?;
            let record = self.kind.record();
            let tool = self.kind.tool();
            let request = record.delete(&key);
            let entry = if self.kind.journaled_by_route() {
                let entry = Uuid::now_v7();
                let note = records::made_note_for(record, entry, tool, &key, &fields, &Value::Null);
                send(
                    &*self.dispatch,
                    &context,
                    with_note(request, note),
                    "removing it",
                    "it is already gone",
                )
                .await?;
                Some(entry)
            } else {
                send(
                    &*self.dispatch,
                    &context,
                    request,
                    "removing it",
                    "it is already gone",
                )
                .await?;
                records::journaled(
                    &self.pool,
                    &context,
                    tool,
                    record,
                    &key,
                    fields,
                    Value::Null,
                )
                .await
            };
            Ok(ToolOutput::content(
                json!({ "deleted": true, "key": key, "journal": entry }),
            ))
        })
    }
}

/// The pack's tools, ready to register at tier T3.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    [Kind::Idea, Kind::Term, Kind::Redirect, Kind::Series]
        .into_iter()
        .map(|kind| {
            let (argument, meaning) = kind.argument();
            let tool: Arc<dyn Tool> = Arc::new(Remove {
                kind,
                descriptor: ToolDescriptor {
                    name: ToolName::new(kind.tool())?,
                    description: format!(
                        "{} The owner sees what goes and must allow it; Undo puts it back.",
                        kind.description()
                    ),
                    input_schema: json!({
                        "type": "object",
                        "properties": { argument: { "type": "string", "description": meaning } },
                        "required": [argument]
                    }),
                    effect: EffectClass::Propose,
                    site: Site::Server,
                    timeout_ms: TIMEOUT_MS,
                    output_cap_bytes: OUTPUT_CAP_BYTES,
                    idempotency: Idempotency::Keyed,
                    requires_owner: true,
                    owner_when_tainted: false,
                },
                dispatch: dispatch.clone(),
                pool: pool.clone(),
            });
            Ok(tool)
        })
        .collect()
}
