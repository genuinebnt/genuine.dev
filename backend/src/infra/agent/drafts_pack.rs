//! The tools that make new drafts (docs/AGENT-PLAN.md §60 batch 2, tier T1): `docs.start_draft` writes a new one,
//! `docs.duplicate` copies a document into one, `ideas.make_draft` turns an idea into an empty draft, and `series.from_template` starts a series with one draft per
//! part of a template. Each needs the owner's yes on the Allow card, goes through the same route the Library uses, and is
//! journaled.
//!
//! Undo removes what the tool made, and only while it is exactly as made: a draft the owner has written in since is left
//! alone, and nothing is deleted unless every draft in the change is untouched. Redo makes them again from what the journal
//! kept. Undoing an idea's draft also puts the idea back on the lane.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;
use uuid::Uuid;

use super::admin_ops::safe_segment;
use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::{failed, invalid};
use super::journal;
use super::records::Request;
use super::undo::Reversal;
use super::writes::{made_note, send, take_back, with_note};
use crate::app::ports::{ChangeNote, MadeChange};
use crate::cpu;
use crate::domain::metadata_registry::IMPORTED;
use crate::domain::{Document, Kind, Slug};

pub const START_DRAFT: &str = "docs.start_draft";
pub const DUPLICATE: &str = "docs.duplicate";
pub const MAKE_DRAFT: &str = "ideas.make_draft";
pub const FROM_TEMPLATE: &str = "series.from_template";
/// Not an assistant tool: the editor's "Split into a series" route journals itself under this name so Undo can take it back.
pub const SPLIT: &str = "series.split_post";
/// A part's draft made by a drafting job (`infra::drafting`); taken back and made again like a copy.
pub const NEW_PART: &str = "drafting.new_part";

const SIDE: &str = "drafts";
const DOCS: &str = "/api/admin/docs";
const TIMEOUT_MS: u32 = 60_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;
/// The longest text a new draft may start with; a long article is written in the editor, section by section.
const MAX_BODY_CHARS: usize = 40_000;

/// What a draft holds that the owner would lose if it were deleted, as the journal keeps it.
fn snapshot_of(doc: &Value) -> Value {
    json!({
        "slug": doc.get("slug"),
        "kind": doc.get("kind"),
        "title": doc.get("title"),
        "summary": doc.get("summary"),
        "status": doc.get("status"),
        "body": doc.get("body_markdown"),
        "cover_image": doc.get("cover_image"),
        "metadata": doc.get("metadata").cloned().unwrap_or_else(|| json!({})),
    })
}

/// [`snapshot_of`] for a document read from the repository rather than through the admin route; the two must agree field for
/// field, because Undo compares them to tell whether a draft was written in since.
pub fn snapshot_of_document(doc: &Document) -> Value {
    json!({
        "slug": doc.slug,
        "kind": doc.kind.as_str(),
        "title": doc.title,
        "summary": doc.summary,
        "status": doc.lifecycle.status().as_str(),
        "body": doc.body_markdown,
        "cover_image": doc.cover_image,
        "metadata": doc.metadata,
    })
}

/// Writes down a part a drafting job made, from the draft as the admin route reads it.
pub async fn journal_new_part(
    pool: &PgPool,
    job: Uuid,
    slug: &str,
    doc: &Value,
) -> Result<(), sqlx::Error> {
    // The series is not part of what Undo compares (moving a part is not writing in it), but Redo has to restore it.
    let again = json!({ "series": doc.get("series") });
    let (before, after) = made_side(vec![snapshot_of(doc)], again);
    journal::record(pool, job, NEW_PART, ("document", slug), &before, &after).await?;
    Ok(())
}

