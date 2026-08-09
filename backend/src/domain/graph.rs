//! The corpus as a graph — pure derivation of nodes and edges from published
//! documents plus the `[[wikilink]]` pairs stored alongside them (ADR-032).
//!
//! No I/O: `infra::graph` loads the rows, this decides what an edge *is*.
//! That distinction is the whole point of the module — "which documents are
//! connected" is an editorial rule with real branches (how many shared tags
//! count as a relationship?), not a SQL detail.

use serde_json::Value as JsonValue;

use super::{Kind, public_path};

/// A published document, as far as the graph cares. Bodies are deliberately
/// absent: the graph never reads one, and loading them would be most of the
/// table.
pub struct GraphNodeSource {
    pub slug: String,
    pub title: String,
    pub summary: Option<String>,
    pub kind: Kind,
    pub metadata: JsonValue,
    pub published_at: Option<String>,
    pub reading_min: i32,
}

/// What connects two documents. Ordered by how strong a claim it is: an
/// author writing `[[a link]]` said these belong together; sharing tags only
/// suggests it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum EdgeKind {
    /// Tags in common — the weakest signal, and the only one nobody authored.
    Tag,
    /// Adjacent parts of the same series.
    Series,
    /// Chapter to its parent chapter in a wiki book.
    Wiki,
    /// An authored `[[wikilink]]`.
    Link,
}

impl EdgeKind {
    pub fn as_str(&self) -> &'static str {
        match self {
            EdgeKind::Tag => "tag",
            EdgeKind::Series => "series",
            EdgeKind::Wiki => "wiki",
            EdgeKind::Link => "link",
        }
    }
}

pub struct GraphNode {
    pub slug: String,
    pub title: String,
    pub summary: Option<String>,
    pub kind: Kind,
    pub href: String,
    /// Cluster membership — `metadata.topic`, falling back to the first tag.
    /// Empty when the document has neither, which the UI shows as "untopiced"
    /// rather than hiding.
    pub topic: String,
    pub tags: Vec<String>,
    pub published_at: Option<String>,
    pub reading_min: i32,
    /// Incident edges. Drives node radius, so the most-connected pages read
    /// as the hubs they are without anyone labelling them.
    pub degree: usize,
}

pub struct GraphEdge {
    pub from: String,
    pub to: String,
    pub kind: EdgeKind,
}

pub struct CorpusGraph {
    pub nodes: Vec<GraphNode>,
    pub edges: Vec<GraphEdge>,
    pub stats: GraphStats,
}

/// What the graph's *shape* is, as two numbers.
///
/// Both are Betti numbers of the graph read as a 1-complex, which is a fancy
/// name for two things that are cheap to compute and say something a node count
/// cannot: how many separate bodies of writing there are, and how densely the
/// biggest one is cross-linked.
pub struct GraphStats {
    /// β₀ — connected components. Islands of writing with no path between them.
    /// One means every page is reachable from every other.
    pub components: usize,
    /// β₁ — cycle rank, `edges − nodes + components`. The number of independent
    /// loops: how many links you could cut before the corpus starts falling into
    /// pieces. Zero means it is a forest — exactly one route between any two
    /// pages, which for a garden means it is a hierarchy, not a web.
    pub loops: usize,
}

