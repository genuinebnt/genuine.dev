import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { birchWood } from "./birchWood";

/** Where the string is tied to the branch, how long it is, and how large the ball. */
const [TIED, STRING, BALL] = [{ x: 22, y: -89 }, 15, 15];
/** The seconds of a minute at which it pecks. */
const PECKS = [11, 12, 31, 32, 51, 52];

/** One topic: the blue tit of the four, close by. It has found out that lunch can be had upside down as well. */
export const fatBall: MakeOwnPage = (look) => {
  const { light } = look;
  const { wood, drift, lantern, cap, pick } = birchWood(look);
  const [blue, yellow, twig, white] = [pick("#4a86c5", "#6a9ad2"), pick("#ecca55", "#d6b856"), pick("#a59aa0", "#6f6c7a"), pick("#fdfbf4", "#dcdfe8")];
  const [dark, back] = [pick("#3f5a88", "#40598a"), pick("#8fa36a", "#8b9a6c")];

  const ball = (g: Pen) => {
    line(g, pick("#7f8794", "#8a92a4"), 0.8, `M0 0 V${STRING}`);
    at(g, 0, STRING + BALL, 0, 1, () => {
      const round = new Path2D(`M${-BALL} 0 a${BALL} ${BALL} 0 1 0 ${2 * BALL} 0 a${BALL} ${BALL} 0 1 0 ${-2 * BALL} 0`);
      g.fillStyle = pick("#e6d5b6", "#b8a68c");
      g.fill(round);
      g.save();
      g.clip(round);
      fill(g, light ? "rgba(120,90,60,.16)" : "rgba(10,12,24,.24)", "M16 -14 C8 -2 2 9 -15 11 V18 H18 Z");
      // Seeds in the fat.
      const q = seeded(12);
      for (let i = 0; i < 26; i++) at(g, (q() - 0.5) * 28, (q() - 0.5) * 28, q() * 3, 1, () => fill(g, i % 3 ? pick("#b08a5e", "#806650") : pick("#8a6a50", "#665046"), "M-2 0 Q0 -1.8 2 0 Q0 1.8 -2 0 Z"));
      g.restore();
    });
  };
  /** Its head looking left, 19 wide round 0, 0, the tip of its beak at -14, 1. */
  const head = (g: Pen, open: number) => {
    fill(g, pick("#5a6074", "#4a5066"), "M-7.6 -2 L-14 1 L-7.6 3.6 Z");
    fill(g, white, "M-9.6 0 a9.6 9.4 0 1 0 19.2 0 a9.6 9.4 0 1 0 -19.2 0");
    if (light) line(g, "#b9c6d8", 0.5, "M-8 5.4 A9.6 9.4 0 0 0 8.6 4");
    fill(g, blue, "M-8.8 -3.6 C-7 -9.4 3 -11.6 7.8 -5.4 C3 -6.4 -4 -5.6 -8.8 -3.6 Z");
    line(g, dark, 1.9, "M-8.8 -.4 Q0 -2.4 9.2 -1");
    fill(g, dark, "M-8 3.4 Q-4.6 4 -4.4 8.6 Q-7.6 7 -8 3.4 Z");
    eyes(g, [[-3.6, -1.4]], 1.9, open, pick("#1f2433", "#0f131c"));
  };
  /** Sitting on a ball round 0, 0 and bent down to it. It is drawn the other way up, and so it hangs under it. */
  const tit = (g: Pen, pecks: number, open: number) => {
    line(g, pick("#7f8aa0", "#8f9ab0"), 1.7, "M8 -20 L7 -13.4 l-3.6 .2 M7 -13.4 l3.4 1.6 M14 -19 L12.4 -9.6 l-3.4 -.6 M12.4 -9.6 l2 2.4");
    fill(g, blue, "M20 -25 L37 -33 L36 -26 L22 -19 Z");
    fill(g, yellow, "M-6 -24 C-6 -34 6 -38 15 -35 C24 -32 28 -26 24 -20 C20 -14 6 -13 -1 -16 C-5 -18 -6 -21 -6 -24 Z");
    fill(g, back, "M-5 -29 C0 -39 14 -40 24 -31 C27 -28 27 -24 25.6 -22.4 C20 -28 8 -31 -5 -29 Z");
    fill(g, blue, "M4 -32 C12 -36 23 -32 27 -24 C20 -21 8 -23 4 -32 Z");
    line(g, white, 1.3, "M10 -28.4 L15 -25");
    at(g, -7 + 0.4 * pecks, -28 + 2.2 * pecks, -1.36 - 0.1 * pecks, 1, () => head(g, open));
  };

  return {
    beside: {
      view: (g) => {
        wood(g, [[80, 88, 1, 0.02]], 0);
        drift(g, 82, 36, 8);
        // The bough bends down under what hangs on it.
        line(g, twig, 3, "M81 -56 C78 -72 68 -84 50 -88");
        line(g, twig, 2.1, "M50 -88 C36 -91 20 -90 8 -82");
        line(g, twig, 1.2, "M8 -82 C-2 -76 -8 -68 -10 -58 M38 -90 L26 -95 M4 -79 L-10 -77 M-6 -70 L-2 -60 M66 -80 L56 -72");
        cap(g, "M30 -90.4 C36 -93.8 50 -92.4 60 -86.6 C50 -89.4 40 -90.2 30 -90.4 Z");
        // The lantern hangs on the trunk, low enough to see one's lunch by.
        line(g, twig, 1.6, "M81 -40 L66 -45 V-41");
        at(g, 66, -26, 0, 1, () => lantern(g, false));
      },
      moves: (g, t) => {
        const sways = (late: number) => Math.sin((t / 60) * TAU * 14 - late);
        at(g, TIED.x, TIED.y, 0.06 * sways(0), 1, () => {
          ball(g);
          at(g, 0, STRING + BALL, 0.03 * sways(0.9), 1, () => {
            g.scale(-1, -1);
            tit(g, momentOf(t, PECKS, 0.12, 0.2), blinks(t, 6));
          });
        });
      },
    },
  };
};