/// Writes down a split post: the drafts it made, and the request that makes them again for Redo. `None` when the journal
/// could not be written (logged; the drafts are already made, so the split is not failed for it).
pub async fn journal_split(
    pool: &PgPool,
    series: &Slug,
    made: Vec<Value>,
    again: Value,
) -> Option<Uuid> {
    let (before, after) = made_side(made, again);
    match journal::record(
        pool,
        Uuid::now_v7(),
        SPLIT,
        ("series", series.as_str()),
        &before,
        &after,
    )
    .await
    {
        Ok(entry) => Some(entry),
        Err(error) => {
            tracing::error!(%error, "a split post could not be journaled");
            None
        }
    }
}

/// `note` with the drafts the write really made as what the row says it made, and `target` as the thing it is about when
/// only the write knows it (a copy's address). The slugs and fields of a draft are settled by the save, so the tool cannot
/// say them beforehand; what Redo needs to make them again (`again`) is the tool's. A note that takes a change back is as it was.
pub fn noting_made(note: &ChangeNote, made: Vec<Value>, target: Option<&str>) -> ChangeNote {
    match note {
        ChangeNote::Made(change) => {
            let (before, after) = made_side(made, change.after[SIDE]["again"].clone());
            ChangeNote::Made(MadeChange {
                before,
                after,
                target_id: target.map_or_else(|| change.target_id.clone(), str::to_owned),
                ..change.clone()
            })
        }
        taken_back @ ChangeNote::TakenBack { .. } => taken_back.clone(),
    }
}

/// Whether the editor's own save route is what makes this change's draft, so its journal row waits for the save to say what
/// the draft holds ([`noting_made`]).
pub fn made_by_the_save(note: &ChangeNote) -> bool {
    matches!(note, ChangeNote::Made(change) if change.tool == START_DRAFT)
}

/// Whether the tool made a series along with its drafts, so Undo removes the series too.
fn makes_series(tool: &str) -> bool {
    matches!(tool, FROM_TEMPLATE | SPLIT)
}

async fn fetch_snapshot(
    dispatch: &dyn AdminDispatch,
    slug: &str,
) -> Result<Option<Value>, ToolError> {
    if !safe_segment(slug) {
        return Err(invalid("`slug` is not a document address"));
    }
    let (status, doc) = dispatch
        .get(format!("{DOCS}/{slug}"))
        .await
        .map_err(failed)?;
    match status {
        200..=299 => Ok(Some(snapshot_of(&doc))),
        404 => Ok(None),
        _ => Err(failed(format!(
            "reading the document failed with status {status}"
        ))),
    }
}

/// The journal sides for a change that made `made` (before: nothing, after: these), with what redo needs to make them again.
fn made_side(made: Vec<Value>, again: Value) -> (Value, Value) {
    (
        json!({ SIDE: { "made": [], "again": again } }),
        json!({ SIDE: { "made": made, "again": again } }),
    )
}

fn drafts_of(side: &Value) -> Option<&Vec<Value>> {
    side.get(SIDE)?.get("made")?.as_array()
}

/// A snapshot without the mark that its words may be a stranger's: that says where they came from, and stays when a section
/// written from the web is taken back.
fn as_written(snapshot: &Value) -> Value {
    let mut snapshot = snapshot.clone();
    if let Some(metadata) = snapshot["metadata"].as_object_mut() {
        metadata.remove(IMPORTED);
    }
    snapshot
}

/// Whether every draft a change made is still exactly as it was made.
async fn all_untouched(
    dispatch: &dyn AdminDispatch,
    made: &[Value],
) -> Result<Result<(), String>, ToolError> {
    for draft in made {
        let slug = draft
            .get("slug")
            .and_then(Value::as_str)
            .unwrap_or_default();
        match fetch_snapshot(dispatch, slug).await? {
            Some(now) if as_written(&now) == as_written(draft) => {}
            Some(_) => {
                return Ok(Err(format!(
                    "`{slug}` was written in since, so nothing was removed"
                )));
            }
            None => {
                return Ok(Err(format!(
                    "`{slug}` is not there any more, so nothing was changed"
                )));
            }
        }
    }
    Ok(Ok(()))
}

