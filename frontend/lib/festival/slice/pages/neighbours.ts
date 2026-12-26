import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place, type Skin } from "../../people";
import { eyes } from "../../small";
import type { Holidays } from "./holidays";

type Hair = "bob" | "crop" | "short" | "tail" | "bunches" | "perm" | "bun" | "bald" | "cap" | "bowl";
export type Neighbour = { skin: Skin; hair: Hair; ink: string; glasses?: boolean; whiskers?: string; brows?: string; cap?: string; isYoung?: boolean };
/**
 * How a face looks: turned to the left (-1) or to the right (1), how far down, how far the eyes are open, how much it smiles, how wide it laughs, how round the mouth is,
 * how high the brows are, how red the cheeks. `tongue` is its colour, `out` how much of it one sees, and `aside` how far it goes to the corner of the mouth; with `gap` a tooth is missing in front.
 */
export type Face = {
  turn?: number; down?: number; open?: number; smile?: number; laughs?: number; says?: number; brows?: number; blush?: number; isMerry?: boolean; tongue?: string; out?: number; aside?: number; gap?: boolean; squints?: number;
};
/** The same from the side, looking to the right: `opens` is how far the jaw is down. */
export type Side = { opens?: number; open?: number; smile?: number; brows?: number; down?: number; blown?: number; flutter?: number; isMerry?: boolean; hasMilk?: number };

