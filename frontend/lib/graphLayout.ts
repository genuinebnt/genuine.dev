/**
 * The graph's force layout, apart from any drawing, ported from anneal's graph engine
 * (`web/src/pages/GraphPage.tsx`, `Engine.tick`) so both sites move the same way: written
 * links pull close and hard, inferred tag links hold loosely at a distance, neighbours repel
 * in proportion to their size, a weak pull keeps everything near the middle, and velocity
 * is damped and capped. Pure functions over plain bodies, so the cost can be tested and
 * benchmarked.
 */

import type { GraphEdge, GraphEdgeKind, GraphNode } from "./api";

export type Body = GraphNode & { x: number; y: number; vx: number; vy: number; s: number };
export type Forces = { repulsion: number };

const CENTERING = 0.0016;
const DAMPING = 0.86;
const MAX_SPEED = 14;
const ALPHA_DECAY = 0.985;
/** Below this the layout counts as settled and the animation loop can stop. */
export const LAYOUT_ALPHA_MIN = 0.02;
/** Pairs farther apart than this (squared) do not repel; it keeps far clusters from drifting off. */
const REPULSION_REACH_SQUARED = 90000;
const MIN_DISTANCE_SQUARED = 144;
const SEED = 20260808;

/** Rest length and stiffness per kind of edge: written links are tight, tag links are loose. */
const SPRINGS: Record<GraphEdgeKind, { length: number; stiffness: number }> = {
  link: { length: 34, stiffness: 0.03 },
  wiki: { length: 34, stiffness: 0.03 },
  series: { length: 34, stiffness: 0.03 },
  tag: { length: 170, stiffness: 0.004 },
};

/** Repulsion scales with the stage, so a wide screen spreads the graph instead of only adding margins. */
export function forcesFor(width: number, height: number): Forces {
  return { repulsion: Math.min(width, height) * 1.6 };
}

/** Deterministic, so the same corpus lays out the same way on every load. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
}

/** Radius of a node in px: PageRank sets it, between a small dot and a hub. */
const nodeRadius = (rank: number, peakRank: number) => 5 + Math.sqrt(rank / peakRank) * 9;

/**
 * Seeds positions on a ring by topic, so the layout starts as clusters and then settles in
 * front of the reader. `s` is the node's diameter. Positions are relative to the stage centre.
 */
export function seedBodies(nodes: GraphNode[], width: number, height: number, peakRank: number): Body[] {
  const random = seededRandom(SEED);
  const topics = [...new Set(nodes.map((n) => n.topic || "untagged"))];
  const ring = Math.min(width, height) * 0.36;
  const jitter = 90;
  return nodes.map((node) => {
    const index = topics.indexOf(node.topic || "untagged");
    const angle = (index / Math.max(1, topics.length)) * Math.PI * 2 - Math.PI / 2;
    return {
      ...node,
      x: Math.cos(angle) * ring + (random() - 0.5) * jitter,
      y: Math.sin(angle) * ring + (random() - 0.5) * jitter,
      vx: 0,
      vy: 0,
      s: nodeRadius(node.rank, peakRank) * 2,
    };
  });
}

/** Kicks every body in a random direction, the Shake control: layouts that settled badly get a second chance. */
export function shakeBodies(bodies: Body[], random: () => number = Math.random): void {
  for (const body of bodies) {
    body.vx += (random() - 0.5) * 40;
    body.vy += (random() - 0.5) * 40;
  }
}

/**
 * Advances the simulation one step and returns the cooled `alpha`. `pinned` is the body
 * being dragged, which the pointer owns. Pairwise repulsion is O(n²): honest at a
 * personal corpus' size, and the place a Barnes–Hut quadtree would go if it ever isn't.
 */
export function stepLayout(
  bodies: Body[],
  edges: GraphEdge[],
  bySlug: Map<string, Body>,
  { repulsion }: Forces,
  { alpha, pinned, visibleKinds }: { alpha: number; pinned: Body | null; visibleKinds?: Set<GraphEdgeKind> },
): number {
  for (let i = 0; i < bodies.length; i += 1) {
    const a = bodies[i];
    for (let j = i + 1; j < bodies.length; j += 1) {
      const b = bodies[j];
      const dx = a.x - b.x || 0.1;
      const dy = a.y - b.y || 0.1;
      const d2 = Math.max(dx * dx + dy * dy, MIN_DISTANCE_SQUARED);
      if (d2 > REPULSION_REACH_SQUARED) continue;
      const d = Math.sqrt(d2);
      const f = (repulsion * ((a.s + b.s) / 2)) / 14 / d2;
      a.vx += (dx / d) * f;
      a.vy += (dy / d) * f;
      b.vx -= (dx / d) * f;
      b.vy -= (dy / d) * f;
    }
  }
  for (const edge of edges) {
    if (visibleKinds && !visibleKinds.has(edge.kind)) continue;
    const from = bySlug.get(edge.from);
    const to = bySlug.get(edge.to);
    if (!from || !to) continue;
    const { length, stiffness } = SPRINGS[edge.kind];
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const d = Math.hypot(dx, dy) || 0.01;
    const f = (d - length) * stiffness;
    from.vx += (dx / d) * f;
    from.vy += (dy / d) * f;
    to.vx -= (dx / d) * f;
    to.vy -= (dy / d) * f;
  }
  for (const body of bodies) {
    body.vx -= body.x * CENTERING;
    body.vy -= body.y * CENTERING;
    if (body === pinned) {
      body.vx = 0;
      body.vy = 0;
      continue;
    }
    body.vx = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, body.vx * DAMPING));
    body.vy = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, body.vy * DAMPING));
    body.x += body.vx * alpha;
    body.y += body.vy * alpha;
  }
  return alpha * ALPHA_DECAY;
}
