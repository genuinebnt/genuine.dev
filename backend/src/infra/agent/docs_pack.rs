//! The `docs` pack (docs/AGENT-PLAN.md §60 batch 2, tier T1): `docs.append_text` writes new text at the end of a draft and
//! `docs.replace_text` changes one passage of it. Each needs the owner's yes on every call, so the Allow card in the chat is
//! the owner's press: it shows what will be written, and nothing is saved until it is allowed. A change is saved through the
//! same route the editor saves through, so validation, revisions and the change log are the ones every save gets, and the
//! audit log names the assistant's run as the actor.
//!
//! Only drafts are saved. A passage of a live or scheduled post is staged for the owner to apply in the editor, and no
//! text is appended to one.

use std::sync::Arc;

use agent_core::{
    EffectClass, Finding, IdError, Idempotency, Site, ToolDescriptor, ToolErrorClass, ToolName,
};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};

use super::admin_ops::safe_segment;
use super::admin_pack::AdminDispatch;
use super::journal;
use super::undo::Reversal;
use super::verify::findings_of_change;
use crate::cpu;
use crate::domain::block_ops::{OVER_ESCAPED, is_over_escaped};
use crate::domain::metadata_registry::IMPORTED;
use crate::domain::{MAX_REFERENCES, Reference, canonical_address, references_from_metadata};

const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;
/// The longest passage or replacement the model may type in one call; a larger change is a rewrite for the editor's block diff.
const MAX_TEXT_CHARS: usize = 4_000;
/// The longest stretch one save may swap: what a staged edit holds, since a drawing compiled here is longer than anything typed.
const MAX_EDIT_CHARS: usize = 20_000;
/// The longest text one append adds. A section or two: a longer piece is written in several calls, so no single reply of a
/// model has to hold a whole article.
pub const MAX_APPEND_CHARS: usize = 16_000;

pub(super) fn invalid(message: impl Into<String>) -> ToolError {
    ToolError {
        class: ToolErrorClass::InvalidInput,
        message: message.into(),
    }
}

pub(super) fn failed(message: impl Into<String>) -> ToolError {
    ToolError {
        class: ToolErrorClass::Failed,
        message: message.into(),
    }
}

/// Why a replacement cannot be made, in words the model can act on.
#[derive(Debug, PartialEq, Eq)]
pub enum Refusal {
    EmptyQuote,
    TooLong,
    NotFound,
    /// The words are there, but for a backslash before each quotation mark.
    OverEscaped,
    Ambiguous(usize),
    Unchanged,
}

impl std::fmt::Display for Refusal {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::EmptyQuote => write!(f, "`quote` is empty; give the exact words to replace"),
            Self::TooLong => write!(
                f,
                "that passage is too long for one change; change a smaller passage"
            ),
            Self::NotFound => write!(
                f,
                "`quote` is not in the draft exactly as written; read the draft again and copy the words, spaces and Markdown exactly"
            ),
            Self::OverEscaped => f.write_str(OVER_ESCAPED),
            Self::Ambiguous(count) => write!(
                f,
                "`quote` appears {count} times in the draft; add a few neighbouring words so it matches once"
            ),
            Self::Unchanged => write!(f, "`replacement` is the same as `quote`"),
        }
    }
}

impl Refusal {
    /// Why an Undo left the passage alone, in words for the owner: the Display text is advice to a model.
    fn on_undo(&self) -> String {
        match self {
            Self::NotFound | Self::OverEscaped => {
                "you edited this passage since, so your words were not overwritten".to_owned()
            }
            Self::Ambiguous(_) => {
                "these words now appear more than once in the draft, so there is no telling which to put back"
                    .to_owned()
            }
            other => other.to_string(),
        }
    }
}

/// The body with the one occurrence of `quote` replaced.
pub fn replace_once(body: &str, quote: &str, replacement: &str) -> Result<String, Refusal> {
    if quote.trim().is_empty() {
        return Err(Refusal::EmptyQuote);
    }
    if quote.chars().count() > MAX_EDIT_CHARS || replacement.chars().count() > MAX_EDIT_CHARS {
        return Err(Refusal::TooLong);
    }
    if quote == replacement {
        return Err(Refusal::Unchanged);
    }
    match body.matches(quote).count() {
        0 if is_over_escaped(body, quote) => Err(Refusal::OverEscaped),
        0 => Err(Refusal::NotFound),
        1 => Ok(body.replacen(quote, replacement, 1)),
        count => Err(Refusal::Ambiguous(count)),
    }
}

/// The document as the save route takes it, with `body` as the new text. Everything else is carried over as it was, so a
/// replacement can never change the title, the series place, the cover or the metadata.
pub(super) fn save_request(doc: &Value, body: String) -> Value {
    let series = doc
        .get("series")
        .filter(|series| !series.is_null())
        .map(|series| {
            json!({
                "name": series.get("name"),
                "part": series.get("part"),
                "label": series.get("label"),
            })
        });
    json!({
        "slug": doc.get("slug"),
        "kind": doc.get("kind"),
        "title": doc.get("title"),
        // A draft that has none yet reads as null, which the save route refuses.
        "summary": doc.get("summary").and_then(Value::as_str).unwrap_or_default(),
        "status": doc.get("status"),
        "scheduled_at": doc.get("scheduled_at"),
        "body": body,
        "cover_image": doc.get("cover_image"),
        "series": series,
        "metadata": doc.get("metadata").cloned().unwrap_or_else(|| json!({})),
        "author": "assistant",
        // The save is refused when the draft has moved past this, so a change never overwrites one made meanwhile.
        "base_version": doc.get("version"),
    })
}

/// The tool's name, which the journal keeps so an undo knows how to reverse the change.
pub const TOOL_NAME: &str = "docs.replace_text";

