//! The metadata tool (docs/AGENT-PLAN.md §2 `propose_metadata`, tier T1): `docs.set_metadata` changes a draft's title,
//! summary, tags and the alt text of its images in one proposal. The owner sees the before and after on the Allow card and
//! nothing is saved until it is allowed. It goes through the editor's save route, so validation, revisions and the change
//! log are the ones every save gets, and it is journaled: undone, the fields are what they were, unless the owner has
//! changed them since.
//!
//! Drafts only. A live post's title and summary are what readers and search see, so changing them is the owner's call in the
//! editor's Metadata card, which measures each field and shows the result before it is published.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Map, Value, json};

use super::admin_ops::safe_segment;
use super::admin_pack::{AdminDispatch, fit};
use super::docs_pack::{failed, invalid, save_request};
use super::journal;
use super::undo::Reversal;

pub const SET: &str = "docs.set_metadata";

const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;
const TITLE_MAX: usize = 200;
const SUMMARY_MAX: usize = 400;
const TAGS_MAX: usize = 12;
const TAG_MAX: usize = 40;
const ALT_MAX: usize = 300;

#[derive(Deserialize)]
struct Args {
    slug: String,
    title: Option<String>,
    summary: Option<String>,
    tags: Option<Vec<String>>,
    alt_text: Option<Vec<AltText>>,
}

#[derive(Deserialize, Clone)]
struct AltText {
    src: String,
    alt: String,
}

/// The fields a proposal touches, as they are or as they would be. A field the call leaves out is `None` on both sides.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct Fields {
    title: Option<String>,
    summary: Option<String>,
    tags: Option<Vec<String>>,
    alts: Option<Vec<(String, String)>>,
}

impl Fields {
    fn to_json(&self) -> Value {
        let mut out = Map::new();
        if let Some(title) = &self.title {
            out.insert("title".into(), json!(title));
        }
        if let Some(summary) = &self.summary {
            out.insert("summary".into(), json!(summary));
        }
        if let Some(tags) = &self.tags {
            out.insert("tag_list".into(), json!(tags));
        }
        if let Some(alts) = &self.alts {
            out.insert(
                "alts".into(),
                json!(
                    alts.iter()
                        .map(|(src, alt)| json!({ "src": src, "alt": alt }))
                        .collect::<Vec<_>>()
                ),
            );
        }
        Value::Object(out)
    }

    fn from_json(side: &Value) -> Option<Self> {
        let text = |key: &str| side.get(key).and_then(Value::as_str).map(str::to_owned);
        let tags = side.get("tag_list").and_then(Value::as_array).map(|list| {
            list.iter()
                .filter_map(|tag| tag.as_str().map(str::to_owned))
                .collect()
        });
        let alts = side.get("alts").and_then(Value::as_array).map(|list| {
            list.iter()
                .filter_map(|one| {
                    Some((
                        one.get("src")?.as_str()?.to_owned(),
                        one.get("alt")?.as_str()?.to_owned(),
                    ))
                })
                .collect()
        });
        let fields = Self {
            title: text("title"),
            summary: text("summary"),
            tags,
            alts,
        };
        (fields != Self::default()).then_some(fields)
    }
}

/// One image's alt text in Markdown, found by its address. Every `![alt](src)` is looked at; an address that is not there,
/// or is there twice, is refused so the change is never a guess about which picture was meant.
fn image_alt(body: &str, src: &str) -> Result<(usize, usize, String), String> {
    let mut found = Vec::new();
    let mut at = 0;
    while let Some(start) = body[at..].find("![").map(|offset| offset + at) {
        let alt_start = start + 2;
        let Some(close) = body[alt_start..]
            .find("](")
            .map(|offset| offset + alt_start)
        else {
            break;
        };
        let target_start = close + 2;
        let target_end = body[target_start..]
            .find(')')
            .map_or(body.len(), |offset| offset + target_start);
        let target = body[target_start..target_end]
            .split_whitespace()
            .next()
            .unwrap_or("");
        if target == src && !body[alt_start..close].contains('\n') {
            found.push((alt_start, close, body[alt_start..close].to_owned()));
        }
        at = target_end.max(alt_start);
    }
    match found.len() {
        0 => Err(format!(
            "there is no image at `{src}` in the draft; copy the address exactly"
        )),
        1 => Ok(found.remove(0)),
        count => Err(format!(
            "`{src}` is used by {count} images; change those in the editor"
        )),
    }
}

