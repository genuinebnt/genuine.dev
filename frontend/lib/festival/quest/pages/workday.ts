import { faces, type Mood } from "../../faces";
import { farAway } from "../../far";
import { TAU, haze, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { at, dayOrNight, fill, line } from "../../pen";
import { RIGHT } from "../../vista";
import { icons } from "../icons";
import { things } from "../things";

/** So far to the left the ground goes. */
const GROUND_ENDS = -480;
/** What lies far away has the grey-green of hills behind which it rains. */
const HAZY: { day: Rgb; night: Rgb } = { day: [98, 112, 104], night: [150, 166, 156] };
/** How far the lantern shines, and how much larger it is than the one at the edge of a card. */
const [REACH, LANTERN] = [50, 1.4];

export type Place = readonly [x: number, y: number];
/** A soft way through some places, as `count` places to each of them. */
export const softly = (places: readonly Place[], count = 8): Place[] => {
  const near = (i: number) => places[Math.max(0, Math.min(places.length - 1, i))];
  const between = (i: number, k: number, axis: 0 | 1) => {
    const [a, b, c, d] = [near(i - 1)[axis], near(i)[axis], near(i + 1)[axis], near(i + 2)[axis]];
    return 0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k * k + (3 * b - a - 3 * c + d) * k ** 3);
  };
  return Array.from({ length: (places.length - 1) * count + 1 }, (_, n) => {
    const i = Math.min(places.length - 2, Math.floor(n / count));
    return [between(i, n / count - i, 0), between(i, n / count - i, 1)] as const;
  });
};
/** The same as the path of a pen. */
export const drawn = (places: readonly Place[]) => `M${places.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L")}`;

/**
 * What the pictures of the quest have in common, where giants, dragons and spells have an ordinary working day: everything has the map-maker's brown line round it, by
 * night a line like old paper, a thin wash of colour in it, and stands on a strip of meadow. The page is its sky.
 */
export function workday(look: Look) {
  const { light, tone } = look;
  const icon = icons(look);
  const inks = icon.ink;
  const { burns, glass, shed } = lamplight(look, inks.lamp);
  const { grass, lantern: hung } = things(look, icon);
  /** An ink at one strength by day and another by night. */
  const ink = (day: number, night: number, colour: Rgb) => tone(light ? day : night, colour);
  const wash = (colour: Rgb, much = 0.86) => ink(much, much * 0.68, colour);
  const edge = ink(0.8, 0.62, inks.line);
  /** The line inside a thing: a seam, a plank, the hatching on its dark side. */
  const soft = ink(0.44, 0.36, inks.line);
  const dark = light ? "#33271f" : "#14110f";

  /** A shape and the line round it. */
  const inked = (g: Pen, colour: string, path: string, wide = 0.9) => {
    fill(g, colour, path);
    line(g, edge, wide, path);
  };
  /** The same for something round. */
  const round = (g: Pen, colour: string, x: number, y: number, rx: number, ry = rx, turn = 0, wide = 0.9) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, turn, 0, TAU);
    g.fillStyle = colour;
    g.fill();
    g.strokeStyle = edge;
    g.lineWidth = wide;
    g.stroke();
  };
  /** An arm, a leg or a neck: `wide` without its line. */
  const limb = (g: Pen, colour: string, wide: number, path: string) => {
    line(g, edge, wide + 1.7, path);
    line(g, colour, wide, path);
  };
  /** Lines that stay inside a shape: stripes, seams, hatching. */
  const inside = (g: Pen, shape: string, draw: () => void) => {
    g.save();
    g.clip(new Path2D(shape));
    draw();
    g.restore();
  };

  /** The strip of meadow everything stands on, or whatever else the ground is there. */
  const ground = (g: Pen, colour: Rgb = light ? [164, 190, 154] : [58, 82, 64]) => {
    const across = g.createLinearGradient(GROUND_ENDS, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.4, 0.7], [0.85, 1], [1, 0.6]] as const) across.addColorStop(share, `rgba(${colour},${much})`);
    fill(g, across, `M${GROUND_ENDS} 1C-300 -1.4 -200 -.6 -90 -2.4C0 -3 90 -3 ${RIGHT} -1.6V1Z`);
  };
  /** The one warm light of a picture by night, and what of it lies on the ground. In the light look a lantern, a candle or a fire glows in its own glass or flame, and nothing is round it. */
  const shine = (g: Pen, x: number, y: number, R: number, much = 1) => {
    if (light || much <= 0) return;
    shed(g, x, y, R, 0.32 * much, much);
    haze(g, x, 0, R * 1.4, 5, 0, `rgb(${inks.lamp})`, 0.34 * much);
  };
  /** The lantern that every traveller has, 20 high, at x, y. */
  const lantern = (g: Pen, x: number, y = 0, stands = true) => {
    if (stands) shine(g, x, y - 8, REACH);
    else if (!light) shed(g, x, y - 8, REACH, 0.32);
    hung(g, x, y, LANTERN, burns ? 1 : 0, !light);
  };

  const { skinOf, hairOf, warmEdge, face } = faces(look, { ink, dark, lamp: inks.lamp });
  /** A head with a face on it, round 0, 0, and the map-maker's line round both. Hair and hats are the picture's own. */
  const head = (g: Pen, skin: ReturnType<typeof skinOf>, brows: string, mood: Mood) => {
    at(g, 0, 0, 0, 1.1, () => face(g, { skin: edge, shade: edge, ear: edge }, edge, mood));
    return face(g, skin, brows, mood);
  };

  return {
    inks, light, tone, ink, wash, edge, soft, dark, inked, round, limb, inside, ground, grass, shine, lantern, burns, glass, shed, skinOf, hairOf, warmEdge, head,
    ...farAway(look, HAZY),
    pick: dayOrNight(look),
    white: ink(0.98, 0.72, [250, 244, 230]),
    whiteDark: ink(0.9, 0.56, [222, 212, 194]),
  };
}