struct ReplaceText {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

#[derive(Deserialize)]
struct Args {
    slug: String,
    quote: String,
    replacement: String,
}

impl Args {
    fn parse(args: Value) -> Result<Self, ToolError> {
        let args: Self =
            serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
        if [&args.quote, &args.replacement]
            .iter()
            .any(|text| text.chars().count() > MAX_TEXT_CHARS)
        {
            return Err(invalid(Refusal::TooLong.to_string()));
        }
        Ok(args)
    }
}

/// What a change would do, worked out from the draft as it is now.
pub enum Plan {
    /// Save this request.
    Save { request: Value },
    /// The post is live or scheduled: the edit is not saved, only staged for the editor.
    Stage,
    /// The draft already has the replacement.
    AlreadyDone,
}

/// Who is changing the draft.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Writer {
    /// A model's change: refused if it adds anything that runs or calls another site, and staged on a live post.
    Assistant,
    /// The owner taking a journaled change back: what was there is theirs, and a live post is left alone.
    Undo,
}

/// Reads the draft and works out a model's change, without saving anything.
pub async fn plan_change(
    dispatch: &dyn AdminDispatch,
    slug: &str,
    quote: &str,
    replacement: &str,
) -> Result<Plan, ToolError> {
    plan(dispatch, slug, quote, replacement, Writer::Assistant).await
}

async fn plan(
    dispatch: &dyn AdminDispatch,
    slug: &str,
    quote: &str,
    replacement: &str,
    writer: Writer,
) -> Result<Plan, ToolError> {
    if !safe_segment(slug) {
        return Err(invalid("`slug` is not a document address"));
    }
    let (status, doc) = dispatch
        .get(format!("/api/admin/docs/{slug}"))
        .await
        .map_err(failed)?;
    match status {
        200..=299 => {}
        404 => return Err(invalid(format!("there is no document `{slug}`"))),
        _ => {
            return Err(failed(format!(
                "reading the draft failed with status {status}"
            )));
        }
    }
    let lifecycle = doc.get("status").and_then(Value::as_str).unwrap_or("");
    let body = doc
        .get("body_markdown")
        .and_then(Value::as_str)
        .ok_or_else(|| failed("the draft came back without its text"))?;
    // A retry after the change was saved finds the new words, with the old ones gone or only there as part of them (text put
    // after a block keeps the block): that is done, not an error, and never a second copy.
    if !replacement.is_empty()
        && body.contains(replacement)
        && (!body.contains(quote) || replacement.contains(quote))
    {
        return Ok(Plan::AlreadyDone);
    }
    let changed = replace_once(body, quote, replacement).map_err(|refusal| {
        invalid(match writer {
            Writer::Assistant => refusal.to_string(),
            Writer::Undo => refusal.on_undo(),
        })
    })?;
    if writer == Writer::Assistant {
        let added = cpu::in_place(|| render::proposal::problems(body, &changed));
        if !added.is_empty() {
            return Err(invalid(format!(
                "the change would add what a proposal may not: {}",
                added.join("; ")
            )));
        }
    }
    // A live or scheduled post is never changed behind the owner's back: the edit waits in the editor until they press Save.
    if lifecycle != "draft" {
        return Ok(Plan::Stage);
    }
    Ok(Plan::Save {
        request: save_request(&doc, changed),
    })
}

/// Refuses a change that writes runnable code which does not pass in the sandbox, before the owner is asked about it
/// (docs/AGENT-PLAN.md §34 W12). The sandbox is the editor's own, reached through its route.
pub(super) async fn refuse_failing_demo(
    dispatch: &dyn AdminDispatch,
    before: &str,
    after: &str,
) -> Result<(), ToolError> {
    let written = crate::app::code_check::written_demos(
        &render::runnable_entries(before),
        &render::runnable_entries(after),
    )
    .len();
    if written == 0 {
        return Ok(());
    }
    let (status, report) = dispatch
        .post(
            "/api/admin/code/proposal".to_owned(),
            json!({ "replaced": before, "proposed": after }),
            "demo-check".to_owned(),
        )
        .await
        .map_err(invalid)?;
    // Every failure here is the model's to hear: a change that could not be checked is not shown either.
    if !(200..=299).contains(&status) {
        return Err(invalid(format!(
            "the runnable code could not be checked, so the change was not proposed: {}",
            super::admin_pack::fit(report, 300)
        )));
    }
    match report.pointer("/problem/why").and_then(Value::as_str) {
        Some(why) => Err(invalid(format!(
            "the runnable code did not pass its check, so the change was not proposed: {why}"
        ))),
        None => Ok(()),
    }
}

/// The document's text as it is saved now.
pub(super) async fn read_body(
    dispatch: &dyn AdminDispatch,
    slug: &str,
) -> Result<String, ToolError> {
    if !safe_segment(slug) {
        return Err(invalid("`slug` is not a document address"));
    }
    let (status, doc) = dispatch
        .get(format!("/api/admin/docs/{slug}"))
        .await
        .map_err(failed)?;
    match status {
        200..=299 => doc
            .get("body_markdown")
            .and_then(Value::as_str)
            .map(str::to_owned)
            .ok_or_else(|| failed("the document came back without its text")),
        404 => Err(invalid(format!("there is no document `{slug}`"))),
        _ => Err(failed(format!(
            "reading the document failed with status {status}"
        ))),
    }
}

/// [`refuse_failing_demo`] for one replaced passage of the draft at `slug`.
pub(super) async fn check_demo_of_passage(
    dispatch: &dyn AdminDispatch,
    slug: &str,
    quote: &str,
    replacement: &str,
) -> Result<(), ToolError> {
    let (_, doc) = dispatch
        .get(format!("/api/admin/docs/{slug}"))
        .await
        .map_err(failed)?;
    let Some(body) = doc.get("body_markdown").and_then(Value::as_str) else {
        return Err(failed("the draft came back without its text"));
    };
    refuse_failing_demo(dispatch, body, &body.replacen(quote, replacement, 1)).await
}

/// How a change ended.
#[derive(Debug, PartialEq, Eq)]
pub enum Applied {
    /// Saved. The journal row written with the save, when the call asked for one.
    Changed(Option<uuid::Uuid>),
    /// The post is live, so the edit was staged for the editor and nothing was saved.
    Staged,
    /// The draft already had it, so nothing was saved.
    AlreadyDone,
}

