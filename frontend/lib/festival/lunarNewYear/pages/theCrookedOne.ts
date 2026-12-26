import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks } from "../../small";
import { people, type Place } from "../../people";
import { quietCourt } from "./quietCourt";

const [GRANDMOTHER, CHILD, LAMP] = [60, 108, 85];
/** The counter: its two ends, its front edge and the edge behind. */
const [FROM, TO, FRONT, BACK] = [28, 130, -23, -31];
/** Seven are hers, and these are the seconds she lays them down at; two follow each other quickly, so that never four lie there for long. For the eighth the child takes the whole minute. */
const HERS = 7;
const PUTS = [12.8, 18.2, 23.6, 28.4, 30.5, 36.6, 42.4] as const;
const ITS = 53;
/** When all eight are there, a hand comes from the side, takes them away to the steamer and pushes an empty board back. */
const [COMES, TAKEN, BACK_AGAIN, LIES] = [3.6, 8.2, 8.5, 10.8];
const place = (i: number): Place => (i < HERS ? [39 + i * 9.4, FRONT - 3.4] : [111, FRONT - 3.4]);
const between = (t: number, from: number, to: number, slow = 0.5) => smooth((t - from) / slow) * (1 - smooth((t - to) / slow));

/** The window over the stove. */
const WINDOW = { x: -168, y: -92, w: 104, h: 52 };

