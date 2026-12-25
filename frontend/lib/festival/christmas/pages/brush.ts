import { firs } from "../../firs";
import { folk, type Clothes } from "../../folk";
import { TAU, glow, seeded, smooth, type Look, type Pen, type Rgb } from "../../look";
import { FARTHEST, mix, paints } from "../../paint";

/** What the pictures of Christmas are painted with: warm windows in blue snow, red wool, dark fir and gold. */
export function festive(look: Look) {
  const { light, isLit } = look;
  const pick = <T>(day: T, night: T): T => (light ? day : night);
  const ink = {
    line: pick([58, 54, 74], [176, 188, 214]),
    red: pick([198, 48, 58], [214, 66, 72]),
    gold: pick([222, 164, 50], [232, 180, 84]),
    pine: pick([34, 104, 76], [74, 146, 112]),
    blue: pick([72, 122, 178], [92, 136, 196]),
    plum: pick([138, 80, 142], [156, 100, 166]),
    wood: pick([150, 100, 62], [156, 110, 78]),
    bark: pick([104, 70, 50], [112, 82, 66]),
    brick: pick([184, 92, 72], [158, 86, 74]),
    stone: pick([168, 170, 182], [122, 132, 156]),
    cream: pick([248, 236, 212], [222, 208, 182]),
    cloth: pick([246, 242, 234], [214, 220, 232]),
    dusk: pick([150, 184, 220], [70, 98, 156]),
    shade: pick([190, 208, 232], [104, 126, 170]),
    skin: pick([226, 172, 140], [190, 142, 116]),
    lamp: [255, 208, 126],
  } satisfies Record<string, Rgb>;
  const paint = paints(look, ink.line);
  const { pens, c, shine, box, land } = paint;
  const { form, draw, disc, plate, at } = pens;
  const { somebody, limb } = folk(paint, { line: ink.line, skin: ink.skin, glass: ink.lamp });
  const { fir } = firs(look);
  const white = light ? "#ffffff" : "rgb(196,208,230)";
  const LIGHTS: readonly Rgb[] = [[226, 58, 62], [250, 190, 70], [70, 176, 120], [84, 150, 226]];
  const HAIR: readonly Rgb[] = [[66, 46, 40], [120, 74, 44], [196, 150, 84], [40, 34, 40], [170, 172, 180]];
  /** Everybody has dressed for the cold, and no two of them that stand together alike. */
  const wool: readonly Clothes[] = [
    { coat: ink.red, legs: ink.bark, hat: "bobble", hatInk: ink.pine, scarf: ink.gold },
    { coat: ink.blue, legs: ink.line, hair: HAIR[2], hat: "bun", scarf: ink.red },
    { coat: ink.pine, legs: ink.bark, hat: "cap", hatInk: ink.wood, scarf: ink.cream },
    { coat: ink.gold, legs: ink.plum, hat: "bobble", hatInk: ink.red },
    { coat: ink.plum, legs: ink.line, hair: HAIR[1], skirt: true, hat: "bun", scarf: ink.gold },
    { coat: ink.wood, legs: ink.line, hat: "top", hatInk: ink.line, scarf: ink.red },
    { coat: ink.red, legs: ink.line, hair: HAIR[3], skirt: true, hat: "hood" },
  ];
  /** The small helpers have a bell on their hat, and an apron when they work. */
  const elf = (i: number): Clothes => ({ coat: [ink.pine, ink.red, ink.blue, ink.plum][i % 4], legs: i % 2 ? ink.red : ink.pine, hair: HAIR[i % HAIR.length], hat: "pointed", hatInk: [ink.red, ink.pine, ink.gold, ink.red][i % 4], scarf: i % 3 ? undefined : ink.gold });

  /** A warm window by night, and by day glass with the sky in it. `on` is how much light is behind it. */
  const window = (g: Pen, x: number, y: number, w: number, h: number, on = 1, tint: Rgb = ink.lamp) => {
    if (!light && on > 0.3) glow(g, x + w / 2, y + h / 2, Math.max(w, h) * 1.7, tint, 0.34 * on);
    box(g, x, y, w, h, light ? shine(mix([168, 198, 224], tint, on * 0.62), 1) : `rgb(${mix([30, 38, 60], tint, on * 0.94).map(Math.round)})`);
  };
  /** Snow on an edge that `d` goes along, `deep` thick, with the blue of its own shadow under it. */
  const snowOn = (g: Pen, d: string, deep: number) => {
    at(g, 0, 0.5, 1, () => draw(g, d, deep, light ? shine(ink.shade, 0.95) : "rgb(112,132,172)"));
    draw(g, d, deep * 0.82, white);
  };
  /** Snowed-in ground: white where the light is, blue in its hollows. `top` is how high it is at x. */
  const snowfield = (g: Pen, from: number, to: number, top: (x: number) => number, foot: number, k = 1) => {
    const G = g.createLinearGradient(0, -Math.abs(foot) - 26, 0, foot);
    G.addColorStop(0, light ? `rgb(${mix(ink.shade, [255, 255, 255], k)})` : c([176, 192, 224], 0, 0.3 + 0.46 * k));
    G.addColorStop(1, light ? `rgb(${mix(ink.shade, [255, 255, 255], k * 0.6)})` : c([120, 140, 184], 0, 0.22 + 0.3 * k));
    land(g, from, to, top, foot, G);
  };
  /** Flakes that come down through a picture, `n` for every hundred units. `t` in seconds; it is even after a minute. */
  const flakes = (g: Pen, from: number, to: number, t: number, n = 4, high = 118, foot = 0) => {
    const q = seeded(41);
    g.fillStyle = light ? "rgba(255,255,255,.95)" : "rgba(226,234,250,.8)";
    for (let i = 0; i < ((to - FARTHEST) / 100) * n; i++) {
      const [x0, y0, size, way] = [FARTHEST + q() * (to - FARTHEST), q(), q(), q()];
      const rounds = 5 + Math.floor(size * 5);
      const u = (y0 + (t / 60) * rounds) % 1;
      const x = x0 + Math.sin(u * TAU * 1.5 + way * TAU) * 5 - u * 10;
      if (x < from) continue;
      g.beginPath();
      g.arc(x, foot - high * (1 - u), 0.45 + size * 0.75, 0, TAU);
      g.fill();
      if (light) (g.lineWidth = 0.25), (g.strokeStyle = shine(ink.shade, 0.9)), g.stroke();
    }
  };
  /** A cord with small lamps between two places, hanging `slack` deep; each lamp breathes at its own time. `t` null is a cord that is not lit. */
  const cord = (g: Pen, [x1, y1]: readonly [number, number], [x2, y2]: readonly [number, number], slack: number, t: number | null, every = 7, size = 1.15) => {
    const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / every));
    const on = (u: number) => [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u + slack * 4 * u * (1 - u)] as const;
    if (t === null) {
      draw(g, `M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + slack * 2} ${x2} ${y2}`, 0.5, c(ink.line, 0.7, 0.4));
      for (let i = 1; i < n; i++) disc(g, ...on(i / n), size * 0.8, shine(LIGHTS[i % 4], light ? 0.95 : 0.55), 0);
      return;
    }
    for (let i = 1; i < n; i++) {
      const [x, y] = on(i / n);
      const bright = 0.45 + 0.55 * Math.sin((t / 60) * TAU * (14 + (i % 3) * 4) + i * 2.1) ** 2;
      if (!light) glow(g, x, y, size * 5.4, LIGHTS[i % 4], 0.5 * bright);
      disc(g, x, y, size, shine(mix(LIGHTS[i % 4], [255, 255, 255], light ? 0.1 + bright * 0.2 : bright * 0.4), 1), 0);
    }
  };
  /** A present, `w` by `h`, its foot at x, y. */
  const gift = (g: Pen, x: number, y: number, w: number, h: number, paper: Rgb, ribbon: Rgb, k = 1) => {
    plate(g, x, y - h, w, h, w * 0.04, c(paper, 0.92 * k, 0.74 * k), 0.6);
    box(g, x + w * 0.66, y - h + 0.3, w * 0.34 - 0.3, h - 0.6, shine([20, 16, 40], light ? 0.08 : 0.2));
    const [rx, rw] = [x + w * 0.42, Math.max(1, w * 0.12)];
    box(g, rx, y - h, rw, h, c(ribbon, 0.95 * k, 0.86 * k));
    box(g, x, y - h * 0.62, w, rw * 0.9, c(ribbon, 0.95 * k, 0.86 * k));
    const s = w / 14;
    at(g, rx + rw / 2, y - h, s, () => form(g, "M0 0C-6-6.6-9-2.4 0 0C9-2.4 6-6.6 0 0ZM0 0L-4.4 3M0 0L4.4 3", c(ribbon, 0.98 * k, 0.92 * k), 0.55 / Math.max(0.4, s)));
  };
  /** A glass ball hanging from x, y, `r` large, with the room in it. */
  const bauble = (g: Pen, x: number, y: number, r: number, tint: Rgb, wire = r * 0.8, turn = 0) => at(g, x, y, 1, () => {
    draw(g, `M0 0L0 ${wire}`, 0.4);
    plate(g, -r * 0.2, wire, r * 0.4, r * 0.28, 0.2, c(ink.gold, 0.95, 0.86), 0.3);
    const cy = wire + r * 1.2;
    const G = g.createRadialGradient(-r * 0.35, cy - r * 0.4, r * 0.08, 0, cy, r * 1.05);
    G.addColorStop(0, c(mix(tint, [255, 255, 255], 0.55), 1, 0.96));
    G.addColorStop(0.4, c(tint, 0.95, 0.84));
    G.addColorStop(1, c(mix(tint, [20, 16, 40], 0.5), 0.95, 0.7));
    disc(g, 0, cy, r, G, Math.min(0.6, r * 0.08));
    draw(g, `M${-r * 0.6} ${cy - r * 0.1}A${r * 0.62} ${r * 0.62} 0 0 1 ${-r * 0.12} ${cy - r * 0.6}`, r * 0.12, "rgba(255,255,255,.75)");
  }, turn);
  /** A star with five points round x, y. */
  const star = (g: Pen, x: number, y: number, r: number, colour: string, turn = 0, width = 0.5) => {
    let d = "";
    for (let i = 0; i < 10; i++) {
      const a = turn - Math.PI / 2 + (i * Math.PI) / 5;
      const R = i % 2 ? r * 0.44 : r;
      d += `${i ? "L" : "M"}${(x + Math.cos(a) * R).toFixed(2)} ${(y + Math.sin(a) * R).toFixed(2)}`;
    }
    form(g, `${d}Z`, colour, width);
  };
  /** A lamp on an iron post, `h` high, with snow on its hood. */
  const lampPost = (g: Pen, x: number, y: number, h: number) => at(g, x, y, h / 34, () => {
    if (!light) glow(g, 0, -29, 26, ink.lamp, 0.55);
    draw(g, "M0 0L0-24M-3 0L3 0M-2.6-20L2.6-20", 1.3, c(ink.line, 0.86, 0.34));
    form(g, "M-2.6-24L2.6-24L3.6-31L-3.6-31Z", isLit(Math.round(x)) || !light ? "rgb(255,220,146)" : c(ink.cream, 0.7), 0.6);
    form(g, "M-4.6-31L0-35L4.6-31Z", c(ink.line, 0.86, 0.34), 0.5);
    snowOn(g, "M-4-31.8L0-35L4-31.8", 1.5);
  });
  /** Smoke or steam that rises from x, y and is gone `high` over it. `rounds` puffs come in a minute. */
  const steam = (g: Pen, x: number, y: number, high: number, t: number, rounds = 14, size = 1, strong = 0.4) => {
    for (let i = 0; i < 4; i++) {
      const u = ((t / 60) * rounds + i / 4) % 1;
      const tint = light ? [186, 194, 212] : [206, 214, 232];
      const [px, py, r] = [x + Math.sin(u * 5 + i * 1.7) * 2.4 * size * u + u * 4 * size, y - u * high, (1 + u * 3.6) * size];
      const G = g.createRadialGradient(px, py, 0, px, py, r * 1.5);
      G.addColorStop(0, shine(tint, strong * smooth(u * 5) * smooth((1 - u) * 1.6)));
      G.addColorStop(1, shine(tint, 0));
      box(g, px - r * 1.5, py - r * 1.5, r * 3, r * 3, G);
    }
  };
  /** A cat asleep, curled up, 20 long. It breathes. */
  const catAsleep = (g: Pen, x: number, y: number, s: number, tint: Rgb, t = 0) => at(g, x, y, s, () => {
    const up = 1 + Math.sin((t / 60) * TAU * 15) * 0.035;
    g.scale(1, up);
    const coat = c(tint, 0.9, 0.74);
    form(g, "M-9.6 0C-12-6-6-10.4 1-10C8-9.6 11.4-5 10 0Z", coat, 0.55);
    form(g, "M4.4-3.4C4-8.4 6-9.6 6.4-11L8.6-9C9.8-9.2 10.8-9 11.6-8.6L14-10.2C14-8 14.6-6.6 14-4.4C13.2-1.4 5.4-.6 4.4-3.4Z", coat, 0.55);
    draw(g, "M7.4-5.2q1 .9 2 0M11-5q.9 .8 1.8-.1M-9.4-.8C-4 1 4 .8 8-1.4", 0.5);
    draw(g, "M-5-9L-4.4-6.6M-1.4-9.8L-1-7.2M2-9.8L2-7.4", 0.9, c(mix(tint, [40, 24, 20], 0.4), 0.8, 0.6));
  });
  return { ...paint, ink, somebody, limb, fir, white, LIGHTS, wool, elf, window, snowOn, snowfield, flakes, cord, gift, bauble, star, lampPost, steam, catAsleep };
}
export type Festive = ReturnType<typeof festive>;
