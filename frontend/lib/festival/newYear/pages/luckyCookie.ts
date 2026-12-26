import type { MakeOwnPage } from "../../costume";
import { TAU, glow, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { quietQuay } from "./quietQuay";

const SPARROW = 64;
/** The slip of paper: how long and how broad it is, and in how many pieces it is drawn. */
const SLIP = { long: 58, broad: 8.4, pieces: 24 };
/** How far along it the star is, and when it shines a little. */
const STAR = 0.6;
const SHINES = [4, 24, 44] as const;

/** TIL: a fortune cookie has come in two, and a sparrow has found what was in it. */
export const luckyCookie: MakeOwnPage = (look) => {
  const { light } = look;
  const { quay, litter, pick, gold, rose } = quietQuay(look);
  const dark = pick("#3a2f2e", "#231d20");

  /** One half of the cookie: a round wafer folded once and bent over, open along its round edge. It is broken off at the right. */
  const half = (g: Pen) => {
    const [dough, inside] = [pick("#e4b06a", "#c69150"), pick("#b98450", "#8f6742")];
    // The back leaf looks out over the front one, and between them it is hollow.
    fill(g, pick("#d29a52", "#a9783f"), "M6 -7 L9 -13 L5.4 -19 L9.6 -25 L6 -33 C-14 -40 -36 -30 -38 -9 C-38 -4 -35 -1 -31 -1 Z");
    fill(g, inside, "M4 -7 L7 -13 L3.4 -19 L7.6 -25 L4.4 -30.6 C-13 -37 -33 -28 -35.4 -8 L-30 -2 Z");
    fill(g, dough, "M2 -5 L-1.6 -11 L2.4 -16.6 L-2 -22 L1 -27.4 C-14 -32 -31 -24 -34.4 -6 C-34.6 -1 -30 1 -25 .4 C-16 -.6 -9 -5.4 2 -5 Z");
    line(g, pick("#c4904c", "#9c6f3e"), 1.2, "M-4 -9 C-12 -9.6 -20 -8 -27 -4.4");
  };
  /** A sparrow that looks to the right, 45 high. Its beak is a little open. */
  const sparrow = (g: Pen) => {
    line(g, pick("#b98368", "#a5745e"), 1.5, "M-3 -7 V-.6 M4 -7 V-.6 M-5.4 -.4 H1 M1.6 -.4 H8");
    fill(g, pick("#7b573f", "#6b4c39"), "M-13 -15 L-31 -9.6 L-30 -4.6 L-11 -8 Z");
    fill(g, pick("#e3d8ca", "#c4b8ac"), "M-16 -15 C-18 -27 -10 -34 0 -35 C11 -35 18.4 -27 17.4 -18 C16.4 -8.6 8 -5 0 -5 C-8 -5 -14.4 -8 -16 -15 Z");
    fill(g, pick("#a26f49", "#8b5f41"), "M-17 -14.6 C-19 -26 -11 -33 -2 -32 C5 -27 3 -15.4 -6 -11 C-11 -8.4 -16 -9.4 -17 -14.6 Z");
    line(g, pick("#6f4a31", "#523827"), 1.1, "M-13.6 -14.4 C-14 -20 -11.6 -24.6 -8 -27 M-9.4 -13 C-9 -18.4 -7 -22 -4 -25");
    line(g, pick("#f1e6d6", "#d6c8b8"), 1.6, "M-12.4 -20.6 Q-7 -22 -1.6 -18.6");
    fill(g, pick("#f4eee4", "#d8cfc4"), "M-5.4 -34 a11 11 0 1 0 22 0 a11 11 0 1 0 -22 0");
    fill(g, pick("#8f5334", "#7c4a32"), "M-5 -29 C-8.4 -38 -3 -45.6 5.6 -45.4 C11.4 -45.2 15.8 -41.6 16.6 -36.6 C12 -38.4 7.4 -38.2 3.4 -35.4 C.4 -33.2 -2.6 -30.6 -5 -29 Z");
    fill(g, dark, "M16.4 -31.4 C14.4 -26 10 -22.8 5 -22.4 C8.4 -25 9.6 -28.6 12.6 -31.6 Z");
    fill(g, pick("rgba(226,124,104,.5)", "rgba(210,110,96,.45)"), "M1 -30.6 a2.6 2 0 1 0 5.2 0 a2.6 2 0 1 0 -5.2 0");
    fill(g, pick("#5a5458", "#4a464c"), "M15.6 -36.8 Q20 -36.2 24.4 -33 L15.6 -32.6 Z M15.6 -32 L22.6 -31.2 L15.4 -29.6 Z");
  };
  const star = (g: Pen, r: number) => {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const [angle, reach] = [(i / 10) * TAU, i % 2 ? r * 0.45 : r];
      g.lineTo(Math.sin(angle) * reach, -Math.cos(angle) * reach);
    }
    g.closePath();
    g.fillStyle = `rgb(${gold})`;
    g.fill();
  };
  /** The slip in the wind, from the beak at 0, 0 to the right. */
  const slip = (g: Pen, t: number) => {
    const wave = (u: number) => [u * SLIP.long * (1 - u * 0.08), Math.sin(u * 5.4 - (t / 60) * TAU * 14) * 5.4 * u ** 0.8 - u * 19] as const;
    const spots = Array.from({ length: SLIP.pieces + 1 }, (_, i) => wave(i / SLIP.pieces));
    const [bright, dim] = light ? [[255, 253, 246], [226, 218, 208]] : [[240, 230, 210], [170, 160, 152]];
    const paper = g.createLinearGradient(0, 0, spots[SLIP.pieces][0], 0);
    for (let i = 0; i < SLIP.pieces; i++) {
      // Where it goes down it turns away from the light.
      const shade = Math.max(0, Math.min(1, 0.4 + (spots[i + 1][1] - spots[i][1]) * 0.34));
      paper.addColorStop(i / SLIP.pieces, `rgb(${bright.map((v, k) => Math.round(v + (dim[k] - v) * shade))})`);
    }
    // It is as broad everywhere, so its free end turns with the wave.
    const edge = (side: number) => spots.map(([x, y], i) => {
      const [[x1, y1], [x2, y2]] = [spots[Math.max(0, i - 1)], spots[Math.min(SLIP.pieces, i + 1)]];
      const half = (side * SLIP.broad) / 2 / Math.hypot(x2 - x1, y2 - y1);
      return `${(x - (y2 - y1) * half).toFixed(2)} ${(y + (x2 - x1) * half).toFixed(2)}`;
    });
    const outline = `M${[...edge(-1), ...edge(1).toReversed()].join("L")}Z`;
    fill(g, paper, outline);
    if (light) line(g, "rgba(120,100,84,.6)", 0.5, outline);
    const [x, y] = wave(STAR);
    const shines = momentOf(t, SHINES, 1.6, 0.8);
    if (!light && shines > 0.01) glow(g, x, y, 15, gold, 0.5 * shines);
    at(g, x, y, 0, 1 + shines * 0.16, () => star(g, 3.3));
  };

  return {
    beside: {
      view: (g) => {
        quay(g, [], [], { lit: [-92, 1] });
        litter(g, 118, 60, 8, rose);
        at(g, -24, 0, 0, 0.94, () => half(g));
        // The other one has rolled over and lies on its round side.
        at(g, 11, -37, Math.PI + 0.4, 0.94, () => half(g));
        for (const [x, y, r] of [[1, -1, 1.4], [6, -0.8, 1], [-3, -0.6, 0.9]] as const) fill(g, pick("#c98d43", "#9f6c36"), `M${x - r} ${y} L${x} ${y - r * 1.5} L${x + r} ${y} Z`);
      },
      moves: (g, t) => at(g, SPARROW, 0, 0, 1, () => {
        g.scale(-1, 1);
        at(g, 21, -33.4, 0, 1, () => slip(g, t));
        sparrow(g);
        eyes(g, [[9.6, -35.6]], 1.9, blinks(t), dark);
      }),
    },
  };
};
