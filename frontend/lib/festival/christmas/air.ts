import { SCENE, backdrop } from "../backdrop";
import { TAU, seeded, type Look, type Pen, type Rgb } from "../look";
import type { TimeOfDay } from "../timeOfDay";

/** The colours of the air from the top of the sky down to the hills, how strong they are, and what they lend to the snow. */
type Air = { top: Rgb; middle: Rgb; low: Rgb; strength: number; tint: Rgb; tinted: number };

/** Midday and night have no colour of their own: the scene is drawn as it is. */
const AIRS: Partial<Record<TimeOfDay, Air>> = {
  morning: { top: [176, 204, 236], middle: [236, 214, 216], low: [252, 206, 176], strength: 0.62, tint: [250, 206, 190], tinted: 0.16 },
  evening: { top: [168, 194, 236], middle: [232, 210, 208], low: [252, 192, 128], strength: 0.68, tint: [250, 200, 150], tinted: 0.12 },
  dusk: { top: [58, 58, 112], middle: [140, 78, 124], low: [232, 138, 124], strength: 0.62, tint: [236, 140, 140], tinted: 0.15 },
  dawn: { top: [40, 62, 98], middle: [74, 112, 142], low: [226, 170, 142], strength: 0.5, tint: [150, 186, 214], tinted: 0.12 },
};
/** Under this height the hills cover the sky. */
const SKY_ENDS = 190;

/** The sky over the valley at the reader's own time of day. */
export function airOver(look: Look) {
  const { light, tone, time } = look;
  const { aside, stamp, fadeLeft } = backdrop(look);
  const air = AIRS[time];

  const wash = (g: Pen) => {
    if (!air) return;
    const { top, middle, low, strength } = air;
    stamp(
      g,
      aside((sheet) => {
        const G = sheet.createLinearGradient(0, 0, 0, SKY_ENDS - 12);
        G.addColorStop(0, tone(strength * 0.5, top));
        G.addColorStop(0.45, tone(strength * 0.8, middle));
        G.addColorStop(0.8, tone(strength, low));
        G.addColorStop(1, tone(strength * 0.8, low));
        sheet.fillStyle = G;
        sheet.fillRect(SCENE.left, 0, SCENE.width, SKY_ENDS);
        fadeLeft(sheet, light ? 740 : 770, 1100);
      }),
    );
  };

  /** Lends the air's colour to everything already on `g`. */
  const tint = (g: Pen) => {
    if (!air) return;
    g.save();
    g.globalCompositeOperation = "source-atop";
    g.fillStyle = `rgba(${air.tint},${air.tinted})`;
    g.fillRect(SCENE.left, 0, SCENE.width, SCENE.height);
    g.restore();
  };

  /** The clear sky after midnight: many more small stars, thickest along a slanting band. */
  const deepSky = (g: Pen) => {
    if (time !== "small hours") return;
    const q = seeded(91);
    for (let i = 0; i < 260; i++) {
      const along = q();
      const across = (q() + q() + q()) / 1.5 - 1;
      const x = 800 + along * 560;
      const y = 108 - along * 96 + across * 46;
      if (y < 2 || y > 120) continue;
      g.globalAlpha = (0.3 + q() * 0.6) * Math.min(1, (x - 790) / 120);
      g.fillStyle = tone(0.75, q() < 0.2 ? [250, 214, 170] : [206, 220, 250]);
      g.beginPath();
      g.arc(x, y, 0.38 + q() ** 3 * 0.8, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  /** A coloured sky is too bright for most of them. */
  const stars = air ? 16 : 46;
  return { wash, tint, deepSky, stars };
}
