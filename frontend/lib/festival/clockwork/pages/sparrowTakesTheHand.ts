import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks } from "../../small";
import { ticking } from "../things";
import { waypoints } from "../../waypoints";
import { woundUp } from "./woundUp";

/** The clock at the stop, and how long its second hand is. */
const CLOCK = { x: 126, y: -55, r: 25.4 };
const REACH = 21.4;
/** At the foot of the post they wait in a row, as one does at a stop: here the first one stands, and so far apart they are. */
const ROW = { first: 107, apart: 19.6 };
/** On the edge up there, before the twelve and after it. */
const [BEFORE, AFTER] = [-21, 16];
/** The minute of the hand is the minute of the page. When it has gone down far enough the one at the top crosses over, at the five it gets too steep, at the seven the next one gets on, and at the twelve two change places. */
const [CROSSES, HOPS_OFF, GETS_ON, ROW_MOVES, AT_THE_TOP, NEXT_ONE] = [14, 25, 34.4, 35.6, 57.4, 58.9];
const HOP = 0.7;
/** To the end of the row it is a longer way. */
const FLIES_BACK = 1.2;

/** Which way the one up there looks. */
const looksOut = waypoints([[0, -1, 0], [CROSSES - 0.4, -1, 0], [CROSSES - 0.2, 1, 0], [23, 1, 0], [23.2, -1, 0], [31, -1, 0], [31.2, 1, 0], [41, 1, 0], [41.2, -1, 0], [60, -1, 0]]);
/** A bird turns round in no time, and nobody has ever seen it as thin as a leaf. */
const turn = (side: number) => Math.sign(side || 1) * Math.max(0.5, Math.min(1, Math.abs(side) * 22));

