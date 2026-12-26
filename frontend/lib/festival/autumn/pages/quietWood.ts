import { faces } from "../../faces";
import { farAway } from "../../far";
import { haze, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { at, dayOrNight, fill, line } from "../../pen";
import { RIGHT } from "../../vista";
import { autumnInks } from "../inks";
import { litter } from "../litter";
import { orchard } from "../orchard";
import { wood } from "../wood";

/** So far to the left the ground goes. */
const GROUND_ENDS = -480;
/** What lies far away has the brown of the mist over a stubble field. */
const HAZY: { day: Rgb; night: Rgb } = { day: [128, 112, 84], night: [170, 158, 134] };
/** How far the storm lantern shines. */
const REACH = 46;
/** The glass of the storm lantern, and the bar across it. */
const PANE = "M-3.4 -9.6h6.8l.8 7.6h-8.4z";

/** What the quiet pictures of autumn have in common: a thin line of dry grass, some leaves on it, a storm lantern, people of a few strokes, and the page is their sky. */
export function quietWood(look: Look) {
  const { light, tone } = look;
  const { lamp } = autumnInks(look);
  const fallen = litter(look);
  const { tree } = wood(look);
  const { turf, strewn, lantern: storm } = orchard(look, false, fallen, wood(look));
  const { burns, glass, shed } = lamplight(look, lamp);
  const pick = dayOrNight(look);
  /** An ink at one strength by day and another by night. */
  const ink = (day: number, night: number, colour: Rgb) => tone(light ? day : night, colour);
  const dark = light ? "#33262a" : "#17141c";

  /** The thin line everything stands on: dry grass, or whatever else the ground is there. */
  const ground = (g: Pen, colour: Rgb = turf) => {
    const across = g.createLinearGradient(GROUND_ENDS, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.4, 0.7], [0.85, 1], [1, 0.6]] as const) across.addColorStop(share, `rgba(${colour},${much})`);
    fill(g, across, `M${GROUND_ENDS} 1C-300 -1.4 -200 -.6 -90 -2.4C0 -3 90 -3 ${RIGHT} -1.6V1Z`);
  };
  /** `count` leaves that lie between `from` and `to`. */
  const leavesLie = (g: Pen, from: number, to: number, count: number) => strewn(g, from, to, () => 0, 1, count, Math.round(to));
  /** The one warm light of a picture, from dusk to dawn, and by night what of it lies on the ground. */
  const shine = (g: Pen, x: number, y: number, R: number, much = 1) => {
    if (much <= 0) return;
    shed(g, x, y, R, 0.32 * much, much);
    if (!light) haze(g, x, 0, R * 1.4, 5, 0, `rgb(${lamp})`, 0.36 * much);
  };
  /** The storm lantern of the orchard, 16 high, at x, y. One that hangs or is carried shines on no ground. */
  const lantern = (g: Pen, x: number, y = 0, stands = true) => {
    if (stands) shine(g, x, y - 6, REACH);
    else shed(g, x, y - 6, REACH, 0.32);
    at(g, x, y, 0, 1, () => {
      storm(g, 1);
      if (!light || !burns) return;
      fill(g, glass("", ""), PANE);
      line(g, tone(0.7, [96, 74, 58]), 0.7, "M-4 -5.6H4");
    });
  };
  /** A sleeve or a leg: a stroke with a darker edge. */
  const sleeve = (g: Pen, colour: string, edge: string, wide: number, path: string) => {
    line(g, edge, wide, path);
    line(g, colour, wide - 1, path);
  };
  return {
    light, tone, pick, ink, dark, lamp, burns, glass, shed, ground, leavesLie, shine, lantern, sleeve, tree, ...fallen,
    ...farAway(look, HAZY),
    ...faces(look, { ink, dark, lamp }),
    wood: ink(0.84, 0.62, [176, 126, 84]),
    woodDark: ink(0.88, 0.5, [126, 86, 60]),
  };
}
