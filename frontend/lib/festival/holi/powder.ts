import { TAU, haze, seeded, smooth, type Look, type Pen, type Rand } from "../look";
import { fill, line } from "../pen";
import { POWDERS, holiInks, type Powder } from "./inks";

/** Gulal, the soft dry colour of Holi: lying in drifts, heaped on a plate, and in the air. */
export function powder(look: Look) {
  const { light, tone } = look;
  const inks = holiInks(look);
  const strong = light ? 0.86 : 0.78;
  const full = Object.fromEntries(POWDERS.map((each) => [each, tone(strong, inks[each])])) as Record<Powder, string>;
  const bright = Object.fromEntries(POWDERS.map((each) => [each, tone(light ? 0.62 : 0.95, inks[each].map((v) => v + (255 - v) * (light ? 0.35 : 0.2)))])) as Record<Powder, string>;
  const deep = Object.fromEntries(POWDERS.map((each) => [each, tone(light ? 0.96 : 0.5, inks[each].map((v) => v * (light ? 0.86 : 1)))])) as Record<Powder, string>;
  const brass = tone(light ? 0.92 : 0.8, inks.brass);
  const brassLit = tone(light ? 0.9 : 0.88, light ? [226, 184, 100] : [246, 210, 136]);
  const brassDeep = tone(light ? 0.96 : 0.44, light ? [136, 96, 36] : inks.brass);
  const clay = tone(light ? 0.88 : 0.62, inks.clay);
  const clayDeep = tone(light ? 0.96 : 0.4, light ? [140, 72, 48] : inks.clay);

  /** Some colours that go together, in an order of their own for each seed. */
  const hues = (seed: number, count: number): Powder[] => {
    const from = Math.floor(seeded(seed * 77 + 1)() * POWDERS.length);
    return Array.from({ length: count }, (_, i) => POWDERS[(from + i * 2) % POWDERS.length]);
  };
  const dust = (g: Pen, q: Rand, x: number, y: number, ink: Powder) => {
    const kind = q();
    g.fillStyle = kind < 0.45 ? full[ink] : kind < 0.8 ? bright[ink] : deep[ink];
    g.beginPath();
    g.arc(x, y, 0.22 + q() * 0.42, 0, TAU);
    g.fill();
  };

  /** Powder lying along an edge at `y` from `x0` to `x1`: `h` deep at its middle and thinning to single grains at both ends, one colour running into the next. */
  const drift = (g: Pen, x0: number, x1: number, y: number, h: number, seed: number, count = 3) => {
    const w = x1 - x0;
    const q = seeded(seed * 131 + 7);
    const row = hues(seed, count);
    const [a, b] = [q() * 6, q() * 6];
    const depth = (u: number) => h * Math.sin(Math.min(1, Math.max(0, u)) * Math.PI) ** 0.8 * (0.62 + 0.22 * Math.sin(u * 9 + a) + 0.16 * Math.sin(u * 23 + b));
    const G = g.createLinearGradient(x0, 0, x1, 0);
    row.forEach((ink, i) => {
      const mid = (i + 0.5) / count;
      G.addColorStop(Math.max(0, mid - 0.2 / count), full[ink]);
      G.addColorStop(Math.min(1, mid + 0.2 / count), full[ink]);
    });
    g.fillStyle = G;
    g.beginPath();
    g.moveTo(x0, y);
    for (let i = 0; i <= 40; i++) g.lineTo(x0 + (w * i) / 40, y - depth(i / 40));
    g.lineTo(x1, y);
    g.fill();
    const grains = Math.round(w * (1.4 + h * 0.3));
    for (let i = 0; i < grains; i++) {
      const u = q() * 1.16 - 0.08;
      const near = depth(u);
      const ink = row[Math.min(count - 1, Math.max(0, Math.floor(u * count + (q() - 0.5) * 0.7)))];
      dust(g, q, x0 + u * w, y - (near ? q() * (near + 0.9) : q() * 0.8), ink);
    }
  };
  /** Soft colour in the air at x, y, `R` across, with a few grains in it. */
  const puff = (g: Pen, x: number, y: number, R: number, ink: Powder, strength: number, seed: number) => {
    if (strength <= 0) return;
    const q = seeded(seed * 19 + 3);
    for (let i = 0; i < 4; i++) haze(g, x + (q() - 0.5) * R, y + (q() - 0.5) * R * 0.7, R * (0.42 + q() * 0.3), R * (0.34 + q() * 0.24), q() * 3, full[ink], strength * 0.42);
    g.save();
    g.globalAlpha *= Math.min(1, strength * 1.5);
    for (let i = 0; i < R * 1.1; i++) {
      const a = q() * TAU;
      const d = Math.sqrt(q()) * R * 0.95;
      dust(g, q, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, ink);
    }
    g.restore();
  };
  /** A heap `w` wide with its foot at y. */
  const heap = (g: Pen, x: number, y: number, w: number, h: number, ink: Powder, seed: number) => {
    const q = seeded(seed * 7 + 5);
    const G = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    G.addColorStop(0, bright[ink]);
    G.addColorStop(0.45, full[ink]);
    G.addColorStop(1, deep[ink]);
    g.fillStyle = G;
    g.beginPath();
    g.moveTo(x - w / 2, y);
    g.bezierCurveTo(x - w * 0.26, y - h * 0.3, x - w * 0.16, y - h, x, y - h);
    g.bezierCurveTo(x + w * 0.16, y - h, x + w * 0.26, y - h * 0.3, x + w / 2, y);
    g.quadraticCurveTo(x, y + w * 0.1, x - w / 2, y);
    g.fill();
    for (let i = 0; i < w * 4; i++) {
      const u = (q() - 0.5) * 1.04;
      dust(g, q, x + u * w, y - q() * h * Math.max(0.05, Math.cos(u * Math.PI) ** 1.7), ink);
    }
  };
  /** A brass plate with heaps of colour on it, `w` wide, its foot at y. */
  const plate = (g: Pen, x: number, y: number, w: number, row: readonly Powder[]) => {
    const each = (w * 0.86) / row.length;
    row.forEach((ink, i) => i % 2 && heap(g, x - w * 0.43 + each * (i + 0.5), y - w * 0.075, each * 1.3, w * 0.2, ink, i + 2));
    row.forEach((ink, i) => i % 2 || heap(g, x - w * 0.43 + each * (i + 0.5), y - w * 0.06, each * 1.3, w * 0.17, ink, i + 9));
    const G = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    for (const [share, ink] of [[0, brassDeep], [0.3, brassLit], [0.6, brass], [1, brassDeep]] as const) G.addColorStop(share, ink);
    g.fillStyle = G;
    g.fill(new Path2D(`M${x - w / 2} ${y - w * 0.085} Q${x} ${y - w * 0.01} ${x + w / 2} ${y - w * 0.085} Q${x + w * 0.42} ${y} ${x + w * 0.24} ${y} H${x - w * 0.24} Q${x - w * 0.42} ${y} ${x - w / 2} ${y - w * 0.085} Z`));
    line(g, brassLit, 0.6, `M${x - w / 2} ${y - w * 0.085} Q${x} ${y - w * 0.01} ${x + w / 2} ${y - w * 0.085}`);
  };
  /** A small clay bowl, 14 wide with its foot at 0; heaped with colour when it has one. */
  const bowl = (g: Pen, ink: Powder | null, seed = 1) => {
    if (ink) heap(g, 0, -5.6, 12, 5.4, ink, seed);
    g.globalAlpha *= ink ? 1 : light ? 0.6 : 0.8;
    fill(g, clay, "M-7 -6 Q0 -4 7 -6 Q6.4 -1.4 3 0 H-3 Q-6.4 -1.4 -7 -6 Z");
    line(g, clayDeep, 0.6, "M-7 -6 Q0 -4 7 -6 M-5.6 -2.8 Q0 -1.2 5.6 -2.8");
    g.globalAlpha = 1;
  };
  /** A round clay pot, 26 wide and 24 high with its foot at 0, coloured water to its brim. */
  const pot = (g: Pen, ink: Powder, seed = 1) => {
    const G = g.createLinearGradient(-13, 0, 13, 0);
    G.addColorStop(0, tone(light ? 0.72 : 0.7, inks.clay));
    G.addColorStop(0.5, clay);
    G.addColorStop(1, clayDeep);
    g.fillStyle = G;
    g.fill(new Path2D("M-7 -20 C-7.6 -17.6 -13 -15.6 -13 -9.6 C-13 -3.4 -8 0 0 0 C8 0 13 -3.4 13 -9.6 C13 -15.6 7.6 -17.6 7 -20 Z"));
    fill(g, clayDeep, "M-8.6 -23 C-8.6 -21 8.6 -21 8.6 -23 L7.4 -19.6 C6 -18.6 -6 -18.6 -7.4 -19.6 Z");
    g.fillStyle = full[ink];
    g.beginPath();
    g.ellipse(0, -22.8, 8.6, 2, 0, 0, TAU);
    g.fill();
    line(g, clay, 0.9, "M-8.6 -22.8 C-8.6 -20.2 8.6 -20.2 8.6 -22.8");
    let dots = "";
    for (let i = -4; i <= 4; i++) dots += `M${i * 2.5} ${-11.4 + Math.abs(i) * 0.12} v.1 `;
    line(g, tone(light ? 0.06 : 0.86, light ? inks.clay : [240, 220, 200]), 1, dots);
    line(g, tone(light ? 0.06 : 0.7, light ? inks.clay : [240, 220, 200]), 0.5, "M-12.4 -13.4 Q0 -11.4 12.4 -13.4 M-12.8 -8.6 Q0 -6.6 12.8 -8.6");
    // A splash down its side.
    const q = seeded(seed);
    g.fillStyle = full[ink];
    for (let i = 0; i < 3; i++) {
      const x = -6 + i * 5 + q() * 2;
      g.beginPath();
      g.roundRect(x, -20.6, 1.5, 4 + q() * 6, 0.7);
      g.fill();
    }
  };
  /** A brass syringe for coloured water, 60 long, lying with its nozzle at the left. */
  const syringe = (g: Pen) => {
    const G = g.createLinearGradient(0, -4, 0, 4);
    for (const [share, ink] of [[0, brass], [0.3, brassLit], [0.7, brass], [1, brassDeep]] as const) G.addColorStop(share, ink);
    g.fillStyle = G;
    g.fill(new Path2D("M-30 -.8 L-20 -1.3 L-17 -3.4 H16 V3.4 H-17 L-20 1.3 L-30 .8 Z M16 -1 H27 V1 H16 Z M27 -3.4 H30 V3.4 H27 Z"));
    line(g, brassDeep, 0.6, "M-13 -3.4 V3.4 M-11 -3.4 V3.4 M9 -3.4 V3.4 M11 -3.4 V3.4 M14 -3.4 V3.4");
    line(g, brassLit, 0.5, "M-15 -1.7 H15");
  };
  /** A hand pressed on a wall in wet colour. */
  const hand = (g: Pen, ink: Powder, left = false) => {
    g.save();
    if (left) g.scale(-1, 1);
    g.fillStyle = full[ink];
    g.beginPath();
    g.roundRect(-4.7, -5, 9.6, 10.6, [3.4, 3.4, 4.8, 4.4]);
    g.fill();
    for (const [x, y, a, l] of [[-3.7, -6, -0.24, 4.4], [-1.3, -7.4, -0.07, 5.4], [1.3, -7.3, 0.08, 5.2], [3.8, -5.8, 0.28, 4.2], [6, -0.2, 0.98, 4]]) {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.beginPath();
      g.roundRect(-1.15, -l * 0.6, 2.3, l * 1.3, 1.15);
      g.fill();
      g.restore();
    }
    g.restore();
  };
  /** The print of a bare foot, 13 long, pointing up. */
  const foot = (g: Pen, ink: Powder, left: boolean) => {
    g.save();
    if (left) g.scale(-1, 1);
    g.fillStyle = full[ink];
    g.beginPath();
    g.ellipse(-0.2, 4.2, 1.9, 2.3, 0, 0, TAU);
    g.ellipse(0.3, -1.6, 2.6, 3, 0.1, 0, TAU);
    g.fill();
    g.fillRect(-0.2, 0, 1.9, 3.8);
    for (const [x, y, r] of [[-1.9, -5.6, 1.05], [-0.1, -6, 0.8], [1.4, -5.6, 0.7], [2.5, -4.8, 0.6], [3.3, -3.8, 0.5]]) {
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
    g.restore();
  };
  /** A ring of powder round x, y, from the top as far as `share`, one colour running into the next. */
  const ring = (g: Pen, x: number, y: number, R: number, share: number, thick: number, seed = 1) => {
    if (share <= 0) return;
    const q = seeded(seed);
    const n = Math.round(R * TAU * share * thick * 2.6);
    const hue = (u: number) => POWDERS[Math.floor((u * 5 + (q() - 0.5) * 0.45 + 5) % 5)];
    const steps = Math.max(2, Math.round(60 * share));
    g.lineCap = "butt";
    for (let i = 0; i < steps; i++) {
      const [a, b] = [(i / steps) * share, ((i + 1.3) / steps) * share];
      g.strokeStyle = full[POWDERS[Math.floor(a * 5) % 5]];
      g.globalAlpha = 0.72;
      g.lineWidth = thick * 0.72;
      g.beginPath();
      g.arc(x, y, R, a * TAU - Math.PI / 2, Math.min(share, b) * TAU - Math.PI / 2);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.lineCap = "round";
    for (let i = 0; i < n; i++) {
      const u = q() * share;
      const off = (q() + q() + q() - 1.5) * thick * 0.72;
      dust(g, q, x + Math.sin(u * TAU) * (R + off), y - Math.cos(u * TAU) * (R + off), hue(u));
    }
  };
  /** The outline of a cloud: rounded lobes set about x, y, `R` across, each nudged by the seed. */
  const lobes = (q: Rand, x: number, y: number, R: number, count: number, size: number) => {
    const path = new Path2D();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + q() * 0.7;
      const d = R * (0.36 + q() * 0.34);
      const r = R * size * (0.7 + q() * 0.6);
      const [X, Y] = [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.84];
      path.moveTo(X + r, Y);
      path.arc(X, Y, r, 0, TAU);
    }
    path.moveTo(x + R * 0.5, y);
    path.arc(x, y, R * 0.5, 0, TAU);
    return path;
  };
  const clear = (colour: string, alpha: number) => `rgba(${colour.slice(4, -1)},${alpha})`;
  /** Colour thrown at something already on `g`: it only lies where something is, thick where it hit and breaking up into grains round that. */
  const thrown = (g: Pen, x: number, y: number, R: number, ink: Powder, seed: number, strength = 1) => {
    const q = seeded(seed * 41 + 9);
    const lying = (path: Path2D, reach: number, middle: number, rim: number) => {
      const G = g.createRadialGradient(x, y, 0, x, y, reach);
      G.addColorStop(0, clear(full[ink], middle * strength));
      G.addColorStop(1, clear(full[ink], rim * strength));
      g.fillStyle = G;
      g.fill(path);
    };
    g.save();
    g.globalCompositeOperation = "source-atop";
    lying(lobes(q, x, y, R * 1.06, 19, 0.2), R * 1.05, 0.44, 0.1);
    lying(lobes(q, x, y + R * 0.05, R * 0.66, 15, 0.22), R * 0.72, 0.5, 0.16);
    for (let i = 0; i < R * 11; i++) {
      const a = q() * TAU;
      const d = q() ** 0.5 * R * 1.28;
      g.globalAlpha = (0.35 + q() * 0.6) * strength;
      dust(g, q, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.94, ink);
    }
    g.restore();
  };
  /**
   * A handful in the air: a cloud of rounded lobes `R` across at x, y, with a tail that thins to nothing where it left the
   * hand at `from`. `grown` runs from 0, just thrown, to 1, gone.
   */
  const plume = (g: Pen, from: readonly [number, number], x: number, y: number, R: number, ink: Powder, grown: number, seed: number) => {
    if (grown <= 0 || grown >= 1) return;
    const q = seeded(seed * 23 + 11);
    const out = 1 - (1 - grown) ** 3;
    const there = Math.min(1, grown * 9) * (1 - smooth((grown - 0.42) / 0.58));
    const [dx, dy] = [x - from[0], y - from[1]];
    const at = (u: number) => [from[0] + dx * u, from[1] + dy * u + Math.sin(u * Math.PI) * dy * 0.16] as const;
    const loose = new Path2D();
    const body = new Path2D();
    const lit = new Path2D();
    const under = new Path2D();
    const count = 8;
    for (let i = 1; i <= count; i++) {
      const u = (i / count) * out;
      const [X, Y] = at(u);
      const r = R * (0.12 + 0.5 * (i / count) ** 1.5) * (0.5 + out * 0.6);
      loose.addPath(lobes(q, X, Y, r * 1.22, 15, 0.2));
      body.addPath(lobes(q, X, Y, r, 11, 0.3));
      if (i < 3) continue;
      lit.addPath(lobes(q, X - r * 0.12, Y - r * 0.26, r * 0.62, 9, 0.28));
      under.addPath(lobes(q, X + r * 0.2, Y + r * 0.34, r * 0.44, 7, 0.3));
    }
    const wash = (colour: string, alpha: number) => {
      const [X, Y] = at(out);
      const G = g.createLinearGradient(from[0], from[1], X, Y);
      G.addColorStop(0, clear(colour, 0));
      G.addColorStop(0.5, clear(colour, alpha * 0.6));
      G.addColorStop(1, clear(colour, alpha));
      return G;
    };
    g.save();
    g.globalAlpha *= there;
    for (const [path, colour, alpha] of [[loose, full[ink], 0.26], [body, full[ink], light ? 0.56 : 0.42], [under, deep[ink], 0.26], [lit, bright[ink], light ? 0.6 : 0.26]] as const) {
      g.fillStyle = wash(colour, alpha);
      g.fill(path);
    }
    for (let i = 0; i < R * 22; i++) {
      const u = q() ** 0.6;
      const [X, Y] = at(u * out);
      const r = R * (0.14 + 0.72 * u ** 1.4) * (0.5 + out * 0.6);
      const a = q() * TAU;
      const d = (0.5 + (q() + q()) * 0.44) * r;
      dust(g, q, X + Math.cos(a) * d, Y + Math.sin(a) * d * 0.9 + grown * 6, ink);
    }
    g.restore();
  };
  return { full, bright, deep, hues, drift, puff, heap, plate, bowl, pot, syringe, hand, foot, ring, thrown, plume, brass, brassLit, brassDeep };
}
