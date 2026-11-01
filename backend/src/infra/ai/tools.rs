//! Tools the Cmd+K chat agent can call (RAG Phase 6). Semantic retrieval
//! (Phase 4) has no concept of recency or exact matching — these two tools
//! cover the class of question retrieval structurally can't answer
//! ("what are my latest posts", "do I have a post about X").

use rig_core::tool::{Tool, ToolContext};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::PgPool;

use crate::app::ports::ContentRepository;
use crate::domain::Document;
use crate::infra::embeddings_repo::extract_tags;
use crate::infra::repo::PgContentRepository;

#[derive(Debug, thiserror::Error)]
#[error("tool failed: {0}")]
pub struct ToolFailure(String);

#[derive(Serialize)]
pub struct PostSummary {
    title: String,
    slug: String,
    kind: String,
    published_at: Option<String>,
    /// A one-line blurb, when the post has one — enough for the model to
    /// judge relevance without a separate retrieval call.
    summary: Option<String>,
    tags: Vec<String>,
}

impl From<Document> for PostSummary {
    fn from(d: Document) -> Self {
        let tags = extract_tags(&d.metadata);
        PostSummary {
            title: d.title,
            slug: d.slug,
            kind: d.kind.as_str().to_owned(),
            published_at: d.lifecycle.published_at().map(|t| t.date().to_string()),
            summary: d.summary,
            tags,
        }
    }
}

pub struct ListRecentPostsTool {
    pool: PgPool,
}

impl ListRecentPostsTool {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

#[derive(Deserialize)]
pub struct ListRecentPostsArgs {
    #[serde(default)]
    limit: Option<usize>,
}

impl Tool for ListRecentPostsTool {
    const NAME: &'static str = "list_recent_posts";

    type Error = ToolFailure;
    type Args = ListRecentPostsArgs;
    type Output = Vec<PostSummary>;

    fn description(&self) -> String {
        "Lists published blog posts sorted newest first, with title, slug, kind, publish \
         date, summary, and tags. Use this for questions about recent/latest/newest posts or \
         counts — it has real publish dates, unlike semantic search over content. Not for \
         topic/content questions; use search_posts for those."
            .to_owned()
    }

    fn parameters(&self) -> serde_json::Value {
        json!({
            "type": "object",
            "properties": {
                "limit": {
                    "type": "integer",
                    "description": "how many posts to return, most recent first (default 5)"
                }
            }
        })
    }

    async fn call(
        &self,
        _context: &mut ToolContext,
        args: Self::Args,
    ) -> Result<Self::Output, Self::Error> {
        let repo = PgContentRepository::new(self.pool.clone());
        let limit = i64::try_from(args.limit.unwrap_or(5)).unwrap_or(i64::MAX);
        let posts = repo
            .list_recent_published_posts(limit)
            .await
            .map_err(|e| ToolFailure(e.to_string()))?;
        Ok(posts.into_iter().map(PostSummary::from).collect())
    }
}

pub struct SearchPostsTool {
    pool: PgPool,
}

impl SearchPostsTool {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

#[derive(Deserialize)]
pub struct SearchPostsArgs {
    query: String,
}

impl Tool for SearchPostsTool {
    const NAME: &'static str = "search_posts";

    type Error = ToolFailure;
    type Args = SearchPostsArgs;
    type Output = Vec<PostSummary>;

    fn description(&self) -> String {
        "Full-text keyword search over published content (posts, projects, wiki, pages), \
         ranked by match relevance, returning title/slug/kind/date/summary/tags for each hit. \
         Use for exact-term questions like 'do I have a post about X' where you want a \
         title/slug list, not the retrieved-excerpts context already provided in this \
         conversation."
            .to_owned()
    }

    fn parameters(&self) -> serde_json::Value {
        json!({
            "type": "object",
            "properties": {
                "query": { "type": "string", "description": "keywords to search for" }
            },
            "required": ["query"]
        })
    }

    async fn call(
        &self,
        _context: &mut ToolContext,
        args: Self::Args,
    ) -> Result<Self::Output, Self::Error> {
        let repo = PgContentRepository::new(self.pool.clone());
        let posts = repo
            .search_published(&args.query)
            .await
            .map_err(|e| ToolFailure(e.to_string()))?;
        Ok(posts.into_iter().map(PostSummary::from).collect())
    }
}
