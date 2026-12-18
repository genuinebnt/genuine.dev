//! The `memory` pack (docs/AGENT-PLAN.md §5): one tool, `memory.remember`, which proposes keeping a note. It requires the
//! owner's yes on every call, so nothing is remembered that the owner did not see and allow, and only the admin's assistant is
//! given the pack: a guest's helper has no memory.

use std::sync::Arc;

use agent_core::{
    EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolErrorClass, ToolName,
};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;

use super::memory::{self, Kept};

/// The pack as the app registers it.
pub const PACK_TOML: &str = r#"
name = "memory"
version = 1
description = "Keep a note the owner asked for"
needs = []
tools = [
  { name = "memory.remember", tier = "T1", effect = "propose" },
]
"#;

const TIMEOUT_MS: u32 = 10_000;
const OUTPUT_CAP_BYTES: u32 = 2 * 1024;

struct Remember {
    descriptor: ToolDescriptor,
    pool: PgPool,
}

#[derive(Deserialize)]
struct RememberArgs {
    text: String,
    #[serde(default)]
    always: bool,
}

impl Tool for Remember {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: RememberArgs = serde_json::from_value(args).map_err(|error| ToolError {
                class: ToolErrorClass::InvalidInput,
                message: error.to_string(),
            })?;
            let kept = memory::keep(&self.pool, &args.text, args.always, Some(context.run.0))
                .await
                .map_err(|error| ToolError {
                    class: ToolErrorClass::Failed,
                    message: error.to_string(),
                })?
                .map_err(|refusal| ToolError {
                    class: ToolErrorClass::InvalidInput,
                    message: refusal.to_string(),
                })?;
            Ok(ToolOutput::content(match kept {
                Kept::New(_) => json!({ "remembered": true }),
                Kept::Already(_) => {
                    json!({ "remembered": true, "note": "this was already remembered" })
                }
            }))
        })
    }
}

/// The pack's tool, ready to register.
pub fn tools(pool: &PgPool) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(Remember {
        descriptor: ToolDescriptor {
            name: ToolName::new("memory.remember")?,
            description: "Proposes keeping a short note in the owner's memory, for example a preference about how they write or a \
                          fact about the blog. The owner sees the note and must allow it first. Use it only when the owner asks \
                          you to remember something or states a lasting preference; never for what is only true of this chat."
                .to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "text": { "type": "string", "description": "The note, one or two plain sentences (at most 500 characters)" },
                    "always": { "type": "boolean", "description": "True only for a rule that should apply to every request" }
                },
                "required": ["text"]
            }),
            effect: EffectClass::Propose,
            site: Site::Server,
            timeout_ms: TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Keyed,
            requires_owner: true,
        },
        pool: pool.clone(),
    })])
}
