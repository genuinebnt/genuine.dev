import { farAway } from "../../far";
import { TAU, haze, seeded, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { dayOrNight, fill, line } from "../../pen";
import { people } from "../../people";
import { RIGHT } from "../../vista";
import { deepInks } from "../inks";
import { life } from "../life";

/** So far to the left the sand goes, and so far up the water of a picture. */
const [SAND_ENDS, SURFACE] = [-440, -124];
/** Where the water begins and ends. */
const WATER = [-345, RIGHT + 46] as const;
/** What is far away under water takes the water's colour. */
const FAR: { day: Rgb; night: Rgb } = { day: [50, 138, 174], night: [82, 146, 214] };
/** The light from above while the sun is low, in the light look and in the dark one: gold on dark water would be mud. */
const LOW_LIGHT: Record<"dawn" | "dusk", { day: Rgb; night: Rgb }> = {
  dawn: { day: [255, 214, 196], night: [176, 196, 244] },
  dusk: { day: [255, 206, 126], night: [236, 160, 190] },
};
/** How far to the left a ray of light has gone when it comes to the ground: at dawn it falls to the other side, at dusk far more aslant. */
const LEAN = { day: 62, dawn: -44, dusk: 112 };

/** What the quiet pictures of the deep have in common. The page is the water: things have the thin blue line and the pale colours of the theme, and stand on sand. */
export function seabed(look: Look) {
  const { light, tone, hour } = look;
  const inks = deepInks(look);
  const pick = dayOrNight(look);
  const { bubble, pebbles, coral: reef, starfish } = life(look);
  const { burns, glass, shed } = lamplight(look, inks.lamp);
  const far = farAway(look, FAR);
  /** One of the theme's inks, as strong as it is on paper by day and under a lamp by night. */
  const wash = (colour: Rgb, day = 0.84, night = 0.64) => tone(light ? day : night, colour);
  const rim = tone(light ? 0.74 : 0.6, inks.line);
  /** The line inside a thing: a seam, a plank, a fold. */
  const soft = tone(light ? 0.4 : 0.34, inks.line);

  const outlined = (g: Pen, colour: string | CanvasGradient, path: string, wide = 0.9) => {
    fill(g, colour, path);
    line(g, rim, wide, path);
  };
  const ball = (g: Pen, colour: string, x: number, y: number, rx: number, ry = rx, turn = 0, wide = 0.9) => {
    oval(g, colour, x, y, rx, ry, turn);
    g.beginPath();
    g.ellipse(x, y, rx, ry, turn, 0, TAU);
    [g.strokeStyle, g.lineWidth] = [rim, wide];
    g.stroke();
  };
  /** An arm, a leg or a pipe: `wide` without its line. */
  const tube = (g: Pen, colour: string, wide: number, path: string) => {
    line(g, rim, wide + 1.7, path);
    line(g, colour, wide, path);
  };
  /** What stays inside a shape: its stripes, or what one sees through it. */
  const within = (g: Pen, shape: string, draw: () => void) => {
    g.save();
    g.clip(new Path2D(shape));
    draw();
    g.restore();
  };

  /**
   * The water far away, a breath of blue that gets thicker towards the ground, and the light that falls into it from above: where each ray comes in, and how wide.
   * By day it is the page that shines through, while the sun is low it is gold or rose, and by night there is none.
   */
  const sea = (g: Pen, rays: readonly (readonly [x: number, wide: number])[]) => {
    const deep = g.createLinearGradient(0, SURFACE, 0, 0);
    const ink = light ? inks.water : [44, 104, 190];
    for (const [share, alpha] of [[0, 0.03], [0.35, 0.1], [1, 0.2]] as const) deep.addColorStop(share, `rgba(${ink},${alpha * (light ? 1 : 1.1)})`);
    g.fillStyle = deep;
    g.fillRect(WATER[0], SURFACE, WATER[1] - WATER[0], -SURFACE);
    const time = hour.rising ? "dawn" : "dusk";
    const lean = LEAN.day + (LEAN[time] - LEAN.day) * hour.warm;
    const falls = (alpha: number, colour: Rgb) => {
      const down = g.createLinearGradient(0, SURFACE, 0, -4);
      for (const [share, much] of [[0, 1], [0.5, 0.72], [1, 0]] as const) down.addColorStop(share, `rgba(${colour},${alpha * much})`);
      // Each ray twice, the second time narrower: so its edge is soft.
      for (const [x, wide] of rays) for (const edge of [0, 0.2]) {
        const [from, to] = [x + wide * edge, x + wide * (1 - edge)];
        fill(g, down, `M${from} ${SURFACE}H${to}L${to + wide * 0.5 * (1 - edge) - lean} -4H${from - lean - wide * 0.3 * (1 - edge)}Z`);
      }
    };
    const daylight = light ? 1 : hour.warm;
    if (!daylight) return;
    g.save();
    g.globalCompositeOperation = "destination-out";
    falls(0.68 * daylight, [0, 0, 0]);
    g.restore();
    if (hour.warm) falls((light ? 0.19 : 0.12) * hour.warm, LOW_LIGHT[time][light ? "day" : "night"]);
  };

  /** How high the sand is at x. */
  const bedAt = (x: number) => -1.9 - Math.sin(x * 0.027 + 2) * 0.8 - Math.sin(x * 0.011) * 0.7;
  /** The sand everything stands on, with the small waves that the water leaves in it. */
  const bed = (g: Pen, seed = 1) => {
    const ends = (colour: Rgb, most: number) => {
      const across = g.createLinearGradient(SAND_ENDS, 0, RIGHT, 0);
      for (const [share, much] of [[0, 0], [0.4, 0.66], [0.86, 1], [1, 0.5]] as const) across.addColorStop(share, `rgba(${colour},${much * most})`);
      return across;
    };
    g.fillStyle = ends(inks.sand, light ? 0.78 : 0.42);
    g.beginPath();
    g.moveTo(SAND_ENDS, 1);
    for (let x = SAND_ENDS; x <= RIGHT; x += 6) g.lineTo(x, bedAt(x));
    g.lineTo(RIGHT, 1);
    g.fill();
    const q = seeded(seed);
    g.strokeStyle = ends(light ? [164, 128, 78] : [176, 190, 222], light ? 0.7 : 0.4);
    g.lineWidth = 0.7;
    g.lineCap = "round";
    const waves = Array.from({ length: 13 }, (_, i) => `M${-300 + i * 40 + 22 * q()} ${-0.2 - 0.5 * q()}q${3 + 2 * q()} -1.1 ${7 + 5 * q()} 0`).join("");
    g.stroke(new Path2D(waves));
  };

  /** A blade of sea grass: `high`, `wide` at its foot, and its tip `sway` to the side. */
  const blade = (g: Pen, colour: string, x: number, y: number, high: number, sway: number, wide = 2.6) => {
    const [bx, by] = [x + sway * 0.16, y - high * 0.52];
    fill(g, colour, `M${x - wide / 2} ${y}Q${bx - wide * 0.62} ${by} ${x + sway} ${y - high}Q${bx + wide * 0.62} ${by} ${x + wide / 2} ${y}Z`);
  };
  /** Bubbles that go up one after the other from x, y, for as long as there is somebody who breathes: `rounds` times a minute each of them starts again. */
  const breath = (g: Pen, t: number, x: number, y: number, high: number, { count = 4, rounds = 12, r = 1.5, sway = 2.4, much = 1 } = {}) => {
    for (let i = 0; i < count; i++) {
      const up = ((t / 60) * rounds + i / count) % 1;
      const shows = much * Math.min(1, up * 8) * Math.min(1, (1 - up) * 4);
      if (shows > 0.02) bubble(g, x + sway * Math.sin(up * 9 + i * 2.1) * up ** 0.6, y - high * up, r * (0.6 + 0.6 * up + 0.24 * (i % 3)), shows);
    }
  };
  /** The one warm light of a picture by night, and what of it lies on the sand. In the light look a lantern or an open door glows by itself, and nothing is round it. */
  const shine = (g: Pen, x: number, y: number, R: number, much = 1, ground = 0) => {
    if (light || much <= 0) return;
    shed(g, x, y, R, 0.36 * much, much);
    haze(g, x, ground - 1, R * 1.1, 4, 0, `rgb(${inks.lamp})`, 0.26 * much);
  };

  return {
    ...inks, light, tone, wash, rim, soft, outlined, ball, tube, within, sea, bed, bedAt, blade, breath, shine, bubble, pebbles, reef, starfish, burns, glass, shed,
    ...far,
    /** Two close tones, a little stronger than elsewhere, for between them and us there is water. */
    pale: tone(light ? 0.23 : 0.2, light ? FAR.day : FAR.night),
    near: tone(light ? 0.34 : 0.3, light ? FAR.day : FAR.night),
    /** The far layer, water and all: that goes on almost to the right end of the picture. */
    behind: (g: Pen, draw: () => void) => far.behind(g, draw, WATER),
    ...people(pick),
    pick,
    /** How warm the light from above is: 1 while the sun is low. */
    warm: hour.warm,
    white: light ? "#ffffff" : tone(0.78, [214, 228, 240]),
    paper: pick("#fffdf6", "#d9d6cc"),
  };
}
export type Seabed = ReturnType<typeof seabed>;
