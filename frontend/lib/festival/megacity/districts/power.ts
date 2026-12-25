import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import type { Town } from "../town";
import { RIGHT, type District } from "./district";

/** The ring in which a small sun burns, and lights the city. */
const RING = { x: 128, y: -52, r: 40 };
/** The towers its water cools down in: where each stands, and how large it is. */
const COOLERS = [[-572, 1.02], [-510, 1.32], [-122, 1.06], [-46, 1.36]] as const;

/** Status: the power station. As long as its lamps are green, everything in the city works. */
export function powerDistrict(town: Town): District {
  const { look, light, ink, pick, c, box, shine, people, pens, signs, afar } = town;
  const { isLit } = look;
  const { form, draw, disc, plate, at, lamp } = pens;
  const { somebody } = people;
  const steel = c(ink.steel, 0.92, 0.46);
  const shell = c(pick([222, 220, 218], [128, 138, 158]), 0.95, 0.5);
  const HOT: Rgb = pick([255, 176, 60], [255, 214, 130]);

  const cooler = (g: Pen, x: number, s: number) => at(g, x, 0, s, () => {
    const G = g.createLinearGradient(-30, 0, 30, 0);
    G.addColorStop(0, shell);
    G.addColorStop(0.5, c(pick([238, 236, 234], [150, 160, 182]), 0.95, 0.5));
    G.addColorStop(1, c(ink.steel, 0.5, 0.28));
    form(g, "M-30 0C-22-22-17-40-18-70L18-70C17-40 22-22 30 0Z", G, 0.7);
    for (const [y, h] of [[-66, 5], [-55, 5]]) form(g, `M${-18} ${y}L18 ${y}L17.6 ${y + h}L-17.6 ${y + h}Z`, c(ink.red, 0.82, 0.56), 0);
    let ribs = "";
    for (let u = -25; u <= 25; u += 5) ribs += `M${u}-1C${u * 0.74}-24 ${u * 0.56}-40 ${u * 0.6}-70`;
    draw(g, ribs, 0.3, shine(ink.line, 0.24));
    form(g, "M-18-70C-12-67 12-67 18-70C12-73-12-73-18-70Z", c(ink.line, 0.6, 0.2), 0.5);
    for (let u = -27; u <= 27; u += 4) draw(g, `M${u} 0L${u + 2}-6L${u + 4} 0`, 0.6, c(ink.line, 0.7, 0.5));
    for (const u of [-14, 0, 14]) lamp(g, u, -48, 0.9, ink.red, 1, 7);
  });
  const pylon = (g: Pen, x: number, s: number) => at(g, x, 0, s, () => {
    draw(g, "M-10 0L-3-52L0-74L3-52L10 0M-8-12L8-12M-10 0L8-12M10 0L-8-12M-6-26L6-26M-8-12L6-26M8-12L-6-26M-4.4-40L4.4-40M-6-26L4.4-40M6-26L-4.4-40M-20-52L20-52M-20-52L0-58L20-52M-15-64L15-64M-15-64L0-69L15-64", 0.9, steel);
    for (const [u, y] of [[-20, -52], [20, -52], [-15, -64], [15, -64]]) (draw(g, `M${u} ${y}L${u} ${y + 4}`, 1, c(ink.rust, 0.9, 0.7)));
  });
  /** The lines that carry it all into the city. */
  const wires = (g: Pen, from: number, to: number, s: number) => {
    for (const [u, y] of [[-20, -48], [20, -48], [-15, -60], [15, -60]]) draw(g, `M${from + u * s} ${y * s}Q${(from + to) / 2} ${y * s + 17} ${to + u * s} ${y * s}`, 0.4, c(ink.line, 0.7, 0.5));
  };
  const reactor = (g: Pen) => {
    const { x, y, r } = RING;
    if (!light) glow(g, x, y, r * 2, HOT, 0.34);
    form(g, `M${x - 34} 0L${x - 26} ${y + 18}L${x + 26} ${y + 18}L${x + 34} 0Z`, c(ink.steel, 0.76, 0.36), 0.6);
    // The ring itself, with the magnets that keep the sun in its middle.
    for (const [width, colour] of [[17, c(ink.line, 0.8, 0.5)], [15.6, shell], [6, c(ink.steel, 0.7, 0.24)]] as const) {
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.beginPath();
      g.arc(x, y, r - 8, 0, TAU);
      g.stroke();
    }
    for (let i = 0; i < 12; i++) at(g, x, y, 1, () => {
      plate(g, r - 17.4, -4, 18.6, 8, 1.6, i % 3 ? steel : c(ink.sign, 0.92, 0.74), 0.5);
      lamp(g, r - 3, 0, 1, ink.green, 1, 6);
    }, (i / 12) * TAU);
    disc(g, x, y, r - 18, light ? "rgb(255,240,206)" : "rgb(48,30,26)", 0.8);
  };
  const hall = (g: Pen, x: number, w: number, h: number, seed: number) => {
    box(g, x, -h, w, h, c(ink.steel, 0.62, 0.3));
    box(g, x - 1, -h - 1.6, w + 2, 2.4, c(ink.cloth, 0.94, 0.5));
    for (let u = 3; u < w - 3; u += 4.4) for (let v = 4; v < h - 8; v += 4.8) box(g, x + u, -h + v, 2.9, 2.6, isLit(seed + u + v) ? (light ? "#ffe2a4" : shine(ink.lamp, 0.9)) : shine(ink.line, 0.36));
    draw(g, `M${x + 3}-6L${x + w - 3}-6`, 1.6, c(ink.cyan, 0.8, 0.6));
  };

  /** Where most of it goes: a tower in which nobody ever turns off a light. */
  const bright = (g: Pen, x: number, w: number) => {
    if (!light) glow(g, x + w / 2, -60, 90, ink.lamp, 0.3);
    box(g, x, -126, w, 126, c(ink.steel, 0.5, 0.3));
    const q = seeded(Math.abs(x));
    for (let y = -124; y < -2; y += 3.2) for (let u = 1.2; u < w - 1.4; u += 2.2) box(g, x + u, y, 1.3, 1.9, light ? (q() < 0.4 ? "rgb(255,232,170)" : "rgba(255,255,255,.7)") : shine(q() < 0.86 ? ink.lamp : ink.cyan, 0.6 + q() * 0.4));
    box(g, x + w * 0.76, -126, w * 0.24, 126, shine([10, 18, 40], pick(0.1, 0.3)));
  };
  /** Steam in one piece, that gets wider and thinner on its way. */
  const plume = (g: Pen, x: number, s: number, turn: number) => {
    const G = g.createLinearGradient(0, -72 * s, 0, -72 * s - 46);
    const mist = pick([255, 255, 255], [196, 200, 222]);
    G.addColorStop(0, shine(mist, pick(0.95, 0.5)));
    G.addColorStop(1, shine(mist, pick(0.4, 0.06)));
    g.fillStyle = G;
    g.beginPath();
    for (let i = 0; i < 13; i++) {
      const u = (turn * 4 + i / 13) % 1;
      const [px, py, r] = [x + Math.sin(i * 2.4) * 7 * s * (1 - u * 0.4) - u * u * 34, -70 * s - u * 48, (9 + u * 13) * s * smooth(u * 9)];
      g.moveTo(px + r, py);
      g.arc(px, py, r, 0, TAU);
    }
    g.fill();
  };
  /** The ends of a pipe are bolted to something. */
  const flange = (g: Pen, x: number, y: number, h: number) => (plate(g, x - 1.6, y - h / 2, 3.2, h, 0.6, steel, 0.45), box(g, x - 0.8, y - h / 2 + 1, 1.6, 1, c(ink.line, 0.8, 0.4)), box(g, x - 0.8, y + h / 2 - 2, 1.6, 1, c(ink.line, 0.8, 0.4)));

  const beside: District["beside"] = {
    view: (g, from) => {
      afar.sky(g, from, RIGHT, ink.green);
      afar.plane(g, from, RIGHT, { seed: 51, k: 0.2, low: 18, high: 96, wide: [9, 13] });
      afar.thread(g, 74, 0, 0.6, 0.8);
      afar.ears(g, 68, -72, 12);
      bright(g, -226, 34);
      if (from < -500) bright(g, -650, 30);
      afar.plane(g, from, RIGHT, { seed: 57, k: 0.36, low: 8, high: 44, wide: [10, 16] });
      afar.haze(g, from, RIGHT, -34, 0, 0.7);
      for (const [x, to, s] of [[-184, -290, 1.1], [-290, -404, 1.1], [-404, -640, 1.1], [-640, -754, 1.1], [-754, -890, 1.1]] as const) if (x > from) (pylon(g, x, s), wires(g, x, to, s));
      if (from < -400) (hall(g, -490, 80, 30, 3), hall(g, -760, 80, 26, 5));
      if (from < -200) hall(g, -330, 76, 24, 9);
      for (const [x, s] of COOLERS) if (x > from) cooler(g, x, s);
      hall(g, 8, 78, 30, 1);
      hall(g, 158, 80, 24, 2);
      reactor(g);
      // Pipes as thick as a metro, and the sign everybody looks at first.
      draw(g, "M-8-9L22-9L22-20L104-20", 6.4);
      draw(g, "M-8-9L22-9L22-20L104-20", 5, c(ink.cyan, 0.7, 0.56));
      draw(g, "M-8-10.4L20.6-10.4M22-21.4L104-21.4", 1, shine([255, 255, 255], pick(0.5, 0.24)));
      flange(g, -8.4, -9, 11);
      flange(g, 102, -20, 11);
      for (const x of [34, 52, 70]) box(g, x, -23.4, 2, 6.8, c(ink.line, 0.8, 0.5));
      draw(g, "M24-34L24-42M54-34L54-42", 1.4, steel);
      signs.along(g, { x: 39, y: -49, says: "200 OK", size: 13.4, ink: light ? [112, 226, 150] : ink.green, isOn: true });
      pylon(g, 198, 1.02);
      wires(g, 198, 320, 1.02);
      const G = g.createLinearGradient(0, -5, 0, 0);
      G.addColorStop(0, c(ink.steel, 0.42, 0.26));
      G.addColorStop(1, c(ink.steel, 0.62, 0.2));
      g.fillStyle = G;
      g.fillRect(from, -4, RIGHT - from, 4);
      for (let x = Math.ceil(from / 17) * 17; x < RIGHT; x += 17) (box(g, x - 0.5, -7, 1, 5, steel), lamp(g, x, -7.6, 1, ink.green, 1, 7));
      draw(g, `M${from}-5.4L${RIGHT}-5.4`, 0.4);
      somebody(g, 84, -2, -9, { coat: ink.sign, legs: ink.steel, hat: "helmet", stripe: ink.cloth }, { near: 1.1, far: 0.9 });
      plate(g, 77.4, -8.2, 3.2, 3.9, 0.4, c(ink.cloth, 0.97, 0.84), 0.3);
      draw(g, "M78-6.2L78.8-5.4L80-7.2", 0.6, c(ink.green, 0.95, 0.8));
      somebody(g, 176, -2, 9, { coat: ink.cyan, legs: ink.steel, hat: "helmet" }, { near: 1.6 });
    },
    moves: (g, t, from) => {
      const turn = t / 60;
      const { x, y, r } = RING;
      // The small sun: it never stands still, and never leaves its ring.
      const beat = 1 + Math.sin(t * 2.4) * 0.05;
      const core = r - 19;
      g.save();
      g.beginPath();
      g.arc(x, y, core, 0, TAU);
      g.clip();
      const G = g.createRadialGradient(x, y, 0, x, y, core * beat);
      G.addColorStop(0, "#fff");
      G.addColorStop(0.4, `rgb(${HOT})`);
      G.addColorStop(1, `rgba(${light ? [255, 120, 40] : [255, 90, 50]},.25)`);
      g.fillStyle = G;
      g.fillRect(x - core, y - core, core * 2, core * 2);
      for (let i = 0; i < 5; i++) {
        const a = turn * TAU * (i % 2 ? 9 : -7) + i * 1.3;
        g.strokeStyle = `rgba(255,${light ? 250 : 236},${light ? 230 : 190},.75)`;
        g.lineWidth = 1.1;
        g.beginPath();
        g.ellipse(x, y, core * (0.5 + i * 0.09), core * (0.2 + i * 0.05), a, 0, TAU * 0.62);
        g.stroke();
      }
      g.restore();
      // Steam, and nothing but steam.
      for (const [cx, s] of COOLERS) if (cx > from) plume(g, cx, s, turn + Math.abs(cx) * 0.01);
      // What it makes goes along the pipe into the city.
      const v = (turn * 12) % 1;
      const at0 = 92 - v * 98;
      if (at0 > 28) box(g, at0 - 4, -20.8, 8, 1.6, shine([255, 255, 255], 0.85));
      const paper = afar.adrift(turn, 0.3, [8, -66], [90, -110]);
      g.globalAlpha = paper.seen;
      afar.lantern(g, paper.x, paper.y, 0.8);
      g.globalAlpha = 1;
    },
  };

  // ── On the cards ──
  const panel = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // Checks every lamp again, though all of them are green.
    plate(g, -2, -37, 27, 37, 1.4, c(ink.steel, 0.84, 0.36), 0.7);
    for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) {
      const isDark = on > 0.3 && (Math.floor(since * 7) % 16) === r * 4 + i;
      lamp(g, 2.6 + i * 6, -32 + r * 5.4, 1.5, ink.green, isDark ? 0.2 : 1, 5);
    }
    plate(g, 1, -11.6, 21, 7, 0.8, c(ink.line, 0.95, 0.1), 0.4);
    let d = "M2-8";
    for (let u = 0; u <= 19; u += 1) d += `L${2 + u} ${(-8 - (Math.abs(((u + Math.floor(since * 12)) % 10) - 5) < 1 ? 2.6 : 0) + (Math.abs(((u + Math.floor(since * 12)) % 10) - 7) < 1 ? 1.4 : 0)).toFixed(1)}`;
    draw(g, d, 0.7, shine(ink.green, 1));
    somebody(g, -14, 0, 31, { coat: ink.sign, legs: ink.steel, hat: "helmet", stripe: ink.red }, { near: 1.2 + on * 0.3, far: 0.9 });
    plate(g, -8, -19, 6.4, 8, 0.6, c(ink.cloth, 0.97, 0.84), 0.45);
  });
  const battery = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    for (const [i, dx] of [-16, 0, 16].entries()) {
      plate(g, dx - 6.4, -29, 12.8, 29, 2, c(ink.steel, 0.8, 0.34), 0.6);
      box(g, dx - 2.4, -31.4, 4.8, 2.8, steel);
      const full = i < 2 ? 5 : 3 + Math.min(2, Math.floor(on * (0.2 + since * 1.4)));
      for (let r = 0; r < 5; r++) box(g, dx - 4.4, -5.6 - r * 5, 8.8, 3.8, r < full ? (light ? c(ink.green, 0.9) : shine(ink.green, 0.9)) : shine(ink.line, 0.24));
      if (!light) glow(g, dx, -14, 14, ink.green, 0.24);
    }
    draw(g, "M-16-31L-16-35L16-35L16-31M0-31L0-35", 1.1, c(ink.red, 0.9, 0.74));
  });
  const coil = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    form(g, "M-13 0L-10-7L10-7L13 0Z", steel, 0.6);
    plate(g, -4, -26, 8, 20, 1, c(ink.rust, 0.88, 0.66), 0.5);
    for (let y = -24; y < -7; y += 2.6) draw(g, `M-5 ${y}Q0 ${y + 2} 5 ${y}`, 1, c(ink.sign, 0.9, 0.74));
    disc(g, 0, -30.4, 9, c(ink.cloth, 0.95, 0.62), 0.7, 4.6);
    if (on < 0.02) return;
    // It only does this when somebody looks.
    if (!light) glow(g, 0, -32, 24, ink.violet, 0.6 * on);
    const n = Math.floor(since * 14);
    for (const [k, [tx, ty]] of [[-23, -20], [23, -24], [15, -42]].entries()) {
      const q = seeded(n * 3 + k);
      let d = `M${Math.sign(tx) * 7}-31`;
      for (const u of [0.25, 0.5, 0.75]) d += `L${(Math.sign(tx) * 7 + (tx - Math.sign(tx) * 7) * u + (q() - 0.5) * 6).toFixed(1)} ${(-31 + (ty + 31) * u + (q() - 0.5) * 7).toFixed(1)}`;
      draw(g, `${d}L${tx} ${ty}`, 0.9, shine(light ? ink.violet : [226, 214, 255], on));
    }
  });
  const lying: ((g: Pen) => void)[] = [
    (g) => {
      // Fuses, and the middle one has done its work.
      for (const [i, x] of [-17, 0, 17].entries()) {
        plate(g, x - 5, -4.4, 10, 4.2, 0.6, light ? "rgba(170,206,220,.55)" : shine(ink.cloth, 0.2), 0.4);
        draw(g, i === 1 ? `M${x - 5}-2.3L${x - 1.8}-2.3L${x - 1.2}-3.2M${x + 5}-2.3L${x + 1.8}-2.3L${x + 1.2}-1.4` : `M${x - 5}-2.3q2.5-1.4 5 0t5 0`, 0.7, i === 1 ? pens.line : light ? c(ink.rust, 0.95) : `rgb(${ink.lamp})`);
        for (const side of [-1, 1]) plate(g, x + side * 5.6 - 1.8, -4.8, 3.6, 4.8, 0.6, steel, 0.4);
      }
    },
    (g) => {
      // A coil of copper wire, with one end that got away.
      const copper = c(ink.rust, 0.95, 0.84);
      for (let x = -12; x <= 6; x += 2) disc(g, x, -3.2, 1.6, copper, 0.4, 3.2);
      draw(g, "M6-.4C12-.4 14-4 18-3.4C21-3 21-.6 25-1", 1.1, copper);
      draw(g, "M-12-.6C-16-.4-19-1-22-.6", 1.1, copper);
    },
    (g) => {
      // An insulator off a mast, glazed brown, resting on its side.
      draw(g, "M-24-3.2L24-3.2", 1.4, steel);
      for (let i = 0; i < 7; i++) form(g, `M${-19 + i * 5.6}-6.6C${-16 + i * 5.6}-5.8 ${-16 + i * 5.6}-.8 ${-19 + i * 5.6} 0L${-20.6 + i * 5.6} 0L${-20.6 + i * 5.6}-6.6Z`, c(ink.rust, 0.84, 0.56), 0.4);
      for (const side of [-1, 1]) disc(g, side * 24, -3.2, 1.7, "rgba(0,0,0,0)", 0.9);
    },
  ];
  return {
    beside,
    onPage: {
      things: [panel, battery, coil],
      edge: (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => lying[i % lying.length](g)),
      bar: (g, x, big, i) => at(g, x, 0.3, big ? 1 : 0.9, () => {
        if (i % 2) {
          plate(g, -5.6, -13, 11.2, 13, 1.4, c(ink.steel, 0.8, 0.36), 0.55);
          box(g, -2, -15, 4, 2.2, steel);
          form(g, "M1.4-11.4L-3-5.6L-.4-5.6L-1.4-1.6L3-7.4L.4-7.4Z", c(ink.sign, 0.95, 0.9), 0.35);
        } else (box(g, -6, -3, 12, 3, steel), disc(g, 0, -7, 5, light ? c(ink.green, 0.9) : shine(ink.green, 0.95), 0.55), box(g, -5, -4.6, 10, 1.8, steel), light || glow(g, 0, -8, 16, ink.green, 0.5));
      }),
      // A spark that got away, and is in no hurry.
      drifts: (i, size) => ({
        half: 10,
        sway: 8,
        draw: (g, turn) => {
          const beat = 0.7 + 0.3 * Math.sin(turn * TAU * 14 + i);
          const tint = i % 3 ? ink.green : ink.sign;
          if (!light) glow(g, 0, 0, 10, tint, 0.6 * beat);
          at(g, 0, 0, 0.8 + size * 0.3, () => form(g, "M1.8-6.6L-4 1L-.6 1L-1.8 6.6L4-1L.6-1Z", light ? c(tint, 0.95) : shine(tint, 0.6 + 0.4 * beat), 0.45), Math.sin(turn * TAU * 3 + i) * 0.4);
        },
      }),
    },
  };
}
