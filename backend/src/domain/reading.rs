//! Reading paths — *"what should I read before this, and in what order?"*
//!
//! Two algorithms answering two different questions over the corpus graph:
//! **greedy set cover** picks *which* pages, **topological sort** picks the
//! *order*. Keeping them separate matters — a set that covers a topic is not
//! automatically a sequence you can read, and a sequence is not automatically
//! a set worth reading.

use super::graph::{CorpusGraph, EdgeKind, GraphEdge};

/// Why a step sits where it does.
///
/// Reported per step because the two are not equally trustworthy, and a reader
/// deserves to know which is which. A dependency is something the author wrote
/// down — part 2 follows part 1. A rank tie-break is a heuristic: *this page is
/// more central, so it is probably more foundational*, which is a guess that a
/// summary page can easily break.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OrderedBy {
    /// Forced by an authored ordering — series part numbers or wiki chapters.
    Dependency,
    /// Nothing ordered it; placed by PageRank among the pages available at that
    /// point.
    Rank,
}

#[derive(Debug, Clone)]
pub struct ReadingStep {
    pub slug: String,
    pub ordered_by: OrderedBy,
}

#[derive(Debug, Clone)]
pub struct ReadingPath {
    pub steps: Vec<ReadingStep>,
    /// Pages in the target's neighbourhood the path covers.
    pub covered: usize,
    /// Pages in the neighbourhood in total. `covered / neighbourhood` is the
    /// honest measure of how much of the surrounding material the path touches.
    pub neighbourhood: usize,
}

/// An edge that asserts a reading order, normalised to `(before, after)`.
///
/// The two kinds that carry one store it in opposite directions, which is a
/// trap worth naming: `add_series_edges` runs earlier part → later part, while
/// `add_wiki_edges` runs child chapter → parent, and you read the parent first.
/// Reading `from`/`to` directly would order series correctly and wiki backwards.
///
/// A `[[wikilink]]` asserts nothing about order — a post links forward to its
/// sequel as readily as back to its background — so it is not a sequence edge.
fn sequence(edge: &GraphEdge) -> Option<(&str, &str)> {
    match edge.kind {
        EdgeKind::Series => Some((edge.from.as_str(), edge.to.as_str())),
        EdgeKind::Wiki => Some((edge.to.as_str(), edge.from.as_str())),
        EdgeKind::Link | EdgeKind::Tag => None,
    }
}

/// Edges a reading path may traverse at all.
///
/// **Not tag edges.** A shared tag means two pages are *about* similar things,
/// which is the right signal for "what else should I look at" — Discover's
/// question — and the wrong one for "what should I read first". Left in, the
/// path to a parser post picks up Raft leader election because both are tagged
/// `rust`: a true statement about tags, and useless advice to a reader. Every
/// edge kept here is one the author wrote — a `[[wikilink]]`, a series step, or
/// a wiki chapter.
fn is_authored(kind: EdgeKind) -> bool {
    !matches!(kind, EdgeKind::Tag)
}

/// Pages that could sensibly precede `slug`.
///
/// Sequence edges are followed **backwards only**: part 4 is not preparation
/// for part 3, and listing it as such was the first thing this got wrong. Links
/// have no direction worth trusting, so they count both ways.
fn prerequisites_of<'a>(graph: &'a CorpusGraph, slug: &str) -> Vec<&'a str> {
    let mut out: Vec<&str> = vec![];
    for edge in &graph.edges {
        if !is_authored(edge.kind) {
            continue;
        }
        match sequence(edge) {
            Some((before, after)) if after == slug => out.push(before),
            Some(_) => {}
            None => {
                if edge.from == slug {
                    out.push(edge.to.as_str());
                } else if edge.to == slug {
                    out.push(edge.from.as_str());
                }
            }
        }
    }
    out.sort_unstable();
    out.dedup();
    out
}

