//! The `series` pack (docs/AGENT-PLAN.md §60 batch 2, tier T1): `series.create` starts a series, `series.update` changes its
//! words, status or name, and `series.set_parts` chooses which posts are its parts and in what order. Each needs the
//! owner's yes on the Allow card, goes through the Library's series routes, and is journaled.
//!
//! Undo is exact. A series' fields are put back (a rename moves its address back too, and a series made by the assistant is
//! removed again only while it still has no parts). A change of parts is kept as the place of every post it touched
//! (series, position, label) before and after, because moving a post renumbers the series it left and removing one clears
//! its label; undo puts each post back through `/admin/series/placements/restore`, and refuses when any of them was moved
//! since.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;

use super::admin_pack::{AdminDispatch, WriteVerb, fit};
use super::docs_pack::{failed, invalid};
use super::journal;
use super::records::{self, Record, Request};
use super::undo::Reversal;
use crate::domain::{Placement, Series, SeriesOutcome, SeriesStatus, Slug};

pub const CREATE: &str = "series.create";
pub const UPDATE: &str = "series.update";
pub const SET_PARTS: &str = "series.set_parts";

const SERIES: &str = "/api/admin/series";
const DOCS: &str = "/api/admin/docs";
const PARTS: &str = "/api/admin/series/{slug}/parts";
const RESTORE: &str = "/api/admin/series/placements/restore";
const TIMEOUT_MS: u32 = 30_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

/// The journal side a change of parts keeps its placements under.
const SIDE: &str = "placements";

/// A series as the admin list answers it, reduced to what an edit can change.
fn fields_of(series: &Value) -> Value {
    let get = |key: &str, empty: Value| series.get(key).cloned().unwrap_or(empty);
    json!({
        "name": get("name", json!("")),
        "description": get("description", json!("")),
        "status": get("status", json!("in_progress")),
        "planned_parts": get("planned_parts", json!([])),
        "outcomes": get("outcomes", json!([])),
        "completion": get("completion", json!("")),
    })
}

/// Every series, as the Library lists them (parts included).
async fn all(dispatch: &dyn AdminDispatch) -> Result<Vec<Value>, ToolError> {
    let (status, answer) = dispatch.get(SERIES.to_owned()).await.map_err(failed)?;
    if !(200..300).contains(&status) {
        return Err(failed(format!(
            "reading the series failed with status {status}"
        )));
    }
    Ok(answer.as_array().cloned().unwrap_or_default())
}

fn slug_of(series: &Value) -> Option<&str> {
    series.get("slug").and_then(Value::as_str)
}

async fn find(dispatch: &dyn AdminDispatch, slug: &str) -> Result<Option<Value>, ToolError> {
    Ok(all(dispatch)
        .await?
        .into_iter()
        .find(|series| slug_of(series) == Some(slug)))
}

/// Checks a series the way the route will, so a request that would be refused never reaches an Allow card. Returns the
/// address the series would have.
fn check(fields: &Value) -> Result<String, ToolError> {
    let text = |key: &str| fields.get(key).and_then(Value::as_str).unwrap_or("");
    let status = SeriesStatus::parse(text("status")).map_err(|error| invalid(error.to_string()))?;
    let planned: Vec<String> = serde_json::from_value(fields["planned_parts"].clone())
        .map_err(|_| invalid("`planned_parts` is a list of titles"))?;
    let outcomes: Vec<SeriesOutcome> = serde_json::from_value(fields["outcomes"].clone())
        .map_err(|error| invalid(format!("`outcomes`: {error}")))?;
    let series = Series::new(text("name"), text("description"), status, planned, outcomes)
        .and_then(|series| series.with_completion(text("completion")))
        .map_err(|error| invalid(error.to_string()))?;
    Ok(series.slug.as_str().to_owned())
}

fn refused(answer: Value) -> ToolError {
    invalid(format!("the series page refused it: {}", fit(answer, 300)))
}

