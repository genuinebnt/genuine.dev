import type { MakeOwnPage } from "../../costume";
import { firs } from "../../firs";
import { TAU, glow, haze, seeded, smooth, type Look, type Pen, type Rgb } from "../../look";
import { at, fill, line } from "../../pen";
import { snowInks } from "../../snow";
import { warmInk } from "../inks";

/** A fir of a clearing: where it stands, how tall it is and how near, from 0 to 1. */
export type Fir = readonly [x: number, h: number, near: number];
/** On a wide page the wood goes on to the left, thinner and lower, and then there is only snow. */
const FAR_LEFT: readonly Fir[] = [[-190, 40, 0.5], [-224, 58, 0.8], [-262, 34, 0.6], [-318, 42, 0.6], [-352, 26, 0.5], [-436, 24, 0.4]];

/** What stands round one small thing in the snow: the ground it stands on, firs and drifts. The page itself is the sky. */
export function clearing(look: Look) {
  const { light, tone } = look;
  const { snow, snowEdge } = snowInks(look);
  const { fir } = firs(look);
  const white = light ? "#ffffff" : tone(0.86, snow);
  const wood: Rgb = light ? [118, 84, 58] : [158, 122, 96];
  const stands = (g: Pen, near: readonly Fir[]) => {
    const q = seeded(31);
    for (const [x, h, k] of [...FAR_LEFT, ...near]) fir(g, q, x, 1, h, (light ? 0.66 : 0.44) * k);
    const G = g.createLinearGradient(-520, 0, 230, 0);
    for (const [share, k] of [[0, 0], [0.4, light ? 0.3 : 0.26], [1, light ? 0.3 : 0.26]] as const) G.addColorStop(share, `rgba(${snowEdge},${k})`);
    g.fillStyle = G;
    g.fillRect(-520, 0.2, 750, 0.8);
  };
  const drift = (g: Pen, x: number, w: number, h: number) => {
    const top = `M${x - w / 2} 1.4 C${x - w * 0.3} ${1.4 - h} ${x + w * 0.1} ${1.4 - h * 1.2} ${x + w / 2} 1.4`;
    fill(g, white, `${top} Z`);
    if (light) line(g, tone(0.34, snowEdge), 0.5, top);
  };
  return { stands, drift, white, wood };
}

const FIRS: readonly Fir[] = [[-102, 78, 0.45], [150, 66, 0.45], [204, 44, 0.5], [-134, 62, 0.85], [-114, 42, 1], [168, 82, 0.85], [190, 54, 1]];
/** Seconds of a minute at which the hare moves an ear, and at which the fox closes its eyes for a while. */
const [TWITCHES, DOZES] = [[9, 31, 49], [20, 41]] as const;
/** From 0 to 1 and back within `long` seconds after one of these moments. */
const momentOf = (t: number, moments: readonly number[], long: number) => Math.max(...moments.map((when) => smooth((t - when) / 0.3) * (1 - smooth((t - when - long) / 0.3))));

