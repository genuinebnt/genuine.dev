import { TAU, type Pen } from "../look";
import { BLUED, ENAMEL, ROSE, RUBY, SLATE, WOOD, n, type ClockThings } from "./things";

/** Small clockwork that stands on the page's own edges, its foot at 0, 0. `on` is how awake it is, `since` the seconds it has been. */
export function clockTrifles(things: ClockThings) {
  const { light, pick, hue, near: k, metal, shine, wheel, meshed, jewel, windingKey, hands, barDial } = things;
  const wood = pick(hue(WOOD, 0, 0.04), "rgb(118,86,62)");

  /** An alarm clock, 40 high, that would like to ring. */
  const alarm = (g: Pen, on = 0, since = 0) =>
    k.at(g, 0, 0, 1, () => {
      const buzz = Math.sin(since * 46) * on;
      for (const s of [-1, 1]) k.draw(g, `M${s * 8}-6L${s * 12} 0`, 2.4, k.line);
      for (const s of [-1, 1]) k.draw(g, `M${s * 8}-6L${s * 12} 0`, 1.5, metal.steel);
      k.draw(g, "M-5-35.6C-5-40.4 5-40.4 5-35.6", 1.3, metal.steel);
      for (const s of [-1, 1]) k.at(g, s * 8.6, -31.4, 1, () => {
        k.draw(g, "M0 0L0 4", 1.2, metal.steel);
        k.form(g, "M-6 1.4C-6-5.4 6-5.4 6 1.4Z", metal.brass, 0.5);
        k.disc(g, 0, -4, 0.9, metal.deep, 0.3);
      }, s * 0.52);
      k.at(g, 0, -29, 1, () => (k.draw(g, "M0 0L0-5", 1, metal.steel), k.plate(g, -2, -7, 4, 2.6, 0.8, metal.blued, 0.35)), buzz * 0.6);
      barDial(g, k, 0, -16.4, 12.6, pick(hue(RUBY, 0, 0.02), "rgb(150,64,82)"));
      hands(g, k, 0, -16.4, 12.6);
    }, Math.sin(since * 46) * 0.045 * on);
  /** A metronome, 38 high: one beat a second is one hertz. */
  const metronome = (g: Pen, on = 0, since = 0) => {
    k.form(g, "M-13 0L-13-3L13-3L13 0Z", wood, 0.5);
    k.form(g, "M-11.4-3L-5-36C-4.6-38 4.6-38 5-36L11.4-3Z", wood, 0.55);
    k.form(g, "M-7.4-8L-3.4-32.6L3.4-32.6L7.4-8Z", pick(hue(ENAMEL), "rgb(178,160,130)"), 0.4);
    for (let i = 0; i < 6; i++) k.draw(g, `M${n(-1.6 - i * 0.2)} ${n(-28 + i * 3)}l${n(3.2 + i * 0.4)} 0`, 0.35);
    k.at(g, 0, -9, 1, () => {
      k.draw(g, "M0 0L0-29", 1.1, metal.steel);
      k.form(g, "M-3-17.4L-2.2-22L2.2-22L3-17.4Z", metal.brass, 0.4);
    }, 0.16 * (1 - on) + Math.sin(since * Math.PI) * 0.42 * on);
    k.plate(g, -8.6, -9.4, 17.2, 5, 0.4, wood, 0.4);
    k.label(g, "1 Hz", 0, -6.8, 4.2, pick("#fff6e2", "rgb(240,222,184)"), "600 {} ui-monospace, monospace");
  };
  /** A tin mouse, 17 high. */
  const tinMouse = (g: Pen, x: number, s: number) =>
    k.at(g, x, 0, s, () => {
      const tin = pick(hue(SLATE, 0, 0), "rgb(98,114,150)");
      k.draw(g, "M14-4C20-3 20-9 25-7.4", 1.2, hue(ROSE));
      k.form(g, "M-17-3.4C-14-10-7-15 2-15C11-15 16-9 15.6-2.4L-15-2.4Z", tin, 0.6);
      k.draw(g, "M-6-13.2C-4.6-9.4-4.6-6-5.4-2.6M8-13.8C9.6-9.6 9.6-6 9-2.6", 0.4);
      for (const [x, y] of [[-4, -4.6], [10.6, -4.6], [2, -4.6]]) k.disc(g, x, y, 0.5, metal.brass, 0);
      k.disc(g, -7.4, -13, 3.6, tin, 0.55);
      k.disc(g, -7.4, -13, 2, hue(ROSE), 0);
      k.disc(g, -12, -7.4, 0.95, metal.ink, 0);
      k.disc(g, -17, -3.8, 1.2, hue(ROSE), 0.35);
      for (const x of [-8, 8]) (k.disc(g, x, -2.2, 2.4, metal.brass, 0.4), k.disc(g, x, -2.2, 0.8, metal.deep, 0));
    });
  /** The same one with its key in, that is wound up. */
  const mouse = (g: Pen, on = 0, since = 0) => {
    const x = Math.sin(since * 2.2) * 5 * on;
    windingKey(g, k, x + 2, -13, 1.1, since * 4 * on);
    tinMouse(g, x, 1);
  };
  /** A clock under glass, 41 high: four balls turn slowly below its dial. It is wound once a year. */
  const domed = (g: Pen, on = 0, since = 0) => {
    shine(g, 0, -20, 26, 0.24);
    k.plate(g, -14, -3, 28, 3, 1, wood, 0.5);
    k.plate(g, -12, -5, 24, 2.2, 0.8, metal.brass, 0.4);
    for (const x of [-6.6, 6.6]) k.plate(g, x - 0.8, -22, 1.6, 17.2, 0.3, metal.brass, 0.35);
    k.draw(g, "M0-20L0-11", 0.5);
    const a = since * 1.6 * on + 0.5;
    for (const i of [0, 1, 2, 3]) {
      const x = Math.cos(a + (i * TAU) / 4) * 5;
      k.draw(g, `M0-11L${n(x)}-9.2`, 0.6, metal.deep);
      k.disc(g, x, -8.6, 1.9, metal.brass, 0.35);
    }
    barDial(g, k, 0, -25, 7.2, metal.brass);
    hands(g, k, 0, -25, 7.2);
    k.form(g, "M-11.4-5L-11.4-28C-11.4-43.4 11.4-43.4 11.4-28L11.4-5Z", pick("rgba(226,238,246,.32)", "rgba(150,180,220,.1)"), 0.5);
    k.draw(g, "M-8.6-10L-8.6-28C-8.4-33-6.4-36-3.6-37.6", 1, light ? "rgba(255,255,255,.9)" : "rgba(230,240,255,.28)");
  };
  /** Two wheels sunk into the edge they turn on. */
  const halfWheels = (g: Pen, x: number, s: number, turn = 0.1) =>
    k.at(g, x, 0.4, s, () => {
      k.inside(g, "M-30-30L30-30L30 0L-30 0Z", () => {
        const way = -0.2;
        const reach = (18 + 10) * 0.6;
        wheel(g, k, -5, 1, { teeth: 18, m: 1.2, arms: 5, turn, width: 0.5 });
        wheel(g, k, -5 + Math.cos(way) * reach, 1 + Math.sin(way) * reach, { teeth: 10, m: 1.2, turn: meshed(turn, 18, way, 10), colour: metal.steel, width: 0.5 });
        jewel(g, k, -5 + Math.cos(way) * reach, 1 + Math.sin(way) * reach, 1.9);
      });
    });
  /** A wheel laid flat, `R` to each side of x, seen from a little over it: the teeth in front show how thick it is. */
  const flatCog = (g: Pen, x: number, y: number, R: number, teeth: number, colour: string, side: string) => {
    const LOW = 0.27;
    const point = (a: number, r: number) => `${n(x + Math.cos(a) * r)} ${n(y + Math.sin(a) * r * LOW)}`;
    let rim = "";
    for (let i = 0; i < teeth; i++) {
      const a = ((i + 0.5) / teeth) * TAU;
      const [root, tip] = [1.9 / teeth, 1.1 / teeth];
      rim += `${rim ? "L" : "M"}${point(a - root, R * 0.76)}L${point(a - tip, R)}L${point(a + tip, R)}L${point(a + root, R * 0.76)}`;
    }
    for (const down of [1.8, 1.2, 0.6]) k.at(g, 0, down, 1, () => k.form(g, `${rim}Z`, side, 0));
    k.form(g, `${rim}Z`, colour, 0.35);
    k.form(g, `M${n(x - R * 0.36)} ${n(y)}a${n(R * 0.36)} ${n(R * 0.36 * LOW)} 0 1 0 ${n(R * 0.72)} 0a${n(R * 0.36)} ${n(R * 0.36 * LOW)} 0 1 0 ${n(-R * 0.72)} 0Z`, metal.ink, 0);
  };
  /** Two wheels out of a clock, laid down: 7 high. */
  const lyingCogs = (g: Pen) => {
    flatCog(g, 9, -3, 6.4, 8, metal.steel, metal.blued);
    flatCog(g, -5, -4.4, 10.4, 10, metal.brass, metal.deep);
  };
  /** One brass wheel on its teeth, 13 high: so few of them, and so thick, that it is a wheel at this size too. */
  const cog = (g: Pen, colour = metal.brass) => {
    const [teeth, middle] = [8, 6.4];
    const point = (a: number, r: number) => `${n(Math.cos(a) * r)} ${n(Math.sin(a) * r - middle)}`;
    let rim = "";
    for (let i = 0; i < teeth; i++) for (const [u, r] of [[0, 4.6], [0.16, 6.6], [0.42, 6.6], [0.58, 4.6]]) rim += `${rim ? "L" : "M"}${point(((i + u - 0.29) / teeth) * TAU, r)}`;
    // The hole goes round the other way, so it stays open.
    const hub = `ZM2.1-${middle}A2.1 2.1 0 0 0-2.1-${middle}A2.1 2.1 0 0 0 2.1-${middle}Z`;
    k.form(g, rim + hub, colour, 0.6);
  };
  /** That wheel with a smaller one whose teeth are in it: together they are clockwork, and one alone is a button for settings. */
  const cogs = (g: Pen) => {
    k.at(g, 7.4, 0, 0.72, () => cog(g, metal.steel));
    k.at(g, -4, 0, 1.1, () => cog(g));
  };
  /** A watch on its chain, 26 long and 7 high. */
  const pocketWatch = (g: Pen) => {
    for (let i = 0; i < 6; i++) k.disc(g, -14.6 + i * 2.8, -0.9 - (i > 3 ? (i - 3) * 0.7 : 0), 1.5, "rgba(0,0,0,0)", 0.9, 0.9);
    k.plate(g, 3.2, -4.4, 2.4, 1.8, 0.4, metal.brass, 0.4);
    k.disc(g, 8.4, -3.5, 3.6, metal.brass, 0.5);
    k.disc(g, 8.4, -3.5, 2.5, metal.enamel, 0.3);
    k.draw(g, "M8.4-5.3L8.4-3.5L9.8-2.8", 0.7, metal.ink);
  };
  /** What the mouse is after. */
  const cheese = (g: Pen, x: number, y: number) =>
    k.at(g, x, y, 1, () => {
      const rind = pick("rgb(246,200,84)", "rgb(228,186,92)");
      k.form(g, "M-5 0L-5-2.6L5-6.4L5 0Z", rind, 0.5);
      for (const [dx, dy, r] of [[-1.6, -1.4, 0.8], [2.4, -3.2, 1.1], [2.8, -1, 0.6]]) k.disc(g, dx, dy, r, pick("rgb(204,148,40)", "rgb(150,112,48)"), 0);
    });
  /** A small bell on the day it is struck for. */
  const bell = (g: Pen) => {
    k.form(g, "M-4-1.4C-2.6-2.4-3-4.6-2.6-6.2C-2-8.8 2-8.8 2.6-6.2C3-4.6 2.6-2.4 4-1.4Z", metal.brass, 0.45);
    k.disc(g, 0, -0.9, 0.9, metal.deep, 0.3);
    k.disc(g, 0, -9, 0.9, metal.brass, 0.3);
  };
  /** Marks along an edge as round a dial: every fifth is longer. */
  const minutes = (g: Pen, from: number, count: number, way: number, gap = 4) => {
    const ink = pick(hue(BLUED, 0.2), "rgb(112,130,180)");
    k.draw(g, `M${n(from)} .2L${n(from + way * gap * count)} .2`, 0.7, ink);
    for (let i = 0; i <= count; i++) k.draw(g, `M${n(from + way * gap * i)} .2l0-${i % 5 ? 2 : 4.4}`, i % 5 ? 0.55 : 1.1, ink);
  };
  /** Teeth along an edge, `w` long: what a tram holds on to. */
  const rack = (g: Pen, x: number, w: number) => {
    if (w <= 0) return;
    k.plate(g, x, -0.6, w, 2, 0, metal.brass, 0);
    let d = "";
    for (let u = x; u < x + w - 2.6; u += 3.6) d += `M${n(u)}-.5L${n(u + 0.6)}-2.5L${n(u + 1.8)}-2.5L${n(u + 2.4)}-.5Z`;
    if (d) k.form(g, d, metal.brass, 0);
    k.draw(g, `M${n(x)} 1.4l${n(w)} 0`, 0.5, metal.deep);
  };
  /** What a wall of small drawers holds: parts, each with a label. */
  const drawers = (g: Pen, x: number, y: number, columns: number, rows: number) => {
    const [wide, high] = [10, 8.4];
    k.plate(g, x - 1, y - 1, columns * wide + 2, rows * high + 2, 0.6, wood, 0.45);
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
      const [a, b] = [x + c * wide, y + r * high];
      k.plate(g, a + 0.4, b + 0.4, wide - 0.8, high - 0.8, 0.4, pick(hue(WOOD, 0, (c * 7 + r * 3) % 5 ? 0.02 : 0.14), (c * 7 + r * 3) % 5 ? "rgb(134,100,72)" : "rgb(112,82,60)"), 0.3);
      k.plate(g, a + 2.8, b + 1.6, 4.4, 1.9, 0.2, metal.enamel, 0);
      k.disc(g, a + wide / 2, b + 5.6, 0.7, metal.brass, 0);
    }
  };
  return { alarm, metronome, mouse, tinMouse, cheese, domed, halfWheels, cogs, lyingCogs, pocketWatch, bell, minutes, rack, drawers, wood };
}
export type ClockTrifles = ReturnType<typeof clockTrifles>;