/// Connected components over the undirected edge set, by union-find.
///
/// Union-find rather than a BFS because the edges are already a flat list of
/// pairs: there is no adjacency map to walk, and building one to then walk it
/// costs more than the near-constant-time unions.
fn count_components(nodes: &[GraphNode], edges: &[GraphEdge]) -> usize {
    let index: std::collections::HashMap<&str, usize> = nodes
        .iter()
        .enumerate()
        .map(|(i, node)| (node.slug.as_str(), i))
        .collect();

    let mut parent: Vec<usize> = (0..nodes.len()).collect();

    // Iterative, with path compression on the way back up: a recursive `find`
    // would be a stack depth of the longest chain, and the corpus decides that.
    fn find(parent: &mut [usize], mut node: usize) -> usize {
        let mut root = node;
        while parent[root] != root {
            root = parent[root];
        }
        while parent[node] != root {
            let next = parent[node];
            parent[node] = root;
            node = next;
        }
        root
    }

    let mut components = nodes.len();
    for edge in edges {
        let (Some(&from), Some(&to)) = (index.get(edge.from.as_str()), index.get(edge.to.as_str()))
        else {
            continue;
        };
        let (from_root, to_root) = (find(&mut parent, from), find(&mut parent, to));
        if from_root != to_root {
            parent[from_root] = to_root;
            components -= 1;
        }
    }
    components
}

/// Two documents get a tag edge only from this many shared tags. One shared
/// tag is near-universal in a focused blog — every Rust post shares `rust`
/// with every other, which draws a complete subgraph and hides the structure
/// the graph exists to show.
const SHARED_TAGS_FOR_AN_EDGE: usize = 2;

/// Builds the graph. `links` are `(from_slug, to_slug)` pairs from
/// `document_links`; pairs pointing outside `sources` (a link to a draft, or
/// to a page not written yet) are dropped, since a graph edge needs two
/// endpoints to draw between.
pub fn build_graph(sources: Vec<GraphNodeSource>, links: &[(String, String)]) -> CorpusGraph {
    // Metadata is kept beside each node until the edges are derived — series
    // membership and wiki placement live in it, and both are read once here
    // rather than copied onto every node for the frontend to re-derive.
    let mut placed: Vec<(GraphNode, JsonValue)> = sources
        .into_iter()
        .filter_map(|source| {
            let href = public_path(source.kind, &source.slug, &source.metadata)?;
            let tags = tags_of(&source.metadata);
            let node = GraphNode {
                topic: topic_of(&source.metadata, &tags),
                slug: source.slug,
                title: source.title,
                summary: source.summary,
                kind: source.kind,
                href,
                tags,
                published_at: source.published_at,
                reading_min: source.reading_min,
                degree: 0,
            };
            Some((node, source.metadata))
        })
        .collect();
    placed.sort_by(|(a, _), (b, _)| a.slug.cmp(&b.slug));

    let mut edges = EdgeSet::new(placed.iter().map(|(node, _)| node.slug.as_str()));

    for (from, to) in links {
        edges.add(from, to, EdgeKind::Link);
    }
    add_series_edges(&mut edges, &placed);
    add_wiki_edges(&mut edges, &placed);
    add_tag_edges(&mut edges, &placed);

    let (mut nodes, edges): (Vec<GraphNode>, Vec<GraphEdge>) = (
        placed.into_iter().map(|(node, _)| node).collect(),
        edges.finish(),
    );
    let mut degrees: std::collections::HashMap<&str, usize> = std::collections::HashMap::new();
    for edge in &edges {
        *degrees.entry(edge.from.as_str()).or_default() += 1;
        *degrees.entry(edge.to.as_str()).or_default() += 1;
    }
    for node in &mut nodes {
        node.degree = degrees.get(node.slug.as_str()).copied().unwrap_or(0);
    }

    let components = count_components(&nodes, &edges);
    let stats = GraphStats {
        components,
        // `EdgeSet` keeps one edge per unordered pair, so this is a simple graph
        // and the identity holds without deduplicating first.
        loops: (edges.len() + components).saturating_sub(nodes.len()),
    };

    CorpusGraph {
        nodes,
        edges,
        stats,
    }
}

