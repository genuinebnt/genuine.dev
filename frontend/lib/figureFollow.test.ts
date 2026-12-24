import { describe, expect, it } from "vitest";
import { changedParts, followTo, partWeight, stopsAlong, type Part } from "./figureFollow";

const part = (look: string, left: number, right: number, weight = 1, strength = 1): Part => ({ look, left, right, weight, strength });
const strip = (scroll: number) => ({ scroll, width: 360, content: 680 });

describe("changedParts", () => {
  const box = part("box", 0, 40);

  it("finds what a step draws, counting shapes that look the same", () => {
    expect(changedParts([box], [box, part("box", 300, 340), part("arrow", 40, 300)])).toEqual([part("box", 300, 340), part("arrow", 40, 300)]);
  });

  it("points at what went when a step only removes", () => {
    const gone = part("lock", 500, 520);
    expect(changedParts([box, gone], [box])).toEqual([gone]);
  });

  it("leaves out what the last step lit and this one draws as before", () => {
    const lit = part("lit secret", 200, 390, 3, 2.2);
    const next = [part("secret", 200, 390, 3, 1.2), part("lit key", 440, 630, 3, 2.2)];
    expect(changedParts([lit, part("key", 440, 630, 3, 1.2)], next)).toEqual([next[1]]);
  });

  it("finds nothing between two equal steps", () => {
    expect(changedParts([box], [box])).toEqual([]);
  });
});

describe("followTo", () => {
  it("stays where the reader left the strip when nothing changed, or the change is in view", () => {
    expect(followTo([], strip(120))).toBe(120);
    expect(followTo([part("a", 130, 400)], strip(120))).toBe(120);
  });

  it("goes no further than it has to, with air beside the part", () => {
    expect(followTo([part("a", 400, 450)], strip(0))).toBe(118);
    expect(followTo([part("a", 60, 100)], strip(300))).toBe(32);
  });

  it("stops at the ends of the drawing", () => {
    expect(followTo([part("a", 650, 680)], strip(0))).toBe(320);
    expect(followTo([part("a", 4, 30)], strip(320))).toBe(0);
  });

  it("shows the most of a change that does not fit", () => {
    const wide = [part("a", 0, 30), part("b", 500, 540), part("c", 560, 600)];
    expect(followTo(wide, strip(0))).toBe(268);
  });

  it("shows most of a part that is wider than the strip, and does not move for a sliver of one", () => {
    expect(followTo([part("row", 290, 670)], strip(0))).toBe(320);
    expect(followTo([part("banner", 10, 640)], strip(150))).toBe(150);
  });

  it("goes to the lit arrow and not to the more numerous words beside it", () => {
    const step = [part("arrow", 420, 500, 3), part("server", 500, 640, 3), part("a", 0, 40), part("b", 50, 90), part("c", 100, 140)];
    expect(followTo(step, strip(0))).toBe(308);
  });

  it("stays for parts that only went dim", () => {
    expect(followTo([part("old box", 500, 640, 0)], strip(0))).toBe(0);
  });

  it("moves for a small cut too when it is told every part of it counts", () => {
    const box = [part("first box", 216, 368)];
    expect(followTo(box, strip(0))).toBe(0);
    expect(followTo(box, strip(0), 0)).toBe(36);
  });
});

describe("stopsAlong", () => {
  it("stands at one place when that shows all that changed", () => {
    expect(stopsAlong([part("arrow", 420, 500, 3), part("job", 510, 560)], strip(0))).toHaveLength(1);
  });

  it("goes from the first changed part to the last when they are too far apart", () => {
    expect(stopsAlong([part("worker B", 520, 640), part("worker A", 40, 160)], strip(0))).toEqual([12, 320]);
  });

  it("does not set out for what only went dim", () => {
    expect(stopsAlong([part("worker A", 40, 160), part("old arrow", 520, 640, 0)], strip(0))).toEqual([0]);
  });
});

describe("partWeight", () => {
  it("weighs a coloured arrow or box above words, and nothing that is drawn quietly", () => {
    const arrow = partWeight({ words: false, ink: ["var(--acc)", "none"], opacity: 1 });
    const words = partWeight({ words: true, ink: ["var(--fg)"], opacity: 1 });
    expect(arrow).toBeGreaterThan(words);
    expect(words).toBeGreaterThan(0);
    expect(partWeight({ words: false, ink: ["var(--line)", "none"], opacity: 1 })).toBe(0);
    expect(partWeight({ words: true, ink: ["var(--dim)"], opacity: 1 })).toBe(0);
  });

  it("weighs nothing in a group drawn faintly, whatever its colour", () => {
    expect(partWeight({ words: false, ink: ["var(--acc)"], opacity: 0.45 })).toBe(0);
  });
});
