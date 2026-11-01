//! Builds the weighted graph `domain::connect` searches: the authored corpus
//! graph, augmented with similarity edges derived from stored embeddings.

use sqlx::PgPool;

use crate::domain::{
    AUTHORED_COST, Connection, CorpusGraph, EdgeKind, TAG_COST, WeightedEdge, semantic_cost,
    shortest_connection,
};
use crate::error::AppError;
use crate::infra::ai::embeddings;
use crate::infra::graph;

/// Semantic neighbours kept per document.
///
/// Six, because this builds a k-nearest-neighbour graph and `k` decides whether
/// the augmented graph stays a graph. Too high and every page is adjacent to
/// every other, "everything is two hops from everything", and the path stops
/// being an answer; too low and the graph fragments into the islands the
/// similarity edges exist to bridge.
const SEMANTIC_NEIGHBOURS: usize = 6;

/// A document's position in embedding space — the centroid of its chunks.
#[derive(sqlx::FromRow)]
pub(crate) struct Centroid {
    pub(crate) slug: String,
    pub(crate) embedding: pgvector::Vector,
}

/// Cosine distance, matching pgvector's `<=>` so the numbers here mean the same
/// thing they do on `/discover`.
pub(crate) fn cosine_distance(a: &[f32], b: &[f32]) -> f64 {
    let (mut dot, mut norm_a, mut norm_b) = (0.0_f64, 0.0_f64, 0.0_f64);
    for (x, y) in a.iter().zip(b) {
        dot += (*x as f64) * (*y as f64);
        norm_a += (*x as f64) * (*x as f64);
        norm_b += (*y as f64) * (*y as f64);
    }
    if norm_a == 0.0 || norm_b == 0.0 {
        return 1.0;
    }
    1.0 - dot / (norm_a.sqrt() * norm_b.sqrt())
}

/// Every published document's centroid, in one query.
///
/// One round trip and an in-process k-NN rather than a pgvector query per node:
/// at this corpus size the whole embedding set is a few hundred kilobytes, and
/// forty-odd index queries to build one graph would cost more than the arithmetic.
/// Revisit if the corpus reaches thousands, where the reverse is true.
pub(crate) async fn load_centroids(pool: &PgPool, model: &str) -> Result<Vec<Centroid>, AppError> {
    Ok(sqlx::query_as(
        "select d.slug, avg(e.embedding)::vector as embedding \
         from document_embeddings e \
         join documents d on d.id = e.document_id \
         where e.model = $1 and d.status = 'published' \
         group by d.slug",
    )
    .bind(model)
    .fetch_all(pool)
    .await?)
}

/// The corpus graph's own edges, priced.
fn authored_edges(corpus: &CorpusGraph) -> Vec<WeightedEdge> {
    corpus
        .edges
        .iter()
        .map(|edge| WeightedEdge {
            from: edge.from.clone(),
            to: edge.to.clone(),
            hop: match edge.kind {
                EdgeKind::Tag => crate::domain::Hop::Tag,
                _ => crate::domain::Hop::Authored,
            },
            cost: match edge.kind {
                EdgeKind::Tag => TAG_COST,
                _ => AUTHORED_COST,
            },
        })
        .collect()
}

/// Each document's `SEMANTIC_NEIGHBOURS` nearest others, priced by distance.
fn semantic_edges(centroids: &[Centroid]) -> Vec<WeightedEdge> {
    let vectors: Vec<(&str, &[f32])> = centroids
        .iter()
        .map(|c| (c.slug.as_str(), c.embedding.as_slice()))
        .collect();

    let mut edges = Vec::new();
    for (slug, vector) in &vectors {
        let mut scored: Vec<(f64, &str)> = vectors
            .iter()
            .filter(|(other, _)| other != slug)
            .map(|(other, other_vector)| (cosine_distance(vector, other_vector), *other))
            .collect();
        scored.sort_by(|a, b| a.0.total_cmp(&b.0));

        for (distance, other) in scored.into_iter().take(SEMANTIC_NEIGHBOURS) {
            // Emitted in both directions by different sources; `shortest_connection`
            // treats edges as undirected, so a duplicate only costs a little memory.
            edges.push(WeightedEdge {
                from: (*slug).to_owned(),
                to: other.to_owned(),
                hop: crate::domain::Hop::Semantic,
                cost: semantic_cost(distance),
            });
        }
    }
    edges
}

/// The shortest connection between two pages, over authored links first and
/// similarity where the links run out.
///
/// Degrades rather than fails: with no embeddings configured the search still
/// runs over the authored graph alone, which answers the question for any two
/// pages that are actually linked.
pub async fn connect(
    pool: &PgPool,
    from: &str,
    to: &str,
) -> Result<(Vec<Connection>, bool), AppError> {
    let corpus = graph::load_graph(pool).await?;
    let mut edges = authored_edges(&corpus);

    let model = embeddings::load_settings(pool).await.model;
    let centroids = load_centroids(pool, &model).await.unwrap_or_default();
    let semantic = !centroids.is_empty();
    edges.extend(semantic_edges(&centroids));

    Ok((
        shortest_connection(&edges, from, to).unwrap_or_default(),
        semantic,
    ))
}
