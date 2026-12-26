import { TAU, haze, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, dayOrNight, fill, line } from "../../pen";
import { streetLamp } from "../../streetLamp";
import { RIGHT } from "../../vista";
import { valentineInks } from "../inks";
import { roses } from "../roses";

/** So far to the left the path goes. */
const PATH_ENDS = -480;

/** What the quiet pictures have in common: they stand on a thin line, and the page is their sky. */
export function quietPark(look: Look) {
  const { light, tone } = look;
  const inks = valentineInks(look);
  const { lamp, petals: reds } = inks;
  const { heart, leaflet } = roses(look);
  const lampPost = streetLamp(look, lamp);
  const { burns, glass, shed } = lamplight(look, lamp);
  /** An ink at one strength by day and another by night. */
  const ink = (day: number, night: number, colour: Rgb) => tone(light ? day : night, colour);

  /** The thin line everything stands on: clay, or whatever else the ground is there. */
  const ground = (g: Pen, colour: Rgb = light ? [214, 184, 172] : [128, 98, 104]) => {
    const path = g.createLinearGradient(PATH_ENDS, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.4, 0.6], [0.85, 0.85], [1, 0.4]] as const) path.addColorStop(share, `rgba(${colour},${much})`);
    g.fillStyle = path;
    g.fillRect(PATH_ENDS, -1.4, RIGHT - PATH_ENDS, 2.4);
  };
  /** The one warm light of a picture, from dusk to dawn: its glow, and by night what lies of it on the ground. */
  const shine = (g: Pen, x: number, y: number, R: number, much = 1) => {
    if (much <= 0) return;
    shed(g, x, y, R, 0.3 * much);
    if (!light) haze(g, x, 0, R * 1.4, 5, 0, `rgb(${lamp})`, 0.36 * much);
  };
  /** The park's street lamp, where it is the one light. It stands so near that its light, 50 to each side, reaches whoever is there. */
  const lampAt = (g: Pen, x: number) => {
    shine(g, x, -45, 50, 0.75);
    at(g, x, 0, 0, 1, () => lampPost(g));
  };
  /** A small lantern that hangs from 0, 0, for a picture that has no lamp: 15 high, and lit from dusk to dawn. */
  const lantern = (g: Pen) => {
    const iron = tone(light ? 0.78 : 0.5, light ? [58, 66, 84] : [150, 160, 184]);
    shed(g, 0, 9, 23, 0.36);
    line(g, iron, 0.9, "M0 0V2.4M-2.4 4.4Q0 .6 2.4 4.4");
    fill(g, glass("#e6edf5", "#ffe3a6"), "M-3.8 6H3.8L3.2 13.6H-3.2Z");
    fill(g, iron, "M-4.8 6.2L-2.6 3.8H2.6L4.8 6.2ZM-4.2 13.2H4.2V15H-4.2Z");
  };
  const [red, redLight, redDark] = [ink(0.98, 0.8, [206, 24, 50]), ink(0.96, 0.82, [234, 62, 80]), ink(0.96, 0.7, [138, 8, 34])];
  /** A red rose from its front, `r` large: five petals, a few more in the middle, and the line round which all of it is wound. */
  const rose = (g: Pen, x: number, y: number, r: number, turn = 0) => at(g, x, y, turn, r, () => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      oval(g, red, 0.46 * Math.cos(a), 0.46 * Math.sin(a), 0.56);
    }
    oval(g, redLight, -0.06, -0.08, 0.56, 0.5);
    line(g, redDark, 0.13, "M-.06 -.06C.14 -.26 .34 .02 .1 .2C-.2 .4 -.5 .1 -.36 -.22C-.2 -.6 .36 -.6 .56 -.2M.66 .1C.6 .5 .2 .74 -.2 .66M-.56 .4C-.8 .1 -.8 -.3 -.5 -.6");
  });
  const [pink, rosy, deep] = [ink(0.9, 0.84, [238, 138, 128]), ink(0.92, 0.82, [222, 98, 104]), ink(0.94, 0.7, [190, 66, 84])];
  /** The flower of a tulip, 18 high, its stem's end at 0, 0. `open` is from 0 to 1. */
  const tulipHead = (g: Pen, open: number) => {
    fill(g, deep, `M0 0C${-7 - open * 2} -2 ${-6 - open * 4} -11 ${-2 - open * 4} ${-18 - open}Q0 -14 0 -12Q0 -14 ${2 + open * 4} ${-18 - open}C${6 + open * 4} -11 ${7 + open * 2} -2 0 0Z`);
    fill(g, rosy, `M0 1C${-9 - open} 0 ${-8 - open * 3} -10 ${-3.6 - open * 7} ${-16.6 - open}C${-1 - open} -11 .6 -6 0 1ZM0 1C${9 + open} 0 ${8 + open * 3} -10 ${3.6 + open * 7} ${-16.6 - open}C${1 + open} -11 -.6 -6 0 1Z`);
    fill(g, pink, "M0 1C-6 -1 -6 -10 0 -17C6 -10 6 -1 0 1Z");
  };
  return {
    lamp, burns, reds, heart, rose, leaflet, tulipHead, ground, shed, shine, glass, lampAt, lantern, ink,
    pick: dayOrNight(look),
    wood: ink(0.8, 0.66, [150, 106, 78]),
    woodDark: ink(0.86, 0.5, [116, 78, 58]),
    /** The thin line round what is white, so that one sees it on a white page. */
    edge: tone(light ? 0.46 : 0.4, [160, 116, 120]),
    dark: light ? "#2c2a38" : "#15131a",
    blush: "rgba(224,110,110,.4)",
  };
}
