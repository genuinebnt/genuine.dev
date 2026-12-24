import { ownOf } from "../../themeOptions";
import { TAU, glow, seeded, type Pen, type Rand, type Rgb } from "../look";
import { EVENING_LAMP } from "../twilight";
import type { OvergrownPlants } from "./plants";

/** How far the robot leans over to pour. */
export const POUR = 0.3;

/** The robot that keeps the garden, and everything it grows. All of it stands with its foot at y. */
export function overgrownGarden(plants: OvergrownPlants) {
  const { look, ink, pens, c, white, dark, stem, greens, leaf, frond, trail, tuft, seedling, board } = plants;
  const { light, tone, isLit } = look;
  const { robot: hasRobot } = ownOf("overgrown", look);
  const { line, form, draw, inside, disc, plate, at, fall, label } = pens;
  const cream = light ? "#fbf1dc" : tone(0.72, ink.cream);
  const paper = light ? "#fff8e6" : tone(0.66, ink.cream);
  const inkOnPaper = light ? tone(0.9, ink.line) : "#12181c";

  /**
   * A watering can that walks: worn enamel, a lens under its rim, three thin legs with a knee each. 48 tall with its lamp, looking right.
   * `tip` is how far it leans over. With `falls` the water from its rose comes down that far below it, and `flow` moves it on.
   */
  const robot = (g: Pen, x: number, y: number, s: number, { tip = 0, falls = 0, flow = 0, step = 0 } = {}) =>
    hasRobot &&
    at(g, x, y, s, () => {
      const [steel, shade] = [c(ink.steel, 0.86), c(ink.steel, 0.62)];
      const enamel = c(ink.coral, 0.86, 0.95);
      const HIP = -17;
      const leg = (hx: number, kx: number, ky: number, fx: number, lift: number, near: boolean) => {
        const d = `M${hx} ${HIP}L${kx} ${(ky - lift).toFixed(1)}L${fx} ${(-lift).toFixed(1)}`;
        draw(g, d, 2.3, line);
        draw(g, d, 1.3, near ? steel : shade);
        disc(g, kx, ky - lift, 1.5, near ? cream : steel, 0.45);
        at(g, fx, -lift, 1, () => form(g, "M-2.4 .6Q-2-1.6 0-1.6Q2.4-1.6 3 .6Z", near ? steel : shade, 0.45));
      };
      const lift = (phase: number) => Math.max(0, Math.sin((step + phase) * TAU)) * 2.4;
      leg(1, 5, -10.4, 3.4, step ? lift(0) : 2.2, false);
      leg(-5, -10.6, -9.6, -7.6, step ? lift(0.33) : 0, true);
      leg(6, 11.4, -9, 9.6, step ? lift(0.66) : 0, true);
      at(g, 0, HIP, 1, () => {
        const handle = "M-5-18.4C-9-25-18-21-17.4-12C-17-6.6-13-3.6-8.4-3.4";
        draw(g, handle, 3, line);
        draw(g, handle, 1.9, cream);
        // The spout, held by a stay, with a rose at its end.
        draw(g, "M8.4-13L17.6-13.6", 1, line);
        form(g, "M8-6.4L21.6-18.4L23.2-16.4L8.8-1.2Z", enamel, 0.55);
        form(g, "M20.2-19.8L24.6-15L27-16.4L21.8-22Z", cream, 0.55);
        for (const [dx, dy] of [[23, -19.4], [24.2, -18], [25.4, -16.8]]) disc(g, dx, dy, 0.4, dark, 0);
        plate(g, -6.4, -1.2, 12.8, 2.6, 1.2, steel, 0.5);
        const body = "M-9-1C-9 .6 9 .6 9-1L7.4-18.6C7.4-20.2-7.4-20.2-7.4-18.6Z";
        form(g, body, enamel, 0.65);
        inside(g, body, () => {
          g.fillStyle = light ? "rgba(120,40,30,.16)" : "rgba(8,10,20,.3)";
          g.fillRect(4.2, -21, 6, 24);
          g.fillStyle = light ? "rgba(255,255,255,.3)" : "rgba(255,255,255,.12)";
          g.fillRect(-6.6, -21, 1.8, 24);
          plate(g, -10, -5.6, 20, 2, 0, cream, 0);
          // Chipped at the foot, where the enamel is oldest.
          for (const [dx, dy, r] of [[-5.6, -1.4, 1], [-3.8, -0.7, 0.8], [6, -1.6, 0.9]]) disc(g, dx, dy, r, steel, 0, r * 0.6);
        });
        draw(g, body, 0.65);
        disc(g, 0, -18.9, 7.5, cream, 0.55, 1.5);
        disc(g, 0, -18.7, 5.6, light ? tone(0.6, ink.water) : tone(0.3, ink.water), 0.4, 0.9);
        // A patch, riveted on.
        at(g, -4.4, -9.4, 1, () => {
          plate(g, -1.8, -1.7, 3.8, 3.4, 0.4, c(ink.sage, 0.9), 0.4);
          for (const [dx, dy] of [[-1.1, -1], [1.3, -1], [-1.1, 1], [1.3, 1]]) disc(g, dx, dy, 0.28, line, 0);
        }, 0.12);
        disc(g, 3, -12.6, 3.3, cream, 0.55);
        const isOn = isLit(0);
        disc(g, 3, -12.6, 2.3, isOn ? (light ? "#ffcf6b" : `rgb(${ink.lamp})`) : light ? tone(0.86, [40, 62, 72]) : tone(0.3, ink.lamp), 0.4);
        disc(g, 3.8, -13.4, 0.7, "#fff", 0);
        // Its lamp, on a wire that bends over the rim.
        draw(g, "M-2.6-19.4C-3-25 .4-27.4 4-26.4", 0.8);
        form(g, "M2-26.6C2.6-28.6 6.4-28.6 7-26.4L8.2-24.2L1.4-24.6Z", cream, 0.5);
        disc(g, 4.7, -24, 1.4, isOn ? (light ? "#ffd36e" : "#ffeec4") : c(ink.sun, 0.5), 0.35, 0.9);
        if (isOn) glow(g, 5, -23, light ? 15 : 12, light ? EVENING_LAMP : ink.lamp, light ? 0.7 : 0.36);
      }, tip);
      if (!falls) return;
      const [rx, ry] = [Math.cos(tip) * 25 + Math.sin(tip) * 18, HIP + Math.sin(tip) * 25 - Math.cos(tip) * 18];
      g.strokeStyle = light ? tone(0.66, [96, 158, 184]) : tone(0.66, [190, 220, 232]);
      g.lineWidth = 0.7;
      g.lineDashOffset = -flow;
      for (let i = 0; i < 6; i++) {
        const [sx, sy, across] = [rx - 1.6 + i * 0.7, ry - 2 + i * 0.9, falls * (0.36 + i * 0.075)];
        g.setLineDash([2.6, 1.2 + (i % 3) * 0.5]);
        g.beginPath();
        g.moveTo(sx, sy);
        g.quadraticCurveTo(sx + across * 0.7, sy + i * 0.6, sx + across, ry + falls);
        g.stroke();
      }
      g.setLineDash([]);
    });

  // ── Vegetables ──
  const cabbage = (g: Pen, x: number, y: number, s: number, tint: Rgb = ink.sage) =>
    at(g, x, y, s, () => {
      const outer = c(tint, 0.86);
      for (const side of [-1, 1]) at(g, 0, 0, side, () => {
        form(g, "M0 0C4 1 9-1 9-4.4C9-6.4 7-7.6 5.4-6.6C3-6 1-3 0 0Z", outer, 0.4);
        draw(g, "M0-.4C3-2 5.4-3.6 7.6-4.8M3.4-2.2l.6-2.4M5-3.2l2 .6", 0.3, white);
      });
      for (const side of [-1, 1]) at(g, 0, 0, side, () => {
        form(g, "M0 0C4-1 6.4-5 4.8-7.6C3.4-9.6 .6-8.6 0-6Z", outer, 0.4);
        draw(g, "M.4-1C1.6-3.4 2.8-5.4 3.8-7", 0.3, white);
      });
      disc(g, 0, -4, 3.5, c(ink.fresh, 0.62), 0.4, 3.3);
      draw(g, "M-2.6-5.6C-1-3.8 1-3 2.8-3.4M0-7.2C.2-5.4-.4-4-1.4-2.6", 0.3);
    });
  const carrot = (g: Pen, x: number, y: number, h: number, q: Rand) => {
    disc(g, x, y - 0.3, 1.5, c([232, 138, 62], 0.9), 0.35, 1);
    for (let i = 0; i < 5; i++) frond(g, x, y - 0.6, h * (0.7 + q() * 0.3), -Math.PI / 2 + (i - 2) * 0.3 + (q() - 0.5) * 0.16, 0.86, i < 2 ? -0.7 : 0.7);
  };
  const tomato = (g: Pen, x: number, y: number, h: number, q: Rand, k = 0.84) => {
    stem(g, c(ink.wood, 0.8), 0.9, x, y, x, y - h);
    stem(g, c(ink.leaf, k), 0.7, x + 1.4, y, x + 1.4, y - h * 0.25, x - 0.4, y - h * 0.5, x + 0.8, y - h * 0.94);
    let side = q() < 0.5 ? -1 : 1;
    for (let v = 0.14; v < 1; v += 0.115) {
      const size = h * (0.19 - v * 0.07);
      const [sx, sy] = [x + 0.6, y - h * v];
      // A leaf is a stalk with five small ones on it, and it hangs.
      for (const [along, a] of [[0.45, 1.5], [0.45, -0.5], [0.8, 1.2], [0.8, -0.2], [1, 0.55]]) {
        const tint = q();
        leaf(g, sx + side * size * along * 0.9, sy + size * along * along * 0.4, size * 0.55, size * 0.24, side > 0 ? a : Math.PI - a, c(tint < 0.4 ? ink.deep : tint < 0.7 ? ink.leaf : ink.fresh, k), 0.16);
      }
      stem(g, c(ink.deep, k), 0.4, sx, sy, sx + side * size * 0.6, sy + size * 0.1, sx + side * size, sy + size * 0.4);
      if (v > 0.2 && v < 0.75 && q() < 0.7) for (const [dx, dy] of [[0, 0], [0.8, 1.7]]) disc(g, x - side * (2.2 + dx), sy + 1 + dy, 1.4, c(q() < 0.7 ? ink.red : ink.sun, 0.9, 0.62), 0.3);
      side = -side;
    }
  };
  /** Three poles tied at the top. The beans have climbed `grown` of the way, from 0 to 1. */
  const beans = (g: Pen, x: number, y: number, w: number, h: number, seed: number, grown = 1) => {
    const q = seeded(seed);
    const poles = [[-w / 2, 0], [w * 0.08, -1.6], [w / 2, 0]] as const;
    for (const [dx, dy] of poles) for (const [width, colour] of [[1.5, line], [0.8, c(ink.wood, 0.84)]] as const) stem(g, colour, width, x + dx, y + dy, x - dx * 0.16, y - h * 1.08);
    for (const v of [0.94, 0.91]) stem(g, c(ink.cream, 0.9), 0.7, x - 1.6, y - h * v, x + 1.6, y - h * v + 0.6);
    const tints = greens(0.82);
    for (const [dx, dy] of poles) for (let v = 0.02; v < 0.96 * grown; v += 0.05) {
      const [px, py] = [x + dx * (1 - v * 1.06), y + dy - h * v];
      stem(g, c(ink.deep, 0.8), 0.4, px - 1, py, px, py - 1.2, px + 1.2, py - 1);
      const side = q() < 0.5 ? -1 : 1;
      for (const a of [0.2, 1.1]) leaf(g, px, py, 3.6 + q() * 1.6, 1.7, Math.PI / 2 - side * (a + q() * 0.3), tints[Math.floor(q() * 4)], 0.25);
      if (q() < 0.2) stem(g, c(ink.fresh, 0.95), 0.9, px, py, px + side * 1.4, py + 3, px + side * 1.2, py + 6);
      if (q() < 0.14) disc(g, px - side * 1.6, py, 0.9, c(ink.red, 0.9, 0.6), 0);
    }
  };
  const sunflower = (g: Pen, x: number, y: number, h: number, turn: number) => {
    for (const [width, colour] of [[1.7, line], [1, c(ink.leaf, 0.86)]] as const) stem(g, colour, width, x, y, x - 0.5, y - h * 0.5, x + turn, y - h * 0.8, x + turn * 3, y - h);
    const s = Math.min(1, h / 34);
    for (const [v, a, l] of [[0.24, 0.1, 8], [0.38, 3.3, 8], [0.54, -0.2, 7], [0.68, 3.5, 5.6]]) leaf(g, x - 0.4, y - h * v, l * s, l * 0.34 * s, a, c(ink.leaf, 0.84), 0.35);
    at(g, x + turn * 3.4, y - h, 0.4 + 0.6 * s, () => {
      for (let i = 0; i < 13; i++) leaf(g, 0, 0, 5.8, 1.5, (i / 13) * TAU, c(ink.sun, i % 2 ? 0.95 : 0.78, i % 2 ? 0.66 : 0.54));
      disc(g, 0, 0, 2.4, c(ink.soil, 0.9), 0.35);
    });
  };
  const pumpkin = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, s, () => {
      const orange = c([226, 146, 72], 0.86, 0.62);
      for (const [dx, rx] of [[-4.6, 3.4], [4.6, 3.4], [-2.2, 3.6], [2.2, 3.6], [0, 3]]) disc(g, dx, -4.4, rx, orange, 0.4, 4.6);
      draw(g, "M0-8.8C-.4-10.6 .6-11.6 2-12", 1.6);
      leaf(g, 1, -9.4, 6, 2.2, 0.1, c(ink.leaf, 0.86), 0.3);
      draw(g, "M1-9.4C5-13 8-8 11-10.4", 0.45, c(ink.deep, 0.9));
    });

  // ── What it grows in ──
  /** A bed held by old planks: `y` is where the planks meet the ground, and one plants at `y` less `h`. */
  const bed = (g: Pen, x: number, y: number, w: number, h: number, back = 3) => {
    form(g, `M${x + 2} ${y - h - back}L${x + w - 2} ${y - h - back}L${x + w} ${y - h}L${x} ${y - h}Z`, c(ink.soil, 0.74), 0.5);
    plate(g, x, y - h, w, h, 0.3, c(ink.wood, 0.62), 0.55);
    draw(g, `M${x} ${y - h / 2}l${w} 0`, 0.4);
    for (const u of [0.02, 0.5, 0.98]) board(g, x + w * u - 1.2, y - h - 1.2, 2.4, h + 1.6, 0.8);
  };
  /** A slat with a word on it: `up` is how far over the ground it begins. */
  const slat = (g: Pen, x: number, y: number, words: string, w: number, h: number, size: number, up: number, turn = 0) =>
    at(g, x, y, 1, () => {
      board(g, -0.8, -up, 1.6, up, 0.8);
      plate(g, -w / 2, -up - h, w, h, 0.7, paper, 0.5);
      label(g, words, 0, -up - h / 2, size, inkOnPaper);
    }, turn);
  /** A clay pot with something sharp in it, something bushy, or something that hangs over its rim. */
  const pot = (g: Pen, x: number, y: number, s: number, q: Rand, kind: "aloe" | "bush" | "trailing") => {
    if (kind === "aloe") for (let i = 0; i < 6; i++) leaf(g, x, y - 5 * s, 7 * s, 1.4 * s, -Math.PI / 2 + (i - 2.5) * 0.42, c(i % 2 ? ink.leaf : ink.deep, 0.84), 0.25);
    if (kind === "bush") for (let i = 0; i < 12; i++) leaf(g, x + (q() - 0.5) * 6 * s, y - (6 + q() * 5) * s, 2.6 * s, 1.1 * s, q() * TAU, c(q() < 0.5 ? ink.fresh : ink.leaf, 0.84), 0.2);
    at(g, x, y, s, () => {
      form(g, "M-3-5L3-5L2.2 0L-2.2 0Z", c(ink.brick, 0.8), 0.4 / s);
      plate(g, -3.5, -6, 7, 1.6, 0.3, c(ink.brick, 0.88), 0.4 / s);
    });
    if (kind === "trailing") for (const dx of [-2.6, -0.6, 1.4, 2.8]) trail(g, x + dx * s, y - 6 * s, (3 + q() * 4) * s, 2 * s, q, 0.84);
  };
  const barrow = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, s, () => {
      const wood = c(ink.wood, 0.84);
      for (const [width, colour] of [[2.4, line], [1.5, wood]] as const) (draw(g, "M15-3.8L-20-14.6", width, colour), draw(g, "M-7-10L-9.6 0", width, colour));
      const q = seeded(8);
      tuft(g, -3, -16, 11, 14, q, 0.84, 7);
      for (const [dx, k] of [[-7, 0.8], [6, 0.7]]) cabbage(g, dx, -14, k, dx > 0 ? ink.plum : ink.sage);
      pumpkin(g, 0, -13.6, 0.72);
      form(g, "M-14-16.4L15-16.4L10.4-6.4L-7.6-7.6Z", c(ink.blue, 0.76), 0.6);
      draw(g, "M-14-16.4L15-16.4", 1.6);
      disc(g, 15, -4.2, 4.4, c(ink.steel, 0.9), 0.6);
      disc(g, 15, -4.2, 2.4, c(ink.stone, 0.4), 0.4);
      disc(g, 15, -4.2, 0.8, line, 0);
    });

  /** A greenhouse made of other houses' windows, no two the same. 98 wide, 62 high, its door on the left. */
  const greenhouse = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, s, () => {
      const q = seeded(19);
      const [sage, blue, brick, sun, wood] = [c(ink.sage, 0.84), c(ink.blue, 0.72), c(ink.brick, 0.76), c(ink.sun, 0.66), c(ink.wood, 0.78)];
      const shell = "M0-4L0-39L13-61L86-61L98-39L98-4Z";
      const isOn = isLit(x);
      if (isOn) form(g, shell, light ? "#ffe2a4" : fall(g, -62, 0, tone(0.32, [150, 120, 70]), tone(0.5, [214, 160, 86])), 0);
      else form(g, shell, tone(light ? 0.3 : 0.18, ink.sage), 0);
      if (isOn) glow(g, 56, -28, light ? 44 : 26, light ? EVENING_LAMP : ink.lamp, light ? 0.8 : 0.5);
      for (const [tx, h] of [[24, 33], [35, 30], [47, 35], [58, 29], [69, 34], [81, 31], [91, 26]]) tomato(g, tx, -5, h, q, 0.72);
      for (const [tx, ty] of [[30, -50], [74, -51]]) for (const dx of [-2, 0, 2]) trail(g, tx + dx, ty, 7 + q() * 5, 2.4, q, 0.66);
      form(g, shell, light && !isOn ? "rgba(236,246,246,.42)" : isOn ? `rgba(255,216,150,${light ? 0.24 : 0.12})` : "rgba(150,190,200,.1)", 0);
      // One bulb hangs from the ridge.
      draw(g, "M52-61L52-45", 0.5);
      disc(g, 52, -43.4, 1.7, isOn ? "#fff0c8" : light ? white : tone(0.4, ink.cream), 0.35);
      if (isOn) glow(g, 52, -43, 17, light ? EVENING_LAMP : ink.lamp, light ? 0.7 : 0.5);
      plate(g, -1, -7, 100, 8, 0.4, c(ink.brick, 0.62), 0.55);
      draw(g, "M-1-4.4L99-4.4M-1-1.8L99-1.8", 0.35);
      for (let i = 0; i < 16; i++) draw(g, `M${i * 6 + 2} -7l0 2.6M${i * 6 + 5} -4.4l0 2.6M${i * 6 + 2} -1.8l0 2.6`, 0.35);
      const pane = (wx: number, wy: number, w: number, h: number, colour: string, cols: number, rows: number, thick = 1.7) => {
        for (const [bar, frame, tint] of [[1.3, thick + 0.9, line], [0.7, thick, colour]] as const) {
          for (let i = 1; i < cols; i++) stem(g, tint, bar, wx + (w * i) / cols, wy + 1, wx + (w * i) / cols, wy + h - 1);
          for (let i = 1; i < rows; i++) stem(g, tint, bar, wx + 1, wy + (h * i) / rows, wx + w - 1, wy + (h * i) / rows);
          g.lineWidth = frame;
          g.strokeRect(wx + thick / 2, wy + thick / 2, w - thick, h - thick);
        }
      };
      pane(1, -39, 15, 39, sage, 1, 2, 2.2);
      plate(g, 2.6, -13, 11.8, 11.2, 0.3, sage, 0.5);
      draw(g, "M4.6-11L12.4-11L12.4-4L4.6-4Z", 0.4);
      disc(g, 12.9, -18, 0.9, c(ink.sun, 0.9), 0.35);
      pane(18, -39, 21, 32, white, 2, 2, 1.8);
      draw(g, "M18.6-23L38.4-23", 2.4, line);
      draw(g, "M18.6-23L38.4-23", 1.5, white);
      pane(41, -39, 19, 15, brick, 3, 1, 1.5);
      pane(41, -23.4, 19, 16.4, blue, 2, 2, 1.5);
      pane(62, -39, 14, 32, sun, 2, 4, 1.5);
      pane(78, -39, 19, 32, white, 2, 3, 1.7);
      // One pane is a board now.
      board(g, 79.6, -17.6, 7.4, 9.2, 0.66);
      draw(g, "M79.6-14.6L87-14.6M79.6-11.4L87-11.4", 0.35);
      // The roof is four more, laid against the ridge. One is propped open.
      const slope = (from: number, to: number, colour: string, bars: number, open = 0) => {
        const [ridge, eaves] = [(u: number) => 13 + u * 73, (u: number) => -1.6 + u * 101.2];
        if (open) form(g, `M${eaves(from)} ${-39 - open}L${ridge(from)} -61L${ridge(to)} -61L${eaves(to)} ${-39 - open}Z`, light ? "rgba(236,246,246,.5)" : "rgba(255,216,150,.14)", 0);
        for (const [bar, tint] of [[2.3, line], [1.4, colour]] as const) {
          stem(g, tint, bar, eaves(from), -39 - open, ridge(from), -61, ridge(to), -61, eaves(to), -39 - open, eaves(from), -39 - open);
          for (let i = 1; i < bars; i++) stem(g, tint, bar * 0.55, eaves(from + ((to - from) * i) / bars), -39 - open, ridge(from + ((to - from) * i) / bars), -61);
        }
      };
      slope(0.01, 0.26, white, 2);
      slope(0.27, 0.5, blue, 3);
      slope(0.75, 0.99, sage, 2);
      slope(0.51, 0.74, white, 3, 5);
      draw(g, "M60-38L60-43M72-38L72-43", 0.7);
      plate(g, 11.6, -62.6, 76, 2.4, 0.8, wood, 0.5);
      plate(g, -2.6, -39.8, 103, 2, 0.6, wood, 0.5);
      for (const d of ["M22-26L31-37M24.6-25L33.6-36", "M65-12L73-30", "M20-44L26-56M23-44L29-56"]) draw(g, d, 0.8, light ? "rgba(255,255,255,.9)" : "rgba(255,236,200,.3)");
    });
  /** A bench of two planks on iron feet. */
  const bench = (g: Pen, x: number, y: number, s: number) =>
    at(g, x, y, s, () => {
      const steel = c(ink.steel, 0.8);
      for (const dx of [-19, 17]) plate(g, dx, -10, 2.2, 10, 0.3, steel, 0.45);
      for (const dy of [-22, -18]) board(g, -21, dy, 42, 2.8);
      for (const dx of [-16, 14]) plate(g, dx, -22, 1.8, 13, 0.3, steel, 0.4);
      board(g, -22, -11.4, 44, 2.6);
    });

  return { cream, paper, inkOnPaper, robot, cabbage, carrot, tomato, beans, sunflower, pumpkin, bed, slat, pot, barrow, greenhouse, bench, seedling };
}
export type OvergrownGarden = ReturnType<typeof overgrownGarden>;
