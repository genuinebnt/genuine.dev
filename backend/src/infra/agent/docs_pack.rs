//! The `docs` pack (docs/AGENT-PLAN.md §60 batch 2, tier T1): `docs.replace_text` changes one passage of a draft. It needs
//! the owner's yes on every call, so the Allow card in the chat is the owner's press: it shows the words that go and the
//! words that replace them, and nothing is saved until it is allowed. The change is saved through the same route the
//! editor saves through, so validation, revisions and the change log are the ones every save gets, and the audit log names
//! the assistant's run as the actor.
//!
//! Only drafts. A published or scheduled post is staged through a working copy (§39), which does not exist yet, so the
//! tool says so and the owner makes that edit in the editor.

use std::sync::Arc;

use agent_core::{
    EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolErrorClass, ToolName,
};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};

use super::admin_ops::safe_segment;
use super::admin_pack::AdminDispatch;
use super::journal;
use super::undo::Reversal;

const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;
/// The longest passage or replacement the model may type in one call; a larger change is a rewrite for the editor's block diff.
const MAX_TEXT_CHARS: usize = 4_000;
/// The longest stretch one save may swap: what a staged edit holds, since a drawing compiled here is longer than anything typed.
const MAX_EDIT_CHARS: usize = 20_000;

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
            Self::Ambiguous(count) => write!(
                f,
                "`quote` appears {count} times in the draft; add a few neighbouring words so it matches once"
            ),
            Self::Unchanged => write!(f, "`replacement` is the same as `quote`"),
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
        "summary": doc.get("summary"),
        "status": doc.get("status"),
        "scheduled_at": doc.get("scheduled_at"),
        "body": body,
        "cover_image": doc.get("cover_image"),
        "series": series,
        "metadata": doc.get("metadata").cloned().unwrap_or_else(|| json!({})),
        "author": "assistant",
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
    let changed =
        replace_once(body, quote, replacement).map_err(|refusal| invalid(refusal.to_string()))?;
    if writer == Writer::Assistant {
        let added = render::proposal::problems(body, &changed);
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

/// Replaces `quote` with `replacement` in a draft and saves it as the owner on behalf of the assistant. `run` is what the
/// audit log shows as the actor's run. Undo is this with the two texts swapped.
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
    writer: Writer,
) -> Result<Applied, ToolError> {
    let mut request = match plan(dispatch, slug, quote, replacement, writer).await? {
        Plan::AlreadyDone => return Ok(Applied::AlreadyDone),
        Plan::Stage if writer == Writer::Assistant => {
            return stage(dispatch, slug, quote, replacement, run).await;
        }
        Plan::Stage => {
            return Err(invalid(format!(
                "`{slug}` is not a draft any more, so nothing is put back in it; change it in the editor"
            )));
        }
        Plan::Save { request } => request,
    };
    if let (Some(note), Some(fields)) = (note, request.as_object_mut()) {
        fields.insert("journal".to_owned(), note);
    }
    let (status, answer) = dispatch
        .post("/api/admin/docs".to_owned(), request, run)
        .await
        .map_err(failed)?;
    match status {
        200..=299 => Ok(Applied::Changed(
            answer
                .get("journal")
                .and_then(Value::as_str)
                .and_then(|id| id.parse().ok()),
        )),
        400 | 409 | 422 => Err(invalid(format!(
            "the editor refused the change: {}",
            super::admin_pack::fit(answer, 300)
        ))),
        _ => Err(failed(format!("saving failed with status {status}"))),
    }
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
    match change_draft(
        dispatch,
        &entry.target_id,
        &put_in,
        &was,
        run,
        Some(note),
        Writer::Undo,
    )
    .await
    {
        Ok(Applied::Changed(_)) => Ok(Reversal::Noted),
        // An undo is never staged; were it ever, nothing was put back.
        Ok(Applied::Staged) => Ok(Reversal::Refused(
            "the post is live, so nothing was put back. Nothing was changed".to_owned(),
        )),
        // The draft already reads as it did before: nothing to save, so only the journal needs to catch up.
        Ok(Applied::AlreadyDone) => Ok(Reversal::Reversed { target: None }),
        // Not the model's to retry: the owner is told what is in the way and nothing was overwritten.
        Err(error) if error.class == ToolErrorClass::InvalidInput => {
            Ok(Reversal::Refused(format!(
                "{}. Nothing was changed.",
                error.message.trim_end_matches('.')
            )))
        }
        Err(error) => Err(error),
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
                Plan::Save { .. } | Plan::Stage => Ok(()),
                Plan::AlreadyDone => Err(invalid(
                    "the draft already has the replacement; there is nothing to change",
                )),
            }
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
                Writer::Assistant,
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
                    "replacement": { "type": "string", "description": "What to put in their place (empty to delete the passage)" }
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
        dispatch,
    };
    Ok(vec![Arc::new(replace), Arc::new(propose)])
}

#[cfg(test)]
mod tests {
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
        assert_eq!(replace_once("ab ab", "ab", "x"), Err(Refusal::Ambiguous(2)));
        assert_eq!(replace_once("one", "one", "one"), Err(Refusal::Unchanged));
        assert_eq!(replace_once("one", "  ", "x"), Err(Refusal::EmptyQuote));
        assert_eq!(
            replace_once("x", &"y".repeat(MAX_EDIT_CHARS + 1), "z"),
            Err(Refusal::TooLong)
        );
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
            Box::pin(async { Ok((200, json!({}))) })
        }
    }

    fn draft(status: &str, body: &str) -> Arc<Fake> {
        Arc::new(Fake {
            doc: json!({ "slug": "wal", "kind": "post", "title": "WAL", "summary": "", "status": status,
                "scheduled_at": null, "body_markdown": body, "cover_image": null, "series": null, "metadata": {} }),
            saved: Mutex::new(Vec::new()),
        })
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
                "target_kind": "document",
                "target_id": "wal",
                "before": { "text": "Then the page." },
                "after": { "text": "Then the data page." },
            } })
        );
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

    #[tokio::test]
    async fn the_tool_waits_for_the_owner() {
        let tools = tools(draft("draft", "")).expect("tools");
        assert!(tools[0].descriptor().requires_owner);
        assert_eq!(tools[0].descriptor().effect, EffectClass::Propose);
    }
}