/// Takes the change back (removes what it made) or, for a redo, makes it again. Undo removes several things in turn; the
/// last removal carries the journal note, so the row is claimed only once everything is gone. Redo is one write.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
    key: Option<&str>,
) -> Result<Reversal, ToolError> {
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    let (Some(now), Some(then)) = (drafts_of(&entry.after), drafts_of(&entry.before)) else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    let again = entry.after[SIDE]["again"].clone();
    let refuse = |reason: String| Ok(Reversal::Refused(format!("{reason}. Nothing was changed")));
    if !now.is_empty() && then.is_empty() {
        if let Err(reason) = all_untouched(dispatch, now).await? {
            return Ok(Reversal::Refused(reason));
        }
        match entry.tool.as_str() {
            MAKE_DRAFT => {
                let draft = now[0]
                    .get("slug")
                    .and_then(Value::as_str)
                    .unwrap_or_default();
                let (status, _) = dispatch
                    .write(
                        WriteVerb::Post,
                        format!("/api/admin/ideas/{}/unpromote", entry.target_id),
                        Some(json!({ "slug": draft })),
                        run.clone(),
                    )
                    .await
                    .map_err(failed)?;
                if !(200..300).contains(&status) {
                    return refuse("the idea no longer points at that draft".to_owned());
                }
            }
            FROM_TEMPLATE | SPLIT => {
                // Drafts first, then the series: removing the series alone would leave its parts as single posts.
                if let Err(reason) = series_holds_only(dispatch, &entry.target_id, now).await? {
                    return Ok(Reversal::Refused(reason));
                }
            }
            _ => {}
        }
        // The series that goes with these drafts. A job's part takes its series with it only as the last one in it, so
        // taking a whole run back leaves no empty series behind.
        let series = match entry.tool.as_str() {
            tool if makes_series(tool) => Some(entry.target_id.clone()),
            NEW_PART => match again["series"]["slug"].as_str() {
                Some(series) if series_holds_only(dispatch, series, now).await?.is_ok() => {
                    Some(series.to_owned())
                }
                _ => None,
            },
            _ => None,
        };
        let last = now.len() - 1;
        for (index, draft) in now.iter().enumerate() {
            let slug = draft
                .get("slug")
                .and_then(Value::as_str)
                .unwrap_or_default();
            let request = Request {
                verb: WriteVerb::Delete,
                uri: format!("{DOCS}/{slug}"),
                body: None,
            };
            // A series' own removal is the last write and carries the note; otherwise the last draft does.
            if index == last && series.is_none() {
                return take_back(
                    dispatch,
                    entry,
                    key,
                    None,
                    request,
                    &format!("`{slug}` could not be removed"),
                )
                .await;
            }
            let (status, _) = dispatch
                .write(request.verb, request.uri, request.body, run.clone())
                .await
                .map_err(failed)?;
            if !(200..300).contains(&status) {
                return refuse(format!("`{slug}` could not be removed ({status})"));
            }
        }
        let Some(series) = series else {
            return refuse("there was nothing to take back".to_owned());
        };
        return take_back(
            dispatch,
            entry,
            key,
            None,
            Request {
                verb: WriteVerb::Delete,
                uri: format!("/api/admin/series/{series}"),
                body: None,
            },
            "the series could not be removed",
        )
        .await;
    }
    if now.is_empty() && !then.is_empty() {
        return redo(dispatch, entry, key, &again, then).await;
    }
    refuse("this change was not written down in a way that can be taken back".to_owned())
}

