import type { MakeOwnPage } from "../../costume";
import { TAU, haze, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { FLOOR, onBoard, type Doing, type Who } from "./onBoard";

/** The screw stands on its head here, and so high is it. */
const [SCREW, TOP] = [40, -38];
/** Where the two sit, and how high up. */
const [SITS, SEAT] = [[5, 75], -28];
const SIZE = 0.92;
/** Somebody out there looks for a screw with a torch. When the torch finds the two of them, and when that somebody bumps against the machine, and how long that shakes. */
const FOUND = [-2.2, 17.8, 37.8, 57.8];
const [BUMPS, SHAKES] = [[8.6, 28.6, 48.6], 3.4];
/** The holes in the wall of the machine. */
const HOLES = Array.from({ length: 4 * 33 }, (_, i): Place => [-322 + 17 * (i % 33) + 8.5 * (Math.floor(i / 33) % 2), -96 + 15 * Math.floor(i / 33)]);

/** Discover: a screw stands on its head in the square, there is a cloth on it, and two of the town have their coffee there, whatever shakes. When the torch finds them, they drink its health. */
export const coffeeOnTheScrew: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, plate, rod, board, rays, shine, glass, person, faces, often, pale, behind, white, pick } = onBoard(look);
  const [left, right]: Who[] = [{ size: SIZE, head: { ...faces.tail, hair: "bob" }, coat: ink.leaf, legs: ink.slate }, { size: SIZE, head: faces.crop, coat: ink.plum, legs: ink.denim }];
  const [steel, steelDark, brass, brassDark] = [wash(ink.tin, 0.92, 0.86), wash(ink.slate, 0.5, 0.86), wash(ink.gold, 0.88, 0.7), wash([178, 136, 66], 0.9, 0.56)];
  const beam = pick("rgb(250,214,128)", "rgb(255,226,160)");
  const q = seeded(4);
  const specks = Array.from({ length: 16 }, () => ({ x: -90 + 270 * q(), late: 1.6 * q(), r: 0.6 + 0.9 * q() }));

  /** A nut that lies flat, its foot at x, y. */
  const nut = (g: Pen, x: number, y: number) => {
    plate(g, brass, `M${x - 13} ${y - 1.4}Q${x - 10} ${y} ${x - 6.6} ${y}H${x + 6.6}Q${x + 10} ${y} ${x + 13} ${y - 1.4}V${y - 6.6}Q${x + 10} ${y - 8} ${x + 6.6} ${y - 8}H${x - 6.6}Q${x - 10} ${y - 8} ${x - 13} ${y - 6.6}Z`, 0.7);
    fill(g, brassDark, `M${x + 6.6} ${y}Q${x + 10} ${y} ${x + 13} ${y - 1.4}V${y - 6.6}Q${x + 10} ${y - 8} ${x + 6.6} ${y - 8}Z`);
    line(g, rim, 0.6, `M${x - 6.6} ${y}v-8M${x + 6.6} ${y}v-8`);
  };
  /** The thread of a screw between two heights, `wide` to each side: its turns go up a little to the right. */
  const threads = (g: Pen, from: number, to: number, wide: number, step: number) => {
    plate(g, steel, `M${-wide} ${from}H${wide}V${to}H${-wide}Z`, 0.7);
    fill(g, steelDark, `M${wide * 0.45} ${from}H${wide}V${to}H${wide * 0.45}Z`);
    for (let y = to + step; y < from; y += step) {
      line(g, rim, 1.9, `M${-wide - 1.6} ${y + 1}L${wide + 1.6} ${y - 1.6}`);
      line(g, tone(light ? 0.8 : 0.34, [255, 255, 255]), 0.6, `M${-wide - 0.6} ${y - 0.6}L${wide * 0.3} ${y - 2.4}`);
    }
  };
  const cup = (g: Pen, x: number, y: number, side: 1 | -1) => at(g, x, y, 0, 1, () => {
    line(g, rim, 1, `M${side * 3.4} -4.6q${side * 3.2} -.4 ${side * 2.4} 2.2q${side * -0.6} 1 ${side * -2.8} 1`);
    plate(g, white, "M-3.8 -5.6H3.8Q3.6 0 1.6 0H-1.6Q-3.6 0 -3.8 -5.6Z", 0.7);
    fill(g, wash([122, 82, 60], 0.9, 0.7), "M-3.2 -5.3H3.2V-4.3H-3.2Z");
  });

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          for (const [x, y] of HOLES) oval(g, pale, x, y, 5.4);
          rays(g, [[-236, 11], [-134, 11], [104, 11], [172, 11]], -100);
        });
        board(g, 44);
        // One like it that nobody has set up.
        at(g, -96, FLOOR - 5.6, TAU / 4 + 0.06, 1, () => {
          threads(g, 0, -47, 4.6, 5);
          plate(g, steel, "M-9.6 9.6Q-10.4 1 -5 0H5Q10.4 1 9.6 9.6Z", 0.7);
          fill(g, steelDark, "M4.6 0.4H5Q10.4 1 9.6 9.6H5.4Z");
        });
      },
      moves: (g, t) => {
        // The torch goes along behind the holes, down to the left and back, and three times a minute it is on the two of them.
        const found = momentOf(t, FOUND, 4.6, 1.5);
        const [bx, by] = mix([-150 + 100 * Math.sin((t / 60) * TAU * 3 + 2.4), -76 + 13 * Math.sin((t / 60) * TAU * 6 + 1)], [2, -84], found);
        behind(g, () => {
          for (const [x, y] of HOLES) {
            const much = smooth(1.25 - Math.hypot(x - bx, y - by) / 58);
            if (much < 0.02) continue;
            g.globalAlpha = much * (light ? 0.85 : 0.6);
            oval(g, beam, x, y, 5.4);
          }
          g.globalAlpha = 1;
          // On white one sees it in the holes, and a haze round it would be a sun.
          if (!light) haze(g, bx, by, 66, 44, 0, beam, 0.13);
        });
        const falls = smooth((found - 0.75) / 0.25);
        if (falls > 0) {
          const down = g.createLinearGradient(bx, by, SCREW, FLOOR);
          for (const [share, much] of [[0, 0], [0.25, light ? 0.55 : 0.34], [0.6, light ? 0.5 : 0.28], [1, light ? 0.36 : 0.2]] as const) down.addColorStop(share, beam.replace("rgb", "rgba").replace(")", `,${much * falls})`));
          fill(g, down, `M${bx - 15} ${by - 6}L${bx + 14} ${by - 13}L${SCREW + 74} ${FLOOR}Q${SCREW} ${FLOOR + 5} ${SCREW - 64} ${FLOOR}Z`);
        }

        const shakes = momentOf(t, BUMPS, SHAKES - 0.7, 0.35);
        const [jx, jy] = [0.9 * shakes * often(t, 780), 0.7 * shakes * often(t, 660, 1)];
        const holds = momentOf(t, BUMPS.map((when) => when + 0.15), SHAKES, 0.4);
        /** They lift their cups to it, and a little higher. */
        const cheers = momentOf(t, FOUND.map((when) => when + 1.5), 2.6, 0.5);

        // What trickles down when it shakes.
        for (const { x, late, r } of specks) {
          const age = Math.max(...BUMPS.map((when) => (t - when - late < 2.6 ? t - when - late : -1))) / 2.6;
          if (age <= 0) continue;
          g.globalAlpha = 0.8 * Math.min(1, age * 5, (1 - age) * 5);
          oval(g, wash(ink.dust, 0.7, 0.7), x, -92 + 86 * age * age, r);
        }
        g.globalAlpha = 1;

        g.save();
        g.translate(jx, jy);
        for (const x of SITS) {
          oval(g, tone(light ? 0.14 : 0.5, light ? ink.slate : [6, 9, 12]), x, FLOOR + 1, 17, 2);
          for (let i = 0; i < 3; i++) nut(g, x + [0, 1, -0.6][i], FLOOR - 8 * i);
        }
        // The screw, and the cloth on it.
        at(g, SCREW, 0, 0, 1, () => {
          oval(g, tone(light ? 0.14 : 0.5, light ? ink.slate : [6, 9, 12]), 0, FLOOR + 1, 25, 2.2);
          threads(g, FLOOR - 10, TOP + 1, 9.6, 4.7);
          plate(g, steel, `M-20 ${FLOOR + 0.6}Q-21.4 ${FLOOR - 9} -11 ${FLOOR - 10.6}H11Q21.4 ${FLOOR - 9} 20 ${FLOOR + 0.6}Z`, 0.8);
          fill(g, steelDark, `M9 ${FLOOR + 0.4}Q12 ${FLOOR - 6} 9 ${FLOOR - 10.4}H11Q21.4 ${FLOOR - 9} 19.6 ${FLOOR + 0.4}Z`);
          line(g, light ? "#ffffff" : "rgba(255,255,255,.5)", 1.1, `M-16.6 ${FLOOR - 3}Q-16 ${FLOOR - 7.4} -11 ${FLOOR - 8.4}`);
          const cloth = `M-17 ${TOP}H17L19 ${TOP + 7}L14.4 ${TOP + 5.6}L9.6 ${TOP + 8.6}L4.8 ${TOP + 6}L0 ${TOP + 9}L-4.8 ${TOP + 6}L-9.6 ${TOP + 8.6}L-14.4 ${TOP + 5.6}L-19 ${TOP + 7}Z`;
          plate(g, white, cloth, 0.8);
          g.save();
          g.clip(new Path2D(cloth));
          line(g, wash(ink.red, 0.8, 0.76), 1.7, `M-20 ${TOP + 3.4}H20M-13 ${TOP}l-1 9M-6.6 ${TOP}l-.6 9M0 ${TOP}v9M6.6 ${TOP}l.6 9M13 ${TOP}l1 9`);
          g.restore();
          rod(g, white, 0.9, `M-17.4 ${TOP}H17.4`);
        });
        // The lamp on the table.
        shine(g, SCREW, TOP - 8, 46, 1, FLOOR);
        plate(g, wash(ink.slate, 0.9, 0.8), `M${SCREW - 2.6} ${TOP - 0.6}v-2h5.2v2Z`, 0.6);
        plate(g, glass(tone(0.24, ink.yellow), `rgb(${ink.lamp})`), `M${SCREW - 2.2} ${TOP - 2.6}Q${SCREW - 5.4} ${TOP - 8} ${SCREW} ${TOP - 11.6}Q${SCREW + 5.4} ${TOP - 8} ${SCREW + 2.2} ${TOP - 2.6}Z`, 0.7);

        for (const [i, who] of [left, right].entries()) {
          const way = i ? -1 : 1;
          const [x, y] = [SITS[i], SEAT + 14 * SIZE];
          const inHand = ([px, py]: Place): Place => [(px - x) / SIZE, (py - y) / SIZE];
          const drinks = momentOf(t, i ? [12.4, 32.4, 52.4] : [7.6, 27.6, 47.6], 2.2, 0.8);
          const down: Place = inHand([SCREW - way * 11.4, TOP - 3.4]);
          const lifted = mix(mix(mix(down, [way * 6.6, -34.4], drinks), [way * 15, -42], holds), [way * 11, -43 + 1.6 * often(t, 60)], cheers);
          const hands: Doing["hands"] = i ? [lifted, [6, -16]] : [[-6, -16], lifted];
          const [a, b] = person(g, x, y, who, {
            feet: [[way * 5.4, -4.8], [way * 8.4, -5.8 - 0.8 * often(t, 26, i)]], knees: [way, -0.5], way, lean: way * (0.1 + 0.05 * drinks - 0.1 * holds - 0.12 * cheers),
            hands, elbows: i ? [[-0.4, 1], [1, 0.3]] : [[-1, 0.3], [0.4, 1]],
            mood: { gaze: mix(mix(mix([way * 0.9, 0.1], [way * 0.6, 0.7], drinks), [way * -0.1, -1], holds), [i ? -0.9 : -0.2, -1], cheers), open: blinks(t, i ? 15 : 10.5) * (1 - 0.7 * drinks), laughs: 0.4 * (1 - drinks) * (1 - holds) + 0.6 * cheers, brows: 0.9 * holds + 0.5 * cheers, says: 0.4 * holds },
          });
          const [hx, hy] = i ? a : b;
          cup(g, hx + way * 3, hy + 2.8, way === 1 ? -1 : 1);
          // Steam.
          g.lineCap = "round";
          for (const late of [0, 0.5]) {
            const k = (t / 5 + late + i * 0.3) % 1;
            g.globalAlpha = 0.6 * Math.sin(Math.PI * k) * (1 - 0.7 * drinks);
            const [sx, sy] = [hx + way * 3 + 1.2 * Math.sin(k * 6 + late * 9), hy - 4.6 - 9 * k];
            line(g, tone(light ? 0.4 : 0.5, [170, 176, 186]), 1, `M${sx} ${sy}q1.6 -1.8 0 -3.6t0 -3.4`);
          }
          g.globalAlpha = 1;
          // Their saucers stay behind and clatter.
          const rattles = shakes * (0.8 + 0.8 * often(t, 720, i));
          rod(g, white, 0.8, `M${SCREW - way * 8.4 - 4.6} ${TOP - 0.9 - rattles}h9.2`);
        }
        g.restore();
      },
    },
  };
};