/// What appending `markdown` to `body` makes, and the exact text that was added (the separator included), so that taking
/// the added text away gives the body back. A draft that holds only blank lines becomes the new text.
pub(super) fn appended(body: &str, markdown: &str) -> (String, String) {
    let text = markdown.trim();
    if body.trim().is_empty() {
        return (text.to_owned(), text.to_owned());
    }
    let gap = if body.ends_with("\n\n") {
        ""
    } else if body.ends_with('\n') {
        "\n"
    } else {
        "\n\n"
    };
    let added = format!("{gap}{text}");
    (format!("{body}{added}"), added)
}

/// What an append would save, or `None` when the draft already ends with the text (a retry after the save went through).
/// Only a draft takes new text: a live or scheduled post is changed passage by passage, where each change can be staged.
async fn plan_append(
    dispatch: &dyn AdminDispatch,
    slug: &str,
    markdown: &str,
) -> Result<Option<(Value, String)>, ToolError> {
    if !safe_segment(slug) {
        return Err(invalid("`slug` is not a document address"));
    }
    if markdown.trim().is_empty() {
        return Err(invalid("`markdown` is empty; give the text to add"));
    }
    if markdown.chars().count() > MAX_APPEND_CHARS {
        return Err(invalid(format!(
            "that is more than {MAX_APPEND_CHARS} characters; add it in several calls, one section at a time"
        )));
    }
    let (status, doc) = dispatch
        .get(format!("/api/admin/docs/{slug}"))
        .await
        .map_err(failed)?;
    match status {
        200..=299 => {}
        404 => return Err(invalid(format!("there is no document `{slug}`"))),
        _ => {
            return Err(failed(format!(
                "reading the draft failed with status {status}"
            )));
        }
    }
    if doc.get("status").and_then(Value::as_str) != Some("draft") {
        return Err(invalid(format!(
            "`{slug}` is not a draft, so no text is added to it; propose changes to its passages with docs.replace_text"
        )));
    }
    let body = doc
        .get("body_markdown")
        .and_then(Value::as_str)
        .ok_or_else(|| failed("the draft came back without its text"))?;
    if body.trim_end().ends_with(markdown.trim()) {
        return Ok(None);
    }
    let (changed, added) = appended(body, markdown);
    let (unsafe_additions, broken, broken_before) = cpu::in_place(|| {
        (
            render::proposal::problems(body, &changed),
            render::lint::lint_directives(&changed),
            render::lint::lint_directives(body).len(),
        )
    });
    if !unsafe_additions.is_empty() {
        return Err(invalid(format!(
            "the text holds what a proposal may not: {}",
            unsafe_additions.join("; ")
        )));
    }
    if broken.len() > broken_before {
        let titles: Vec<&str> = broken.iter().map(|issue| issue.title.as_str()).collect();
        return Err(invalid(format!(
            "that text would leave the draft with a block problem ({}); nothing was added",
            titles.join("; ")
        )));
    }
    Ok(Some((save_request(&doc, changed), added)))
}

/// How many times a change is worked out again when the draft was saved by someone else between the read and the write.
pub(super) const SAVE_TRIES: usize = 8;

/// What the save route said to a change.
pub(super) enum Posted {
    Saved(Value),
    /// The draft was saved by someone else after it was read, so nothing was written: work the change out again.
    Moved,
}

/// Saves `request` as the assistant's run, with the journal note in the same transaction.
pub(super) async fn post_save(
    dispatch: &dyn AdminDispatch,
    mut request: Value,
    run: String,
    note: Option<Value>,
) -> Result<Posted, ToolError> {
    if let (Some(note), Some(fields)) = (note, request.as_object_mut()) {
        fields.insert("journal".to_owned(), note);
    }
    let (status, answer) = dispatch
        .post("/api/admin/docs".to_owned(), request, run)
        .await
        .map_err(failed)?;
    match status {
        200..=299 => Ok(Posted::Saved(answer)),
        412 => Ok(Posted::Moved),
        400 | 409 | 422 => Err(invalid(format!(
            "the editor refused the change: {}",
            super::admin_pack::fit(answer, 300)
        ))),
        _ => Err(failed(format!("saving failed with status {status}"))),
    }
}

/// What a tool says when every try found the draft saved by someone else.
pub(super) fn kept_moving() -> ToolError {
    failed("the draft kept being saved while this change was made, so nothing was changed")
}

fn changed_by(answer: &Value) -> Applied {
    Applied::Changed(
        answer
            .get("journal")
            .and_then(Value::as_str)
            .and_then(|id| id.parse().ok()),
    )
}

fn put_references(metadata: &mut Value, listed: &[Reference]) {
    metadata["references"] = json!(listed);
}

/// Lists `more` on the draft and returns the ones it did not have, as they are stored.
fn add_references(metadata: &mut Value, more: Vec<Reference>) -> Vec<Reference> {
    let mut listed = references_from_metadata(metadata);
    let mut added = Vec::new();
    for reference in more {
        let address = canonical_address(&reference.url);
        let known = listed
            .iter()
            .any(|known| canonical_address(&known.url) == address);
        // One the site would refuse is left out: the text around it is still worth saving.
        if let (false, true, Ok(reference)) = (
            known,
            listed.len() < MAX_REFERENCES,
            Reference::parse(reference),
        ) {
            listed.push(reference.clone());
            added.push(reference);
        }
    }
    if !added.is_empty() {
        put_references(metadata, &listed);
    }
    added
}

/// Takes `added` off the draft's list. One the owner has changed since is theirs and stays.
fn remove_references(metadata: &mut Value, added: &[Reference]) {
    if added.is_empty() {
        return;
    }
    let mut listed = references_from_metadata(metadata);
    listed.retain(|known| !added.contains(known));
    put_references(metadata, &listed);
}

/// What [`append_to_draft`] puts at the end of a draft.
#[derive(Default)]
pub struct Addition<'a> {
    pub markdown: &'a str,
    /// Joins the draft's list unless it has them.
    pub references: Vec<Reference>,
    /// The call that asked for it, when one did.
    pub call: Option<&'a str>,
    /// Whether it was written from pages strangers wrote and no one has read it yet. The draft then counts as imported.
    pub from_outside: bool,
}

