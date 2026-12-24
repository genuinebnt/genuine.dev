import { ownOf } from "../../themeOptions";
import type { Look, Rgb } from "../look";

/** The paints on the eggs: pink, blue, yellow, green, lilac, cream and orange. */
export type Ink = "p" | "b" | "y" | "g" | "l" | "c" | "o";
type Paints = Record<Ink, Rgb>;

const BY_DAY: Paints = { p: [224, 132, 160], b: [104, 158, 208], y: [236, 190, 84], g: [122, 176, 120], l: [158, 136, 204], c: [250, 244, 234], o: [232, 138, 92] };
const BY_NIGHT: Paints = { p: [232, 142, 170], b: [120, 170, 222], y: [240, 200, 104], g: [132, 190, 130], l: [170, 148, 220], c: [240, 232, 220], o: [240, 150, 104] };
/** Straight from the box, not thinned. */
const BRIGHT: Paints = { p: [232, 62, 128], b: [32, 122, 214], y: [250, 190, 24], g: [44, 164, 84], l: [134, 76, 206], c: [255, 250, 240], o: [244, 104, 38] };
/** Leaf gold on enamel: every paint is a gold, a cream or a deep brown. */
const GOLD: Paints = { p: [214, 160, 62], b: [168, 118, 40], y: [240, 200, 104], g: [190, 142, 60], l: [150, 104, 50], c: [255, 246, 222], o: [222, 178, 88] };

export function easterInks(look: Look) {
  const { light } = look;
  const pastel = light ? BY_DAY : BY_NIGHT;
  return {
    paints: pastel,
    /** What the eggs are painted with. */
    eggPaints: { pastel, bright: BRIGHT, gold: GOLD }[ownOf("easter", look).eggs],
    grass: light ? [104, 150, 84] : [116, 158, 96],
    /** Sugar canes in spring colours: in red and green they are Christmas's. */
    canes: [pastel.p, pastel.l, pastel.b] as const,
  };
}
