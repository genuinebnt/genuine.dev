//! The share-card tool (docs/AGENT-PLAN.md §60 batch 2, tier T1): `docs.set_social` sets a post's social card, the layout
//! and wording of the image that shows when its link is shared. It needs the owner's yes on the Allow card, goes through the
//! social-card route, and is journaled: undone, the card is what it was (a post with no card gets the default one back,
//! which readers cannot tell apart from none).

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;

use super::admin_ops::safe_segment;
use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::{failed, invalid};
use super::journal;
use super::records::Request;
use super::undo::Reversal;
use super::writes::{journal_change, send};
use crate::domain::{SocialCard, SocialLayout};

pub const SET: &str = "docs.set_social";

const SIDE: &str = "social";
const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

#[derive(Deserialize)]
struct Args {
    slug: String,
    layout: Option<SocialLayout>,
    title: Option<String>,
    quote: Option<String>,
}

fn as_json(card: &SocialCard) -> Value {
    serde_json::to_value(card).unwrap_or(Value::Null)
}

/// The card a post has now (the default when it has none).
async fn current(dispatch: &dyn AdminDispatch, slug: &str) -> Result<SocialCard, ToolError> {
    let (status, doc) = dispatch
        .get(format!("/api/admin/docs/{slug}"))
        .await
        .map_err(failed)?;
    if status == 404 {
        return Err(invalid(format!("there is no document `{slug}`")));
    }
    if !(200..300).contains(&status) {
        return Err(failed(format!(
            "reading the document failed with status {status}"
        )));
    }
    Ok(SocialCard::from_metadata(
        doc.get("metadata").unwrap_or(&Value::Null),
    ))
}

/// The card as it is now and as it would be: what is not sent stays as it is, a blank title or quote clears it.
async fn plan(
    dispatch: &dyn AdminDispatch,
    args: &Value,
) -> Result<(String, SocialCard, SocialCard), ToolError> {
    let args: Args =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    if !safe_segment(&args.slug) {
        return Err(invalid("`slug` is not a document address"));
    }
    let before = current(dispatch, &args.slug).await?;
    let next = SocialCard {
        layout: args.layout.unwrap_or(before.layout),
        title: args.title.or_else(|| before.title.clone()),
        quote: args.quote.or_else(|| before.quote.clone()),
    }
    .normalized()
    .map_err(|error| invalid(error.to_string()))?;
    if next == before {
        return Err(invalid(
            "that leaves the card as it is; there is nothing to change",
        ));
    }
    Ok((args.slug, before, next))
}

async fn put(
    dispatch: &dyn AdminDispatch,
    context: &ToolContext,
    slug: &str,
    card: &SocialCard,
) -> Result<Value, ToolError> {
    send(
        dispatch,
        context,
        Request {
            verb: WriteVerb::Put,
            uri: format!("/api/admin/docs/{slug}/social"),
            body: Some(as_json(card)),
        },
        "setting the card",
        "there is no such document",
    )
    .await
}

/// Puts the card back as it was, unless it was changed since.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
) -> Result<Reversal, ToolError> {
    let parse = |side: &Value| -> Option<SocialCard> {
        serde_json::from_value(side.get(SIDE)?.clone()).ok()
    };
    let (Some(now), Some(then)) = (parse(&entry.after), parse(&entry.before)) else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    let slug = &entry.target_id;
    let found = current(dispatch, slug).await?;
    if found == then {
        return Ok(Reversal::Reversed { target: None });
    }
    if found != now {
        return Ok(Reversal::Refused(
            "the card was changed since, so it was left as it is. Nothing was changed".to_owned(),
        ));
    }
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    let (status, _) = dispatch
        .write(
            WriteVerb::Put,
            format!("/api/admin/docs/{slug}/social"),
            Some(as_json(&then)),
            run,
        )
        .await
        .map_err(failed)?;
    Ok(if (200..300).contains(&status) {
        Reversal::Reversed { target: None }
    } else {
        Reversal::Refused(format!(
            "the card could not be put back ({status}). Nothing was changed"
        ))
    })
}

struct SetCard {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

impl Tool for SetCard {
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
            let (slug, before, next) = plan(&*self.dispatch, &args).await?;
            put(&*self.dispatch, &context, &slug, &next).await?;
            let entry = journal_change(
                &self.pool,
                &context,
                SET,
                (SIDE, &slug),
                &json!({ SIDE: as_json(&before) }),
                &json!({ SIDE: as_json(&next) }),
            )
            .await;
            Ok(ToolOutput::content(
                json!({ "set": true, "slug": slug, "journal": entry }),
            ))
        })
    }
}

/// The pack's tool, ready to register.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(SetCard {
        descriptor: ToolDescriptor {
            name: ToolName::new(SET)?,
            description: "Proposes a post's social card, the image that shows when its link is shared: the layout (title, diagram \
                          or quote), an optional shorter title (at most 120 characters) and, for the quote layout, the line to \
                          quote (at most 280). Send only what changes; an empty title or quote clears it. The owner sees it and \
                          must allow it."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "slug": { "type": "string", "description": "The post's slug" },
                    "layout": { "type": "string", "enum": ["title", "diagram", "quote"] },
                    "title": { "type": "string", "description": "Replaces the title on the card and in og:title; empty clears it" },
                    "quote": { "type": "string", "description": "The line the quote layout shows; empty clears it" }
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
        pool,
    })])
}
