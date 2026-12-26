import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen, type Rgb } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { quietQuay } from "./quietQuay";

/** The line down the middle of every letter, whose foot is at 0, 0. */
const [A, B, C] = ["M-12.6 0 L0 -32 L12.6 0 M-8 -11 H8", "M-9 0 V-32 H1 A7.9 7.9 0 0 1 1 -16.2 H-9 M1 -16.2 H2.6 A8.1 8.1 0 0 1 2.6 0 H-9", "M12.6 -26.4 A14.4 16.4 0 1 0 12.6 -5.8"];
/** A streamer in the gap of the C would make another letter of it. */
const IN_THE_C = "M16 -48 H46 V-4 H16 Z";
const FULL = 11;
/** The bear blows so often in a minute, and while it takes a breath the C loses a little of it. */
const BREATHS = 8;
const BEAR = 80;
/** Where the C has its mouthpiece, and where the bear has its own. */
const [VALVE, LIPS] = [[40, -31], [58, -35.6]] as const;

/** Glossary: A and B are on their strings already, and a bear has the breath for a C. */
export const foilLetters: MakeOwnPage = (look) => {
  const { light } = look;
  const { quay, litter, pick, gold, rose, blue } = quietQuay(look);
  const dark = pick("#3a2f2e", "#231d20");
  const [fur, under, pale] = [pick("#a57a55", "#8d6a4d"), pick("#8b6344", "#6d503b"), pick("#ecd6b8", "#cdb497")];
  const shade = (ink: Rgb, k: number) => `rgb(${ink.map((v) => Math.round(Math.min(255, v * k * (light ? 1.06 : 0.86))))})`;

  /** A letter of foil, `fat` from 0 to 1: thin and creased, or round and full. */
  const foil = (g: Pen, way: string, ink: Rgb, fat = 1) => {
    const wide = FULL * (0.5 + 0.5 * fat);
    line(g, shade(ink, 0.8), wide, way);
    at(g, -0.5, -0.7, 0, 1, () => line(g, shade(ink, 1), wide * 0.8, way));
    // The lamp runs along it where it is roundest.
    g.save();
    g.globalAlpha = 0.3 + 0.4 * fat;
    at(g, -wide * 0.16, -wide * 0.2, 0, 1, () => line(g, light ? "#ffffff" : "#ffeccb", wide * 0.15, way));
    g.restore();
  };
  const onString = (g: Pen, x: number, y: number, turn: number, way: string, ink: Rgb, tied = 0) => {
    line(g, pick("rgba(70,80,104,.55)", "rgba(180,192,216,.5)"), 0.6, `M${x} -4 C${x + 5} ${y * 0.36} ${x - 5} ${y * 0.7} ${x} ${y - tied}`);
    at(g, x, y, turn, 1, () => foil(g, way, ink));
    fill(g, shade(ink, 0.8), `M${x - 4.6} .6 C${x - 6} -4.6 ${x - 2.4} -6.4 ${x} -7.4 C${x + 2.4} -6.4 ${x + 6} -4.6 ${x + 4.6} .6 Z`);
  };
  /** A bear that looks to the right, 54 high. `puffs` is how full its cheeks are. */
  const bear = (g: Pen, puffs: number, open: number) => {
    fill(g, under, "M-11 -46 a4.8 4.8 0 1 0 9.6 0 a4.8 4.8 0 1 0 -9.6 0");
    fill(g, fur, "M-13 -3 C-19 -14 -14 -30 0 -32 C14 -30 18 -14 13 -3 Q0 1 -13 -3 Z");
    fill(g, pale, "M3 -28 C12 -25 14.6 -12 9.6 -4 C3.6 -2.6 -1 -4 -2 -11 C-2.6 -18 -.6 -25 3 -28 Z");
    fill(g, under, "M-12 .6 a7 5 0 0 1 13 0 Z M2 .6 a7 5 0 0 1 13 0 Z");
    fill(g, fur, "M-12.4 -39 a13.4 12.4 0 1 0 26.8 0 a13.4 12.4 0 1 0 -26.8 0");
    fill(g, fur, "M2.4 -49.6 a4.8 4.8 0 1 0 9.6 0 a4.8 4.8 0 1 0 -9.6 0");
    fill(g, pale, "M4.8 -49.4 a2.4 2.4 0 1 0 4.8 0 a2.4 2.4 0 1 0 -4.8 0");
    fill(g, pale, "M4 -36 C4 -40.6 9 -42.4 14 -41.6 C18.4 -41 20.6 -38.4 20.4 -36 C20 -32.6 15.6 -30.6 11 -31 C7 -31.4 4 -33 4 -36 Z");
    fill(g, dark, "M15.4 -41.4 a2.7 2.1 0 1 0 5.4 0 a2.7 2.1 0 1 0 -5.4 0");
    // All that air has to be somewhere first.
    const r = 3.4 + 2.6 * puffs;
    fill(g, pick("#e6a48c", "#c98a76"), `M${9 - r} -33.6 a${r} ${r * 0.9} 0 1 0 ${r * 2} 0 a${r} ${r * 0.9} 0 1 0 ${-r * 2} 0`);
    eyes(g, [[8.4, -42.6]], 1.6, open * (1 - puffs * 0.9), dark);
    // Its paw is round the valve.
    line(g, under, 7.4, "M3 -24.6 L15 -23 L21.8 -30.8");
    line(g, fur, 6, "M3 -24.6 L15 -23 L21.8 -30.8");
    fill(g, under, "M18.6 -33.2 a4.4 4.2 0 1 0 8.8 0 a4.4 4.2 0 1 0 -8.8 0");
    fill(g, fur, "M19.3 -33.2 a3.7 3.5 0 1 0 7.4 0 a3.7 3.5 0 1 0 -7.4 0");
    line(g, under, 0.8, "M23.6 -35.6 q1.4 -.4 2.4 .4 M23.8 -33.4 q1.6 -.4 2.8 .2 M23.6 -31.2 q1.4 0 2.4 .4");
  };

  return {
    nothingFalls: IN_THE_C,
    beside: {
      view: (g) => {
        quay(g, [], [], { lit: [132, 1], end: 1 });
        litter(g, 40, 70, 9);
      },
      moves: (g, t) => {
        const sway = (late: number) => Math.sin((t / 60) * TAU * 6 + late) * 0.05;
        const u = ((t / 60) * BREATHS) % 1;
        const puffs = smooth(u / 0.42) * (1 - smooth((u - 0.52) / 0.28));
        const full = 0.42 + 0.58 * (u < 0.48 ? 1 - smooth(u / 0.48) : smooth((u - 0.48) / 0.32));
        onString(g, -49, -42, sway(0), A, gold, 11);
        onString(g, -13, -38, sway(1.6), B, rose);
        const sinks = (1 - full) * 7;
        line(g, shade(blue, 0.8), 2.6, `M${VALVE[0]} ${VALVE[1] + sinks * 0.6} Q${VALVE[0] + 8} ${VALVE[1] + 3} ${LIPS[0]} ${LIPS[1]}`);
        at(g, 28, -26 + sinks, 0.08 + (1 - full) * 0.1, 0.86 + 0.2 * full, () => foil(g, C, blue, full));
        at(g, BEAR, 0, 0, 1, () => {
          g.scale(-1, 1);
          bear(g, puffs, blinks(t));
        });
      },
    },
  };
};
