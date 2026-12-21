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

use super::journal;
use super::memory::{self, Kept, Patch};
use super::undo::Reversal;
use super::writes::journal_change;

pub const REMEMBER: &str = "memory.remember";

const SIDE: &str = "memory";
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
                Kept::New(id) => {
                    let text = memory::clean(&args.text).unwrap_or_default();
                    let entry = journal_change(
                        &self.pool,
                        &context,
                        REMEMBER,
                        (SIDE, &id.to_string()),
                        &json!({ SIDE: null }),
                        &json!({ SIDE: { "body": text, "always": args.always } }),
                    )
                    .await;
                    json!({ "remembered": true, "journal": entry })
                }
                Kept::Already(_) => {
                    json!({ "remembered": true, "note": "this was already remembered" })
                }
            }))
        })
    }
}

/// Forgets the note (Undo: it goes to the Memory page's Trash, so it can still be brought back there) or remembers it again
/// (Redo), unless the owner has edited or pinned it since.
pub async fn reverse(pool: &PgPool, entry: &journal::Entry) -> Result<Reversal, ToolError> {
    let (Some(now), Some(then)) = (entry.after.get(SIDE), entry.before.get(SIDE)) else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    let failed = |error: crate::error::AppError| ToolError {
        class: ToolErrorClass::Failed,
        message: error.to_string(),
    };
    let Ok(id) = entry.target_id.parse() else {
        return Ok(Reversal::Refused(
            "this change was not written down in a way that can be taken back".to_owned(),
        ));
    };
    let kept = memory::get(pool, id).await.map_err(failed)?;
    let wording = if now.is_null() { then } else { now };
    let untouched = |kept: &memory::Memory| {
        wording["body"] == kept.body.as_str() && wording["always"] == json!(kept.always)
    };
    match (now.is_null(), kept) {
        // Undo: the note is still there as it was written.
        (false, Some(kept)) if kept.trashed_at.is_some() => Ok(Reversal::Reversed { target: None }),
        (false, Some(kept)) if untouched(&kept) => {
            memory::update(
                pool,
                id,
                Patch {
                    trashed: Some(true),
                    ..Patch::default()
                },
            )
            .await
            .map_err(failed)?
            .ok();
            Ok(Reversal::Reversed { target: None })
        }
        (false, Some(_)) => Ok(Reversal::Refused(
            "the note was edited or pinned since, so it was left as it is. Nothing was changed"
                .to_owned(),
        )),
        (false, None) => Ok(Reversal::Reversed { target: None }),
        // Redo: the note comes back out of the Trash, or is written again.
        (true, Some(kept)) if kept.trashed_at.is_some() && untouched(&kept) => {
            memory::update(
                pool,
                id,
                Patch {
                    trashed: Some(false),
                    ..Patch::default()
                },
            )
            .await
            .map_err(failed)?
            .ok();
            Ok(Reversal::Reversed { target: None })
        }
        (true, Some(_)) => Ok(Reversal::Reversed { target: None }),
        (true, None) => {
            let text = then["body"].as_str().unwrap_or_default();
            let again = memory::keep(pool, text, then["always"] == json!(true), entry.run_id)
                .await
                .map_err(failed)?
                .map_err(|refusal| ToolError {
                    class: ToolErrorClass::InvalidInput,
                    message: refusal.to_string(),
                })?;
            let (Kept::New(new) | Kept::Already(new)) = again;
            Ok(Reversal::Reversed {
                target: Some(new.to_string()),
            })
        }
    }
}

/// The pack's tool, ready to register.
pub fn tools(pool: &PgPool) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![Arc::new(Remember {
        descriptor: ToolDescriptor {
            name: ToolName::new(REMEMBER)?,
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
            owner_when_tainted: false,
        },
        pool: pool.clone(),
    })])
}
