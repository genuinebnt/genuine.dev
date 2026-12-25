import { kit } from "../kit";
import type { Look, Pen, Rgb } from "../look";

export const mix = (a: Rgb, b: Rgb, share: number): Rgb => a.map((v, i) => v + (b[i] - v) * share);

/** The colours of the megacity: blue steel in brown air, with one loud yellow, and red only where something warns. */
export function megaInks(look: Look) {
  const { light, tone } = look;
  const pick = <T>(day: T, night: T): T => (light ? day : night);
  const ink = {
    steel: pick([86, 106, 134], [92, 128, 166]),
    line: pick([44, 54, 78], [172, 200, 224]),
    /** What the air far away is made of. */
    smog: pick([226, 208, 206], [138, 82, 104]),
    glare: pick([255, 206, 150], [255, 138, 84]),
    sign: pick([232, 182, 0], [252, 224, 60]),
    red: pick([208, 60, 48], [255, 88, 74]),
    cyan: pick([14, 146, 170], [92, 228, 242]),
    violet: pick([122, 92, 200], [172, 144, 255]),
    green: pick([52, 148, 92], [104, 226, 150]),
    sand: pick([222, 176, 122], [150, 112, 92]),
    rust: pick([186, 104, 62], [196, 112, 78]),
    cloth: pick([232, 226, 214], [206, 212, 222]),
    skin: pick([198, 142, 110], [176, 128, 104]),
    lamp: [255, 208, 138],
  } satisfies Record<string, Rgb>;
  const pens = kit(look, ink.line);
  /** A colour of the city, on this page. */
  const c = (colour: Rgb, day = 0.8, night = day) => tone(light ? day : night, colour);
  /** Light of a colour: by day it is paint. */
  const shine = (colour: Rgb, alpha: number) => `rgba(${colour},${alpha})`;
  const box = (g: Pen, x: number, y: number, w: number, h: number, colour: string) => {
    g.fillStyle = colour;
    g.fillRect(x, y, w, h);
  };
  return { look, light, tone, pick, ink, pens, c, shine, box };
}
export type Mega = ReturnType<typeof megaInks>;