/// Consecutive parts of a series, in reading order. Only *adjacent* parts get
/// an edge: a six-part series joined pairwise would draw fifteen edges and
/// look like a cluster, where the thing it actually is is a chain.
fn add_series_edges(edges: &mut EdgeSet, placed: &[(GraphNode, JsonValue)]) {
    let mut by_series: std::collections::HashMap<String, Vec<(i64, &str)>> =
        std::collections::HashMap::new();
    for (node, metadata) in placed {
        if let Some((name, part)) = series_of(metadata) {
            by_series
                .entry(name)
                .or_default()
                .push((part, node.slug.as_str()));
        }
    }
    for mut parts in by_series.into_values() {
        parts.sort_by_key(|(part, slug)| (*part, *slug));
        for pair in parts.windows(2) {
            edges.add(pair[0].1, pair[1].1, EdgeKind::Series);
        }
    }
}

/// Chapter to parent chapter. A root chapter's `parent` is null, so it hangs
/// off the book node itself — which is a document too, and already a node.
fn add_wiki_edges(edges: &mut EdgeSet, placed: &[(GraphNode, JsonValue)]) {
    for (node, metadata) in placed {
        let Some(wiki) = metadata.get("wiki") else {
            continue;
        };
        let parent = wiki
            .get("parent")
            .and_then(JsonValue::as_str)
            .or_else(|| wiki.get("book").and_then(JsonValue::as_str));
        if let Some(parent) = parent {
            edges.add(&node.slug, parent, EdgeKind::Wiki);
        }
    }
}

fn add_tag_edges(edges: &mut EdgeSet, placed: &[(GraphNode, JsonValue)]) {
    for (index, (node, _)) in placed.iter().enumerate() {
        for (other, _) in placed.iter().skip(index + 1) {
            let shared = node
                .tags
                .iter()
                .filter(|tag| other.tags.contains(tag))
                .count();
            if shared >= SHARED_TAGS_FOR_AN_EDGE {
                edges.add(&node.slug, &other.slug, EdgeKind::Tag);
            }
        }
    }
}

fn series_of(metadata: &JsonValue) -> Option<(String, i64)> {
    let series = metadata.get("series")?;
    let name = series.get("name")?.as_str()?.trim().to_owned();
    // A part written as a JSON string ("2") is common from form input, so
    // both shapes are accepted rather than silently dropping the membership.
    let part = series
        .get("part")
        .and_then(|p| p.as_i64().or_else(|| p.as_str()?.parse().ok()))
        .unwrap_or(0);
    (!name.is_empty()).then_some((name, part))
}

/// Accumulates edges, keeping one per unordered pair — the strongest kind
/// wins, so a series' two parts that also link to each other read as a link,
/// not as a duplicate pair drawn twice.
struct EdgeSet {
    known: std::collections::HashSet<String>,
    edges: std::collections::HashMap<(String, String), GraphEdge>,
}

impl EdgeSet {
    fn new<'a>(slugs: impl Iterator<Item = &'a str>) -> Self {
        Self {
            known: slugs.map(str::to_owned).collect(),
            edges: std::collections::HashMap::new(),
        }
    }

    fn add(&mut self, from: &str, to: &str, kind: EdgeKind) {
        if from == to || !self.known.contains(from) || !self.known.contains(to) {
            return;
        }
        let key = if from < to {
            (from.to_owned(), to.to_owned())
        } else {
            (to.to_owned(), from.to_owned())
        };
        let entry = self.edges.entry(key).or_insert(GraphEdge {
            from: from.to_owned(),
            to: to.to_owned(),
            kind,
        });
        if kind > entry.kind {
            entry.kind = kind;
            entry.from = from.to_owned();
            entry.to = to.to_owned();
        }
    }

    /// Sorted, so two runs over the same corpus produce byte-identical
    /// responses — a graph whose edge order shuffled per request would
    /// invalidate caches and make the layout jump between loads.
    fn finish(self) -> Vec<GraphEdge> {
        let mut edges: Vec<GraphEdge> = self.edges.into_values().collect();
        edges.sort_by(|a, b| (&a.from, &a.to).cmp(&(&b.from, &b.to)));
        edges
    }
}

