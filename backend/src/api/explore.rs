//! The corpus-wide read surfaces: `/api/graph` (how the writing is connected),
//! `/api/discover` (what else is about the same thing) and `/api/paths/{slug}`
//! (what to read before a page, in order).
//!
//! All three are thin — the graph's edge rules live in `domain::graph`, reading
//! paths in `domain::reading`, and discover's search and its own honesty checks
//! in `infra::discover`.

use std::sync::Arc;
use std::time::Duration;

use axum::Json;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::api::ApiError;
use crate::domain::{self, CorpusGraph, plain_summary};
use crate::infra::analytics::visitor_hash;
use crate::infra::connect;
use crate::infra::discover::{self, Discovery};
use crate::infra::graph;
use crate::infra::ratelimit::{RateLimiter, client_ip};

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
    missing: Vec<MissingTargetOut>,
}

#[derive(Serialize)]
pub struct MissingTargetOut {
    target: String,
    linked_from: Vec<String>,
}

impl From<CorpusGraph> for GraphOut {
    fn from(graph: CorpusGraph) -> Self {
        let stats = GraphStatsOut {
            components: graph.stats.components,
            loops: graph.stats.loops,
        };
        GraphOut {
            stats,
            missing: graph
                .missing
                .into_iter()
                .map(|m| MissingTargetOut {
                    target: m.target,
                    linked_from: m.linked_from,
                })
                .collect(),
            nodes: graph
                .nodes
                .into_iter()
                .map(|n| GraphNodeOut {
                    slug: n.slug,
                    title: n.title,
                    summary: n.summary.map(plain_summary),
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
    /// What follows the destination — the same sequence read forwards.
    next: Vec<ReadingStepOut>,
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
    let render = |steps: &[domain::ReadingStep]| -> Vec<ReadingStepOut> {
        steps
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
            .collect()
    };
    let steps = render(&path.steps);
    let next = render(&path.next);

    Ok(Json(ReadingPathOut {
        total_min: steps.iter().map(|step| step.reading_min).sum(),
        steps,
        next,
        covered: path.covered,
        neighbourhood: path.neighbourhood,
    }))
}

/// One hop of a connection: how you get from `from` to `to`, and why.
#[derive(Serialize)]
pub struct ConnectionOut {
    from: String,
    to: String,
    to_title: String,
    to_href: String,
    to_topic: String,
    /// `authored`, `tag` or `semantic`.
    hop: &'static str,
}

#[derive(Serialize)]
pub struct ConnectOut {
    from: String,
    from_title: String,
    to: String,
    to_title: String,
    hops: Vec<ConnectionOut>,
    /// False when nothing is embedded — the search ran over authored links
    /// alone, and the UI should say so rather than imply a semantic answer.
    semantic: bool,
}

#[derive(Deserialize)]
pub struct ConnectQuery {
    from: String,
    to: String,
}

/// `GET /api/connect?from=a&to=b` — the shortest route between two pages.
pub async fn get_connection(
    State(pool): State<PgPool>,
    Query(query): Query<ConnectQuery>,
) -> Result<Json<ConnectOut>, ApiError> {
    let corpus = graph::load_graph(&pool).await?;
    let title_of = |slug: &str| {
        corpus
            .nodes
            .iter()
            .find(|node| node.slug == slug)
            .map(|node| node.title.clone())
            .unwrap_or_else(|| slug.to_owned())
    };

    let (path, semantic) = connect::connect(&pool, &query.from, &query.to).await?;
    let hops = path
        .iter()
        .map(|step| {
            let node = corpus.nodes.iter().find(|node| node.slug == step.to);
            ConnectionOut {
                from: step.from.clone(),
                to: step.to.clone(),
                to_title: node.map(|n| n.title.clone()).unwrap_or_default(),
                to_href: node.map(|n| n.href.clone()).unwrap_or_default(),
                to_topic: node.map(|n| n.topic.clone()).unwrap_or_default(),
                hop: step.hop.as_str(),
            }
        })
        .collect();

    Ok(Json(ConnectOut {
        from_title: title_of(&query.from),
        to_title: title_of(&query.to),
        from: query.from,
        to: query.to,
        hops,
        semantic,
    }))
}

#[derive(Deserialize)]
pub struct DiscoverQuery {
    /// Slug to find neighbours of. Omitted (with no `q`) means "pick a good
    /// starting page" — the backend knows which documents are actually
    /// embedded, and the frontend doesn't.
    from: Option<String>,
    /// A typed question. Takes precedence over `from`.
    q: Option<String>,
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

/// A question is a sentence, not a document; anything longer is cut before it's
/// embedded, which also bounds what one request can spend at the provider.
const MAX_QUESTION_CHARS: usize = 300;

pub async fn get_discover(
    State(pool): State<PgPool>,
    Query(query): Query<DiscoverQuery>,
) -> Result<Json<Discovery>, ApiError> {
    let question: Option<String> = query
        .q
        .as_deref()
        .map(str::trim)
        .filter(|q| !q.is_empty())
        .map(|q| q.chars().take(MAX_QUESTION_CHARS).collect());
    let slug = query
        .from
        .as_deref()
        .map(crate::api::parse_slug_or_404)
        .transpose()?;
    let origin = match &question {
        Some(question) => discover::Origin::Question(question),
        None => discover::Origin::Page(slug.as_ref().map(|s| s.as_str())),
    };
    let discovery = discover::discover(&pool, origin, query.k.clamp(1, MAX_K))
        .await?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(discovery))
}

#[derive(Deserialize)]
pub struct AskedBody {
    question: String,
    /// The top result the reader was shown.
    nearest: String,
}

/// Counts a question toward "Others asked". The browser sends it once a
/// question's results are on screen, rather than the search recording it,
/// because the search is a GET that the frontend server makes (it sees no
/// visitor) and that a reload repeats.
pub async fn post_discover_question(
    State(pool): State<PgPool>,
    State(limiter): State<Arc<RateLimiter>>,
    headers: HeaderMap,
    Json(body): Json<AskedBody>,
) -> Result<StatusCode, ApiError> {
    let ip = client_ip(&headers);
    limiter
        .check(&format!("asked:{ip}"), 20, Duration::from_secs(60))
        .map_err(|retry_after| ApiError::TooManyRequests { retry_after })?;
    let question: String = body
        .question
        .trim()
        .chars()
        .take(MAX_QUESTION_CHARS)
        .collect();
    let nearest = crate::api::parse_slug_or_404(&body.nearest)?;
    let user_agent = headers
        .get("user-agent")
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default();
    discover::record_question(
        &pool,
        &question,
        nearest.as_str(),
        &visitor_hash(&ip, user_agent),
    )
    .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// `GET /api/discover/map` — every embedded page placed by meaning; 404 when
/// nothing is embedded.
pub async fn get_discover_map(
    State(pool): State<PgPool>,
) -> Result<Json<discover::DiscoverMap>, ApiError> {
    discover::map(&pool)
        .await?
        .map(Json)
        .ok_or(ApiError::NotFound)
}

#[derive(Deserialize)]
pub struct SurpriseQuery {
    from: String,
    /// Which of the far-but-related pages to show; "Another" increments it.
    #[serde(default)]
    turn: usize,
}

/// `GET /api/discover/surprise?from=slug&turn=n`; 404 when the page isn't
/// published or isn't embedded.
pub async fn get_discover_surprise(
    State(pool): State<PgPool>,
    Query(query): Query<SurpriseQuery>,
) -> Result<Json<discover::Surprise>, ApiError> {
    let slug = crate::api::parse_slug_or_404(&query.from)?;
    discover::surprise(&pool, slug.as_str(), query.turn)
        .await?
        .map(Json)
        .ok_or(ApiError::NotFound)
}
