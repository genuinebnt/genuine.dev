import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { quietQuay } from "./quietQuay";

const [CALENDAR, HERON] = [14, 76];
/** The leaves: how wide, and from where to where. */
const LEAF = { half: 20.5, top: -58, low: -7 };
const BEAK = 18;

/** How the heron holds its neck, from the shoulder: two points that bend it, the head, and how far the beak points down. */
type Pose = readonly [x1: number, y1: number, x2: number, y2: number, x: number, y: number, down: number];
const READS: Pose = [-24, -40, 6, -48, -9, -58, 0.16];
const TAKES: Pose = [-22, -50, -34, -36, -25, -17, 0.46];
const LIFTS: Pose = [-28, -40, -8, -50, -23, -59, 0.2];
/** The seconds of every twenty at which it goes down, lifts the leaf, lets it down again and comes up. */
const [GOES, PULLS, LOWERS, RISES] = [7, 9.4, 13.6, 16];
const between = (a: Pose, b: Pose, k: number) => a.map((v, i) => v + (b[i] - v) * k);

/** Wiki: a tear-off calendar as large as a door, still thick with days. Every twenty seconds the heron has a look at what comes next, and lets it lie. */
export const bigCalendar: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { quay, litter, gold, rose, pick } = quietQuay(look);
  const [paper, edge] = [light ? "#fffdf7" : tone(0.78, [236, 230, 216]), light ? tone(0.42, [168, 152, 128]) : tone(0.42, [200, 190, 172])];
  const [ink, red] = [pick("#646b7a", "#50576a"), light ? "#c8505e" : "#a8434f"];

  /** A number as large as the leaf. */
  const number = (g: Pen, day: string, colour: string) => {
    g.font = "800 33px ui-rounded, system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = colour;
    g.fillText(day, 0, -27);
  };
  const star = (g: Pen) => fill(g, tone(light ? 0.9 : 0.8, gold), "M0 -53.4 L1.2 -50.6 L4.2 -50.4 L1.9 -48.4 L2.6 -45.4 L0 -47 L-2.6 -45.4 L-1.9 -48.4 L-4.2 -50.4 L-1.2 -50.6 Z");
  /** Everything but the first leaf. */
  const block = (g: Pen) => {
    fill(g, tone(light ? 0.82 : 0.62, rose), "M-26 1 V-66 Q-26 -69 -23 -69 H23 Q26 -69 26 -66 V1 Z");
    for (const k of [6, 5, 4, 3, 2, 1, 0]) fill(g, k % 2 ? edge : paper, `M${-LEAF.half} ${LEAF.top} H${LEAF.half + k * 0.75} V${LEAF.low + k * 0.75} H${-LEAF.half + k * 0.75} Z`);
    at(g, 1, 3, 0, 1, () => number(g, "1", red));
    fill(g, tone(light ? 0.95 : 0.46, rose), "M-26 -58 V-66 Q-26 -69 -23 -69 H23 Q26 -69 26 -66 V-58 Z");
    fill(g, pick("#fdfcfb", "#12141d"), "M-13 -64 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0 M9.4 -64 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0");
  };
  /** The first leaf, whose right corner is held at `x`, `y`. */
  const leaf = (g: Pen, x: number, y: number) => {
    const { half, top, low } = LEAF;
    const up = (low - y) / (low - top);
    // The other corner comes after it, less far, so that nearly all of the next day is to be seen.
    const left = low - 26 * up;
    const edgeAt = (down: number) => `${x} ${y + down} C${x - 13} ${y + 3 * up + down} ${-half + 15} ${left - 2 * up + down} ${-half} ${left + down}`;
    const outline = `M${-half} ${top} H${half} C${half} ${top + (y - top) * 0.4} ${x + up} ${y - (y - top) * 0.3} ${edgeAt(0)} Z`;
    if (up > 0.02) fill(g, `rgba(${light ? "70,60,80" : "6,8,18"},${0.16 * smooth(up * 3)})`, `M${half} ${top} L${edgeAt(5 * up)} L${-half} ${top} Z`);
    fill(g, paper, outline);
    g.save();
    g.clip(new Path2D(outline));
    // Seen from under, the whole leaf is lower than it was.
    const tall = ((y + left) / 2 - top) / (low - top);
    g.transform(1, (y - left) / half / 5, 0, tall, 0, top * (1 - tall));
    star(g);
    number(g, "31", ink);
    g.restore();
    line(g, edge, 0.5, outline);
  };

  const [grey, wing] = [tone(light ? 0.74 : 0.62, light ? [120, 142, 172] : [134, 154, 188]), tone(light ? 0.94 : 0.42, light ? [104, 126, 158] : [134, 154, 188])];
  const [white, black] = [pick("#d5dce7", "#c0c7d5"), pick("#4b566e", "#5b688a")];
  const beak = pick("#e2a146", "#d79a4c");
  /** Its body on two long legs, its feet at 0, 0. */
  const heron = (g: Pen) => {
    line(g, pick("#b98a4e", "#a5814f"), 1.7, "M-1 -22 L.4 -11 L-1.6 .4 H-6 M4 -22 L6 -11.6 L4.4 .4 H0");
    fill(g, grey, "M-11 -36 C-6 -43 6 -42 14 -34 C19 -29 23 -24 27 -18 C18 -19 10 -18.6 2 -20 C-7 -22 -13 -29 -11 -36 Z");
    fill(g, wing, "M-3 -36 C4 -40 11 -34 15 -29 C19 -25 22 -21 25 -17.4 C15 -18 6 -20 0 -25 C-4 -29 -5 -33 -3 -36 Z");
    fill(g, white, "M-7 -38 C-5 -33 -5 -28 -2 -22 C-10 -23 -15 -31 -11 -36 C-10 -37.4 -8 -38 -7 -38 Z");
  };
  const neck = (g: Pen, [x1, y1, x2, y2, x, y, down]: readonly number[], open: number, breath: number) => {
    line(g, white, 5.4, `M-9.4 -32.6 C${x1} ${y1} ${x2} ${y2} ${x} ${y}`);
    at(g, x, y, -down, 1, () => {
      fill(g, beak, `M-4 -2.4 L${-BEAK} 1.2 L-4 2.6 Z`);
      line(g, pick("#b87c2e", "#a87436"), 0.5, `M-4 .5 L${-BEAK + 1} 1.1`);
      fill(g, white, "M-6 0 C-6 -5 -2 -6.4 1 -6 C5 -5.4 6 -2 5 1 C4 4 -1 5 -4 3.6 C-5.6 2.8 -6 1.6 -6 0 Z");
      line(g, black, 2, "M-3 -3.4 C1 -5.4 6 -4 13.6 -1.4");
      at(g, 3, -3.8, breath * 0.1, 1, () => line(g, black, 1, "M1 .2 C5 .8 8 2.8 11 6.2"));
      eyes(g, [[-2, -0.8]], 1.3, open, "#1c1f2b", "#f6d77c");
    });
  };

  return {
    beside: {
      view: (g) => {
        quay(g, [], [[-92, 1]], { lit: [-46, 1] });
        litter(g, -66, 30, 5);
        litter(g, 128, 60, 8);
        at(g, CALENDAR, 0, 0, 1, () => block(g));
        at(g, HERON, 0, 0, 1, () => heron(g));
      },
      moves: (g, t) => {
        const second = t % 20;
        const step = (from: number, takes: number) => smooth((second - from) / takes);
        const lift = step(PULLS, 2) * (1 - step(LOWERS, 2));
        const near = step(GOES, 2.2) * (1 - step(RISES, 2.2));
        const breath = Math.sin((t / 60) * TAU * 15);
        // Reading, it breathes: the neck goes up and down a little. With its beak at the leaf it holds still.
        const reads = READS.map((v, i) => v + [-1.6, 0.4, 0, 0.8, 0.3, 1.1, 0.03][i] * breath);
        const pose = lift > 0 ? between(TAKES, LIFTS, lift) : reads.map((v, i) => v + (TAKES[i] - v) * near);
        // The leaf's corner is where the tip of the beak is, as long as that has it.
        const tip = { x: HERON - CALENDAR + pose[4] - BEAK * Math.cos(pose[6]), y: pose[5] + BEAK * Math.sin(pose[6]) };
        const has = smooth(lift * 8);
        at(g, CALENDAR, 0, 0, 1, () => leaf(g, LEAF.half + (tip.x + 1.6 - LEAF.half) * has, LEAF.low + (Math.min(LEAF.low, tip.y) - LEAF.low) * has));
        at(g, HERON, 0, 0, 1, () => neck(g, pose, blinks(t, 4), breath));
      },
    },
  };
};