fn tags_of(metadata: &JsonValue) -> Vec<String> {
    metadata
        .get("tags")
        .and_then(JsonValue::as_array)
        .map(|tags| {
            tags.iter()
                .filter_map(JsonValue::as_str)
                .map(|tag| tag.trim().to_lowercase())
                .filter(|tag| !tag.is_empty())
                .collect()
        })
        .unwrap_or_default()
}

fn topic_of(metadata: &JsonValue, tags: &[String]) -> String {
    metadata
        .get("topic")
        .and_then(JsonValue::as_str)
        .map(|topic| topic.trim().to_lowercase())
        .filter(|topic| !topic.is_empty())
        .or_else(|| tags.first().cloned())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn post(slug: &str, metadata: JsonValue) -> GraphNodeSource {
        GraphNodeSource {
            slug: slug.to_owned(),
            title: slug.to_owned(),
            summary: None,
            kind: Kind::Post,
            metadata,
            published_at: None,
            reading_min: 3,
        }
    }

    fn edge_between<'a>(graph: &'a CorpusGraph, a: &str, b: &str) -> Option<&'a GraphEdge> {
        graph
            .edges
            .iter()
            .find(|e| (e.from == a && e.to == b) || (e.from == b && e.to == a))
    }

    #[test]
    fn a_link_to_a_document_outside_the_corpus_draws_no_edge() {
        let graph = build_graph(
            vec![post("a", serde_json::json!({}))],
            &[("a".to_owned(), "still-a-draft".to_owned())],
        );
        assert!(graph.edges.is_empty());
        assert_eq!(graph.nodes[0].degree, 0);
    }

    #[test]
    fn one_shared_tag_is_not_enough_for_an_edge_but_two_are() {
        let graph = build_graph(
            vec![
                post("a", serde_json::json!({ "tags": ["rust", "async"] })),
                post("b", serde_json::json!({ "tags": ["rust", "wasm"] })),
                post("c", serde_json::json!({ "tags": ["rust", "async"] })),
            ],
            &[],
        );
        assert!(edge_between(&graph, "a", "b").is_none());
        assert_eq!(
            edge_between(&graph, "a", "c").map(|e| e.kind),
            Some(EdgeKind::Tag)
        );
    }

    #[test]
    fn an_authored_link_outranks_a_tag_edge_between_the_same_pair() {
        let graph = build_graph(
            vec![
                post("a", serde_json::json!({ "tags": ["rust", "async"] })),
                post("b", serde_json::json!({ "tags": ["rust", "async"] })),
            ],
            &[("a".to_owned(), "b".to_owned())],
        );
        assert_eq!(graph.edges.len(), 1);
        assert_eq!(graph.edges[0].kind, EdgeKind::Link);
    }

    #[test]
    fn a_series_is_a_chain_not_a_clique() {
        let part = |n: i64| serde_json::json!({ "series": { "name": "db", "part": n } });
        let graph = build_graph(
            vec![
                post("one", part(1)),
                post("two", part(2)),
                post("three", part(3)),
            ],
            &[],
        );
        assert_eq!(graph.edges.len(), 2);
        assert!(edge_between(&graph, "one", "two").is_some());
        assert!(edge_between(&graph, "two", "three").is_some());
        assert!(edge_between(&graph, "one", "three").is_none());
    }

    #[test]
    fn a_series_part_stored_as_a_string_still_orders_the_chain() {
        let part = |n: &str| serde_json::json!({ "series": { "name": "db", "part": n } });
        let graph = build_graph(vec![post("one", part("1")), post("two", part("2"))], &[]);
        assert!(edge_between(&graph, "one", "two").is_some());
    }

    #[test]
    fn a_wiki_chapter_links_to_its_parent_and_a_root_chapter_to_its_book() {
        let chapter = |slug: &str, parent: Option<&str>| GraphNodeSource {
            slug: slug.to_owned(),
            title: slug.to_owned(),
            summary: None,
            kind: Kind::Wiki,
            metadata: serde_json::json!({ "wiki": { "book": "rust", "parent": parent } }),
            published_at: None,
            reading_min: 2,
        };
        let graph = build_graph(
            vec![
                chapter("rust", None),
                chapter("ownership", None),
                chapter("borrowing", Some("ownership")),
            ],
            &[],
        );
        assert_eq!(
            edge_between(&graph, "ownership", "rust").map(|e| e.kind),
            Some(EdgeKind::Wiki)
        );
        assert_eq!(
            edge_between(&graph, "borrowing", "ownership").map(|e| e.kind),
            Some(EdgeKind::Wiki)
        );
    }

    #[test]
    fn isolated_pages_are_each_their_own_component_and_close_no_loops() {
        let graph = build_graph(
            vec![
                post("a", serde_json::json!({})),
                post("b", serde_json::json!({})),
                post("c", serde_json::json!({})),
            ],
            &[],
        );
        assert_eq!(graph.stats.components, 3);
        assert_eq!(graph.stats.loops, 0);
    }

    #[test]
    fn a_chain_is_one_component_and_still_a_tree() {
        let graph = build_graph(
            vec![
                post("a", serde_json::json!({})),
                post("b", serde_json::json!({})),
                post("c", serde_json::json!({})),
            ],
            &[
                ("a".to_owned(), "b".to_owned()),
                ("b".to_owned(), "c".to_owned()),
            ],
        );
        assert_eq!(graph.stats.components, 1);
        // Three nodes, two edges: a path has no loop to cut.
        assert_eq!(graph.stats.loops, 0);
    }

    #[test]
    fn closing_a_triangle_creates_exactly_one_loop() {
        let graph = build_graph(
            vec![
                post("a", serde_json::json!({})),
                post("b", serde_json::json!({})),
                post("c", serde_json::json!({})),
            ],
            &[
                ("a".to_owned(), "b".to_owned()),
                ("b".to_owned(), "c".to_owned()),
                ("c".to_owned(), "a".to_owned()),
            ],
        );
        assert_eq!(graph.stats.components, 1);
        assert_eq!(graph.stats.loops, 1);
    }

    #[test]
    fn two_separate_clusters_each_keep_their_own_loops() {
        // A triangle and a disconnected pair: β₀ = 2, β₁ = 1 for the triangle.
        let graph = build_graph(
            vec![
                post("a", serde_json::json!({})),
                post("b", serde_json::json!({})),
                post("c", serde_json::json!({})),
                post("x", serde_json::json!({})),
                post("y", serde_json::json!({})),
            ],
            &[
                ("a".to_owned(), "b".to_owned()),
                ("b".to_owned(), "c".to_owned()),
                ("c".to_owned(), "a".to_owned()),
                ("x".to_owned(), "y".to_owned()),
            ],
        );
        assert_eq!(graph.stats.components, 2);
        assert_eq!(graph.stats.loops, 1);
    }

    #[test]
    fn degree_counts_every_incident_edge_once() {
        let graph = build_graph(
            vec![
                post("hub", serde_json::json!({})),
                post("a", serde_json::json!({})),
                post("b", serde_json::json!({})),
            ],
            &[
                ("hub".to_owned(), "a".to_owned()),
                ("b".to_owned(), "hub".to_owned()),
                // A second link along an existing pair is still one edge.
                ("a".to_owned(), "hub".to_owned()),
            ],
        );
        let hub = graph.nodes.iter().find(|n| n.slug == "hub").unwrap();
        assert_eq!(hub.degree, 2);
    }

    #[test]
    fn topic_falls_back_to_the_first_tag() {
        let graph = build_graph(
            vec![
                post("a", serde_json::json!({ "tags": ["Rust", "async"] })),
                post(
                    "b",
                    serde_json::json!({ "topic": "Infosec", "tags": ["ctf"] }),
                ),
            ],
            &[],
        );
        assert_eq!(graph.nodes[0].topic, "rust");
        assert_eq!(graph.nodes[1].topic, "infosec");
    }
}
