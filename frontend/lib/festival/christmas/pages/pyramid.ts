import type { MakeOwnPage } from "../../costume";
import { TAU, glow, haze, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { at, fill, line } from "../../pen";
import { DAY_LAMP } from "../inks";
import { blinks, eyes } from "../../small";
import { quietSnow, type Fir } from "./quietSnow";

const FIRS: readonly Fir[] = [[-92, 62, 0.45], [128, 70, 0.5], [-148, 44, 0.8], [-116, 74, 0.9], [-74, 40, 1], [152, 50, 1], [180, 36, 0.8]];
/** The floors of the pyramid from below: how high each lies, how far it reaches to each side, and how far out and how low its figure stands. */
const FLOORS = [[-15, 24, 10.9, 1.6], [-34, 18.6, 11.5, -0.4], [-50, 14, 8.7, -0.4], [-64, 10, 6.2, -0.4]] as const;
const HUB = -79;
/** Its warm air turns the wings this often in a minute, and the floors with them. */
const ROUNDS = 3;
const CHILD = 56;

/** Topics: a Christmas pyramid. It has a figure on every floor, all of them turn, and a child cannot stop looking. */
export const pyramid: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { white, edge, drift, trees, warm } = quietSnow(look);
  const { shed } = lamplight(look, warm);
  const flame = light ? DAY_LAMP : `rgb(${warm})`;
  const ink = (day: number, night: number, colour: Rgb) => tone(light ? day : night, colour);
  const wood = ink(0.7, 0.6, [150, 104, 68]);
  const plank = ink(0.86, 0.68, [186, 134, 88]);
  const red = ink(0.82, 0.7, [198, 58, 62]);
  const green = ink(0.8, 0.62, [84, 130, 100]);
  const skin = ink(0.94, 0.86, [240, 196, 166]);
  const dark = light ? "#2c3040" : "#20242f";

  /** White things need an edge on a white page. */
  const pale = (g: Pen, path: string, width = 0.5) => (fill(g, white, path), line(g, edge, width, path));

  // ── One figure for each floor, about 12 high, cut from wood ──
  const FIGURES: readonly ((g: Pen) => void)[] = [
    (g) => {
      pale(g, "M-6.4 0L-5.8 -5.4Q-7.4 -8.4 -4 -8.8L2.4 -8.6L4.4 -13L8.4 -12.2L8 -10.4L5.6 -9.8L4.6 -5.4L5 0H3.4L2.6 -4.4H-3.2L-4.6 0Z", 0.4);
      line(g, light ? edge : white, 0.8, "M5 -13C3.4 -15.4 4 -17 3 -18.4M4 -15.8L1.8 -16.6M5.6 -13C6.4 -15 7.4 -15.8 7.2 -17.6");
    },
    (g) => {
      fill(g, wood, "M-0.9 0H0.9V-3H-0.9Z");
      fill(g, green, "M0 -13.4L3.4 -8.2H2L5 -2.6H-5L-2 -8.2H-3.4Z");
    },
    (g) => {
      fill(g, ink(0.9, 0.84, [226, 178, 84]), "M-0.6 -6.6C-6 -11 -8 -6.8 -5 -3.8ZM0.6 -6.6C6 -11 8 -6.8 5 -3.8Z");
      pale(g, "M-3.4 0L-1 -8H1L3.4 0Z", 0.4);
      fill(g, skin, "M-1.9 -9.4a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0");
    },
    (g) => fill(g, ink(0.92, 0.88, [226, 178, 84]), "M0 -10L1.7 -6.5L5.4 -6L2.7 -3.4L3.4 0L0 -1.8L-3.4 0L-2.7 -3.4L-5.4 -6L-1.7 -6.5Z"),
  ];
  const floor = (g: Pen, y: number, half: number) => {
    g.fillStyle = plank;
    g.beginPath();
    g.ellipse(0, y, half, half * 0.13, 0, 0, TAU);
    g.fill();
    fill(g, wood, `M${-half} ${y}A${half} ${half * 0.13} 0 0 0 ${half} ${y}V${y + 1.6}A${half} ${half * 0.13} 0 0 1 ${-half} ${y + 1.6}Z`);
  };
  const frame = (g: Pen) => {
    fill(g, red, "M-27 1L-25 -9H25L27 1Z");
    pale(g, "M-26 -8.6Q-25 -11.6 -21 -11.4H21Q25 -11.6 26 -8.6Q14 -7.2 4 -8.4Q-10 -7 -26 -8.6Z");
    line(g, plank, 2.2, `M0 -10V${HUB}`);
  };

  const turning = (g: Pen, t: number) => {
    const turn = (t / 60) * ROUNDS * TAU;
    if (!light) glow(g, 0, -34, 60, warm, 0.27 + 0.02 * Math.sin((t / 60) * TAU * 20));
    FLOORS.forEach(([y, half, out, low], i) => {
      const angle = turn + i * 1.9 + 0.6;
      const near = Math.sin(angle);
      const figure = () => at(g, Math.cos(angle) * out, y + low + near * half * 0.06, 0, 0.94 + near * 0.08, () => FIGURES[i](g));
      floor(g, y, half);
      if (near < 0) figure();
      line(g, plank, 2.2, `M0 ${y}V${(FLOORS[i + 1]?.[0] ?? HUB) + 2}`);
      if (near >= 0) figure();
    });
    // The posts stand in front, with a candle at the foot of each.
    line(g, green, 2, `M-25 -10L-9.6 ${HUB + 6}M25 -10L9.6 ${HUB + 6}M-9.6 ${HUB + 6}H9.6`);
    for (const x of [-31, 31]) {
      const sway = Math.sin((t / 60) * TAU * 20 + x) * 0.3;
      shed(g, x, -19, 20, 0.34);
      line(g, wood, 1.6, `M${x * 0.82} -7L${x} -7`);
      fill(g, light ? "#f6e3c2" : "#efe6d2", `M${x - 1.8} -6.4V-15H${x + 1.8}V-6.4Z`);
      fill(g, flame, `M${x} -15.4C${x - 2.4} -17.4 ${x - 0.8 + sway} -19.6 ${x + sway} -22C${x + 0.8 + sway} -19.6 ${x + 2.4} -17.4 ${x} -15.4Z`);
    }
    for (const isNear of [false, true]) for (let i = 0; i < 8; i++) {
      const a = turn + (i / 8) * TAU;
      const [x, near] = [Math.cos(a), Math.sin(a)];
      if (near >= 0 !== isNear) continue;
      const [ex, ey, w] = [x * 30, HUB - 1 + near * 3.6, 1 + Math.abs(near) * 4];
      fill(g, near >= 0 ? plank : wood, `M${x * 4} ${HUB - 1 + near * 0.5}L${ex - w} ${ey - 1.3}L${ex + w} ${ey + 1.3}Z`);
    }
    fill(g, red, `M-3.4 ${HUB}a3.4 2.6 0 1 0 6.8 0a3.4 2.6 0 1 0 -6.8 0`);
  };

  const sledge = (g: Pen) => {
    line(g, wood, 1.5, "M-13 -5.4C-16.4 -5 -16.4 -0.4 -12 -0.4H13M-8 -0.6V-5.4M8 -0.6V-5.4");
    line(g, plank, 2.4, "M-12 -6.2H13");
  };
  /** A child from the side, 44 high, wrapped up well, with the head laid back. */
  const child = (g: Pen) => {
    const [coat, shade] = [ink(0.82, 0.68, [78, 122, 168]), ink(0.9, 0.5, [62, 98, 142])];
    line(g, dark, 5, "M-3.4 -1.4H-5.4M4.6 -1.4H2.6");
    line(g, ink(0.7, 0.5, [70, 78, 104]), 4.4, "M-2.6 -10V-3M4.4 -10V-3");
    fill(g, coat, "M-9 -8.6C-9.4 -18 -6.4 -26 0 -26.4C7 -26 10 -18 10.4 -8.6Q1 -6 -9 -8.6Z");
    line(g, edge, 3, "M-8.8 -8.4Q1 -5.8 10.2 -8.4");
    line(g, white, 2.2, "M-8.8 -8.4Q1 -5.8 10.2 -8.4");
    line(g, shade, 4.6, "M2 -21.4C5.4 -18.6 7.4 -16 8 -13.4");
    fill(g, red, "M5.8 -12.4a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0");
    at(g, 0, -26, 0.3, 1, () => {
      fill(g, skin, "M-8 -8.4a8 7.8 0 1 0 16 0a8 7.8 0 1 0 -16 0");
      fill(g, skin, "M-7.4 -8.2Q-9 -7.4 -8.4 -6.6Q-7.8 -6.2 -7 -6.6Z");
      fill(g, light ? "rgba(224,110,100,.3)" : "rgba(224,110,100,.36)", "M-0.2 -4.8a1.5 1.2 0 1 0 3 0a1.5 1.2 0 1 0 -3 0");
      // Wide open for wonder.
      fill(g, ink(0.86, 0.78, [186, 82, 72]), "M-5.7 -4.2Q-4.2 -4.4 -2.7 -3.9Q-3 -1.9 -4.4 -2.1Q-5.5 -2.5 -5.7 -4.2Z");
      fill(g, red, "M-8 -10C-8.6 -19 7.6 -20 8.4 -9.4Q8.4 -6.4 7 -4.6Q5 -9 -8 -10Z");
      line(g, edge, 3.6, "M-8 -10.4Q0 -11.6 6.6 -6");
      line(g, white, 2.8, "M-8 -10.4Q0 -11.6 6.6 -6");
      pale(g, "M1.4 -18.8a2.9 2.9 0 1 0 5.8 0a2.9 2.9 0 1 0 -5.8 0");
    });
    line(g, ink(0.9, 0.84, [226, 178, 84]), 4, "M-4.6 -25.6Q0 -22.8 5.6 -25");
    line(g, ink(0.9, 0.84, [226, 178, 84]), 3.4, "M4.6 -24.6Q8.8 -22.4 9.8 -17.4");
  };

  return {
    beside: {
      view: (g) => {
        trees(g, FIRS);
        if (!light) haze(g, 0, 1, 74, 5, 0, `rgb(${warm})`, 0.4);
        frame(g);
        at(g, CHILD + 30, 0, 0, 1, () => sledge(g));
        line(g, wood, 0.7, `M${CHILD + 8.6} -12Q${CHILD + 12} -3 ${CHILD + 15.4} -5`);
        at(g, CHILD, 0, 0, 1, () => child(g));
        for (const [x, w, h] of [[-28, 24, 5], [30, 20, 4], [CHILD - 10, 16, 3.4], [CHILD + 40, 22, 5]] as const) drift(g, x, w, h);
      },
      moves: (g, t) => {
        turning(g, t);
        at(g, CHILD, -26, 0.3, 1, () => eyes(g, [[-6.4, -7.8], [-2.2, -7.8]], 1, blinks(t), dark));
      },
    },
  };
};