/** Follow: on the post clock at the stop a sparrow rides on the second hand, quite calm, as others take the tram. At the six, three more wait in a row. */
export const sparrowTakesTheHand: MakeOwnPage = (look) => {
  const kit = woundUp(look);
  const { ink, pick, cloths, plate, disc, shine, dial, hands, pale, near, window: farLamp, burns, behind, veil, metal, brass, brassDark, shade, dark } = kit;
  const [back, wingDark, belly, crown, cheek] = [pick("#a8704a", "#93664a"), pick("#6f4630", "#5c3f30"), pick("#e6dacb", "#c4b9ad"), pick("#8d8a90", "#7b7982"), pick("#f7f2ea", "#d9d3c9")];
  const iron = cloths.iron.cloth;

  /** Where the end of the second hand is at a second of the minute. */
  const tipAt = (seconds: number): Place => {
    const a = (seconds / 60) * TAU;
    return [CLOCK.x + REACH * Math.sin(a), CLOCK.y - REACH * Math.cos(a)];
  };
  const rimAt = (dx: number): Place => [CLOCK.x + dx, CLOCK.y - Math.sqrt((CLOCK.r * 1.15) ** 2 - dx ** 2)];

  /** A sparrow, as round as in winter, its feet at 0, 0, and `way` it looks. `flaps` is what its wings do, from 0 to 1, `down` how far its head is down, `puffs` how much air is in its feathers. */
  const sparrow = (g: Pen, [x, y]: Place, way: number, { flaps = 0, down = 0, puffs = 0, open = 1, tilt = 0 }: { flaps?: number; down?: number; puffs?: number; open?: number; tilt?: number }) => at(g, x, y, tilt, 1.12, () => {
    g.scale(way, 1);
    line(g, pick("#b57a5a", "#9a6b54"), 1, "M-1.4 0V-2.4M1.6 0V-2.4M-2.8 0H-.2M.4 0H3");
    fill(g, wingDark, "M-5 -5.4L-12.6 -3.4L-11.8 -6.4L-5 -8.4Z");
    oval(g, belly, 0, -6.8, 6.4 + 0.7 * puffs, 5.4 + 0.5 * puffs);
    fill(g, back, `M${-6.7 - 0.7 * puffs} -6C-7 -11.6 -2 -13 2 -12C1 -9 -1 -4.6 -5 -3Q-6.4 -4 ${-6.7 - 0.7 * puffs} -6Z`);
    at(g, -1.8, -9, -1.9 * flaps, 1, () => {
      fill(g, back, "M1.6 -1.4C-1 -2.6 -5 0 -8.4 4.4C-4 5.6 .6 4 1.6 -1.4Z");
      line(g, wingDark, 0.9, "M0 1.6Q-3 3.8 -7.4 4.4M.4 0Q-3 1.6 -6 2.6");
      line(g, cheek, 0.8, "M-1.6 -.4Q-.6 1 -1.4 2.8");
    });
    at(g, 3, -11.4 + 1.8 * down, 0.5 * down, 1, () => {
      oval(g, cheek, 0, 0, 4.7, 4.3);
      fill(g, back, "M-4.7 .4C-5 -5.4 4 -6 4.6 -1.4Q1 -2 -1 -.4Q-2.4 2.4 -4 2.2Z");
      fill(g, crown, "M-3.4 -3C-2 -5.4 3 -5.4 4.4 -1.6Q1 -3.4 -3.4 -3Z");
      fill(g, dark, "M1.4 1.8Q4 .8 4.8 1.2Q5 4 2.6 5.2Q.8 4.4 1.4 1.8Z");
      fill(g, pick("#4c454c", "#38333c"), "M4 -1.2L8 .4L4.2 1.7Z");
      if (open > 0.3) {
        oval(g, dark, 1.8, -0.8, 1.05, 1.1 * open);
        oval(g, "#ffffff", 2.1, -1.2, 0.36);
      } else line(g, dark, 0.8, "M.8 -.6q1 .7 2 0");
    });
  });
  /** On the way from one place to another, `u` of it: a small arc, with the wings going. */
  const hops = (g: Pen, from: Place, to: Place, u: number, way: number, high = 9) =>
    sparrow(g, [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u - high * Math.sin(Math.PI * u)], way, { flaps: Math.sin(Math.PI * u) * (0.6 + 0.4 * Math.sin(u * 26)) });

  /** The long hill with the rails that go up it in two bends. */
  const track = (u: number): Place => [-236 + 250 * u + 26 * Math.sin(u * 7), -5 - 62 * u ** 1.25];
  const farTree = (g: Pen, x: number, y: number, r: number) => {
    line(g, near, 1.4, `M${x} ${y}v${-r}`);
    fill(g, near, `M${x} ${y - r * 0.5}C${x - r} ${y - r * 0.4} ${x - r * 0.9} ${y - r * 1.9} ${x} ${y - r * 2.1}C${x + r * 0.9} ${y - r * 1.9} ${x + r} ${y - r * 0.4} ${x} ${y - r * 0.5}Z`);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, "M-330 1V-14C-250 -20 -190 -30 -120 -50C-60 -68 0 -76 60 -70C130 -62 180 -44 240 -34V1Z");
          const rails = [-1, 1].map((side) => Array.from({ length: 41 }, (_, i) => {
            const [x, y] = track(i / 40);
            return `${i ? "L" : "M"}${(x + side * 3.4 * (1 - 0.75 * (i / 40))).toFixed(1)} ${y.toFixed(1)}`;
          }).join(""));
          line(g, near, 1, rails.join(""));
          for (const [x, y, r] of [[-262, -14, 12], [-168, -27, 11], [-96, -40, 9.6], [-128, -20, 13], [-48, -50, 8], [-8, -62, 6.4], [6, -30, 12], [204, -30, 11], [226, -26, 13]] as const) farTree(g, x, y, r);
        });
        veil(g, -110, -1, 190, 7, 0.8);
        shine(g, CLOCK.x, CLOCK.y, 92);
        // The post of cast iron with its rings, and on top of it the case.
        shade(g, 104, -0.4, 60);
        plate(g, iron, `M${CLOCK.x - 2.9} -5V-30H${CLOCK.x + 2.9}V-5Z`, 0.9);
        line(g, cloths.iron.shade, 0.9, `M${CLOCK.x + 0.8} -12V-22`);
        plate(g, iron, `M${CLOCK.x - 8} 1V-2Q${CLOCK.x - 4.4} -3.4 ${CLOCK.x - 4.2} -9H${CLOCK.x + 4.2}Q${CLOCK.x + 4.4} -3.4 ${CLOCK.x + 8} -2V1Z`, 0.9);
        plate(g, brass, `M${CLOCK.x - 4.6} -9.4h9.2v-2h-9.2Z`, 0.6);
        disc(g, iron, CLOCK.x, CLOCK.y, CLOCK.r * 1.16, 1);
        dial(g, CLOCK.x, CLOCK.y, CLOCK.r, brass);
        plate(g, brass, `M${CLOCK.x - 2.4} -84L${CLOCK.x - 1.4} -87.4H${CLOCK.x + 1.4}L${CLOCK.x + 2.4} -84Z`, 0.7);
        plate(g, brass, `M${CLOCK.x - 5} -26.4H${CLOCK.x + 5}L${CLOCK.x + 3.4} -23H${CLOCK.x - 3.4}Z`, 0.7);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // One lamp up there, and it takes the whole minute.
          const u = 0.5 - 0.42 * Math.cos((t / 60) * TAU);
          const [x, y] = track(u);
          const size = 1 - 0.6 * u;
          at(g, x, y, 0, size, () => {
            fill(g, near, "M-7 1V-15Q0 -19 7 -15V1Z");
            fill(g, pale, "M-5 -7V-13H5V-7Z");
            oval(g, burns ? farLamp(ink.LAMP, 0.8) : pale, 0, -3, 2);
          });
        });
        hands(g, CLOCK.x, CLOCK.y, CLOCK.r);

        const seconds = ticking(t);
        const angle = (seconds / 60) * TAU;
        const tip = tipAt(seconds);
        const step = Math.exp(-7 * (t % 1));
        // Those in the row are before the dial, and the hand goes by over their heads.
        at(g, CLOCK.x, CLOCK.y, angle, 1, () => {
          line(g, metal.ruby, 1.5, `M0 9V${-REACH + 1}`);
          line(g, metal.ruby, 3, `M-3.4 ${-REACH}H3.4`);
          oval(g, metal.ruby, 0, 8, 2.4);
        });
        disc(g, brassDark, CLOCK.x, CLOCK.y, 2, 0.5);

        const slot = (i: number): Place => [ROW.first - ROW.apart * i, -0.6];
        for (const i of [0, 1, 2, 3]) {
          if (i === 0 && t > GETS_ON) continue;
          if (i === 3 && t < HOPS_OFF + FLIES_BACK) continue;
          // When the first one has gone, all of them move up by one.
          const moved = smooth((t - ROW_MOVES - (i - 1) * 0.5) / 0.5);
          const [x, y] = slot(i);
          const place: Place = [x + ROW.apart * moved, y - 4 * Math.sin(Math.PI * moved)];
          const own = i - (moved > 0.5 ? 1 : 0);
          // They look up: is it coming? The last one looks round for the tram.
          const watches = turn(Math.sin((t / 60) * TAU * 4 + own * 2.1) + 0.2);
          const pecks = Math.max(0, Math.sin((t / 60) * TAU * (6 + own) + own * 3)) ** 14;
          sparrow(g, place, i ? watches : 1, { down: pecks * 0.8, puffs: 0.6 + 0.4 * often(9, own * 2), open: blinks(t + own * 3, 6 + own), tilt: 0.02 * often(11, own) });
        }

        // Up at the twelve: one looks at the view.
        const crosses = smooth((t - CROSSES) / 1.6);
        if (t < NEXT_ONE) {
          const dx = BEFORE + (AFTER - BEFORE) * crosses;
          const jumps = crosses > 0 && crosses < 1 ? Math.abs(Math.sin(crosses * Math.PI * 3)) * 2.4 : 0;
          const [x, y] = rimAt(dx);
          sparrow(g, [x, y - jumps], turn(looksOut(t)[0]), { puffs: 0.5 + 0.5 * often(7), open: blinks(t, 13), tilt: 0.04 * often(3), down: 0.25 * Math.max(0, often(5)) });
        }

        // And one is on the hand: down on the right, up on the left.
        const rides = { tilt: 0.05 * step, puffs: 0.7 + 0.3 * often(8), open: blinks(t, 16) };
        /** It looks this way until then, and the other way after it. */
        const turnsAt = (when: number, before: number) => turn(before * (when - t));
        if (t < HOPS_OFF) sparrow(g, tip, 1, rides);
        else if (t < HOPS_OFF + FLIES_BACK) hops(g, tipAt(HOPS_OFF), slot(3), smooth((t - HOPS_OFF) / FLIES_BACK), t < HOPS_OFF + FLIES_BACK / 2 ? turnsAt(HOPS_OFF + 0.08, 1) : turnsAt(HOPS_OFF + FLIES_BACK * 0.85, -1), 10);
        if (t > GETS_ON && t < GETS_ON + HOP) hops(g, slot(0), tipAt(ticking(GETS_ON + HOP)), smooth((t - GETS_ON) / HOP), 1, 8);
        else if (t >= GETS_ON + HOP && t < AT_THE_TOP) sparrow(g, tip, turnsAt(GETS_ON + HOP + 0.4, 1), rides);
        else if (t >= AT_THE_TOP && t < AT_THE_TOP + HOP) hops(g, tipAt(AT_THE_TOP), rimAt(BEFORE), smooth((t - AT_THE_TOP) / HOP), -1, 4);
        else if (t >= AT_THE_TOP + HOP) sparrow(g, rimAt(BEFORE), -1, { puffs: 0.5 + 0.5 * often(7) });
        if (t >= NEXT_ONE) {
          const u = smooth((t - NEXT_ONE) / HOP);
          if (u < 1) hops(g, rimAt(AFTER), tip, u, -1, 3);
          else sparrow(g, tip, turnsAt(NEXT_ONE + HOP + 0.15, -1), rides);
        }
      },
    },
  };
};
