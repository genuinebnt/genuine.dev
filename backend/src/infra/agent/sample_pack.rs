//! Showing or hiding the built-in sample content (docs/AGENT-PLAN.md §60 batch 2, tier T3): `sample.set_shown`. Hiding
//! takes the demo posts, wiki pages and activity off the site while the owner's own documents stay; showing brings them
//! back. It goes through the route Settings > Sample content uses, so the app does the featured-list bookkeeping itself, and
//! the owner's yes on the Allow card is the press. Undo is the other choice, unless it was changed by hand since.

use std::sync::Arc;

use agent_core::{EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolName};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;

use super::admin_pack::{AdminDispatch, WriteVerb};
use super::docs_pack::{failed, invalid};
use super::journal;
use super::records::Request;
use super::undo::Reversal;
use super::writes::{journal_change, send};

pub const SET_SHOWN: &str = "sample.set_shown";

const SIDE: &str = "sample";
const URI: &str = "/api/admin/sample-content";
const TIMEOUT_MS: u32 = 60_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

#[derive(Deserialize)]
struct Args {
    shown: bool,
}

async fn shown_now(dispatch: &dyn AdminDispatch) -> Result<bool, ToolError> {
    let (status, answer) = dispatch.get(URI.to_owned()).await.map_err(failed)?;
    if !(200..300).contains(&status) {
        return Err(failed(format!(
            "reading the sample content setting failed with status {status}"
        )));
    }
    Ok(answer["enabled"] != json!(false))
}

fn request(shown: bool) -> Request {
    Request {
        verb: WriteVerb::Put,
        uri: URI.to_owned(),
        body: Some(json!({ "enabled": shown })),
    }
}

/// Puts the choice back, unless it was changed since.
pub async fn reverse(
    dispatch: &dyn AdminDispatch,
    entry: &journal::Entry,
) -> Result<Reversal, ToolError> {
    let (Some(now), Some(then)) = (entry.after.get(SIDE), entry.before.get(SIDE)) else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    let (now, then) = (now["shown"] == json!(true), then["shown"] == json!(true));
    let current = shown_now(dispatch).await?;
    if current == then {
        return Ok(Reversal::Reversed { target: None });
    }
    if current != now {
        return Ok(Reversal::Refused(
            "the sample content was changed since, so it was left as it is. Nothing was changed"
                .to_owned(),
        ));
    }
    let run = entry.run_id.map(|id| id.to_string()).unwrap_or_default();
    let put = request(then);
    let (status, _) = dispatch
        .write(put.verb, put.uri, put.body, run)
        .await
        .map_err(failed)?;
    Ok(if (200..300).contains(&status) {
        Reversal::Reversed { target: None }
    } else {
        Reversal::Refused(format!(
            "the sample content could not be set back ({status}). Nothing was changed"
        ))
    })
}

struct SetShown {
    descriptor: ToolDescriptor,
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
}

async fn plan(dispatch: &dyn AdminDispatch, args: &Value) -> Result<(bool, bool), ToolError> {
    let args: Args =
        serde_json::from_value(args.clone()).map_err(|error| invalid(error.to_string()))?;
    let was = shown_now(dispatch).await?;
    if was == args.shown {
        return Err(invalid(format!(
            "the sample content is already {}",
            if was { "shown" } else { "hidden" }
        )));
    }
    Ok((was, args.shown))
}

impl Tool for SetShown {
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
            let (was, shown) = plan(&*self.dispatch, &args).await?;
            send(
                &*self.dispatch,
                &context,
                request(shown),
                "changing the sample content",
                "there is no sample content setting",
            )
            .await?;
            let entry = journal_change(
                &self.pool,
                &context,
                SET_SHOWN,
                (SIDE, "content"),
                &json!({ SIDE: { "shown": was } }),
                &json!({ SIDE: { "shown": shown } }),
            )
            .await;
            Ok(ToolOutput::content(
                json!({ "shown": shown, "journal": entry }),
            ))
        })
    }
}

/// The pack's tool, ready to register at tier T3.
pub fn tools(
    dispatch: Arc<dyn AdminDispatch>,
    pool: PgPool,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    let tool: Arc<dyn Tool> = Arc::new(SetShown {
        descriptor: ToolDescriptor {
            name: ToolName::new(SET_SHOWN)?,
            description: "Proposes showing or hiding the built-in sample content (demo posts, wiki pages and activity). Hiding removes the samples from the site and keeps the owner's own documents; showing brings them back. The owner sees it and must allow it; Undo is the other choice.".to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": { "shown": { "type": "boolean", "description": "true shows the samples, false hides them" } },
                "required": ["shown"]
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
