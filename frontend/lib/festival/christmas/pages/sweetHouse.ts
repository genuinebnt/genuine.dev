import type { MakeOwnPage } from "../../costume";
import { TAU, glow, haze, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { at, fill, line } from "../../pen";
import { momentOf } from "../../small";
import { thinSmoke } from "../../smoke";
import { FEW, quietSnow, type Fir } from "./quietSnow";

const [HOUSE, HEDGEHOG] = [18, 70.6];
const WOOD: readonly Fir[] = [[HOUSE + 132, 76, 0.85]];
/** The sweets along the roof, from the left eave over the ridge to the bites. */
const SWEETS = [[-28, -31], [-21, -40], [-14, -49], [-7, -58], [0, -66], [7, -58], [14, -49], [21, -40]] as const;
/** What is missing of the roof's right corner: the middle of each bite, and its size. */
const BITES = [[30.6, -42, 6], [30.4, -34.4, 5.6], [31, -27, 6.4]] as const;
/** Seconds of a minute at which the hedgehog chews. */
const CHEWS = [3, 23, 43] as const;

/** One topic: one house of gingerbread, and somebody has already begun with the roof. */
export const sweetHouse: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { edge, drift, trees, warm } = quietSnow(look);
  const smoke = thinSmoke(look);
  const ink = (day: number, night: number, colour: Rgb) => tone(light ? day : night, colour);
  const dough = ink(0.84, 0.66, [190, 122, 72]);
  const crust = ink(0.9, 0.6, [142, 88, 52]);
  const icing = light ? "#fffaf2" : "#e4dacb";
  const red = ink(0.86, 0.8, [198, 58, 62]);
  const pane = lamplight(look, warm).glass("#e6edf5", `rgb(${warm})`);
  const dark = light ? "#2c3040" : "#20242f";

  const house = (g: Pen) => {
    for (const [x, y, r] of BITES) {
      const rest = new Path2D("M-60 -110H60V10H-60Z");
      rest.arc(x, y, r, 0, TAU);
      g.clip(rest, "evenodd");
    }
    fill(g, crust, "M11 -52V-70H19V-44Z");
    line(g, icing, 3, "M10.6 -70.4H19.4M12.4 -69V-66.6M17 -69V-65.4");
    fill(g, crust, "M-24 1V-34L0 -64L27 -34V1Z");
    fill(g, dough, "M-26 1V-34L0 -64L24 -34V1Z");
    line(g, icing, 1.2, "M-22.6 -2.4V-31M20.6 -2.4V-31M-22.6 -2.4H-9M7 -2.4H20.6");
    // The door, the two windows beside it and a round one over them.
    line(g, icing, 2.6, "M-7 1V-15Q-1 -23 5 -15V1");
    fill(g, crust, "M-7 1V-15Q-1 -23 5 -15V1Z");
    fill(g, icing, "M1 -7a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0 -2.4 0");
    for (const x of [-15.4, 13.4]) {
      fill(g, pane, `M${x - 3.8} -11V-20H${x + 3.8}V-11Z`);
      line(g, icing, 1.3, `M${x - 3.8} -11V-20H${x + 3.8}V-11ZM${x} -20V-11M${x - 3.8} -15.5H${x + 3.8}`);
    }
    fill(g, pane, "M-5 -38C-9.4 -42 -5.4 -47.4 -1 -43.4C3.4 -47.4 7.4 -42 3 -38L-1 -34Z");
    line(g, icing, 1.3, "M-5 -38C-9.4 -42 -5.4 -47.4 -1 -43.4C3.4 -47.4 7.4 -42 3 -38L-1 -34Z");
    fill(g, crust, "M-35 -28L0 -71L35 -28L29 -24.4L0 -58L-29 -24.4Z");
    fill(g, icing, "M-35.4 -29.6L0 -73L35.4 -29.6L30 -30L0 -65L-27 -33.6Q-29.6 -29.4 -30.4 -32Q-31.6 -26 -33 -28.4Q-35 -27.4 -35.4 -29.6Z");
    if (light) line(g, edge, 0.5, "M-35.4 -29.6L0 -73L25 -42.4M9 -70.4Q9 -72 10.6 -72H19.4Q21 -72 21 -70.4");
    for (const [x, y] of SWEETS) fill(g, red, `M${x - 1.9} ${y - 0.6}a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0`);
  };

  /** 43 high, standing, its face to the house. The cheek is drawn as time goes by. */
  const hedgehog = (g: Pen) => {
    const face = ink(0.96, 0.82, [244, 218, 186]);
    line(g, ink(0.8, 0.66, [170, 120, 90]), 3, "M-8 -.6H-3M3 -.6H8");
    fill(g, ink(0.82, 0.6, [124, 94, 74]), "M-4 -43L-1 -41L2 -45L4.6 -41L9 -43.4L10 -38.4L14.6 -38.8L14 -33.6L18 -32L15.6 -27.6L19.6 -24.6L16.4 -21L19.6 -17L15.8 -14L18 -9.4L13.6 -7.6L14 -2.6L9 -1L-4 -2Z");
    line(g, ink(0.7, 0.5, [92, 66, 52]), 0.8, "M4 -37l2.6 -2M9 -32l3 -1.4M11 -25l3.4 -.4M11.4 -18l3.4 .4M10 -11l3 1.4M7 -28l2.8 -.8M8 -21l3 0M7.4 -14l2.8 .6");
    fill(g, face, "M-10 -2C-14 -11 -10 -21 -3 -23C5 -21 7.4 -10 4.6 -1Q-3 .6 -10 -2Z");
    fill(g, face, "M5.4 -30C5.6 -23.4 0 -20.6 -5 -21.4C-9.4 -22 -12.4 -25 -16.4 -27.4C-17 -28.8 -16 -29.8 -14.6 -29.8C-12 -34.6 -8 -38.4 -3 -38.2C2.4 -38 5.2 -35 5.4 -30Z");
    fill(g, ink(0.9, 0.7, [214, 166, 134]), "M1 -34a3 3.2 0 1 0 6 0a3 3.2 0 1 0 -6 0");
    fill(g, dark, "M-18.4 -28.8a2 1.8 0 1 0 4 0a2 1.8 0 1 0 -4 0");
    line(g, dark, 0.7, "M-14 -26Q-12 -24.4 -9.6 -25.4");
    // It eats with its eyes shut.
    line(g, dark, 0.9, "M-11 -31.4q1.7 -1.9 3.4 -.2M-4.6 -32q1.8 -1.9 3.6 0");
  };
  /** The piece of the roof in its paws: gingerbread with one sweet, icing along its edge, and a bite out of its corner. */
  const piece = (g: Pen) => {
    fill(g, crust, "M-23.4 -20.4L-16.4 -23.2A3.6 3.6 0 0 0 -10 -20.6L-7.4 -13.2L-19.6 -9.4Z");
    line(g, icing, 1.8, "M-22.6 -19.6L-19.4 -10.4");
    fill(g, red, "M-16 -15.4a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0");
    line(g, ink(0.9, 0.72, [232, 200, 166]), 3.6, "M-3 -14Q-6 -10.6 -9.4 -12.2");
  };

  return {
    beside: {
      view: (g) => {
        trees(g, WOOD, FEW);
        if (!light) {
          haze(g, HOUSE + 10, 1, 72, 5, 0, `rgb(${warm})`, 0.36);
          glow(g, HOUSE + 4, -28, 62, warm, 0.26);
        }
        at(g, HOUSE, 0, 0, 1, () => house(g));
        at(g, HEDGEHOG, 0, 0, 1, () => hedgehog(g));
        for (const [x, w, h] of [[HOUSE - 28, 26, 6], [HOUSE + 26, 18, 4], [HEDGEHOG + 18, 24, 5]] as const) drift(g, x, w, h);
      },
      moves: (g, t) => {
        at(g, HOUSE + 15, -71, 0, 0.8, () => smoke(g, (t / 60) * 6, 20));
        const chews = momentOf(t, CHEWS, 5, 0.5) * Math.sin(t * TAU * 1.5) ** 2;
        at(g, HEDGEHOG, 0, 0, 1, () => {
          fill(g, ink(0.96, 0.82, [246, 206, 176]), `M${-6.6 - chews * 0.6} -26.4a${3.2 + chews * 0.8} ${2.8 + chews * 0.7} 0 1 0 ${6.4 + chews * 1.6} 0a${3.2 + chews * 0.8} ${2.8 + chews * 0.7} 0 1 0 ${-6.4 - chews * 1.6} 0`);
          fill(g, "rgba(224,110,100,.42)", "M-5.6 -26.8a2.2 1.8 0 1 0 4.4 0a2.2 1.8 0 1 0 -4.4 0");
          piece(g);
          for (const [late, x] of [[0.6, -15], [2.1, -12.6], [3.7, -16.4]] as const) {
            const falls = ((t + 20 - CHEWS[0]) % 20) - late;
            if (falls > 0 && falls < 1.3) fill(g, crust, `M${x - falls * 1.6} ${-14 + 8.6 * falls ** 2}l1.6 .4l-.6 1.4l-1.4 -.4Z`);
          }
        });
      },
    },
  };
};