fn address_taken(slug: &str) -> ToolError {
    invalid(format!(
        "a series already has the address `{slug}` (its name decides it); choose another name"
    ))
}

/// Series as the Library's routes address them: by the address their name makes.
pub struct SeriesRecord;

impl Record for SeriesRecord {
    fn kind(&self) -> &'static str {
        "series"
    }

    fn fetch<'a>(
        &'a self,
        dispatch: &'a dyn AdminDispatch,
        key: &'a str,
    ) -> BoxFuture<'a, Result<Option<Value>, ToolError>> {
        Box::pin(async move { Ok(find(dispatch, key).await?.map(|series| fields_of(&series))) })
    }

    fn create(&self, fields: &Value) -> Request {
        Request {
            verb: WriteVerb::Post,
            uri: SERIES.to_owned(),
            body: Some(fields.clone()),
        }
    }

    fn update(&self, key: &str, fields: &Value) -> Request {
        Request {
            verb: WriteVerb::Put,
            uri: format!("{SERIES}/{key}"),
            body: Some(fields.clone()),
        }
    }

    fn delete(&self, key: &str) -> Request {
        Request {
            verb: WriteVerb::Delete,
            uri: format!("{SERIES}/{key}"),
            body: None,
        }
    }

    fn key_in(&self, answer: &Value) -> Option<String> {
        slug_of(answer).map(str::to_owned)
    }

    fn key_for(&self, fields: &Value) -> Option<String> {
        fields
            .get("name")
            .and_then(Value::as_str)
            .and_then(|name| Slug::from_title(name).ok())
            .map(|slug| slug.as_str().to_owned())
    }

    fn removal_blocked<'a>(
        &'a self,
        dispatch: &'a dyn AdminDispatch,
        key: &'a str,
    ) -> BoxFuture<'a, Result<Option<String>, ToolError>> {
        Box::pin(async move {
            let has_parts = find(dispatch, key)
                .await?
                .and_then(|series| {
                    series
                        .get("parts")
                        .and_then(Value::as_array)
                        .map(|p| !p.is_empty())
                })
                .unwrap_or(false);
            Ok(has_parts.then(|| {
                "the series has parts now, and removing it would turn them into single posts"
                    .to_owned()
            }))
        })
    }
}

/// Where every post that is in a series sits now, from the series list.
fn placements(series: &[Value]) -> BTreeMap<String, Placement> {
    let mut found = BTreeMap::new();
    for one in series {
        let Some(series_slug) = slug_of(one) else {
            continue;
        };
        for part in one
            .get("parts")
            .and_then(Value::as_array)
            .into_iter()
            .flatten()
        {
            let Some(document) = part.get("slug").and_then(Value::as_str) else {
                continue;
            };
            found.insert(
                document.to_owned(),
                Placement {
                    document: document.to_owned(),
                    series: Some(series_slug.to_owned()),
                    part: part
                        .get("part")
                        .and_then(Value::as_i64)
                        .and_then(|p| i32::try_from(p).ok()),
                    label: part.get("label").and_then(Value::as_str).map(str::to_owned),
                },
            );
        }
    }
    found
}

/// The posts whose place differs between two readings, as (before, after) in the same order; a post in no series is a
/// placement with nothing set.
fn changed_between(
    before: &BTreeMap<String, Placement>,
    after: &BTreeMap<String, Placement>,
) -> (Vec<Placement>, Vec<Placement>) {
    let nowhere = |document: &str| Placement {
        document: document.to_owned(),
        series: None,
        part: None,
        label: None,
    };
    let documents: BTreeSet<&String> = before.keys().chain(after.keys()).collect();
    let (mut was, mut now) = (Vec::new(), Vec::new());
    for document in documents {
        let from = before
            .get(document)
            .cloned()
            .unwrap_or_else(|| nowhere(document));
        let to = after
            .get(document)
            .cloned()
            .unwrap_or_else(|| nowhere(document));
        if from != to {
            was.push(from);
            now.push(to);
        }
    }
    (was, now)
}

