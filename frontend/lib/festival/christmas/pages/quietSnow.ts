import { firs } from "../../firs";
import { seeded, type Look, type Pen, type Rgb } from "../../look";
import { fill, line } from "../../pen";
import { snowInks } from "../../snow";
import { RIGHT } from "../../vista";
import { warmInk } from "../inks";

/** A fir: where it stands, how tall it is and how near, from 0 to 1. The far ones come first. */
export type Fir = readonly [x: number, h: number, near: number];
/** Where nothing else is any more, a few firs go on, lower and lower, and then there is only the page. */
const LAST: readonly Fir[] = [[-196, 40, 0.7], [-222, 28, 0.5], [-286, 30, 0.5], [-352, 20, 0.36], [-436, 14, 0.24]];
/** The same with fewer of them, for a picture that has little or no wood of its own. */
export const FEW: readonly Fir[] = [[-238, 30, 0.5], [-330, 20, 0.36], [-430, 13, 0.24]];
/** So far to the left the snow lies. */
const SNOW_ENDS = -480;

/** What the quiet pictures have in common: they stand on a thin line of snow among a few firs, and the page is their sky. */
export function quietSnow(look: Look) {
  const { light, tone } = look;
  const { snow, snowEdge } = snowInks(look);
  const { fir } = firs(look);
  const white = light ? "#ffffff" : tone(0.86, snow);
  const edge = light ? tone(0.5, snowEdge) : tone(0.62, [150, 172, 206]);

  const drift = (g: Pen, x: number, w: number, h: number) => fill(g, white, `M${x - w / 2} 1 C${x - w * 0.3} ${1 - h} ${x + w * 0.1} ${1 - h * 1.2} ${x + w / 2} 1 Z`);
  const trees = (g: Pen, wood: readonly Fir[], last = LAST) => {
    const under = g.createLinearGradient(SNOW_ENDS, 0, RIGHT, 0);
    const blue = (alpha: number) => (light ? `rgba(${snowEdge},${alpha * 0.26})` : `rgba(126,148,196,${alpha * 0.3})`);
    for (const [share, alpha] of [[0, 0], [0.4, 0.7], [0.8, 1], [1, 0.7]] as const) under.addColorStop(share, blue(alpha));
    fill(g, under, `M${SNOW_ENDS} 1 C-300 -3 -200 -1 -90 -3.4 C0 -5.4 90 -5 ${RIGHT} -2 V1 Z`);
    const q = seeded(31);
    for (const [x, h, near] of [...last, ...wood]) fir(g, q, x, 0.6, h, (light ? 0.66 : 0.44) * near);
  };
  /** Snow on a roof: `d` is its outline, and `back` the part of it that lies against the page. */
  const roofSnow = (g: Pen, d: string, back: string) => {
    fill(g, white, d);
    line(g, edge, 0.5, back);
  };
  return { white, edge, drift, trees, roofSnow, warm: warmInk(look) as Rgb };
}