/// Adds text to the end of a draft (its first text when it is empty) as the assistant's change, journaled for Undo.
/// Anything that writes new prose into a draft goes through this.
pub async fn append_to_draft(
    dispatch: &dyn AdminDispatch,
    slug: &str,
    addition: Addition<'_>,
    run: String,
) -> Result<Applied, ToolError> {
    for _ in 0..SAVE_TRIES {
        let Some((mut request, added)) = plan_append(dispatch, slug, addition.markdown).await?
        else {
            return Ok(Applied::AlreadyDone);
        };
        let metadata = &mut request["metadata"];
        let listed = add_references(metadata, addition.references.clone());
        if addition.from_outside {
            metadata[IMPORTED] = true.into();
        }
        let note = json!({ "made": {
            "call": addition.call,
            "tool": APPEND_TOOL_NAME,
            "target_kind": "document",
            "target_id": slug,
            "before": { "text": "" },
            "after": { "text": added, "references": listed, IMPORTED: addition.from_outside },
        } });
        if let Posted::Saved(answer) = post_save(dispatch, request, run.clone(), Some(note)).await?
        {
            return Ok(changed_by(&answer));
        }
    }
    Err(kept_moving())
}

/// Replaces `quote` with `replacement` in a draft and saves it as the owner on behalf of the assistant. `run` is what the
/// audit log shows as the actor's run.
///
/// `note` is what the journal says about the change; the save writes it in the same transaction as the document, so there is
/// never a change without its row, and a row that could not be written means the draft is left as it was.
pub async fn change_draft(
    dispatch: &dyn AdminDispatch,
    slug: &str,
    quote: &str,
    replacement: &str,
    run: String,
    note: Option<Value>,
) -> Result<Applied, ToolError> {
    for _ in 0..SAVE_TRIES {
        let request = match plan(dispatch, slug, quote, replacement, Writer::Assistant).await? {
            Plan::AlreadyDone => return Ok(Applied::AlreadyDone),
            Plan::Stage => return stage(dispatch, slug, quote, replacement, run).await,
            Plan::Save { request } => request,
        };
        if let Posted::Saved(answer) =
            post_save(dispatch, request, run.clone(), note.clone()).await?
        {
            return Ok(changed_by(&answer));
        }
    }
    Err(kept_moving())
}

/// Leaves the edit for the editor to show when it opens the post.
async fn stage(
    dispatch: &dyn AdminDispatch,
    slug: &str,
    quote: &str,
    replacement: &str,
    run: String,
) -> Result<Applied, ToolError> {
    let (status, answer) = dispatch
        .post(
            format!("/api/admin/docs/{slug}/staged"),
            json!({ "quote": quote, "replacement": replacement }),
            run,
        )
        .await
        .map_err(failed)?;
    match status {
        200..=299 => Ok(Applied::Staged),
        400 | 404 | 409 | 422 => Err(invalid(format!(
            "the edit could not be staged: {}",
            super::admin_pack::fit(answer, 300)
        ))),
        _ => Err(failed(format!("staging failed with status {status}"))),
    }
}

/// Swaps a journaled change's put-in words for the words that were there. It looks for the put-in words exactly once, so a
/// passage the owner has edited since is refused rather than overwritten.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
    key: Option<&str>,
) -> Result<Reversal, ToolError> {
    let text = |side: &Value| side.get("text").and_then(Value::as_str).map(str::to_owned);
    let (Some(put_in), Some(was)) = (text(&entry.after), text(&entry.before)) else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    // Redo of an append: taking the append back left no words to look for, so the same text goes on the end again.
    if entry.tool == APPEND_TOOL_NAME && put_in.is_empty() {
        return redo_append(dispatch, entry, key, &was).await;
    }
    if put_in.trim().is_empty() {
        return Ok(Reversal::Refused(
            "that change removed words, so there is nowhere to put them back; restore them from the draft's revision history"
                .to_owned(),
        ));
    }
    // The audit actor column is short: the run id alone fits, and the journal route's own audit row says it was an undo.
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    // The save takes the change back and writes its inverse row in one transaction (`SaveNote::Undo`).
    let note = json!({ "undo": { "entry": entry.id, "key": key } });
    for _ in 0..SAVE_TRIES {
        let planned = plan(dispatch, &entry.target_id, &put_in, &was, Writer::Undo).await;
        let mut request = match planned {
            Ok(Plan::Save { request }) => request,
            // The draft already reads as it did before: nothing to save, so only the journal needs to catch up.
            Ok(Plan::AlreadyDone) => return Ok(Reversal::Reversed { target: None }),
            Ok(Plan::Stage) => {
                return Ok(Reversal::Refused(format!(
                    "`{}` is not a draft any more, so nothing is put back in it; change it in the editor. Nothing was changed.",
                    entry.target_id
                )));
            }
            Err(error) => return refused(error),
        };
        // The journal keeps what an append listed the way a draft's metadata does.
        remove_references(
            &mut request["metadata"],
            &references_from_metadata(&entry.after),
        );
        match post_save(dispatch, request, run.clone(), Some(note.clone())).await {
            Ok(Posted::Saved(_)) => return Ok(Reversal::Noted),
            Ok(Posted::Moved) => {}
            Err(error) => return refused(error),
        }
    }
    Err(kept_moving())
}

/// What cannot be put back is not the model's to retry: the owner is told what is in the way and nothing was overwritten.
fn refused(error: ToolError) -> Result<Reversal, ToolError> {
    if error.class != ToolErrorClass::InvalidInput {
        return Err(error);
    }
    Ok(Reversal::Refused(format!(
        "{}. Nothing was changed.",
        error.message.trim_end_matches('.')
    )))
}

async fn redo_append(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
    key: Option<&str>,
    added: &str,
) -> Result<Reversal, ToolError> {
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    let note = json!({ "undo": { "entry": entry.id, "key": key } });
    for _ in 0..SAVE_TRIES {
        let mut request = match plan_append(dispatch, &entry.target_id, added).await {
            Ok(Some((request, _))) => request,
            Ok(None) => return Ok(Reversal::Reversed { target: None }),
            Err(error) => return refused(error),
        };
        let metadata = &mut request["metadata"];
        add_references(metadata, references_from_metadata(&entry.before));
        if entry.before[IMPORTED] == true {
            metadata[IMPORTED] = true.into();
        }
        if let Posted::Saved(_) =
            post_save(dispatch, request, run.clone(), Some(note.clone())).await?
        {
            return Ok(Reversal::Noted);
        }
    }
    Err(kept_moving())
}