/// Takes a series change back. A change of fields is the record's own reversal; a change of parts puts every post it moved
/// back, but only if none of them was moved since.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
) -> Result<Reversal, ToolError> {
    if entry.tool != SET_PARTS {
        return records::reverse(dispatch, &SeriesRecord, entry).await;
    }
    let state = |side: &Value| -> Option<Vec<Placement>> {
        serde_json::from_value(side.get(SIDE)?.clone()).ok()
    };
    let (Some(now), Some(then)) = (state(&entry.after), state(&entry.before)) else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    let (status, answer) = dispatch
        .write(
            WriteVerb::Post,
            RESTORE.to_owned(),
            Some(json!({ "expect": now, "set": then })),
            run,
        )
        .await
        .map_err(failed)?;
    Ok(match status {
        200..=299 => Reversal::Reversed { target: None },
        409 => Reversal::Refused(format!(
            "{}. Nothing was changed",
            answer
                .get("error")
                .and_then(Value::as_str)
                .unwrap_or("the parts were changed since, so they were left as they are")
        )),
        _ => Reversal::Refused(format!(
            "the parts could not be put back ({status}). Nothing was changed"
        )),
    })
}

async fn write(
    dispatch: &dyn AdminDispatch,
    context: &ToolContext,
    request: Request,
    what: &str,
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
        404 => Err(invalid("there is no such series")),
        400 | 409 | 422 => Err(refused(answer)),
        _ => Err(failed(format!("{what} failed with status {status}"))),
    }
}

// ── series.create ──────────────────────────────────────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct CreateArgs {
    name: String,
    #[serde(default)]
    description: String,
    #[serde(default)]
    status: Option<String>,
    #[serde(default)]
    planned_parts: Vec<String>,
}

async fn plan_create(
    dispatch: &dyn AdminDispatch,
    args: &Value,
) -> Result<(String, Value), ToolError> {
    let args: CreateArgs =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    let fields = json!({
        "name": args.name.trim(),
        "description": args.description,
        "status": args.status.unwrap_or_else(|| "in_progress".to_owned()),
        "planned_parts": args.planned_parts,
        "outcomes": [],
        "completion": "",
    });
    let slug = check(&fields)?;
    if find(dispatch, &slug).await?.is_some() {
        return Err(address_taken(&slug));
    }
    Ok((slug, fields))
}

struct Create {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

impl Tool for Create {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move { plan_create(&*self.dispatch, args).await.map(|_| ()) })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let (slug, fields) = plan_create(&*self.dispatch, &args).await?;
            write(
                &*self.dispatch,
                &context,
                SeriesRecord.create(&fields),
                "creating the series",
            )
            .await?;
            let entry = records::journaled(
                &self.pool,
                &context,
                CREATE,
                &SeriesRecord,
                &slug,
                Value::Null,
                fields,
            )
            .await;
            Ok(ToolOutput::content(
                json!({ "created": true, "slug": slug, "journal": entry }),
            ))
        })
    }
}

// ── series.update ──────────────────────────────────────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct UpdateArgs {
    series: String,
    name: Option<String>,
    description: Option<String>,
    status: Option<String>,
    planned_parts: Option<Vec<String>>,
    completion: Option<String>,
    outcomes: Option<Value>,
}