/** Guestbook: a small fire in the snow. A fox and a hare warm their paws, and on the log somebody has brushed the snow off a place that is still free. */
export const smallFire: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { stands, drift, white, wood } = clearing(look);
  const warm = warmInk(look);
  const dark = light ? "#3a2a26" : "#241c1c";
  /** A coat with the fire at its right: by night what looks away from it is nearly dark. */
  const coat = (g: Pen, ink: Rgb, from: number, to: number) => {
    const G = g.createLinearGradient(from, 0, to, 0);
    G.addColorStop(0, tone(light ? 0.94 : 0.4, ink));
    G.addColorStop(1, light ? tone(0.8, ink) : tone(0.98, ink.map((v, i) => v + (warm[i] - v) * 0.3)));
    return G;
  };

  /** An arm or a leg of that coat, which the fire always reaches. */
  const limb = (ink: Rgb) => tone(light ? 0.84 : 0.8, light ? ink : ink.map((v, i) => v + (warm[i] - v) * 0.2));
  /** Sitting up, its paws to the fire at its right, 52 high. */
  const fox = (g: Pen, dozes: number) => {
    const red: Rgb = light ? [208, 112, 54] : [214, 122, 66];
    const pale: Rgb = light ? [255, 244, 230] : [246, 230, 210];
    const [fur, bib] = [coat(g, red, -22, 20), coat(g, pale, -30, 14)];
    fill(g, fur, "M-7 0 C-20 2 -33 -4 -31.4 -15 C-30.6 -21 -26 -26 -21 -27.6 C-21.6 -20 -17 -14 -8 -13 Z");
    fill(g, bib, "M-31.4 -15 C-30.6 -21 -26 -26 -21 -27.6 C-21.4 -24 -20.6 -21 -19 -18.6 C-23 -20 -27 -18.4 -31.4 -15 Z");
    fill(g, fur, "M-12 0 C-17 -12 -9 -26 1 -32 C9 -30 13 -20 11.4 -10 C11 -5 11.6 -2 13 0 Z");
    fill(g, bib, "M4 -31 C11.6 -26 14 -15 10.6 -6 C6 -11 3 -21 4 -31 Z");
    line(g, tone(light ? 0.34 : 0.5, [130, 66, 34]), 0.6, "M-9 -3 C-8 -11 1 -13 4 -5");
    // Both paws are held out to the warmth, and they are black as if it had gloves on.
    line(g, limb(red), 4, "M5 -21 Q10 -16.6 15 -18.6");
    line(g, dark, 3.8, "M16 -18.8 L19 -19.8");
    line(g, dark, 3.8, "M4 -1.8 H13");
    fill(g, fur, "M-2.6 -42 L-3.4 -54 L6 -46 Z M5 -45.6 L10 -54.6 L13.6 -43 Z");
    fill(g, dark, "M-3.1 -49.4 L-3.4 -54 L.4 -50.8 Z M8 -51 L10 -54.6 L11.4 -50.2 Z");
    fill(g, fur, "M-5 -37 C-5 -44 1.6 -47.4 8 -46 C13 -45 15.4 -42 17.4 -39 L25 -35.6 C26.6 -34.4 25.6 -32.8 24 -32.6 C18 -30.4 12 -28.8 6 -29.4 C-.4 -30 -5 -32.4 -5 -37 Z");
    fill(g, bib, "M24.4 -32.8 C18 -30.4 12 -28.8 6 -29.4 C3 -29.8 .6 -30.6 -1.4 -31.8 C5 -31.6 8 -36.4 13.6 -36.6 L25.4 -34.8 Z");
    fill(g, dark, "M23.6 -35.4 a1.9 1.6 0 1 0 3.8 0 a1.9 1.6 0 1 0 -3.8 0");
    line(g, dark, 1 + 1.4 * (1 - dozes), dozes > 0.5 ? "M10.6 -39.6 q1.8 1.6 3.6 .1" : "M12.4 -40.2 v.7");
  };
  /** Sitting up on the log and looking to the right, 56 high with its ears. */
  const hare = (g: Pen, twitch: number) => {
    const grey: Rgb = light ? [170, 146, 124] : [182, 156, 134];
    const pale: Rgb = light ? [255, 250, 242] : [240, 226, 208];
    const [fur, belly] = [coat(g, grey, -18, 16), coat(g, pale, -26, 10)];
    const ear = (x: number, turn: number) => at(g, x, -38, turn, 1, () => {
      fill(g, fur, "M-2.6 1 C-4.6 -7 -3.4 -16 .2 -19 C3.6 -16 4.2 -7 2.6 1 Z");
      fill(g, tone(light ? 0.6 : 0.5, [226, 158, 150]), "M-1 0 C-2.2 -6 -1.6 -13 .2 -15.4 C2 -13 2.2 -6 1.2 0 Z");
    });
    ear(-1, -0.42 - twitch * 0.34);
    ear(3.6, -0.1);
    fill(g, tone(light ? 0.98 : 0.6, pale), "M-16.6 -4.6 a3.8 3.8 0 1 0 7.6 0 a3.8 3.8 0 1 0 -7.6 0");
    fill(g, fur, "M-11 0 C-15.6 -10 -9 -24 1 -28 C9 -26 12 -17 10.4 -8 C10 -4 10 -2 11 0 Z");
    fill(g, belly, "M4 -27 C11 -23 12.4 -13 9.4 -5 C5 -9 2.6 -18 4 -27 Z");
    line(g, limb(grey), 3.4, "M5 -17.6 Q9 -13.6 14.6 -15.4 M-1 -1.4 H12.4");
    fill(g, fur, "M-4.8 -34 C-4.6 -40 2 -43 7.4 -41 C12.4 -39.4 14.4 -35.4 13.2 -32 C12 -28.6 6 -27 1.4 -28 C-2.6 -28.8 -5 -30.6 -4.8 -34 Z");
    fill(g, belly, "M13.6 -33.6 C13 -28.8 6 -27 2.4 -27.8 C5 -30 8 -33.6 13.6 -33.6 Z");
    fill(g, dark, "M6.4 -36 a1.25 1.4 0 1 0 2.5 0 a1.25 1.4 0 1 0 -2.5 0");
    fill(g, tone(light ? 0.9 : 0.8, [214, 120, 116]), "M12.2 -34.6 a1.3 1 0 1 0 2.6 0 a1.3 1 0 1 0 -2.6 0");
    const scarf = tone(light ? 0.86 : 0.8, [198, 58, 62]);
    line(g, scarf, 3.2, "M-4.4 -28 Q2 -24.6 9.4 -27.4");
    line(g, scarf, 2.8, "M-3.4 -27.4 Q-7.4 -23 -6.4 -18.6");
  };
  /** The log, 62 long, its cut end to the fire. In the middle of the snow on it there is none. */
  const log = (g: Pen) => {
    fill(g, tone(light ? 0.62 : 0.4, wood), "M4 -12 H58 a4 6 0 0 1 0 12 H4 Z");
    line(g, tone(light ? 0.8 : 0.3, wood), 0.6, "M12 -4 H30 M36 -6.6 H50 M20 -2 H26");
    fill(g, tone(light ? 0.34 : 0.86, light ? [186, 140, 96] : [214, 168, 116]), "M0 -6 a4.4 6 0 1 0 8.8 0 a4.4 6 0 1 0 -8.8 0");
    line(g, tone(light ? 0.6 : 0.5, wood), 0.5, "M2.2 -6 a2.2 3.2 0 1 0 4.4 0 a2.2 3.2 0 1 0 -4.4 0 M0 -6 a4.4 6 0 1 0 8.8 0 a4.4 6 0 1 0 -8.8 0");
    const lies = "M1.6 -10.4 C3 -14.4 11 -15 15 -11.6 C11 -10 8 -11.4 1.6 -10.4 Z M30.6 -11.4 C31 -14.6 34 -16 40 -15.6 C48 -16.6 60 -16.4 62.6 -9 C58 -8.6 56 -11 50 -10.4 C42 -9.6 36 -10.6 30.6 -11.4 Z";
    fill(g, white, lies);
    if (light) line(g, tone(0.34, [120, 146, 176]), 0.5, lies);
  };
  /** One tongue of the fire, `h` high, whose tip goes `sway` aside. */
  const flame = (g: Pen, x: number, w: number, h: number, sway: number, ink: string) =>
    fill(g, ink, `M${x} -3 C${x - w} -3 ${x - w * 1.1} ${-h * 0.42} ${x - w * 0.3 + sway * 0.4} ${-h * 0.62} C${x - w * 0.1 + sway * 0.6} ${-h * 0.76} ${x + sway * 0.7} ${-h * 0.86} ${x + sway} ${-h} C${x + w * 0.5 + sway * 0.7} ${-h * 0.74} ${x + w * 1.1} ${-h * 0.42} ${x + w * 0.9} ${-h * 0.24} C${x + w * 0.8} -6 ${x + w * 0.5} -3 ${x} -3 Z`);

  return {
    beside: {
      view: (g) => {
        stands(g, FIRS);
        if (!light) {
          glow(g, 0, -18, 78, warm, 0.34);
          haze(g, 4, 1, 84, 6, 0, `rgb(${warm})`, 0.5);
        }
        at(g, 36, 1, 0, 1, () => log(g));
        for (const [x, w, h] of [[-66, 26, 5], [104, 26, 6], [-112, 22, 5], [178, 24, 5]] as const) drift(g, x, w, h);
      },
      moves: (g, t) => {
        const beat = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
        const [far, near] = [tone(light ? 0.86 : 0.7, [196, 84, 50]), tone(light ? 0.72 : 0.6, wood)];
        flame(g, -5, 7, 23 + beat(23) * 2, beat(17) * 2 - 2, light ? "#ec8a45" : "#e0743a");
        flame(g, 6, 6.4, 20 + beat(19, 2) * 2, beat(14, 1) * 2 + 2, light ? "#ec8a45" : "#e0743a");
        flame(g, 0, 10, 36 + beat(21, 4) * 2.4, beat(12) * 2.6, light ? "#f0a04a" : "#f08c3c");
        flame(g, 0.4, 6.4, 23 + beat(26, 1) * 2, beat(12, -0.4) * 1.8, light ? "#f9cb6c" : "#fcc45c");
        flame(g, 0.6, 3.2, 12 + beat(29) * 1.2, beat(12, -0.8), light ? "#fff2cc" : "#fff0c4");
        line(g, near, 4.4, "M-15 -1 L9 -5.4 M15 -1 L-9 -5.4");
        line(g, far, 1, "M-6 -3.6 L5 -5.4 M6 -3.6 L-5 -5.4");
        at(g, -46, 1, 0, 1, () => fox(g, momentOf(t, DOZES, 2.4)));
        at(g, 84, -13, 0, 1, () => {
          g.scale(-0.96, 0.96);
          hare(g, momentOf(t, TWITCHES, 0.2));
        });
      },
    },
  };
};
