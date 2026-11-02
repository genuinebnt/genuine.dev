import { describe, expect, it } from "vitest";
import type { GraphEdge, GraphNode } from "./api";
import { LAYOUT_ALPHA_MIN, forcesFor, seedBodies, stepLayout, type Body } from "./graphLayout";

const node = (slug: string, topic = "rust"): GraphNode => ({
  slug, title: slug, summary: null, kind: "post", href: `/${slug}`, topic, tags: [], date: null, reading_min: 5, degree: 1, rank: 0.1,
});

const settle = (bodies: Body[], edges: GraphEdge[]) => {
  const bySlug = new Map(bodies.map((b) => [b.slug, b]));
  const forces = forcesFor(1000, 700);
  let alpha = 1;
  let steps = 0;
  while (alpha > LAYOUT_ALPHA_MIN) {
    alpha = stepLayout(bodies, edges, bySlug, forces, { alpha, pinned: null });
    steps += 1;
  }
  return steps;
};

describe("graph layout", () => {
  it("seeds the same positions for the same corpus", () => {
    const nodes = [node("a"), node("b", "go"), node("c")];
    expect(seedBodies(nodes, 800, 600, 0.1)).toEqual(seedBodies(nodes, 800, 600, 0.1));
  });

  it("settles in a bounded number of steps with finite positions", () => {
    const nodes = Array.from({ length: 30 }, (_, i) => node(`n${i}`, i % 3 ? "rust" : "go"));
    const edges = nodes.slice(1).map((n, i): GraphEdge => ({ from: nodes[i].slug, to: n.slug, kind: "link" }));
    const bodies = seedBodies(nodes, 1000, 700, 0.1);
    expect(settle(bodies, edges)).toBeLessThan(500);
    expect(bodies.every((b) => Number.isFinite(b.x) && Number.isFinite(b.y))).toBe(true);
  });

  it("pulls written links tight and leaves tag links loose", () => {
    const rest = (kind: GraphEdge["kind"]) => {
      const bodies = seedBodies([node("a"), node("b")], 1000, 700, 0.1);
      settle(bodies, [{ from: "a", to: "b", kind }]);
      return Math.hypot(bodies[0].x - bodies[1].x, bodies[0].y - bodies[1].y);
    };
    expect(rest("link")).toBeLessThan(rest("tag"));
  });

  it("holds a dragged body where the pointer put it", () => {
    const bodies = seedBodies([node("a"), node("b")], 800, 600, 0.1);
    const [a] = bodies;
    const before = { x: a.x, y: a.y };
    stepLayout(bodies, [], new Map(bodies.map((b) => [b.slug, b])), forcesFor(800, 600), { alpha: 1, pinned: a });
    expect(a).toMatchObject(before);
  });
});
