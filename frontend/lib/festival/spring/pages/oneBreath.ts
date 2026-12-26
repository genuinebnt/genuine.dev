import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { skins } from "../../skins";
import { blinks, eyes } from "../../small";
import { PICTURE_LOOP } from "../../stage";
import { inJapan, type FarTree } from "./japan";
import { mossGarden } from "./mossGarden";

/** Where the child stands, and the middle of the dandelion clock in front of its mouth. */
const CHILD = 66;
const [GLOBE_X, GLOBE_Y] = [36, -39];
/** One breath takes this long: in, out, a look at the side that is bare now, and then the next clock is taken from the grass. */
const BREATH = 10;
/** How long each half of its arm is: for a new one it has to bend down. */
const ARM = 10.6;
/** Seconds of a breath at which the hand goes down with the old one, when that lies in the grass and the hand has a new one, and when it comes up again. */
const [DOWN, CHANGES, UP] = [5.4, 6.6, 6.9];
/** The side of the clock that is blown bare, as an angle from one end to the other. */
const [BARE_FROM, BARE_TO] = [2.1, 4.4];
/** Clocks that still stand in the grass: where, how high and how large. */
const STANDING = [[22, 12, 0.6], [44, 9, 0.5], [86, 11, 0.56]] as const;
/** As long as this a seed is on its way: longer than a breath, so that there are always some in the sky. */
const FLIES = 13;
const FROM = 3.3;
/** The cherry trees of the school yard, the middle of the school and of the swings, and the post of the gate. */
const TREES: readonly FarTree[] = [[-126, 0.86], [196, 0.94]];
const [SCHOOL, SWINGS, GATE] = [-222, -74, 128];

