import { SCENE, backdrop } from "./backdrop";
import type { Look, Pen, Rgb } from "./look";

/** What a lamp sheds in the light look, once it is on. */
export const EVENING_LAMP: Rgb = [255, 176, 64];

/** The colours of the air from the top of the sky down to the land, how strong they are, and what they lend to the land. */
export type Air = { top: Rgb; middle: Rgb; low: Rgb; strength: number; tint: Rgb; tinted: number };
export type Airs = { dusk: { day: Air; night: Air }; dawn: { day: Air; night: Air } };

const AIRS: Airs = {
  dusk: {
    day: { top: [160, 178, 228], middle: [240, 192, 190], low: [255, 172, 96], strength: 0.74, tint: [255, 176, 112], tinted: 0.16 },
    night: { top: [52, 54, 112], middle: [146, 74, 124], low: [240, 134, 100], strength: 0.62, tint: [240, 136, 120], tinted: 0.14 },
  },
  dawn: {
    day: { top: [170, 202, 236], middle: [242, 212, 220], low: [255, 206, 160], strength: 0.68, tint: [255, 206, 190], tinted: 0.16 },
    night: { top: [40, 62, 106], middle: [92, 108, 156], low: [236, 172, 146], strength: 0.54, tint: [160, 186, 222], tinted: 0.12 },
  },
};

/**
 * The sky and the light of dawn and dusk (`look.hour`): nothing at any other time. `land` is how far down the land covers the sky, on the
 * scene's sheet. A theme with an air of its own (under water, on parchment) says so in `airs`.
 */
export function twilight(look: Look, land: number, airs: Partial<Airs> = {}) {
  const { light, tone, hour } = look;
  const { aside, stamp, fadeLeft } = backdrop(look);
  const { top, middle, low, strength, tint, tinted } = { ...AIRS, ...airs }[hour.rising ? "dawn" : "dusk"][light ? "day" : "night"];

  /** Goes over the sky and under everything that stands in front of it. */
  const wash = (g: Pen, fade: readonly [from: number, to: number] = [light ? 740 : 770, 1100]) => {
    if (!hour.warm) return;
    g.save();
    g.globalAlpha *= hour.warm;
    stamp(
      g,
      aside((sheet) => {
        const G = sheet.createLinearGradient(0, 0, 0, land);
        G.addColorStop(0, tone(strength * 0.5, top));
        G.addColorStop(0.45, tone(strength * 0.8, middle));
        G.addColorStop(0.85, tone(strength, low));
        G.addColorStop(1, tone(strength * 0.8, low));
        sheet.fillStyle = G;
        sheet.fillRect(SCENE.left, 0, SCENE.width, land + 12);
        fadeLeft(sheet, ...fade);
      }),
    );
    g.restore();
  };

  /** Lends the air's colour to everything already on `g`. */
  const fall = (g: Pen, times = 1) => {
    if (!hour.warm) return;
    g.save();
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = `rgba(${tint},${Math.min(1, tinted * hour.warm * times)})`;
    g.fillRect(SCENE.left, 0, SCENE.width, SCENE.height);
    g.restore();
  };

  /** The low sky on water, ice or a wet street, strongest at its far edge `y` and gone `deep` nearer. */
  const gleam = (g: Pen, x: number, y: number, w: number, deep: number) => {
    if (!hour.warm) return;
    // Orange on blue water is brown: by day it takes the rose of the sky.
    const ink = light ? [255, 206, 200] : low;
    const G = g.createLinearGradient(0, y, 0, y + deep);
    G.addColorStop(0, `rgba(${ink},${0.6 * hour.warm})`);
    G.addColorStop(1, `rgba(${ink},0)`);
    g.save();
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = G;
    g.fillRect(x, y, w, deep);
    g.restore();
  };
  return { wash, fall, gleam };
}
