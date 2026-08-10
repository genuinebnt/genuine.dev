//! The corpus-wide read surfaces: `/api/graph` (how the writing is connected),
//! `/api/discover` (what else is about the same thing) and `/api/paths/{slug}`
//! (what to read before a page, in order).
//!
//! All three are thin — the graph's edge rules live in `domain::graph`, reading
//! paths in `domain::reading`, and discover's search and its own honesty checks
//! in `infra::discover`.

use axum::Json;
use axum::extract::{Path, Query, State};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::domain::{self, CorpusGraph};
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

/// One page in a reading path, with the title and href the list needs so the
/// frontend doesn't have to re-join against the graph to render a link.
#[derive(Serialize)]
pub struct ReadingStepOut {
    slug: String,
    title: String,
    href: String,
    topic: String,
    reading_min: i32,
    /// `dependency` (the author ordered it) or `rank` (a heuristic did).
    ordered_by: &'static str,
}

#[derive(Serialize)]
pub struct ReadingPathOut {
    steps: Vec<ReadingStepOut>,
    covered: usize,
    neighbourhood: usize,
    /// Sum of the steps' reading times — the honest "this will take you" figure.
    total_min: i32,
}

#[derive(Deserialize)]
pub struct ReadingQuery {
    #[serde(default = "default_steps")]
    steps: usize,
}

/// Six is the roadmap's example ("here are the six pages that cover it") and is
/// about as long a list as anyone follows without losing the thread.
fn default_steps() -> usize {
    6
}

/// `GET /api/paths/{slug}` — what to read before `slug`, in order.
pub async fn get_reading_path(
    State(pool): State<PgPool>,
    Path(slug): Path<String>,
    Query(query): Query<ReadingQuery>,
) -> Result<Json<ReadingPathOut>, ApiError> {
    let corpus = graph::load_graph(&pool).await?;
    // Clamped: `steps` is a query parameter, and the cover loop is quadratic in
    // the neighbourhood, so an unbounded value is a free way to make a request
    // expensive.
    let path = domain::reading_path(&corpus, &slug, query.steps.clamp(2, 12));

    let node_of = |slug: &str| corpus.nodes.iter().find(|node| node.slug == slug);
    let steps: Vec<ReadingStepOut> = path
        .steps
        .iter()
        .filter_map(|step| {
            let node = node_of(&step.slug)?;
            Some(ReadingStepOut {
                slug: node.slug.clone(),
                title: node.title.clone(),
                href: node.href.clone(),
                topic: node.topic.clone(),
                reading_min: node.reading_min,
                ordered_by: match step.ordered_by {
                    domain::OrderedBy::Dependency => "dependency",
                    domain::OrderedBy::Rank => "rank",
                },
            })
        })
        .collect();

    Ok(Json(ReadingPathOut {
        total_min: steps.iter().map(|step| step.reading_min).sum(),
        steps,
        covered: path.covered,
        neighbourhood: path.neighbourhood,
    }))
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
