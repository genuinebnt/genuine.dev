import { SCENE, backdrop } from "./backdrop";
import type { Look, Pen, Rgb } from "./look";

/** What a lamp sheds in the light look, once it is on: paler than the sky of dusk behind it, or its light looks like smoke. */
export const EVENING_LAMP: Rgb = [255, 218, 138];

/** The colours of the air from the top of the sky down to the land, and how strong they are. */
export type Air = { top: Rgb; middle: Rgb; low: Rgb; strength: number };
export type Airs = { dusk: { day: Air; night: Air }; dawn: { day: Air; night: Air } };

const AIRS: Airs = {
  dusk: {
    day: { top: [160, 178, 228], middle: [240, 192, 190], low: [255, 172, 96], strength: 0.74 },
    night: { top: [52, 54, 112], middle: [146, 74, 124], low: [240, 134, 100], strength: 0.62 },
  },
  dawn: {
    day: { top: [170, 202, 236], middle: [242, 212, 220], low: [255, 206, 160], strength: 0.68 },
    night: { top: [40, 62, 106], middle: [92, 108, 156], low: [236, 172, 146], strength: 0.54 },
  },
};

/** What the low sun lends to everything it shines on. */
const LENT = {
  dusk: { day: { tint: [255, 176, 112], share: 0.16 }, night: { tint: [240, 136, 120], share: 0.14 } },
  dawn: { day: { tint: [255, 206, 190], share: 0.16 }, night: { tint: [160, 186, 222], share: 0.12 } },
} satisfies Record<keyof Airs, Record<"day" | "night", { tint: Rgb; share: number }>>;
/** Where on the sheet the low sun's light on the ground begins to go, and where it is gone. */
const LIT_GROUND = { from: 176, to: 232 };
/** How far below the land's edge the sky fades out, for a scene whose land is itself faded away there. */
const BELOW = 34;
const timeOf = ({ rising }: Look["hour"]) => (rising ? "dawn" : "dusk");
/** Lends the air's colour to everything already on `g`. The engine does it to all that stands still in a Home scene. */
export function lendLight(g: Pen, { light, hour }: Look) {
  if (!hour.warm) return;
  const { tint, share } = LENT[timeOf(hour)][light ? "day" : "night"];
  // The ground of a scene runs out into the page's own colour, which takes no light: the light is gone before it.
  const G = g.createLinearGradient(0, LIT_GROUND.from, 0, LIT_GROUND.to);
  G.addColorStop(0, `rgba(${tint},${share * hour.warm})`);
  G.addColorStop(1, `rgba(${tint},0)`);
  g.save();
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = G;
  g.fillRect(SCENE.left, 0, SCENE.width, SCENE.height);
  g.restore();
}

/** The air of the reader's own hour. */
export const airOf = ({ light, hour }: Look, airs: Partial<Airs> = {}): Air => ({ ...AIRS, ...airs })[timeOf(hour)][light ? "day" : "night"];

/**
 * The sky of dawn and dusk (`look.hour`): nothing at any other time. `land` is how far down the land covers the sky, on the
 * scene's sheet. A theme with an air of its own (under water, on parchment) says so in `airs`.
 */
export function twilight(look: Look, land: number, airs: Partial<Airs> = {}) {
  const { light, tone, hour } = look;
  const { aside, stamp, fadeLeft } = backdrop(look);
  const { top, middle, low, strength } = airOf(look, airs);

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
        sheet.fillRect(SCENE.left, 0, SCENE.width, land + BELOW);
        const out = sheet.createLinearGradient(0, land, 0, land + BELOW);
        out.addColorStop(0, "transparent");
        out.addColorStop(1, "#000");
        sheet.globalCompositeOperation = "destination-out";
        sheet.fillStyle = out;
        sheet.fillRect(SCENE.left, land, SCENE.width, BELOW);
        sheet.globalCompositeOperation = "source-over";
        fadeLeft(sheet, ...fade);
      }),
    );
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
  return { wash, gleam };
}