/// A series made from a template is removed only while it holds exactly the drafts the template made.
async fn series_holds_only(
    dispatch: &dyn AdminDispatch,
    series: &str,
    made: &[Value],
) -> Result<Result<(), String>, ToolError> {
    let (status, list) = dispatch
        .get("/api/admin/series".to_owned())
        .await
        .map_err(failed)?;
    if !(200..300).contains(&status) {
        return Ok(Err(
            "the series could not be read. Nothing was changed".to_owned()
        ));
    }
    let parts: Vec<&str> = list
        .as_array()
        .into_iter()
        .flatten()
        .find(|one| one.get("slug").and_then(Value::as_str) == Some(series))
        .and_then(|one| one.get("parts").and_then(Value::as_array))
        .into_iter()
        .flatten()
        .filter_map(|part| part.get("slug").and_then(Value::as_str))
        .collect();
    let drafts: Vec<&str> = made
        .iter()
        .filter_map(|draft| draft.get("slug").and_then(Value::as_str))
        .collect();
    if parts.len() != drafts.len() || !drafts.iter().all(|slug| parts.contains(slug)) {
        return Ok(Err(
            "the series has other parts now, so nothing was removed. Nothing was changed"
                .to_owned(),
        ));
    }
    Ok(Ok(()))
}

/// Makes the drafts again the way the tool first did, from what the journal kept. The route that makes them writes the
/// inverse journal row in the same transaction.
async fn redo(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
    key: Option<&str>,
    again: &Value,
    made: &[Value],
) -> Result<Reversal, ToolError> {
    match entry.tool.as_str() {
        DUPLICATE | START_DRAFT | NEW_PART => {
            let Some(draft) = made.first() else {
                return Ok(Reversal::Refused(
                    "there is nothing to make again (0). Nothing was changed".to_owned(),
                ));
            };
            let mut body = json!({
                "slug": draft["slug"], "kind": draft["kind"], "title": draft["title"], "summary": draft["summary"],
                "status": "draft", "scheduled_at": null, "body": draft["body"], "cover_image": draft["cover_image"],
                "series": again["series"], "metadata": draft["metadata"],
            });
            if body["metadata"].is_null() {
                body["metadata"] = json!({});
            }
            take_back(
                dispatch,
                entry,
                key,
                None,
                Request {
                    verb: WriteVerb::Post,
                    uri: DOCS.to_owned(),
                    body: Some(body),
                },
                "the draft could not be made again",
            )
            .await
        }
        MAKE_DRAFT => {
            take_back(
                dispatch,
                entry,
                key,
                None,
                Request {
                    verb: WriteVerb::Post,
                    uri: format!("/api/admin/ideas/{}/draft", entry.target_id),
                    body: None,
                },
                "the draft could not be made again",
            )
            .await
        }
        tool => {
            let route = if tool == SPLIT {
                "/api/admin/series/split"
            } else {
                "/api/admin/series/from-template"
            };
            take_back(
                dispatch,
                entry,
                key,
                None,
                Request {
                    verb: WriteVerb::Post,
                    uri: route.to_owned(),
                    body: Some(again.clone()),
                },
                "the series could not be made again",
            )
            .await
        }
    }
}

// ── docs.start_draft ───────────────────────────────────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct StartArgs {
    title: String,
    #[serde(default)]
    kind: Option<String>,
    #[serde(default)]
    summary: String,
    #[serde(default)]
    body: String,
    #[serde(default)]
    topic: Option<String>,
    #[serde(default)]
    tags: Vec<String>,
}

