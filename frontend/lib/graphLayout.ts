/**
 * The graph's force layout, apart from any drawing: seed positions by topic, then step a
 * spring/repulsion simulation. Pure functions over plain bodies so the canvas stays a
 * view, and so the cost can be tested and benchmarked (`graphLayout.bench.ts`).
 */

import type { GraphEdge, GraphNode } from "./api";

export type Body = GraphNode & { x: number; y: number; vx: number; vy: number; s: number };
export type Forces = { springLength: number; repulsion: number };

const SPRING_STIFFNESS = 0.02;
const CENTERING = 0.0016;
const DAMPING = 0.86;
const ALPHA_DECAY = 0.988;
/** Below this the layout counts as settled and the animation loop can stop. */
export const LAYOUT_ALPHA_MIN = 0.004;
const SEED = 20260808;

/**
 * Spring length and repulsion from the room the stage has: deriving spacing from area per
 * node spreads the graph on a wide screen instead of only adding margins. Clamped at both
 * ends: below the floor labels collide, above the ceiling a small corpus flies apart.
 */
export function forcesFor(width: number, height: number, nodeCount: number): Forces {
  const spacing = Math.min(150, Math.max(52, Math.sqrt((width * height) / Math.max(nodeCount, 1)) * 0.55));
  return { springLength: spacing, repulsion: spacing * spacing * 0.18 };
}

/** Deterministic, so the same corpus lays out the same way on every load. */
function seededRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
}

/**
 * Seeds positions on a ring by topic, so the layout starts as clusters rather than a blob
 * that has to push itself apart. Node area tracks rank: twice the rank looks twice as big.
 */
export function seedBodies(nodes: GraphNode[], width: number, height: number, peakRank: number): Body[] {
  const random = seededRandom(SEED);
  const topics = [...new Set(nodes.map((n) => n.topic || "untagged"))];
  return nodes.map((node) => {
    const index = topics.indexOf(node.topic || "untagged");
    const angle = (index / Math.max(1, topics.length)) * Math.PI * 2 + (random() - 0.5) * 0.9;
    const radius = (0.18 + random() * 0.22) * Math.min(width, height * 1.6);
    return {
      ...node,
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      vx: 0,
      vy: 0,
      s: 10 + Math.sqrt(node.rank / peakRank) * 12,
    };
  });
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
  { springLength, repulsion }: Forces,
  { alpha, pinned }: { alpha: number; pinned: Body | null },
): number {
  for (let i = 0; i < bodies.length; i += 1) {
    const a = bodies[i];
    for (let j = i + 1; j < bodies.length; j += 1) {
      const b = bodies[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const d2 = dx * dx + dy * dy || 0.01;
      const d = Math.sqrt(d2);
      const f = repulsion / d2;
      a.vx += (dx / d) * f;
      a.vy += (dy / d) * f;
      b.vx -= (dx / d) * f;
      b.vy -= (dy / d) * f;
    }
  }
  for (const edge of edges) {
    const from = bySlug.get(edge.from);
    const to = bySlug.get(edge.to);
    if (!from || !to) continue;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const d = Math.hypot(dx, dy) || 0.01;
    const f = (d - springLength) * SPRING_STIFFNESS;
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
    body.vx *= DAMPING;
    body.vy *= DAMPING;
    body.x += body.vx * alpha;
    body.y += body.vy * alpha;
  }
  return alpha * ALPHA_DECAY;
}
