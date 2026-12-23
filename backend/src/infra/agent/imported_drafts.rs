//! A draft that came in from somewhere else (docs/AGENT-PLAN.md §46 T1): a gist, a notebook, a file or a code project the
//! owner imported, or one written in the background from web pages. The owner has not vouched for its words yet, and it can hold instructions they never saw, in a comment in
//! the code or in an image's description. So until it is published, whatever a tool answers about it counts as outside text.
//! Publishing it is the owner putting their name to it.

use std::sync::Arc;

use agent_core::ToolDescriptor;
use agent_ports::{BoxFuture, Tool, ToolContext, ToolError, ToolOutput};
use serde_json::Value;
use sqlx::PgPool;

use super::passages_pack::OWNER_PASSAGES;
use crate::domain::metadata_registry::IMPORTED;

/// `tools`, each marking what it answers about an imported draft as outside text.
pub fn marking(tools: Vec<Arc<dyn Tool>>, pool: &PgPool) -> Vec<Arc<dyn Tool>> {
    tools
        .into_iter()
        .map(|inner| {
            Arc::new(Marking {
                inner,
                pool: pool.clone(),
            }) as Arc<dyn Tool>
        })
        .collect()
}

struct Marking {
    inner: Arc<dyn Tool>,
    pool: PgPool,
}

impl Tool for Marking {
    fn descriptor(&self) -> &ToolDescriptor {
        self.inner.descriptor()
    }

    fn call<'a>(
        &'a self,
        context: ToolContext,
        args: Value,
    ) -> BoxFuture<'a, Result<ToolOutput, ToolError>> {
        Box::pin(async move {
            let mut about = slugs_in(&args);
            let output = self.inner.call(context, args).await?;
            if output.outside_text {
                return Ok(output);
            }
            // The one tool that shows words of drafts nobody named in the call.
            if self.descriptor().name.as_str() == OWNER_PASSAGES {
                about.extend(slugs_in(&output.content));
            }
            Ok(ToolOutput {
                outside_text: holds_imported_words(&self.pool, &about).await,
                ..output
            })
        })
    }

    fn preflight<'a>(&'a self, args: &'a Value) -> BoxFuture<'a, Result<(), ToolError>> {
        self.inner.preflight(args)
    }
}

/// Every document `value` names in a `slug` field, however deep.
pub fn slugs_in(value: &Value) -> Vec<String> {
    let mut found = Vec::new();
    collect_slugs(value, &mut found);
    found
}

fn collect_slugs(value: &Value, found: &mut Vec<String>) {
    match value {
        Value::Object(fields) => {
            for (key, value) in fields {
                match value.as_str() {
                    Some(slug) if key == "slug" => found.push(slug.to_owned()),
                    _ => collect_slugs(value, found),
                }
            }
        }
        Value::Array(items) => items.iter().for_each(|item| collect_slugs(item, found)),
        _ => {}
    }
}

/// Whether any of the documents was imported and is not published. When it cannot be looked up, the answer is yes.
async fn holds_imported_words(pool: &PgPool, slugs: &[String]) -> bool {
    if slugs.is_empty() {
        return false;
    }
    sqlx::query_scalar(
        "select exists (select 1 from documents
         where slug = any($1) and status <> 'published' and metadata -> $2 = 'true'::jsonb)",
    )
    .bind(slugs)
    .bind(IMPORTED)
    .fetch_one(pool)
    .await
    .unwrap_or_else(|error| {
        tracing::warn!(%error, "whether a document was imported could not be read");
        true
    })
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn documents_are_found_wherever_a_call_names_them() {
        let args = json!({ "operation": "docs.get", "params": { "slug": "wal" }, "also": [{ "slug": "raft" }] });

        assert_eq!(slugs_in(&args), ["raft", "wal"]);
        assert!(slugs_in(&json!({ "slug": 3, "query": "slug" })).is_empty());
    }
}
