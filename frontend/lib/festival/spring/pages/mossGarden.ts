import { cherry } from "../../cherry";
import { seeded, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { dayOrNight, fill, line } from "../../pen";
import { RIGHT } from "../../vista";
import { springInks } from "../inks";

/** So far to the left the moss goes. */
const MOSS_ENDS = -480;

/** What the quiet pictures of spring have in common: they stand on a thin line of moss, and the page is their sky. */
export function mossGarden(look: Look) {
  const { light, tone } = look;
  const { vermilion, lamp: warm } = springInks(look);
  const { petal, blossom, pinks } = cherry(look);
  const { shed, glass } = lamplight(look, warm);
  const pick = dayOrNight(look);
  const [leaf, moss]: Rgb[] = light ? [[118, 158, 96], [150, 172, 112]] : [[136, 168, 118], [112, 136, 92]];
  const [stone, stoneDark] = [pick("#bcc2c1", "#69717b"), pick("#a3abab", "#565e69")];

  /** Petals that have come down, `n` of them round `x`. */
  const petals = (g: Pen, x: number, w: number, n: number) => {
    const q = seeded(Math.round(x) + 900);
    for (let i = 0; i < n; i++) petal(g, x + (q() + q() - 1) * w * 0.5, -0.8 - q() * 0.8, (q() - 0.5) * 0.7, 3.6 + q() * 1.6, light ? 0.5 : -0.5, light ? 1 : 0.8);
  };
  /** The garden itself, or what one sees of it beside a title: a line of moss that ends where the page begins. Draw it first. */
  const garden = (g: Pen) => {
    const across = g.createLinearGradient(MOSS_ENDS, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.4, 0.7], [0.85, 1], [1, 0.6]] as const) across.addColorStop(share, `rgba(${moss},${much * (light ? 0.62 : 0.5)})`);
    fill(g, across, `M${MOSS_ENDS} 1 C-300 -2 -200 -.8 -90 -2.6 C0 -3.6 90 -3.4 ${RIGHT} -1.8 V1 Z`);
  };
  /** A paper lantern, 17 high and hanging from 0, 0: the one warm light of a picture that has no other. */
  const lamp = (g: Pen, reach = 48) => {
    shed(g, 0, 9, reach, 0.4);
    fill(g, glass("#fbe6cf", "#ffd9a0"), "M-2.6 2 C-8 6 -8 12 -2.6 16 H2.6 C8 12 8 6 2.6 2 Z");
    line(g, pick("rgba(196,120,84,.5)", "rgba(190,110,60,.5)"), 0.5, "M-5.4 5.6 Q0 6.8 5.4 5.6 M-6.4 9 Q0 10.2 6.4 9 M-5.4 12.4 Q0 13.6 5.4 12.4");
    fill(g, tone(light ? 0.9 : 0.74, vermilion), "M-2.9 .6 h5.8 v1.9 h-5.8 z M-2.9 15.4 h5.8 v1.9 h-5.8 z");
  };
  return { pick, garden, petals, petal, blossom, lamp, vermilion, warm, leaf, moss, pinks, stone, stoneDark };
}
