//! *"How are these two pages connected?"* — shortest path over a corpus graph
//! that has been augmented with similarity edges, so the question has an answer
//! even when no chain of authored links exists.
//!
//! Dijkstra rather than BFS because **the edges are not equal**. An authored
//! `[[wikilink]]` is a connection someone made on purpose; a semantic edge is
//! an observation that two pages use similar language. Treating both as one hop
//! would let a chain of vague resemblances beat a chain of real links, and the
//! answer would stop being interesting. Weighting is also what keeps the graph
//! from densifying into "everything is two hops from everything" — the failure
//! mode of unweighted threshold edges.

use std::cmp::Reverse;
use std::collections::{BinaryHeap, HashMap};

/// Why two pages are adjacent, and how much crossing that costs.
///
/// Costs are integers in thousandths so the priority queue can order them
/// without a float wrapper — `f64` is not `Ord`, and a total order is the one
/// thing Dijkstra's queue actually requires.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Hop {
    /// An authored `[[wikilink]]`, a series step, or a wiki chapter.
    Authored,
    /// Shared tags — inferred, not written, so it costs more than a link.
    Tag,
    /// Similar embeddings. Cost rises with cosine distance, so a close pair is
    /// nearly as cheap as a link and a distant one is barely worth crossing.
    Semantic,
}

impl Hop {
    pub fn as_str(self) -> &'static str {
        match self {
            Hop::Authored => "authored",
            Hop::Tag => "tag",
            Hop::Semantic => "semantic",
        }
    }
}

/// An edge the path search may cross.
#[derive(Debug, Clone)]
pub struct WeightedEdge {
    pub from: String,
    pub to: String,
    pub hop: Hop,
    /// Thousandths. An authored edge is 1000 by definition; everything else is
    /// priced against it.
    pub cost: u64,
}

/// One step of the answer: *from here, by this kind of connection, to there.*
#[derive(Debug, Clone)]
pub struct Connection {
    pub from: String,
    pub to: String,
    pub hop: Hop,
    pub cost: u64,
}

/// Cost of crossing an authored link — the unit everything else is priced in.
pub const AUTHORED_COST: u64 = 1_000;

/// A shared-tag edge, priced at two links: it is a real signal, but nobody
/// chose it, and a path made of tag hops is a path made of coincidences.
pub const TAG_COST: u64 = 2_000;

/// Turns a cosine distance into a crossing cost.
///
/// `1000 + distance × 4000`, so an almost-identical pair (distance ≈ 0.05) costs
/// about 1.2 links and a barely-related one (≈ 0.6) costs about 3.4. Always
/// dearer than an authored link, which is the ordering that matters: given the
/// choice between "someone linked these" and "these read similarly", the path
/// should prefer the link.
pub fn semantic_cost(distance: f64) -> u64 {
    AUTHORED_COST + (distance.clamp(0.0, 2.0) * 4_000.0) as u64
}

