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

use crate::domain::metadata_registry::{self, SUMMARY_SHOWN, TAGS_MAX, TITLE_MAX};

use super::admin_pack::AdminDispatch;
use super::docs_pack::{
    Posted, SAVE_TRIES, Save, body_of, failed, invalid, kept_moving, post_save, published_since,
    read_doc, save_of, why_property,
};
use super::journal;
use super::undo::Reversal;

pub const SET: &str = "docs.set_metadata";

const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

#[derive(Deserialize)]
pub(super) struct Args {
    slug: String,
    pub(super) title: Option<String>,
    pub(super) summary: Option<String>,
    pub(super) tags: Option<Vec<String>>,
    pub(super) alt_text: Option<Vec<AltText>>,
}

#[derive(Deserialize, Clone)]
pub(super) struct AltText {
    pub(super) src: String,
    pub(super) alt: String,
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
pub(super) fn image_alt(body: &str, src: &str) -> Result<(usize, usize, String), String> {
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
    save: Save,
}

/// Works out what the proposal would change in the document as it is now, without saving.
async fn plan(dispatch: &dyn AdminDispatch, args: &Value) -> Result<Plan, ToolError> {
    let args: Args =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    let doc = read_doc(dispatch, &args.slug).await?;
    let body = body_of(&doc)?.to_owned();
    let (mut before, mut after) = (Fields::default(), Fields::default());
    let mut save = save_of(&doc, body.clone());
    let fields = save
        .fields
        .as_object_mut()
        .ok_or_else(|| failed("the save request was not an object"))?;

    if let Some(title) = args.title.as_deref().map(str::trim) {
        let was = doc
            .get("title")
            .and_then(Value::as_str)
            .unwrap_or("")
            .to_owned();
        let title = metadata_registry::title(title).map_err(|rule| invalid(rule.to_string()))?;
        let title = title.as_str();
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
        let summary =
            metadata_registry::summary(summary).map_err(|rule| invalid(rule.to_string()))?;
        let summary = summary.as_str();
        // A model cannot count characters, so it is told how many it wrote instead of only the limit.
        let written = summary.chars().count();
        if written > SUMMARY_SHOWN {
            return Err(invalid(format!(
                "this summary has {written} characters and search results cut it at {SUMMARY_SHOWN}: say it in at least {} fewer. \
                 Only the owner can type a longer one, in the editor",
                written - SUMMARY_SHOWN
            )));
        }
        if summary != was {
            fields.insert("summary".into(), json!(summary));
            before.summary = Some(was);
            after.summary = Some(summary.to_owned());
        }
    }
    if let Some(tags) = &args.tags {
        let next = metadata_registry::tags(tags).map_err(|rule| invalid(rule.to_string()))?;
        let was = doc_tags(&doc);
        if next != was {
            let mut metadata = doc
                .get("metadata")
                .cloned()
                .filter(Value::is_object)
                .unwrap_or_else(|| json!({}));
            metadata["tags"] = json!(next);
            // Only what this change adds is the proposal's fault: a key of the wrong kind that was already there is not.
            let before_problems =
                metadata_registry::check_stored(doc.get("metadata").unwrap_or(&Value::Null));
            if let Some(added) = metadata_registry::check_stored(&metadata)
                .into_iter()
                .find(|problem| !before_problems.contains(problem))
            {
                return Err(invalid(added.to_string()));
            }
            fields.insert("metadata".into(), metadata);
            before.tags = Some(was);
            after.tags = Some(next);
        }
    }
    if let Some(alts) = &args.alt_text {
        let mut text = body;
        let (mut was_alts, mut next_alts) = (Vec::new(), Vec::new());
        for one in alts {
            let alt =
                metadata_registry::alt_text(&one.alt).map_err(|rule| invalid(rule.to_string()))?;
            let alt = alt.as_str();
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
        save,
    })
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
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    let note = json!({ "undo": { "entry": entry.id, "key": key } });
    for _ in 0..SAVE_TRIES {
        let doc = read_doc(dispatch, &entry.target_id).await?;
        // A change that was taken back may be put back into new pending changes.
        if entry.parent_id.is_none()
            && let Some(reason) = published_since(&doc)
        {
            return Ok(Reversal::Refused(reason));
        }
        let mut body = body_of(&doc)?.to_owned();
        let mut save = save_of(&doc, body.clone());
        let fields = save
            .fields
            .as_object_mut()
            .ok_or_else(|| failed("the save request was not an object"))?;
        let changed = || {
            Ok::<_, ToolError>(Reversal::Refused(
                "a field was changed since, so it was left as it is. Nothing was changed"
                    .to_owned(),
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
        match post_save(dispatch, save, run.clone(), Some(note.clone())).await {
            Ok(Posted::Saved(_)) => return Ok(Reversal::Noted),
            Ok(Posted::Moved) => {}
            Err(error) if error.class == agent_core::ToolErrorClass::InvalidInput => {
                return Ok(Reversal::Refused(format!(
                    "{}. Nothing was changed.",
                    error.message.trim_end_matches('.')
                )));
            }
            Err(error) => return Err(error),
        }
    }
    Err(kept_moving())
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
            for _ in 0..SAVE_TRIES {
                let planned = plan(&*self.dispatch, &args).await?;
                let note = json!({ "made": {
                    "call": context.call.as_str(),
                    "tool": SET,
                    "target_kind": "document",
                    "target_id": planned.slug,
                    "before": planned.before.to_json(),
                    "after": planned.after.to_json(),
                } });
                let posted = post_save(
                    &*self.dispatch,
                    planned.save,
                    context.run.0.to_string(),
                    Some(note),
                )
                .await?;
                let Posted::Saved(applied) = posted else {
                    continue;
                };
                let mut answer = applied.told(&planned.slug);
                answer["fields"] = planned.after.to_json();
                return Ok(ToolOutput::content(answer));
            }
            Err(kept_moving())
        })
    }
}

/// The pack's tool, ready to register.
pub fn tools(dispatch: Arc<dyn AdminDispatch>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(SetMetadata {
        descriptor: ToolDescriptor {
            name: ToolName::new(SET)?,
            description: format!(
                "Proposes a document's title (up to {TITLE_MAX} characters), summary (up to {SUMMARY_SHOWN}, where search results cut it), tags (up to {TAGS_MAX}, lower case) and \
                 the alt text of its images, in one change the owner sees before and after and must allow. Send only the fields that \
                 change. `alt_text` takes `{{src, alt}}` pairs: `src` is the image's address exactly as the draft writes it and must \
                 appear once; the alt is one line saying what the picture shows. On a live post the change goes into its \
                 pending changes, which the owner publishes. Read the document first (admin.read docs.get)."
            ),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "slug": { "type": "string", "description": "The document's slug" },
                    "title": { "type": "string" },
                    "summary": { "type": "string" },
                    "tags": { "type": "array", "items": { "type": "string" }, "description": "The whole new tag list, not a delta" },
                    "alt_text": {
                        "type": "array",
                        "items": { "type": "object", "properties": { "src": { "type": "string" }, "alt": { "type": "string" } }, "required": ["src", "alt"] }
                    },
                    "why": why_property()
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
    async fn a_live_posts_title_goes_into_its_pending_changes() {
        let fake = post("published");
        let out = call(
            &fake,
            json!({ "slug": "wal", "title": "Write-ahead logging" }),
        )
        .await
        .expect("prepared");
        assert_eq!(out.content["pending"], true);
        let saved = fake.saved.lock().expect("lock");
        assert_eq!(saved[0].0, "/api/admin/docs/wal/working-copy");
        assert_eq!(saved[0].1["title"], "Write-ahead logging");
        assert_eq!(saved[0].1["metadata"]["topic"], "systems");
    }

    #[tokio::test]
    async fn a_summary_that_would_be_cut_is_sent_back_with_its_length() {
        let fake = post("draft");
        let long = "w".repeat(SUMMARY_SHOWN + 2);

        let refused = call(&fake, json!({ "slug": "wal", "summary": long }))
            .await
            .expect_err("too long");

        assert!(
            refused.message.contains("162 characters"),
            "{}",
            refused.message
        );
        assert!(refused.message.contains("at least 2 fewer"));
    }

    #[tokio::test]
    async fn refuses_an_unknown_image_an_unchanged_proposal_and_too_many_tags() {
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
            call_id: None,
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
