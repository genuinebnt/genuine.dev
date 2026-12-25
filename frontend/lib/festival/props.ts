import { folk, type Folk } from "./folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "./look";
import { FARTHEST, mix, type Paints } from "./paint";

/** The lamps of a cord: all colours where a picture is about them, and candle light where something else is the bright one. */
export const COLOURED: readonly Rgb[] = [[226, 58, 62], [250, 190, 70], [70, 176, 120], [84, 150, 226]];
export const CANDLES: readonly Rgb[] = [[255, 206, 120], [255, 222, 158], [255, 196, 104]];

/** What stands about in the pictures of more than one theme. `line` is what iron and wire are made of, `lamp` the light in a window. Whatever moves is even after a minute. */
export function props(paint: Paints, { line, skin, lamp }: { line: Rgb; skin: Rgb; lamp: Rgb }) {
  const { light, pick, c, shine, box, pens } = paint;
  const { form, draw, disc, at } = pens;
  const { somebody: figure, limb } = folk(paint, { line, skin, glass: lamp });

  /** Light on the ground, `rx` to each side of x, or a shadow with a dark `tint`: it is flat, and has no edge. */
  const pool = (g: Pen, x: number, y: number, rx: number, tint: Rgb, k: number, ry = rx * 0.2) => {
    g.save();
    g.translate(x, y);
    g.scale(1, ry / rx);
    const G = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    for (const [share, alpha] of [[0, k], [0.45, k * 0.62], [1, 0]] as const) G.addColorStop(share, shine(tint, alpha));
    box(g, -rx, -rx, rx * 2, rx * 2, G);
    g.restore();
  };
  /** Everybody stands on something: a soft shadow lies at their feet, away from the light at the right. `up` is for those who are on a ladder or in the air. */
  const somebody: Folk["somebody"] = (g, x, y, s, clothes, pose) => {
    if (!pose?.up) pool(g, x - Math.abs(s) * 0.12, y, Math.abs(s) * (pose?.sits ? 0.46 : 0.36), pick([86, 100, 158], [10, 12, 34]), pick(0.36, 0.5));
    figure(g, x, y, s, clothes, pose);
  };


  /** A warm window by night, and by day glass with the sky in it. `on` is how much light is behind it. */
  const window = (g: Pen, x: number, y: number, w: number, h: number, on = 1, tint: Rgb = lamp) => {
    if (!light && on > 0.3) glow(g, x + w / 2, y + h / 2, Math.max(w, h) * 1.7, tint, 0.34 * on);
    box(g, x, y, w, h, light ? shine(mix([168, 198, 224], tint, on * 0.62), 1) : `rgb(${mix([30, 38, 60], tint, on * 0.94).map(Math.round)})`);
  };
  /** Flakes that come down through a picture, `n` for every hundred units. `t` in seconds; it is even after a minute. `wind` is how far they are carried to the left on their way, and with it every page has a snowfall of its own. */
  const flakes = (g: Pen, from: number, to: number, t: number, n = 4, wind = 10, high = 118, foot = 0) => {
    const q = seeded(41 + Math.round(wind * 7));
    g.fillStyle = light ? "rgba(255,255,255,.95)" : "rgba(226,234,250,.8)";
    for (let i = 0; i < ((to - FARTHEST) / 100) * n; i++) {
      const [x0, y0, size, way] = [FARTHEST + q() * (to - FARTHEST), q(), q(), q()];
      const rounds = 5 + Math.floor(size * 5);
      const u = (y0 + (t / 60) * rounds) % 1;
      const x = x0 + Math.sin(u * TAU * 1.5 + way * TAU) * 5 - u * wind;
      if (x < from) continue;
      g.beginPath();
      g.arc(x, foot - high * (1 - u), 0.45 + size * 0.75, 0, TAU);
      g.fill();
      if (light) (g.lineWidth = 0.25), (g.strokeStyle = shine([190, 208, 232], 0.9)), g.stroke();
    }
  };
  /** A cord with small lamps between two places, hanging `slack` deep; each lamp breathes at its own time. `t` null is a cord that is not lit, and `tints` are its lamps (`COLOURED` or `CANDLES`). */
  const cord = (g: Pen, [x1, y1]: readonly [number, number], [x2, y2]: readonly [number, number], slack: number, t: number | null, { every = 7, size = 1.15, tints = COLOURED }: { every?: number; size?: number; tints?: readonly Rgb[] } = {}) => {
    const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / every));
    const on = (u: number) => [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u + slack * 4 * u * (1 - u)] as const;
    draw(g, `M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + slack * 2} ${x2} ${y2}`, 0.5, c(line, 0.62, 0.36));
    if (t === null) {
      for (let i = 1; i < n; i++) disc(g, ...on(i / n), size * 0.8, shine(tints[i % tints.length], light ? 0.95 : 0.55), 0);
      return;
    }
    for (let i = 1; i < n; i++) {
      const [x, y] = on(i / n);
      const bright = 0.45 + 0.55 * Math.sin((t / 60) * TAU * (14 + (i % 3) * 4) + i * 2.1) ** 2;
      if (!light) glow(g, x, y, size * 5.4, tints[i % tints.length], 0.5 * bright);
      disc(g, x, y, size, shine(mix(tints[i % tints.length], [255, 255, 255], light ? 0.1 + bright * 0.2 : bright * 0.4), 1), 0);
    }
  };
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
  return { somebody, limb, pool, window, flakes, cord, star, steam, catAsleep };
}
