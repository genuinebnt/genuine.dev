//! The Library's saved views (docs/AGENT-PLAN.md §60 batch 2, tier T2): `library.save_view` saves a named filter (status,
//! search text, sort) or replaces the one with that name. It goes through the route the Library's own "Save view" uses, needs
//! the owner's yes on the Allow card and is written to the journal: Undo takes a new view away again, or puts the replaced
//! one back. A view is told apart by its name, ignoring case, as the Library does.
//!
//! The Library lists the newest eight; this pack reads them all, so a view the list hides is still found by its name.
//! Undo of a replacement saves the old one again, which makes it the newest, as saving always does.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;

use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::{failed, invalid};
use super::journal;
use super::records::{self, Record, Request};
use super::undo::Reversal;
use super::writes::{send, within_daily_limit};

pub const SAVE: &str = "library.save_view";

const VIEWS: &str = "/api/admin/library/views";
const NAME_MAX_CHARS: usize = 24;
const QUERY_MAX_CHARS: usize = 200;
const STATUSES: [&str; 4] = ["all", "draft", "scheduled", "published"];
const SORTS: [&str; 4] = ["updated", "published", "views", "title"];
const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

/// The key a view is found by.
fn key_of(name: &str) -> String {
    name.trim().to_lowercase()
}

/// A saved view, keyed by its lowercase name.
pub struct SavedViews;

impl Record for SavedViews {
    fn kind(&self) -> &'static str {
        "view"
    }

    fn fetch<'a>(
        &'a self,
        dispatch: &'a dyn AdminDispatch,
        key: &'a str,
    ) -> BoxFuture<'a, Result<Option<Value>, ToolError>> {
        Box::pin(async move {
            let (status, answer) = dispatch
                .get(format!("{VIEWS}?all=true"))
                .await
                .map_err(failed)?;
            if !(200..300).contains(&status) {
                return Err(failed(format!(
                    "reading the saved views failed with status {status}"
                )));
            }
            Ok(answer
                .as_array()
                .into_iter()
                .flatten()
                .find(|view| key_of(view["name"].as_str().unwrap_or("")) == key)
                .cloned())
        })
    }

    fn create(&self, fields: &Value) -> Request {
        Request {
            verb: WriteVerb::Post,
            uri: VIEWS.to_owned(),
            body: Some(fields.clone()),
        }
    }

    /// Saving a name that exists replaces it, so a change is the same request as making one.
    fn update(&self, _key: &str, fields: &Value) -> Request {
        self.create(fields)
    }

    fn delete(&self, key: &str) -> Request {
        Request {
            verb: WriteVerb::Post,
            uri: format!("{VIEWS}/remove"),
            body: Some(json!({ "name": key })),
        }
    }

    fn key_in(&self, _answer: &Value) -> Option<String> {
        None
    }
}

pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
) -> Result<Reversal, ToolError> {
    records::reverse(dispatch, &SavedViews, entry).await
}

#[derive(Deserialize)]
struct Args {
    name: String,
    status: Option<String>,
    query: Option<String>,
    sort: Option<String>,
}

/// The view as it is now (if any) and as it would be, checked the way the route will, or why it cannot be saved.
async fn plan(
    dispatch: &dyn AdminDispatch,
    args: &Value,
) -> Result<(String, Option<Value>, Value), ToolError> {
    let args: Args =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    let name = args.name.trim().to_owned();
    if name.is_empty() || name.chars().count() > NAME_MAX_CHARS {
        return Err(invalid(format!(
            "`name` is 1 to {NAME_MAX_CHARS} characters"
        )));
    }
    let key = key_of(&name);
    let current = SavedViews.fetch(dispatch, &key).await?;
    let pick = |new: Option<String>, field: &str, fallback: &str| {
        new.unwrap_or_else(|| {
            current
                .as_ref()
                .and_then(|view| view[field].as_str())
                .unwrap_or(fallback)
                .to_owned()
        })
    };
    let status = pick(args.status, "status", "all");
    let sort = pick(args.sort, "sort", "updated");
    let query = pick(args.query, "query", "");
    if !STATUSES.contains(&status.as_str()) {
        return Err(invalid("`status` is all, draft, scheduled or published"));
    }
    if !SORTS.contains(&sort.as_str()) {
        return Err(invalid("`sort` is updated, published, views or title"));
    }
    if query.chars().count() > QUERY_MAX_CHARS {
        return Err(invalid(format!(
            "`query` is at most {QUERY_MAX_CHARS} characters"
        )));
    }
    let next = json!({ "name": name, "status": status, "query": query, "sort": sort });
    let unchanged = current.as_ref().is_some_and(|view| {
        view["name"] == next["name"]
            && view["status"] == next["status"]
            && view["query"] == next["query"]
            && view["sort"] == next["sort"]
    });
    if unchanged {
        return Err(invalid(format!(
            "the view `{name}` is already saved exactly like that"
        )));
    }
    Ok((key, current, next))
}

struct Save {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

impl Tool for Save {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move {
            within_daily_limit(&self.pool).await?;
            plan(&*self.dispatch, args).await.map(|_| ())
        })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            within_daily_limit(&self.pool).await?;
            let (key, before, next) = plan(&*self.dispatch, &args).await?;
            send(
                &*self.dispatch,
                &context,
                SavedViews.create(&next),
                "saving the view",
                "there is nowhere to save it",
            )
            .await?;
            let entry = records::journaled(
                &self.pool,
                &context,
                SAVE,
                &SavedViews,
                &key,
                before.unwrap_or(Value::Null),
                next.clone(),
            )
            .await;
            Ok(ToolOutput::content(
                json!({ "saved": true, "name": next["name"], "journal": entry }),
            ))
        })
    }
}

/// The pack's tool, ready to register at tier T2.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    let tool: Arc<dyn Tool> = Arc::new(Save {
        descriptor: ToolDescriptor {
            name: ToolName::new(SAVE)?,
            description: "Proposes saving a Library filter under a name (status, search text and sort), or changing the one with that name; send only what changes. The owner sees it and must allow it; Undo takes it back.".to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "name": { "type": "string", "description": "The view's name, up to 24 characters; a name that exists is replaced" },
                    "status": { "type": "string", "enum": STATUSES },
                    "query": { "type": "string", "description": "The search text, up to 200 characters" },
                    "sort": { "type": "string", "enum": SORTS }
                },
                "required": ["name"]
            }),
            effect: EffectClass::Propose,
            site: Site::Server,
            timeout_ms: TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Keyed,
            requires_owner: true,
            owner_when_tainted: false,
        },
        dispatch,
        pool,
    });
    Ok(vec![tool])
}
