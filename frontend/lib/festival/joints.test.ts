import { describe, expect, it } from "vitest";
import { elbow, jointOf } from "./joints";
import type { Place } from "./people";

const apart = (a: Place, b: Place) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const SHOULDER: Place = [3, -30];

describe("an arm", () => {
  it.each([[[14, -22], [1, -1]], [[9, -41], [1, 0.2]], [[-8, -25], [0.4, 1.2]], [[19, -30], [0.2, -0.6]]] as [Place, Place][])("that reaches for %s and bends to %s keeps the length of both its halves", (hand, to) => {
    const at = elbow(SHOULDER, hand, 10, to);
    expect(apart(SHOULDER, at)).toBeCloseTo(10, 5);
    expect(apart(at, hand)).toBeCloseTo(10, 5);
  });

  it("is never longer than its two halves, whichever way it bends", () => {
    for (let turn = 0; turn < 6.3; turn += 0.1) {
      const at = elbow(SHOULDER, [14, -22], 10, [2 * Math.cos(turn), 2 * Math.sin(turn)]);
      expect(apart(SHOULDER, at) + apart(at, [14, -22])).toBeLessThan(20.001);
    }
  });

  it("does not jump when it changes the side it bends to", () => {
    const sides = Array.from({ length: 101 }, (_, i) => elbow(SHOULDER, [17, -30], 10, [0, 1 - i / 50]));
    const steps = sides.slice(1).map((at, i) => apart(at, sides[i]!));
    expect(Math.max(...steps)).toBeLessThan(1);
  });

  it("with halves of different lengths keeps both", () => {
    const at = jointOf(SHOULDER, [14, -18], 12, 9, 1);
    expect(apart(SHOULDER, at)).toBeCloseTo(12, 5);
    expect(apart(at, [14, -18])).toBeCloseTo(9, 5);
  });
});