/// The series as it is now and as it would be, with its address before and after.
async fn plan_update(
    dispatch: &dyn AdminDispatch,
    args: &Value,
) -> Result<(String, String, Value, Value), ToolError> {
    let args: UpdateArgs =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    let Some(found) = find(dispatch, &args.series).await? else {
        return Err(invalid(format!(
            "there is no series `{}`; look at admin.read series.list for the addresses",
            args.series
        )));
    };
    let current = fields_of(&found);
    let pick = |new: Option<Value>, key: &str| new.unwrap_or_else(|| current[key].clone());
    let next = json!({
        "name": pick(args.name.map(|name| json!(name.trim())), "name"),
        "description": pick(args.description.map(Value::from), "description"),
        "status": pick(args.status.map(Value::from), "status"),
        "planned_parts": pick(args.planned_parts.map(|parts| json!(parts)), "planned_parts"),
        "outcomes": pick(args.outcomes, "outcomes"),
        "completion": pick(args.completion.map(Value::from), "completion"),
    });
    let address = check(&next)?;
    if next == current {
        return Err(invalid(
            "that leaves the series as it is; there is nothing to change",
        ));
    }
    if address != args.series && find(dispatch, &address).await?.is_some() {
        return Err(address_taken(&address));
    }
    Ok((args.series, address, current, next))
}

struct Update {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

impl Tool for Update {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move { plan_update(&*self.dispatch, args).await.map(|_| ()) })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let (slug, address, current, next) = plan_update(&*self.dispatch, &args).await?;
            write(
                &*self.dispatch,
                &context,
                SeriesRecord.update(&slug, &next),
                "changing the series",
            )
            .await?;
            // A rename moves the series to the address its new name makes; the journal follows it there.
            let entry = records::journaled(
                &self.pool,
                &context,
                UPDATE,
                &SeriesRecord,
                &address,
                current,
                next,
            )
            .await;
            Ok(ToolOutput::content(
                json!({ "changed": true, "slug": address, "journal": entry }),
            ))
        })
    }
}

// ── series.set_parts ───────────────────────────────────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct PartsArgs {
    series: String,
    parts: Vec<String>,
}

/// What a set of parts would change, checked against the Library: every part is an existing post and listed once, the
/// series exists, and the order is not already the one asked for.
async fn plan_parts(
    dispatch: &dyn AdminDispatch,
    args: &Value,
) -> Result<(PartsArgs, BTreeMap<String, Placement>), ToolError> {
    let args: PartsArgs =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    let series = all(dispatch).await?;
    let Some(this) = series
        .iter()
        .find(|one| slug_of(one) == Some(args.series.as_str()))
    else {
        return Err(invalid(format!(
            "there is no series `{}`; look at admin.read series.list for the addresses",
            args.series
        )));
    };
    let mut seen = BTreeSet::new();
    if let Some(repeated) = args.parts.iter().find(|part| !seen.insert(part.as_str())) {
        return Err(invalid(format!(
            "`{repeated}` is listed twice; a post is one part of a series"
        )));
    }
    let (status, docs) = dispatch.get(DOCS.to_owned()).await.map_err(failed)?;
    if !(200..300).contains(&status) {
        return Err(failed(format!(
            "reading the posts failed with status {status}"
        )));
    }
    let posts: BTreeSet<&str> = docs
        .as_array()
        .into_iter()
        .flatten()
        .filter(|doc| doc.get("kind").and_then(Value::as_str) == Some("post"))
        .filter_map(|doc| doc.get("slug").and_then(Value::as_str))
        .collect();
    if let Some(missing) = args
        .parts
        .iter()
        .find(|part| !posts.contains(part.as_str()))
    {
        return Err(invalid(format!(
            "`{missing}` is not a post; only posts can be parts (see admin.read docs.list)"
        )));
    }
    let current: Vec<&str> = this
        .get("parts")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .filter_map(|part| part.get("slug").and_then(Value::as_str))
        .collect();
    if current == args.parts.iter().map(String::as_str).collect::<Vec<_>>() {
        return Err(invalid(
            "those are already the parts, in that order; there is nothing to change",
        ));
    }
    Ok((args, placements(&series)))
}

