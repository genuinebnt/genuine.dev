import { farAway } from "../../far";
import { GROUND_ENDS, along } from "../../ground";
import { TAU, glow, haze, seeded, smooth, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, dayOrNight, fill, line } from "../../pen";
import { people, type Place } from "../../people";
import { RIGHT } from "../../vista";
import { signs } from "../signs";

/** What lies far away is in the violet haze of a city that never gets quite dark. */
const FAR: { day: Rgb; night: Rgb } = { day: [104, 98, 164], night: [142, 132, 208] };
/** Where rain comes out of the dark, and for how much of its time a drop falls; for the rest of it, it is a splash. */
const [CLOUDS, FALLING] = [-94, 0.86];

/** What the quiet pictures of the city have in common: it is late, it has rained, and somebody is still awake. The page is the sky here too. The city is full of lights, and so only one of them in each picture has a halo; all others are thin tubes, and by day coloured lines. */
export function stillAwake(look: Look) {
  const { light, tone, ground } = look;
  const { ink, tube, letters } = signs(look);
  const pick = dayOrNight(look);
  /** One of the theme's inks, as strong as it is on paper by day and under a lamp by night. */
  const wash = (colour: Rgb, day = 0.84, night = 0.72) => tone(light ? day : night, colour);
  const rim = tone(light ? 0.74 : 0.56, ink.line);
  const [shell, shellDark] = [light ? "#ffffff" : tone(0.78, [212, 210, 238]), tone(light ? 0.18 : 0.52, ink.wall)];
  const [steel, steelDark] = [tone(light ? 0.34 : 0.44, ink.wall), tone(light ? 0.66 : 0.28, ink.wall)];
  /** The glass of a screen that is off, and what is dark in a thing. */
  const screen = light ? tone(0.86, [44, 42, 70]) : tone(0.12, ink.wall);
  const lamps = lamplight(look, ink.lamp);
  const far = farAway(look, FAR);

  /** A part of something built: its colour, and a thin line round it. */
  const plate = (g: Pen, colour: string, path: string, width = 0.8) => {
    fill(g, colour, path);
    line(g, rim, width, path);
  };
  /** A neon tube along `path`, `on` from 0 to 1. */
  const neonTube = (g: Pen, colour: Rgb, path: string, width = 0.8, on = 1) => tube(g, colour, on, width, () => g.stroke(new Path2D(path)));
  /** A pavement after rain, `deep` from its far edge to us. */
  const street = (g: Pen, deep = 3) => {
    g.fillStyle = along(g, ink.wall, light ? 0.24 : 0.2);
    g.fillRect(GROUND_ENDS, -deep, RIGHT - GROUND_ENDS, deep + 1);
    g.fillStyle = along(g, ink.line, light ? 0.5 : 0.36);
    g.fillRect(GROUND_ENDS, -deep, RIGHT - GROUND_ENDS, 0.7);
  };
  /** The floor of a room: tiles, seen from the side. */
  const floor = (g: Pen) => {
    g.fillStyle = along(g, ink.wall, light ? 0.3 : 0.3);
    g.fillRect(GROUND_ENDS, -2.4, RIGHT - GROUND_ENDS, 3.4);
    g.strokeStyle = along(g, ink.line, light ? 0.6 : 0.42);
    g.lineWidth = 0.7;
    g.stroke(new Path2D(`M${GROUND_ENDS} -2.4H${RIGHT}${Array.from({ length: 20 }, (_, i) => `M${-396 + i * 33} -2.4V1`).join("")}`));
  };
  /** What a light gives back in a wet street: a few short strokes under it that never lie quite still. */
  const shimmer = (g: Pen, colour: Rgb, x: number, wide: number, [y0, y1]: Place, t: number, much = 1) => {
    for (let y = y0, i = 0; y <= y1; y += 1.7, i++) {
      const half = wide * (0.62 + 0.3 * Math.sin((t / 60) * TAU * (14 + i * 3) + i * 2.1)) * (1 - 0.1 * i);
      line(g, `rgba(${colour},${(light ? 0.5 : 0.56) * much * (1 - i * 0.1)})`, 0.9, `M${x - half + Math.sin(i * 2.4) * 2} ${y}h${half * 2}`);
    }
  };
  /** A little rain, few drops and thin ones. `lands` is how high whatever lies under a drop is, and there it splashes. */
  const rain = (g: Pen, t: number, count: number, seed: number, [from, to]: Place, lands: (x: number) => number = () => -1) => {
    const q = seeded(seed);
    const colour = light ? tone(0.74, [70, 88, 168]) : tone(0.5, [190, 204, 255]);
    g.save();
    for (let i = 0; i < count; i++) {
      const [x, falls, late] = [from + (to - from) * ((i + q()) / count), 42 + Math.floor(q() * 26), q()];
      const p = ((t / 60) * falls + late) % 1;
      const foot = lands(x);
      if (p < FALLING) {
        const y = CLOUDS + (foot - CLOUDS) * (p / FALLING);
        g.globalAlpha = 0.62 * smooth(p / 0.25);
        line(g, colour, light ? 0.9 : 0.7, `M${x + (foot - y) * 0.08} ${y}l${0.7} ${-Math.min(light ? 10 : 8, y - CLOUDS)}`);
      } else {
        const k = (p - FALLING) / (1 - FALLING);
        g.globalAlpha = 0.7 * (1 - k);
        line(g, colour, 0.7, `M${x - 1 - 2.4 * k} ${foot - 3 * k}l-.8 -.6M${x + 1 + 2.4 * k} ${foot - 3 * k}l.8 -.6`);
      }
    }
    g.restore();
  };
  /** Rows of small windows far away: `lit` says which are, by their row and their place in it. */
  const farWindows = (g: Pen, [x, y]: Place, [across, down]: Place, [dx, dy]: Place, lit: (row: number, place: number) => boolean, much = 0.36) => {
    for (let row = 0; row < down; row++) for (let place = 0; place < across; place++) {
      g.fillStyle = lamps.burns && lit(row, place) ? far.window(ink.lamp, much) : far.near;
      g.fillRect(x + place * dx, y + row * dy, dx * 0.5, dy * 0.52);
    }
  };
  /** Signs far away: thin coloured lines and no words. By day they are what is left of the night in this city. */
  const farSign = (g: Pen, colour: Rgb, path: string, width = 1.7) => line(g, far.hint(colour, light ? 0.8 : 0.42), width, path);
  /** The shade under something that stands in a street. */
  const shade = (g: Pen, x: number, y: number, half: number) => haze(g, x, y, half, 1.8, 0, light ? "rgb(86,84,124)" : "rgb(2,3,8)", light ? 0.42 : 0.8);
  /** The one light of a picture by night. In the light look what is warm glows by itself, for a round spot would be a sun, and a lamp with a shade has its `falls`; only a `colour` that no sun has is round something there too. */
  const shine = (g: Pen, x: number, y: number, R: number, much = 1, colour?: Rgb) => {
    if (much <= 0) return;
    if (colour && lamps.burns) glow(g, x, y, R, colour, (light ? 0.2 : 0.36) * much);
    else if (!light) lamps.shed(g, x, y, R, 0.42 * much, much);
  };
  /** What a lit window or an open door gives to the dark round it. On light paper it is bright enough by itself, and a round shine in it would be a sun. */
  const spill = (g: Pen, x: number, y: number, R: number, much = 1) => {
    if (!light) shine(g, x, y, R, much);
  };
  /** A small lamp that is only a sign, and lights up nothing. */
  const dot = (g: Pen, colour: Rgb, x: number, y: number, r = 1.2, on = 1) => {
    oval(g, tone(0.36, colour), x, y, r);
    g.save();
    g.globalAlpha *= on;
    oval(g, wash(colour, 1, 1), x, y, r);
    g.restore();
  };
  return { ...lamps, ...far, ...people(pick), ink, light, tone, ground, pick, wash, rim, shell, shellDark, steel, steelDark, screen, plate, neonTube, letters, street, floor, shimmer, rain, farWindows, farSign, shade, shine, spill, dot, at, TAU };
}
export type StillAwake = ReturnType<typeof stillAwake>;
