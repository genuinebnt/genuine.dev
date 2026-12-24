//! The assistant's search for passages (docs/AGENT-PLAN.md §9): a question in, the parts of pages that answer it out, each
//! with a link to its heading. A tool the model chooses to call, so a run pays for it only when it needs it.
//!
//! Two tools, not one with a flag. `site.passages` is built for published pages only and is the one a visitor has;
//! `docs.passages` also reads drafts and scheduled posts and is the owner's. Which pages a tool can see is fixed when it is
//! built, so no argument a model writes can widen it.

use std::sync::Arc;

use agent_core::{
    EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolErrorClass, ToolName,
};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;

use crate::infra::ai_usage::{Call, CallKind, StartedBy};
use crate::infra::retrieval::{self, Meaning};
use agent_ports::stores::{PageIndex, PageScope};

/// The owner's search, which also reads drafts.
pub const OWNER_PASSAGES: &str = "docs.passages";

const DEFAULT_PASSAGES: usize = 5;
const MAX_PASSAGES: usize = 8;
/// Longer than the word search plus the longest wait for an embedding.
const TIMEOUT_MS: u32 = 10_000;
const OUTPUT_CAP_BYTES: u32 = 24 * 1024;

struct Passages {
    descriptor: ToolDescriptor,
    scope: PageScope,
    pool: PgPool,
    pages: Arc<dyn PageIndex>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct PassagesArgs {
    query: String,
    #[serde(default)]
    limit: Option<usize>,
}

impl Tool for Passages {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: PassagesArgs = serde_json::from_value(args).map_err(|error| ToolError {
                class: ToolErrorClass::InvalidInput,
                message: error.to_string(),
            })?;
            if args.query.trim().is_empty() {
                return Err(ToolError {
                    class: ToolErrorClass::InvalidInput,
                    message: "query must not be empty".to_owned(),
                });
            }
            let limit = args
                .limit
                .unwrap_or(DEFAULT_PASSAGES)
                .clamp(1, MAX_PASSAGES);
            let asker = match self.scope {
                PageScope::PublishedOnly => StartedBy::Reader,
                PageScope::EveryPage => StartedBy::Owner,
            };
            let embedder = retrieval::configured_embedder(
                &self.pool,
                Call::by_owner(&self.pool, CallKind::Embeddings, "Looked up passages")
                    .started_by(asker)
                    .in_run(context.run.0),
            )
            .await;
            let found = retrieval::passages(
                &*self.pages,
                &args.query,
                self.scope,
                limit,
                embedder.as_ref(),
            )
            .await
            .map_err(|error| ToolError {
                class: ToolErrorClass::Failed,
                message: error.to_string(),
            })?;
            let matched_by = match found.meaning {
                Meaning::Used => "words and meaning",
                Meaning::Off | Meaning::Failed => "words only",
            };
            Ok(ToolOutput::content(
                json!({ "matched_by": matched_by, "passages": found.passages }),
            ))
        })
    }
}

fn passages_tool(
    pool: &PgPool,
    pages: &Arc<dyn PageIndex>,
    name: &str,
    scope: PageScope,
    description: &str,
) -> Result<Arc<dyn Tool>, IdError> {
    Ok(Arc::new(Passages {
        descriptor: ToolDescriptor {
            name: ToolName::new(name)?,
            description: description.to_owned(),
            input_schema: json!({
                "type": "object",
                "properties": {
                    "query": { "type": "string", "description": "The question, or what to look for, in plain words" },
                    "limit": { "type": "integer", "description": "How many passages to return (1 to 8, default 5)" }
                },
                "required": ["query"],
                "additionalProperties": false
            }),
            effect: EffectClass::Read,
            site: Site::Server,
            timeout_ms: TIMEOUT_MS,
            output_cap_bytes: OUTPUT_CAP_BYTES,
            idempotency: Idempotency::Natural,
            requires_owner: false,
            owner_when_tainted: false,
        },
        scope,
        pool: pool.clone(),
        pages: pages.clone(),
    }))
}

/// `site.passages`: published pages only, for every audience.
pub fn public_tools(
    pool: &PgPool,
    pages: &Arc<dyn PageIndex>,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![passages_tool(
        pool,
        pages,
        "site.passages",
        PageScope::PublishedOnly,
        "Finds the passages of published pages that answer a question, by its words and its meaning. Use it to answer \
         from what the site says, not from memory. Each passage has its page's title, the section it is in and a url that \
         opens that section: cite what you use as a Markdown link to that url. A passage may not answer the question; say \
         when the site has nothing on it.",
    )?])
}

/// `docs.passages`: every page, drafts and scheduled posts too. For the owner only.
pub fn owner_tools(
    pool: &PgPool,
    pages: &Arc<dyn PageIndex>,
) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![passages_tool(
        pool,
        pages,
        OWNER_PASSAGES,
        PageScope::EveryPage,
        "Finds the passages that answer a question in everything the owner has written, drafts and scheduled posts \
         included, by its words and its meaning. Each passage says whether its page is published; never present a draft \
         as something readers can see. Use it when the owner asks what they have written on a subject.",
    )?])
}