fn with_alt(body: &str, src: &str, alt: &str) -> Result<(String, String), String> {
    let (from, to, was) = image_alt(body, src)?;
    Ok((format!("{}{alt}{}", &body[..from], &body[to..]), was))
}

fn clean_tags(tags: &[String]) -> Result<Vec<String>, ToolError> {
    let mut out: Vec<String> = Vec::new();
    for tag in tags {
        let tag = tag.trim().trim_start_matches('#').to_lowercase();
        if tag.is_empty() || out.contains(&tag) {
            continue;
        }
        if tag.chars().count() > TAG_MAX || tag.contains(',') {
            return Err(invalid(format!(
                "the tag `{tag}` is too long or holds a comma; a tag is at most {TAG_MAX} characters"
            )));
        }
        out.push(tag);
    }
    if out.len() > TAGS_MAX {
        return Err(invalid(format!("a post takes at most {TAGS_MAX} tags")));
    }
    Ok(out)
}

fn doc_tags(doc: &Value) -> Vec<String> {
    doc.pointer("/metadata/tags")
        .and_then(Value::as_array)
        .map(|list| {
            list.iter()
                .filter_map(|tag| tag.as_str().map(str::to_owned))
                .collect()
        })
        .unwrap_or_default()
}

struct Plan {
    slug: String,
    before: Fields,
    after: Fields,
    request: Value,
}

async fn read(dispatch: &dyn AdminDispatch, slug: &str) -> Result<Value, ToolError> {
    if !safe_segment(slug) {
        return Err(invalid("`slug` is not a document address"));
    }
    let (status, doc) = dispatch
        .get(format!("/api/admin/docs/{slug}"))
        .await
        .map_err(failed)?;
    match status {
        200..=299 => Ok(doc),
        404 => Err(invalid(format!("there is no document `{slug}`"))),
        _ => Err(failed(format!(
            "reading the document failed with status {status}"
        ))),
    }
}

/// Works out what the proposal would change in the draft as it is now, without saving.
async fn plan(dispatch: &dyn AdminDispatch, args: &Value) -> Result<Plan, ToolError> {
    let args: Args =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    let doc = read(dispatch, &args.slug).await?;
    if doc.get("status").and_then(Value::as_str).unwrap_or("") != "draft" {
        return Err(invalid(format!(
            "`{}` is not a draft; change a live post's title, summary or tags in the editor's Metadata card",
            args.slug
        )));
    }
    let body = doc
        .get("body_markdown")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_owned();
    let (mut before, mut after) = (Fields::default(), Fields::default());
    let mut request = save_request(&doc, body.clone());
    let fields = request
        .as_object_mut()
        .ok_or_else(|| failed("the save request was not an object"))?;

    if let Some(title) = args.title.as_deref().map(str::trim) {
        let was = doc
            .get("title")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_owned();
        if title.is_empty() || title.chars().count() > TITLE_MAX {
            return Err(invalid(format!("a title is 1 to {TITLE_MAX} characters")));
        }
        if title != was {
            fields.insert("title".into(), json!(title));
            before.title = Some(was);
            after.title = Some(title.to_owned());
        }
    }
    if let Some(summary) = args.summary.as_deref().map(str::trim) {
        let was = doc
            .get("summary")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_owned();
        if summary.chars().count() > SUMMARY_MAX {
            return Err(invalid(format!(
                "a summary is at most {SUMMARY_MAX} characters"
            )));
        }
        if summary != was {
            fields.insert("summary".into(), json!(summary));
            before.summary = Some(was);
            after.summary = Some(summary.to_owned());
        }
    }
    if let Some(tags) = &args.tags {
        let next = clean_tags(tags)?;
        let was = doc_tags(&doc);
        if next != was {
            let mut metadata = doc
                .get("metadata")
                .cloned()
                .filter(Value::is_object)
                .unwrap_or_else(|| json!({}));
            metadata["tags"] = json!(next);
            fields.insert("metadata".into(), metadata);
            before.tags = Some(was);
            after.tags = Some(next);
        }
    }
    if let Some(alts) = &args.alt_text {
        let mut text = body;
        let (mut was_alts, mut next_alts) = (Vec::new(), Vec::new());
        for one in alts {
            let alt = one.alt.trim();
            if alt.chars().count() > ALT_MAX || alt.contains(['\n', ']']) {
                return Err(invalid(format!(
                    "alt text is one line of at most {ALT_MAX} characters with no `]`"
                )));
            }
            let (next, was) = with_alt(&text, &one.src, alt).map_err(invalid)?;
            if was != alt {
                text = next;
                was_alts.push((one.src.clone(), was));
                next_alts.push((one.src.clone(), alt.to_owned()));
            }
        }
        if !next_alts.is_empty() {
            fields.insert("body".into(), json!(text));
            before.alts = Some(was_alts);
            after.alts = Some(next_alts);
        }
    }
    if after == Fields::default() {
        return Err(invalid(
            "that leaves the title, summary, tags and alt text as they are; there is nothing to change",
        ));
    }
    Ok(Plan {
        slug: args.slug,
        before,
        after,
        request,
    })
}

