import { haze, seeded, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { dayOrNight, fill, line } from "../../pen";
import { RIGHT } from "../../vista";
import { winterInks } from "../inks";
import { shore } from "../shore";

/** A birch: where it stands, how tall it is, how near, from 0 to 1, and how far it leans if that matters. The far ones come first. */
export type Birch = readonly [x: number, h: number, near: number, lean?: number];
/**
 * Where nothing else is any more, a few birches go on, lower and lower, and then there is only the page. Each picture has one of these three
 * ends, so that they do not all stand on the same stage; `reeds` are from where to where, how many, and how high.
 */
const LAST: readonly { birches: readonly Birch[]; reeds: readonly (readonly [from: number, to: number, many: number, high: number])[] }[] = [
  { birches: [[-252, 62, 0.72], [-274, 42, 0.6], [-352, 40, 0.5], [-440, 24, 0.34]], reeds: [[-314, -296, 6, 12]] },
  { birches: [[-318, 52, 0.62], [-404, 32, 0.42]], reeds: [[-262, -240, 8, 15], [-356, -342, 4, 10]] },
  { birches: [[-286, 44, 0.6], [-300, 56, 0.66], [-316, 36, 0.52], [-428, 26, 0.36]], reeds: [[-384, -366, 5, 10]] },
];
/** So far to the left the snow lies. */
const SNOW_ENDS = -480;

/** What the quiet pictures have in common: they stand on a thin line of snow among a few birches, and the page is their sky. */
export function birchWood(look: Look) {
  const { light, tone } = look;
  const inks = winterInks(look);
  const { ice, snow } = inks;
  const { birch, reeds } = shore(look);
  const pick = dayOrNight(look);
  // By night less bright than a face, and only its edge is light.
  const white = light ? "#ffffff" : tone(0.5, snow);
  const edge = light ? tone(0.42, ice) : tone(0.72, snow);
  /** The shaded side of something made of snow. */
  const shade = light ? "#e3ecf6" : tone(0.38, snow);
  const warm: Rgb = [255, 198, 120];
  const { glass, shed } = lamplight(look, warm);

  /** Snow lying in a heap, `w` wide and `h` high. */
  const drift = (g: Pen, x: number, w: number, h: number) => {
    const back = `M${x - w / 2} 1 C${x - w * 0.3} ${1 - h} ${x + w * 0.1} ${1 - h * 1.2} ${x + w / 2} 1`;
    fill(g, white, `${back} Z`);
    line(g, edge, 0.5, back);
  };
  /** Snow on top of something: `d` is its outline, and `back` the part of it that lies against the page. */
  const cap = (g: Pen, d: string, back = d) => {
    fill(g, white, d);
    line(g, edge, 0.5, back);
  };
  /** The snow and the wood: draw them first, with the birches of the picture, which of the three ends it has at the far left, and the stretch it has reeds in. */
  const wood = (g: Pen, birches: readonly Birch[], end: 0 | 1 | 2, reed?: readonly [from: number, to: number]) => {
    const across = g.createLinearGradient(SNOW_ENDS, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.4, 0.7], [0.85, 1], [1, 0.6]] as const) across.addColorStop(share, `rgba(${light ? ice : [126, 152, 200]},${much * (light ? 0.24 : 0.34)})`);
    fill(g, across, `M${SNOW_ENDS} 1 C-300 -2.4 -200 -.8 -90 -3 C0 -4.6 90 -4.4 ${RIGHT} -2 V1 Z`);
    const q = seeded(5);
    for (const [x, h, near, lean = (q() - 0.5) * 0.16] of [...LAST[end].birches, ...birches]) {
      g.globalAlpha = near;
      birch(g, q, x, 1, h, Math.min(4, h * 0.052), lean);
      g.globalAlpha = 1;
    }
    for (const [from, to, many, high] of LAST[end].reeds) reeds(g, 24, from, to, () => 0.6, many, high);
    if (reed) reeds(g, 24, reed[0], reed[1], () => 0.6, 8, 20);
  };
  /** A lantern 13 high, its foot at 0, 0: the one warm light of a picture that has no other. On the ground it lies on the snow as well. */
  const lantern = (g: Pen, isOnGround = true) => {
    shed(g, 0, -6, 52, 0.34);
    if (!light && isOnGround) haze(g, 0, 0, 46, 4, 0, `rgb(${warm})`, 0.36);
    fill(g, glass("#e2e9f1", "#ffdf9c"), "M-3 -10 h6 v8.4 h-6 z");
    line(g, pick("#46546c", "#54627c"), 1.1, "M-3.6 -10.2 h7.2 M-4 -.8 h8 M0 -10.6 v-2 M-3 -12 q3 -4 6 0 M-3 -10 v8.6 M3 -10 v8.6");
  };
  return { ...inks, pick, white, edge, shade, warm, wood, drift, cap, lantern };
}
