import type { Alive } from "../alive";
import { leftOut } from "../costume";
import { kit } from "../kit";
import { glow, seeded, type Look, type Pen, type Rgb } from "../look";
import { christmasIcon } from "./icon";

/** The big tree on the scene's sheet: its tip, its foot and half its width there. */
const TREE = { x: 1060, tip: 44, foot: 156, half: 33 };
/** The last days bring parcels, once the tree is full. */
const PARCELS = 3;
const DAYS = 26;
const RED: Rgb = [201, 57, 68];
const GOLD: Rgb = [226, 172, 72];
const BLUE: Rgb = [92, 140, 204];
const PLUM: Rgb = [150, 92, 168];

/** Advent: one more ball on the big tree every day, and parcels under it at the end. In the snow somebody has begun a snowman. */
export const christmasAlive = (look: Look): Alive => {
  const { light } = look;
  const k = kit(look, light ? [52, 62, 88] : [190, 204, 230]);
  const snow = light ? "#ffffff" : "rgb(206,216,234)";
  const shade = light ? "rgb(196,210,230)" : "rgb(140,154,184)";

  const ball = (g: Pen, day: number) => {
    const q = seeded(day * 53 + 11);
    // Evenly down the tree, though every other day hangs in its upper half.
    const u = 0.14 + 0.8 * Math.sqrt((((day * 7) % 24) + 0.5) / 24);
    const x = TREE.x + (((day * 0.618) % 1) * 2 - 1) * TREE.half * u * 0.86;
    const y = TREE.tip + (TREE.foot - TREE.tip) * u;
    const r = 1.7 + u * 1.1 + q() * 0.3;
    if (!light) glow(g, x, y, r * 3, [RED, GOLD, BLUE, PLUM][day % 4], 0.4);
    k.disc(g, x, y, r, k.wash([RED, GOLD, BLUE, PLUM][day % 4], 0.94), 0.35);
    k.disc(g, x - r * 0.32, y - r * 0.34, r * 0.28, "rgba(255,255,255,.8)", 0);
  };
  const parcel = (g: Pen, i: number) => {
    const [x, w, h, paper, bow] = ([[1030, 13, 10, RED, GOLD], [1080, 15, 8, BLUE, [240, 240, 246]], [1094, 9, 12, PLUM, GOLD]] as const)[i];
    k.plate(g, x, 166 - h, w, h, 0.8, k.wash(paper, 0.92), 0.5);
    k.form(g, `M${x + w / 2 - 1} ${166 - h}h2v${h}h-2Z`, k.wash(bow, 0.95), 0);
    k.draw(g, `M${x + w / 2} ${166 - h}q-5-4-3.4 0q-1.6 0 3.4 0q5-4 3.4 0`, 1.1, k.wash(bow, 0.95));
  };

  const lump = (g: Pen, x: number, y: number, r: number) => {
    k.disc(g, x, y, r, snow, 0.45, r * 0.94);
    k.form(g, `M${x + r * 0.9} ${y - r * 0.3}A${r} ${r} 0 0 1 ${x - r * 0.5} ${y + r * 0.8}A${r * 1.2} ${r * 1.2} 0 0 0 ${x + r * 0.9} ${y - r * 0.3}Z`, shade, 0);
  };
  const carrot = (g: Pen, x: number, y: number) => k.form(g, `M${x} ${y - 1}L${x + 6.4} ${y + 0.6}L${x} ${y + 1.2}Z`, k.wash([238, 134, 52], 0.95), 0.3);
  const snowman: Alive["secret"]["draw"] = (g, found) => {
    const [x, foot] = [962, 177];
    k.disc(g, x + 2, foot, 13, light ? "rgba(120,146,186,.25)" : "rgba(0,0,0,.3)", 0, 2);
    lump(g, x, foot - 7.4, 8);
    if (!found) {
      lump(g, x + 15, foot - 3, 3.4);
      return carrot(g, x + 9, foot - 0.6);
    }
    lump(g, x, foot - 18.4, 5.9);
    if (found === 1) return;
    lump(g, x, foot - 26.6, 4.3);
    const dark = light ? "#3a4358" : "#1b2130";
    for (const [dx, dy, r] of [[-1.2, -27.6, 0.6], [1.8, -27.6, 0.6], [0.4, -19.8, 0.7], [0.4, -16.4, 0.7]]) k.disc(g, x + dx, foot + dy, r, dark, 0);
    carrot(g, x + 0.6, foot - 26.2);
    k.draw(g, `M${x - 5.4} ${foot - 19}L${x - 13} ${foot - 25}M${x - 10.6} ${foot - 23}l-1-3.4M${x + 5.4} ${foot - 19}L${x + 12.6} ${foot - 23}M${x + 10} ${foot - 21.6}l2.6 1`, 0.9, k.wash([112, 82, 60], 0.9));
    k.form(g, `M${x - 4.6} ${foot - 24.2}q4.6 2.4 9.2 0l.4 2q-1.5.9-3 1.2l.6 5.2-2.8.2-.6-5q-2.4.1-4.2-1.6Z`, k.wash(RED, 0.94), 0.35);
    k.plate(g, x - 5, foot - 31.4, 10, 1.6, 0.6, dark, 0);
    k.plate(g, x - 3.2, foot - 38, 6.4, 7, 0.7, dark, 0);
    k.form(g, `M${x - 3.2} ${foot - 33.4}h6.4v1.6h-6.4Z`, k.wash(RED, 0.94), 0);
  };

  return {
    icon: christmasIcon,
    sign: {
      stand: ({ w, h, phone }) => (phone ? { x: w - 211, y: h - 38, size: 0.9 } : { x: w - 520, y: h - 46, size: 1.35 }),
      board: (g) => {
        const wood = k.wash([158, 116, 80], 0.9);
        k.form(g, "M-2-14L2-14L2.4 1L-2.4 1Z", k.wash([124, 88, 62], 0.9), 0.5);
        k.plate(g, -17, -42, 34, 28, 2, wood, 0.7);
        k.draw(g, "M-15-32.6Q0-33.6 15-32.4M-15-23.4Q0-22.6 15-23.6", 0.5, k.wash([112, 78, 54], 0.8));
        k.form(g, "M-19-41.5Q-19-46-13-45.4Q-8-48 0-46.4Q9-48.4 14-45.4Q19.4-45.6 19-41.5Q14-39.6 9-41.2Q3-39 -3-41Q-12-39-19-41.5Z", snow, 0.4);
        k.form(g, "M-7 1Q-5-3 0-2.6Q6-3 8 1Z", snow, 0);
      },
      face: { up: 27, size: 1.15, ink: light ? "#3d2a1c" : "#fbe9cc" },
    },
    tale: {
      chapters: DAYS,
      draw: (g, day) => {
        for (let i = 0; i <= Math.min(day, DAYS - PARCELS - 1); i++) ball(g, i);
        for (let i = 0; i < day - (DAYS - PARCELS - 1); i++) parcel(g, i);
      },
    },
    lamps: leftOut("Each is lit where it is drawn: they are on trees, on wires and in moving windows."),
    secret: { spot: { x: 944, y: 138, w: 40, h: 42 }, draw: snowman },
  };
};
