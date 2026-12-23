//! `docs.offer_covers`: a cover asked for in a chat. The drawings and the words each one stands for live in the frontend, so
//! the tool only says which post is meant; the card under the answer picks three by the post's own words, shows them on the
//! post, and saves the one the owner presses. The model chooses nothing and changes nothing.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};

use super::admin_ops::safe_segment;
use super::admin_pack::AdminDispatch;
use super::docs_pack::{failed, invalid};

pub const OFFER: &str = "docs.offer_covers";

const TIMEOUT_MS: u32 = 20_000;
const OUTPUT_CAP_BYTES: u32 = 1024;

#[derive(Deserialize)]
struct Args {
    slug: String,
}

async fn offer(dispatch: &dyn AdminDispatch, args: Value) -> Result<Value, ToolError> {
    let Args { slug } = serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
    if !safe_segment(&slug) {
        return Err(invalid("`slug` is not a document's address"));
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
                "reading the document failed with status {status}"
            )));
        }
    }
    if doc["kind"] != "post" {
        return Err(invalid("only a post has a drawn cover"));
    }
    Ok(json!({
        "offered": doc["title"],
        "next": "The owner sees three drawings on a card under your answer and presses the one they want. Say one short line and stop; do not name or describe drawings, because you cannot see them.",
    }))
}

struct Covers {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

impl Tool for Covers {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        _context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move { Ok(ToolOutput::content(offer(&*self.dispatch, args).await?)) })
    }
}

/// The pack's tool, ready to register.
pub fn tools(dispatch: Arc<dyn AdminDispatch>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(Covers {
        descriptor: ToolDescriptor {
            name: ToolName::new(OFFER)?,
            description: "Gives a post a drawn cover: shows the owner a card with three drawings picked by what the post is \
                          about, where they see each one on the post, ask for three others and press the one to use. Works on \
                          drafts and live posts. Use it whenever they want a cover, or another cover, for a post."
                .to_owned(),
            input_schema: json!({ "type": "object", "properties": {
                "slug": { "type": "string", "description": "The post's slug" }
            }, "required": ["slug"], "additionalProperties": false }),
            effect: EffectClass::Read,
            site: Site::Server,
            timeout_ms: TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Natural,
            requires_owner: false,
            owner_when_tainted: false,
        },
        dispatch,
    })])
}
