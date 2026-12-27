import { farAway } from "../../far";
import { haze, type Look, type Pen, type Rgb } from "../../look";
import { lamplight, type Mouth } from "../../lowSun";
import { outlined } from "../../outlined";
import { dayOrNight, fill } from "../../pen";
import { people } from "../../people";
import { RIGHT } from "../../vista";
import { sliceThings } from "../things";

/** So far to the left the ground goes. */
const GROUND_ENDS = -470;
/** What lies far away has the blue-green of hills on a hot day. */
const HOT_HAZE: { day: Rgb; night: Rgb } = { day: [72, 132, 150], night: [128, 146, 214] };
/** What the ground is made of. */
const GROUNDS = {
  street: { day: [196, 190, 180], night: [84, 86, 112] },
  sand: { day: [232, 210, 162], night: [112, 104, 108] },
  grass: { day: [168, 200, 130], night: [62, 96, 86] },
  boards: { day: [204, 166, 126], night: [102, 84, 88] },
  mats: { day: [206, 200, 146], night: [98, 102, 92] },
} satisfies Record<string, { day: Rgb; night: Rgb }>;

/**
 * What the quiet pictures of the small town by the sea have in common: things have the thin slate-blue line of the theme and its flat clear colours. It is late summer,
 * the page is a hot white sky, and nobody has anything to do.
 */
export function holidays(look: Look) {
  const { light, tone, hour } = look;
  const things = sliceThings(look);
  const { ink } = things;
  const pick = dayOrNight(look);
  const { burns, glass, shed, falls } = lamplight(look, ink.lamp);
  const folk = people(pick);
  /** One of the theme's inks, or any other colour, as strong as it is on paper by day and under a lamp by night. */
  const wash = (colour: Rgb, day = 0.86, night = 0.68) => tone(light ? day : night, colour);
  const rim = tone(light ? 0.82 : 0.6, ink.line);
  /** The line inside a thing: a seam, a plank, a fold. */
  const soft = tone(light ? 0.42 : 0.34, ink.line);

  /** The strip everything stands on. */
  const ground = (g: Pen, kind: keyof typeof GROUNDS, high = 2.4) => {
    const across = g.createLinearGradient(GROUND_ENDS, 0, RIGHT, 0);
    const colour = GROUNDS[kind][light ? "day" : "night"];
    for (const [share, much] of [[0, 0], [0.38, 0.6], [0.8, 1], [1, 0.6]] as const) across.addColorStop(share, `rgba(${colour},${much * (light ? 0.9 : 0.8)})`);
    fill(g, across, `M${GROUND_ENDS} 1V${-high + 0.6}Q-100 ${-high - 0.5} ${RIGHT} ${-high}V1Z`);
  };
  /**
   * The one warm light of a picture, from dusk to dawn, and what of it lies on the `floor`. By night it is round the lamp; in the light look it only falls out of
   * the `mouth` of the lamp, and a lamp without one just burns.
   */
  const shine = (g: Pen, x: number, y: number, R: number, floor: number, mouth?: Mouth) => {
    if (light) return void (mouth && falls(g, x, mouth, floor));
    shed(g, x, y, R, 0.36);
    haze(g, x, floor, R * 1.3, 4.4, 0, `rgb(${ink.lamp})`, 0.28);
  };

  return {
    ...things, light, tone, wash, rim, soft, ground, shine, burns, glass, shed, pick,
    ...outlined(rim),
    ...farAway(look, HOT_HAZE),
    skins: folk.skins,
    /** What is darkest in every face, and what is inside a mouth. */
    dark: pick("#33303e", "#1b1c28"), mouthInk: pick("#a8443f", "#8a3c3c"),
    white: pick("#ffffff", "#cfd2e2"), shade: pick("#dfe5ee", "#a3a8c4"), paper: pick("#fffaf0", "#d8d3cc"),
    /** How low the sun is: 1 at dawn and at dusk. */
    warm: hour.warm,
  };
}
export type Holidays = ReturnType<typeof holidays>;
