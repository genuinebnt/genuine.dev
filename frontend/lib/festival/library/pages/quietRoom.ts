import { farAway } from "../../far";
import { haze, type Look, type Pen, type Rgb } from "../../look";
import { lamplight, type Mouth } from "../../lowSun";
import { outlined } from "../../outlined";
import { dayOrNight, fill, line } from "../../pen";
import { people } from "../../people";
import { RIGHT } from "../../vista";
import { libraryThings } from "../things";

/** So far to the left the floor goes. */
const FLOOR_ENDS = -470;
/** What lies far away in this house has the brown of old wood in it. */
const OLD_AIR: { day: Rgb; night: Rgb } = { day: [138, 108, 82], night: [168, 142, 128] };
/** What one walks on. */
const FLOORS = {
  boards: { day: [186, 150, 112], night: [86, 68, 60] },
  stone: { day: [190, 182, 170], night: [78, 76, 84] },
  carpet: { day: [176, 112, 100], night: [84, 52, 56] },
  tiles: { day: [170, 182, 178], night: [66, 78, 84] },
} satisfies Record<string, { day: Rgb; night: Rgb }>;

/**
 * What the quiet pictures of the endless library have in common: the thin warm-brown line of the theme, old wood, faded cloth, and one lamp that belongs to whoever reads.
 * Nothing in this house flies or glows by itself.
 */
export function quietRoom(look: Look) {
  const { light, tone, hour } = look;
  const things = libraryThings(look);
  const { ink, pens } = things;
  const pick = dayOrNight(look);
  const { burns, glass, shed, falls } = lamplight(look, ink.lamp);
  /** One of the theme's inks, or any other colour, as strong as it is on paper by day and under a lamp by night. */
  const wash = (colour: Rgb, day = 0.88, night = 0.7) => tone(light ? day : night, colour);
  const rim = tone(light ? 0.8 : 0.9, light ? ink.line : [40, 33, 38]);
  /** The line inside a thing: a seam, a plank, a fold. */
  const soft = tone(light ? 0.42 : 0.62, light ? ink.line : [52, 43, 47]);

  /** The strip everything stands on, thinner and thinner towards the words. */
  const floor = (g: Pen, kind: keyof typeof FLOORS, high = 2.6) => {
    const own = FLOORS[kind][light ? "day" : "night"];
    const along = g.createLinearGradient(FLOOR_ENDS, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.4, 0.5], [0.75, 0.9], [1, 0.7]] as const) along.addColorStop(share, `rgba(${own},${much * 0.9})`);
    fill(g, along, `M${FLOOR_ENDS} 1L${FLOOR_ENDS} ${0.6 - high}L${RIGHT} ${-high}V1Z`);
  };
  /**
   * The one light of a picture, from dusk to dawn. By night it lies on the air round x, y, and `wide` to both sides on the board or the floor at `ground`. In the light look only
   * a lamp with a shade throws something, down out of its `mouth`; an open flame has nothing but itself, for a round spot of light would be a sun.
   */
  const shine = (g: Pen, x: number, y: number, R: number, ground = -1, { mouth, wide = R * 1.15 }: { mouth?: Mouth; wide?: number } = {}) => {
    if (light) return void (mouth && falls(g, x, mouth, ground));
    haze(g, x, ground, wide, 5, 0, `rgb(${ink.lamp})`, 0.3);
    shed(g, x, y, R, 0.4);
  };
  /** The lamp of a reading table, 34 high: brass, and a shade of green glass, or of another one. Its foot is at 0, 0 and it bends to the right. */
  const readingLamp = (g: Pen, hasChain = true, own: Rgb = ink.shade) => {
    const [brass, shade] = [wash(ink.brass, 0.95, 0.8), burns ? tone(light ? 0.95 : 0.92, own) : wash(own, 0.86)];
    const { inked, round } = outlined(rim);
    shine(g, 7, -19, 46, 0, { mouth: [-19.8, 11.6], wide: 24 });
    line(g, rim, 3.2, "M0 -3V-24Q0 -31.6 7 -31.6");
    line(g, brass, 1.7, "M0 -3V-24Q0 -31.6 7 -31.6");
    inked(g, brass, "M-8 .2C-8 -2.4 -4 -4 0 -4C4 -4 8 -2.4 8 .2Z", 0.8);
    round(g, glass("#ffffff", "#fff0c4"), 7, -20, 2.8, 2.8, 0, 0.6);
    inked(g, shade, "M4.6 -33.4H9.4L10 -31Q18 -28.6 18.6 -21H-4.6Q-4 -28.6 4 -31Z", 0.9);
    line(g, "rgba(255,255,255,.5)", 1.1, "M-1.2 -24.4Q0 -27.8 3.4 -29");
    inked(g, brass, "M-5.4 -21.8H19.4V-19.8H-5.4Z", 0.6);
    if (!hasChain) return;
    line(g, rim, 0.6, "M14.4 -19.8V-13.6");
    round(g, brass, 14.4, -12.8, 1.1, 1.1, 0, 0.5);
  };

  return {
    ink, light, tone, wash, rim, soft, pick, burns, glass, falls, shine, floor, readingLamp,
    /** A letter or a number, `size` high. */
    sign: (g: Pen, text: string, x: number, y: number, size: number, colour: string) => pens.label(g, text, x, y, size, colour, "700 {} Georgia, 'Times New Roman', serif"),
    ...outlined(rim),
    ...farAway(look, OLD_AIR),
    skins: people(pick).skins,
    dark: pick("#352c30", "#1a161b"), mouthInk: pick("#a04a44", "#7c3a3a"),
    white: pick("#fffefa", "#d6d0c8"), paper: pick("#fbf4e2", "#d9cdb4"), edge: pick("#e6d8ba", "#a99a80"), written: pick("#8d8078", "#837565"),
    /** How low the sun is: 1 at dawn and at dusk. */
    warm: hour.warm,
  };
}
export type QuietRoom = ReturnType<typeof quietRoom>;
