import { TAU, glow, seeded, type Pen } from "../look";
import type { Lens } from "./lens";
import { LOW } from "./living";
import type { Town } from "./town";

/** What people have put on the roof of their block, twenty metres wide and seventy storeys up. Everything is as large as it would be beside a person. */
export function terrace({ look, light, ink, c, box, shine, homes, traffic }: Town, see: Lens) {
  const { person, washing, plant, cooler } = homes;
  const iron = c(ink.line, 0.75, 0.5);
  /** Draws something `x` metres along the roof and `z` away, with a metre as its unit and its foot at 0, 0. */
  const put = (g: Pen, x: number, z: number, draw: () => void) => {
    const [px, py] = see(x, LOW.top, z);
    const metre = see.metre(z);
    g.save();
    g.translate(px, py);
    g.scale(metre, metre);
    draw();
    g.restore();
  };
  const path = (g: Pen, colour: string, d: string) => {
    g.fillStyle = colour;
    g.fill(new Path2D(d));
  };
  const line = (g: Pen, d: string, width = 0.12, colour = iron) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.stroke(new Path2D(d));
  };

  const tank = (g: Pen) => {
    line(g, "M-1.3 0L-1.1-2M1.3 0L1.1-2M-1.2-.4L1.1-1.7M1.2-.4L-1.1-1.7", 0.16);
    path(g, c(ink.rust, 0.86, 0.6), "M-1.6-2L1.6-2L1.6-4.6L-1.6-4.6Z");
    path(g, shine(light ? [90, 40, 20] : [0, 0, 0], 0.24), "M.6-2L1.6-2L1.6-4.6L.6-4.6Z");
    path(g, c(ink.steel, 0.9, 0.5), "M-1.8-4.5L0-5.6L1.8-4.5Z");
    line(g, "M-1.6-3L1.6-3M-1.6-3.9L1.6-3.9", 0.1);
  };
  const tree = (g: Pen, high: number, seed: number) => {
    const q = seeded(seed);
    line(g, `M0 0L0-${high * 0.6}`, 0.3, c(ink.rust, 0.7, 0.4));
    for (let i = 0; i < 7; i++) {
      g.fillStyle = c(ink.green, 0.6 + q() * 0.36, 0.34 + q() * 0.3);
      g.beginPath();
      g.arc((q() - 0.5) * high * 0.6, -high * (0.62 + q() * 0.34), high * (0.16 + q() * 0.08), 0, TAU);
      g.fill();
    }
  };
  /** A cook's cart under a parasol, with people waiting. */
  const cart = (g: Pen) => {
    if (!light && look.isLit(7)) glow(g, 0, -1.6, 6, ink.lamp, 0.5);
    line(g, "M0-1L0-3.2", 0.14);
    path(g, c(ink.red, 0.88, 0.8), "M-2.1-2.8C-1.6-4 1.6-4 2.1-2.8Z");
    path(g, c(ink.cloth, 0.95, 0.85), "M-.7-2.8C-.6-3.9 .6-3.9 .7-2.8Z");
    box(g, -1.4, -1.2, 2.8, 0.9, c(ink.sign, 0.92, 0.8));
    path(g, iron, "M-1-.3a.3.3 0 1 0 .01 0ZM1-.3a.3.3 0 1 0 .01 0Z");
    person(g, -0.5, 0, 1.7, ink.cloth);
    person(g, 2.3, 0.1, 1.7, ink.violet);
    person(g, 3.1, 0.1, 1.6, ink.steel);
  };
  const greenhouse = (g: Pen) => {
    box(g, -3, -2, 6, 2, light ? "rgba(214,240,236,.9)" : shine(ink.green, 0.24));
    path(g, light ? "rgba(236,250,250,.9)" : shine(ink.green, 0.34), "M-3.2-2L-2-3L2-3L3.2-2Z");
    if (!light) glow(g, 0, -1.2, 6, ink.violet, 0.36);
    for (let x = -2.5; x < 3; x += 1) plant(g, x, -0.1, 1.5, seeded(x * 9 + 60));
    line(g, "M-3 0L-3-2L3-2L3 0M-1.5 0L-1.5-2M0 0L0-3M1.5 0L1.5-2", 0.1);
  };
  const dish = (g: Pen) => {
    line(g, "M0 0L0-1.6M-.7 0L0-1M.7 0L0-1", 0.16);
    path(g, c(ink.cloth, 0.95, 0.66), "M-1.5-3.2C-1.7-1.6 .1-.7 1.2-1.6Z");
    line(g, "M-.2-2.3L1-3.3", 0.12);
  };
  /** Lamps on a wire between two poles. */
  const lamps = (g: Pen, from: number, to: number, z: number) => {
    const [x1, y1] = see(from, LOW.top + 3.6, z);
    const [x2] = see(to, LOW.top + 3.6, z);
    const foot = see(from, LOW.top, z)[1];
    for (const x of [x1, x2]) box(g, x - 0.3, y1, 0.6, foot - y1, iron);
    const sag = 3;
    g.strokeStyle = iron;
    g.lineWidth = 0.4;
    g.beginPath();
    g.moveTo(x1, y1);
    g.quadraticCurveTo((x1 + x2) / 2, y1 + sag * 2, x2, y1);
    g.stroke();
    for (let u = 0.08; u < 1; u += 0.12) {
      const [x, y] = [x1 + (x2 - x1) * u, y1 + sag * 4 * u * (1 - u) + 0.6];
      const isOn = look.isLit(u * 40 + from);
      if (isOn && !light) glow(g, x, y, 5, ink.lamp, 0.5);
      g.fillStyle = isOn ? "#ffdc92" : c(ink.cloth, 0.9, 0.5);
      g.beginPath();
      g.arc(x, y, 0.65, 0, TAU);
      g.fill();
    }
  };

  return (g: Pen) => {
    put(g, 38, 248, () => tree(g, 5, 3));
    put(g, 46, 236, () => tank(g));
    put(g, 54, 240, () => tank(g));
    put(g, 84, 222, () => greenhouse(g));
    put(g, 64, 214, () => tree(g, 4.4, 8));
    lamps(g, 58, 82, 200);
    put(g, 69, 192, () => cart(g));
    put(g, 109, 206, () => tree(g, 5, 12));
    put(g, 101, 184, () => {
      line(g, "M-3.4 0L-3.4-2.6M3.4 0L3.4-2.6", 0.16);
      washing(g, -3.4, -2.5, 6.8, 3, seeded(4));
    });
    put(g, 118, 196, () => tank(g));
    put(g, 30, 200, () => dish(g));
    put(g, 40, 176, () => (cooler(g, -1, -1.4, 1.5), cooler(g, 1.6, -1.4, 1.5)));
    // Somebody's car, parked where it may not be.
    put(g, 52, 172, () => traffic.car(g, 0, -0.2, 5, -1, ink.sign));
    put(g, 58, 168, () => person(g, 0, 0, 1.75, ink.red, -1));
    // One sits on the edge with a laptop, and looks at nothing else.
    const [x, y] = see(33, LOW.top, 151);
    const s = see.metre(151);
    g.save();
    g.translate(x, y - 2.2);
    g.scale(s, s);
    if (!light) glow(g, 0.5, -0.9, 3, ink.cyan, 0.6);
    line(g, "M.1-.1L.8-.1L.9.9", 0.26, c(ink.line, 0.9, 0.2));
    path(g, c(ink.sign, 0.95, 0.86), "M-.36 0L-.3-1Q0-1.24.26-1L.34 0Z");
    path(g, c(ink.skin, 0.95, 0.9), "M-.05-1.5a.24.24 0 1 0 .01 0Z");
    path(g, c(ink.line, 0.9, 0.16), "M-.32-1.22Q-.3-1.62 0-1.6Q.26-1.6.22-1.36Q-.1-1.4-.12-1.1Z");
    path(g, light ? c(ink.line, 0.6) : shine(ink.cyan, 0.95), "M.5-.2L.86-.8L.94-.76L.62-.16Z");
    g.restore();
  };
}