struct StartDraft {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

/// The new draft as the editor's save takes it, or why it cannot be started. Its address follows from the title and must be
/// free, because a save to a taken address would write over that document.
async fn plan_start(
    dispatch: &dyn AdminDispatch,
    args: &Value,
) -> Result<(Slug, Value), ToolError> {
    let args: StartArgs =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    let title = args.title.trim();
    let slug = Slug::from_title(title).map_err(|error| invalid(format!("the title: {error}")))?;
    let kind = match args.kind.as_deref() {
        None => Kind::Post,
        Some(word) => match Kind::parse(word) {
            Some(kind) if kind != Kind::Page => kind,
            _ => return Err(invalid("`kind` is post, wiki or til")),
        },
    };
    if args.body.chars().count() > MAX_BODY_CHARS {
        return Err(invalid(format!(
            "start with at most {MAX_BODY_CHARS} characters and add the rest section by section"
        )));
    }
    let refused = cpu::in_place(|| render::proposal::problems("", &args.body));
    if !refused.is_empty() {
        return Err(invalid(format!(
            "the text has what a proposal may not add: {}",
            refused.join("; ")
        )));
    }
    let (status, _) = dispatch
        .get(format!("{DOCS}/{}", slug.as_str()))
        .await
        .map_err(failed)?;
    match status {
        404 => {}
        200..=299 => {
            return Err(invalid(format!(
                "there is already a document at `{}`; pick another title, or change that one",
                slug.as_str()
            )));
        }
        _ => {
            return Err(failed(format!(
                "checking the address failed with status {status}"
            )));
        }
    }
    let mut metadata = json!({});
    if let Some(topic) = args
        .topic
        .as_deref()
        .map(str::trim)
        .filter(|topic| !topic.is_empty())
    {
        metadata["topic"] = json!(topic);
    }
    if !args.tags.is_empty() {
        metadata["tags"] = json!(args.tags);
    }
    let request = json!({
        "slug": slug.as_str(), "kind": kind.as_str(), "title": title, "summary": args.summary.trim(),
        "status": "draft", "body": args.body, "metadata": metadata, "author": "assistant",
    });
    Ok((slug, request))
}

impl Tool for StartDraft {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move { plan_start(&*self.dispatch, args).await.map(|_| ()) })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let (slug, request) = plan_start(&*self.dispatch, &args).await?;
            let entry = Uuid::now_v7();
            let (before, after) = made_side(Vec::new(), Value::Null);
            send(
                &*self.dispatch,
                &context,
                with_note(
                    Request {
                        verb: WriteVerb::Post,
                        uri: DOCS.to_owned(),
                        body: Some(request),
                    },
                    made_note(
                        entry,
                        START_DRAFT,
                        ("document", slug.as_str()),
                        &before,
                        &after,
                    ),
                ),
                "starting the draft",
                "the draft could not be saved",
            )
            .await?;
            Ok(ToolOutput::content(
                json!({ "started": true, "draft": slug.as_str(), "journal": entry }),
            ))
        })
    }
}

// ── docs.duplicate ─────────────────────────────────────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct SlugArgs {
    slug: String,
}

struct Duplicate {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

async fn plan_duplicate(dispatch: &dyn AdminDispatch, args: &Value) -> Result<String, ToolError> {
    let args: SlugArgs =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    if fetch_snapshot(dispatch, &args.slug).await?.is_none() {
        return Err(invalid(format!("there is no document `{}`", args.slug)));
    }
    Ok(args.slug)
}

impl Tool for Duplicate {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move { plan_duplicate(&*self.dispatch, args).await.map(|_| ()) })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let slug = plan_duplicate(&*self.dispatch, &args).await?;
            // The copy's address is settled by the route, which fills in the drafts the row says were made.
            let entry = Uuid::now_v7();
            let (before, after) = made_side(Vec::new(), json!({ "from": slug }));
            let answer = send(
                &*self.dispatch,
                &context,
                with_note(
                    Request {
                        verb: WriteVerb::Post,
                        uri: format!("{DOCS}/{slug}/duplicate"),
                        body: None,
                    },
                    made_note(entry, DUPLICATE, ("drafts", ""), &before, &after),
                ),
                "duplicating the document",
                "there is no such document",
            )
            .await?;
            let copy = answer
                .get("slug")
                .and_then(Value::as_str)
                .ok_or_else(|| failed("the copy came back without its address"))?
                .to_owned();
            Ok(ToolOutput::content(
                json!({ "copied": true, "draft": copy, "journal": entry }),
            ))
        })
    }
}

// ── ideas.make_draft ───────────────────────────────────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct IdeaArgs {
    id: Uuid,
}