/** The people of the small town. Their heads are 19 high, the middle of them at 0, 0, with the thin line of the theme round everything. */
export function neighbours({ inked, inside, rim, dark, mouthInk, white }: Holidays) {
  /** What of the hair is behind the head, and what lies over it. `x` is how far the face has turned. */
  const behind: Partial<Record<Hair, (g: Pen, ink: string, x: number) => void>> = {
    bob: (g, ink) => inked(g, ink, "M-10.6 -1C-12.6 -15 12.6 -15 10.6 -1L11.4 7.6Q8 10 5 8.6H-5Q-8 10 -11.4 7.6Z"),
    bowl: (g, ink) => inked(g, ink, "M-10 -1C-12 -14 12 -14 10 -1L9.6 3H-9.6Z"),
    tail: (g, ink, x) => {
      // It sticks out at the side from which the face has turned away; from the front it lies over the left shoulder, and behind the neck it gets to the other side.
      const sticksOut = x > 0 ? smooth(x / 1.2) : smooth((-x - 0.7) / 1.05);
      const side = x < 0 ? 1 : -1;
      const far = Math.max(Math.abs(x), 1.2);
      const between = (lies: Place, [dx, y]: Place) => mix(lies, [side * dx, y], sticksOut);
      inked(g, ink, `M${between([-5, -8], [far * 1.6, -8])}C${between([-10, -8], [far * 3 + 6, -15])} ${between([-13.6, 2], [far * 4.4 + 8, -6])} ${between([-12, 10], [far * 4 + 6, 4])}Q${between([-9.6, 14.6], [far * 3 + 3, 8])} ${between([-5.6, 9], [far * 2 + 2, 3])}Z`);
    },
    bunches: (g, ink, x) => { for (const side of [-1, 1]) inked(g, ink, `M${side * 8 - x * 0.5} -6C${side * 15 - x * 0.5} -12 ${side * 17 - x * 0.5} -2 ${side * 14 - x * 0.5} 5Q${side * 11 - x * 0.5} 4 ${side * 9 - x * 0.5} -1Z`); },
    perm: (g, ink) => inked(g, ink, "M-8 7C-13.6 7 -13.4 0 -11.4 -2C-14.6 -6 -11 -11.4 -7.4 -10.4C-6 -15 -.6 -15 1 -12.6C4 -15.4 9 -13.6 8.6 -9.8C13 -9.4 14 -4 11.4 -1.4C14 2 12.4 7 8 7Z"),
    bun: (g, ink, x) => inked(g, ink, `M${-4 - x * 0.7} -9C${-7 - x * 0.7} -17 ${7 - x * 0.7} -17 ${4 - x * 0.7} -9Z`),
  };
  const over: Record<Hair, (g: Pen, ink: string, x: number, cap?: string) => void> = {
    bob: (g, ink, x) => inked(g, ink, `M-9.6 2C-12 -14.6 12 -14.6 9.6 2Q9.2 -3 ${7 + x * 0.3} -4.6Q${x} -3.4 ${-7 + x * 0.3} -4.6Q-9.2 -3 -9.6 2Z`, 0.7),
    bowl: (g, ink, x) => inked(g, ink, `M-9.8 0C-12 -14.6 12 -14.6 9.8 0L${8 + x * 0.3} -4Q${x} -5.2 ${-8 + x * 0.3} -4Z`, 0.7),
    crop: (g, ink, x) => inked(g, ink, `M-9.4 -2C-11 -13 11 -13 9.4 -2Q8.6 -6 ${6 + x * 0.4} -7.4Q${x * 0.6} -8.4 ${-6 + x * 0.4} -7.4Q-8.6 -6 -9.4 -2Z`, 0.7),
    short: (g, ink, x) => inked(g, ink, `M-9.4 -.6C-12.4 -14.8 11.4 -15.4 9.4 -.6L8.4 -3Q8.4 -5.8 ${5 + x * 0.4} -7.4Q${-1 + x * 0.4} -5 ${-6 + x * 0.4} -7.8Q-8.4 -5.4 -8.4 -3Z`, 0.7),
    tail: (g, ink, x) => inked(g, ink, `M-9.4 0C-11.4 -14.4 11.4 -14.4 9.4 0Q9 -5.4 ${4 + x * 0.6} -7Q${x * 0.6 - 2} -5.6 ${-5 + x * 0.5} -4.4Q-8.6 -3.6 -9.4 0Z`, 0.7),
    bunches: (g, ink, x) => { inked(g, ink, `M-9.4 0C-11.4 -14.4 11.4 -14.4 9.4 0Q8.8 -4.8 ${6 + x * 0.4} -6Q${x * 0.5} -4.4 ${-6 + x * 0.4} -6Q-8.8 -4.8 -9.4 0Z`, 0.7); line(g, rim, 0.5, `M${x * 0.3} -11.4V-5.6`); },
    perm: (g, ink, x) => inked(g, ink, `M-9.4 0C-11 -4 -9 -8 -7 -7C-5 -10.6 -2 -9.6 ${x * 0.4} -7.4C2 -10.6 6 -10 7 -7C9.4 -8 10.6 -4 9.4 0C11.6 -8 9 -13.4 0 -13.4C-9 -13.4 -11.6 -8 -9.4 0Z`, 0.7),
    bun: (g, ink, x) => inked(g, ink, `M-9.2 0C-11 -14 11 -14 9.2 0Q8.4 -6 ${x * 0.9} -8Q-8.4 -6 -9.2 0Z`, 0.7),
    bald: (g, ink, x) => { for (const side of [-1, 1]) inked(g, ink, `M${side * 8.6 - x * 0.3} -4.4Q${side * 12 - x * 0.3} -3.4 ${side * 11.4 - x * 0.3} 2Q${side * 9.4 - x * 0.3} 4 ${side * 8.4 - x * 0.3} 1.6Z`, 0.7); },
    cap: (g, ink, x, cap) => {
      inked(g, ink, "M-9.6 1.6L-9.4 -5H9.4L9.6 1.6Q8.6 -2 8 -4H-8Q-8.6 -2 -9.6 1.6Z", 0.6);
      inked(g, cap ?? ink, "M-10 -4.4C-11 -15.6 11 -15.6 10 -4.4Z", 0.8);
      inked(g, cap ?? ink, `M${-9 + x * 0.8} -4.8Q${x} -8 ${9 + x * 0.8} -4.8Q${x * 1.4} -2 ${-9 + x * 0.8} -4.8Z`, 0.8);
    },
  };

  const front = (g: Pen, who: Neighbour, { turn = 0, down = 0, open = 1, smile = 1, laughs = 0, says = 0, brows = 0, blush = 1, isMerry = false, tongue, out = 0, aside = 0, gap = false, squints = 0 }: Face = {}) => {
    const { skin, hair, ink } = who;
    const x = turn * 2.7;
    behind[hair]?.(g, ink, x);
    for (const side of [-1, 1]) inked(g, skin.skin, `M${side * 8.4 - x * 0.3} -1.8Q${side * 11.6 - x * 0.3} -2.6 ${side * 11.2 - x * 0.3} .8Q${side * 10.4 - x * 0.3} 3.2 ${side * 8.2 - x * 0.3} 2.4Z`, 0.7);
    const shape = `M-9 -1.4C-9.4 -12.6 9.4 -12.6 9 -1.4C9 ${5 + 0.5 * laughs} 5 ${9.6 + laughs} ${x * 0.12} ${9.6 + laughs}C-5 ${9.6 + laughs} -9 ${5 + 0.5 * laughs} -9 -1.4Z`;
    inked(g, skin.skin, shape, 0.8);
    inside(g, shape, () => { for (const side of [-1, 1]) oval(g, skin.blush, side * 5.8 + x, 3.4 + down, 2.1 * blush, 1.4 * blush); });
    at(g, x, down, 0, 1, () => {
      const sights: readonly Place[] = [[-3.8 + x * 0.1, 0], [3.8 + x * 0.1, 0]];
      if (isMerry) line(g, dark, 1.1, sights.map(([ex]) => `M${ex - 1.8} .6q1.8 -2.4 3.6 0`).join(""));
      else if (squints > 0.1) for (const [ex, ey] of sights) {
        // It looks at the tip of its own nose, or of something else.
        const inner = -Math.sign(ex - x * 0.1);
        oval(g, dark, ex, ey, 1.5 + 1.3 * squints);
        oval(g, white, ex, ey, 2.2 * squints);
        oval(g, dark, ex + inner * 0.8 * squints, ey + 0.8 * squints, 1.5 - 0.3 * squints);
      } else eyes(g, sights, 1.5, open, dark);
      line(g, who.brows ?? (hair === "bald" ? who.whiskers ?? ink : ink), 0.9, sights.map(([ex], i) => `M${ex - 1.9} ${-3.8 - brows + (i ? 0 : 0.2)}q1.9 -1.2 3.8 0`).join(""));
      line(g, skin.shade, 0.9, "M-.8 2.6q.8 .8 1.6 0");
      if (who.glasses) line(g, rim, 0.8, `${sights.map(([ex]) => `M${ex - 3} 0a3 2.8 0 1 0 6 0a3 2.8 0 1 0 -6 0`).join("")}M-.9 -.4q.9 -.7 1.8 0`);
      const wide = Math.max(laughs, 0.7 * out);
      // Whatever a mouth does, it begins as the thin line it was before.
      const isOpen = smooth((wide - 0.12) / 0.25);
      const smiles = `M-2.4 5q2.4 ${2.2 * smile} 4.8 0`;
      if (says > 0.05) { const isRound = smooth(says / 0.35); oval(g, mouthInk, 0, 5.4, 2.4 - 1.1 * isRound + 0.7 * says, 0.45 + 0.35 * isRound + 1.7 * says); }
      else if (wide > 0.12) {
        const half = 2.4 + 1.3 * wide * isOpen;
        const [corner, top, low] = [5 - 0.8 * isOpen, 5 + 2.2 * smile * (1 - isOpen) - 0.1 * isOpen, (5 + 1.1 * smile) * (1 - isOpen) + (5.2 + 3.4 * wide) * isOpen];
        const round = half * (0.5 + 0.4 * isOpen);
        const mouth = `M${-half} ${corner}Q0 ${top} ${half} ${corner}Q${round} ${low} 0 ${low}Q${-round} ${low} ${-half} ${corner}Z`;
        fill(g, mouthInk, mouth);
        inside(g, mouth, () => {
          if (out < 0.2) fill(g, white, `M${-half} 3.6H${half}V${5.6}H${-half}Z`);
          if (gap) fill(g, mouthInk, "M-1.5 3H.7V6.4H-1.5Z");
        });
        line(g, rim, 0.5, mouth);
        if (isOpen < 1) { g.save(); g.globalAlpha *= 1 - isOpen; line(g, dark, 0.9, smiles); g.restore(); }
        if (out > 0.05 && tongue) {
          const long = 1.6 + 5.4 * out;
          at(g, 1.3 * aside, 6 - 0.4 * aside, -0.62 * aside, Math.max(0.01, isOpen), () => {
            g.translate(0, -6);
            inked(g, tongue, `M-2.1 5.6V${4 + long}Q-2.1 ${6.8 + long} 0 ${6.8 + long}Q2.1 ${6.8 + long} 2.1 ${4 + long}V5.6Z`, 0.7);
            line(g, rim, 0.4, `M0 6V${4 + long}`);
          });
        }
      } else line(g, dark, 0.9, smiles);
      if (who.whiskers) inked(g, who.whiskers, "M0 3.7Q-3 2.9 -4.6 5.2Q-2 6 0 4.9Q2 6 4.6 5.2Q3 2.9 0 3.7Z", 0.5);
    });
    over[hair](g, ink, x, who.cap);
  };

  /** Hair as one sees it from the side. */
  const sideHair: Partial<Record<Hair, string>> = {
    crop: "M4.6 -9.6C2 -13 -10.6 -12.4 -10.4 -1.6C-10.2 2 -8 4.4 -6 4.6L-4.4 1L-2.6 -.4L-2.4 -4.4C0 -4.8 5.6 -5.6 7 -6.6Q6.4 -9 4.6 -9.6Z",
    bald: "M-2.6 -5C-5 -6.4 -9.6 -5 -10 -.8C-10 2.8 -8 5 -5.6 5L-4.4 1L-2.4 -.6Z",
    short: "M5 -9.4C3 -14 -11 -13.6 -10.6 -1.4C-10.4 2.4 -8.4 5 -6 5L-4.4 1L-2.4 .4L-2.2 -4.2C1 -4 5.4 -5.4 7.6 -6Q7.4 -9.4 5 -9.4Z",
    bowl: "M7 -7.6C5.6 -13.6 -10.6 -14 -10.4 -1C-10.4 2.6 -8.6 4 -6.4 4L-5 .6H-2.2L-1.8 -3.4H8.2Q8.4 -5.6 7 -7.6Z",
  };
  const side = (g: Pen, who: Neighbour, { opens = 0, open = 1, smile = 1, brows = 0, down = 0, blown = 0, flutter = 0, isMerry = false, hasMilk = 0 }: Side = {}) => {
    const { skin, hair, ink, isYoung = false } = who;
    const jaw = (isYoung ? 2.3 : 3.2) * opens;
    if (opens > 0.08) fill(g, mouthInk, `M1.6 3.4L8.6 2.6L${8 - opens} ${6 + jaw}L2 ${5.4 + jaw}Z`);
    // A child's forehead is round, and its nose is short and turned up.
    const nose = isYoung ? "C7.6 -10 9.4 -6.6 8.7 -3.4Q8.3 -1.6 9 -1.2Q11.2 -1.9 11 .3Q10.7 1.9 8.8 2L8.5 3.4" : "C6.8 -9.6 8 -6.4 7.8 -3.6L10.2 .2Q10.8 1.8 8.7 2L8.5 3.4";
    const face = `M-8.8 -2C-8.8 -11.4 -2 -12.4 3 -10.8${nose}${opens > 0.08 ? `Q4.4 3.4 3 ${4.4 + 0.3 * jaw}Q3.4 ${5.6 + jaw} ${7.6 - 0.8 * opens} ${5 + jaw}` : "L7.4 4.4L8.4 5.2"}Q${8.6 - 1.2 * opens} ${8.6 + 0.8 * jaw} ${4.4 - 0.8 * opens} ${9.4 + 0.66 * jaw}C0 ${10 + 0.5 * jaw} -3.4 9 -4.8 6C-7.6 5 -8.8 2 -8.8 -2Z`;
    inked(g, skin.skin, face, 0.8);
    if (isYoung) oval(g, skin.blush, 2.2, 3 + 0.3 * jaw, 2.9, 2.1); else oval(g, skin.blush, 2.6, 3.2 + 0.3 * jaw, 2.2, 1.5);
    if (isMerry) line(g, dark, 1.1, "M3.2 -1q1.6 -2.4 3.2 -.4");
    else eyes(g, [[isYoung ? 5.2 : 4.8, -1.4 + down]], isYoung ? 1.9 : 1.5, open, dark);
    line(g, who.brows ?? ink, isYoung ? 0.8 : 1, `M2.6 ${-4.8 - brows}q2.2 -1.4 4 -.2`);
    if (who.glasses) line(g, rim, 0.8, "M2 -1.4a2.9 2.8 0 1 0 5.8 0a2.9 2.8 0 1 0 -5.8 0M2 -1.8L-3 -1.4");
    if (opens <= 0.08) line(g, dark, 0.8, `M8 4.4Q6 ${4.4 + 1.4 * smile} 4.2 ${4.2}`);
    if (who.whiskers) inked(g, who.whiskers, "M9 2.4Q5.6 2 4 5Q7 5.2 8.8 4Z", 0.5);
    if (hasMilk > 0.05) { g.globalAlpha = Math.min(1, hasMilk); inked(g, white, "M9.4 1.6Q5.4 1 3.4 4Q5.6 5.4 8.8 3.8Q10.4 3 9.4 1.6Z", 0.5); g.globalAlpha = 1; }
    if (blown > 0) {
      // The wind has all of it: every strand goes straight back, and its tip never keeps still.
      const tip = (i: number, long: number): Place => [-8 - long * blown, -10.4 + i * 3 + (1 - blown) * (4 + i * 2) + 1.3 * blown * Math.sin(flutter + i * 1.9)];
      const tips = [tip(0, 11), tip(1, 14), tip(2, 12.6), tip(3, 13), tip(4, 9)];
      const fringe = 1 - blown;
      const strands = `M${6.4 + 0.8 * fringe} ${-8.4 + 6.4 * fringe}C3 ${-13.6 + 1.4 * fringe} -5 -13.6 ${tips[0]}${tips.slice(1).map(([x, y], i) => `Q${-9.6 - i * 0.3} ${-10 + i * 3} ${-7 - i * 0.4} ${-8 + i * 2.9}Q${-10 - i * 0.3} ${-7 + i * 3} ${x} ${y}`).join("")}L-5.4 4.4L-3.6 .8L-2.4 -4.2Q2 ${-7.4 + 1.6 * fringe} ${6.4 + 0.8 * fringe} ${-8.4 + 6.4 * fringe}Z`;
      inked(g, ink, strands, 0.7);
    } else inked(g, ink, sideHair[hair] ?? sideHair.short!, 0.7);
    // The ear.
    inked(g, skin.skin, "M-3.6 -1.4Q-6 -2.4 -6 .4Q-5.6 3 -3 2.2Z", 0.7);
  };

  return { front, side };
}
