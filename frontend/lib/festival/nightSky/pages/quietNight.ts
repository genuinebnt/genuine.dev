import { farAway } from "../../far";
import { glow, haze, smooth, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, dayOrNight } from "../../pen";
import { RIGHT } from "../../vista";
import { nightInks } from "../inks";
import { stars } from "../stars";
import { starFigures } from "./starFigures";

/** So far to the left the ground goes. */
const GROUND_ENDS = -480;
/** What lies far away has the blue of the hour after the sun has gone. */
const BLUE_HOUR: { day: Rgb; night: Rgb } = { day: [92, 108, 158], night: [128, 148, 210] };

/** What the quiet pictures of a night under the stars have in common: they stand on a thin line, and the page is their sky. By day it is the evening before. */
export function quietNight(look: Look) {
  const { light, tone } = look;
  const inks = nightInks(look);
  const { lamp, moonlight } = inks;
  const { burns, glass, shed } = lamplight(look, lamp);
  /** An ink at one strength by day and another by night. */
  const ink = (day: number, night: number, colour: Rgb) => tone(light ? day : night, colour);
  /** The thin line everything stands on: a dark meadow, or whatever else the ground is there. */
  const ground = (g: Pen, colour: Rgb = light ? [160, 178, 186] : [72, 90, 112]) => {
    const across = g.createLinearGradient(GROUND_ENDS, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.4, 0.6], [0.85, 0.9], [1, 0.4]] as const) across.addColorStop(share, `rgba(${colour},${much})`);
    g.fillStyle = across;
    g.fillRect(GROUND_ENDS, -1.4, RIGHT - GROUND_ENDS, 2.4);
  };
  /** The one warm light of a picture, from dusk to dawn, and by night what of it lies on the ground. */
  const shine = (g: Pen, x: number, y: number, R: number, much = 1) => {
    if (much <= 0) return;
    shed(g, x, y, R, 0.3 * much, much);
    if (!light) haze(g, x, 0, R * 1.4, 5, 0, `rgb(${lamp})`, 0.36 * much);
  };
  const [moonInk, moonEdge, seas] = [light ? "#e6ebf6" : `rgb(${moonlight})`, tone(light ? 0.5 : 0.7, light ? [120, 142, 190] : moonlight), light ? "#cbd5e8" : "#d9cfb4"];
  /** The full moon, R large, round 0, 0. */
  const fullMoon = (g: Pen, R: number) => {
    oval(g, moonEdge, 0, 0, R + 0.5);
    oval(g, moonInk, 0, 0, R);
    for (const [x, y, rx, ry] of [[-0.34, -0.3, 0.3, 0.24], [0.26, -0.4, 0.18, 0.14], [0.3, 0.16, 0.26, 0.32], [-0.36, 0.34, 0.16, 0.13]] as const) oval(g, seas, x * R, y * R, rx * R, ry * R);
  };
  const { spark } = stars(look);
  const falls = light ? [214, 156, 44] : [236, 242, 255];
  /** A star that falls from x, y down to the left, `long` far: `p` is from 0 to 1, and its tail comes after it. */
  const fallingStar = (g: Pen, p: number, x: number, y: number, long: number, steep = 0.44) => {
    if (p <= 0 || p >= 1) return;
    const [seen, tail] = [Math.sin(p * Math.PI) ** 0.6, long * 0.62 * smooth(p / 0.4)];
    at(g, x - Math.cos(steep) * long * p, y + Math.sin(steep) * long * p, -steep, 1, () => {
      const thins = g.createLinearGradient(0, 0, tail || 1, 0);
      thins.addColorStop(0, `rgba(${falls},${seen})`);
      thins.addColorStop(1, `rgba(${falls},0)`);
      // Thick at its head, and nothing at its end.
      g.fillStyle = thins;
      g.fill(new Path2D(`M0 -1.2L${tail} 0L0 1.2Z`));
      if (!light) glow(g, 0, 0, 13, [200, 216, 255], 0.4 * seen);
      spark(g, 0, 0, 5.4, `rgb(${falls})`, seen);
    });
  };
  /** What is left of a star that has fallen: a spark of the same light, R large. */
  const glint = (g: Pen, x: number, y: number, R: number, seen: number) => { if (seen > 0) spark(g, x, y, R, `rgb(${falls})`, seen); };
  return {
    ...inks, light, ink, ground, shine, burns, glass, shed, fullMoon, fallingStar, glint,
    ...farAway(look, BLUE_HOUR),
    ...starFigures(look),
    pick: dayOrNight(look),
    wood: ink(0.8, 0.62, [150, 112, 84]),
    woodDark: ink(0.86, 0.48, [112, 80, 62]),
    dark: light ? "#262c44" : "#12141f",
  };
}
