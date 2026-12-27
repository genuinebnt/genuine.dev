import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { FESTIVALS, WORLDS, loadCostume } from "../festivals";
import type { Part } from "./costume";
import { fakeBrowser, notesFrom } from "./fakePen";
import { hourAt } from "./hour";
import type * as Joints from "./joints";
import { lookOf } from "./look";
import type { Place } from "./people";
import { TITLED } from "./sitePage";

/** Every arm and leg that is asked for its joint: how far it has to reach, as a share of its own length. */
const reach = vi.hoisted(() => ({ furthest: 0 }));
vi.mock("./joints", async (load) => {
  const real = await load<typeof Joints>();
  const note = ([ax, ay]: Place, [bx, by]: Place, long: number) => void (reach.furthest = Math.max(reach.furthest, Math.hypot(bx - ax, by - ay) / long));
  return {
    ...real,
    elbow: (...arm: Parameters<typeof real.elbow>) => {
      note(arm[0], arm[1], 2 * arm[2]);
      return real.elbow(...arm);
    },
    jointOf: (...limb: Parameters<typeof real.jointOf>) => {
      note(limb[0], limb[1], limb[2] + limb[3]);
      return real.jointOf(...limb);
    },
  };
});

const NOON = new Date(2027, 2, 20, 12);
/** A line's width further than the arm is long does not show. */
const AS_GOOD_AS_THERE = 1.04;

beforeAll(() => {
  vi.stubGlobal("Path2D", fakeBrowser.Path2D);
  vi.stubGlobal("document", fakeBrowser.document);
});
afterAll(() => void vi.unstubAllGlobals());

describe.each([...FESTIVALS, ...WORLDS])("beside the titles of %s", (theme) => {
  it.each(TITLED)("nobody on %s reaches further than their arms and legs are long", async (page) => {
    const look = lookOf([250, 251, 252], 1, { light: true, hour: hourAt(NOON, true), finished: 5, series: { finished: 1, posts: 3 }, own: {} });
    const room = { x: 500, w: 540, free: 860, floor: 110, tall: 100 };
    const { still, move, loop = 60 } = (await loadCostume(theme, page))(look, true).parts.place({ kind: "place", page, room, index: 0, box: { x: 0, y: 0, w: 540, h: 110, r: 0 } } as unknown as Part)!;
    reach.furthest = 0;
    notesFrom((g) => {
      still!(g);
      for (let seconds = 0; seconds < loop; seconds += 0.5) move?.(g, seconds);
    });
    expect(reach.furthest).toBeLessThan(AS_GOOD_AS_THERE);
  });
});