/// Every page `slug` touches over an authored edge, either way.
///
/// Undirected on purpose, and only used for *coverage*: "does picking this page
/// account for that one" is a question about adjacency, not about order.
fn touches<'a>(graph: &'a CorpusGraph, slug: &str) -> Vec<&'a str> {
    let mut out: Vec<&str> = vec![];
    for edge in &graph.edges {
        if !is_authored(edge.kind) {
            continue;
        }
        if edge.from == slug {
            out.push(edge.to.as_str());
        } else if edge.to == slug {
            out.push(edge.from.as_str());
        }
    }
    out.sort_unstable();
    out.dedup();
    out
}

/// Builds a reading path for `target`: at most `max_steps` pages, ordered.
///
/// The set is chosen by **greedy set cover** over the target's neighbourhood.
/// Exact set cover is NP-hard; greedy is provably within `ln(n)` of optimal,
/// which is a good trade for a reading list nobody will prove optimal anyway.
///
/// Coverage is defined over the **link graph** — a page covers itself plus the
/// pages it touches — rather than over extracted concepts. That keeps it exact
/// and free of NLP: whether page A covers page B is a fact about the graph, not
/// a judgement about prose.
pub fn reading_path(graph: &CorpusGraph, target: &str, max_steps: usize) -> ReadingPath {
    let goal: Vec<&str> = prerequisites_of(graph, target);
    let total = goal.len();

    if total == 0 || max_steps == 0 {
        return ReadingPath {
            steps: vec![ReadingStep {
                slug: target.to_owned(),
                ordered_by: OrderedBy::Rank,
            }],
            covered: 0,
            neighbourhood: 0,
        };
    }

    // Two phases, because a minimum cover alone makes a poor reading list.
    //
    // Cover first: greedily take the page that covers the most of what is still
    // uncovered. On a three-part series that picks part 2 and stops — part 2
    // touches parts 1 and 3, so it *covers* them — which is a correct minimum
    // cover and a useless thing to hand a reader.
    //
    // Then fill: spend whatever budget is left on the remaining neighbours by
    // rank. Set cover therefore decides *priority* when the neighbourhood is
    // larger than the budget, which is the case it was chosen for, and stops
    // deciding anything when everything fits.
    let mut uncovered: Vec<&str> = goal.clone();
    let mut chosen: Vec<&str> = Vec::new();
    let budget = max_steps.saturating_sub(1);

    while chosen.len() < budget && !uncovered.is_empty() {
        let best = goal
            .iter()
            .filter(|slug| !chosen.contains(*slug))
            .max_by_key(|slug| {
                let covers = touches(graph, slug);
                let gain = uncovered
                    .iter()
                    .filter(|need| **need == **slug || covers.contains(need))
                    .count();
                // Rank breaks ties so the choice is deterministic and prefers
                // the more central of two equally useful pages.
                (gain, ordered_rank(graph, slug))
            })
            .copied();

        let Some(pick) = best else { break };
        let covers = touches(graph, pick);
        let before = uncovered.len();
        uncovered.retain(|need| *need != pick && !covers.contains(need));
        chosen.push(pick);
        // No progress means nothing left can cover the remainder; the fill
        // phase below still gets a chance to include those pages directly.
        if uncovered.len() == before {
            break;
        }
    }

    let covered = total - uncovered.len();

    for slug in goal.iter() {
        if chosen.len() >= budget {
            break;
        }
        if !chosen.contains(slug) {
            chosen.push(slug);
        }
    }
    chosen.sort_by_key(|slug| std::cmp::Reverse(ordered_rank(graph, slug)));
    chosen.truncate(budget);

    let mut steps = order_steps(graph, &chosen);
    steps.push(ReadingStep {
        slug: target.to_owned(),
        ordered_by: OrderedBy::Dependency,
    });

    ReadingPath {
        steps,
        covered,
        neighbourhood: total,
    }
}

