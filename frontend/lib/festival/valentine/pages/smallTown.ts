import { farAway } from "../../far";
import { seeded, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { fill, line } from "../../pen";

/** A house far away: where it begins, how wide it is, how high up to its roof, how high the roof is (0 is a flat one), and how many windows it has beside each other. */
export type House = readonly [x: number, wide: number, high: number, roof: number, across: number];
const EVENING: { day: Rgb; night: Rgb } = { day: [112, 106, 140], night: [146, 150, 206] };

/**
 * The thirteen pictures happen in one small town on one evening, and behind most of them one sees it from another place: this
 * is how its houses are drawn, whichever of them it is.
 */
export function smallTown(look: Look) {
  const far = farAway(look, EVENING);
  const { pale, near, hint } = far;
  /** Somebody is at home there and has a light on: `awake` at any hour, `lit` from dusk to dawn. */
  const awake = look.light ? hint([255, 207, 116], 0.7) : hint([255, 200, 128], 0.44);
  const lit = lamplight(look, [255, 200, 128]).burns ? awake : near;
  /** Where the windows of a house are: from the top row to the lowest, from left to right. */
  const windowsOf = ([x, wide, high, , across]: House) => {
    const all: (readonly [x: number, y: number])[] = [];
    for (let y = high - 8; y > 12; y -= 15) for (let i = 0; i < across; i++) all.push([x + (wide / across) * (i + 0.5) - 2.4, -y]);
    return all;
  };
  const pane = (g: Pen, ink: string, [x, y]: readonly [number, number]) => fill(g, ink, `M${x} ${y}h4.8v6.8h-4.8Z`);
  /** Houses in a row, and in each of them the windows, by their numbers, behind which somebody is at home. */
  const houses = (g: Pen, row: readonly House[], atHome: readonly (readonly number[])[]) => row.forEach((house, i) => {
    const [x, wide, high, roof] = house;
    fill(g, pale, `M${x} 0V${-high}H${x + wide}V0Z`);
    // Every house has its chimney, now at the one end and now at the other.
    const [chimney, tall] = [x + wide * (i % 2 ? 0.24 : 0.72), high + (roof ? roof * 0.44 + wide * 0.17 : 3 + wide * 0.17)];
    fill(g, near, `M${chimney - wide * 0.06} ${-high}V${-tall}h${wide * 0.12}V${-high}Z`);
    fill(g, near, roof ? `M${x - 2} ${-high}L${x + wide / 2} ${-high - roof}L${x + wide + 2} ${-high}Z` : `M${x - 1.4} ${-high - 3}H${x + wide + 1.4}V${-high}H${x - 1.4}Z`);
    windowsOf(house).forEach((place, n) => pane(g, atHome[i]?.includes(n) ? lit : near, place));
  });
  /** A window that goes on: `much` from 0 to 1. */
  const goesOn = (g: Pen, place: readonly [number, number], much: number) => {
    if (much <= 0) return;
    g.globalAlpha = much;
    pane(g, lit, place);
    g.globalAlpha = 1;
  };
  /** A tree without its leaves, `high` tall. Its branches are one line, so that nothing gets darker where they meet. */
  const bareTree = (g: Pen, x: number, high: number, seed = 1) => {
    const q = seeded(seed);
    let [thick, thin] = ["", ""];
    const grow = (from: readonly [number, number], angle: number, long: number, left: number) => {
      const to = [from[0] + Math.sin(angle) * long, from[1] - Math.cos(angle) * long] as const;
      const path = `M${from[0].toFixed(1)} ${from[1].toFixed(1)}L${to[0].toFixed(1)} ${to[1].toFixed(1)}`;
      if (left > 1) thick += path;
      else thin += path;
      if (left > 0) for (const side of [-1, 1]) grow(to, angle + side * (0.3 + q() * 0.3), long * (0.66 + q() * 0.16), left - 1);
    };
    grow([x, 0], 0.04, high * 0.36, 3);
    line(g, near, high * 0.045, thick);
    line(g, near, high * 0.022, thin);
  };
  return { ...far, lit, awake, houses, windowsOf, goesOn, bareTree };
}
