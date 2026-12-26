import { cherry } from "../../cherry";
import type { farAway } from "../../far";
import { TAU, type Look, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, dayOrNight, fill, line } from "../../pen";
import { RIGHT } from "../../vista";

/** So far to the left the floor of a room is seen. */
const MATS_FROM = -420;
/** A tree far away: where it stands, and its size; one of size 1 is 80 high. */
export type FarTree = readonly [x: number, size: number];
/** The crown of a cherry tree in clouds, each with its middle and how wide and how high it is; then some flowers in it that one can tell apart. */
const CLOUDS = [[-20, -46, 15, 10], [20, -48, 16, 11], [-9, -61, 16, 12], [11, -64, 14, 11], [1, -50, 15, 11], [30, -41, 8, 6]] as const;
const FLOWERS = [[-24, -48, 2.4], [-13, -56, 2.8], [-6, -68, 2.6], [6, -58, 3], [15, -69, 2.4], [22, -50, 2.8], [-3, -47, 2.4], [32, -42, 2]] as const;

/** What the pictures of spring share, for all of them are in Japan and it is the time of the cherries: the trees far away, the roofs, and what houses are made of. */
export function inJapan(look: Look, { near, hint }: Pick<ReturnType<typeof farAway>, "near" | "hint">) {
  const { light } = look;
  const pick = dayOrNight(look);
  const { pinks } = cherry(look);

  const trunks = (g: Pen, trees: readonly FarTree[]) => trees.forEach(([x, size]) => at(g, x, 0, 0, size, () => {
    line(g, near, 5, "M-1 0 C-3 -12 4 -20 0 -34");
    line(g, near, 3, "M1 -24 C-6 -32 -12 -36 -19 -42 M1 -28 C8 -34 14 -38 24 -42 M0 -34 L2 -52");
  }));
  /** The crowns move a little in the wind, one after the other. They belong to `moves`. */
  const crowns = (g: Pen, beat: number, trees: readonly FarTree[]) => trees.forEach(([x, size], i) => {
    const sways = Math.sin(beat * 7 - i * 1.1);
    at(g, x + 1.5 * sways, 0, 0.012 * sways, size, () => {
      g.scale(i % 2 ? -1 : 1, 1);
      g.fillStyle = hint(pinks.b, light ? 0.46 : 0.28);
      g.beginPath();
      for (const [cx, cy, rx, ry] of CLOUDS) {
        g.moveTo(cx + rx, cy);
        g.ellipse(cx, cy, rx, ry, 0, 0, TAU);
      }
      g.fill();
      for (const [cx, cy, r] of FLOWERS) oval(g, hint(pinks.a, light ? 0.75 : 0.34), cx, cy, r);
    });
  });
  /** A roof of tiles whose eaves swing up a little: its middle, how high the eaves are, half of its width, and how much higher the ridge is. */
  const roof = (g: Pen, ink: string, x: number, y: number, half: number, high: number, ridge = 0.5) => {
    const [top, bends] = [half * ridge, half * (ridge + (1 - ridge) * 0.45)];
    fill(g, ink, `M${x - half} ${y - 1.6} Q${x - bends} ${y - high * 0.3} ${x - top} ${y - high} H${x + top} Q${x + bends} ${y - high * 0.3} ${x + half} ${y - 1.6} L${x + half * 0.94} ${y + 1.4} H${x - half * 0.94} Z M${x - top * 1.1} ${y - high - 1.8} h${top * 2.2} v2.6 h${-top * 2.2} Z`);
  };
  /** A sliding door or window of paper: its left upper corner, its width and height, and into how many panes it is divided. */
  const shoji = (g: Pen, x: number, y: number, w: number, h: number, across: number, down: number, paper = pick("#fdf6e6", "#cdc3b2")) => {
    fill(g, paper, `M${x} ${y} h${w} v${h} h${-w} Z`);
    const bars = [...Array.from({ length: across - 1 }, (_, i) => `M${x + (w * (i + 1)) / across} ${y} v${h}`), ...Array.from({ length: down - 1 }, (_, i) => `M${x} ${y + (h * (i + 1)) / down} h${w}`)];
    line(g, wood, 0.7, bars.join(" "));
    line(g, wood, 1.4, `M${x} ${y} h${w} v${h} h${-w} Z`);
  };
  /** The floor of a room: mats of straw, one beside the other, with a dark seam where they meet. */
  const mats = (g: Pen) => {
    const across = g.createLinearGradient(MATS_FROM, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.4, 0.7], [0.85, 1], [1, 0.6]] as const) across.addColorStop(share, `rgba(${light ? "203,190,138" : "124,116,86"},${much * (light ? 0.8 : 0.6)})`);
    fill(g, across, `M${MATS_FROM} 1 V-2.6 H${RIGHT} V1 Z`);
    for (let x = -276; x < RIGHT; x += 96) line(g, pick("rgba(92,110,84,.6)", "rgba(16,18,20,.7)"), 1.2, `M${x} -2 v3`);
  };
  const wood = pick("#a9775a", "#84614d");
  return {
    trunks, crowns, roof, shoji, mats, wood,
    woodDark: pick("#7a5342", "#644a3f"),
    plaster: pick("#f8ecd8", "#7d7269"),
    tiles: pick("#6f7f99", "#525f76"), tilesLight: pick("#8a99b0", "#65728a"),
  };
}