struct MakeDraft {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

/// The idea, if it is still on the lane (not yet a draft).
async fn plan_make_draft(dispatch: &dyn AdminDispatch, args: &Value) -> Result<String, ToolError> {
    let args: IdeaArgs =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    let id = args.id.to_string();
    let (status, answer) = dispatch
        .get("/api/admin/ideas".to_owned())
        .await
        .map_err(failed)?;
    if !(200..300).contains(&status) {
        return Err(failed(format!(
            "reading the ideas failed with status {status}"
        )));
    }
    let on_lane = answer
        .get("ideas")
        .and_then(Value::as_array)
        .into_iter()
        .flatten()
        .any(|idea| idea.get("id").and_then(Value::as_str) == Some(&id));
    if !on_lane {
        return Err(invalid(format!(
            "there is no idea `{id}` on the lane (look at admin.read ideas.list); one that already became a draft is not on it"
        )));
    }
    Ok(id)
}

impl Tool for MakeDraft {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move { plan_make_draft(&*self.dispatch, args).await.map(|_| ()) })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let id = plan_make_draft(&*self.dispatch, &args).await?;
            let entry = Uuid::now_v7();
            let (before, after) = made_side(Vec::new(), json!({ "idea": id }));
            let answer = send(
                &*self.dispatch,
                &context,
                with_note(
                    Request {
                        verb: WriteVerb::Post,
                        uri: format!("/api/admin/ideas/{id}/draft"),
                        body: None,
                    },
                    made_note(entry, MAKE_DRAFT, ("idea", &id), &before, &after),
                ),
                "making the draft",
                "there is no such idea",
            )
            .await?;
            let draft = answer
                .get("slug")
                .and_then(Value::as_str)
                .ok_or_else(|| failed("the draft came back without its address"))?
                .to_owned();
            Ok(ToolOutput::content(
                json!({ "made": true, "draft": draft, "journal": entry }),
            ))
        })
    }
}

// ── series.from_template ───────────────────────────────────────────────────────────────────────────────────────────

#[derive(Deserialize)]
struct TemplateArgs {
    template: String,
    name: String,
    #[serde(default)]
    description: Option<String>,
}

struct FromTemplate {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

/// The request for the route, once the template exists and the series' address is free.
async fn plan_template(
    dispatch: &dyn AdminDispatch,
    args: &Value,
) -> Result<(String, Value), ToolError> {
    let args: TemplateArgs =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    let name = args.name.trim().to_owned();
    let slug = Slug::from_title(&name)
        .map_err(|_| invalid("the series name needs a letter or digit"))?
        .as_str()
        .to_owned();
    let (status, templates) = dispatch
        .get("/api/admin/series/templates".to_owned())
        .await
        .map_err(failed)?;
    if !(200..300).contains(&status) {
        return Err(failed(format!(
            "reading the templates failed with status {status}"
        )));
    }
    let known: Vec<&str> = templates
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|template| template.get("key").and_then(Value::as_str))
        .collect();
    if !known.contains(&args.template.as_str()) {
        return Err(invalid(format!(
            "there is no template `{}`; the templates are: {} (admin.read series.templates)",
            args.template,
            known.join(", ")
        )));
    }
    let (status, series) = dispatch
        .get("/api/admin/series".to_owned())
        .await
        .map_err(failed)?;
    if !(200..300).contains(&status) {
        return Err(failed(format!(
            "reading the series failed with status {status}"
        )));
    }
    if series
        .as_array()
        .into_iter()
        .flatten()
        .any(|one| one.get("slug").and_then(Value::as_str) == Some(slug.as_str()))
    {
        return Err(invalid(format!(
            "a series already has the address `{slug}` (its name decides it); choose another name"
        )));
    }
    let mut body = json!({ "template": args.template, "name": name });
    if let Some(description) = args.description.filter(|text| !text.trim().is_empty()) {
        body["description"] = json!(description);
    }
    Ok((slug, body))
}

