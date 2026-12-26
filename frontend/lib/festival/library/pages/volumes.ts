import { seeded, smooth, type Pen, type Rgb } from "../../look";
import { at, fill, line } from "../../pen";
import type { QuietRoom } from "./quietRoom";

/** How far along a line of writing somebody is, from 0 to 1, and then quickly back to where the next one begins. */
export const lineByLine = (lines: number) => {
  const along = ((lines % 1) + 1) % 1;
  return along < 0.84 ? along / 0.84 : 1 - smooth((along - 0.84) / 0.16);
};

/** Books as one sees them from near by, for the pictures of the library. None of them has a word on it that could be read. */
export function volumes(room: QuietRoom) {
  const { ink, wash, inked, inside, soft, sign, paper, edge, written, white } = room;
  const gold = wash(ink.brass, 0.95, 0.86);
  /** Its foot at x, 0: a book that stands with its back to us, a pale label or gold bands on it, and perhaps a number. */
  const standing = (g: Pen, x: number, wide: number, high: number, cloth: Rgb, { number, day = 0.86, bands = !number }: { number?: string; day?: number; bands?: boolean } = {}) => {
    inked(g, wash(cloth, day), `M${x} 0V${1.4 - high}Q${x + wide / 2} ${-high - 0.6} ${x + wide} ${1.4 - high}V0Z`, 0.8);
    if (number) {
      inked(g, paper, `M${x + 1} ${-high * 0.74}H${x + wide - 1}V${-high * 0.3}H${x + 1}Z`, 0);
      sign(g, number, x + wide / 2, -high * 0.51, Math.min(11, high * 0.42), room.dark);
    }
    if (bands) line(g, gold, 1, `M${x + 1} ${-high * 0.82}H${x + wide - 1}M${x + 1} ${-high * 0.72}H${x + wide - 1}M${x + 1} ${-high * 0.16}H${x + wide - 1}`);
  };
  /** One that lies, its back to us: its foot at y. */
  const lying = (g: Pen, x: number, y: number, wide: number, thick: number, cloth: Rgb, number?: string) => {
    inked(g, wash(cloth), `M${x + 1} ${y}H${x + wide - 1}Q${x + wide + 0.6} ${y - thick / 2} ${x + wide - 1} ${y - thick}H${x + 1}Q${x - 0.6} ${y - thick / 2} ${x + 1} ${y}Z`, 0.8);
    if (number) {
      fill(g, paper, `M${x + wide * 0.32} ${y - 0.8}H${x + wide * 0.68}V${y - thick + 0.8}H${x + wide * 0.32}Z`);
      sign(g, number, x + wide / 2, y - thick / 2, thick * 0.92, room.dark);
    } else line(g, gold, 1, `M${x + wide * 0.14} ${y - 0.8}V${y - thick + 0.8}M${x + wide * 0.2} ${y - 0.8}V${y - thick + 0.8}M${x + wide * 0.86} ${y - 0.8}V${y - thick + 0.8}`);
  };
  /** Lines of writing, `rows` of them, `gap` apart and `wide` across: words of every length, and a short last line. */
  const writing = (g: Pen, x: number, y: number, wide: number, rows: number, gap = 4, seed = 1, weight = 1.1, colour = written) => {
    const q = seeded(seed);
    const words: string[] = [];
    for (let row = 0; row < rows; row++) {
      const end = row === rows - 1 ? wide * (0.35 + 0.4 * q()) : wide * (0.92 + 0.08 * q());
      for (let from = row ? 0 : wide * 0.08; from < end - 1.5; ) {
        const long = Math.min(end - from, 2.4 + q() * 8);
        words.push(`M${(x + from).toFixed(1)} ${(y + row * gap).toFixed(1)}h${long.toFixed(1)}`);
        from += long + 1.9 + weight * 0.4;
      }
    }
    line(g, colour, weight, words.join(""));
  };
  /** An open book that faces us, `wide` across from edge to edge and `high`, the foot of its fold at 0, 0. What is on its two pages is drawn from the upper left corner of each. */
  const open = (g: Pen, wide: number, high: number, cloth: Rgb, left?: (g: Pen, w: number, h: number) => void, right?: (g: Pen, w: number, h: number) => void) => {
    const half = wide / 2;
    inked(g, wash(cloth), `M${-half - 2.4} 1.4V${-high - 1}Q${-half * 0.5} ${-high - 5} 0 ${-high + 0.6}Q${half * 0.5} ${-high - 5} ${half + 2.4} ${-high - 1}V1.4Q${half * 0.5} -1.6 0 2.4Q${-half * 0.5} -1.6 ${-half - 2.4} 1.4Z`, 0.9);
    for (const side of [-1, 1]) {
      const page = `M0 1Q${side * half * 0.5} -3.4 ${side * half} -.4V${-high}Q${side * half * 0.5} ${-high - 3.6} 0 ${-high + 1.6}Z`;
      inked(g, paper, page, 0.7);
      inside(g, page, () => {
        const fold = g.createLinearGradient(0, 0, side * 9, 0);
        fold.addColorStop(0, room.light ? "rgba(140,112,84,.34)" : "rgba(30,20,20,.42)");
        fold.addColorStop(1, "rgba(140,112,84,0)");
        fill(g, fold, `M0 3H${side * 9}V${-high - 4}H0Z`);
        at(g, side < 0 ? -half : 0, -high, 0, 1, () => (side < 0 ? left : right)?.(g, half, high));
      });
    }
    line(g, soft, 0.7, `M0 1V${-high + 1.6}`);
  };
  return { gold, standing, lying, writing, open, white, edge };
}