/** One series: dumplings are folded on the last evening of the year. She does seven, the child does one, and that is the one that counts. */
export const theCrookedOne: MakeOwnPage = (look) => {
  const { court, pick, dye, red, deep, gold, lamp, burns, shed, glass } = quietCourt(look);
  const { skins, head, arm } = people(pick);
  const { pale, near, window, dusk, behind, smoke } = farAway(look, { day: [98, 124, 122], night: [150, 184, 186] });
  const snow = pick("#ffffff", "#525e64");
  const [dough, doughEdge] = [pick("#fbeed2", "#ecdcbc"), pick("#d3b27e", "#b69a70")];
  const [top, front, frontDark] = [pick("#e6c49a", "#a98468"), pick("#c99a6c", "#86654f"), pick("#a97a4f", "#6b4f40")];

  const dumpling = (g: Pen) => {
    fill(g, dough, "M-4.9 2 C-5.6 -4.2 5.6 -4.2 4.9 2 Q0 3.6 -4.9 2 Z");
    line(g, doughEdge, 0.8, "M-4.4 .2 C-4 -3.4 4 -3.4 4.4 .2 M-2.6 -2 l.6 1.7 M0 -2.6 v1.8 M2.6 -2 l-.6 1.7");
  };
  /** Too much filling, one corner up, and it leans. */
  const crooked = (g: Pen) => at(g, 0, 0, 0.22, 1, () => {
    fill(g, dough, "M-6 2.6 C-7 -1.4 -4.4 -3 -2.6 -5.8 C-1 -7.8 1.6 -4.8 4 -4.2 C7 -3.4 6.6 .6 5.6 2 Q0 4.6 -6 2.6 Z");
    oval(g, pick("#77a856", "#6f9a58"), 2.6, -3.6, 2.1, 1.2, 0.3);
    line(g, doughEdge, 0.8, "M-4.8 -.8 l1.8 .9 M-2.4 -3.8 l1 1.7 M5.4 -1 l-1.6 .8");
  });
  const board = (g: Pen) => {
    line(g, pick("#a9744a", "#836253"), 5, `M36 ${FRONT - 2.6} H116`);
    line(g, pick("#dbae78", "#b98f6b"), 4.4, `M36 ${FRONT - 3.6} H116`);
  };
  const counter = (g: Pen) => {
    fill(g, front, `M${FROM + 3} 1 V${FRONT} H${TO - 3} V1 Z`);
    for (const x of [FROM + 9, 81]) {
      line(g, frontDark, 1, `M${x} -17 h40 v13 h-40 Z`);
      line(g, dye(gold), 1.8, `M${x + 17} -13.4 h6`);
    }
    fill(g, top, `M${FROM + 4} ${BACK} H${TO - 4} L${TO} ${FRONT} H${FROM} Z`);
    fill(g, frontDark, `M${FROM} ${FRONT} H${TO} V${FRONT + 2.4} H${FROM} Z`);
    oval(g, pick("rgba(255,255,255,.75)", "rgba(255,246,230,.4)"), 74, FRONT - 1.6, 44, 1.2);
  };
  /** She looks to the right, 66 high, and is seen from her apron up. */
  const grandmother = (g: Pen, work: readonly [Place, Place], gaze: Place, laughs: number, breath: number) => {
    const [plum, plumDark] = [pick("#8d4766", "#8a4a68"), pick("#74384f", "#6d3a52")];
    arm(g, plumDark, 6.6, skins.warm, [7, -44], [(7 + work[1][0]) / 2, (work[1][1] - 44) / 2 + 2], work[1]);
    fill(g, plum, `M-12 -24 C${-14 - breath * 0.4} -36 -12 -46 -5 -48.6 Q0 -50 5 -48.6 C12 -46 ${14 + breath * 0.4} -36 12 -24 Z`);
    fill(g, pick("#fbf3e4", "#d6cbbb"), "M-6 -24 L-5 -40 H7 L8.6 -24 Z");
    line(g, pick("#fbf3e4", "#d6cbbb"), 1.4, "M-4.6 -39.6 L-3 -48 M6.6 -39.6 L4.4 -48.4");
    at(g, 1, -49.6, 0.05 - 0.07 * laughs, 1, () => {
      head(g, { skin: skins.warm, hair: "bun", ink: pick("#c3c4ce", "#aeb1bf") }, { gaze, laughs, isMerry: true });
      line(g, pick("#5f9a86", "#5b8d7d"), 1.7, "M-8.6 -21.6 L-1 -17.8");
    });
    arm(g, pick("#a35a79", "#9a5976"), 6.8, skins.warm, [-5, -43], [0, -33.6], work[0]);
  };
  /** The child, on a stool that one does not see, and what `flour` there is in its face. */
  const child = (g: Pen, work: readonly [Place, Place], gaze: Place, laughs: number, tongue: number, open: number, breath: number) => {
    const [wool, woolDark] = [pick("#4b5f92", "#566798"), pick("#38497a", "#42527e")];
    arm(g, woolDark, 5.8, skins.fair, [-7, -39], [-10.4, -35], work[1]);
    fill(g, wool, `M-9.8 -24 C${-11.6 - breath * 0.4} -32 -9 -41 -3.4 -42.4 H3.4 C9 -41 ${11.6 + breath * 0.4} -32 9.8 -24 Z`);
    fill(g, dye(red), "M-7.4 -24 L-5.4 -37 Q0 -35 5.4 -37 L7.4 -24 Z");
    line(g, dye(deep), 1.2, "M-4.8 -36.4 L-3 -42 M4.8 -36.4 L3 -42");
    at(g, 0, -42.8, -0.04, 1, () => {
      head(g, { skin: skins.fair, hair: "fringe", ink: pick("#3a3038", "#4a4250") }, { gaze, laughs, open, brows: -tongue * 0.7 + laughs });
      const [x, y] = [3 * gaze[0], 1.7 * gaze[1]];
      oval(g, "rgba(255,255,255,.85)", 5.6 + x * 0.5, -5.4 + y, 1.9, 1.2, -0.4);
      if (tongue > 0.1) fill(g, pick("#e2737a", "#cc6a72"), `M${x + 0.4} ${y - 3} h2.6 v${1.6 * tongue} q-1.3 1.6 -2.6 0 Z`);
    });
    arm(g, pick("#5a70a6", "#6476aa"), 6, skins.fair, [7, -38.6], [8, -33.6], work[0]);
  };

  /** The rest of the kitchen: a window over the stove, and what one needs for so many dumplings. */
  const kitchen = (g: Pen) => {
    const { x, y, w, h } = WINDOW;
    // The stove with its pot; and on a stool the steamers of bamboo, one on the other.
    fill(g, pale, "M-262 0 V-29 H-190 V0 Z");
    fill(g, near, "M-265 -31 H-187 v3 H-265 Z M-238 0 v-15 q0 -6 12 -6 q12 0 12 6 v15 Z M-246 -31 V-43 q0 -2 2 -2 h34 q2 0 2 2 V-31 Z M-250 -41 h46 v2.6 h-46 Z M-243 -46.4 q16 -6 32 0 Z M-229.6 -52 h5 v3 h-5 Z");
    fill(g, near, "M152 -17 h44 v3 h-44 Z M156 -14 h3 l-2 14 h-3 Z M189 -14 h3 l2 14 h-3 Z");
    fill(g, pale, "M153 -17 V-28 h42 V-17 Z M153 -29.6 V-40 h42 v10.4 Z M155 -41.4 Q174 -51 193 -41.4 Z");
    line(g, near, 1.4, "M152 -18 h44 M152 -28.8 h44 M152 -40.6 h44 M174 -46.6 v-2.6");
    fill(g, pale, `M${x} ${y} h${w} v${h} h${-w} Z`);
    dusk(g, `M${x} ${y} h${w} v${h} h${-w} Z`, [y, y + h]);
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    // The house over the way under its long roof, that has snow on it. They are up late there too.
    at(g, x + 66, y + h, 0, 1, () => {
      fill(g, near, "M-24 0 V-19 H24 V0 Z M-33 -17 C-25 -19 -21 -24 -18 -31 H18 C21 -24 25 -19 33 -17 Z");
      fill(g, snow, "M-20 -28 C-20 -33 -17 -34.6 -14 -34.2 C-6 -35.4 6 -35.4 14 -34.2 C17 -34.6 20 -33 20 -28 C12 -30.6 6 -27 0 -28.6 C-7 -30.4 -13 -26.6 -20 -28 Z");
      fill(g, burns ? window(lamp, 0.5) : pale, "M5 -13.6 h11 v9 h-11 Z");
    });
    g.restore();
    line(g, near, 2.6, `M${x} ${y} h${w} v${h} h${-w} Z M${x + 31} ${y} v${h}`);
    fill(g, near, `M${x - 5} ${y + h} h${w + 10} v3.4 h${-w - 10} Z`);
  };
  const flakes = (g: Pen, beat: number) => {
    const { x, y, w, h } = WINDOW;
    g.save();
    g.beginPath();
    g.rect(x + 1.4, y + 1.4, 28.2, h - 2.8);
    g.rect(x + 32.4, y + 1.4, w - 33.8, h - 2.8);
    g.clip();
    for (let i = 0; i < 22; i++) {
      const falls = ((beat / TAU) * (3 + (i % 3)) + i * i * 0.137) % 1;
      oval(g, snow, x + ((i * 0.382) % 1) * w + 3 * Math.sin(falls * 7 + i), y - 2 + (h + 4) * falls, 1 + 0.25 * (i % 3));
    }
    g.restore();
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => kitchen(g));
        court(g, { end: "open" });
        line(g, pick("#7d7680", "#55505e"), 0.9, `M${LAMP} -121 V-90`);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        behind(g, () => {
          flakes(g, beat);
          smoke(g, 174, -47, t, 30);
        });
        const breath = Math.sin(beat * 15);
        const joy = Math.max(between(t, 54.4, 70, 0.6), between(t, -9, 4.4, 0.6));
        const putBy = (i: number) => (i < HERS ? PUTS[i] : ITS);
        const isThere = (i: number) => t < TAKEN + 0.2 || t >= putBy(i);
        // How far to the right the board is, and the hand that has it.
        const goes = t < (TAKEN + BACK_AGAIN) / 2 ? smooth((t - COMES - 1.2) / (TAKEN - COMES - 1.2)) : 1 - smooth((t - BACK_AGAIN) / (LIES - BACK_AGAIN));
        const helps = between(t, COMES, LIES + 0.2, 1);
        const thins = 1 - smooth((goes - 0.42) / 0.5);
        const load = () => at(g, 118 * goes, 0, 0, 1, () => {
          g.globalAlpha = thins;
          board(g);
          for (let i = 0; i <= HERS; i++) if (isThere(i)) at(g, place(i)[0], place(i)[1] - 2.6, 0, i < HERS ? 0.95 : 1.08, () => (i < HERS ? dumpling(g) : crooked(g)));
          g.globalAlpha = 1;
        });

        /** Who laughs, shakes: she softly, the child with all of itself. */
        const shakes = joy * Math.abs(Math.sin(beat * 50));
        // Her hands press the edge together, then the right one goes and sets the dumpling down.
        const mine = PUTS.reduce<number>((best, when, i) => (Math.abs(when - t) < Math.abs(PUTS[best] - t) ? i : best), 0);
        const sets = between(t, putBy(mine) - 0.9, putBy(mine), 0.8);
        const pinch = Math.sin(beat * 61) * (1 - sets);
        const goal: Place = [place(mine)[0] - GRANDMOTHER, place(mine)[1] - 6];
        const rest: readonly [Place, Place] = [[4.4 + 0.5 * pinch, -36.6], [15.4 - 0.5 * pinch, -36.8 + 0.5 * pinch]];
        const reach = (from: Place, to: Place, k: number): Place => [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k - 4 * Math.sin(k * Math.PI)];
        const isLeftOne = goal[0] < 0;
        // While the board is on its way she knocks the flour off her hands.
        const knocks = between(t, COMES + 1.6, LIES - 0.4, 0.6);
        const works = 1 - Math.max(joy, knocks);
        const beats = 2.2 * knocks * Math.abs(Math.sin(t * 5));
        const hersAt: readonly [Place, Place] = [isLeftOne ? reach(rest[0], goal, sets) : [rest[0][0] - beats, rest[0][1]], isLeftOne ? rest[1] : reach([rest[1][0] + beats, rest[1][1]], goal, sets)];
        const lean = 0.05 + (isLeftOne ? 0 : 0.004 * goal[0]) * sets;

        const brings = between(t, ITS - 1.2, ITS + 0.1, 0.9);
        const presses = Math.sin(beat * 39) * works;
        const cheers = Math.max(between(t, 54.6, 57.4, 0.5));
        const itsHand: readonly [Place, Place] = [
          [4.4 + 0.6 * presses + 9 * cheers, -35 + 8 * brings - 20 * cheers],
          [-4 - 0.6 * presses - 9 * cheers + 6 * brings, -35 + 0.7 * presses + 8 * brings - 20 * cheers],
        ];
        shed(g, LAMP, -64, 31, 0.6);
        at(g, GRANDMOTHER, -0.8 * shakes, lean, 1, () => grandmother(g, hersAt, [0.8 - 0.3 * sets, 0.9 - 0.7 * joy - 0.5 * knocks], Math.max(joy * 0.8, 0.4 * knocks), breath));
        at(g, CHILD, -1.4 - 2.2 * shakes, 0.03 * joy * Math.sin(beat * 25), 1, () => child(g, itsHand, [-0.7 * joy * (1 - knocks) + 0.9 * knocks + 0.1, 1 - 0.8 * joy], joy, works, blinks(t, 14), breath));
        counter(g);
        if (helps > 0) {
          // Whoever stands at the stove: more than a sleeve is not to be seen.
          const palm: Place = [116 + 118 * goes + 70 * (1 - helps), FRONT - 1];
          const sleeve = g.createLinearGradient(palm[0] + 8, 0, palm[0] + 64, 0);
          for (const [share, rest] of [[0, "ff"], [0.4, "ff"], [1, "00"]] as const) sleeve.addColorStop(share, pick("#3f8f8c", "#40807f") + rest);
          g.globalAlpha = thins * smooth(helps * 2);
          fill(g, sleeve, `M${palm[0] + 5} ${palm[1] - 3.8} L${palm[0] + 66} ${palm[1] - 16} V${palm[1] + 2} L${palm[0] + 5} ${palm[1] + 3.4} Z`);
          oval(g, skins.tan.skin, palm[0] + 2, palm[1] - 0.4, 4.2, 3.4);
          g.globalAlpha = 1;
        }
        load();
        if (helps > 0) {
          g.globalAlpha = thins * smooth(helps * 2);
          line(g, skins.tan.skin, 2.4, `M${118 + 118 * goes + 70 * (1 - helps)} ${FRONT - 4} l-4.6 -.6`);
          g.globalAlpha = 1;
        }
        // What is in their hands just now.
        const begun = Math.max(LIES + 0.3, putBy(mine) - 2.8, mine ? PUTS[mine - 1] + 0.9 : 0);
        if (t > begun && t < putBy(mine)) {
          const holdsAt = isLeftOne ? hersAt[0] : hersAt[1];
          const k = sets;
          at(g, GRANDMOTHER + 10 + (holdsAt[0] - 10) * k, -39.4 + (holdsAt[1] + 42.4) * k, 0, 0.94 * smooth((t - begun) / 0.6), () => dumpling(g));
        }
        if (t > LIES + 0.3 && t < ITS) at(g, CHILD + 0.2 + 3 * brings, -38.6 + 10 * brings, 0.1 * presses, 0.94 * smooth((t - LIES - 0.3) / 0.6), () => crooked(g));
        // The lamp over their work.
        fill(g, pick("#5d7f7a", "#4f6f6c"), `M${LAMP - 3} -90 h6 l1.4 3 C${LAMP + 10} -85 ${LAMP + 13} -81 ${LAMP + 13.6} -77 H${LAMP - 13.6} C${LAMP - 13} -81 ${LAMP - 10} -85 ${LAMP - 4.4} -87 Z`);
        fill(g, glass("#e9e4da", "#ffe7b4"), `M${LAMP - 5} -77 a5 3.6 0 0 0 10 0 Z`);
        line(g, glass("#f4efe6", "#ffdf9f"), 1.4, `M${LAMP - 13} -77 H${LAMP + 13}`);
      },
    },
  };
};
