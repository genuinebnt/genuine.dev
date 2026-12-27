import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { aloft } from "./aloft";

/** Three times a minute there is one. */
const ROUND = 20;
/** Seconds of a round: it is on the ground, it stands, it is folded, it goes, and it is out of sight. The next one is seen from `NEXT` on. */
const [DOWN, STANDS, FOLDED, GOES, GONE, NEXT] = [2.2, 3.8, 6, 7.2, 14.8, 15.2];
/** The birds come down on the far half of the landing place, so that they get by behind the one who shows them in. */
const FEET = -2.6;
/** Half a wing of the one that waves with them. */
const UPPER = 8.8;
/** The middle of the round landing place, how far it reaches, and where its ramp begins and ends. */
const DECK = { x: 46, y: -15, wide: 80, deep: 5.6 };
const RAMP = { from: 120, to: 236, falls: 21 };
/** Where the crow stands, and where the goose comes to rest. */
const [CROW, REST] = [81, 25];
/** `s` seconds after the one of this round is as near as it was at second 0, or before it: how large it is from here, and where its feet are. It brakes all the way. */
const comesIn = (s: number): readonly [size: number, x: number, y: number] => {
  const size = 1 / (1 + 0.74 * Math.min(0, s) ** 2);
  return [size, REST - 3.1 * Math.max(0, STANDS - s) ** 2, -36 - 26 * (1 - size) + (DECK.y + FEET + 36) * smooth(s / DOWN)];
};
/** Where the feet of the one that has landed are. */
const WALKS = waypoints([[GOES, REST, 0], [GONE, 262, 0]]);
/** A wing from its shoulder, spread and folded: the same nine places of it, once wide open and once put away. */
const OPEN: readonly Place[] = [[3, -2], [1, -16], [-5, -27], [-12, -36], [-16.4, -30.6], [-18.6, -24.4], [-19.4, -17.6], [-18.4, -10.4], [-7, 1]];
const SHUT: readonly Place[] = [[6, -2.4], [2, -5.6], [-4, -6], [-11, -3.6], [-19, -0.6], [-15.6, 1], [-11, 2.4], [-5, 3.6], [3, 2.6]];

