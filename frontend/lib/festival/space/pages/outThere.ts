import { farAway } from "../../far";
import { GROUND_ENDS, along } from "../../ground";
import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../../look";
import { lamplight, type Mouth } from "../../lowSun";
import { oval } from "../../oval";
import { at, dayOrNight, fill, line } from "../../pen";
import { people, type Place } from "../../people";
import { EVENING_LAMP } from "../../twilight";
import { RIGHT } from "../../vista";
import { spaceInks } from "../inks";

/** What lies far away has the blue of a long distance. */
const FAR: { day: Rgb; night: Rgb } = { day: [92, 108, 160], night: [140, 158, 216] };

/** What the quiet pictures of space have in common. The page is the sky here too. What is of metal has a thin line round it, as in the picture over All articles, and what is soft has none. */
export function outThere(look: Look) {
  const { light, tone, ground, hour } = look;
  const inks = spaceInks(look);
  const pick = dayOrNight(look);
  /** One of the theme's inks, as strong as it is on paper by day and under a lamp by night. */
  const wash = (colour: Rgb, day = 0.86, night = 0.74) => tone(light ? day : night, colour);
  const rim = tone(light ? 0.72 : 0.56, inks.line);
  const [shell, shellDark] = [light ? "#ffffff" : tone(0.8, [206, 216, 234]), tone(light ? 0.17 : 0.52, inks.hull)];
  const [steel, steelDark] = [tone(light ? 0.34 : 0.42, inks.hull), tone(light ? 0.66 : 0.27, inks.hull)];
  const lamps = lamplight(look, inks.lamp);
  const far = farAway(look, FAR);

  /** A part of something built: its colour, and a thin line round it. */
  const plate = (g: Pen, colour: string, path: string, width = 0.8) => {
    fill(g, colour, path);
    line(g, rim, width, path);
  };
  /** The dust of a moon, low and never quite even, with a few holes in it: where each one is, and how wide. */
  const dust = (g: Pen, holes: readonly Place[]) => {
    const colour = light ? inks.sand : inks.hull;
    const top = (x: number) => -1.8 - Math.sin(x * 0.031 + 1) * 0.7 - Math.sin(x * 0.012) * 0.8;
    g.fillStyle = along(g, colour, light ? 0.72 : 0.44);
    g.beginPath();
    g.moveTo(GROUND_ENDS, 1);
    for (let x = GROUND_ENDS; x <= RIGHT; x += 5) g.lineTo(x, top(x));
    g.lineTo(RIGHT, 1);
    g.fill();
    for (const [x, r] of holes) {
      oval(g, tone(light ? 0.4 : 0.16, colour), x, -0.6, r, Math.min(1.5, r * 0.18));
      line(g, tone(light ? 0.72 : 0.6, colour), 0.6, `M${x - r} -.5A${r} ${Math.min(1.5, r * 0.18)} 0 0 0 ${x + r} -.5`);
    }
  };
  /** The floor of the station: long plates, screwed down. */
  const deck = (g: Pen) => {
    g.fillStyle = along(g, inks.hull, light ? 0.3 : 0.36);
    g.fillRect(GROUND_ENDS, -2.4, RIGHT - GROUND_ENDS, 3.4);
    g.strokeStyle = along(g, inks.line, light ? 0.7 : 0.5);
    g.lineWidth = 0.7;
    g.stroke(new Path2D(`M${GROUND_ENDS} -2.4H${RIGHT}M-352 -2.4V1M-262 -2.4V1M-172 -2.4V1M-82 -2.4V1M8 -2.4V1M98 -2.4V1M188 -2.4V1`));
  };
  const starInk = light ? tone(0.42, inks.blue) : "#e6ecff";
  /** Some stars in the space between two corners. They stand still, and so they are only there where the page is dark, or behind a glass. */
  const stars = (g: Pen, [x0, y0]: Place, [x1, y1]: Place, count: number, seed: number, much = 1) => {
    const q = seeded(seed);
    g.save();
    for (let i = 0; i < count; i++) {
      g.globalAlpha = much * (0.3 + 0.6 * q());
      oval(g, starInk, x0 + q() * (x1 - x0), y0 + q() * (y1 - y0), 0.35 + q() ** 3 * 0.7);
    }
    g.restore();
  };
  /** By day one hardly sees where one is: a few larger stars with four points, in a pale blue. */
  const dayStars = (g: Pen, places: readonly (readonly [x: number, y: number, r: number])[]) => {
    if (!light) return;
    for (const [x, y, r] of places) at(g, x, y, 0, r, () => fill(g, tone(0.34, inks.blue), "M0 -1Q.16 -.16 1 0Q.16 .16 0 1Q-.16 .16 -1 0Q-.16 -.16 0 -1Z"));
  };
  /** And a planet with a ring round it, as pale as they are. */
  const dayPlanet = (g: Pen, x: number, y: number, R: number) => {
    if (!light) return;
    at(g, x, y, -0.3, R, () => {
      const ring = (from: number, to: number) => {
        g.strokeStyle = tone(0.36, inks.blue);
        g.lineWidth = 0.2;
        g.beginPath();
        g.ellipse(0, 0, 1.75, 0.46, 0, from, to);
        g.stroke();
      };
      ring(Math.PI, TAU);
      oval(g, tone(0.22, inks.blue), 0, 0, 1);
      ring(0, Math.PI);
    });
  };
  /** What one sees through the glass of a window: a deep blue by night, and by day no more than a breath of it. */
  const space = light ? tone(0.13, inks.blue) : tone(0.13, [74, 92, 190]);
  /** A window in the wall of the station. `path` is its glass, and `outside` draws what is behind that. */
  const pane = (g: Pen, path: string, outside: () => void) => {
    fill(g, space, path);
    g.save();
    g.clip(new Path2D(path));
    outside();
    g.restore();
  };
  /** At dawn and at dusk there is no red sky out here. There is a bright edge on what is far away, on the side of the light. */
  const brightEdge = (g: Pen, x: number, y: number, R: number, from: number, to: number) => {
    if (!hour.warm) return;
    g.save();
    g.strokeStyle = `rgba(${EVENING_LAMP},${0.9 * hour.warm})`;
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(x, y, R - 0.7, from, to);
    g.stroke();
    g.restore();
  };
  /** A small lamp that is only a sign, and lights up nothing. */
  const sign = (g: Pen, colour: Rgb, x: number, y: number, r = 1.2, on = 1) => {
    oval(g, tone(0.4, colour), x, y, r);
    g.globalAlpha = on;
    oval(g, wash(colour, 1, 1), x, y, r);
    g.globalAlpha = 1;
  };
  /** The one light of a picture, from dusk to dawn, and what of it lies on the floor under it. In the light look it only falls out of the `mouth` of the lamp, if that has a shade. */
  const shine = (g: Pen, x: number, y: number, R: number, much = 1, mouth?: Mouth) => {
    if (much <= 0) return;
    if (light) return void (mouth && lamps.falls(g, x, mouth, -0.6, much));
    lamps.shed(g, x, y, R, 0.42 * much, much);
    at(g, x, -0.6, 0, 1, () => { g.scale(1, 0.1); glow(g, 0, 0, R, inks.lamp, 0.3 * much); });
  };
  return { ...inks, ...lamps, ...far, ...people(pick), light, tone, ground, pick, wash, rim, shell, shellDark, steel, steelDark, plate, dust, deck, stars, dayStars, dayPlanet, starInk, space, pane, brightEdge, sign, shine, TAU };
}
export type OutThere = ReturnType<typeof outThere>;
