import { describe, expect, it } from "vitest";
import { changedParts, followTo, type Part } from "./figureFollow";

const part = (look: string, left: number, right: number): Part => ({ look, left, right });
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
});
