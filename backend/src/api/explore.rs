//! The two corpus-wide read surfaces: `/api/graph` (how the writing is
//! connected) and `/api/discover` (what else is about the same thing).
//!
//! Both are thin — the graph's edge rules live in `domain::graph`, and
//! discover's search and its own honesty checks live in `infra::discover`.

use axum::Json;
use axum::extract::{Query, State};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::domain::CorpusGraph;
use crate::infra::discover::{self, Discovery};
use crate::infra::graph;

#[derive(Serialize)]
pub struct GraphNodeOut {
    slug: String,
    title: String,
    summary: Option<String>,
    kind: String,
    href: String,
    topic: String,
    tags: Vec<String>,
    date: Option<String>,
    reading_min: i32,
    /// Incident edges — reported so a reader can check it against the lines.
    degree: usize,
    /// Weighted PageRank across the corpus, summing to 1. Drives node radius.
    rank: f64,
}

#[derive(Serialize)]
pub struct GraphEdgeOut {
    from: String,
    to: String,
    kind: &'static str,
}

/// Shape of the corpus, as two numbers the node and edge counts can't give.
#[derive(Serialize)]
pub struct GraphStatsOut {
    components: usize,
    loops: usize,
}

#[derive(Serialize)]
pub struct GraphOut {
    nodes: Vec<GraphNodeOut>,
    edges: Vec<GraphEdgeOut>,
    stats: GraphStatsOut,
}

impl From<CorpusGraph> for GraphOut {
    fn from(graph: CorpusGraph) -> Self {
        let stats = GraphStatsOut {
            components: graph.stats.components,
            loops: graph.stats.loops,
        };
        GraphOut {
            stats,
            nodes: graph
                .nodes
                .into_iter()
                .map(|n| GraphNodeOut {
                    slug: n.slug,
                    title: n.title,
                    summary: n.summary,
                    kind: n.kind.as_str().to_owned(),
                    href: n.href,
                    topic: n.topic,
                    tags: n.tags,
                    date: n.published_at,
                    reading_min: n.reading_min,
                    degree: n.degree,
                    rank: n.rank,
                })
                .collect(),
            edges: graph
                .edges
                .into_iter()
                .map(|e| GraphEdgeOut {
                    from: e.from,
                    to: e.to,
                    kind: e.kind.as_str(),
                })
                .collect(),
        }
    }
}

pub async fn get_graph(State(pool): State<PgPool>) -> Result<Json<GraphOut>, ApiError> {
    Ok(Json(graph::load_graph(&pool).await?.into()))
}

#[derive(Deserialize)]
pub struct DiscoverQuery {
    /// Slug to find neighbours of. Omitted means "pick a good starting page" —
    /// the backend knows which documents are actually embedded, and the
    /// frontend doesn't.
    from: Option<String>,
    #[serde(default = "default_k")]
    k: usize,
}

fn default_k() -> usize {
    5
}

/// `k` is clamped rather than validated: the exact scan this endpoint runs is
/// linear in the corpus, and an unbounded `k` from a query string would let a
/// caller ask for the whole thing on every request.
const MAX_K: usize = 12;

pub async fn get_discover(
    State(pool): State<PgPool>,
    Query(query): Query<DiscoverQuery>,
) -> Result<Json<Discovery>, ApiError> {
    let slug = query
        .from
        .as_deref()
        .map(crate::api::parse_slug_or_404)
        .transpose()?;
    let discovery = discover::discover(
        &pool,
        slug.as_ref().map(|s| s.as_str()),
        query.k.clamp(1, MAX_K),
    )
    .await?
    .ok_or(ApiError::NotFound)?;
    Ok(Json(discovery))
}
