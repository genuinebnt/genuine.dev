import { type Drawing, type Part } from "../costume";
import { firs, pineInk } from "../firs";
import { glow, haze, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { WELCOME, thinningOut } from "../onTools";
import { at, fill, line } from "../pen";
import { snowInks, snowfall } from "../snow";
import { warmInk } from "./inks";

/** Seconds in which the lights of the thinking tree come on, stay, and go out. */
const LIGHTS = 2.4;
const WELCOME_FIRS = [[-0.38, 26], [-0.29, 40], [0.27, 44], [0.36, 30], [0.43, 20]];
/** The thinking tree's lights, from the lowest branch up. */
const TREE_LIGHTS = [[-3.8, -2.4], [0.6, -2.6], [4, -2.2], [-2.6, -6.6], [2.2, -6.8], [-0.4, -10.4], [1.4, -11.8]];

const dot = (x: number, y: number, R: number) => `M${x - R} ${y} a${R} ${R} 0 1 0 ${R * 2} 0 a${R} ${R} 0 1 0 ${-R * 2} 0`;
/** Christmas on the site's own tools: the assistant, the clock and ⌘K. */
export function tools(look: Look) {
  const { light, tone } = look;
  const { snowEdge } = snowInks(look);
  const { fir } = firs(look);
  const { snowOn } = snowfall(look);
  const pine = pineInk(look);
  const warm = warmInk(look);
  const wood: Rgb = light ? [118, 84, 58] : [158, 122, 96];

  /** Snow with a few firs on it, its middle at x 0. */
  const clearing = (g: Pen, foot: number) => {
    const q = seeded(44);
    const end = WELCOME / 2;
    const top = (x: number) => foot - Math.cos((x / WELCOME) * Math.PI) * 4;
    if (!light) haze(g, 0, foot - 2, 74, 9, 0, `rgb(${warm})`, 0.3);
    for (const [share, h] of WELCOME_FIRS) fir(g, q, share * WELCOME, top(share * WELCOME) + 2, h, light ? 0.6 : 0.4);
    g.fillStyle = thinningOut(g, -end, WELCOME, light ? [255, 255, 255] : [168, 190, 224], 0.9, 0.16);
    g.beginPath();
    g.moveTo(-end, foot + 4);
    for (let x = -end; x <= end; x += 3) g.lineTo(x, top(x));
    g.quadraticCurveTo(0, foot + 8, -end, foot + 4);
    g.fill();
    if (light) line(g, tone(0.28, snowEdge), 0.6, `M-110 ${top(110)} Q0 ${foot - 9} 110 ${top(110)}`);
  };
  /** The assistant's sign before a conversation stands in a small snowy clearing. */
  const welcome = ({ box, index }: Part): Drawing => ({
    area: { x: (box.w - WELCOME) / 2 - 10, y: -12, w: WELCOME + 20, h: box.h + 24 },
    still: (g) => {
      at(g, box.w / 2, 0, 0, 1, () => clearing(g, box.h + 2));
      snowOn(g, box, 3.8, index + 11, { ice: 1 });
    },
  });

  /** A tree 16 high, with the assistant's star on top. `t` is seconds; at 0 every light is on. */
  const tree = (g: Pen, t: number) => {
    for (const [y, r, h] of [[-1.6, 6.2, 6.4], [-5.6, 4.9, 6], [-9.6, 3.4, 5.4]]) fill(g, tone(light ? 0.9 : 0.74, pine), `M${-r} ${y} L0 ${y - h} L${r} ${y} Q0 ${y + 1.4} ${-r} ${y} z`);
    fill(g, tone(0.8, wood), "M-.9 -1.4 h1.8 v2.2 h-1.8 z");
    const inks: Rgb[] = [warm, [226, 84, 84], [120, 180, 226]];
    // The round begins with every light on, which is also how the tree looks without motion.
    const round = (t / LIGHTS + 0.85) % 1;
    TREE_LIGHTS.forEach(([x, y], i) => {
      const on = smooth(round * 9 - i) * (1 - smooth((round - 0.93) / 0.07));
      if (!light && on) glow(g, x, y, 3.4, inks[i % 3], 0.5 * on);
      fill(g, `rgba(${inks[i % 3]},${0.25 + 0.75 * on})`, dot(x, y, 0.85));
    });
    fill(g, light ? "#8a63d2" : "#b69cf4", "M0 -20.6 Q.5 -17.4 3.6 -16.8 Q.5 -16.2 0 -13 Q-.5 -16.2 -3.6 -16.8 Q-.5 -17.4 0 -20.6 Z");
  };
  /** In place of the assistant's star while it works. */
  const thinking = ({ box }: Part): Drawing => ({
    area: { x: box.w / 2 - 14, y: box.h / 2 - 15, w: 28, h: 30 },
    replaces: true,
    isSign: true,
    move: (g, t) => at(g, box.w / 2, box.h / 2 + 11, 0, 1.12, () => tree(g, t)),
  });

  /** A small decorated fir before the date, on the day itself. */
  const christmasDate = ({ box }: Part): Drawing => ({
    area: { x: -22, y: box.h - 32, w: 22, h: 34 },
    still: (g) =>
      at(g, -11, box.h, 0, 1, () => {
        fir(g, seeded(8), 0, 0, 24, light ? 0.95 : 0.74);
        g.fillStyle = light ? "#d99a26" : `rgb(${warm})`;
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const R = i % 2 ? 1 : 2.3;
          g.lineTo(Math.sin((i * Math.PI) / 5) * R, -24.6 - Math.cos((i * Math.PI) / 5) * R);
        }
        g.fill();
        for (const [x, y] of [[-1.8, -14], [2.2, -11], [-3.6, -6.6], [0.8, -5.8], [4, -4.6]]) fill(g, light ? "#b8323c" : "#e25454", dot(x, y, 0.9));
      }),
  });


  return { welcome, thinking, christmasDate };
}
