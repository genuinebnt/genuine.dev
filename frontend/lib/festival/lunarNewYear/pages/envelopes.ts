import { TAU, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import type { quietCourt } from "./quietCourt";

/** A flower for every season: peony, lotus, chrysanthemum and plum. */
export const FLOWERS = ["peony", "lotus", "chrysanthemum", "plum"] as const;
type Flower = (typeof FLOWERS)[number];

/** A red envelope `w` wide, hung or held at the middle of its top edge, with a flower printed on it in gold. */
export function envelopes({ dye, red, deep, gilt, pick }: ReturnType<typeof quietCourt>) {
  const petals = (g: Pen, n: number, path: string, turn = 0) => {
    for (let i = 0; i < n; i++) at(g, 0, 0, turn + (i / n) * TAU, 1, () => fill(g, gilt, path));
  };
  /** One of them, 10 from its middle to its edge. */
  const flower = (g: Pen, which: Flower) => {
    const paper = dye(red);
    const middle = (r: number) => fill(g, paper, `M${-r} 0 a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0`);
    if (which === "plum") {
      petals(g, 5, "M0 -1 C-6.4 -3 -5.6 -10 0 -10 C5.6 -10 6.4 -3 0 -1 Z");
      middle(1.9);
    } else if (which === "chrysanthemum") {
      petals(g, 14, "M0 -2 C-1.9 -5 -1.6 -10 0 -10.4 C1.6 -10 1.9 -5 0 -2 Z");
      middle(2.2);
    } else if (which === "lotus") {
      for (const [turn, long] of [[-1.25, 0.94], [1.25, 0.94], [-0.66, 1.08], [0.66, 1.08], [0, 1.16]] as const) at(g, 0, 6, turn, long, () => {
        fill(g, paper, "M0 1 C-5.4 -4 -4.4 -10 0 -14.6 C4.4 -10 5.4 -4 0 1 Z");
        fill(g, gilt, "M0 0 C-4.2 -4 -3.4 -9.6 0 -13 C3.4 -9.6 4.2 -4 0 0 Z");
      });
    } else {
      petals(g, 7, "M0 -3 C-6 -5 -6 -11 -1.8 -10 L0 -8.8 L1.8 -10 C6 -11 6 -5 0 -3 Z");
      middle(6);
      petals(g, 5, "M0 0 C-4 -2 -3.4 -5.4 0 -5.2 C3.4 -5.4 4 -2 0 0 Z", 0.4);
      middle(1.2);
    }
  };
  return (g: Pen, w: number, which: Flower) => {
    const h = w * 1.42;
    fill(g, dye(red, 0.98), `M${-w / 2} 0 H${w / 2} V${h} H${-w / 2} Z`);
    fill(g, dye(deep, 0.94), `M${-w / 2} 0 H${w / 2} Q${w * 0.3} ${h * 0.22} 0 ${h * 0.24} Q${-w * 0.3} ${h * 0.22} ${-w / 2} 0 Z`);
    line(g, gilt, w * 0.035, `M${-w / 2} .3 Q${-w * 0.3} ${h * 0.22} 0 ${h * 0.24} Q${w * 0.3} ${h * 0.22} ${w / 2} .3`);
    line(g, pick("rgba(120,20,24,.4)", "rgba(40,8,14,.4)"), 0.4, `M${-w / 2} 0 H${w / 2} V${h} H${-w / 2} Z`);
    at(g, 0, h * 0.6, 0, w * 0.034, () => flower(g, which));
  };
}
