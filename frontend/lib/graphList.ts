import type { GraphEdge, GraphEdgeKind, GraphNode } from "./api";

export type ListSort = "links" | "title" | "newest";

export const LIST_SORTS: { value: ListSort; label: string }[] = [
  { value: "links", label: "links" },
  { value: "title", label: "title" },
  { value: "newest", label: "newest" },
];

export interface ListRow {
  node: GraphNode;
  links: number;
}

export interface ListGroup {
  /** The topic's key, or `untagged`. */
  topic: string;
  rows: ListRow[];
}

/** How many links touch each page, counting only the kinds the reader has left switched on. */
export function linksPerPage(edges: GraphEdge[], visibleKinds: ReadonlySet<GraphEdgeKind>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const edge of edges) {
    if (!visibleKinds.has(edge.kind)) continue;
    counts.set(edge.from, (counts.get(edge.from) ?? 0) + 1);
    counts.set(edge.to, (counts.get(edge.to) ?? 0) + 1);
  }
  return counts;
}

const UNTAGGED = "untagged";

/** Newest first, a page with no date last. */
function byNewest(a: GraphNode, b: GraphNode): number {
  return (b.date ? Date.parse(b.date) : -Infinity) - (a.date ? Date.parse(a.date) : -Infinity) || a.title.localeCompare(b.title);
}

function compareRows(sort: ListSort): (a: ListRow, b: ListRow) => number {
  if (sort === "title") return (a, b) => a.node.title.localeCompare(b.node.title);
  if (sort === "newest") return (a, b) => byNewest(a.node, b.node);
  return (a, b) => b.links - a.links || a.node.title.localeCompare(b.node.title);
}

/**
 * The pages the reader can see, grouped by topic: the biggest topic first, "untagged" always last, and each group's
 * rows in the chosen order. `shown` is the same filter the canvas draws with, so the two views never disagree.
 */
export function graphListGroups(nodes: GraphNode[], shown: (node: GraphNode) => boolean, links: ReadonlyMap<string, number>, sort: ListSort): ListGroup[] {
  const groups = new Map<string, ListRow[]>();
  for (const node of nodes) {
    if (!shown(node)) continue;
    const topic = node.topic || UNTAGGED;
    const rows = groups.get(topic) ?? [];
    rows.push({ node, links: links.get(node.slug) ?? 0 });
    groups.set(topic, rows);
  }
  const compare = compareRows(sort);
  return [...groups.entries()]
    .map(([topic, rows]) => ({ topic, rows: rows.sort(compare) }))
    .sort((a, b) => Number(a.topic === UNTAGGED) - Number(b.topic === UNTAGGED) || b.rows.length - a.rows.length || a.topic.localeCompare(b.topic));
}

/** "9 links", "1 link": what a row says on its right. */
export function linksLabel(count: number): string {
  return `${count} ${count === 1 ? "link" : "links"}`;
}

/** What a screen reader hears after the filters or the sort change. */
export function listSummary(groups: ListGroup[], sort: ListSort): string {
  const pages = groups.reduce((total, group) => total + group.rows.length, 0);
  if (pages === 0) return "No pages match these filters";
  const by = LIST_SORTS.find((option) => option.value === sort)?.label;
  return `${pages} ${pages === 1 ? "page" : "pages"} in ${groups.length} ${groups.length === 1 ? "topic" : "topics"}, sorted by ${by}`;
}

/** The row to focus for an arrow key, Home or End among `count` rows; stays put at either end. */
export function stepRow(at: number, key: string, count: number): number {
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return Math.min(count - 1, Math.max(0, at + (key === "ArrowDown" ? 1 : -1)));
}
