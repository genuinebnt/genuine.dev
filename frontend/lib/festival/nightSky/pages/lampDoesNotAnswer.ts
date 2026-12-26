import type { MakeOwnPage } from "../../costume";
import { TAU, glow, haze, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { quietNight } from "./quietNight";

/** The bicycle's two wheels, and the glass of its lamp. */
const [FRONT, BACK, WHEEL, LAMP] = [18, 68, 14, { x: 6.4, y: -41 }] as const;
/** Long, short, long: from when to when the light is on. */
const SIGNAL = [[0, 1.3], [1.8, 2.2], [2.7, 4]] as const;
/** From when to when they are away over the river; so long there is only the bicycle, and no longer. */
const [GO, COME_BACK] = [38.4, 46.4];
/** Seconds at which it asks the lamp; at which somebody else answers; and at which both say it together. */
const [ASKS, ANSWERS, TOGETHER, IS_SURPRISED] = [[-0.6, 6.6, 59.4], [13], [22, 27.4, 33], 14] as const;
/** Over there each of them says it once more, the first one and then the other. */
const [FIRST_AWAY, OTHER_AWAY] = [GO + 3.6, GO + 4.6];
/** Where the first one is: twice at the lamp, then with the other one, then both are lights among the others over the river, and at last it is back at the lamp. */
const FIRST = waypoints([[0, -16, -44], [5, -16, -44], [6.4, -11.6, -43], [11, -11.6, -43], [12.4, -17, -40], [17, -17, -40], [19, 8, -66], [21, 34, -65], [37.4, 34, -65], [41, -14, -70], [44, -72, -52], [47, -84, -42], [52, -40, -58], [55, -16, -44]]);
const OTHER = waypoints([[0, 58, -61], [21, 58, -61], [22, 62, -64], [38, 62, -64], [42, 8, -70], [45, -58, -40], [48, -62, -52], [52.6, 14, -68], [56.4, 58, -61]]);
/** How near they are: from 1, here, to hardly more than a light. */
const nearness = (t: number, late: number) => 1 - 0.84 * smooth((t - GO - late) / 4.4) * (1 - smooth((t - COME_BACK - late) / 4.4));
const says = (t: number, begins: readonly number[]) => Math.max(...begins.flatMap((when) => SIGNAL.map(([on, off]) => smooth((t - when - on) / 0.3) * (1 - smooth((t - when - off) / 0.4)))));
/** From 0 to 2 while it turns round. */
const turnsAt = (t: number, when: number) => 2 * smooth((t - when) / 0.6);
/** Those that are over the river anyway, and when each of them blinks. */
const FAR_ONES = [[-128, -30, 3], [-72, -24, 11], [-150, -52, 17], [150, -34, 7], [186, -22, 14]] as const;

/** Guestbook: a firefly blinks at the lamp of a bicycle, long, short, long. The lamp does not answer. Somebody else does. */
export const lampDoesNotAnswer: MakeOwnPage = (look) => {
  const { light, ink, ground, pale, near, hint, behind, pick, dark, woodDark } = quietNight(look);
  const [paint, paintDark] = [ink(0.94, 0.66, [226, 112, 48]), ink(0.94, 0.54, [170, 74, 36])];
  const [chrome, chromeDark, tyre] = [ink(0.5, 0.62, [150, 164, 190]), ink(0.76, 0.5, [104, 118, 148]), ink(0.84, 0.46, light ? [70, 76, 98] : [110, 118, 148])];
  const [shell, shellDark, shield] = [ink(0.92, 0.6, light ? [78, 66, 92] : [128, 112, 146]), ink(0.94, 0.5, light ? [54, 46, 68] : [98, 86, 118]), ink(0.94, 0.72, [214, 96, 84])];
  const [firelight, unlit, lit] = [[222, 240, 118], pick("#ece9b4", "#6f7250"), pick("#ffe63a", "#f0ff9c")];

  const wheel = (g: Pen, x: number) => {
    for (let i = 0; i < 8; i++) line(g, chrome, 0.5, `M${x} ${-WHEEL}l${(WHEEL - 1) * Math.cos((i / 8) * TAU + 0.2)} ${(WHEEL - 1) * Math.sin((i / 8) * TAU + 0.2)}`);
    line(g, tyre, 2.4, `M${x} ${-2 * WHEEL + 1}a${WHEEL - 1} ${WHEEL - 1} 0 1 0 .1 0`);
    oval(g, chromeDark, x, -WHEEL, 1.8);
  };
  /** It stands on its own two feet, with its front to the left, and its large lamp has been polished. */
  const bicycle = (g: Pen) => {
    wheel(g, FRONT);
    wheel(g, BACK);
    // The two mudguards.
    line(g, paintDark, 1.8, `M${FRONT + 6} ${-WHEEL - 15.4}A16 16 0 0 0 ${FRONT - 14.6} ${-WHEEL - 6.6}M${BACK - 11} ${-WHEEL - 12}A16.4 16.4 0 0 1 ${BACK + 15.8} ${-WHEEL - 4}`);
    line(g, chromeDark, 1.5, `M45 -13L52 .4`);
    line(g, paint, 2.8, `M${BACK} -14L46 -13L55 -42M${BACK} -14L54 -37M46 -13L25.4 -35.4L52.6 -34.6`);
    line(g, paint, 3, `M${FRONT} -14Q21.6 -24 26.6 -43`);
    oval(g, chrome, 46, -13, 4.4);
    line(g, chromeDark, 1.6, "M46 -13L50 -5.6M48 -5.4H52.4");
    // Saddle, handlebars, and a grip that has been held a lot.
    line(g, chromeDark, 2, "M55 -42L56 -46");
    fill(g, woodDark, "M47 -49.4Q56 -47.6 65 -52Q67.6 -50 66 -46.4Q57 -44 47.6 -46.8Q45.4 -48.4 47 -49.4Z");
    line(g, chromeDark, 2, "M26.6 -43L28 -51Q24 -54.6 27.4 -56Q33 -56.4 38 -53");
    line(g, woodDark, 3.2, "M34 -54.8L39.4 -52.4");
    // The lamp.
    line(g, chromeDark, 1.8, "M25.6 -40L16 -40.6");
    fill(g, chrome, `M${LAMP.x} -49.4Q18 -48.6 18.4 -41Q18 -33.4 ${LAMP.x} -32.6Z`);
    line(g, chromeDark, 0.8, `M${LAMP.x} -49.4Q18 -48.6 18.4 -41Q18 -33.4 ${LAMP.x} -32.6`);
    oval(g, chromeDark, LAMP.x, LAMP.y, 4.4, 9.2);
    oval(g, pick("#eef3fa", "#39435e"), LAMP.x - 0.6, LAMP.y, 3.4, 7.8);
  };
  /** A firefly that stands in the air, 25 high, its face to the right (`side` is 1) or to the left (-1): `on` is its light, `droops` how its feelers hang, and `lift` how surprised it is. */
  const firefly = (g: Pen, side: number, { on, droops, lift, open, beats, sits }: { on: number; droops: number; lift: number; open: number; beats: number; sits: number }) => {
    g.scale((side < 0 ? -1 : 1) * Math.max(0.3, Math.abs(side)), 1);
    if (!light && on > 0) glow(g, -0.6, 9, 40, firelight, 0.6 * on);
    // Wings behind their two covers.
    for (const lean of sits > 0.5 ? [] : [-0.25, 0.3]) at(g, -3, -3, lean - 1 + 0.3 * beats, 1, () => oval(g, pick("rgba(150,170,214,.4)", "rgba(190,206,244,.26)"), -8, 0, 9, 3.4));
    at(g, -3, -3, 0.5 * (1 - sits), 1, () => fill(g, shellDark, "M2 -2C-6 -2 -8 8 -4.6 15C0 12 3 6 2 -2Z"));
    // The belly, and in it the light.
    fill(g, shell, "M-4.4 -3C-6 0 -6.8 3 -6.8 6H6.2C6 2 5 -1 3.6 -3Z");
    const lantern = "M-6.8 3.6C-8.2 9 -7.6 13 -5.6 15.4Q-.4 19.4 4.8 15C7 12 7.4 8 6.2 3.4Q0 6 -6.8 3.6Z";
    fill(g, unlit, lantern);
    g.globalAlpha = on;
    fill(g, lit, lantern);
    if (light && on > 0) line(g, ink(0.9, 0.9, [236, 186, 40]), 1.3, "M-10.4 7.4L-14.4 6M-9.8 14L-13 16.6M-4 20L-5 24M5 19L7.6 22.4M9.6 12L13.6 13");
    g.globalAlpha = 1;
    // Two small arms, and the shield over its shoulders.
    line(g, shellDark, 1.4, `M3.4 -1.4Q7 ${0.4 - lift} 8.4 ${-2.4 - 2 * lift}M-3.6 -1Q-6 1.4 -7.4 ${-0.4 - 2 * lift}`);
    fill(g, shield, "M-5 -2.4C-5.6 -7 -2 -9.4 1 -9C4.6 -8.6 5.4 -5 4 -2Q-.6 -.4 -5 -2.4Z");
    line(g, shellDark, 1, `M2 -15Q${4 + droops} ${-21 + 5 * droops} ${9 + droops} ${-20.6 + 9 * droops}M-1 -15.4Q${-1 + droops} ${-22 + 5 * droops} ${3.4 + 4 * droops} ${-23.6 + 10 * droops}`);
    oval(g, shell, 1.4, -11, 6.4, 5.8);
    for (const x of [-0.4, 5]) oval(g, pick("#ffffff", "#e8e4ee"), x, -11.6, 2.7, 3 + 0.4 * lift);
    eyes(g, [[0.6, -11.4 + 0.8 * droops], [5.8, -11.4 + 0.8 * droops]], 1.6, open, dark);
    if (droops > 0.4) line(g, dark, 0.7, "M2 -6.8q1.6 -1 3.2 0");
    else line(g, dark, 0.7, `M1.4 -7.4q1.9 ${1.6 + lift} 3.8 0`);
  };

  return {
    beside: {
      view: (g) => ground(g),
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          fill(g, pale, "M-330 0V-20Q-300 -40 -268 -26Q-246 -48 -214 -30Q-190 -22 -160 -24Q-90 -34 -40 -22Q40 -18 110 -26Q128 -50 158 -40Q180 -52 206 -36L230 -28V0Z");
          for (const [x, high, lean] of [[-196, 44, -0.1], [-189, 60, 0.02], [-181, 50, 0.1], [-150, 34, -0.05], [-143, 48, 0.06], [118, 46, -0.06], [125, 64, 0.02], [133, 52, 0.1], [172, 38, 0.04]] as const) at(g, x, 0, lean, 1, () => {
            line(g, near, 1.1, `M0 0V${-high}`);
            fill(g, near, `M-1.9 ${-high + 3}q1.9 -2.4 3.8 0V${-high + 14}q-1.9 2 -3.8 0Z`);
            line(g, near, 1.6, `M0 0Q5 ${-high * 0.4} 11 ${-high * 0.66}M0 0Q-5 ${-high * 0.3} -9 ${-high * 0.5}`);
          });
          for (const [x, y, when] of FAR_ONES) {
            const on = momentOf(t % 20, [when], 1.2, 0.6);
            if (on) oval(g, hint(light ? [226, 178, 40] : firelight, 0.75 * on), x, y, 1.5);
          }
        });
        // Mist lies over the river, and goes slowly to and fro.
        haze(g, -140 + 26 * often(1), -9, 120, 9, 0, light ? "rgb(214,222,238)" : "rgb(120,138,186)", light ? 0.7 : 0.22);
        haze(g, 150 + 20 * often(1, 2), -7, 80, 7, 0, light ? "rgb(214,222,238)" : "rgb(120,138,186)", light ? 0.6 : 0.18);
        bicycle(g);
        const [first, other] = [says(t, [...ASKS, ...TOGETHER, FIRST_AWAY]), says(t, [...ANSWERS, ...TOGETHER, OTHER_AWAY])];
        const [x, y] = FIRST(t);
        // What it takes for an answer is only itself, in the glass.
        if (t < 13 || t > 58) {
          g.globalAlpha = first;
          oval(g, lit, LAMP.x - 0.8, LAMP.y + 3, 1.7, 2.6);
          g.globalAlpha = 1;
        }
        const [ox, oy] = OTHER(t);
        const sits = 1 - smooth((t - 21) / 0.5) + smooth((t - 56.6) / 0.5);
        at(g, ox, oy + (1 - sits) * 1.6 * often(27), 0, nearness(t, 1), () => firefly(g, turnsAt(t, COME_BACK) - turnsAt(t, 56.2) - 1, { on: other, droops: 0, lift: 0, open: blinks(t, 4), beats: often(420), sits }));
        const [gives, wakes] = [momentOf(t, [11], 2.6, 0.5), momentOf(t, [IS_SURPRISED], 3, 0.25)];
        at(g, x + 0.8 * often(17), y + 1.8 * often(24), 0.06 * often(13) + 0.14 * momentOf(t, [4, 10.8], 1.4, 0.5), nearness(t, 0), () => firefly(g, 1 - turnsAt(t, GO) + turnsAt(t, COME_BACK), { on: first, droops: gives, lift: wakes, open: blinks(t, 9.6), beats: often(420, 1), sits: 0 }));
      },
    },
  };
};
