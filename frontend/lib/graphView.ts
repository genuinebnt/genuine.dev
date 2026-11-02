/**
 * The graph workspace's model (docs/redesign Graph board), as pure functions over the
 * `/api/graph` data. The canvas and panels are views of what this computes.
 */

import type { CorpusGraph, GraphEdge, GraphEdgeKind, GraphNode } from "./api";
import { topicColor } from "./topic";

export type GraphMode = "start" | "like" | "path";
/** What "looks like" a page: shared tags, a similar place in the graph, or similar meaning (from Discover). */
export type Similarity = "tags" | "graph" | "meaning";
export type ColourBy = "topic" | "kind" | "read";
export type NodeShape = "circle" | "square" | "diamond";

export const EDGE_LABELS: Record<GraphEdgeKind, string> = {
  link: "[[wikilink]]",
  tag: "shared tags",
  series: "series order",
  wiki: "book chapter",
};

export type Adjacency = Map<string, Map<string, GraphEdgeKind>>;

/** Undirected adjacency over every edge kind, remembering what joins each pair. */
export function adjacencyOf(graph: Pick<CorpusGraph, "nodes" | "edges">): Adjacency {
  const map: Adjacency = new Map(graph.nodes.map((n) => [n.slug, new Map()]));
  for (const edge of graph.edges) {
    map.get(edge.from)?.set(edge.to, edge.kind);
    map.get(edge.to)?.set(edge.from, edge.kind);
  }
  return map;
}

/** The pages the corpus points at most: good places to start exploring. */
export function startCandidates(nodes: GraphNode[], count = 3): GraphNode[] {
  return [...nodes].sort((a, b) => b.rank - a.rank || a.slug.localeCompare(b.slug)).slice(0, count);
}

/** Wiki pages are squares, series parts diamonds, everything else a circle (the board's legend). */
export function nodeShape(node: GraphNode, seriesMembers: Set<string>): NodeShape {
  if (node.kind === "wiki") return "square";
  if (seriesMembers.has(node.slug)) return "diamond";
  return "circle";
}

export function seriesMembersOf(edges: GraphEdge[]): Set<string> {
  const members = new Set<string>();
  for (const edge of edges) {
    if (edge.kind !== "series") continue;
    members.add(edge.from);
    members.add(edge.to);
  }
  return members;
}

const KIND_COLOURS: Record<string, string> = { post: "var(--acc)", wiki: "var(--grn)", til: "var(--fnc)" };

export function colourFor(node: GraphNode, by: ColourBy, read: Set<string>): string {
  if (by === "kind") return KIND_COLOURS[node.kind] ?? "var(--mut)";
  if (by === "read") return read.has(node.slug) ? "var(--grn)" : "var(--dim)";
  return topicColor(node.topic || undefined);
}

/** Authored links into and out of a page; the other edge kinds have no direction. */
export function linkCounts(edges: GraphEdge[], slug: string): { into: number; out: number } {
  let into = 0;
  let out = 0;
  for (const edge of edges) {
    if (edge.kind !== "link") continue;
    if (edge.to === slug) into += 1;
    if (edge.from === slug) out += 1;
  }
  return { into, out };
}

/** How a page's neighbours split by topic, largest first, for the mix bar. */
export function topicMix(neighbours: string[], bySlug: Map<string, GraphNode>): { topic: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const slug of neighbours) {
    const topic = bySlug.get(slug)?.topic || "untagged";
    counts.set(topic, (counts.get(topic) ?? 0) + 1);
  }
  return [...counts.entries()].map(([topic, count]) => ({ topic, count })).sort((a, b) => b.count - a.count);
}

export type Alike = { node: GraphNode; score: number; note: string };

const ALIKE_LIMIT = 6;

/** Pages sharing the most tags with `page`. */
export function alikeByTags(page: GraphNode, nodes: GraphNode[]): Alike[] {
  const wanted = new Set(page.tags);
  return nodes
    .filter((n) => n.slug !== page.slug)
    .map((n) => ({ node: n, shared: n.tags.filter((t) => wanted.has(t)) }))
    .filter((x) => x.shared.length > 0)
    .sort((a, b) => b.shared.length - a.shared.length || a.node.title.localeCompare(b.node.title))
    .slice(0, ALIKE_LIMIT)
    .map((x) => ({ node: x.node, score: x.shared.length / Math.max(1, page.tags.length), note: x.shared.join(" · ") }));
}

/** Pages whose neighbours overlap most with `page`'s (Jaccard), so they sit in the same part of the graph. */
export function alikeBySurroundings(page: GraphNode, nodes: GraphNode[], adjacency: Adjacency): Alike[] {
  const mine = new Set(adjacency.get(page.slug)?.keys() ?? []);
  return nodes
    .filter((n) => n.slug !== page.slug)
    .map((n) => {
      const theirs = new Set(adjacency.get(n.slug)?.keys() ?? []);
      const shared = [...theirs].filter((slug) => mine.has(slug)).length;
      return { node: n, score: shared / Math.max(1, mine.size + theirs.size - shared), shared };
    })
    .filter((x) => x.shared > 0)
    .sort((a, b) => b.score - a.score || a.node.title.localeCompare(b.node.title))
    .slice(0, ALIKE_LIMIT)
    .map((x) => ({ node: x.node, score: x.score, note: `${x.shared} shared neighbour${x.shared === 1 ? "" : "s"}` }));
}
