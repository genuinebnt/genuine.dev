import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, smooth, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks } from "../../small";
import { inJapan } from "./japan";
import { mossGarden } from "./mossGarden";

/** The window from side to side, its top and its sill, and where the paper of its second half begins; the pot on it, and the earth in the pot. */
const WINDOW = { left: 6, right: 130, top: -92, sill: -22, paper: 95 } as const;
const [POT, EARTH] = [68, -48];
/** So far to the right it all stands: the page of the large card begins at 0, and the left end of the window belongs on it. */
const ASIDE = 25;
/** Where the plant comes out of the earth, where the shell comes to stand, and where the snail sits, all counted from the middle of the pot. */
const [PLANT, STANDS, SNAIL]: readonly Place[] = [[-16.6, 0], [-4, -12], [14, -2]];
/** The snail is larger than snails are, for all this happens for it. */
const SNAIL_SIZE = 1.3;
/** The minute: the hat comes off, the rain stops, the leaves close for the night, the hat is on its way back, is on again, and it rains again. */
const [OFF, STOPS, CLOSES, LIFTS, BACK, RAINS] = [11.6, 22, 45.6, 47.2, 49.2, 53];
/** A page opens where somebody is just having a drink: so far the minute has gone then. */
const BEGINS = 26.4;
/** Seconds at which a drop comes down from the frame and into the shell, and those at which somebody drinks what is in it. */
const [DROPS, DRINKS] = [[13.8, 15.5, 17.2, 18.9, 20.6, 22.3], [25, 32, 39]] as const;
/** The shelves are drawn from the right to the left: their x is counted from here. */
const MIRROR = -300;
const between = (t: number, from: number, to: number, slow = 0.5) => smooth((t - from) / slow) * (1 - smooth((t - to) / slow));