async fn save(
    dispatch: &dyn AdminDispatch,
    mut request: Value,
    run: String,
    note: Value,
) -> Result<Value, ToolError> {
    if let Some(fields) = request.as_object_mut() {
        fields.insert("journal".to_owned(), note);
    }
    let (status, answer) = dispatch
        .post("/api/admin/docs".to_owned(), request, run)
        .await
        .map_err(failed)?;
    match status {
        200..=299 => Ok(answer),
        400 | 409 | 422 => Err(invalid(format!(
            "the editor refused the change: {}",
            fit(answer, 300)
        ))),
        _ => Err(failed(format!("saving failed with status {status}"))),
    }
}

/// Puts the fields back as they were, unless the owner changed any of them since.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
    key: Option<&str>,
) -> Result<Reversal, ToolError> {
    let (Some(now), Some(then)) = (
        Fields::from_json(&entry.after),
        Fields::from_json(&entry.before),
    ) else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    let doc = read(dispatch, &entry.target_id).await?;
    let mut body = doc
        .get("body_markdown")
        .and_then(Value::as_str)
        .unwrap_or("")
        .to_owned();
    let mut request = save_request(&doc, body.clone());
    let fields = request
        .as_object_mut()
        .ok_or_else(|| failed("the save request was not an object"))?;
    let changed = || {
        Ok::<_, ToolError>(Reversal::Refused(
            "a field was changed since, so it was left as it is. Nothing was changed".to_owned(),
        ))
    };
    if let (Some(put_in), Some(was)) = (&now.title, &then.title) {
        if doc.get("title").and_then(Value::as_str) != Some(put_in) {
            return changed();
        }
        fields.insert("title".into(), json!(was));
    }
    if let (Some(put_in), Some(was)) = (&now.summary, &then.summary) {
        if doc.get("summary").and_then(Value::as_str) != Some(put_in) {
            return changed();
        }
        fields.insert("summary".into(), json!(was));
    }
    if let (Some(put_in), Some(was)) = (&now.tags, &then.tags) {
        if &doc_tags(&doc) != put_in {
            return changed();
        }
        let mut metadata = doc
            .get("metadata")
            .cloned()
            .filter(Value::is_object)
            .unwrap_or_else(|| json!({}));
        metadata["tags"] = json!(was);
        fields.insert("metadata".into(), metadata);
    }
    if let (Some(put_in), Some(was)) = (&now.alts, &then.alts) {
        for ((src, alt_now), (_, alt_was)) in put_in.iter().zip(was) {
            match image_alt(&body, src) {
                Ok((_, _, current)) if &current == alt_now => {}
                _ => return changed(),
            }
            body = with_alt(&body, src, alt_was)
                .map(|(text, _)| text)
                .map_err(invalid)?;
        }
        fields.insert("body".into(), json!(body));
    }
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    let note = json!({ "undo": { "entry": entry.id, "key": key } });
    match save(dispatch, request, run, note).await {
        Ok(_) => Ok(Reversal::Noted),
        Err(error) if error.class == agent_core::ToolErrorClass::InvalidInput => {
            Ok(Reversal::Refused(format!(
                "{}. Nothing was changed.",
                error.message.trim_end_matches('.')
            )))
        }
        Err(error) => Err(error),
    }
}

