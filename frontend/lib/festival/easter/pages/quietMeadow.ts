import { glow, haze, seeded, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, dayOrNight, fill, line } from "../../pen";
import { RIGHT } from "../../vista";
import { easterInks } from "../inks";
import { meadow } from "../meadow";

/** So far to the left the grass goes. */
const GRASS_ENDS = -480;
const LAMP: Rgb = [255, 202, 124];

/** What the quiet pictures have in common: many stand on a thin line of meadow, the page is their sky, and by night each has one warm light. */
export function quietMeadow(look: Look) {
  const { light, tone } = look;
  const { paints, grass } = easterInks(look);
  const { blades, daisy } = meadow(look);
  const pick = dayOrNight(look);
  const { burns, shed } = lamplight(look, LAMP);
  /** An ink at one strength by day and another by night. */
  const ink = (day: number, night: number, colour: Rgb) => tone(light ? day : night, colour);
  /** Daisies in the grass, `n` round `x`. */
  const daisies = (g: Pen, x: number, w: number, n: number, near = 1) => {
    const q = seeded(Math.round(x) + 300);
    for (let i = 0; i < n; i++) daisy(g, x + (n > 1 ? i / (n - 1) - 0.5 : 0) * w + (q() - 0.5) * 5, 1, 4 + q() * 3.4, 2.4, q, 0, near);
  };
  /** The meadow: draw it right after what is far away. */
  const grassland = (g: Pen) => {
    const along = g.createLinearGradient(GRASS_ENDS, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.4, 0.5], [0.85, 0.7], [1, 0.3]] as const) along.addColorStop(share, `rgba(${grass},${much * (light ? 0.7 : 0.6)})`);
    fill(g, along, `M${GRASS_ENDS} 1C-300 -1.6 -200 -.6 -90 -2C0 -2.8 90 -2.6 ${RIGHT} -1.4V1Z`);
    const q = seeded(77);
    for (let x = GRASS_ENDS + 60; x < RIGHT - 6; x += 9 + q() * 20) blades(g, x, 0, 3, 3.6 + q() * 2.4, q, 0.3 + 0.7 * ((x - GRASS_ENDS) / (RIGHT - GRASS_ENDS)) ** 1.6);
    daisies(g, -262, 60, 3, 0.6);
  };
  /** The colour of a glass or of a window: `out` when nothing burns behind it, and `byNight`. At dusk one is lit in the light look too. */
  const lit = (out: string, byNight: string) => {
    if (!burns) return out;
    return light ? "#ffcf74" : byNight;
  };
  /** What falls from the one warm light of a picture: on the air around it, and by night on the ground too. */
  const shine = (g: Pen, x: number, y: number, R: number, much = 1) => {
    shed(g, x, y, R, 0.32 * much);
    if (light) return;
    glow(g, x, y, R * 0.42, LAMP, 0.38 * much);
    haze(g, x, -0.5, R * 1.3, 5, 0, `rgb(${LAMP})`, 0.3 * much);
  };
  /** Easter's own light: a jam jar on a wire with a candle in it. It hangs from 0, 0 and is 21 high. */
  const jar = (g: Pen, flickers = 0) => {
    const wire = ink(0.7, 0.56, [120, 122, 134]);
    const glass = "M-5 8.4C-6.4 9.4 -6.6 10.4 -6.6 12V18.6Q-6.6 21 -4.4 21H4.4Q6.6 21 6.6 18.6V12C6.6 10.4 6.4 9.4 5 8.4Z";
    line(g, wire, 0.8, "M-5.2 7.6C-5.4 2.6 -2 0 0 0C2 0 5.4 2.6 5.2 7.6");
    fill(g, lit("#e4eef2", "#f2c069"), glass);
    if (burns) oval(g, "#ffe9b8", 0, 13.6, 4.4, 4.8);
    fill(g, pick("#fffaf0", "#fff6dc"), "M-2.3 15.4H2.3V20H-2.3Z");
    if (!burns) line(g, wire, 0.6, "M0 15.4V13.6");
    else at(g, 0, 15.2, 0.1 * flickers, 1, () => fill(g, "#f08c2e", "M0 0C-2 -.4 -1.8 -2.8 0 -5.4C1.8 -2.8 2 -.4 0 0Z"));
    line(g, ink(0.42, 0.7, burns ? [214, 160, 96] : [120, 140, 156]), 0.6, glass);
    line(g, wire, 1.5, "M-5.2 8H5.2");
  };
  /** A stick of sugar with a bend, its foot at 0, 0 and `h` high: white, with a stripe of its own colour. */
  const cane = (g: Pen, h: number, colour: Rgb) => {
    const stick = `M0 0V${-h + 3}Q0 ${-h} 3 ${-h}T5.6 ${-h + 3.4}`;
    line(g, tone(light ? 0.44 : 0.4, [140, 136, 128]), 3.1, stick);
    line(g, pick("#fffaf3", "#e6ddd6"), 2.5, stick);
    const stripes = Array.from({ length: Math.floor((h - 3) / 3) }, (_, i) => `M-1 ${-0.4 - i * 3}L1 ${-1.9 - i * 3}`).join("");
    line(g, ink(0.96, 0.86, colour), 1.2, `${stripes}M1.4 ${-h + 1.3}L2.6 ${-h - 0.9}M4 ${-h - 0.6}L4.4 ${-h + 1.8}`);
  };
  return {
    cane, lamp: LAMP, burns, lit, paints, grass, blades, daisy, daisies, grassland, shine, jar, ink, pick,
    leaf: ink(0.82, 0.66, light ? [98, 146, 92] : [124, 166, 112]),
    leafDark: ink(0.9, 0.5, light ? [76, 122, 80] : [98, 138, 94]),
    wood: ink(0.78, 0.62, [170, 126, 92]),
    woodDark: ink(0.86, 0.5, [130, 92, 68]),
    /** The thin line round what is white, so that one sees it on a white page. */
    edge: tone(light ? 0.44 : 0.4, [140, 136, 128]),
    dark: light ? "#2e2a30" : "#15131a",
    blush: "rgba(228,122,112,.42)",
  };
}