/** One series: something green has come up in the pot, and it still has the shell of its seed on, like a hat. It grows, the hat falls off and stands there like a cup, the rain drips into it, and somebody on the rim has a drink. In the evening the hat goes back on. */
export const hatOfShell: MakeOwnPage = (look) => {
  const { pick, warm, blossom } = mossGarden(look);
  const { shed, glass } = lamplight(look, warm);
  const far = farAway(look, { day: [132, 118, 102], night: [186, 172, 156] });
  const { pale, near, hint, dusk, behind, smoke } = far;
  const { shoji, mats, wood, woodDark } = inJapan(look, far);
  const dark = pick("#33282c", "#211a20");
  const [clay, clayDark] = [pick("#cd7f58", "#b06f50"), pick("#b0663f", "#92583e")];
  const [green, greenDark] = [pick("#92c755", "#83b152"), pick("#6fa23f", "#648c42")];

  /** The rest of the room: two shelves, one higher than the other, with a very old and very small pine on the upper one, and what one needs for tea on the lower. */
  const shelf = (g: Pen) => at(g, MIRROR, 0, 0, 1, () => {
    g.scale(-1, 1);
    fill(g, near, "M-222 -36 H-146 v3 H-222 Z M-152 -52 H-78 v3 H-152 Z M-152 -52 h3 v19 h-3 Z M-216 -33 h3 v5 h-3 Z M-87 -49 h3 v5 h-3 Z");
    // The pine leans over the edge of its bowl.
    fill(g, near, "M-133 -52 L-136 -60 H-104 L-107 -52 Z");
    line(g, near, 3, "M-122 -60 C-128 -66 -112 -70 -116 -77 M-119 -68 C-110 -70 -104 -69 -98 -66");
    for (const [x, y, rx, ry] of [[-119, -80, 13, 5], [-107, -74, 9, 3.6], [-94, -66, 10, 4], [-129, -73, 8, 3.4]] as const) oval(g, hint([112, 142, 104], 0.3), x, y, rx, ry);
    // A kettle, a pile of bowls, a box.
    fill(g, near, "M-215 -36 C-220 -48 -212 -53 -205 -53 C-198 -53 -190 -48 -195 -36 Z M-196 -44 L-187 -50 L-186 -47 L-195 -39 Z");
    line(g, near, 1.6, "M-213 -50 C-212 -64 -198 -64 -197 -50");
    fill(g, pale, "M-181 -36 L-184 -42 H-166 L-169 -36 Z M-181 -42 L-184 -48 H-166 L-169 -42 Z M-181 -48 L-184 -54 H-166 L-169 -48 Z M-161 -36 V-47 H-154 V-36 Z");
    line(g, near, 1, "M-184 -42 H-166 M-184 -48 H-166 M-184 -54 H-166");
  });

  /** What one sees, for the window is pushed open: a hedge, and a cherry tree in flower. */
  const outside = (g: Pen, clears: number, beat: number, rains: number) => {
    const { left, right, top, sill } = WINDOW;
    g.save();
    g.beginPath();
    g.rect(left, top, right - left, sill - top);
    g.clip();
    fill(g, pick("#dfe7ec", "#1d2833"), `M${left} ${top} H${right} V${sill} H${left} Z`);
    // After the rain it is brighter out there.
    g.globalAlpha = clears;
    fill(g, pick("#edf5ee", "#223038"), `M${left} ${top} H${right} V${sill} H${left} Z`);
    g.globalAlpha = 1;
    dusk(g, `M${left} ${top} H${right} V${sill} H${left} Z`, [top, sill]);
    const [hedge, trunk] = [pick("#c4d6be", "#2f4038"), pick("#b4a5a2", "#4a4448")];
    line(g, trunk, 3.4, "M24 -28 C22 -42 27 -50 23 -62 M23.6 -46 L11 -60 M24.6 -52 L38 -66");
    for (const [x, y, r] of [[9, -68, 11], [24, -76, 12], [40, -72, 10], [31, -64, 8], [16, -62, 7]] as const) oval(g, pick("#f6cedb", "#7c5468"), x, y, r, r * 0.8);
    [[6, -70], [14, -63], [20, -79], [29, -72], [38, -76], [43, -68], [24, -66]].forEach(([x, y], i) => blossom(g, x, y, 3, i, 1, look.light ? 1 : 0.7));
    fill(g, hedge, `M${left} ${sill} V-34 ${"q6 -5 12 0 ".repeat(8)} V${sill} Z`);
    if (rains > 0) {
      const drop = pick("#aebdc9", "#5a6c7e");
      g.globalAlpha = rains;
      line(g, drop, 0.9, Array.from({ length: 34 }, (_, i) => {
        const falls = ((beat / TAU) * (36 + (i % 5) * 3) + i * i * 0.137) % 1;
        const [x, y] = [left + ((i * 0.382) % 1) * (right - left + 12) - 6 * falls, top - 8 + (sill - top + 16) * falls];
        return `M${x} ${y} l-.9 6`;
      }).join(" "));
      g.globalAlpha = 1;
    }
    g.restore();
  };
  /** The second half of the window is of paper and pushed shut. Under it all stands a chest with four drawers. */
  const frame = (g: Pen) => {
    const { left, right, top, sill, paper } = WINDOW;
    shoji(g, paper, top, right - paper, sill - top, 3, 6, glass("#fdf6e6", "#c79a68"));
    line(g, woodDark, 3, `M${paper} ${top} V${sill}`);
    line(g, wood, 5, `M${left} ${sill} V${top} H${right} V${sill}`);
    fill(g, wood, `M${left - 4} 1 V${sill + 4} H${right + 4} V1 Z`);
    line(g, woodDark, 1, `M${left - 1} -2 V-15 H66 V-2 Z M70 -2 V-15 H${right + 1} V-2 Z`);
    for (const x of [33, 102]) {
      fill(g, pick("#4a4046", "#3a363e"), `M${x - 6} -10.6 h12 l-1.6 2.4 h-8.8 Z`);
      line(g, pick("#4a4046", "#3a363e"), 1.2, `M${x - 4} -8.4 q4 5 8 0`);
    }
    fill(g, wood, `M${left - 11} ${sill} H${right + 11} v5 H${left - 11} Z`);
    fill(g, woodDark, `M${left - 11} ${sill + 4} H${right + 11} v1.4 H${left - 11} Z`);
  };
  /** A lamp with a bent neck. Somebody has turned it so that the pot gets its light. */
  const lamp = (g: Pen) => {
    const [enamel, enamelDark] = [pick("#5f93a6", "#4f7787"), pick("#4a7889", "#41636f")];
    fill(g, enamel, "M110 -22 q0 -4 6 -4 h2 q6 0 6 4 Z");
    line(g, enamelDark, 1.8, "M117 -26 L122 -50 L109 -70");
    oval(g, enamelDark, 122, -50, 1.8);
    at(g, 107, -72, 0.62, 1, () => {
      oval(g, glass("#f4ecdd", "#fff0c8"), 0, 8, 4, 3);
      fill(g, enamel, "M-3 -5 H3 C6 -4 9 2 9.6 7.6 H-9.6 C-9 2 -6 -4 -3 -5 Z");
    });
  };

  const pot = (g: Pen) => {
    fill(g, clay, `M${POT - 24} ${EARTH} L${POT - 18} ${WINDOW.sill - 3} H${POT + 18} L${POT + 24} ${EARTH} Z`);
    fill(g, clayDark, `M${POT - 26} ${EARTH - 3} h52 v7 h-52 Z M${POT - 21} ${WINDOW.sill - 3.4} h42 v3.6 h-42 Z`);
  };
  /** The shell of the seed: black and white stripes, open below. Once it stands on its head one sees into it (`isCup`, from 0 to 1), and how full it is. */
  const shell = (g: Pen, isCup: number, full: number) => {
    fill(g, pick("#4a4048", "#3a343c"), "M-5.4 2 C-7.6 -5 -4 -12 0 -16 C4 -12 7.6 -5 5.4 2 Q0 4 -5.4 2 Z");
    line(g, pick("#efe6d8", "#c9c0b4"), 1.3, "M-3 1.6 C-4.4 -4 -2.6 -9 -.8 -12.4 M3 1.6 C4.4 -4 2.6 -9 .8 -12.4 M0 2.4 V-9");
    if (!isCup) return;
    oval(g, pick("#efe6d8", "#c9c0b4"), 0, 2, 6, 2.3 * isCup);
    oval(g, pick("#6a5c62", "#2c272e"), 0, 2, 4.9, 1.6 * isCup);
    const wide = Math.min(1, Math.max(0, full * 3));
    oval(g, pick("#8cc3e2", "#7fb0cd"), 0, 2, 4.9 * wide, 1.6 * isCup * wide);
  };
  /** It drips from the frame of the open window: a drop hangs there for a while, and then it falls. */
  const drips = (g: Pen, t: number) => {
    const water = pick("#6faed4", "#8fbcd8");
    const [x, from, to] = [POT + STANDS[0], WINDOW.top + 3, EARTH + STANDS[1] - 2];
    for (const when of DROPS) {
      const [grows, falls] = [smooth((t - when + 1.2) / 0.9), (t - when) / 0.36];
      if (grows <= 0 || falls >= 2.6) continue;
      if (falls < 1) {
        const y = from + (to - from) * Math.max(0, falls) ** 2;
        at(g, x, y, 0, grows, () => fill(g, water, "M0 -3.6 C1 -1 2.2 0 2.2 1.6 C2.2 4.2 -2.2 4.2 -2.2 1.6 C-2.2 0 -1 -1 0 -3.6 Z"));
        continue;
      }
      // Where it has fallen in, it splashes.
      const up = (falls - 1) / 1.6;
      g.globalAlpha = 1 - up;
      for (const side of [-1, 1]) oval(g, water, x + side * (2 + 6 * up), to - 9 * up + 11 * up * up, 1);
      g.globalAlpha = 1;
    }
  };
  /** `long` is how high it has come, `opens` how far its two leaves are apart. Returns where its top is. */
  const plant = (g: Pen, long: number, opens: number, sways: number): readonly [Place, number] => {
    const top: Place = [sways * 9, -long];
    line(g, greenDark, 3.2, `M0 1 C${-1.6} ${-long * 0.4} ${sways * 4} ${-long * 0.7} ${top.join(" ")}`);
    line(g, green, 1.7, `M-.4 1 C-2 ${-long * 0.4} ${sways * 4 - 0.4} ${-long * 0.7} ${top[0] - 0.4} ${top[1]}`);
    for (const side of [-1, 1]) at(g, ...top, sways * 0.6 + side * (0.1 + 1.06 * opens), 1, () => {
      const wide = 3.6 + 2 * opens;
      fill(g, side > 0 ? greenDark : green, `M0 1 C${-wide} -4 ${-wide} -13 0 -17 C${wide} -13 ${wide} -4 0 1 Z`);
      line(g, side > 0 ? green : greenDark, 0.8, "M0 -2 V-12");
    });
    return [top, sways * 0.6];
  };
  /** The snail on the rim, with its `face` to the left. `gaze` is where its two eyes go, `glad` how much it smiles. */
  const snail = (g: Pen, face: Place, gaze: Place, open: number, glad: number) => {
    const [skin, skinDark] = [pick("#d9bd94", "#b39c7c"), pick("#c2a279", "#9b8468")];
    line(g, skinDark, 5, "M8 .4 L11 .8");
    line(g, skin, 6.4, `M8 -.4 L-3 -.4 Q-8 -1.4 ${face.join(" ")}`);
    for (const side of [-1, 1]) {
      const eye: Place = [face[0] + side * 2.7 + 1.8 * gaze[0], face[1] - 8 + 1.6 * gaze[1]];
      line(g, skin, 1.5, `M${face[0] + side * 1.6} ${face[1] - 1} L${eye.join(" ")}`);
      oval(g, pick("#fffaf0", "#e6dfd5"), ...eye, 2, 2 * open + 0.2);
      if (open > 0.3) oval(g, dark, eye[0] + 0.7 * gaze[0], eye[1] + 0.7 * gaze[1], 1.1, 1.1 * open);
      else line(g, dark, 0.8, `M${eye[0] - 1.6} ${eye[1]} q1.6 1.2 3.2 0`);
    }
    line(g, dark, 0.8, `M${face[0] - 2.8} ${face[1] + 0.6} q1.3 ${1 + glad} 2.7 0`);
    oval(g, pick("#c9808a", "#a86d76"), 5, -8, 8.6, 8.2);
    line(g, pick("#e3aab0", "#c48c93"), 1.7, "M5 -8 a2 2 0 1 1 2.4 2.2 a4.6 4.6 0 1 1 3 -5.4 a7 6.6 0 0 1 -2.4 8.6");
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => shelf(g));
        mats(g);
      },
      moves: (g, second) => {
        const t = (second + BEGINS) % 60;
        const beat = (t / 60) * TAU;
        behind(g, () => smoke(g, MIRROR + 187, -50, t, 20));
        at(g, ASIDE, 0, 0, 1, () => {
          const rains = 1 - smooth((t - STOPS) / 4) + smooth((t - RAINS) / 3);
          outside(g, smooth((t - STOPS - 1) / 5) * (1 - smooth((t - RAINS + 1) / 4)), beat, Math.min(1, rains));
          frame(g);
          shed(g, 95, -62, 38, 0.5);
          lamp(g);

          // It pulls and pulls, and then the hat is off.
          const grows = smooth((t - OFF) / 5) * (1 - smooth((t - CLOSES) / 2));
          const opens = smooth((t - OFF - 0.1) / 1.3) * (1 - smooth((t - CLOSES) / 1.8));
          const pulls = between(t, 1.8, 3.6, 0.6) + between(t, 5.6, 7.6, 0.6) + between(t, 9.2, OFF - 0.1, 0.5);
          const sways = 0.12 * Math.sin(beat * 14) + 0.34 * pulls * Math.sin(t * 9);
          const long = 13 + 11 * grows + 2 * pulls * Math.abs(Math.sin(t * 4.5));
          /** From 0 to 1 while the snail drinks, for the third time or the first. */
          const drinks = Math.max(...DRINKS.map((when) => between(t, when, when + 2.6, 0.7)));
          const full = DROPS.reduce((sum, when) => sum + smooth((t - when - 0.36) / 0.3) / DROPS.length, 0) - DRINKS.reduce((sum, when) => sum + smooth((t - when - 0.6) / 2) / DRINKS.length, 0);

          at(g, POT, EARTH, 0, 1, () => {
            oval(g, pick("#6b4f42", "#54423a"), 0, -2, 24, 3.6);
            let onPlant: Place = PLANT;
            let leans = 0;
            at(g, ...PLANT, 0, 1, () => {
              const [top, turn] = plant(g, long, opens, sways);
              leans = turn;
              onPlant = [PLANT[0] + top[0] + 11 * Math.sin(turn), top[1] - 11 * Math.cos(turn)];
            });
            // It falls on its head, and that is how it stays. At night it is pushed up again from the other side.
            const lifted = smooth((t - LIFTS) / (BACK - LIFTS));
            const off = t < 30 ? smooth((t - OFF) / 0.8) : 1 - lifted;
            const [x, y] = mix(onPlant, STANDS, off);
            const place: Place = [x, y - (t < 30 ? 9 : 5) * Math.sin(off * Math.PI)];
            const rocks = t > OFF + 0.8 && t < 20 ? 0.3 * Math.sin((t - OFF - 0.8) * 9) * Math.exp((OFF + 0.8 - t) * 1.3) : 0;
            at(g, ...place, leans * (1 - off) + Math.PI * off + rocks, 1, () => shell(g, smooth((off - 0.6) / 0.4), full));

            // It has been waiting for this. It looks at the hat up there, at the drops, at what has come of the hat; and it helps when it has to go back.
            const crawls = between(t, CLOSES + 0.6, BACK + 0.6, 1);
            const pushes = between(t, LIFTS - 0.3, BACK + 0.2, 0.5);
            const ducks = between(t, OFF + 0.1, OFF + 1.3, 0.3);
            const seat: Place = [SNAIL[0] - 8 * crawls, SNAIL[1]];
            const rest: Place = [-9.4 + 2.8 * ducks, -11.6 + 5 * ducks + 0.6 * Math.sin(beat * 15)];
            const sips: Place = [STANDS[0] + 2 - SNAIL[0], STANDS[1] - 3 + 0.9 * Math.sin(t * 7) - SNAIL[1]];
            const under: Place = [place[0] + 6.4 - seat[0], place[1] + 1 - seat[1]];
            const looksUp = t < OFF || t > BACK ? 1 : 1 - smooth((t - DROPS[0] + 1.4) / 0.6) * (1 - smooth((t - STOPS - 1.4) / 0.6));
            const drop = Math.max(...DROPS.map((when) => between(t, when - 0.8, when + 0.1, 0.2)));
            const gaze: Place = mix(mix([-0.9, 0.7 - 1.5 * drop], [-0.8, -0.8 + 0.5 * Math.sin(beat * 6) ** 2], looksUp), [-0.5, 0.8], drinks);
            const reaches = mix(mix(rest, sips, drinks), under, pushes);
            at(g, ...seat, 0, SNAIL_SIZE, () => snail(g, [reaches[0] / SNAIL_SIZE, reaches[1] / SNAIL_SIZE], gaze, blinks(t, 14.6) * (1 - 0.9 * drinks), 0.3 + drinks + 0.8 * between(t, BACK + 0.4, 55, 0.6)));
          });
          drips(g, t);
          pot(g);
        });
      },
    },
  };
};
