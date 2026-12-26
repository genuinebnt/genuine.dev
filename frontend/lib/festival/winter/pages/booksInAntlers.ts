import type { MakeOwnPage } from "../../costume";
import { TAU, haze, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { birchWood } from "./birchWood";

const MOOSE = 24;
/** The books in the left antler and in the right one, from left to right: how wide, how high, and which ink. */
const LEFT = [[5, 16, 0], [6, 19, 1], [4.4, 15, 2], [5.6, 18, 3]] as const;
const RIGHT = [[5.6, 17, 2], [4.4, 19, 0], [6, 15, 3], [5, 18, 1]] as const;
/** So far from the middle the books begin and end. */
const [NEAR, FAR] = [12, 36];
/** The seconds of a minute at which the outermost book leans over, and how long the moose then holds quite still. */
const [SLIPS, HOLDS] = [[7, 27, 47], 5];

/** Wiki: where else should it keep its books. They stand in the antlers as on a shelf, and the moose looks up to see whether they are all there. */
export const booksInAntlers: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { wood, drift, warm, scarf, pick } = birchWood(look);
  const { glass, shed } = lamplight(look, warm);
  const inks: Rgb[] = [scarf, light ? [208, 152, 58] : [226, 178, 100], light ? [58, 128, 140] : [104, 172, 182], light ? [88, 112, 160] : [130, 152, 200]];
  const [coat, dark, muzzle, horn] = [pick("#7d5b46", "#745a4b"), pick("#5a4031", "#4b3a32"), pick("#a98468", "#957662"), pick("#d8c2a0", "#bda988")];

  /** Sitting, its front legs on its knees, without its head. */
  const body = (g: Pen) => {
    fill(g, coat, "M-24 1 C-28 -14 -20 -30 -10 -36 H10 C20 -30 28 -14 24 1 Z");
    fill(g, muzzle, "M-9 -2 C-13 -12 -9 -24 0 -24 C9 -24 13 -12 9 -2 Z");
    fill(g, dark, "M-25 1 C-25 -6 -8 -6 -8 1 Z M8 1 C8 -6 25 -6 25 1 Z");
    line(g, dark, 1, "M-15.6 -24 Q-15 -16 -12 -11 M15.6 -24 Q15 -16 12 -11");
    fill(g, dark, "M-17 -8 a3.8 3.6 0 1 0 7.6 0 a3.8 3.6 0 1 0 -7.6 0 M9.4 -8 a3.8 3.6 0 1 0 7.6 0 a3.8 3.6 0 1 0 -7.6 0");
  };
  /** One row of books, its first one at 0, 0. The outermost at the right leans by `leans` against the end of the antler. */
  const row = (g: Pen, books: typeof LEFT | typeof RIGHT, leans: number) => {
    let x = 0;
    books.forEach(([w, h, ink], i) => {
      const isLast = i === books.length - 1;
      at(g, x + (isLast ? leans * 1.4 : 0), 0, isLast ? leans * 0.2 : 0, 1, () => {
        fill(g, tone(light ? 0.82 : 0.66, inks[ink]), `M0 0 V${-h} H${w} V0 Z`);
        line(g, pick("rgba(255,255,255,.6)", "rgba(255,240,214,.4)"), 0.8, `M1 ${-h + 3.4} H${w - 1} M1 -3.4 H${w - 1}`);
      });
      x += w + 0.5;
    });
  };
  /** Its head round 0, 0 with all it carries, the books up to 52 above it. It looks up, to the side `x` from -1 to 1. */
  const head = (g: Pen, x: number, open: number, leans: number) => {
    at(g, -FAR + 0.6, -21, 0.06, 1, () => row(g, LEFT, 0));
    at(g, NEAR + 1, -19.6, -0.06, 1, () => row(g, RIGHT, leans));
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, 1);
      g.lineCap = g.lineJoin = "round";
      // The antler is a board with an end that stands up.
      line(g, horn, 4.4, `M5 -9 C8 -16 14 -17.4 ${FAR - 8} -19 Q${FAR + 6} -20 ${FAR + 6.6} -36`);
      line(g, horn, 3, `M${FAR + 3} -22 Q${FAR + 10} -23 ${FAR + 13} -29 M${NEAR - 1} -17 L${NEAR - 3} -25`);
      fill(g, coat, "M8 -4 C13 -9 22 -8 24 -3 C20 .6 13 1.4 8.6 0 Z");
      fill(g, dark, "M12 -3.4 C15.4 -5.6 19.4 -5.2 21.2 -3 C18.4 -1.2 15 -.8 12.2 -1.6 Z");
      g.restore();
    }
    fill(g, coat, "M-11 -2 C-11 -12 11 -12 11 -2 C11.4 3 10.4 8 12.4 15 C15 25 8 29 0 29 C-8 29 -15 25 -12.4 15 C-10.4 8 -11.4 3 -11 -2 Z");
    fill(g, muzzle, "M-13 17 C-12 10 12 10 13 17 C14.6 25 8 29 0 29 C-8 29 -14.6 25 -13 17 Z");
    fill(g, dark, "M-8 17 a2.2 1.7 0 1 0 4.4 0 a2.2 1.7 0 1 0 -4.4 0 M3.6 17 a2.2 1.7 0 1 0 4.4 0 a2.2 1.7 0 1 0 -4.4 0");
    line(g, dark, 0.9, `M-5 ${24 - 0.6 * leans} Q0 ${26.4 - 2 * leans} 5 ${24 - 0.6 * leans}`);
    for (const eye of [-5.4, 5.4]) at(g, eye, 2.6, 0, 1, () => {
      g.scale(1, Math.max(0.12, open));
      fill(g, pick("#fdfaf4", "#ddd8d0"), "M-4.4 0 a4.4 4.6 0 1 0 8.8 0 a4.4 4.6 0 1 0 -8.8 0");
      fill(g, pick("#231813", "#120d0c"), `M${2 * x - 2.1} -1.9 a2.1 2.3 0 1 0 4.2 0 a2.1 2.3 0 1 0 -4.2 0`);
    });
  };
  /** Its lantern, hanging from the antler at 0, 0. */
  const hangs = (g: Pen) => {
    shed(g, 0, 14, 40, 0.42);
    fill(g, glass("#e2e9f1", "#ffe3a6"), "M-3.4 8 h6.8 v9 h-6.8 z");
    line(g, pick("#46546c", "#5c6a84"), 1.1, "M0 0 V4 M-3.6 7.6 q3.6 -6.6 7.2 0 M-4.4 7.8 h8.8 M-4.4 17.4 h8.8 M-3.4 8 v9.4 M3.4 8 v9.4");
  };

  return {
    beside: {
      view: (g) => {
        wood(g, [[-92, 84, 1]], 2);
        drift(g, 92, 40, 7);
        if (!light) haze(g, MOOSE - 40, 0, 50, 4, 0, `rgb(${warm})`, 0.34);
        at(g, MOOSE, 0, 0, 1, () => body(g));
      },
      moves: (g, t) => {
        // It looks from the one antler to the other, and when a book leans over, to that one, and holds its breath.
        const leans = momentOf(t, SLIPS, HOLDS, 0.5);
        const sways = Math.sin((t / 60) * TAU * 9) * (1 - leans);
        at(g, MOOSE, -44, 0.035 * sways - 0.07 * leans, 1, () => {
          head(g, leans + (1 - leans) * Math.max(-1, Math.min(1, 1.8 * Math.sin((t / 60) * TAU * 9 - 0.8))), blinks(t, 5.4), leans);
          at(g, -FAR - 12, -24, 0.07 * Math.sin((t / 60) * TAU * 21), 1, () => hangs(g));
        });
      },
    },
  };
};