impl Tool for FromTemplate {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move { plan_template(&*self.dispatch, args).await.map(|_| ()) })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let (slug, body) = plan_template(&*self.dispatch, &args).await?;
            let entry = Uuid::now_v7();
            let (before, after) = made_side(Vec::new(), body.clone());
            let answer = send(
                &*self.dispatch,
                &context,
                with_note(
                    Request {
                        verb: WriteVerb::Post,
                        uri: "/api/admin/series/from-template".to_owned(),
                        body: Some(body),
                    },
                    made_note(entry, FROM_TEMPLATE, ("series", &slug), &before, &after),
                ),
                "starting the series",
                "there is no such template",
            )
            .await?;
            let count = answer
                .get("parts")
                .and_then(Value::as_array)
                .map_or(0, Vec::len);
            Ok(ToolOutput::content(
                json!({ "started": true, "series": slug, "drafts": count, "journal": entry }),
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
        owner_when_tainted: false,
    })
}

/// The pack's tools, ready to register.
pub fn tools(dispatch: Arc<dyn AdminDispatch>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![
        Arc::new(StartDraft {
            descriptor: descriptor(
                START_DRAFT,
                "Proposes a new draft: its title, and if you have them a summary, a first text in Markdown, a topic and tags. The \
                 address follows from the title. Nothing is published. For an idea that is on the ideas lane use ideas.make_draft \
                 instead, so the idea is marked as started. The owner sees it and must allow it. Undo removes the draft, but only \
                 while it has not been written in.",
                json!({
                    "type": "object",
                    "properties": {
                        "title": { "type": "string" },
                        "kind": { "type": "string", "enum": ["post", "wiki", "til"], "description": "post when left out" },
                        "summary": { "type": "string", "description": "One or two sentences for lists and search results" },
                        "body": { "type": "string", "description": "The first text, in the site's Markdown, without the title" },
                        "topic": { "type": "string", "description": "A topic's key (see admin.read topics.list)" },
                        "tags": { "type": "array", "items": { "type": "string" } }
                    },
                    "required": ["title"]
                }),
            )?,
            dispatch: dispatch.clone(),
        }),
        Arc::new(Duplicate {
            descriptor: descriptor(
                DUPLICATE,
                "Proposes copying a document into a new draft with a `-copy` address. The owner sees it and must allow it. \
                 Undo removes the copy again, but only while it has not been written in.",
                json!({ "type": "object", "properties": { "slug": { "type": "string", "description": "The document to copy" } }, "required": ["slug"] }),
            )?,
            dispatch: dispatch.clone(),
        }),
        Arc::new(MakeDraft {
            descriptor: descriptor(
                MAKE_DRAFT,
                "Proposes turning an idea from the ideas lane into an empty draft titled after it (look at admin.read ideas.list for \
                 the id). The owner sees it and must allow it. Undo removes the draft and puts the idea back on the lane.",
                json!({ "type": "object", "properties": { "id": { "type": "string", "description": "The idea's id" } }, "required": ["id"] }),
            )?,
            dispatch: dispatch.clone(),
        }),
        Arc::new(FromTemplate {
            descriptor: descriptor(
                FROM_TEMPLATE,
                "Proposes starting a series from one of the built-in templates: the series and one empty, labelled draft per part. \
                 Nothing is published. See admin.read series.templates for the keys. The owner sees it and must allow it. Undo removes \
                 the series and its drafts while none of them was written in.",
                json!({
                    "type": "object",
                    "properties": {
                        "template": { "type": "string", "description": "The template's key" },
                        "name": { "type": "string", "description": "The series' name; its address follows from it" },
                        "description": { "type": "string", "description": "Optional; the template's own words are used when empty" }
                    },
                    "required": ["template", "name"]
                }),
            )?,
            dispatch,
        }),
    ])
}
