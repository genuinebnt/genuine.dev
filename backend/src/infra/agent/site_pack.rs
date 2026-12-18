//! genuine.dev's first tools for the assistant: read-only views of the published site (docs/AGENT-PLAN.md §10).
//!
//! The harness knows nothing of posts; this pack is where the app says what the assistant can look at. It holds no
//! tool that changes anything, so nothing here needs the owner's permission.

use std::sync::Arc;

use agent_core::{
    EffectClass, IdError, Idempotency, Site, ToolDescriptor, ToolErrorClass, ToolName,
};
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde::Deserialize;
use serde_json::{Value, json};
use sqlx::PgPool;

use crate::app::ports::ContentRepository;
use crate::infra::ai::tools::PostSummary;
use crate::infra::repo::PgContentRepository;

/// The pack as the app registers it.
pub const PACK_TOML: &str = r#"
name = "site"
version = 1
description = "Look at the published site"
needs = ["content_read"]
tools = [
  { name = "site.list_recent", tier = "T0", effect = "read" },
  { name = "site.search", tier = "T0", effect = "read" },
]
"#;

/// What the app provides to packs.
pub fn provided_capabilities() -> std::collections::BTreeSet<String> {
    ["content_read".to_owned()].into()
}

const MAX_RECENT: usize = 20;
const READ_TIMEOUT_MS: u32 = 10_000;
const READ_OUTPUT_CAP_BYTES: u32 = 16 * 1024;

fn read_descriptor(
    name: &str,
    description: &str,
    input_schema: Value,
) -> Result<ToolDescriptor, IdError> {
    Ok(ToolDescriptor {
        name: ToolName::new(name)?,
        description: description.to_owned(),
        input_schema,
        effect: EffectClass::Read,
        site: Site::Server,
        timeout_ms: READ_TIMEOUT_MS,
        output_cap_bytes: READ_OUTPUT_CAP_BYTES,
        idempotency: Idempotency::Natural,
        requires_owner: false,
    })
}

fn failed(message: impl Into<String>) -> ToolError {
    ToolError {
        class: ToolErrorClass::Failed,
        message: message.into(),
    }
}

fn invalid(message: impl Into<String>) -> ToolError {
    ToolError {
        class: ToolErrorClass::InvalidInput,
        message: message.into(),
    }
}

struct ListRecent {
    descriptor: ToolDescriptor,
    pool: PgPool,
}

#[derive(Deserialize)]
struct ListRecentArgs {
    #[serde(default)]
    limit: Option<usize>,
}

impl Tool for ListRecent {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        _context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: ListRecentArgs =
                serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
            let limit = args.limit.unwrap_or(5).clamp(1, MAX_RECENT);
            let posts = PgContentRepository::new(self.pool.clone())
                .list_recent_published_posts(i64::try_from(limit).unwrap_or(5))
                .await
                .map_err(|error| failed(error.to_string()))?;
            let posts: Vec<PostSummary> = posts.into_iter().map(PostSummary::from).collect();
            Ok(ToolOutput::content(json!({ "posts": posts })))
        })
    }
}

struct Search {
    descriptor: ToolDescriptor,
    pool: PgPool,
}

#[derive(Deserialize)]
struct SearchArgs {
    query: String,
}

impl Tool for Search {
    fn descriptor(&self) -> &ToolDescriptor {
        &self.descriptor
    }

    fn call<'a>(
        &'a self,
        _context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let args: SearchArgs =
                serde_json::from_value(args).map_err(|error| invalid(error.to_string()))?;
            if args.query.trim().is_empty() {
                return Err(invalid("query must not be empty"));
            }
            let posts = PgContentRepository::new(self.pool.clone())
                .search_published(&args.query)
                .await
                .map_err(|error| failed(error.to_string()))?;
            let posts: Vec<PostSummary> = posts.into_iter().map(PostSummary::from).collect();
            Ok(ToolOutput::content(json!({ "posts": posts })))
        })
    }
}

/// The pack's tools, ready to register.
pub fn tools(pool: &PgPool) -> Result<Vec<Arc<dyn Tool>>, IdError> {
    Ok(vec![
        Arc::new(ListRecent {
            descriptor: read_descriptor(
                "site.list_recent",
                "Lists published posts, newest first, with title, slug, kind, publish date, summary and tags. Use it for \
                 questions about recent or latest posts and counts.",
                json!({
                    "type": "object",
                    "properties": {
                        "limit": { "type": "integer", "description": "How many posts to return (1 to 20, default 5)" }
                    }
                }),
            )?,
            pool: pool.clone(),
        }),
        Arc::new(Search {
            descriptor: read_descriptor(
                "site.search",
                "Keyword search over published content, ranked by relevance. Use it for exact-term questions such as \
                 whether there is a post about a topic.",
                json!({
                    "type": "object",
                    "properties": {
                        "query": { "type": "string", "description": "Keywords to search for" }
                    },
                    "required": ["query"]
                }),
            )?,
            pool: pool.clone(),
        }),
    ])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn the_pack_matches_its_tools_and_offers_nothing_but_reads() {
        // A pool that never connects: building the tools must not touch the database.
        let pool = PgPool::connect_lazy("postgres://nobody@127.0.0.1:1/none").expect("a lazy pool");
        let list = tools(&pool).expect("the tools build");
        let registry = agent_core::Registry::build(
            list.iter().map(|tool| tool.descriptor().clone()),
            crate::infra::agent::assistant::RESERVED_VERBS,
        )
        .expect("the tools register");
        let pack = agent_pack::PackManifest::from_toml(PACK_TOML).expect("the manifest parses");
        agent_pack::PackSet::compose(vec![pack], &provided_capabilities())
            .expect("the pack composes")
            .check_against(&registry)
            .expect("the manifest and the registry agree");
        assert!(
            registry.iter().all(|tool| tool.effect == EffectClass::Read),
            "this pack only reads"
        );
    }
}
