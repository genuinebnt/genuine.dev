import { around, type Drawing, type Part } from "../costume";
import type { Look, Pen, Rgb } from "../look";
import { at, dayOrNight, fill, line } from "../pen";

const RED: Rgb = [198, 58, 62];
const GREEN: Rgb = [58, 122, 92];
const BLUE: Rgb = [84, 122, 172];
const GOLD: Rgb = [214, 160, 60];
/** A wheel's radius, and how far under the middle of a section's line the rail lies. */
const WHEEL = 1.7;
const RAIL = 5;
/** From one coupling to the next. */
const WAGON = 17;

/** The wooden railway that is laid out at Christmas, in place of a section's line, with its train standing somewhere on it. */
export function toyRailway(look: Look) {
  const { light, tone } = look;
  const pick = dayOrNight(look);
  const paint = (ink: Rgb) => tone(light ? 0.92 : 0.84, ink);
  const wood = pick("#c9a27a", "#8f7355");
  const rail = pick("#8c6c50", "#b39472");
  const tyre = pick("#4a3a30", "#d8c3a4");

  const wheel = (g: Pen, x: number, r = WHEEL) => {
    fill(g, tyre, `M${x - r} ${-r} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0 Z`);
    fill(g, paint(GOLD), `M${x - 0.6} ${-r} a.6 .6 0 1 0 1.2 0 a.6 .6 0 1 0 -1.2 0 Z`);
  };
  /** Its front at 0, facing right. 14 long. */
  const engine = (g: Pen) => {
    fill(g, paint(RED), "M-9 -7.6 H-2.2 Q-.4 -7.6 -.4 -5.4 V-2.6 H-9 Z");
    fill(g, paint(GREEN), "M-14 -10.4 H-8 V-2.4 H-14 Z");
    fill(g, pick("#fbe3ad", "#ffdc8c"), "M-12.6 -8.8 h3.2 v2.8 h-3.2 Z");
    fill(g, paint(RED), "M-15 -11.6 H-7 V-10.2 H-15 Z");
    fill(g, paint(GREEN), "M-3.6 -7.4 L-4.2 -11 H-1 L-1.6 -7.4 Z");
    fill(g, paint(GOLD), "M-6.8 -7.4 a1 1.3 0 0 1 2 0 Z M-.6 -5.8 h.9 v1.6 h-.9 Z");
    fill(g, wood, "M-14 -2.8 H.4 L1.2 -1.2 H-14 Z");
    wheel(g, -11.6, 2.1);
    wheel(g, -6.4);
    wheel(g, -2.4);
  };
  const parcels = (g: Pen) => {
    fill(g, paint(BLUE), "M-12 -11 h6 v5.4 h-6 Z");
    fill(g, paint(GOLD), "M-9.6 -11 h1.2 v5.4 h-1.2 Z M-9 -11 c-1.6 -2 -3.2 -1 -2.2 0 Z M-9 -11 c1.6 -2 3.2 -1 2.2 0 Z");
    fill(g, paint(GREEN), "M-5.4 -9 h3.2 v3.4 h-3.2 Z");
    fill(g, paint(RED), "M-4.2 -9 h.8 v3.4 h-.8 Z");
  };
  const smallTree = (g: Pen) => {
    fill(g, wood, "M-7.8 -7 h1 v1.6 h-1 Z");
    fill(g, paint(GREEN), "M-11 -6.4 L-7.3 -10.2 L-3.6 -6.4 Z M-10 -8.8 L-7.3 -12 L-4.6 -8.8 Z M-9.1 -11 L-7.3 -13.6 L-5.5 -11 Z");
    fill(g, paint(GOLD), "M-7.3 -14.9 l.5 1 l1 .1 l-.8 .7 l.2 1.1 l-.9 -.5 l-.9 .5 l.2 -1.1 l-.8 -.7 l1 -.1 Z");
  };
  /** An open wagon behind what pulls it, whose tail is at 0. */
  const wagon = (g: Pen, ink: Rgb, load: (g: Pen) => void) => {
    line(g, rail, 0.7, "M-2.4 -2.4 H.6");
    load(g);
    fill(g, paint(ink), "M-13.6 -6 H-1.2 L-1.8 -2.2 H-13 Z");
    line(g, light ? "rgba(255,255,255,.5)" : "rgba(255,255,255,.22)", 0.5, "M-12.6 -4.6 H-2.2");
    wheel(g, -10.6);
    wheel(g, -4.2);
  };
  /** What the engine pulls on one line after the other, so that two lines on a page never have the same train. */
  const trains: ((g: Pen, i: number) => void)[][] = [
    [(g) => wagon(g, GOLD, parcels), (g) => wagon(g, BLUE, smallTree)],
    [(g) => wagon(g, BLUE, smallTree)],
    [(g) => wagon(g, GOLD, parcels)],
  ];
  /** Where along its line each of them stands. */
  const STANDS = [0.72, 0.3, 0.52];

  return ({ box, index }: Part): Drawing => ({
    area: around(box, 12),
    replaces: true,
    still: (g) =>
      at(g, 0, box.h / 2 + RAIL, 0, 1, () => {
        let sleepers = "";
        for (let x = 3; x < box.w - 5; x += 8) sleepers += `M${x} .4 h3.4 v1.5 h-3.4 Z `;
        fill(g, wood, sleepers);
        line(g, rail, 0.9, `M.5 0 H${box.w - 0.5}`);
        const wagons = trains[index % trains.length];
        const long = 16 + wagons.length * WAGON;
        if (box.w < long + 20) return;
        const front = Math.max(long + 8, box.w * STANDS[index % STANDS.length]);
        at(g, front, -0.3, 0, 1, () => engine(g));
        wagons.forEach((draw, i) => at(g, front - 15 - i * WAGON + 1, -0.3, 0, 1, () => draw(g, i)));
      }),
  });
}