/** Follow: somebody has said that they want to come, and here they are shown in, very correctly. */
export const clearedToLand: MakeOwnPage = (look) => {
  const { ink, light, tone, wash, rim, white, shade, plate, bank, pale, near, behind, glass, shine } = aloft(look);
  const [back, front] = [bank(151, 12, false), bank(163, 9, true)];
  const [down, wing, wingDark, breast] = [tone(light ? 0.66 : 0.76, [164, 148, 138]), tone(light ? 0.86 : 0.62, [146, 130, 124]), tone(light ? 1 : 0.46, [120, 106, 106]), tone(light ? 0.34 : 0.88, [188, 174, 164])];
  const web = wash(ink.gold, 1, 0.74);
  const [coal, coalDark, coalLight] = [tone(light ? 0.92 : 0.62, [82, 92, 124]), tone(light ? 1 : 0.42, [62, 70, 98]), tone(light ? 0.62 : 0.74, [92, 104, 140])];
  const vest = wash(ink.gold, 0.8, 0.72);
  const dark = "#22202c";

  /** One wing of the goose from its shoulder at 0, 0. */
  const spread = (g: Pen, colour: string, folds: number, flaps: number) => {
    const p = OPEN.map((from, i) => mix(from, SHUT[i], folds));
    at(g, 0, 0, flaps * (1 - folds), 1, () => {
      // Along the back edge every feather has its own round end, as long as the wing is open.
      const ends = [3, 4, 5, 6, 7].map((i) => `Q${mix(mix(p[i], p[i + 1], 0.5), p[8], -0.12 * (1 - folds))} ${mix(p[i + 1], p[8], i < 7 ? 0.1 * (1 - folds) : 0)}`);
      fill(g, colour, `M${p[0]}Q${p[1]} ${p[2]}Q${mix(p[2], p[3], 0.6)} ${p[3]}${ends.join("")}Z`);
      for (const [i, from] of [[4, 2], [5, 2], [6, 1], [7, 0]] as const) line(g, wingDark, 0.6, `M${mix(p[i], p[from], 0.12)}L${mix(p[i], p[from], 0.62)}`);
    });
  };
  /** A goose with its feet at 0, 0. `leans` is how far it lies back, `reach` how far it puts its feet out in front, and `folds` how much of it is put away. */
  const goose = (g: Pen, { leans, reach, folds, flaps, steps, wobbles, open, nods }: Record<"leans" | "reach" | "folds" | "flaps" | "steps" | "wobbles" | "open" | "nods", number>) => {
    const middle: Place = [-7 * reach, -14.6 + 2 * reach];
    const turn = -leans + wobbles;
    const placed = ([x, y]: Place): Place => [middle[0] + x * Math.cos(turn) - y * Math.sin(turn), middle[1] + x * Math.sin(turn) + y * Math.cos(turn)];
    for (const k of [0, 1]) {
      const lifts = Math.max(0, Math.sin(steps + k * Math.PI));
      const ahead = 3.6 * Math.cos(steps + k * Math.PI) * (steps ? 1 : 0);
      const hip = placed([-1 + k * 2.6, 5]);
      const foot: Place = [reach * (8 + k * 5) + ahead + k * 1.6 * (1 - reach), -2.6 * lifts - reach * (1.4 + 1.6 * k)];
      line(g, web, 1.5, `M${hip}L${foot}`);
      // Flat on the ground, or held up in front of it as a brake.
      at(g, ...foot, -1.12 * reach, 1, () => fill(g, web, "M-1.8 .8Q-1.4 -1.2 .4 -1.2Q4 -1 7 .8Z"));
    }
    const shoulder = placed([3, -3.4]);
    at(g, shoulder[0] - 1.2, shoulder[1], turn + 0.42 * (1 - folds), 0.9, () => { if (folds < 0.98) spread(g, wingDark, folds, -flaps); });
    at(g, ...middle, turn, 1, () => {
      fill(g, wingDark, "M-11 -3L-20.6 -4.6L-19.6 -1.6L-10 2.6Z");
      fill(g, down, "M-13 -2.6Q-4 -7.6 5 -7.4C11.4 -7 13.6 -2 11.4 2.4C8 8 -4 8.6 -10 3Z");
      fill(g, breast, "M12.2 -1C12 6 1 8.4 -7 5C1 5.4 8 3.4 12.2 -1Z");
    });
    // The neck goes where the head has to be, whatever the rest of it does.
    const from = placed([8, -4]);
    const head: Place = [from[0] + 5.4 + 3.4 * reach + 2.6 * nods, from[1] - 17 + 3 * reach + 5 * nods];
    const neck = `M${from}C${from[0] + 5.4} ${from[1] - 5} ${head[0] - 5.4} ${head[1] + 8} ${head}`;
    line(g, down, 5.6, neck);
    at(g, ...head, 0.12 + 0.3 * nods - 0.1 * reach, 1, () => {
      fill(g, web, "M2.6 -2.2Q6 -1.6 9.4 .8Q9 2 5.4 2H2.4Z");
      line(g, wash(ink.coral, 1, 0.6), 0.5, "M4 .9L8.8 1.2");
      oval(g, down, 0, 0, 4.4, 3.7);
      oval(g, light ? "#fffdf8" : "#e8e4dc", 1.2, -1, 1.5, 1.6 * open);
      oval(g, dark, 1.7, -0.9, 0.9, Math.min(1, 1.4 * open));
    });
    at(g, ...shoulder, turn, 1, () => spread(g, wing, folds, flaps));
  };
  /** One of the two wands with which one waves an aeroplane in, held at 0, 0 and up. After dark each has a light in it. */
  const wand = (g: Pen, x: number, y: number, turn: number) =>
    at(g, x, y, turn, 1, () => {
      plate(g, glass(wash(ink.coral, 0.96, 0.8), `rgb(${ink.lamp})`), "M-2 -4L-1.7 -18.6Q0 -21 1.7 -18.6L2 -4Z", 0.7);
      line(g, glass(tone(light ? 0.36 : 0.6, ink.coral), light ? "#ffffff" : wash(ink.coral, 1, 0.7)), 0.9, "M-.5 -6V-17.4");
      line(g, coalDark, 3.4, "M0 3V-3.6");
      line(g, wash(ink.gold, 0.96, 0.8), 1.2, "M-2 -4.2H2");
    });

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // Clouds on both sides, and between them it is clear. That is what they come down.
          const lumps = (colour: string, list: readonly (readonly [number, number, number, number])[]) => {
            for (const [x, y, wide, high] of list) oval(g, colour, x, y, wide, high);
          };
          lumps(pale, [[-214, -79, 26, 9], [-186, -85, 30, 12], [-150, -83, 24, 9], [-126, -88, 22, 8], [-98, -87, 18, 6]]);
          lumps(near, [[-236, -8, 22, 10], [-214, -18, 24, 13], [-184, -24, 28, 16], [-150, -22, 26, 12], [-120, -15, 26, 12], [-88, -7, 24, 9]]);
          fill(g, near, "M-236 -8L-206 -20L-150 -22L-88 -7V0H-236Z");
        });
        back(g);
        // The landing place: round, as one sees by its ring, and level, because there is nothing under it that could tilt.
        const { x, y, wide, deep } = DECK;
        plate(g, shade, `M${x - wide} ${y + 1}Q${x - wide * 0.7} ${y + 11} ${x - 16} ${y + 12}L${x - 4} ${y + 24}H${x + 8}L${x + 18} ${y + 12}Q${x + wide * 0.74} ${y + 11} ${x + wide} ${y + 1}Z`, 0.7);
        plate(g, light ? "#eef2f8" : tone(0.6, ink.shell), `M${RAMP.from - 6} ${y - 3.4}L${RAMP.to} ${y - 3.4 + RAMP.falls}V${y + 5 + RAMP.falls}L${RAMP.from - 14} ${y + 4.4}Z`, 0.7);
        let slats = "";
        for (let i = 1; i < 11; i++) {
          const [sx, sy] = [RAMP.from + i * 10, y - 3.2 + RAMP.falls * ((i * 10 + 6) / (RAMP.to - RAMP.from + 6))];
          slats += `M${sx} ${sy}l-5 7.4`;
        }
        line(g, wash(ink.shell, 0.6, 0.36), 0.8, slats);
        plate(g, light ? "#d9e1ee" : tone(0.42, ink.shell), `M${x - wide} ${y}A${wide} ${deep} 0 0 0 ${x + wide} ${y}V${y + 3}A${wide} ${deep} 0 0 1 ${x - wide} ${y + 3}Z`, 0.7);
        plate(g, white, `M${x - wide} ${y}A${wide} ${deep} 0 1 1 ${x + wide} ${y}A${wide} ${deep} 0 1 1 ${x - wide} ${y}Z`, 0.7);
        line(g, wash(ink.coral, 0.7, 0.62), 1.1, `M${x - wide * 0.84} ${y}A${wide * 0.84} ${deep * 0.78} 0 1 1 ${x + wide * 0.84} ${y}A${wide * 0.84} ${deep * 0.78} 0 1 1 ${x - wide * 0.84} ${y}Z`);
        line(g, rim, 1.4, `M${DECK.x + 78} ${y}V${y - 69}`);
      },
      moves: (g, t) => {
        const s = t % ROUND;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        // The wind comes from in front of them, as it should.
        const sock = [DECK.x + 78, DECK.y - 65] as const;
        const droops = 4 + 2.4 * often(11);
        for (let i = 0; i < 9; i++) {
          const [a, b] = [i / 9, (i + 1) / 9];
          const [ya, yb] = [droops * a * a + often(23, -a * 3) * a, droops * b * b + often(23, -b * 3) * b];
          fill(g, Math.floor(i / 3) === 1 ? (light ? "#dfe6f1" : tone(0.7, ink.shell)) : wash(ink.coral, 0.84, 0.68), `M${sock[0] - 19 * a} ${sock[1] - 3.4 + 1.6 * a + ya}L${sock[0] - 19 * b - 0.2} ${sock[1] - 3.4 + 1.6 * b + yb}V${sock[1] + 3.4 - 1.6 * b + yb}L${sock[0] - 19 * a} ${sock[1] + 3.4 - 1.6 * a + ya}Z`);
        }

        // The one that has just come, and later the next.
        if (s >= NEXT) {
          const [size, x, y] = comesIn(s - ROUND);
          at(g, x, y + 0.9 * size * (1 - size) * often(33), 0, size * smooth((s - NEXT) / 0.5), () => goose(g, { leans: 0.62 * smooth((size - 0.2) / 0.6), reach: smooth((size - 0.08) / 0.4), folds: 0, flaps: 0.3 * Math.sin((s - ROUND) * 7), steps: 0, wobbles: 0.12 * Math.sin((s - ROUND) * 5), open: 1, nods: 0 }));
        } else if (s < GONE) {
          const x = s < GOES ? comesIn(s)[1] : WALKS(s)[0];
          const y = comesIn(s)[2] + smooth((x - RAMP.from) / 24) * ((x - RAMP.from) / (RAMP.to - RAMP.from)) * RAMP.falls;
          const upright = smooth((s - STANDS + 0.5) / 0.8);
          const folds = smooth((s - STANDS - 0.4) / (FOLDED - STANDS - 0.6));
          const goes = smooth((s - GOES) / 0.6);
          at(g, x, y, 0, 1, () => goose(g, {
            leans: 0.62 * (1 - upright), reach: 1 - upright, folds,
            flaps: 0.3 * Math.sin(s * 7) * (1 - smooth((s - 3) / 0.8)) + 0.16 * momentOf(s, [4.9], 0.1, 0.2),
            steps: goes * (s - GOES) * 9, wobbles: 0.12 * Math.sin(s * 5) * (1 - upright) + 0.05 * goes * Math.sin((s - GOES) * 9), open: blinks(s, 5.2), nods: momentOf(s, [6.1], 0.4, 0.3),
          }));
          // Its heels make a little dust on the last few feet.
          for (const when of [1.9, 2.3, 2.7, 3.1]) {
            const age = (s - when) / 1.3;
            if (age > 0 && age < 1) oval(g, `rgba(${light ? "150,172,204" : "222,230,248"},${0.5 * (1 - age)})`, comesIn(when)[1] + 8 - 5 * age, DECK.y + FEET - 1.6 - 4 * age, 2 + 4 * age, 1.4 + 2.6 * age);
          }
        }
        // It stands on a box, for one of them has to be seen.
        plate(g, wash(ink.teal, 0.8, 0.62), `M${CROW - 11} ${DECK.y + 1.4}V${DECK.y - 6}H${CROW + 11}V${DECK.y + 1.4}Z`, 0.7);
        line(g, wash(ink.teal, 1, 0.42), 0.8, `M${CROW - 10} ${DECK.y - 2.4}H${CROW + 10}`);

        // The crow. It has learned this from the book.
        const comes = smooth((s - NEXT - 0.4) / 0.9) + 1 - smooth((s - DOWN) / 0.4);
        const stops = momentOf(s, [DOWN], 2.2, 0.6);
        const bows = momentOf(s, [5.6], 1.2, 0.5);
        const points = momentOf(s, [GOES], 3.4, 0.6);
        const beats = 0.5 + 0.5 * Math.sin((t / 60) * TAU * 54 + 1);
        const top = DECK.y - 6;
        const lean = -0.42 * bows + 0.02 * often(8);
        const at1 = (dx: number, dy: number): Place => [CROW + dx * Math.cos(lean) - dy * Math.sin(lean), top + dx * Math.sin(lean) + dy * Math.cos(lean)];
        /** What one of its wings does: k is -1 for the one towards the goose. */
        const holds = (k: -1 | 1) => {
          const from = at1(k * 6.4, -26);
          const rests: Place = [from[0] + k * 5.4, from[1] + 15];
          const waves: Place = [from[0] + k * (k < 0 ? 16 - 3.6 * beats : 13 - 7.6 * beats), from[1] - 6.6 - 9 * beats];
          // Its hands stay beside its head, and only the wands cross over it.
          const crossed: Place = [from[0] + k * 4.4, from[1] - 16.4];
          const shows: Place = [from[0] + 18, from[1] - 9];
          const hand = reachOf(from, mix(mix(mix(rests, waves, comes), crossed, stops), shows, k > 0 ? points : 0), 2 * UPPER);
          const turns = (k * 2.5 * (1 - comes) + k * (0.7 - 1.05 * beats) * comes) * (1 - stops) - k * 0.78 * stops;
          return { k, from, joints: [elbow(from, hand, UPPER, [k * 0.5, 1]), hand] as const, turn: turns + (k > 0 ? points * (1.5 - turns) : 0) };
        };
        const arms = ([1, -1] as const).map(holds);
        const armOf = ({ from, joints: [joint, hand] }: (typeof arms)[number]) => {
          line(g, coalDark, 5, `M${from}L${joint}L${hand}`);
          line(g, coal, 3.6, `M${from}L${joint}L${hand}`);
        };
        // Its light is behind it, so that one sees who is waving.
        for (const { joints: [, hand], turn } of arms) shine(g, hand[0] + 11 * Math.sin(turn), hand[1] - 11 * Math.cos(turn), 26, 0.7);
        line(g, wash(ink.gold, 0.9, 0.56), 1.4, `M${CROW - 3} ${top - 8}V${top - 0.6}M${CROW - 6} ${top - 0.4}H${CROW - 1}M${CROW + 3} ${top - 8}V${top - 0.6}M${CROW} ${top - 0.4}H${CROW + 5}`);
        at(g, CROW, top, lean, 1, () => {
          fill(g, coalDark, "M4 -14L16 -4.4L13.6 -2.6L10.6 -3.4L2 -8Z");
          fill(g, coal, "M-3.4 -35C-8.4 -30 -10.4 -22 -9 -14C-7.4 -6.6 6 -5 8.6 -12C10.6 -20 9 -30 4.6 -35Z");
          fill(g, vest, "M-6.8 -30.4C-9.6 -24 -10.2 -18 -9.2 -12.6Q0 -10 8.8 -12.6C10 -19 9.4 -25.6 7 -30.4L2.6 -31.4L0 -25L-3 -31.4Z");
          line(g, light ? "#fffbe6" : "#fff3cf", 1.8, "M-9.8 -18.4Q0 -15.8 9.6 -18.4");
          line(g, wash(ink.gold, 1, 0.5), 0.6, "M0 -25V-11.6");
        });
        for (const arm of arms) armOf(arm);
        const [hx, hy] = at1(-0.6 - 1.4 * bows, -38.4 + 1.6 * bows);
        at(g, hx, hy, lean * 0.7 + 0.05 * often(13) + 0.1 * comes, 1, () => {
          fill(g, tone(light ? 0.8 : 0.8, [108, 104, 112]), "M-5 -3.4Q-12 -3.6 -16.4 1.4Q-10 2.2 -5.4 2.4Z");
          line(g, coalDark, 0.5, "M-5.6 .4Q-11 .2 -15.6 1.2");
          oval(g, coal, 0, 0, 7.8, 7.4);
          oval(g, coalLight, -1.6, -2.4, 4.6, 3.8);
          const open = blinks(t, 8.8);
          oval(g, light ? "#fffdf8" : "#e8ebf4", -3.4, -1.4, 2.1, 2.2 * open);
          oval(g, dark, -3.9, -1.2, 1.2, 1.3 * open);
          line(g, coalDark, 1, "M-5.6 -4.6L-2 -4.4");
          line(g, wash(ink.coral, 1, 0.6), 1.7, "M2.8 -3L1.4 -7.6");
          plate(g, wash(ink.coral, 0.9, 0.76), "M2.8 -3.8a3.9 4.3 0 1 1 -.01 0Z", 0.6);
        });
        for (const { joints: [, hand], turn } of arms) {
          wand(g, ...hand, turn);
          oval(g, coal, ...hand, 2.6, 2.4);
        }
        front(g, 5 * often(1));
      },
    },
  };
};
