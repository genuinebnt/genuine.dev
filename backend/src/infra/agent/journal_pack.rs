//! The `journal` pack (docs/AGENT-PLAN.md §60, extra 9 "Explain and audit"): `journal.recent` lets the assistant say what it
//! changed lately, from the same action journal the What changed list shows. It reads only; taking a change back is the owner's
//! Undo, never a tool.

use std::sync::Arc;

use agent_core::{
    EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolErrorClass, ToolName,
};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;

use super::journal;

pub const RECENT: &str = "journal.recent";

const DEFAULT_DAYS: i32 = 7;
const MAX_DAYS: i32 = 30;
const TIMEOUT_MS: u32 = 10_000;
const OUTPUT_CAP_BYTES: u32 = 16 * 1024;

struct Recent {
    descriptor: ToolDescriptor,
    pool: PgPool,
}

#[derive(Deserialize)]
struct RecentArgs {
    #[serde(default)]
    days: Option<i32>,
}

impl Tool for Recent {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        _context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: RecentArgs = serde_json::from_value(args).map_err(|error| ToolError {
                class: ToolErrorClass::InvalidInput,
                message: error.to_string(),
            })?;
            let days = args.days.unwrap_or(DEFAULT_DAYS).clamp(1, MAX_DAYS);
            let lines = journal::recent(&self.pool, days)
                .await
                .map_err(|error| ToolError {
                    class: ToolErrorClass::Failed,
                    message: error.to_string(),
                })?;
            Ok(ToolOutput::content(json!({
                "days": days,
                "changes": lines,
                "note": if lines.len() as i64 >= journal::RECENT_LIMIT { "newest 100 only" } else { "all of them" },
            })))
        })
    }
}

/// The pack's tools, ready to register at tier T0.
pub fn tools(pool: &PgPool) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(Recent {
        descriptor: ToolDescriptor {
            name: ToolName::new(RECENT)?,
            description: "Lists the changes you made to the site lately, newest first: which tool, which item, when, and whether \
                          the change still stands or was undone. Use it to answer \"what did you change this week\" and to \
                          explain a change; it carries no before-and-after text, so say so rather than guess what a change \
                          said. The owner takes a change back with Undo on the What changed list, not you."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "days": { "type": "integer", "minimum": 1, "maximum": MAX_DAYS, "description": "How far back to look (default 7)" }
                }
            }),
            effect: EffectClass::Read,
            site: Site::Server,
            timeout_ms: TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Natural,
            requires_owner: false,
            owner_when_tainted: false,
        },
        pool: pool.clone(),
    })])
}
