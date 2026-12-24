import type { DiscoverMap, DiscoverResult, GraphNode, MapPoint } from "./api";
import { plural } from "./plural";

/**
 * What Discover's Reading path, Map and Surprise me show when nothing is embedded: the same views, built from
 * topics and shared tags, which every page has. None of them is ever an empty state.
 */

const GOLDEN_ANGLE = 2.399963;
/** Where the topic centres sit: on an ellipse around the middle, leaving room for each topic's patch. */
const CENTRE_REACH = 0.3;
const SPIRAL_START = 0.05;
const SPIRAL_STEP = 0.042;
/** A patch's outermost page sits no further than this from its centre, however many pages the topic holds. */
const PATCH_RADIUS = 0.17;

const clamp = (value: number) => Math.min(0.97, Math.max(0.03, value));

/**
 * A map placed by topic: each topic is a patch, laid round an ellipse, and its pages follow a spiral from the
 * patch's centre, ordered by tag so pages that share tags sit next to each other. A pure function of the pages,
 * so the layout is the same on every visit.
 */
export function topicMap(nodes: GraphNode[]): DiscoverMap {
  const byTopic = new Map<string, GraphNode[]>();
  for (const node of nodes) byTopic.set(node.topic, [...(byTopic.get(node.topic) ?? []), node]);
  const topics = [...byTopic.keys()].sort((a, b) => a.localeCompare(b, "en"));
  const points: MapPoint[] = [];
  topics.forEach((topic, index) => {
    const angle = (index / topics.length) * Math.PI * 2 - Math.PI / 2;
    const reach = topics.length === 1 ? 0 : CENTRE_REACH;
    const [cx, cy] = [0.5 + Math.cos(angle) * reach * 1.3, 0.5 + Math.sin(angle) * reach];
    const members = [...(byTopic.get(topic) ?? [])].sort(
      (a, b) => (a.tags[0] ?? "~").localeCompare(b.tags[0] ?? "~", "en") || a.slug.localeCompare(b.slug, "en"),
    );
    const step = Math.min(SPIRAL_STEP, (PATCH_RADIUS - SPIRAL_START) / Math.sqrt(Math.max(members.length, 1)));
    members.forEach((node, j) => {
      const radius = SPIRAL_START + step * Math.sqrt(j);
      const theta = j * GOLDEN_ANGLE + index;
      points.push({
        slug: node.slug,
        title: node.title,
        href: node.href,
        kind: node.kind,
        topic: node.topic,
        x: clamp(cx + Math.cos(theta) * radius * 1.2),
        y: clamp(cy + Math.sin(theta) * radius),
      });
    });
  });
  return { model: "topics", points };
}

/** Topics with how many pages each holds, biggest first: the map's legend. */
export function topicCounts(points: MapPoint[]): { topic: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const point of points) if (point.topic) counts.set(point.topic, (counts.get(point.topic) ?? 0) + 1);
  return [...counts.entries()]
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count || a.topic.localeCompare(b.topic, "en"));
}

/** One step of the fallback reading path: a page, and why it is on the path. */
export type NextStep = { result: DiscoverResult; reason: string };

const tagWord = (count: number) => plural(count, "tag");

/** The pages to read after the source, nearest first, each with the reason it was picked. */
export function readNext(results: DiscoverResult[], source: string | undefined, limit: number): NextStep[] {
  return results
    .filter((result) => result.slug !== source)
    .slice(0, limit)
    .map((result) => ({
      result,
      reason: result.linked
        ? "The source links to it."
        : result.shared_tags.length > 0
          ? `Shares ${result.shared_tags.join(" · ")} (${tagWord(result.shared_tags.length)}).`
          : "Closest in topic.",
    }));
}

export type SurpriseCandidate = {
  node: GraphNode;
  /** The tags it has in common with the source, which is the route's middle. */
  shared: string[];
};

/**
 * Other-topic pages that share a tag with the source, most in common first. When none share a tag, the
 * other-topic pages by rank, so there is always something to show while a second topic exists.
 */
export function surpriseCandidates(source: GraphNode, nodes: GraphNode[]): SurpriseCandidate[] {
  const own = new Set(source.tags);
  const others = nodes.filter((node) => node.slug !== source.slug && node.topic !== source.topic);
  const sharing = others
    .map((node) => ({ node, shared: node.tags.filter((tag) => own.has(tag)) }))
    .filter((candidate) => candidate.shared.length > 0)
    .sort((a, b) => b.shared.length - a.shared.length || b.node.rank - a.node.rank || a.node.slug.localeCompare(b.node.slug, "en"));
  if (sharing.length > 0) return sharing;
  return others.sort((a, b) => b.rank - a.rank || a.slug.localeCompare(b.slug, "en")).map((node) => ({ node, shared: [] }));
}

/** Same-topic pages that share tags with the source, nearest first: the "close by" card reads the first unread one. */
export function closeBy(source: GraphNode, nodes: GraphNode[]): GraphNode[] {
  const own = new Set(source.tags);
  return nodes
    .filter((node) => node.slug !== source.slug && node.topic === source.topic)
    .map((node) => ({ node, shared: node.tags.filter((tag) => own.has(tag)).length }))
    .sort((a, b) => b.shared - a.shared || b.node.rank - a.node.rank || a.node.slug.localeCompare(b.node.slug, "en"))
    .map((entry) => entry.node);
}