/// The tool that writes new text at the end of a draft, an empty one included.
pub const APPEND_TOOL_NAME: &str = "docs.append_text";

struct AppendText {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

#[derive(Deserialize)]
struct AppendArgs {
    slug: String,
    markdown: String,
}

impl Tool for AppendText {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move {
            let args = AppendArgs::deserialize(args).map_err(|error| invalid(error.to_string()))?;
            match plan_append(&*self.dispatch, &args.slug, &args.markdown).await? {
                // All of it is new, so every runnable block in it is one this change writes.
                Some((_, added)) => refuse_failing_demo(&*self.dispatch, "", &added).await,
                None => Err(invalid(
                    "the draft already ends with that text; there is nothing to add",
                )),
            }
        })
    }

    /// The text as part of the whole draft: a heading level or a block is only wrong next to what is before it.
    fn review<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Vec<Finding>> {
        Box::pin(async move {
            let Ok(args) = AppendArgs::deserialize(args) else {
                return Vec::new();
            };
            let Ok(body) = read_body(&*self.dispatch, &args.slug).await else {
                return Vec::new();
            };
            let after = appended(&body, &args.markdown).0;
            findings_of_change(body, after).await
        })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: AppendArgs =
                serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
            let applied = append_to_draft(
                &*self.dispatch,
                &args.slug,
                Addition {
                    markdown: &args.markdown,
                    call: Some(context.call.as_str()),
                    ..Addition::default()
                },
                context.run.0.to_string(),
            )
            .await?;
            Ok(ToolOutput::content(match applied {
                Applied::Changed(journal) => {
                    json!({ "changed": true, "slug": args.slug, "journal": journal })
                }
                _ => json!({ "changed": false, "note": "the draft already ends with that text" }),
            }))
        })
    }
}

impl Tool for ReplaceText {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    /// The owner is shown the change only when it can be made: the draft exists, is a draft, and has the words once.
    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move {
            let args = Args::parse(args.clone())?;
            match plan_change(&*self.dispatch, &args.slug, &args.quote, &args.replacement).await? {
                Plan::Save { .. } | Plan::Stage => {
                    check_demo_of_passage(
                        &*self.dispatch,
                        &args.slug,
                        &args.quote,
                        &args.replacement,
                    )
                    .await
                }
                Plan::AlreadyDone => Err(invalid(
                    "the draft already has the replacement; there is nothing to change",
                )),
            }
        })
    }

    /// The change as part of the whole document, not only the passage.
    fn review<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Vec<Finding>> {
        Box::pin(async move {
            let Ok(args) = Args::parse(args.clone()) else {
                return Vec::new();
            };
            let Ok(body) = read_body(&*self.dispatch, &args.slug).await else {
                return Vec::new();
            };
            let after = body.replacen(&args.quote, &args.replacement, 1);
            findings_of_change(body, after).await
        })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args = Args::parse(args)?;
            let note = json!({ "made": {
                "call": context.call.as_str(),
                "tool": TOOL_NAME,
                "target_kind": "document",
                "target_id": args.slug,
                "before": { "text": args.quote },
                "after": { "text": args.replacement },
            } });
            let applied = change_draft(
                &*self.dispatch,
                &args.slug,
                &args.quote,
                &args.replacement,
                context.run.0.to_string(),
                Some(note),
            )
            .await?;
            if applied == Applied::Staged {
                return Ok(ToolOutput::content(json!({
                    "changed": false,
                    "staged": true,
                    "slug": args.slug,
                    "note": "the post is live, so nothing was saved; the edit waits in the editor for the owner to apply and save"
                })));
            }
            let Applied::Changed(journal) = applied else {
                return Ok(ToolOutput::content(
                    json!({ "changed": false, "note": "the draft already has the replacement" }),
                ));
            };
            Ok(ToolOutput::content(
                json!({ "changed": true, "slug": args.slug, "journal": journal }),
            ))
        })
    }
}

/// The reason a change of a draft carries for the owner, who reads it beside the change (`docs/redesign/ReadFinished.html`).
pub(super) fn why_property() -> Value {
    json!({ "type": "string", "description": "One short sentence for the owner on why the change is better, with its source when it corrects a fact" })
}

/// The tool that leaves the same change as a stored proposal instead of asking for a card.
pub const PROPOSE_TOOL_NAME: &str = "docs.propose_replace_text";

struct ProposeText {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

#[derive(Deserialize)]
struct ProposeArgs {
    slug: String,
    quote: String,
    replacement: String,
    #[serde(default)]
    why: Option<String>,
}

impl Tool for ProposeText {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: ProposeArgs =
                serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
            if !safe_segment(&args.slug) {
                return Err(invalid("`slug` is not a document address"));
            }
            let (status, answer) = self
                .dispatch
                .post(
                    "/api/admin/agent/proposals".to_owned(),
                    json!({
                        "slug": args.slug,
                        "quote": args.quote,
                        "replacement": args.replacement,
                        "why": args.why,
                    }),
                    context.run.0.to_string(),
                )
                .await
                .map_err(failed)?;
            match status {
                200..=299 => Ok(ToolOutput::content(json!({
                    "proposed": true,
                    "id": answer.get("id"),
                    "note": "kept in the owner's inbox; nothing was changed. Do not wait for an answer."
                }))),
                400 | 404 | 409 | 422 => Err(invalid(format!(
                    "the proposal was refused: {}",
                    super::admin_pack::fit(answer, 300)
                ))),
                _ => Err(failed(format!(
                    "keeping the proposal failed with status {status}"
                ))),
            }
        })
    }
}

