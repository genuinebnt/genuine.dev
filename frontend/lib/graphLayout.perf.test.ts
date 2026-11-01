import { describe, expect, it } from "vitest";
import type { GraphEdge, GraphNode } from "./api";
import { forcesFor, seedBodies, stepLayout } from "./graphLayout";

/** A corpus-shaped graph: a ring of topics, each page linked to a few earlier ones. */
function corpus(count: number) {
  const topics = ["rust", "distributed", "security", "databases", "systems"];
  const nodes: GraphNode[] = Array.from({ length: count }, (_, i) => ({
    slug: `n${i}`, title: `n${i}`, summary: null, kind: "post", href: `/n${i}`, topic: topics[i % topics.length],
    tags: [], date: null, reading_min: 5, degree: 2, rank: 1 / count,
  }));
  const edges: GraphEdge[] = nodes.flatMap((n, i) => (i < 3 ? [] : [1, 7, 31].map((back): GraphEdge => ({ from: n.slug, to: `n${(i * 13 + back) % i}`, kind: "link" }))));
  return { nodes, edges };
}

/** Milliseconds per step, best of several runs so a noisy neighbour doesn't fail the build. */
function msPerStep(count: number): number {
  const { nodes, edges } = corpus(count);
  const bodies = seedBodies(nodes, 1200, 800, 1 / count);
  const bySlug = new Map(bodies.map((b) => [b.slug, b]));
  const forces = forcesFor(1200, 800, count);
  const steps = Math.max(5, Math.floor(20000 / count));
  let best = Infinity;
  for (let run = 0; run < 5; run += 1) {
    const start = performance.now();
    for (let i = 0; i < steps; i += 1) stepLayout(bodies, edges, bySlug, forces, { alpha: 0.5, pinned: null });
    best = Math.min(best, (performance.now() - start) / steps);
  }
  return best;
}

// A 60 fps frame is 16 ms, and drawing takes a share of it. The budgets are loose
// regression guards, not targets; the measured numbers print for the changelog.
describe("layout step cost", () => {
  it.each([
    [50, 1],
    [200, 3],
    [1000, 40],
  ])("%i pages stays under %i ms per step", (count, budgetMs) => {
    const ms = msPerStep(count);
    console.info(`graph layout: ${count} pages → ${ms.toFixed(3)} ms/step`);
    expect(ms).toBeLessThan(budgetMs);
  });
});
