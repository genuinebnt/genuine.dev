import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { withWhatFalls } from "./comingDown";
import { fakeBrowser, notesFrom } from "./fakePen";
import { PICTURE_LOOP } from "./stage";
import type { Vista } from "./vista";

beforeAll(() => void vi.stubGlobal("Path2D", fakeBrowser.Path2D));
afterAll(() => void vi.unstubAllGlobals());

const FROM = -310;
const EMPTY: Vista = { view: () => {} };
/** Where the leaves of a picture are at `t`. */
const leavesAt = (t: number, seconds = 24) => {
  const places: [number, number][] = [];
  const falling = { count: 40, seconds, half: 1, place: (_: unknown, x: number, y: number) => void places.push([x, y]) };
  notesFrom((g) => withWhatFalls(EMPTY, falling, {}).moves!(g, t, FROM));
  return places;
};

it("has everything back where it began when the picture has, whatever the pace", () => {
  for (const seconds of [6, 7, 24]) {
    const [first, last] = [leavesAt(0, seconds), leavesAt(PICTURE_LOOP, seconds)];
    first.forEach(([x, y], i) => {
      expect(last[i][0]).toBeCloseTo(x, 5);
      expect(last[i][1]).toBeCloseTo(y, 5);
    });
  }
});

it("lets them come down everywhere at any time, with no side left empty", () => {
  for (let t = 0; t < PICTURE_LOOP; t += 5) {
    const places = leavesAt(t);
    for (let from = FROM; from < 230; from += 180) expect(places.filter(([x]) => x >= from && x < from + 180).length).toBeGreaterThan(8);
    expect(places.filter(([, y]) => y < -49).length / places.length).toBeCloseTo(0.5, 0);
  }
});