/** TIL: the first day of school is over, and there is still time for one thing at the gate. One breath, and off they go; and then the next one. */
export const oneBreath: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { garden, pick, leaf, warm, blossom, stone, stoneDark } = mossGarden(look);
  const { burns, shed, glass } = lamplight(look, warm);
  const far = farAway(look, { day: [122, 124, 142], night: [168, 172, 200] });
  const { pale, near, window, behind } = far;
  const { trunks, crowns } = inJapan(look, far);
  const { fair, eye } = skins(look);
  const stalk = tone(light ? 0.78 : 0.62, leaf);
  const down = pick("#94a39e", "#e4e6e6");
  const seed = pick("#8a6f50", "#b0946e");
  const yellow = pick("#f3c744", "#d9b045");
  const [coat, coatDark, collar] = [pick("#6f9cc4", "#5a82a8"), pick("#5986b0", "#476c90"), pick("#fbf3e4", "#d9d2c6")];
  const [hair, hairDark] = [pick("#4a3a3c", "#564648"), pick("#3a2c30", "#46383c")];
  const [cap, capDark] = [pick("#f6cf4e", "#d8b54c"), pick("#dcae2e", "#b8963c")];
  const [satchel, satchelDark] = [pick("#d8574c", "#b84a44"), pick("#b8443a", "#99403b")];
  const shoes = pick("#fbf7f0", "#d6d2ca");

  /** The school with its clock, and the bars from which the swings hang. */
  const yard = (g: Pen) => {
    trunks(g, TREES);
    fill(g, pale, `M${SCHOOL - 62} 0 V-46 H${SCHOOL - 13} V-64 H${SCHOOL + 13} V-46 H${SCHOOL + 62} V0 Z`);
    fill(g, near, `M${SCHOOL - 65} -48.4 h52 v3 h-52 Z M${SCHOOL + 13} -48.4 h52 v3 h-52 Z M${SCHOOL - 16} -66.6 h32 v3 h-32 Z M${SCHOOL - 7} 0 v-15 h14 v15 Z`);
    const panes = (rows: readonly number[], xs: readonly number[]) => rows.flatMap((y) => xs.map((x) => `M${SCHOOL + x} ${y} h9 v7.4 h-9 Z`)).join(" ");
    fill(g, near, panes([-40, -26, -12.4], [-57, -44, -31, 22, 35, 48]));
    if (burns) fill(g, window(warm), panes([-26], [22, 35]));
    oval(g, near, SCHOOL, -53, 7);
    line(g, pale, 1.2, `M${SCHOOL} -53 v-5 M${SCHOOL} -53 l3.4 2`);
    line(g, near, 2.4, `M${SWINGS - 27} 0 L${SWINGS - 21} -44 L${SWINGS - 15} 0 M${SWINGS + 15} 0 L${SWINGS + 21} -44 L${SWINGS + 27} 0 M${SWINGS - 23} -44 H${SWINGS + 23}`);
  };
  /** Two swings. One is still going, for somebody has only just jumped off. */
  const swings = (g: Pen, beat: number) => {
    for (const [x, much] of [[-9, 0.3], [9, 0.05]] as const) at(g, SWINGS + x, -44, much * Math.sin(beat * 20), 1, () => {
      line(g, near, 1, "M-4 0 V33 M4 0 V33");
      line(g, near, 2.4, "M-5 33 H5");
    });
  };
  /** The post of the school gate with its lamp, and the gate pushed open. */
  const gate = (g: Pen) => at(g, GATE, 0, 0, 1, () => {
    line(g, pick("#7f8fa6", "#5d6b80"), 1.6, "M9 -2 V-31 M18 -2 V-31 M27 -2 V-31 M36 -2 V-31 M45 -2 V-31 M54 -2 V-31");
    line(g, pick("#7f8fa6", "#5d6b80"), 2.6, "M8 -5 H58 V-31 H8 M58 -2 V-31");
    fill(g, stone, "M-9 1 V-46 H9 V1 Z");
    fill(g, stoneDark, "M4 1 V-46 H9 V1 Z M-11.4 -50 H11.4 V-45.4 H-11.4 Z");
    // The badge of the school is a cherry blossom.
    oval(g, pick("#fdf6e6", "#cdc3b2"), -2.4, -31, 5.4);
    blossom(g, -2.4, -31, 4.6);
    fill(g, pick("#5d6b70", "#46525c"), "M-5 -50 V-52.6 H5 V-50 Z M-7.4 -63.6 L-3 -68.6 H3 L7.4 -63.6 Z");
    fill(g, glass("#f4efe2", "#ffe0a4"), "M-4.4 -52.6 L-5.8 -63.6 H5.8 L4.4 -52.6 Z");
    line(g, pick("#5d6b70", "#46525c"), 1, "M-4.4 -52.6 L-5.8 -63.6 M4.4 -52.6 L5.8 -63.6 M0 -52.6 V-63.6");
  });

  /** One seed: its foot at 0, 0, and its little parachute above it. */
  const parachute = (g: Pen) => {
    line(g, down, 0.5, "M0 0V-6.4M0 -6.4L-3.8 -9.4M0 -6.4L-2 -10.6M0 -6.4V-11M0 -6.4L2 -10.6M0 -6.4L3.8 -9.4");
    line(g, seed, 1, "M0 1.6V-.6");
  };
  const flower = (g: Pen, x: number, h: number) => {
    line(g, stalk, 1, `M${x} 1Q${x - 1} ${-h / 2} ${x + 1} ${-h}`);
    for (let i = 0; i < 9; i++) oval(g, i % 2 ? yellow : pick("#f7d873", "#e6c264"), x + 1 + Math.cos((i / 9) * TAU) * 2.4, -h + Math.sin((i / 9) * TAU) * 1.5, 2, 1.2, (i / 9) * TAU);
  };
  /** `takes` is how far its hand has gone down to the grass. */
  const handAt = (takes: number) => [-15 + 6 * takes, -21.6 + 15 * takes] as const;
  /** From the side, in its yellow cap and with a satchel as large as its back. `full` is how much air it has, `blows` how hard it blows, both from 0 to 1. */
  const child = (g: Pen, full: number, blows: number, takes: number, open: number) => {
    line(g, pick("#7c7f95", "#696c84"), 5, "M-4.4 -12V-4M5 -12V-4");
    fill(g, shoes, "M-10.4 .6Q-10.4 -3.4 -7 -4V-5.6H-1.8V.6ZM-.6 .6Q-.6 -3.4 2.4 -4V-5.6H7.6V.6Z");
    fill(g, satchel, "M4 -30.6 H13.4 Q17.4 -30.6 17.4 -26 V-14.4 Q17.4 -11 14 -11 H4 Z");
    fill(g, satchelDark, "M8 -30.6 H13.4 Q17.4 -30.6 17.4 -26 V-19 H8 Z");
    line(g, cap, 1.4, "M12.8 -20 v3.6");
    fill(g, coat, `M-10 -10C-10 -18 ${-8.4 - full} -24 -5.6 -29H5.6C9 -24 10.4 -18 11 -10Q0 -7.4 -10 -10Z`);
    line(g, satchelDark, 2.2, "M5.4 -28.6Q-1.4 -27 -1 -19Q0 -14.6 7 -13");
    at(g, -0.6 - 2 * blows, -38.6 + 0.8 * blows - full * 0.6, -0.1 * blows + 0.09 * full - 0.24 * takes, 1, () => {
      fill(g, hairDark, "M-6 -8C2 -14 12.6 -9 12.4 1C12.4 6 11.4 9 9 10.4L-1 8Z");
      oval(g, fair.skin, -0.6, 0, 9.8, 9.8);
      oval(g, fair.skin, -6.6 - full, 4.4, 4 + 1.6 * full, 3.6 + 1.6 * full);
      oval(g, fair.blush, -5.4 - full * 0.6, 4, 2.4 + 1.5 * full, 1.8 + 1.4 * full);
      oval(g, fair.skin, -10.2, 0.6, 1.7, 1.4);
      oval(g, fair.skin, -9.8 - 0.8 * blows, 4.4, 2, 2.2);
      oval(g, pick("#b9564e", "#a34c48"), -10.8 - 0.8 * blows - full * 1.2, 4.4, 0.8 + 0.3 * blows, 1.2 - 0.3 * full);
      eyes(g, [[-7, -1.4], [0.4, -1.4]], 1.35, blows > 0.5 ? 0 : open, eye);
      fill(g, hair, "M-10 -3.4C-10.6 -13 3 -15.6 9 -9.4C13.4 -5 13.6 3 11 9.8Q6 9.6 4.6 5.4Q6 0 3 -4.4Q-3 -3.4 -6 -6.4Q-7.6 -3.6 -10 -3.4Z");
      fill(g, cap, "M-9.6 -5.6 C-10.6 -18.4 12 -19 12 -4.6 Q2 -8.4 -9.6 -5.6 Z");
      fill(g, capDark, "M-14.4 -4.6 C-10 -8.6 8 -9.6 14.4 -3.4 C8 -5.4 -6 -5.6 -14.4 -4.6 Z");
    });
    fill(g, collar, "M-6 -29.4Q0 -26.6 6 -29.4L4.6 -26Q-1 -24 -5.4 -26Z");
    const [x, y] = handAt(takes);
    line(g, coatDark, 5, `M2.4 -24.6L${elbow([2.4, -24.6], [x, y], ARM, [0.2, 1])}L${x + 1.6 * (1 - takes)} ${y - 1.6 * takes}`);
    oval(g, fair.skin, x, y, 2.5, 2.3);
  };

  const q = seeded(12);
  const seeds = [...Array.from({ length: 11 }, (_, i) => ({ turn: (i / 11) * TAU + 0.2, out: 0.6 })), ...Array.from({ length: 27 }, (_, i) => ({ turn: (i / 27) * TAU + (q() - 0.5) * 0.12, out: 0.94 + q() * 0.12 }))];
  const stays = seeds.filter(({ turn }) => turn < BARE_FROM || turn > BARE_TO);
  /** Those that leave with every breath: when each lets go, and how fast and how high it goes. The ones before the mouth are the last. */
  const leaves = seeds.filter((each) => !stays.includes(each)).map(({ turn, out }) => ({ turn, out, lets: 1.95 + 0.7 * (1 - Math.abs(turn - 3.25)) + 0.8 * q(), fast: 16 + 9 * q(), high: 12 + 30 * q() }));
  const clock = (g: Pen, p: number) => {
    const isNew = p > CHANGES;
    for (const { turn, out } of [...stays, ...leaves.filter(({ lets }) => isNew || p < lets)]) at(g, Math.cos(turn) * 1.6, Math.sin(turn) * 1.6, turn + Math.PI / 2, out, () => parachute(g));
    oval(g, seed, 0, 0, 2.4);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => yard(g));
        garden(g);
        gate(g);
        for (const [x, h] of [[-30, 9], [-4, 12], [4, 8], [98, 10], [-112, 7]] as const) flower(g, x, h);
      },
      moves: (g, seconds) => {
        const t = (seconds + FROM) % PICTURE_LOOP;
        const p = t % BREATH;
        const beat = (t / 60) * TAU;
        behind(g, () => {
          crowns(g, beat, TREES);
          swings(g, beat);
        });
        shed(g, GATE, -58, 44, 0.5 + 0.02 * Math.sin(beat * 15));
        const full = smooth(p / 1.5) * (1 - smooth((p - 1.9) / 1.9));
        const blows = smooth((p - 1.7) / 0.3) * (1 - smooth((p - 3.7) / 0.5));
        const takes = smooth((p - DOWN) / 1.1) * (1 - smooth((p - UP) / 1.2));
        const sways = Math.sin(beat * 12) * 0.02 - 0.12 * blows;
        leaves.forEach(({ turn, out, lets, fast, high }, i) => {
          for (const age of [p - lets, p - lets + BREATH]) if (age > 0 && age < FLIES) {
            const x = GLOBE_X + Math.cos(turn) * 2 - fast * age - 15 * (1 - Math.exp(-age * 1.6)) - 3 * Math.sin(age * 0.9 + i);
            const y = GLOBE_Y + Math.sin(turn) * 2 - high * (1 - Math.exp(-age / 4)) + 2.4 * Math.sin(age * 1.1 + i * 2);
            const upright = smooth(age / 1.4);
            const lies = turn + Math.PI / 2 - TAU;
            g.globalAlpha = 1 - smooth((age - FLIES + 3) / 3);
            at(g, x, y, lies * (1 - upright) + upright * (-0.16 + 0.2 * Math.sin(age * 1.3 + i)), out + (0.94 - out) * upright, () => parachute(g));
            g.globalAlpha = 1;
          }
        });
        const lean = 0.03 * full - 0.05 * blows - 0.3 * takes;
        // The old one goes down into the grass, and a new one comes up from there.
        g.save();
        g.beginPath();
        g.rect(-60, -140, 240, 139.4);
        g.clip();
        const [hx, hy] = handAt(takes);
        const [px, py] = [hx - 1, hy + 2.6];
        at(g, CHILD + px * Math.cos(lean) - py * Math.sin(lean), px * Math.sin(lean) + py * Math.cos(lean), sways - 2 * takes, 1, () => {
          line(g, stalk, 1.3, `M1.4 4Q-3 -8 ${GLOBE_X - 50} ${GLOBE_Y + 19}`);
          at(g, GLOBE_X - 50, GLOBE_Y + 19, 0, 1, () => clock(g, p));
        });
        g.restore();
        STANDING.forEach(([x, h, size], i) => at(g, x, 0, 0.03 * Math.sin(beat * 11 + i), 1, () => {
          line(g, stalk, 1, `M0 1Q-1 ${-h / 2} 0 ${-h}`);
          at(g, 0, -h, 0, size, () => clock(g, BREATH));
        }));
        at(g, CHILD, 0, lean, 1, () => child(g, full, blows, takes, blinks(t, 7.6)));
      },
    },
  };
};
