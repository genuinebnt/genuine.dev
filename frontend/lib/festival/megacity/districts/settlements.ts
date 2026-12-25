import { TAU, glow, seeded, type Pen, type Rgb } from "../../look";
import type { Town } from "../town";

/** The towns along the road out of the city. Every one is built another way, lives from something else and shines in a light of its own. */
export function settlements(town: Town) {
  const { look, light, ink, pick, c, box, shine, pens, homes } = town;
  const { isLit } = look;
  const { form, draw, disc, plate, at, lamp } = pens;
  const wall = c(ink.cloth, 0.95, 0.52);
  const roof = c(ink.rust, 0.86, 0.6);
  const leaf = c(ink.green, 0.62, 0.36);

  const windows = (g: Pen, x: number, y: number, w: number, h: number, seed: number) => {
    const isOn = isLit(seed);
    if (isOn && !light) glow(g, x + w / 2, y + h / 2, w * 2.4, ink.lamp, 0.4);
    box(g, x, y, w, h, isOn ? (light ? "#ffdb8c" : "#ffd48c") : c(ink.line, 0.5, 0.14));
  };
  /** Domes of glass with gardens in them. */
  const domes = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    for (const [dx, r] of [[-34, 13], [30, 15], [54, 9], [-54, 8], [0, 23]] as const) {
      if (!light) glow(g, dx, -r * 0.4, r * 1.7, ink.green, 0.34);
      g.save();
      g.beginPath();
      g.arc(dx, 0, r, Math.PI, TAU);
      g.clip();
      box(g, dx - r, -r, r * 2, r, light ? c(ink.cyan, 0.26) : shine(ink.cyan, 0.2));
      for (let i = 0; i < r * 0.7; i++) disc(g, dx - r + ((i * 17) % (r * 2)), -2 - ((i * 7) % 4), 2.4 + (i % 3), leaf, 0);
      for (const u of [-0.4, 0.1, 0.5]) (box(g, dx + r * u, -r * 0.4, r * 0.26, r * 0.4, wall), windows(g, dx + r * (u + 0.07), -r * 0.28, r * 0.1, r * 0.12, dx + u * 10));
      g.restore();
      let d = `M${dx - r} 0A${r} ${r} 0 0 1 ${dx + r} 0Z`;
      for (const k of [0.35, 0.72]) d += `M${dx - r * k} 0A${r * k} ${r} 0 0 1 ${dx + r * k} 0`;
      for (const k of [0.4, 0.74]) d += `M${dx - r * Math.sqrt(1 - k * k)} ${-r * k}L${dx + r * Math.sqrt(1 - k * k)} ${-r * k}`;
      draw(g, d, 0.5, c(ink.cyan, 0.9, 0.8));
    }
  });
  /** White houses up a hill, each on the roof of the one before it, and one street of stairs that winds to the top. */
  const terraces = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    const q = seeded(17);
    if (!light) glow(g, 0, -24, 74, ink.lamp, 0.22);
    // The rock it is built on, with the water round it.
    form(g, "M-74 5L-70 0L-63-1.4L-58-5L56-5L62-1.6L71 1L74 5L58 7.4L44 5.4L22 8L-4 6L-30 8.4L-54 5.6Z", c(ink.rust, 0.5, 0.26), 0.4);
    form(g, "M-58-4L56-4L48 1.4L20 3L-6 1L-34 3.6L-52 1Z", c(ink.sand, 0.8, 0.34), 0);
    for (const [dx, h] of [[-69, 9], [-64, 12.4], [59.6, 11], [64, 14], [69.6, 9.6]]) {
      form(g, `M${dx} ${-h}C${dx + 2} ${-h * 0.5} ${dx + 1.8} -1 ${dx} .6C${dx - 1.8} -1 ${dx - 2} ${-h * 0.5} ${dx} ${-h}Z`, c([34, 92, 66], 0.92, 0.5), 0.3);
    }
    /** Where the stairs are at a height: they turn six times, and houses stand in front of most of them. */
    const STAIRS = [[1, -54], [8, -49], [4, -42], [-14, -34], [-2, -28], [22, -20], [14, -13], [-12, -6], [-22, 2]] as const;
    const stairsAt = (y: number) => {
      const next = Math.max(1, STAIRS.findIndex(([, height]) => height >= y));
      const [[x1, y1], [x2, y2]] = [STAIRS[next - 1], STAIRS[next]];
      return x1 + ((x2 - x1) * (y - y1)) / (y2 - y1);
    };
    for (let row = 7; row >= 0; row--) {
      const half = 60 - row * 7.8 + Math.sin(row * 2.3) * 4;
      for (let u = -half + Math.cos(row * 1.7) * 3; u < half; ) {
        const [w, h] = [5.4 + q() * 5, 6.4 + q() * 4.4];
        const top = -row * 6.4 - h;
        const tint = [ink.cloth, ink.cloth, ink.cloth, ink.sand, ink.rust][Math.floor(q() * 5)];
        const dim = 1 - row * 0.03;
        box(g, u, top, w - 0.5, h + 3, c(tint, 0.95 * dim, 0.5 * dim));
        box(g, u + w * 0.68, top, w * 0.32 - 0.5, h + 3, shine([40, 30, 50], pick(0.12, 0.24)));
        box(g, u, top, w - 0.5, 0.8, shine([255, 255, 255], light ? 0.7 : 0.16));
        if (q() < 0.8) windows(g, u + 1.2, top + 2.2, 1.4, 1.9, Math.round(u * 9 + row));
        if (q() < 0.5 && w > 7) windows(g, u + 4, top + 2.2, 1.4, 1.9, Math.round(u * 7 + row));
        if (q() < 0.3) disc(g, u + w * 0.6, top, 1.7, leaf, 0);
        if (q() < 0.16) form(g, `M${u + 0.6} ${top}C${u + 0.6} ${top - 3.4} ${u + w - 1.6} ${top - 3.4} ${u + w - 1.6} ${top}Z`, c(ink.cyan, 0.86, 0.6), 0);
        u += w;
      }
      // Those of the lowest row hide where it begins.
      if (!row) break;
      const flight = Array.from({ length: 8 }, (_, i) => -row * 6.4 - 6 + i).filter((height) => height >= -54);
      draw(g, `M${flight.map((height) => `${stairsAt(height).toFixed(1)} ${height.toFixed(1)}`).join("L")}`, 1.9, light ? "rgb(255,248,232)" : shine([255, 214, 150], 0.85));
    }
    box(g, -2, -64, 5, 12, wall);
    form(g, "M-3-64L.5-70L4-64Z", c(ink.cyan, 0.9, 0.6), 0.4);
    windows(g, -0.4, -61.6, 1.8, 2.8, 3);
  });
  /** The light that plants grow in. */
  const GROWS: Rgb = [255, 112, 176];
  /** Three blades `r` long, thin where the wind has them. `k` is how much of them comes through the air. */
  const blades = (g: Pen, x: number, y: number, r: number, a: number, k = 1) => {
    g.fillStyle = c(ink.cloth, 0.98 * k, 0.6 * k);
    g.strokeStyle = c(ink.steel, 0.7 * k, 0.3 * k);
    g.lineWidth = 0.22;
    for (let i = 0; i < 3; i++) {
      const [ux, uy] = [Math.cos(a + (i * TAU) / 3), Math.sin(a + (i * TAU) / 3)];
      g.beginPath();
      for (const [along, half] of [[0, 0.5], [0.16, 0.85], [1, 0.16], [1, -0.16], [0.16, -0.4], [0, -0.5]]) g.lineTo(x + ux * r * along - uy * half * r * 0.066, y + uy * r * along + ux * half * r * 0.066);
      g.closePath();
      g.fill();
      if (k === 1) g.stroke();
    }
  };
  /** Windmills on a ridge, with a farm at their feet that grows in the light they make. Their blades are drawn with what moves. */
  const MILLS = [[-40, 40, 1], [-14, 62, 1.24], [16, 44, 1.06], [42, 36, 0.9]] as const;
  const village = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    for (const [dx, h] of MILLS) form(g, `M${dx - 1.5} 0L${dx - 0.7} ${-h}L${dx + 0.7} ${-h}L${dx + 1.5} 0Z`, wall, 0.4);
    for (const [i, dx] of [-51, -6, 36].entries()) {
      box(g, dx, -7, 10, 7, c([ink.cloth, ink.rust, ink.sand][i], 0.9, 0.5));
      form(g, `M${dx - 1.4}-6.6L${dx + 5}-12L${dx + 11.4}-6.6Z`, roof, 0.4);
      windows(g, dx + 2, -5, 2, 2.4, i * 13);
      windows(g, dx + 6, -5, 2, 2.4, i * 17);
    }
    // A round barn, and what fills it.
    form(g, "M-34 0L-34-6.4C-34-11.4-24-11.4-24-6.4L-24 0Z", c(ink.red, 0.72, 0.44), 0.4);
    draw(g, "M-34-6.2L-24-6.2", 0.7, c(ink.cloth, 0.95, 0.6));
    box(g, -31.4, -4.8, 4.8, 4.8, c(ink.cloth, 0.95, 0.56));
    draw(g, "M-31.4-4.8L-26.6 0M-26.6-4.8L-31.4 0", 0.5, c(ink.red, 0.8, 0.5));
    windows(g, -29.8, -8.6, 1.6, 1.4, 5);
    for (const [dx, h] of [[-21.6, 12], [-18, 10]]) {
      form(g, `M${dx} 0L${dx} ${-h}C${dx} ${-h - 2.2} ${dx + 3} ${-h - 2.2} ${dx + 3} ${-h}L${dx + 3} 0Z`, c(ink.steel, 0.46, 0.5), 0.35);
      for (let v = 2.4; v < h; v += 2.4) box(g, dx, -v, 3, 0.3, c(ink.line, 0.4, 0.16));
      box(g, dx + 2, -h, 0.7, h, shine([255, 255, 255], pick(0.5, 0.14)));
    }
    // It is never night in here: the plants get the colour they like best.
    if (!light) glow(g, 16, -4, 26, GROWS, 0.5);
    form(g, "M6.6 0L6.6-3.4C10-6.6 23-6.6 26.4-3.4L26.4 0Z", light ? c([236, 168, 200], 0.74) : shine(GROWS, 0.62), 0.4);
    for (let dx = 8.4; dx < 26; dx += 2) box(g, dx, -2.4 - (dx % 3) * 0.3, 1.2, 2.2, c(ink.green, 0.8, 0.5));
    draw(g, "M10-5L10 0M14.2-5.7L14.2 0M18.6-5.7L18.6 0M23-5L23 0M6.6-3.4L26.4-3.4", 0.35, c(ink.cloth, 0.98, 0.8));
    draw(g, "M29.2 0L30-6M34.4 0L33.6-6M29.6-2.8L34-5.4M34-2.8L29.6-5.4", 0.5, c(ink.steel, 0.9, 0.56));
    form(g, "M28.8-6L28.8-10.6L31.8-12.8L34.8-10.6L34.8-6Z", c(ink.rust, 0.9, 0.56), 0.4);
    box(g, 28.8, -8.8, 6, 0.5, c(ink.line, 0.7, 0.2));
  });
  /** What turns: `turn` in rounds, and `on` says whether the lamps on the hubs, which all blink together, are lit now. */
  const sails = (g: Pen, x: number, y: number, s: number, turn: number, on: number) => at(g, x, y, s, () => {
    for (const [i, [dx, h, r]] of MILLS.entries()) {
      blades(g, dx, -h, 15.4 * r, turn * TAU * 14 + i);
      disc(g, dx, -h, 1, wall, 0.35);
      if (!light) lamp(g, dx, -h, 0.8, ink.red, on, 9);
    }
  });
  /** The rest of them, on the hills behind: as many as it takes. */
  const farMill = (g: Pen, x: number, foot: number, h: number, turn: number, on: number, k: number) => {
    g.strokeStyle = c(ink.cloth, 0.95 * k, 0.5 * k);
    g.lineWidth = Math.max(0.35, h * 0.05);
    g.beginPath();
    g.moveTo(x, foot);
    g.lineTo(x, foot - h);
    g.stroke();
    blades(g, x, foot - h, h * 0.52, turn * TAU * 16 + x, k);
    if (!light && on) lamp(g, x, foot - h, 0.42, ink.red, on * k, 3.4);
  };
  /** A town of caravans, which will be somewhere else next year. */
  const caravans = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    for (const [i, [dx, dy, tint]] of ([[-46, -5, ink.cyan], [-22, -8, ink.sign], [4, -5, ink.red], [-40, 6, ink.cloth], [-15, 5, ink.green], [10, 6, ink.violet]] as const).entries()) at(g, dx, dy, 1, () => {
      plate(g, 0, -10, 21, 9, 3, c(tint, 0.82, 0.56), 0.5);
      box(g, 0, -5, 21, 1.4, c(ink.cloth, 0.95, 0.7));
      windows(g, 3, -8.6, 4.4, 3, i * 5 + 2);
      windows(g, 10, -8.6, 3, 3, i * 7 + 3);
      disc(g, 6, -0.9, 1.6, c(ink.line, 0.9, 0.2), 0.3);
      disc(g, 15.6, -0.9, 1.6, c(ink.line, 0.9, 0.2), 0.3);
      if (i % 2) homes.washing(g, 20, -10, 10, 5, seeded(i));
    });
    draw(g, "M-50-17Q-20-10 4-19Q24-12 42-17M4-19L4-6M-50-17L-50-4M42-17L42 4", 0.4);
    for (let i = 0; i < 9; i++) lamp(g, -46 + i * 10.6, -14.6 + Math.abs(((i * 10.6) % 50) - 25) * 0.07, 0.8, i % 2 ? ink.sign : ink.lamp, 1, 7);
  });
  /** The dam over the valley, with a town along its top. */
  const dam = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    form(g, "M-72 0C-60-20-52-40-44-52L44-52C54-38 62-20 74 0Z", c(ink.sand, 0.5, 0.3), 0);
    form(g, "M-44-46C-20-40 20-40 44-46L30 0L-30 0Z", c(ink.steel, 0.46, 0.4), 0.6);
    for (let u = -34; u < 40; u += 9) draw(g, `M${u}-43L${u * 0.74} 0`, 0.4, c(ink.steel, 0.8, 0.6));
    for (const u of [-14, 0, 14]) form(g, `M${u - 2}-22L${u + 2}-22L${u + 4} 0L${u - 4} 0Z`, light ? "rgba(255,255,255,.9)" : shine(ink.cloth, 0.6), 0);
    for (let i = 0; i < 9; i++) (box(g, -42 + i * 9.4, -52 - (i % 3) * 2, 7.4, 8 + (i % 3) * 2, c([ink.cloth, ink.rust, ink.cyan][i % 3], 0.86, 0.5)), windows(g, -40 + i * 9.4, -50 - (i % 3) * 2, 1.8, 2.2, i * 11));
  });
  return { windows, terraces, village, sails, farMill, caravans, domes, dam };
}
