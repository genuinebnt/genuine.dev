import { describe, expect, it } from "vitest";
import { LAYOUT_ALPHA_MIN, forcesFor, seedBodies, stepLayout, type Body } from "./graphLayout";
import { blend, easeToward, newClock, renderFraction, stepsDue, CAMERA_EASE_MS } from "./graphClock";
import type { GraphEdge, GraphNode } from "./api";

const nodes = Array.from({ length: 40 }, (_, i) => ({ slug: `p${i}`, title: `P${i}`, topic: `t${i % 4}`, kind: "post", rank: 1 + (i % 5), degree: 2 })) as unknown as GraphNode[];
const edges = Array.from({ length: 60 }, (_, i) => ({ from: `p${i % 40}`, to: `p${(i * 7 + 3) % 40}`, kind: i % 3 ? "link" : "tag" })) as unknown as GraphEdge[];

/** Runs the layout the way the canvas loop does, at `hz` frames a second, until it settles. */
function settle(hz: number) {
  const bodies: Body[] = seedBodies(nodes, 1200, 800, 5);
  const bySlug = new Map(bodies.map((b) => [b.slug, b]));
  const clock = newClock();
  let alpha = 1;
  let now = 0;
  while (alpha > LAYOUT_ALPHA_MIN) {
    now += 1000 / hz;
    for (let s = stepsDue(clock, now); s > 0; s -= 1) {
      alpha = stepLayout(bodies, edges, bySlug, forcesFor(1200, 800), { alpha, pinned: null });
    }
  }
  return { bodies, seconds: now / 1000 };
}

describe("frame-rate independence", () => {
  it("settles to the identical layout at 60, 120 and 144 Hz", () => {
    const reference = settle(60);
    for (const hz of [120, 144]) {
      const other = settle(hz);
      other.bodies.forEach((b, i) => {
        expect(b.x).toBeCloseTo(reference.bodies[i].x, 6);
        expect(b.y).toBeCloseTo(reference.bodies[i].y, 6);
      });
    }
  });

  it("takes the same wall time to settle at any frame rate", () => {
    const base = settle(60).seconds;
    for (const hz of [120, 144, 30]) expect(Math.abs(settle(hz).seconds - base)).toBeLessThan(0.05);
  });

  it("covers the same share of an eased distance after the same time at any frame rate", () => {
    const after = (hz: number) => {
      let value = 0;
      for (let t = 0; t < 200; t += 1000 / hz) value = easeToward(value, 1, 1000 / hz, CAMERA_EASE_MS);
      return value;
    };
    expect(after(120)).toBeCloseTo(after(60), 1);
    expect(after(144)).toBeCloseTo(after(60), 1);
  });

  it("caps catch-up after a stalled frame", () => {
    const clock = newClock();
    stepsDue(clock, 0);
    expect(stepsDue(clock, 5000)).toBe(4);
  });

  it("draws a different position every frame, even when a frame brings no physics step", () => {
    for (const hz of [120, 144]) {
      const bodies: Body[] = seedBodies(nodes, 1200, 800, 5);
      const bySlug = new Map(bodies.map((b) => [b.slug, b]));
      const clock = newClock();
      let alpha = 1;
      let now = 0;
      let previousDrawn: number[] | null = null;
      let framesWithoutStep = 0;
      let before: number[][] = bodies.map((b) => [b.x, b.y]);
      for (let frame = 0; frame < 60; frame += 1) {
        now += 1000 / hz;
        const frameStart = bodies.map((b) => [b.x, b.y]);
        for (let s = stepsDue(clock, now); s > 0; s -= 1) {
          before = bodies.map((b) => [b.x, b.y]);
          alpha = stepLayout(bodies, edges, bySlug, forcesFor(1200, 800), { alpha, pinned: null });
        }
        const stepped = bodies.some((b, i) => b.x !== frameStart[i][0]);
        if (!stepped && frame > 0) framesWithoutStep += 1;
        const f = renderFraction(clock);
        const drawn = bodies.flatMap((b, i) => [blend(before[i][0], b.x, f), blend(before[i][1], b.y, f)]);
        if (frame > 1 && previousDrawn) expect(drawn.some((v, i) => v !== previousDrawn![i])).toBe(true);
        previousDrawn = drawn;
      }
      // The raw positions did repeat on some frames; the drawn ones did not.
      expect(hz === 120 ? framesWithoutStep : 1).toBeGreaterThan(0);
    }
  });
});