/// Dijkstra from `from` to `to`. `None` when they are in different components
/// of the augmented graph — which, once similarity edges are in, means the two
/// pages genuinely have nothing in common rather than merely nothing written.
pub fn shortest_connection(
    edges: &[WeightedEdge],
    from: &str,
    to: &str,
) -> Option<Vec<Connection>> {
    if from == to {
        return Some(Vec::new());
    }

    // Undirected: reachability is symmetric here. A link from A to B means you
    // can get between them, whichever end you started at.
    let mut adjacency: HashMap<&str, Vec<(&str, Hop, u64)>> = HashMap::new();
    for edge in edges {
        adjacency.entry(edge.from.as_str()).or_default().push((
            edge.to.as_str(),
            edge.hop,
            edge.cost,
        ));
        adjacency.entry(edge.to.as_str()).or_default().push((
            edge.from.as_str(),
            edge.hop,
            edge.cost,
        ));
    }

    let mut best: HashMap<&str, u64> = HashMap::from([(from, 0)]);
    let mut came_from: HashMap<&str, (&str, Hop, u64)> = HashMap::new();
    // `Reverse` turns Rust's max-heap into the min-heap Dijkstra needs.
    let mut queue: BinaryHeap<Reverse<(u64, &str)>> = BinaryHeap::from([Reverse((0, from))]);

    while let Some(Reverse((cost, node))) = queue.pop() {
        if node == to {
            break;
        }
        // A node can be queued more than once, at decreasing costs; the stale
        // entries are skipped rather than removed, which is cheaper than a
        // decrease-key and equivalent.
        if cost > *best.get(node).unwrap_or(&u64::MAX) {
            continue;
        }
        for &(next, hop, step) in adjacency.get(node).into_iter().flatten() {
            let candidate = cost + step;
            if candidate < *best.get(next).unwrap_or(&u64::MAX) {
                best.insert(next, candidate);
                came_from.insert(next, (node, hop, step));
                queue.push(Reverse((candidate, next)));
            }
        }
    }

    best.get(to)?;

    let mut path = Vec::new();
    let mut cursor = to;
    while cursor != from {
        let &(previous, hop, cost) = came_from.get(cursor)?;
        path.push(Connection {
            from: previous.to_owned(),
            to: cursor.to_owned(),
            hop,
            cost,
        });
        cursor = previous;
    }
    path.reverse();
    Some(path)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn edge(from: &str, to: &str, hop: Hop, cost: u64) -> WeightedEdge {
        WeightedEdge {
            from: from.to_owned(),
            to: to.to_owned(),
            hop,
            cost,
        }
    }

    #[test]
    fn a_page_is_zero_hops_from_itself() {
        assert_eq!(shortest_connection(&[], "a", "a").unwrap().len(), 0);
    }

    #[test]
    fn unconnected_pages_have_no_path() {
        let edges = [edge("a", "b", Hop::Authored, AUTHORED_COST)];
        assert!(shortest_connection(&edges, "a", "z").is_none());
    }

    #[test]
    fn the_path_can_be_walked_end_to_end() {
        let edges = [
            edge("a", "b", Hop::Authored, AUTHORED_COST),
            edge("b", "c", Hop::Authored, AUTHORED_COST),
        ];
        let path = shortest_connection(&edges, "a", "c").unwrap();
        assert_eq!(path.len(), 2);
        assert_eq!(path[0].from, "a");
        assert_eq!(path[0].to, path[1].from);
        assert_eq!(path[1].to, "c");
    }

    /// The reason this is Dijkstra and not BFS: the two-hop authored route must
    /// win over the single semantic hop, because a chain of real links is a
    /// better answer than one vague resemblance.
    #[test]
    fn two_authored_hops_beat_one_distant_semantic_hop() {
        let edges = [
            edge("a", "b", Hop::Authored, AUTHORED_COST),
            edge("b", "c", Hop::Authored, AUTHORED_COST),
            edge("a", "c", Hop::Semantic, semantic_cost(0.6)),
        ];
        let path = shortest_connection(&edges, "a", "c").unwrap();
        assert_eq!(path.len(), 2, "expected the authored route");
        assert!(path.iter().all(|step| step.hop == Hop::Authored));
    }

    /// …and the converse, so the weighting is a real trade rather than a
    /// blanket preference: a near-identical pair is cheaper than two links.
    #[test]
    fn one_close_semantic_hop_beats_two_authored_hops() {
        let edges = [
            edge("a", "b", Hop::Authored, AUTHORED_COST),
            edge("b", "c", Hop::Authored, AUTHORED_COST),
            edge("a", "c", Hop::Semantic, semantic_cost(0.05)),
        ];
        let path = shortest_connection(&edges, "a", "c").unwrap();
        assert_eq!(path.len(), 1);
        assert_eq!(path[0].hop, Hop::Semantic);
    }

    #[test]
    fn a_closer_semantic_hop_costs_less_than_a_distant_one() {
        assert!(semantic_cost(0.1) < semantic_cost(0.9));
        assert!(
            semantic_cost(0.0) >= AUTHORED_COST,
            "never cheaper than a link"
        );
    }

    #[test]
    fn direction_does_not_matter() {
        let edges = [edge("a", "b", Hop::Authored, AUTHORED_COST)];
        assert_eq!(shortest_connection(&edges, "b", "a").unwrap().len(), 1);
    }
}
