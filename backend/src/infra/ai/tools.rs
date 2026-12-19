//! The post summary the assistant's `site` pack hands the model for a listing or a search hit.

use serde::Serialize;

use crate::domain::Document;
use crate::infra::embeddings_repo::extract_tags;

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