struct SetParts {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

impl Tool for SetParts {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move { plan_parts(&*self.dispatch, args).await.map(|_| ()) })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let (args, before) = plan_parts(&*self.dispatch, &args).await?;
            write(
                &*self.dispatch,
                &context,
                Request {
                    verb: WriteVerb::Put,
                    uri: PARTS.replace("{slug}", &args.series),
                    body: Some(json!({ "slugs": args.parts })),
                },
                "setting the parts",
            )
            .await?;
            let after = placements(&all(&*self.dispatch).await?);
            let (was, now) = changed_between(&before, &after);
            let entry = match journal::record(
                &self.pool,
                context.run.0,
                SET_PARTS,
                ("series", &args.series),
                &json!({ SIDE: was }),
                &json!({ SIDE: now }),
            )
            .await
            {
                Ok(id) => Some(id),
                Err(error) => {
                    tracing::error!(%error, "an assistant change of series parts could not be journaled");
                    None
                }
            };
            Ok(ToolOutput::content(
                json!({ "set": true, "posts_moved": now.len(), "journal": entry }),
            ))
        })
    }
}

fn descriptor(
    name: &str,
    description: &str,
    input_schema: Value,
) -> Result<ToolDescriptor, IdError> {
    Ok(ToolDescriptor {
        name: ToolName::new(name)?,
        description: description.to_owned(),
        input_schema,
        effect: EffectClass::Propose,
        site: Site::Server,
        timeout_ms: TIMEOUT_MS,
        output_cap_bytes: OUTPUT_CAP_BYTES,
        idempotency: Idempotency::Keyed,
        requires_owner: true,
    })
}

/// The pack's tools, ready to register.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    let words = || {
        json!({
            "name": { "type": "string", "description": "The series' name; its address on the site follows from it" },
            "description": { "type": "string", "description": "What the series is about, a sentence or two" },
            "status": { "type": "string", "enum": ["in_progress", "complete"] },
            "planned_parts": { "type": "array", "items": { "type": "string" }, "description": "Titles of parts still to come" }
        })
    };
    let mut update_properties = words();
    if let Some(map) = update_properties.as_object_mut() {
        map.insert("series".to_owned(), json!({ "type": "string", "description": "The series' address, as admin.read series.list shows it" }));
        map.insert("completion".to_owned(), json!({ "type": "string", "description": "The note shown when the series is complete" }));
        map.insert("outcomes".to_owned(), json!({ "type": "array", "description": "The outcome cards, each {label, part, text, diagram}; copy the existing ones when only changing one" }));
    }
    Ok(vec![
        Arc::new(Create {
            descriptor: descriptor(
                CREATE,
                "Proposes starting a new, empty series. The owner sees it and must allow it. Look at admin.read series.list first so it is \
                 not a duplicate; adding posts is series.set_parts.",
                json!({ "type": "object", "properties": words(), "required": ["name"] }),
            )?,
            dispatch: dispatch.clone(),
            pool: pool.clone(),
        }),
        Arc::new(Update {
            descriptor: descriptor(
                UPDATE,
                "Proposes changing a series' name, description, status, planned parts, completion note or outcome cards: send its \
                 address and only the fields to change. Renaming changes its address. The owner sees the change and must allow it.",
                json!({ "type": "object", "properties": update_properties, "required": ["series"] }),
            )?,
            dispatch: dispatch.clone(),
            pool: pool.clone(),
        }),
        Arc::new(SetParts {
            descriptor: descriptor(
                SET_PARTS,
                "Proposes which posts are the parts of a series and in what order: send every part after the change, in reading \
                 order (adding, removing, reordering and moving a post from another series are all this). The owner sees it and \
                 must allow it. Only posts can be parts.",
                json!({
                    "type": "object",
                    "properties": {
                        "series": { "type": "string", "description": "The series' address" },
                        "parts": { "type": "array", "items": { "type": "string" }, "description": "Post addresses (slugs) in reading order" }
                    },
                    "required": ["series", "parts"]
                }),
            )?,
            dispatch,
            pool,
        }),
    ])
}
