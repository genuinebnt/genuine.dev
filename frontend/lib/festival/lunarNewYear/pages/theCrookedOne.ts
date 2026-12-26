import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { elbow, jointOf } from "../../joints";
import { mix, people, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { quietCourt } from "./quietCourt";

const [GRANDMOTHER, CHILD, LAMP] = [60, 108, 85];
/** The counter: its two ends, its front edge and the edge behind. */
const [FROM, TO, FRONT, BACK] = [28, 130, -23, -31];
/** Seven are hers, and these are the seconds she lays them down at; two follow each other quickly, so that never four lie there for long. For the eighth the child takes the whole minute. */
const HERS = 7;
const PUTS = [12.8, 18.2, 23.6, 28.4, 30.5, 36.6, 42.4] as const;
const ITS = 53;
/** When all eight are there, the mother comes in from the stove with an empty steamer, grandmother tips up the board, and they all jump in. */
const [COMES, WAITS, TIPS, SLIDE, LEAVES, GONE] = [1.8, 4.7, 4.4, 2.3, 7.9, 10.9];
/** From then on the two fold again. */
const AGAIN = 11;
/** Where she waits, and the edge of her steamer. */
const [MOTHER, STEAMER, RIM] = [160, 148, FRONT - 4.6];
/** So far away she is out of the picture. */
const AWAY = 94;
/** The board turns on its right end, and this is how steep it gets. */
const [PIVOT, STEEP] = [116, 0.235];
/** Half an arm of each of them: grandmother is 66 high, the child, who stands on a stool, 52, the mother 71. */
const HALF = { grandmother: 14.4, child: 11.2, mother: 15.4 } as const;
/** Where each lies in the steamer. The crooked one jumps first, lies on the bottom, and in front of all the others, which come to lie round it and on top. */
const NEST = [[0.6, -5.6], [-7, -3.6], [6, -4], [-2.4, -3.2], [-10.8, -0.6], [10, -0.8], [-5.2, -0.4], [2.6, -0.4]] as const;
/** On the board they slide faster and faster; at its end each one hops, `HOP` seconds long. */
const HOP = 0.5;
const hopsAt = (i: number) => TIPS + 0.5 + SLIDE * ((PIVOT + 3 - place(i)[0]) / 90) ** 0.6;
const place = (i: number): Place => (i < HERS ? [39 + i * 9.4, FRONT - 3.4] : [111, FRONT - 3.4]);
/** A place as somebody sees it who leans by `lean`. */
const turned = ([x, y]: Place, lean: number): Place => [x * Math.cos(lean) - y * Math.sin(lean), x * Math.sin(lean) + y * Math.cos(lean)];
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
    const [plum, plumDark, plumLight] = [pick("#8d4766", "#8a4a68"), pick("#74384f", "#6d3a52"), pick("#a86080", "#9f5e7b")];
    fill(g, plum, `M-12 -24 C${-14 - breath * 0.4} -36 -12 -46 -5 -48.6 Q0 -50 5 -48.6 C12 -46 ${14 + breath * 0.4} -36 12 -24 Z`);
    fill(g, pick("#fbf3e4", "#d6cbbb"), "M-6 -24 L-5 -40 H7 L8.6 -24 Z");
    line(g, pick("#fbf3e4", "#d6cbbb"), 1.4, "M-4.6 -39.6 L-3 -48 M6.6 -39.6 L4.4 -48.4");
    at(g, 1, -49.6, 0.05 - 0.07 * laughs, 1, () => {
      head(g, { skin: skins.warm, hair: "bun", ink: pick("#c3c4ce", "#aeb1bf") }, { gaze, laughs, isMerry: true });
      line(g, pick("#5f9a86", "#5b8d7d"), 1.7, "M-8.6 -21.6 L-1 -17.8");
    });
    // Both arms are before her, each with a darker edge, so that one can follow them from the shoulder on.
    for (const [shoulder, hand, bends] of [[[9, -43.4], work[1], [1, 0.3]], [[-6.4, -43], work[0], [-0.6, 1]]] as const) {
      const joint = elbow(shoulder, hand, HALF.grandmother, bends);
      arm(g, plumDark, 7.8, skins.warm, shoulder, joint, hand);
      arm(g, plumLight, 6.4, skins.warm, shoulder, joint, hand);
    }
  };
  /** The child, on a stool that one does not see, and what `flour` there is in its face. */
  const child = (g: Pen, work: readonly [Place, Place], gaze: Place, laughs: number, tongue: number, open: number, breath: number) => {
    const [wool, woolDark] = [pick("#4b5f92", "#566798"), pick("#38497a", "#42527e")];
    fill(g, wool, `M-9.8 -24 C${-11.6 - breath * 0.4} -32 -9 -41 -3.4 -42.4 H3.4 C9 -41 ${11.6 + breath * 0.4} -32 9.8 -24 Z`);
    fill(g, dye(red), "M-7.4 -24 L-5.4 -37 Q0 -35 5.4 -37 L7.4 -24 Z");
    line(g, dye(deep), 1.2, "M-4.8 -36.4 L-3 -42 M4.8 -36.4 L3 -42");
    at(g, 0, -42.8, -0.04, 1, () => {
      head(g, { skin: skins.fair, hair: "fringe", ink: pick("#3a3038", "#4a4250") }, { gaze, laughs, open, brows: -tongue * 0.7 + laughs });
      const [x, y] = [3 * gaze[0], 1.7 * gaze[1]];
      oval(g, "rgba(255,255,255,.85)", 5.6 + x * 0.5, -5.4 + y, 1.9, 1.2, -0.4);
      if (tongue > 0.1) fill(g, pick("#e2737a", "#cc6a72"), `M${x + 0.4} ${y - 3} h2.6 v${1.6 * tongue} q-1.3 1.6 -2.6 0 Z`);
    });
    for (const [shoulder, hand, side] of [[[-7, -38.6], work[1], -1], [[7, -38.6], work[0], 1]] as const) {
      const joint = elbow(shoulder, hand, HALF.child, [side, 0.8]);
      arm(g, woolDark, 6.8, skins.fair, shoulder, joint, hand);
      arm(g, pick("#5f76ae", "#687ab0"), 5.4, skins.fair, shoulder, joint, hand);
    }
  };

  const [jumper, jumperDark] = [pick("#3f8f8c", "#40807f"), pick("#2f7371", "#336968")];
  /** The mother, 71 high. `way` is the way her feet have made, `lifts` how high they come off the floor, from 0 when she stands to 1, and `turns` goes from -1, to the left, to 1. */
  const mother = (g: Pen, way: number, lifts: number, turns: number, gaze: Place, laughs: number) => {
    const [trousers, shade] = [pick("#5a6280", "#5b6484"), pick("#474e69", "#4a5270")];
    for (const [ink, phase] of [[shade, Math.PI], [trousers, 0]] as const) {
      const swing = way + phase;
      const foot: Place = [turns * 6.4 * Math.sin(swing) + (phase ? 3.4 : -3.4), -1.6 - 3.4 * lifts * Math.max(0, Math.cos(swing))];
      const hip: Place = [phase ? 3 : -3, -27];
      const knee = mix(jointOf(hip, foot, 12.8, 12.8, 1), jointOf(hip, foot, 12.8, 12.8, -1), (1 + turns) / 2);
      line(g, ink, 6, `M${hip.join(" ")} L${knee.join(" ")} L${foot[0]} ${foot[1] - 2.4}`);
      // Seen from the front while she turns.
      oval(g, pick("#c8574a", "#b04e46"), foot[0], foot[1] + 0.1, 3, 1.8);
      fill(g, pick("#c8574a", "#b04e46"), `M${foot[0] - 3.2 * turns} ${foot[1] + 1.8} v-3 h${5.8 * turns} q${3 * turns} .6 ${3.2 * turns} 3 Z`);
    }
    fill(g, jumper, "M-10.6 -24 C-12.4 -34 -10.6 -47 -4 -50 H4 C10.6 -47 12.4 -34 10.6 -24 Q0 -21.6 -10.6 -24 Z");
    line(g, jumperDark, 1.2, "M-10.4 -26 Q0 -23.6 10.4 -26");
    at(g, 0, -50.6, 0, 1.06, () => head(g, { skin: skins.tan, hair: "tail", ink: pick("#4a3430", "#5a4642"), hangs: 1 }, { gaze, laughs, brows: laughs * 0.5 }));
  };
  /** A steamer of bamboo, seen from the side: what lies in it lies between its two halves. */
  const steamer = (g: Pen, isFront: boolean) => {
    const [bamboo, band] = [pick("#dbae78", "#b98f6b"), pick("#a9744a", "#836253")];
    if (!isFront) return oval(g, band, 0, 0, 16, 2.6);
    fill(g, bamboo, "M-16 0 Q0 3.4 16 0 V7.4 Q0 11 -16 7.4 Z");
    line(g, band, 1.2, "M-16 .4 Q0 3.8 16 .4 M-16 6.8 Q0 10.4 16 6.8 M-9 2.2 v6 M9 2.2 v6");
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
        const tips = STEEP * momentOf(t, [TIPS], 2.7, 0.7);
        const atBoard = (draw: () => void) => at(g, PIVOT, FRONT - 1, tips, 1, () => at(g, -PIVOT, 1 - FRONT, 0, 1, draw));
        /** She walks in, waits until all are in, and goes back to the stove. */
        const walks = AWAY * (1 - smooth((t - COMES) / (WAITS - COMES)) + smooth((t - LEAVES) / (GONE - LEAVES)));
        const mothers = MOTHER + walks;
        const isIn = t > COMES && t < GONE;
        const steps = -walks * 0.15;
        /** With her legs apart she is a little less tall; when she stands they are straight. */
        const bobs = -0.9 * Math.sin(steps) ** 2;
        const basket: Place = [STEAMER + walks, RIM - bobs];
        const one = (i: number) => (i < HERS ? dumpling(g) : crooked(g));
        const size = (i: number) => (i < HERS ? 0.95 : 1.08);

        /** Who laughs, shakes: she softly, the child with all of itself. */
        const shakes = joy * Math.abs(Math.sin(beat * 50));
        // Her hands press the edge together, then the one that is nearer to the place goes and sets the dumpling down.
        const mine = PUTS.reduce<number>((best, when, i) => (Math.abs(when - t) < Math.abs(PUTS[best] - t) ? i : best), 0);
        const sets = between(t, putBy(mine) - 0.9, putBy(mine), 0.8);
        const pinch = Math.sin(beat * 61) * (1 - sets);
        // What lies right before her the left hand sets down too, else the right arm would have to fold up.
        const isLeftOne = place(mine)[0] < GRANDMOTHER + 9;
        const lean = 0.05 + (isLeftOne ? 0 : 0.004 * (place(mine)[0] - GRANDMOTHER)) * sets;
        /** From her own point of view, as she leans: where the next dumpling goes, and the end of the board that she lifts. */
        const goal = turned([place(mine)[0] - GRANDMOTHER, place(mine)[1] - 6], -lean);
        const end = turned([PIVOT - GRANDMOTHER - 77 * Math.cos(tips), FRONT + 0.6 - 77 * Math.sin(tips)], -lean);
        const rest: readonly [Place, Place] = [[-1.4 + 0.5 * pinch, -36.2], [6.4 - 0.5 * pinch, -36.4 + 0.5 * pinch]];
        const reach = (from: Place, to: Place, k: number): Place => [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k - 4 * Math.sin(k * Math.PI)];
        const lifts = momentOf(t, [TIPS - 0.6], 4, 0.6);
        // When the board is empty she knocks the flour off her hands.
        const knocks = between(t, LEAVES + 1.6, AGAIN - 0.4, 0.6);
        const works = 1 - Math.max(joy, knocks, smooth((t - COMES) / 0.6) * (1 - smooth((t - AGAIN) / 0.4)));
        const beats = 2.2 * knocks * Math.abs(Math.sin(t * 5));
        const nearOne = mix([rest[0][0] - beats, rest[0][1]], end, lifts);
        const hersAt: readonly [Place, Place] = [isLeftOne && t > AGAIN ? reach(rest[0], goal, sets) : nearOne, isLeftOne ? rest[1] : reach([rest[1][0] + beats, rest[1][1]], goal, sets)];

        const watches = momentOf(t, [COMES + 1.6], 6.4, 0.7);
        const brings = between(t, ITS - 1.2, ITS + 0.1, 0.9);
        const presses = Math.sin(beat * 39) * works;
        const cheers = Math.max(between(t, 54.6, 57.4, 0.5));
        const itsHand: readonly [Place, Place] = [
          [4.4 + 0.6 * presses + 9 * cheers, -35 + 8 * brings - 20 * cheers],
          [-4 - 0.6 * presses - 9 * cheers + 6 * brings, -35 + 0.7 * presses + 8 * brings - 20 * cheers],
        ];
        shed(g, LAMP, -64, 31, 0.6);
        at(g, CHILD, -1.4 - 2.2 * shakes, 0.03 * joy * Math.sin(beat * 25), 1, () => child(g, itsHand, [-0.7 * joy * (1 - watches) + 0.8 * watches + 0.1, 1 - 0.8 * Math.max(joy, watches)], Math.max(joy, 0.5 * watches), works, blinks(t, 14), breath));
        // Her arm reaches past the child, so she is drawn after it.
        at(g, GRANDMOTHER, -0.8 * shakes, lean, 1, () => grandmother(g, hersAt, [0.8 - 0.3 * sets, 0.9 - 0.7 * joy - 0.5 * knocks], Math.max(joy * 0.8, 0.4 * knocks), breath));
        /** What the mother looks at: first the two of them, then what jumps into her steamer. */
        const sees: Place = [-0.9 + 1.7 * smooth((t - LEAVES) / 0.5), 0.2 + 0.6 * momentOf(t, [TIPS + 0.6], 2.4, 0.4)];
        if (isIn) {
          at(g, mothers, -bobs, 0, 1, () => mother(g, steps, smooth(walks / 6), -1 + 2 * smooth((t - LEAVES) / 0.5), sees, 0.7 * momentOf(t, [TIPS + 0.9], 2.6, 0.4)));
          at(g, mothers, -bobs, 0, 1, () => arm(g, jumperDark, 6, skins.tan, [-7, -45], elbow([-7, -45], [STEAMER - 9 - MOTHER, RIM + 8], HALF.mother, [-1, 0.4]), [STEAMER - 9 - MOTHER, RIM + 8]));
          at(g, ...basket, 0, 1, () => steamer(g, false));
        }
        counter(g);
        atBoard(() => {
          board(g);
          for (let i = 0; i <= HERS; i++) {
            const slides = Math.max(0, (t - TIPS - 0.5) / SLIDE) ** (1 / 0.6) * 90;
            if (t < hopsAt(i) || t >= putBy(i)) at(g, place(i)[0] + (t < hopsAt(i) ? slides : 0), place(i)[1] - 2.6, 0, size(i), () => one(i));
          }
        });
        if (isIn) {
          for (let i = 0; i <= HERS; i++) {
            const k = Math.min(1, (t - hopsAt(i)) / HOP);
            if (k < 0) continue;
            const [x, y] = mix([PIVOT + 3, place(i)[1] - 2.6], [basket[0] + NEST[i][0], basket[1] + NEST[i][1]], k);
            at(g, x, y - 34 * k * (1 - k), 0.5 * Math.sin(k * Math.PI), size(i), () => one(i));
          }
          at(g, ...basket, 0, 1, () => steamer(g, true));
          at(g, mothers, -bobs, 0, 1, () => {
            const [shoulder, hand]: [Place, Place] = [[7.4, -45], [STEAMER + 11 - MOTHER, RIM + 8]];
            for (const [ink, wide] of [[jumperDark, 7.8], [pick("#4da09c", "#4a8d8b"), 6.4]] as const) arm(g, ink, wide, skins.tan, shoulder, elbow(shoulder, hand, HALF.mother, [1, 0.4]), hand);
          });
        }
        // What is in their hands just now.
        const begun = Math.max(AGAIN + 0.3, putBy(mine) - 2.8, mine ? PUTS[mine - 1] + 0.9 : 0);
        if (t > begun && t < putBy(mine)) {
          const holdsAt = turned(isLeftOne ? hersAt[0] : hersAt[1], lean);
          const k = sets;
          at(g, GRANDMOTHER + 4.4 + (holdsAt[0] - 4.4) * k, -39.4 + (holdsAt[1] + 42.4) * k, 0, 0.94 * smooth((t - begun) / 0.6), () => dumpling(g));
        }
        if (t > AGAIN + 0.3 && t < ITS) at(g, CHILD + 0.2 + 3 * brings, -38.6 + 10 * brings, 0.1 * presses, 0.94 * smooth((t - AGAIN - 0.3) / 0.6), () => crooked(g));
        // The lamp over their work.
        fill(g, pick("#5d7f7a", "#4f6f6c"), `M${LAMP - 3} -90 h6 l1.4 3 C${LAMP + 10} -85 ${LAMP + 13} -81 ${LAMP + 13.6} -77 H${LAMP - 13.6} C${LAMP - 13} -81 ${LAMP - 10} -85 ${LAMP - 4.4} -87 Z`);
        fill(g, glass("#e9e4da", "#ffe7b4"), `M${LAMP - 5} -77 a5 3.6 0 0 0 10 0 Z`);
        line(g, glass("#f4efe6", "#ffdf9f"), 1.4, `M${LAMP - 13} -77 H${LAMP + 13}`);
      },
    },
  };
};