struct SetMetadata {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

impl Tool for SetMetadata {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        Box::pin(async move { plan(&*self.dispatch, args).await.map(|_| ()) })
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let planned = plan(&*self.dispatch, &args).await?;
            let note = json!({ "made": {
                "tool": SET,
                "target_kind": "document",
                "target_id": planned.slug,
                "before": planned.before.to_json(),
                "after": planned.after.to_json(),
            } });
            let answer = save(
                &*self.dispatch,
                planned.request,
                context.run.0.to_string(),
                note,
            )
            .await?;
            let journal = answer
                .get("journal")
                .and_then(Value::as_str)
                .map(str::to_owned);
            Ok(ToolOutput::content(
                json!({ "changed": true, "slug": planned.slug, "fields": planned.after.to_json(), "journal": journal }),
            ))
        })
    }
}

/// The pack's tool, ready to register.
pub fn tools(dispatch: Arc<dyn AdminDispatch>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(SetMetadata {
        descriptor: ToolDescriptor {
            name: ToolName::new(SET)?,
            description: format!(
                "Proposes a draft's title (up to {TITLE_MAX} characters), summary (up to {SUMMARY_MAX}), tags (up to {TAGS_MAX}, lower case) and \
                 the alt text of its images, in one change the owner sees before and after and must allow. Send only the fields that \
                 change. `alt_text` takes `{{src, alt}}` pairs: `src` is the image's address exactly as the draft writes it and must \
                 appear once; the alt is one line saying what the picture shows. Drafts only; a live post's metadata is changed in the \
                 editor. Read the draft first (admin.read docs.get)."
            ),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "slug": { "type": "string", "description": "The draft's slug" },
                    "title": { "type": "string" },
                    "summary": { "type": "string" },
                    "tags": { "type": "array", "items": { "type": "string" }, "description": "The whole new tag list, not a delta" },
                    "alt_text": {
                        "type": "array",
                        "items": { "type": "object", "properties": { "src": { "type": "string" }, "alt": { "type": "string" } }, "required": ["src", "alt"] }
                    }
                },
                "required": ["slug"]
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
    })])
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::infra::agent::admin_pack::WriteVerb;
    use agent_core::{CallId, RunId};
    use std::sync::Mutex;

    struct Fake {
        doc: Value,
        saved: Mutex<Vec<(String, Value)>>,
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
            _run: String,
        ) -> BoxFuture<'_, Result<(u16, Value), String>> {
            if let Ok(mut saved) = self.saved.lock() {
                saved.push((uri, body.unwrap_or(Value::Null)));
            }
            Box::pin(async { Ok((200, json!({ "journal": "j1" }))) })
        }
    }

    fn post(status: &str) -> Arc<Fake> {
        Arc::new(Fake {
            doc: json!({
                "slug": "wal", "kind": "post", "title": "WAL", "summary": "", "status": status, "scheduled_at": null,
                "body_markdown": "Intro.\n\n![](/u/queue.png)\n\n![A box](/u/box.png \"caption\")",
                "cover_image": null, "series": null, "metadata": { "tags": ["db"], "topic": "systems" },
            }),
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

    async fn call(fake: &Arc<Fake>, args: Value) -> Result<ToolOutput, ToolError> {
        tools(fake.clone()).expect("tools")[0]
            .call(context(), args)
            .await
    }

    #[tokio::test]
    async fn changes_the_title_summary_tags_and_one_alt_in_one_save_and_keeps_the_rest_of_the_metadata()
     {
        let fake = post("draft");
        call(&fake, json!({
            "slug": "wal", "title": "Write-ahead logging", "summary": "Why the log comes first.",
            "tags": ["#Databases", "db", "databases"], "alt_text": [{ "src": "/u/queue.png", "alt": "A bounded queue" }],
        })).await.expect("saved");
        let saved = fake.saved.lock().expect("lock");
        assert_eq!(saved.len(), 1);
        let request = &saved[0].1;
        assert_eq!(request["title"], "Write-ahead logging");
        assert_eq!(request["summary"], "Why the log comes first.");
        assert_eq!(
            request["metadata"],
            json!({ "tags": ["databases", "db"], "topic": "systems" })
        );
        assert_eq!(
            request["body"],
            "Intro.\n\n![A bounded queue](/u/queue.png)\n\n![A box](/u/box.png \"caption\")"
        );
        assert_eq!(
            request["journal"]["made"]["before"]["alts"],
            json!([{ "src": "/u/queue.png", "alt": "" }])
        );
        assert_eq!(
            request["journal"]["made"]["after"]["tag_list"],
            json!(["databases", "db"])
        );
    }

    #[tokio::test]
    async fn refuses_a_live_post_an_unknown_image_an_unchanged_proposal_and_too_many_tags() {
        let live = post("published");
        assert!(
            call(&live, json!({ "slug": "wal", "title": "X" }))
                .await
                .expect_err("live")
                .message
                .contains("not a draft")
        );
        let fake = post("draft");
        assert!(
            call(
                &fake,
                json!({ "slug": "wal", "alt_text": [{ "src": "/u/none.png", "alt": "x" }] })
            )
            .await
            .expect_err("image")
            .message
            .contains("no image")
        );
        assert!(
            call(&fake, json!({ "slug": "wal", "title": "WAL" }))
                .await
                .expect_err("same")
                .message
                .contains("nothing to change")
        );
        let many: Vec<String> = (0..13).map(|n| format!("t{n}")).collect();
        assert!(
            call(&fake, json!({ "slug": "wal", "tags": many }))
                .await
                .expect_err("tags")
                .message
                .contains("at most 12")
        );
        assert!(fake.saved.lock().expect("lock").is_empty());
    }

    #[test]
    fn an_alt_is_found_by_its_address_even_with_a_title_and_replaced_without_touching_the_rest() {
        let body = "![old](/a.png \"t\") and ![](/b.png)";
        assert_eq!(
            with_alt(body, "/a.png", "new").expect("alt"),
            (
                "![new](/a.png \"t\") and ![](/b.png)".to_owned(),
                "old".to_owned()
            )
        );
        assert!(
            image_alt("![x](/a.png) ![y](/a.png)", "/a.png")
                .expect_err("twice")
                .contains("used by 2")
        );
    }

    #[tokio::test]
    async fn undo_puts_the_fields_back_and_refuses_when_one_was_changed_since() {
        let fake = post("draft");
        let entry = |after_title: &str| journal::Entry {
            id: uuid::Uuid::nil(),
            run_id: None,
            tool: SET.to_owned(),
            target_kind: "document".to_owned(),
            target_id: "wal".to_owned(),
            before: json!({ "title": "Old", "tag_list": ["db"] }),
            after: json!({ "title": after_title, "tag_list": ["db"] }),
            actor: "assistant".to_owned(),
            state: "made".to_owned(),
            parent_id: None,
            revision_id: None,
            created_at: time::OffsetDateTime::UNIX_EPOCH,
        };
        // The draft's title is "WAL", so an entry that says it put in "Write-ahead logging" no longer matches.
        let refused = reverse(&*fake, &entry("Write-ahead logging"), None)
            .await
            .expect("answer");
        assert!(matches!(refused, Reversal::Refused(_)));
        assert!(fake.saved.lock().expect("lock").is_empty());
        let reversed = reverse(&*fake, &entry("WAL"), Some("k"))
            .await
            .expect("answer");
        assert!(matches!(reversed, Reversal::Noted));
        let saved = fake.saved.lock().expect("lock");
        assert_eq!(saved[0].1["title"], "Old");
        assert_eq!(saved[0].1["journal"]["undo"]["key"], "k");
    }
}