/// The pack's tools, ready to register.
pub fn tools(dispatch: Arc<dyn AdminDispatch>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    let propose = ProposeText {
        descriptor: ToolDescriptor {
            name: ToolName::new(PROPOSE_TOOL_NAME)?,
            description: "Leaves a proposal to change one passage in the owner's inbox and goes on: nothing is changed, no \
                          card is shown and you do not wait. Use it when no one is there to answer (a routine running in the \
                          background), or when you have several small changes to suggest. The owner reads each in the inbox and \
                          accepts or discards it. Read the document first (admin.read docs.get) and copy `quote` exactly, with \
                          enough neighbouring words that it appears once; `why` is one line the owner reads."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "slug": { "type": "string", "description": "The document's slug" },
                    "quote": { "type": "string", "description": "The exact words to replace, copied character for character" },
                    "replacement": { "type": "string", "description": "What to put in their place (empty to delete the passage)" },
                    "why": { "type": "string", "description": "One line on why, for the owner" }
                },
                "required": ["slug", "quote", "replacement"]
            }),
            effect: EffectClass::Propose,
            site: Site::Server,
            timeout_ms: TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Keyed,
            requires_owner: false,
            owner_when_tainted: false,
        },
        dispatch: dispatch.clone(),
    };
    let replace = ReplaceText {
        descriptor: ToolDescriptor {
            name: ToolName::new(TOOL_NAME)?,
            description: "Proposes changing one passage: the exact words to replace and what to put there. The owner sees \
                          both and must allow it. On a draft it is saved; on a live or scheduled post nothing is saved, the edit \
                          waits in the editor as a card the owner applies and saves. Read the draft first (admin.read docs.get) and copy \
                          `quote` exactly, with enough neighbouring words that it appears once. One small change per call, \
                          for a sentence or a short paragraph."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "slug": { "type": "string", "description": "The draft's slug" },
                    "quote": { "type": "string", "description": "The exact words in the draft to replace, copied character for character" },
                    "replacement": { "type": "string", "description": "What to put in their place (empty to delete the passage)" },
                    "why": why_property()
                },
                "required": ["slug", "quote", "replacement"]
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
    };
    let append = AppendText {
        descriptor: ToolDescriptor {
            name: ToolName::new(APPEND_TOOL_NAME)?,
            description: "Writes new Markdown at the end of a draft, and the first text of an empty one. Use it whenever \
                          the owner asks you to write something into a draft that has no words to replace: an opening, a \
                          new section, a whole post. Headings, code fences and ::: blocks are fine (editor.describe_directive \
                          says what each block takes). Add one section per call, under about 1,200 words, and call it \
                          again for the next. Never invent the owner's own experiences, numbers or opinions: leave \
                          `TODO: you` where one is needed. The owner sees the text and must allow it; it works only on \
                          drafts that have an address."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "slug": { "type": "string", "description": "The draft's slug" },
                    "markdown": { "type": "string", "description": "The Markdown to add at the end" },
                    "why": why_property()
                },
                "required": ["slug", "markdown"]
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
    };
    Ok(vec![Arc::new(replace), Arc::new(propose), Arc::new(append)])
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicUsize, Ordering};

    use super::*;
    use crate::infra::agent::admin_pack::WriteVerb;
    use agent_core::{CallId, RunId};
    use std::sync::Mutex;

    #[test]
    fn replaces_the_one_place_the_words_appear() {
        let changed = replace_once(
            "A cache is fast. A disk is slow.",
            "A disk is slow.",
            "A disk is slower.",
        );
        assert_eq!(changed.as_deref(), Ok("A cache is fast. A disk is slower."));
    }

    #[test]
    fn refuses_words_that_are_not_there_that_appear_twice_or_do_not_change() {
        assert_eq!(
            replace_once("one two", "three", "x"),
            Err(Refusal::NotFound)
        );
        assert_eq!(
            replace_once(":::callout tip \"Mind\"", r#":::callout tip \"Mind\""#, "x"),
            Err(Refusal::OverEscaped)
        );
        assert_eq!(replace_once("ab ab", "ab", "x"), Err(Refusal::Ambiguous(2)));
        assert_eq!(replace_once("one", "one", "one"), Err(Refusal::Unchanged));
        assert_eq!(replace_once("one", "  ", "x"), Err(Refusal::EmptyQuote));
        assert_eq!(
            replace_once("x", &"y".repeat(MAX_EDIT_CHARS + 1), "z"),
            Err(Refusal::TooLong)
        );
    }

    #[test]
    fn a_draft_with_no_summary_yet_is_saved_with_an_empty_one() {
        let doc = json!({ "slug": "wal", "kind": "post", "title": "WAL", "summary": null, "status": "draft" });
        assert_eq!(save_request(&doc, "new".to_owned())["summary"], "");
    }

    #[test]
    fn a_save_request_carries_everything_but_the_body_over_unchanged() {
        let doc = json!({
            "slug": "wal", "kind": "post", "title": "WAL", "summary": "s", "status": "draft",
            "scheduled_at": null, "body_markdown": "old", "cover_image": "c.png",
            "series": { "slug": "db", "name": "DB", "part": 2, "label": null },
            "metadata": { "tags": ["db"] }, "featured": true
        });
        let request = save_request(&doc, "new".to_owned());
        assert_eq!(request["body"], "new");
        assert_eq!(request["title"], "WAL");
        assert_eq!(
            request["series"],
            json!({ "name": "DB", "part": 2, "label": null })
        );
        assert_eq!(request["metadata"], json!({ "tags": ["db"] }));
        assert!(
            request.get("featured").is_none(),
            "the featured list is left alone"
        );
    }

    struct Fake {
        doc: Value,
        saved: Mutex<Vec<(String, Value, String)>>,
        /// What every change answers, the sandbox's report included.
        answer: Value,
        /// How many saves are refused because the draft was saved by someone else first.
        moved: AtomicUsize,
    }

    impl AdminDispatch for Fake {
        fn get(&self, _uri: String) -> BoxFuture<'_, Result<(u16, Value), String>> {
            let doc = self.doc.clone();
            Box::pin(async move { Ok((200, doc)) })
        }

        fn write(
            &self,
            _verb: WriteVerb,
            uri: String,
            body: Option<Value>,
            run: String,
        ) -> BoxFuture<'_, Result<(u16, Value), String>> {
            if let Ok(mut saved) = self.saved.lock() {
                saved.push((uri, body.unwrap_or(Value::Null), run));
            }
            let status = self
                .moved
                .try_update(Ordering::SeqCst, Ordering::SeqCst, |left| {
                    left.checked_sub(1)
                })
                .map_or(200, |_| 412);
            let answer = self.answer.clone();
            Box::pin(async move { Ok((status, answer)) })
        }
    }

    fn draft(status: &str, body: &str) -> Arc<Fake> {
        Arc::new(Fake {
            doc: json!({ "slug": "wal", "kind": "post", "title": "WAL", "summary": "", "status": status,
                "scheduled_at": null, "body_markdown": body, "cover_image": null, "series": null, "metadata": {} }),
            saved: Mutex::new(Vec::new()),
            answer: json!({}),
            moved: AtomicUsize::new(0),
        })
    }

    #[tokio::test]
    async fn a_change_that_writes_a_failing_demo_is_answered_to_the_model_instead_of_asked() {
        let report = json!({ "ran": 0, "problem": { "kind": "fails", "why": "it panicked" } });
        let mut fake = Arc::into_inner(draft("draft", "Run it.")).expect("one owner");
        fake.answer = report;
        let fake = Arc::new(fake);
        let tools = tools(fake.clone()).expect("tools");
        let demo = "Run it.\n\n```sh run=\"true\"\nfalse\n```";

        let refused = tools[0]
            .preflight(&json!({ "slug": "wal", "quote": "Run it.", "replacement": demo }))
            .await;
        let words = tools[0]
            .preflight(&json!({ "slug": "wal", "quote": "Run it.", "replacement": "Run this." }))
            .await;

        assert!(refused.is_err_and(|error| {
            error.class == ToolErrorClass::InvalidInput && error.message.contains("it panicked")
        }));
        assert!(words.is_ok(), "words alone are not sent to the sandbox");
        let posted = fake.saved.lock().expect("lock");
        assert_eq!(posted.len(), 1);
        assert_eq!(posted[0].0, "/api/admin/code/proposal");
    }

    fn context() -> ToolContext {
        ToolContext::detached(
            RunId(uuid::Uuid::nil()),
            CallId::new("c1").expect("id"),
            "k".into(),
        )
    }

    async fn call(
        fake: &Arc<Fake>,
        quote: &str,
        replacement: &str,
    ) -> Result<ToolOutput, ToolError> {
        let tools = tools(fake.clone()).expect("tools");
        tools[0]
            .call(
                context(),
                json!({ "slug": "wal", "quote": quote, "replacement": replacement }),
            )
            .await
    }

    #[tokio::test]
    async fn a_refused_undo_says_in_the_owners_words_what_is_in_the_way() {
        let fake = draft("draft", "I rewrote this line myself.");
        let entry = journal::Entry {
            id: uuid::Uuid::nil(),
            run_id: None,
            call_id: None,
            actor: "assistant".to_owned(),
            tool: TOOL_NAME.to_owned(),
            target_kind: "document".to_owned(),
            target_id: "wal".to_owned(),
            before: json!({ "text": "Then the page." }),
            after: json!({ "text": "Then the data page." }),
            state: "applied".to_owned(),
            parent_id: None,
            revision_id: None,
            created_at: time::OffsetDateTime::UNIX_EPOCH,
        };
        let Ok(Reversal::Refused(reason)) = reverse(&*fake, &entry, None).await else {
            panic!("an edited passage is not overwritten");
        };
        assert_eq!(
            reason,
            "you edited this passage since, so your words were not overwritten. Nothing was changed."
        );
        assert!(fake.saved.lock().expect("lock").is_empty());
    }

    #[tokio::test]
    async fn saves_the_changed_draft_as_the_assistants_run() {
        let fake = draft("draft", "The log is written first. Then the page.");
        call(&fake, "Then the page.", "Then the data page.")
            .await
            .expect("saved");
        let saved = fake.saved.lock().expect("lock");
        assert_eq!(saved.len(), 1);
        assert_eq!(saved[0].0, "/api/admin/docs");
        assert_eq!(
            saved[0].1["body"],
            "The log is written first. Then the data page."
        );
        assert_eq!(saved[0].2, uuid::Uuid::nil().to_string());
        // The journal row travels with the save, so the route writes both in one transaction.
        assert_eq!(
            saved[0].1["journal"],
            json!({ "made": {
                "tool": "docs.replace_text",
                "call": "c1",
                "target_kind": "document",
                "target_id": "wal",
                "before": { "text": "Then the page." },
                "after": { "text": "Then the data page." },
            } })
        );
    }

    #[tokio::test]
    async fn a_draft_saved_by_someone_else_meanwhile_is_read_again_and_the_change_redone() {
        let fake = draft("draft", "The log is written first. Then the page.");
        fake.moved.store(1, Ordering::SeqCst);
        let out = call(&fake, "Then the page.", "Then the data page.")
            .await
            .expect("saved on the second try");
        assert_eq!(out.content["changed"], true);
        assert_eq!(fake.saved.lock().expect("lock").len(), 2);
    }

    #[tokio::test]
    async fn a_draft_that_never_stops_moving_is_left_alone_and_the_change_fails() {
        let fake = draft("draft", "The log is written first. Then the page.");
        fake.moved.store(usize::MAX, Ordering::SeqCst);
        let error = call(&fake, "Then the page.", "Then the data page.")
            .await
            .expect_err("gave up");
        assert_eq!(error.class, ToolErrorClass::Failed);
        assert_eq!(fake.saved.lock().expect("lock").len(), SAVE_TRIES);
    }

    #[tokio::test]
    async fn an_edit_to_a_live_post_is_staged_for_the_editor_and_never_saved() {
        let fake = draft("published", "The log is written first. Then the page.");
        let out = call(&fake, "Then the page.", "Then the data page.")
            .await
            .expect("staged");
        assert_eq!(out.content["staged"], true);
        assert_eq!(out.content["changed"], false);
        let saved = fake.saved.lock().expect("lock");
        assert_eq!(saved.len(), 1);
        assert_eq!(saved[0].0, "/api/admin/docs/wal/staged");
        assert_eq!(
            saved[0].1,
            json!({ "quote": "Then the page.", "replacement": "Then the data page." })
        );
    }

    #[tokio::test]
    async fn a_change_that_would_run_script_or_call_another_site_is_never_saved_or_staged() {
        for status in ["draft", "published"] {
            let fake = draft(status, "The log is written first.");
            for replacement in [
                "<script>fetch('/x')</script>",
                "![](https://evil.example/?q=x)",
            ] {
                let error = call(&fake, "The log", replacement)
                    .await
                    .expect_err("refused");
                assert_eq!(error.class, ToolErrorClass::InvalidInput);
                assert!(
                    error.message.contains("a proposal may not"),
                    "{}",
                    error.message
                );
            }
            assert!(fake.saved.lock().expect("lock").is_empty());
        }
    }

    #[tokio::test]
    async fn a_live_post_edit_that_matches_nothing_is_refused_before_it_is_staged() {
        let fake = draft("published", "The log is written first.");
        let error = call(&fake, "no such words", "other")
            .await
            .expect_err("refused");
        assert_eq!(error.class, ToolErrorClass::InvalidInput);
        assert!(fake.saved.lock().expect("lock").is_empty());
    }

    #[tokio::test]
    async fn a_retry_after_the_change_was_saved_saves_nothing_twice() {
        let fake = draft("draft", "The log is written first. Then the data page.");
        let out = call(&fake, "Then the page.", "Then the data page.")
            .await
            .expect("done");
        assert!(
            out.content.to_string().contains("already"),
            "{:?}",
            out.content
        );
        assert!(fake.saved.lock().expect("lock").is_empty());
    }

    #[tokio::test]
    async fn the_owner_is_not_asked_about_a_change_that_cannot_be_made() {
        let fake = draft("draft", "The log is written first.");
        let tools = tools(fake.clone()).expect("tools");
        let missing = json!({ "slug": "wal", "quote": "not in the draft", "replacement": "x" });
        let error = tools[0]
            .preflight(&missing)
            .await
            .expect_err("refused before asking");
        assert_eq!(error.class, ToolErrorClass::InvalidInput);
        assert!(
            error.message.contains("not in the draft exactly"),
            "{}",
            error.message
        );
        let fine =
            json!({ "slug": "wal", "quote": "written first", "replacement": "written ahead" });
        assert!(tools[0].preflight(&fine).await.is_ok());
        assert!(
            fake.saved.lock().expect("lock").is_empty(),
            "checking saves nothing"
        );
    }

    async fn append(fake: &Arc<Fake>, markdown: &str) -> Result<ToolOutput, ToolError> {
        let tools = tools(fake.clone()).expect("tools");
        let tool = tools
            .iter()
            .find(|tool| tool.descriptor().name.as_str() == APPEND_TOOL_NAME)
            .expect("the append tool");
        assert!(tool.descriptor().requires_owner);
        tool.call(context(), json!({ "slug": "wal", "markdown": markdown }))
            .await
    }

    #[tokio::test]
    async fn new_text_with_a_failing_demo_is_answered_to_the_model_instead_of_asked() {
        let report = json!({ "ran": 0, "problem": { "kind": "fails", "why": "it panicked" } });
        let mut fake = Arc::into_inner(draft("draft", "")).expect("one owner");
        fake.answer = report;
        let tools = tools(Arc::new(fake)).expect("tools");
        let tool = tools
            .iter()
            .find(|tool| tool.descriptor().name.as_str() == APPEND_TOOL_NAME)
            .expect("the append tool");

        let refused = tool
            .preflight(&json!({ "slug": "wal", "markdown": "```sh run=\"true\"\nfalse\n```" }))
            .await;

        assert!(refused.is_err_and(|error| error.message.contains("it panicked")));
    }

    #[tokio::test]
    async fn writes_the_first_text_into_an_empty_draft() {
        for empty in ["", "\n\n"] {
            let fake = draft("draft", empty);
            append(&fake, "## The log\n\nIt is written first.\n")
                .await
                .expect("saved");
            let saved = fake.saved.lock().expect("lock");
            assert_eq!(saved[0].1["body"], "## The log\n\nIt is written first.");
            assert_eq!(saved[0].1["journal"]["made"]["tool"], APPEND_TOOL_NAME);
            assert_eq!(saved[0].1["journal"]["made"]["before"]["text"], "");
        }
    }

    #[tokio::test]
    async fn adds_after_what_is_there_with_one_blank_line() {
        for body in ["Intro.", "Intro.\n", "Intro.\n\n"] {
            let fake = draft("draft", body);
            append(&fake, "## Next").await.expect("saved");
            let saved = fake.saved.lock().expect("lock");
            assert_eq!(saved[0].1["body"], "Intro.\n\n## Next");
            let added = saved[0].1["journal"]["made"]["after"]["text"]
                .as_str()
                .expect("added");
            assert_eq!(
                format!("{body}{added}"),
                "Intro.\n\n## Next",
                "taking `added` away gives the draft back exactly"
            );
        }
    }

    #[tokio::test]
    async fn a_retried_append_is_not_written_twice() {
        let fake = draft("draft", "Intro.\n\n## Next");
        let out = append(&fake, "## Next").await.expect("done");
        assert_eq!(out.content["changed"], false);
        assert!(fake.saved.lock().expect("lock").is_empty());
    }

    #[tokio::test]
    async fn nothing_is_added_to_a_live_post_or_that_runs_script_or_breaks_a_block() {
        for (status, markdown) in [
            ("published", "More."),
            ("scheduled", "More."),
            ("draft", "<script>fetch('/x')</script>"),
            ("draft", ":::nosuchblock\ntext\n:::"),
            ("draft", "   "),
        ] {
            let fake = draft(status, "Intro.");
            let error = append(&fake, markdown).await.expect_err("refused");
            assert_eq!(error.class, ToolErrorClass::InvalidInput, "{markdown}");
            assert!(fake.saved.lock().expect("lock").is_empty(), "{markdown}");
        }
    }

    #[tokio::test]
    async fn the_tool_waits_for_the_owner() {
        let tools = tools(draft("draft", "")).expect("tools");
        assert!(tools[0].descriptor().requires_owner);
        assert_eq!(tools[0].descriptor().effect, EffectClass::Propose);
    }
}
