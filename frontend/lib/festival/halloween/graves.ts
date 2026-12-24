import type { Part } from "../costume";
import { countryBehind } from "../country";
import { haze, type Look, type Pen, type Rgb } from "../look";
import { dayOrNight, fill, line } from "../pen";
import type { bats } from "./bats";

/** The stones on the rise: how far left of the yard, the shape of each, its size, and how it leans. */
const STONES = [
  { off: 222, shape: 0, size: 0.94, lean: -0.08 },
  { off: 241, shape: 1, size: 1.1, lean: 0.05 },
  { off: 256, shape: 0, size: 0.72, lean: 0.16 },
  { off: 288, shape: 2, size: 1, lean: -0.04 },
  { off: 304, shape: 0, size: 0.84, lean: -0.14 },
];
/** A wood close together at one end of the rise, and one tree that stands alone: how high each is. */
const TREES = [
  { off: 332, high: 46 },
  { off: 520, high: 26 },
  { off: 533, high: 40 },
  { off: 545, high: 32 },
  { off: 556, high: 50 },
  { off: 570, high: 36 },
  { off: 581, high: 54 },
  { off: 596, high: 42 },
  { off: 607, high: 28 },
  { off: 622, high: 36 },
  { off: 930, high: 40 },
];
const BATS = [
  { off: 176, up: 92, size: 4.4 },
  { off: 300, up: 78, size: 3 },
  { off: 318, up: 86, size: 3.6 },
  { off: 468, up: 90, size: 2.8 },
  { off: 760, up: 82, size: 3.2 },
];

/** What lies beyond the old house's yard: its gate, graves on a rise, a bare wood, and a chapel without a roof. */
export function graves(look: Look, { bat }: Pick<ReturnType<typeof bats>, "bat">, bareTree: (g: Pen, seed: number, leaves?: number) => void) {
  const { light, tone } = look;
  const pick = dayOrNight(look);
  const [stone, shade, iron] = [pick("#c4c3cd", "#5a5870"), pick("#a5a3b2", "#403f54"), tone(light ? 0.6 : 0.46, light ? [84, 80, 104] : [140, 136, 168])];
  const [hills, ground]: Rgb[] = light ? [[160, 152, 178], [186, 178, 176]] : [[84, 80, 116], [60, 54, 66]];

  /** Two posts and an iron gate, one wing of which hangs off its hinge. 30 wide and 27 high. */
  const gate = (g: Pen) => {
    for (const [x, lean] of [[-14, -0.05], [14, 0.07]]) {
      g.save();
      g.translate(x, 0);
      g.rotate(lean);
      fill(g, stone, "M-2.8 0.6 V-22 H2.8 V0.6 Z M-3.8 -22 h7.6 v-2 h-7.6 z M-2 -26 a2 2 0 1 0 4 0 a2 2 0 1 0 -4 0");
      fill(g, shade, "M.8 0.6 V-22 H2.8 V0.6 Z");
      g.restore();
    }
    line(g, iron, 0.8, "M-11 -.6 V-14 M-8.2 -.6 V-16.4 M-5.4 -.6 V-18 M-2.6 -.6 V-19 M-11.4 -4 H-2 M-11.4 -12.4 Q-6 -14.6 -2 -15.6");
    g.save();
    g.translate(11, -1);
    g.rotate(0.2);
    line(g, iron, 0.8, "M0 0 V-14 M-2.8 0 V-16.4 M-5.6 0 V-18 M-8.4 0 V-19 M.4 -4 H-9 M.4 -12.4 Q-5 -14.6 -9 -15.6");
    g.restore();
  };
  const SHAPES = ["M-3.4 .8 V-7 Q-3.4 -10.6 0 -10.6 Q3.4 -10.6 3.4 -7 V.8 Z", "M-1.1 .8 V-8 H-4 V-10.2 H-1.1 V-13.6 H1.1 V-10.2 H4 V-8 H1.1 V.8 Z", "M-3.2 .8 L-2 -14 L0 -16.4 L2 -14 L3.2 .8 Z"];
  /** What is left of a chapel: one gable with a pointed window, and a corner of its wall. 34 wide and 30 high. */
  const chapel = (g: Pen) => {
    fill(g, shade, "M4 .6 V-13 L7 -11 L10 -14 L13 -8 L17 -7 V.6 Z");
    fill(g, stone, "M-13 .6 V-18 L-4.6 -30 L4 -18 V.6 Z");
    fill(g, pick("#eef0f6", "#141626"), "M-7.4 -5 V-14 Q-7.4 -17.6 -4.6 -20 Q-1.8 -17.6 -1.8 -14 V-5 Z");
    line(g, shade, 0.7, "M-4.6 -20 V-5 M-7.4 -12 H-1.8 M-4.6 -30 V-34 M-6 -32.6 h2.8");
  };

  const lies = (g: Pen, room: NonNullable<Part["room"]>, y: number) => {
    const { ridge, stand, way } = countryBehind(look, room, y);
    const back = ridge([[90, 12, 130], [570, 20, 170], [980, 15, 170], [-280, 12, 200]]);
    const near = ridge([[266, 17, 84], [580, 8, 110], [800, 15, 74]]);
    back.lies(g, hills, light ? 0.2 : 0.24);
    near.lies(g, ground, light ? 0.55 : 0.6);
    way(g, [[-40, 0.6, 1.6], [30, 1, 1.7], [88, 1.6, 1.5], [140, 5, 1], [196, 11, 0.7], [232, 14.6, 0.4]], tone(light ? 0.36 : 0.34, light ? [196, 184, 176] : [120, 110, 124]));
    stand(g, TREES, near.top, ({ off, high }) => {
      g.globalAlpha *= off === 332 ? (light ? 0.56 : 0.8) : light ? 0.34 : 0.52;
      g.translate(0, 1.4);
      g.scale(((off % 2 ? -1 : 1) * high) / 84, high / 80);
      bareTree(g, off, 0);
    });
    stand(g, [{ off: 806 }], near.top, () => {
      g.globalAlpha *= 0.8;
      chapel(g);
    });
    // Mist lies behind the stones, so each stands on the ground.
    stand(g, [{ off: 262 }], near.top, () => haze(g, 0, 0, 58, 2.6, 0, pick("rgb(255,255,255)", "rgb(128,132,168)"), light ? 0.7 : 0.3));
    stand(g, STONES, near.top, ({ shape, size, lean }) => {
      g.rotate(lean);
      g.scale(size, size);
      fill(g, stone, SHAPES[shape]);
      line(g, shade, 0.7, shape === 0 ? "M-1.6 -6.6 h3.2 M-1.6 -4.6 h2.4 M3 -7 V.4" : "M1.4 -7.6 V.4");
    });
    stand(g, [{ off: 92 }], near.top, () => gate(g));
  };
  /** Bats over the graves: they circle, and are back after one `turn`. */
  const moves = (g: Pen, room: NonNullable<Part["room"]>, y: number, turn: number) =>
    countryBehind(look, room, y).stand(g, BATS, () => y, ({ up, size }, i) =>
      bat(g, Math.sin(turn + i * 1.9) * 7, -up + Math.cos(turn + i * 2.7) * 3, size, Math.sin(turn * (5 + (i % 3)) + i * 2.1), (i % 3) * 0.2 - 0.2, light ? tone(0.42) : tone(0.42, [176, 172, 200])));
  return { lies, moves };
}
