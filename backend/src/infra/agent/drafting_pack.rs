//! `drafting`: how a chat hands a whole article, series or set of wiki pages to the server's drafting job
//! (`infra::drafting`) instead of writing it in the conversation. Offering shows the owner a card with choices; nothing is
//! written until they say yes to a plan there.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};

use super::admin_pack::AdminDispatch;
use super::docs_pack::{failed, invalid};

pub const OFFER: &str = "drafting.offer";
pub const SUGGEST: &str = "drafting.suggest";

const BASE: &str = "/api/admin/drafting";
/// Reworking a plan is a model call of its own.
const TIMEOUT_MS: u32 = 180_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

#[derive(Deserialize)]
struct OfferArgs {
    idea: String,
    make: Option<String>,
    #[serde(default)]
    audiences: Vec<String>,
}

#[derive(Deserialize)]
struct SuggestArgs {
    text: String,
}

fn parsed<T: serde::de::DeserializeOwned>(args: Value) -> Result<T, ToolError> {
    serde_json::from_value(args).map_err(|error| invalid(error.to_string()))
}

/// The answer's body when the route accepted, or its words for why not.
fn accepted(answer: Result<(u16, Value), String>) -> Result<Value, ToolError> {
    let (status, body) = answer.map_err(failed)?;
    if (200..300).contains(&status) {
        return Ok(body);
    }
    let why = body
        .get("error")
        .and_then(Value::as_str)
        .or_else(|| body.as_str())
        .unwrap_or("the request was refused");
    Err(invalid(why))
}

async fn offer(dispatch: &dyn AdminDispatch, args: Value, run: String) -> Result<Value, ToolError> {
    let args: OfferArgs = parsed(args)?;
    let body = json!({ "idea": args.idea, "make": args.make, "audiences": args.audiences });
    accepted(dispatch.post(format!("{BASE}/offers"), body, run).await)?;
    Ok(json!({
        "offered": true,
        "next": "The owner answers on the card under this message. Say one short line and stop; do not write the piece here.",
    }))
}

/// Passes a suggestion to the piece being worked on: before the yes it reworks the plan, after it shapes what is left.
async fn suggest(
    dispatch: &dyn AdminDispatch,
    args: Value,
    run: String,
) -> Result<Value, ToolError> {
    let args: SuggestArgs = parsed(args)?;
    let jobs = accepted(dispatch.get(format!("{BASE}/jobs")).await)?;
    let open = jobs
        .as_array()
        .into_iter()
        .flatten()
        .find(|job| {
            matches!(
                job["state"].as_str(),
                Some("planned" | "writing" | "paused")
            )
        })
        .ok_or_else(|| invalid("no piece is being planned or written"))?;
    let id = open["id"]
        .as_str()
        .ok_or_else(|| failed("a job has no id"))?;
    let (path, applies) = match open["state"].as_str() {
        Some("planned") => ("plan", "the plan on the card was reworked"),
        _ => ("notes", "it applies to the sections not written yet"),
    };
    let body = json!({ "text": args.text });
    accepted(
        dispatch
            .post(format!("{BASE}/jobs/{id}/{path}"), body, run)
            .await,
    )?;
    Ok(json!({ "piece": open["title"], "applied": applies }))
}

struct Drafting {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
}

impl Tool for Drafting {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let run = context.run.to_string();
            let done = match self.descriptor.name.as_str() {
                OFFER => offer(&*self.dispatch, args, run).await?,
                _ => suggest(&*self.dispatch, args, run).await?,
            };
            Ok(ToolOutput::content(done))
        })
    }
}

fn tool(
    dispatch: &Arc<dyn AdminDispatch>,
    name: &str,
    description: &str,
    input_schema: Value,
) -> Result<Arc<dyn Tool>, IdError> {
    Ok(Arc::new(Drafting {
        descriptor: ToolDescriptor {
            name: ToolName::new(name)?,
            description: description.to_owned(),
            input_schema,
            effect: EffectClass::Read,
            site: Site::Server,
            timeout_ms: TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Keyed,
            requires_owner: false,
            // A suggestion changes what a job writes, so a stranger's words must not make one with nobody asked.
            owner_when_tainted: name == SUGGEST,
        },
        dispatch: dispatch.clone(),
    }))
}

/// The pack's tools, ready to register.
pub fn tools(dispatch: Arc<dyn AdminDispatch>) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![
        tool(
            &dispatch,
            OFFER,
            "Offers to write a whole article, series or set of wiki pages from the owner's idea. Use it when they ask for a new \
             piece written from scratch; to change or add to an existing draft use the docs tools instead. It shows a card under \
             your answer where they choose the shape, readers and length, then see the plan and say yes. Guess three kinds of \
             reader this idea might be for, the likeliest first.",
            json!({ "type": "object", "properties": {
                "idea": { "type": "string", "description": "What to write about, in the owner's words" },
                "make": { "type": "string", "enum": ["series", "article", "wiki"], "description": "What they asked for, else your best guess" },
                "audiences": { "type": "array", "items": { "type": "string" }, "maxItems": 3, "description": "Short names of likely readers, e.g. `Backend developers`" }
            }, "required": ["idea", "make", "audiences"] }),
        )?,
        tool(
            &dispatch,
            SUGGEST,
            "Passes the owner's suggestion about the piece being planned or written (\"drop part 5\", \"more on vacuum\", \
             \"less academic\") to it. Before writing starts the plan is reworked; after, the suggestion applies to the \
             sections not yet written, and text already written is not changed.",
            json!({ "type": "object", "properties": {
                "text": { "type": "string", "description": "The suggestion, in the owner's words" }
            }, "required": ["text"] }),
        )?,
    ])
}