/// PageRank as a sortable integer — `f64` is not `Ord`, and scaling keeps the
/// comparison total without dragging a float-ordering wrapper in for one use.
fn ordered_rank(graph: &CorpusGraph, slug: &str) -> u64 {
    graph
        .nodes
        .iter()
        .find(|node| node.slug == slug)
        .map(|node| (node.rank * 1e12) as u64)
        .unwrap_or(0)
}

/// Kahn's algorithm over dependency edges only, taking the highest-ranked page
/// among those currently available.
///
/// Not longest-path/CPM: that finds the deepest single chain and says nothing
/// about pages off it, so it cannot order a *set*.
fn order_steps(graph: &CorpusGraph, chosen: &[&str]) -> Vec<ReadingStep> {
    // `prerequisites[i]` = indices within `chosen` that must come before `i`.
    let mut prerequisites: Vec<Vec<usize>> = vec![Vec::new(); chosen.len()];
    for edge in &graph.edges {
        let Some((before, after)) = sequence(edge) else {
            continue;
        };
        let (Some(before), Some(after)) = (
            chosen.iter().position(|s| *s == before),
            chosen.iter().position(|s| *s == after),
        ) else {
            continue;
        };
        prerequisites[after].push(before);
    }

    let constrained: Vec<bool> = prerequisites.iter().map(|p| !p.is_empty()).collect();
    let mut done = vec![false; chosen.len()];
    let mut steps = Vec::with_capacity(chosen.len());

    for _ in 0..chosen.len() {
        let next = (0..chosen.len())
            .filter(|i| !done[*i])
            .filter(|i| prerequisites[*i].iter().all(|p| done[*p]))
            .max_by_key(|i| ordered_rank(graph, chosen[*i]));

        // A cycle among dependency edges would leave nothing available. Series
        // and wiki order should never produce one, but the graph is data — fall
        // back to rank order rather than dropping the remaining pages.
        let Some(index) = next.or_else(|| (0..chosen.len()).find(|i| !done[*i])) else {
            break;
        };

        done[index] = true;
        steps.push(ReadingStep {
            slug: chosen[index].to_owned(),
            ordered_by: if constrained[index] {
                OrderedBy::Dependency
            } else {
                OrderedBy::Rank
            },
        });
    }

    steps
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::domain::Kind;
    use crate::domain::graph::{GraphNodeSource, build_graph};

    fn page(slug: &str, metadata: serde_json::Value) -> GraphNodeSource {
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

    fn series(slug: &str, part: u64) -> GraphNodeSource {
        page(
            slug,
            serde_json::json!({ "series": { "name": "A Series", "part": part } }),
        )
    }

    #[test]
    fn a_page_with_no_neighbours_is_its_own_path() {
        let graph = build_graph(vec![page("alone", serde_json::json!({}))], &[]);
        let path = reading_path(&graph, "alone", 6);
        assert_eq!(path.steps.len(), 1);
        assert_eq!(path.steps[0].slug, "alone");
        assert_eq!(path.neighbourhood, 0);
    }

    #[test]
    fn the_target_is_always_the_last_step() {
        let graph = build_graph(
            vec![
                page("target", serde_json::json!({})),
                page("a", serde_json::json!({})),
                page("b", serde_json::json!({})),
            ],
            &[
                ("target".to_owned(), "a".to_owned()),
                ("target".to_owned(), "b".to_owned()),
            ],
        );
        let path = reading_path(&graph, "target", 6);
        assert_eq!(path.steps.last().unwrap().slug, "target");
    }

    #[test]
    fn series_parts_are_ordered_by_their_numbers_not_by_rank() {
        // Three parts, plus a hub linking to the last one so rank would
        // otherwise want to lead with it.
        let graph = build_graph(
            vec![
                series("part-1", 1),
                series("part-2", 2),
                series("part-3", 3),
                page("target", serde_json::json!({})),
            ],
            &[
                ("target".to_owned(), "part-1".to_owned()),
                ("target".to_owned(), "part-2".to_owned()),
                ("target".to_owned(), "part-3".to_owned()),
            ],
        );
        let path = reading_path(&graph, "target", 6);
        let order: Vec<&str> = path.steps.iter().map(|s| s.slug.as_str()).collect();
        let at = |slug: &str| order.iter().position(|s| *s == slug);
        assert!(at("part-1") < at("part-2"), "{order:?}");
        assert!(at("part-2") < at("part-3"), "{order:?}");
    }

    #[test]
    fn a_step_forced_by_series_order_is_labelled_a_dependency() {
        let graph = build_graph(
            vec![
                series("part-1", 1),
                series("part-2", 2),
                page("target", serde_json::json!({})),
            ],
            &[
                ("target".to_owned(), "part-1".to_owned()),
                ("target".to_owned(), "part-2".to_owned()),
            ],
        );
        let path = reading_path(&graph, "target", 6);
        let step = |slug: &str| {
            path.steps
                .iter()
                .find(|s| s.slug == slug)
                .unwrap()
                .ordered_by
        };
        // Nothing precedes part 1, so its position is a rank choice; part 2 is
        // pinned behind it.
        assert_eq!(step("part-1"), OrderedBy::Rank);
        assert_eq!(step("part-2"), OrderedBy::Dependency);
    }

    /// The bug this test exists for: part 4 is not preparation for part 3.
    /// Sequence edges are undirected in the graph's storage and were being read
    /// both ways, so a later part turned up as a prerequisite of an earlier one.
    #[test]
    fn a_later_series_part_is_never_a_prerequisite_of_an_earlier_one() {
        let graph = build_graph(
            vec![
                series("part-1", 1),
                series("part-2", 2),
                series("part-3", 3),
            ],
            &[],
        );
        let path = reading_path(&graph, "part-2", 6);
        let slugs: Vec<&str> = path.steps.iter().map(|s| s.slug.as_str()).collect();
        assert!(
            slugs.contains(&"part-1"),
            "part 1 comes before part 2: {slugs:?}"
        );
        assert!(
            !slugs.contains(&"part-3"),
            "part 3 comes after it: {slugs:?}"
        );
    }

    #[test]
    fn a_wiki_chapter_is_preceded_by_its_parent_not_the_other_way_round() {
        // `add_wiki_edges` stores child → parent, the opposite of reading order.
        let chapter = |slug: &str, parent: &str| {
            page(
                slug,
                serde_json::json!({ "wiki": { "book": "book", "parent": parent } }),
            )
        };
        let graph = build_graph(
            vec![
                page("book", serde_json::json!({ "wiki": { "book": "book" } })),
                chapter("intro", "book"),
            ],
            &[],
        );
        let child = reading_path(&graph, "intro", 6);
        let child_slugs: Vec<&str> = child.steps.iter().map(|s| s.slug.as_str()).collect();
        assert!(
            child_slugs.contains(&"book"),
            "read the book page first: {child_slugs:?}"
        );

        let parent = reading_path(&graph, "book", 6);
        let parent_slugs: Vec<&str> = parent.steps.iter().map(|s| s.slug.as_str()).collect();
        assert!(
            !parent_slugs.contains(&"intro"),
            "a chapter is not preparation for its own book page: {parent_slugs:?}"
        );
    }

    #[test]
    fn the_path_never_exceeds_its_step_budget() {
        let mut sources = vec![page("target", serde_json::json!({}))];
        let mut links = vec![];
        for i in 0..12 {
            let slug = format!("n{i}");
            sources.push(page(&slug, serde_json::json!({})));
            links.push(("target".to_owned(), slug));
        }
        let graph = build_graph(sources, &links);
        let path = reading_path(&graph, "target", 4);
        assert!(path.steps.len() <= 4, "{} steps", path.steps.len());
    }
}
