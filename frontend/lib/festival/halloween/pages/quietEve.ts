import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { at, dayOrNight, fill, line } from "../../pen";
import { RIGHT } from "../../vista";
import { bats } from "../bats";
import { halloweenInks } from "../inks";
import { patch } from "../patch";
import { pumpkins } from "../pumpkin";

/** A bare tree: where it is, how tall, and how near, from 0 to 1. The far ones come first. */
export type Bare = readonly [x: number, h: number, near: number];
/** What goes on to the left, lower and lower, until there is only the page. */
export const TAILS = {
  trees: [[-404, 26, 0.3], [-330, 40, 0.4], [-236, 58, 0.6]],
  few: [[-372, 30, 0.34], [-262, 46, 0.5]],
} satisfies Record<string, readonly Bare[]>;
const SOIL_ENDS = -480;

/** What the quiet pictures of Halloween have in common: a thin line of earth, one or two bare trees, some leaves, and the page is the evening over them. */
export function quietEve(look: Look) {
  const { light, tone } = look;
  const { fallen, lamp } = halloweenInks(look);
  const gourds = pumpkins(look);
  const flock = bats(look);
  const { bat } = flock;
  const { bareTree, strewn, soil } = patch(look, false, flock, gourds);
  const pick = dayOrNight(look);
  /** An ink at one strength by day and another by night. */
  const ink = (day: number, night: number, colour: Rgb) => tone(light ? day : night, colour);

  const { burns, shed, glass } = lamplight(look, lamp);
  /** What falls from the one warm light of a picture: on the air around it and, by night, on the ground too. `on` is for one that is brighter at times. */
  const shine = (g: Pen, x: number, y: number, R: number, much = 1, on = 1) => {
    shed(g, x, y, R, 0.34 * much * on, on);
    if (light) return;
    glow(g, x, y, R * 0.42, lamp, 0.34 * much * on);
    haze(g, x, -0.5, R * 1.3, 5, 0, `rgb(${lamp})`, 0.32 * much * on);
  };
  const dark = light ? "#2a2430" : "#17131c";
  /** The floor of a room, for the pictures inside a house. */
  const floor = (g: Pen, [from, to]: readonly [number, number], colour: Rgb) => {
    const across = g.createLinearGradient(from, 0, to, 0);
    for (const [share, much] of [[0, 0], [0.3, 0.5], [0.7, 0.5], [1, 0]] as const) across.addColorStop(share, `rgba(${colour},${much})`);
    g.fillStyle = across;
    g.fillRect(from, -2, to - from, 3);
  };
  /** Draw it first. Leaves lie from `from` to `to`. */
  const eve = (g: Pen, trees: readonly Bare[], tail: readonly Bare[], [from, to, count]: readonly [number, number, number]) => {
    const across = g.createLinearGradient(SOIL_ENDS, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.4, 0.7], [0.85, 1], [1, 0.6]] as const) across.addColorStop(share, `rgba(${soil},${much})`);
    fill(g, across, `M${SOIL_ENDS} 1C-300 -1.4 -200 -.6 -90 -2.4C0 -3 90 -3 ${RIGHT} -1.6V1Z`);
    for (const [x, h, near] of [...tail, ...trees]) at(g, x, 0, 0, h / 80, () => {
      g.globalAlpha = near;
      bareTree(g, Math.round(x * 3 + h), near > 0.7 ? 7 : 0);
      g.globalAlpha = 1;
    });
    strewn(g, from, to, () => 0, 1.4, count, Math.round(to));
  };
  /** One leaf that has come down, flat on something. */
  const leaf = (g: Pen, x: number, y: number, i: number) => {
    const q = seeded(i + 40);
    at(g, x, y, (q() - 0.5) * 0.5, 1, () => {
      fill(g, ink(0.86, 0.78, fallen[i % 4]), "M-4 0Q-1 -2.4 4 -.4Q0 1.6 -4 0Z");
      line(g, ink(0.6, 0.5, fallen[2]), 0.3, "M-5.4 .4Q-1 -.8 3 -.4");
    });
  };
  /** A small web in a corner at x, y, spreading to `side` and down: few threads, and one of them has let go. */
  const web = (g: Pen, x: number, y: number, side: 1 | -1, R: number, colour: string) => {
    const spokes = [[0.1, 1], [0.44, 0.9], [0.8, 0.98], [1.16, 0.84], [1.5, 0.94]] as const;
    const place = (i: number, out: number) => [x + side * Math.cos(spokes[i][0]) * spokes[i][1] * R * out, y + Math.sin(spokes[i][0]) * spokes[i][1] * R * out] as const;
    let way = spokes.map((_, i) => `M${x} ${y}L${place(i, 1).join(" ")}`).join("");
    for (const out of [0.3, 0.52, 0.72, 0.9]) for (let i = 0; i < spokes.length - 1; i++) {
      if (out === 0.9 && i === 2) continue;
      const [[ax, ay], [bx, by]] = [place(i, out), place(i + 1, out)];
      way += `M${ax} ${ay}Q${(ax + bx) / 2 + (x - (ax + bx) / 2) * 0.22} ${(ay + by) / 2 + (y - (ay + by) / 2) * 0.22} ${bx} ${by}`;
    }
    line(g, colour, 0.7, way);
  };
  /** Bats far off, on their way over the whole picture: each with the share of the minute at which it is in the middle, where that is, how large it is, and which way it goes. */
  const flying = (g: Pen, seconds: number, flights: readonly (readonly [middle: number, x: number, y: number, r: number, way: 1 | -1])[]) => {
    for (const [i, [middle, x, y, r, way]] of flights.entries()) {
      const share = (((seconds / 60 - middle + 1.5) % 1) - 0.5) * 2;
      const beats = Math.sin((seconds / 60) * TAU * (84 + 7 * i));
      bat(g, x + way * 330 * share, y + 5 * Math.sin(share * 14 + i) - beats, r, beats, 0.12 * way * Math.cos(share * 14 + i), pick("#bdb6ca", "#4b475d"));
    }
  };
  /** A narrow old house as one path, its foot at x: `w` wide, `h` up to the roof, and the roof as high as `peak`. It leans by `lean`, and so does its chimney. */
  const crooked = ([x, w, h, peak, lean]: readonly number[]) =>
    `M${x} 1L${x + lean} ${-h}H${x + lean - 2}L${x + w * 0.5 + lean * 2} ${-h - peak}L${x + w + lean + 2} ${-h}H${x + w + lean}L${x + w} 1ZM${x + w * 0.68 + lean} ${-h - peak * 0.4}l${2 + lean * 0.5} ${-peak * 0.56 - 5}h4.6l${1 - lean * 0.5} ${peak * 0.56 + 9}Z`;
  return { eve, floor, leaf, flying, web, crooked, pick, ink, dark, lamp, burns, glass, shine, soil, fallen, ...gourds };
}
