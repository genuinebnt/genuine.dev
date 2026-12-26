import type { MakeOwnPage } from "../../costume";
import { TAU, glow, haze, smooth, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { at, fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { quietSnow, type Fir } from "./quietSnow";

/** The middle of the pile, and on it the open book with the owl behind it. */
const PILE = 24;
const [OPEN, LANTERN] = [10, -36];
const WOOD: readonly Fir[] = [[PILE + 104, 80, 0.85], [PILE + 130, 50, 1]];
/** Seconds of a minute at which a page begins to turn, and how long it takes. */
const [TURNS, TAKES] = [[11, 31, 51], 2.4] as const;
/** What is printed on a page, as the start, the bow and the end of each line, from the middle of the book outwards. */
const PRINT = [[6, -36.4, 15, -38.8, 24.4, -37], [6, -33.8, 15, -36.2, 25.4, -34.2], [6, -31.2, 15, -33.4, 20, -32.4]] as const;
/** How many lines the owl reads in a minute. */
const LINES = 15;

/** Wiki: three huge books, and an owl that reads the one on top. */
export const threeBooks: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { drift, trees, warm } = quietSnow(look);
  const { burns, glass, shed } = lamplight(look, warm);
  const ink = (day: number, night: number, colour: Rgb) => tone(light ? day : night, colour);
  const paper = light ? "#fffaf0" : "#e6dac2";
  const print = light ? "rgba(120,96,76,.5)" : "rgba(80,62,50,.6)";
  const gold = light ? "#d9a441" : "#d2a85c";
  const dark = light ? "#2c3040" : "#20242f";

  /** The lowest shows its back, the one on it the edges of its pages. */
  const pile = (g: Pen) => {
    fill(g, ink(0.8, 0.52, [84, 130, 100]), "M-50 1C-52 -4 -52 -10 -50 -14.6H48C50 -10 50 -4 48 1Z");
    line(g, gold, 1, "M-40 .4V-14M-36.6 .4V-14M35 .4V-14M38.4 .4V-14");
    line(g, gold, 0.9, "M-9 -7H7M-4 -4H2");
    const blue = ink(0.82, 0.56, [78, 122, 168]);
    fill(g, blue, "M-45 -26.6H42V-24.8H-41C-43 -23 -43 -18 -41 -16.4H42V-14.6H-45C-49 -17 -49 -24 -45 -26.6Z");
    fill(g, ink(0.86, 0.6, [240, 226, 200]), "M-41 -24.8H40Q38.6 -20.6 40 -16.4H-41C-43 -18 -43 -23 -41 -24.8Z");
  };
  /** The open book, seen a little from above: its back edge is higher up than the one before us. */
  const open = (g: Pen) => {
    fill(g, ink(0.86, 0.6, [178, 58, 60]), "M-33 -26.4L-27.6 -38H27.6L33 -26.4Z");
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, 1);
      fill(g, paper, "M0 -27Q14 -33 31.4 -28L27 -38.6Q12 -42.4 0 -37.4Z");
      for (const [x, y, bx, by, ex, ey] of PRINT) line(g, print, 0.6, `M${x} ${y}Q${bx} ${by} ${ex} ${ey}`);
      g.restore();
    }
    line(g, print, 0.6, "M0 -27V-37.4");
  };
  /** A page on its way from the right to the left, `over` from 0 to 1. */
  const page = (g: Pen, over: number) => {
    if (over <= 0 || over >= 1) return;
    const [along, up] = [Math.cos(over * Math.PI), Math.sin(over * Math.PI)];
    // It bends, and its front corner stays a little behind.
    const edge = `M0 -27Q${along * 14 + up * 7} ${-33 - up * 4} ${along * 31.4 + up * 6} ${-28 - up * 17}L${along * 27 - up} ${-38.6 - up * 15}Q${along * 12 + up} ${-42.4 - up * 4} 0 -37.4`;
    fill(g, paper, `${edge}Z`);
    PRINT.forEach(([x, y, bx, by, ex, ey], i) => {
      const on = (out: number, high: number) => `${along * out + (up * i * 2 * out) / 31.4} ${high - (up * 16 * out) / 31.4}`;
      line(g, print, 0.6, `M${on(x, y)}Q${on(bx, by)} ${on(ex, ey)}`);
    });
    g.globalAlpha = Math.min(1, up * 2.4);
    line(g, print, 0.5, edge);
    g.globalAlpha = 1;
  };
  const lantern = (g: Pen) => {
    const iron = ink(0.8, 0.6, light ? [70, 78, 100] : [120, 130, 156]);
    line(g, iron, 1, "M-3 -18.6C-3 -24 3 -24 3 -18.6");
    // By day it is out: one sees the glass, and the candle in it.
    fill(g, glass("#e6edf5", `rgb(${warm})`), "M-4.6 -3V-14.6H4.6V-3Z");
    if (!burns) fill(g, "#fffaf0", "M-1.6 -3V-8.4H1.6V-3Z");
    else fill(g, "#fff6dc", "M0 -4C-2.4 -4 -2.2 -7.4 0 -11C2.2 -7.4 2.4 -4 0 -4Z");
    line(g, iron, 1.2, "M-4.8 -3V-14.6M4.8 -3V-14.6");
    fill(g, iron, "M-6.6 0V-3H6.6V0ZM-6.4 -14.4L-3 -18.8H3L6.4 -14.4Z");
  };

  /** 44 high from the back edge of its book, and as wide as a barrel. Its eyes are drawn as time goes by. */
  const owl = (g: Pen) => {
    const plume = ink(0.82, 0.6, [150, 112, 84]);
    fill(g, plume, "M-16 2C-19 -12 -17 -28 -13 -37L-13.4 -45L-6.4 -41.6Q0 -43 6.4 -41.6L13.4 -45L13 -37C17 -28 19 -12 16 2Z");
    fill(g, ink(0.86, 0.68, [240, 222, 196]), "M-10 2C-12 -8 -9 -18 0 -19C9 -18 12 -8 10 2Z");
    line(g, ink(0.6, 0.5, [150, 112, 84]), 0.9, "M-5 -12l1.8 1.8l1.8 -1.8M1.4 -12l1.8 1.8l1.8 -1.8");
    fill(g, ink(0.9, 0.62, [118, 84, 62]), "M-15.6 -23C-21 -14 -19.6 -4 -14 2C-11.6 -6 -12 -16 -15.6 -23ZM15.6 -23C21 -14 19.6 -4 14 2C11.6 -6 12 -16 15.6 -23Z");
    for (const x of [-7, 7]) fill(g, light ? "#fff6e8" : "#ead9bd", `M${x - 7.4} -29a7.4 7.4 0 1 0 14.8 0a7.4 7.4 0 1 0 -14.8 0`);
    fill(g, gold, "M-2.4 -25.6Q0 -27.4 2.4 -25.6L0 -20.4Z");
  };
  const spectacles = (g: Pen) => line(g, ink(0.9, 0.9, light ? [70, 60, 66] : [54, 46, 52]), 1, "M-12.8 -28.6a5.8 5.8 0 1 0 11.6 0a5.8 5.8 0 1 0 -11.6 0M1.2 -28.6a5.8 5.8 0 1 0 11.6 0a5.8 5.8 0 1 0 -11.6 0M-1.2 -29.6Q0 -30.6 1.2 -29.6");

  return {
    beside: {
      view: (g) => {
        trees(g, WOOD);
        if (!light) {
          haze(g, PILE - 6, 1, 74, 5, 0, `rgb(${warm})`, 0.34);
          glow(g, PILE + LANTERN + 8, -36, 56, warm, 0.3);
        }
        at(g, PILE, 0, 0, 1, () => {
          pile(g);
          at(g, OPEN, -36, 0, 1, () => owl(g));
          at(g, OPEN, 0, 0, 1, () => open(g));
          at(g, LANTERN, -26.6, 0, 1, () => lantern(g));
        });
        for (const [dx, w, h] of [[-54, 28, 6], [52, 26, 5]] as const) drift(g, PILE + dx, w, h);
      },
      moves: (g, t) => {
        /** Slowly along a line, and quickly back to the start of the next. */
        const read = ((t / 60) * LINES) % 1;
        const looks = -1.5 + 3 * (read < 0.86 ? read / 0.86 : 1 - smooth((read - 0.86) / 0.14));
        shed(g, PILE + LANTERN, -34, 15, 0.16 + 0.05 * Math.sin((t / 60) * TAU * 13));
        at(g, PILE + OPEN, 0, 0, 1, () => {
          eyes(g, [[-7 + looks, -61.6], [7 + looks, -61.6]], 2.5, blinks(t, 7), dark);
          at(g, 0, -36, 0, 1, () => spectacles(g));
          for (const when of TURNS) page(g, smooth((t - when) / TAKES));
        });
      },
    },
  };
};
