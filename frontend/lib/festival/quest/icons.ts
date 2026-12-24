import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../look";
import { EVENING_LAMP } from "../twilight";
import { questInks } from "./inks";

/** What a map-maker draws on a map. Each stands with its foot at 0, 0, first as a thin outline and in colour once `inked`. */
export type Icon = (g: Pen, inked: boolean) => void;
type P = readonly [number, number];

export function icons(look: Look) {
  const { light, tone, isLit } = look;
  const ink = questInks(look);
  const line = tone(light ? 0.78 : 0.72, ink.line);
  const pencil = tone(light ? 0.4 : 0.5, ink.line);
  /** Paper with nothing on it yet. */
  const blank = tone(light ? 0.18 : 0.24, ink.paper);
  const lit = `rgba(${ink.lamp},${light ? 0 : 0.95})`;
  /** A window nobody has lit a candle behind, and one where somebody has. */
  const pane = (isOn: boolean) => (light ? (isOn ? "#ffc24a" : line) : isOn ? lit : tone(0.1, ink.line));
  const shine = (g: Pen, x: number, y: number, R: number, alpha: number) => glow(g, x, y, R, light ? EVENING_LAMP : ink.lamp, alpha);
  const wash = (colour: Rgb, amount = 0.72) => tone(light ? amount : amount * 0.86, colour);

  /** A shape: filled first, so what stands in front covers what is behind, and then its line. */
  const shape = (g: Pen, points: readonly P[], inked: boolean, colour: Rgb | null, amount?: number, width = 0.8) => {
    g.beginPath();
    points.forEach(([x, y]) => g.lineTo(x, y));
    g.closePath();
    paint(g, inked, colour, amount, width);
  };
  const paint = (g: Pen, inked: boolean, colour: Rgb | null, amount?: number, width = 0.8) => {
    g.fillStyle = inked && colour ? wash(colour, amount) : blank;
    g.fill();
    g.strokeStyle = inked ? line : pencil;
    g.lineWidth = inked ? width : width * 0.8;
    g.stroke();
  };
  const stroke = (g: Pen, points: readonly P[], inked: boolean, width = 0.6, colour?: string | CanvasGradient) => {
    g.strokeStyle = colour ?? (inked ? line : pencil);
    g.lineWidth = inked ? width : width * 0.8;
    g.beginPath();
    points.forEach(([x, y]) => g.lineTo(x, y));
    g.stroke();
  };
  /** The side away from the light, on something that has a colour. */
  const shade = (g: Pen, points: readonly P[], inked: boolean) => {
    if (!inked) return;
    g.fillStyle = light ? "rgba(60,40,24,.16)" : "rgba(0,0,0,.26)";
    g.beginPath();
    points.forEach(([x, y]) => g.lineTo(x, y));
    g.fill();
  };
  const windowAt = (g: Pen, x: number, y: number, inked: boolean, w = 1.5, h = 2.4) => {
    const isOn = isLit(x * 3.7 + y * 1.3);
    if (inked && isOn) shine(g, x + w / 2, y + h / 2, 7, light ? 0.6 : 0.34);
    g.fillStyle = inked ? pane(isOn) : pencil;
    g.beginPath();
    g.roundRect(x, y, w, h, [w / 2, w / 2, 0, 0]);
    g.fill();
  };
  const pennant = (g: Pen, x: number, y: number, h: number, inked: boolean, colour: Rgb = ink.trail, wave = 0) => {
    stroke(g, [[x, y], [x, y - h]], inked, 0.7);
    g.beginPath();
    g.moveTo(x, y - h);
    g.quadraticCurveTo(x + 3, y - h - 0.8 + wave, x + 6.4, y - h + 1.8 + wave);
    g.quadraticCurveTo(x + 3, y - h + 2.4 + wave * 0.5, x, y - h + 3.8);
    g.closePath();
    paint(g, inked, colour, 0.86, 0.5);
  };

  const house = (g: Pen, x: number, y: number, w: number, h: number, inked: boolean, roof: Rgb = ink.roof) => {
    const rise = w * 0.46;
    shape(g, [[x - w / 2, y], [x - w / 2, y - h], [x, y - h - rise], [x + w / 2, y - h], [x + w / 2, y]], inked, [244, 232, 208], light ? 0.7 : 0.4);
    // The long side runs back to the right.
    const back = w * 0.9;
    shape(g, [[x + w / 2, y], [x + w / 2, y - h], [x + w / 2 + back, y - h - 1.4], [x + w / 2 + back, y - 1.4]], inked, [224, 206, 178], light ? 0.7 : 0.34);
    shape(g, [[x - 0.4, y - h - rise - 0.6], [x + w / 2 + 1, y - h + 0.8], [x + w / 2 + back + 1, y - h - 0.6], [x + back, y - h - rise - 2]], inked, roof, 0.82);
    if (inked) for (let i = 1; i < 4; i++) stroke(g, [[x + (back * i) / 4, y - h - rise - 0.6 - (1.4 * i) / 4], [x + w / 2 + 1 + (back * i) / 4, y - h + 0.8 - (1.4 * i) / 4]], true, 0.3);
    stroke(g, [[x - w / 2 - 1, y - h + 0.9], [x - 0.4, y - h - rise - 0.6]], inked, 0.9);
    windowAt(g, x - 0.8, y - h - 0.4, inked);
    windowAt(g, x + w / 2 + back * 0.4, y - h + 1, inked, 1.6, 2);
  };

  const roundTree = (g: Pen, x: number, y: number, r: number, inked: boolean, seed: number) => {
    const q = seeded(seed);
    stroke(g, [[x, y], [x, y - r]], inked, 1);
    g.beginPath();
    const n = 7;
    const cy = y - r * 1.55;
    const at = (i: number) => {
      const a = (i / n) * TAU - 1.7;
      return [x + Math.cos(a) * r, cy + Math.sin(a) * r * 0.92] as const;
    };
    g.moveTo(...at(0));
    for (let i = 1; i <= n; i++) {
      const [ax, ay] = at(i - 0.5);
      const out = 1.34 + q() * 0.16;
      g.quadraticCurveTo(x + (ax - x) * out, cy + (ay - cy) * out, ...at(i));
    }
    paint(g, inked, ink.leaf, 0.7 + q() * 0.16, 0.6);
    if (!inked) return;
    g.strokeStyle = line;
    g.globalAlpha = 0.5;
    g.lineWidth = 0.4;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.arc(x + r * 0.25 - q() * r * 0.5, cy + r * (0.1 + i * 0.2), r * 0.34, 0.2, 1.9);
      g.stroke();
    }
    g.globalAlpha = 1;
  };
  const pineTree = (g: Pen, x: number, y: number, h: number, inked: boolean, k = 0.74) => {
    const w = h * 0.24;
    stroke(g, [[x, y], [x, y - h * 0.2]], inked, 0.9);
    g.beginPath();
    g.moveTo(x, y - h);
    for (const [out, down] of [[0.5, 0.66], [0.24, 0.64], [0.8, 0.4], [0.4, 0.38], [1.06, 0.12]]) g.lineTo(x + w * out, y - h * down);
    g.quadraticCurveTo(x, y - h * 0.04, x - w * 1.06, y - h * 0.12);
    for (const [out, down] of [[0.4, 0.38], [0.8, 0.4], [0.24, 0.64], [0.5, 0.66]]) g.lineTo(x - w * out, y - h * down);
    g.closePath();
    paint(g, inked, ink.pine, k, 0.55);
    if (inked) stroke(g, [[x + w * 0.2, y - h * 0.72], [x + w * 0.34, y - h * 0.46], [x + w * 0.5, y - h * 0.18]], true, 0.35);
  };

  /** A peak with its shaded side hatched and snow at the top. */
  const mountain = (g: Pen, x: number, y: number, w: number, h: number, inked: boolean, seed: number) => {
    const q = seeded(seed);
    const lean = (q() - 0.5) * w * 0.16;
    const top: P = [x + lean, y - h];
    const side = (s: -1 | 1): P[] =>
      Array.from({ length: 7 }, (_, i) => {
        const u = i / 6;
        const bend = Math.sin(u * Math.PI) * w * 0.05;
        return [top[0] + (x + (s * w) / 2 - top[0]) * u - s * bend + (i && i < 6 ? (q() - 0.5) * 2.2 : 0), top[1] + h * u + (i && i < 6 ? (q() - 0.5) * 1.4 : 0)];
      });
    const left = side(-1);
    const right = side(1);
    // The ridge that divides light from shade comes down the front.
    const ridge = Array.from({ length: 6 }, (_, i): P => [top[0] + ((i % 2 ? 1 : -0.6) * w * 0.05 + i * w * 0.012) * (i ? 1 : 0), top[1] + (h * i * 0.92) / 5]);
    shape(g, [...left].reverse().concat(right.slice(1)), inked, ink.rock, 0.5, 0);
    shade(g, [...ridge, ...[...right].reverse()], inked);
    const cap = (points: readonly P[], u: number): P => {
      const i = u * (points.length - 1);
      const [a, b] = [points[Math.floor(i)], points[Math.min(points.length - 1, Math.ceil(i))]];
      return [a[0] + (b[0] - a[0]) * (i % 1), a[1] + (b[1] - a[1]) * (i % 1)];
    };
    if (inked) {
      const [l, r] = [cap(left, 0.34), cap(right, 0.3)];
      g.fillStyle = light ? "#fff" : tone(0.86, [226, 232, 240]);
      g.beginPath();
      for (const p of [top, cap(left, 0.17), l, [l[0] + (r[0] - l[0]) * 0.22, l[1] - h * 0.07], [l[0] + (r[0] - l[0]) * 0.4, l[1] + h * 0.07], [l[0] + (r[0] - l[0]) * 0.58, l[1] - h * 0.06], [l[0] + (r[0] - l[0]) * 0.78, l[1] + h * 0.05], r, cap(right, 0.17)] as P[]) g.lineTo(...p);
      g.fill();
    }
    // Hatching runs down the shaded side.
    g.save();
    g.beginPath();
    [...ridge, ...[...right].reverse()].forEach((p) => g.lineTo(...p));
    g.clip();
    g.strokeStyle = inked ? line : pencil;
    g.globalAlpha = inked ? 0.6 : 0.7;
    g.lineWidth = 0.42;
    for (let i = 0; i < Math.round(w / 3.4); i++) {
      const u = (i + 0.5) / Math.round(w / 3.4);
      const x0 = top[0] + (w / 2) * u * 1.02;
      const y0 = top[1] + h * u * 0.96;
      const l = h * (0.16 + q() * 0.16);
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(x0 - l * 0.22, y0 + l * 0.5, x0 - l * 0.28, y0 + l);
      g.stroke();
    }
    g.restore();
    stroke(g, left, inked, 0.9);
    stroke(g, right, inked, 1.1);
    stroke(g, ridge, inked, 0.5);
  };
  const hill = (g: Pen, x: number, y: number, w: number, h: number, inked: boolean) => {
    g.beginPath();
    g.moveTo(x - w / 2, y);
    g.bezierCurveTo(x - w * 0.28, y - h * 1.3, x + w * 0.2, y - h * 1.34, x + w / 2, y);
    g.fillStyle = inked ? wash(ink.leaf, 0.3) : blank;
    g.fill();
    g.strokeStyle = inked ? line : pencil;
    g.lineWidth = inked ? 0.7 : 0.55;
    g.stroke();
    for (let i = 0; i < 4; i++) stroke(g, [[x + w * (0.16 + i * 0.075), y - h * (0.78 - i * 0.2)], [x + w * (0.13 + i * 0.08), y - h * (0.5 - i * 0.16)]], inked, 0.4);
  };

  /** A round tower with a pointed roof. */
  const tower = (g: Pen, x: number, y: number, w: number, h: number, inked: boolean, roof: Rgb | null, flag = 0) => {
    const e = w * 0.16;
    g.beginPath();
    g.moveTo(x - w / 2, y);
    g.lineTo(x - w / 2, y - h);
    g.lineTo(x + w / 2, y - h);
    g.lineTo(x + w / 2, y);
    g.quadraticCurveTo(x, y + e, x - w / 2, y);
    paint(g, inked, ink.stone, 0.62);
    shade(g, [[x + w * 0.12, y + e * 0.4], [x + w * 0.12, y - h], [x + w / 2, y - h], [x + w / 2, y]], inked);
    if (inked)
      for (let i = 0; i < h / 5; i++) {
        const k = i % 2 ? -0.3 : 0.02;
        stroke(g, [[x + w * k, y - 3 - i * 4.6], [x + w * (k + 0.24), y - 2.9 - i * 4.6]], true, 0.3);
      }
    if (roof) {
      shape(g, [[x - w * 0.68, y - h + 0.6], [x, y - h - w * 1.35], [x + w * 0.68, y - h + 0.6]], inked, roof, 0.84);
      shade(g, [[x + w * 0.14, y - h + 0.6], [x, y - h - w * 1.35], [x + w * 0.68, y - h + 0.6]], inked);
      if (flag) pennant(g, x, y - h - w * 1.3, flag, inked);
      return;
    }
    const n = 4;
    const step = (w + 2.4) / (n * 2 - 1);
    g.beginPath();
    g.moveTo(x - w / 2 - 1.2, y - h + 1);
    for (let i = 0; i < n * 2 - 1; i++) {
      const top = i % 2 ? y - h - 1.4 : y - h - 3.6;
      g.lineTo(x - w / 2 - 1.2 + step * i, top);
      g.lineTo(x - w / 2 - 1.2 + step * (i + 1), top);
    }
    g.lineTo(x + w / 2 + 1.2, y - h + 1);
    g.closePath();
    paint(g, inked, ink.stone, 0.66, 0.6);
    if (flag) pennant(g, x, y - h - 3, flag, inked);
  };
  /** A battlemented wall between two towers. */
  const wall = (g: Pen, x0: number, x1: number, y: number, h: number, inked: boolean) => {
    const step = 2.2;
    const n = Math.round((x1 - x0) / step);
    g.beginPath();
    g.moveTo(x0, y);
    for (let i = 0; i < n; i++) {
      const top = y - h - (i % 2 ? 0 : 1.9);
      g.lineTo(x0 + ((x1 - x0) * i) / n, top);
      g.lineTo(x0 + ((x1 - x0) * (i + 1)) / n, top);
    }
    g.lineTo(x1, y);
    g.closePath();
    paint(g, inked, ink.stone, 0.56, 0.7);
    if (!inked) return;
    const q = seeded(Math.round(x0 * 7 + h));
    for (let i = 0; i < (x1 - x0) / 3; i++) {
      const x = x0 + 1 + q() * (x1 - x0 - 4);
      const at = y - 1.6 - q() * (h - 3);
      stroke(g, [[x, at], [x + 2.2, at]], true, 0.3);
    }
  };

  // ── The stops on the way, in the order a reader comes to them ──
  const village: Icon = (g, inked) => {
    house(g, -13, -5, 8, 5.6, inked, ink.slate);
    house(g, 4, -7, 7.6, 5.4, inked);
    house(g, -4, 1, 9, 6, inked);
    roundTree(g, 17, 1, 3.4, inked, 4);
  };
  const windmill: Icon = (g, inked) => {
    hill(g, 0, 2.6, 36, 7, inked);
    shape(g, [[-5, -2], [-3.2, -17], [3.2, -17], [5, -2]], inked, [240, 226, 200], light ? 0.7 : 0.44);
    shade(g, [[1, -2], [0.8, -17], [3.2, -17], [5, -2]], inked);
    g.beginPath();
    g.moveTo(-4, -16.6);
    g.quadraticCurveTo(0, -24, 4, -16.6);
    g.closePath();
    paint(g, inked, ink.roof, 0.84);
    windowAt(g, -1, -11, inked, 2, 2.8);
    g.fillStyle = inked ? line : pencil;
    g.beginPath();
    g.roundRect(-1.5, -5.4, 3, 4, [1.5, 1.5, 0, 0]);
    g.fill();
  };
  /** The mill's sails, by how far they have turned. */
  const sails = (g: Pen, turn: number, inked: boolean) => {
    g.save();
    g.translate(0, -17.6);
    for (let i = 0; i < 4; i++) {
      g.save();
      g.rotate(turn + (i * Math.PI) / 2);
      stroke(g, [[0, 0], [0, -13.4]], inked, 0.8);
      g.beginPath();
      g.rect(0.2, -13, 3, 9.6);
      g.fillStyle = inked ? (light ? "rgba(255,253,246,.92)" : tone(0.6, [240, 230, 210])) : blank;
      g.fill();
      g.strokeStyle = inked ? line : pencil;
      g.lineWidth = 0.45;
      g.stroke();
      for (let k = 1; k < 4; k++) stroke(g, [[0.2, -3.4 - k * 2.4], [3.2, -3.4 - k * 2.4]], inked, 0.35);
      g.restore();
    }
    g.fillStyle = inked ? line : pencil;
    g.beginPath();
    g.arc(0, 0, 1.2, 0, TAU);
    g.fill();
    g.restore();
  };
  const bridge: Icon = (g, inked) => {
    g.beginPath();
    g.moveTo(-15, 2);
    g.quadraticCurveTo(0, -10.6, 15, 2);
    g.lineTo(15, 6);
    g.lineTo(9, 6);
    g.quadraticCurveTo(0, -5, -9, 6);
    g.lineTo(-15, 6);
    g.closePath();
    paint(g, inked, ink.stone, 0.66);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.16 + i * 0.114);
      stroke(g, [[-Math.cos(a) * 8.4, 5 - Math.sin(a) * 5], [-Math.cos(a) * 11, 4.4 - Math.sin(a) * 8]], inked, 0.4);
    }
    g.beginPath();
    g.moveTo(-15, -0.4);
    g.quadraticCurveTo(0, -13, 15, -0.4);
    g.strokeStyle = inked ? line : pencil;
    g.lineWidth = inked ? 1.1 : 0.8;
    g.stroke();
  };
  const grove: Icon = (g, inked) => {
    for (const [x, y, r, s] of [[-13, -7, 4.6, 1], [-3, -9.4, 5, 2], [8, -8, 4.7, 3], [15, -4, 4, 6], [-18, -1, 4, 7], [-8, 0, 5, 4], [3, 0.4, 5.2, 5], [12, 2.4, 4.2, 8]]) roundTree(g, x, y, r, inked, s);
  };
  const stones: Icon = (g, inked) => {
    const slab = (x: number, y: number, w: number, h: number, lean = 0) => {
      shape(g, [[x - w / 2, y], [x - w / 2 + lean, y - h], [x + w * 0.3 + lean, y - h - 0.9], [x + w / 2 + lean, y - h + 0.7], [x + w / 2, y]], inked, ink.rock, 0.6);
      shade(g, [[x + w * 0.1, y], [x + w * 0.1 + lean, y - h], [x + w / 2 + lean, y - h + 0.7], [x + w / 2, y]], inked);
    };
    slab(-6, -5, 3, 8);
    slab(5, -5.4, 3, 8);
    shape(g, [[-8.4, -13], [-8, -15.6], [7.6, -16], [7.4, -13.4]], inked, ink.rock, 0.66);
    slab(-12.6, -1, 3.2, 8.6, -0.8);
    slab(12, -1.4, 3.2, 7.8, 0.6);
    slab(-5.4, 2.6, 3.4, 7);
    slab(5.6, 3, 3.2, 4.4);
    for (const x of [-15, -9, 0, 9, 15]) stroke(g, [[x, 3.4], [x - 0.8, 1.6], [x, 3.4], [x + 1, 1.8]], inked, 0.4);
  };
  const inn: Icon = (g, inked) => {
    house(g, -3, 0, 12, 7.6, inked, ink.wood);
    stroke(g, [[-11.6, 0], [-11.6, -9.6], [-7.4, -9.6]], inked, 0.9);
    shape(g, [[-10.6, -9], [-7.6, -9], [-7.6, -5.8], [-10.6, -5.8]], inked, ink.gold, 0.86, 0.5);
    roundTree(g, 18.6, 1, 4, inked, 14);
  };
  const lake: Icon = (g, inked) => {
    g.beginPath();
    g.moveTo(-19, -3);
    g.bezierCurveTo(-18, -9.4, -4, -8.4, 2, -9.6);
    g.bezierCurveTo(12, -11, 22, -6.4, 19, -2.6);
    g.bezierCurveTo(16, 2.6, 4, 0.6, -2, 2.6);
    g.bezierCurveTo(-10, 4.4, -20, 2.6, -19, -3);
    paint(g, inked, ink.sea, 0.5, 0.7);
    for (const [x, y, l] of [[-11, -3.4, 6], [-2, -5.6, 5], [7, -3, 6], [-5, -0.4, 4], [11, -6.4, 4]]) stroke(g, [[x, y], [x + l / 2, y - 0.7], [x + l, y]], inked, 0.4);
    pineTree(g, 21.6, 0, 10, inked);
    pineTree(g, -22, -1.6, 9, inked);
    if (!inked) return;
    // A swan.
    g.fillStyle = light ? "#fff" : tone(0.9, [240, 240, 236]);
    g.strokeStyle = line;
    g.lineWidth = 0.4;
    g.beginPath();
    g.moveTo(-1.4, -2.6);
    g.quadraticCurveTo(2, -5.2, 5, -3.2);
    g.quadraticCurveTo(3.6, -1.2, 0, -1.4);
    g.closePath();
    g.fill();
    g.stroke();
    g.lineWidth = 0.9;
    g.strokeStyle = g.fillStyle;
    g.beginPath();
    g.moveTo(-0.8, -2.6);
    g.quadraticCurveTo(-3, -4.8, -1.4, -6.6);
    g.stroke();
  };
  const watchtower: Icon = (g, inked) => {
    hill(g, 0, 3, 32, 6, inked);
    tower(g, 0, -2, 8.6, 17, inked, null, 9);
    windowAt(g, -0.9, -14, inked, 1.8, 3);
    windowAt(g, -0.9, -8, inked, 1.8, 3);
  };
  const ruins: Icon = (g, inked) => {
    const column = (x: number, h: number) => {
      shape(g, [[x - 1.7, 0], [x - 1.4, -h], [x + 1.4, -h - (h < 10 ? 1.4 : 0)], [x + 1.7, 0]], inked, ink.stone, 0.7, 0.6);
      stroke(g, [[x - 0.3, -1], [x - 0.3, -h + 1]], inked, 0.3);
      stroke(g, [[x - 2.6, 0], [x + 2.6, 0]], inked, 1.1);
    };
    column(-11, 13);
    column(-4.6, 13);
    column(2, 7);
    column(8.4, 13);
    column(14.6, 4.4);
    shape(g, [[-13.6, -13], [-13.6, -15.4], [-2, -15.4], [-2.6, -13]], inked, ink.stone, 0.72, 0.6);
    shape(g, [[-13, -15.4], [-8, -18.6], [-3.6, -16.4], [-3, -15.4]], inked, ink.stone, 0.62, 0.6);
    if (inked) {
      g.strokeStyle = wash(ink.leaf, 0.9);
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(7.2, -13);
      g.quadraticCurveTo(10.4, -9, 7.6, -5);
      g.stroke();
    }
  };
  const mine: Icon = (g, inked) => {
    mountain(g, 0, 3, 42, 26, inked, 31);
    g.beginPath();
    g.moveTo(-9, 3);
    g.lineTo(-9, -3.4);
    g.quadraticCurveTo(-5.4, -7.4, -1.8, -3.4);
    g.lineTo(-1.8, 3);
    g.closePath();
    g.fillStyle = inked ? (light ? tone(0.82, ink.line) : tone(0.06, ink.line)) : pencil;
    g.fill();
    if (inked && isLit(9)) shine(g, -5.4, 0, 9, light ? 0.75 : 0.5);
    stroke(g, [[-9.8, 3], [-9.8, -4.4], [-1, -4.4], [-1, 3]], inked, 1.2, inked ? wash(ink.wood, 1) : pencil);
  };
  const pass: Icon = (g, inked) => {
    mountain(g, -14, 0, 38, 34, inked, 5);
    mountain(g, 14, 2, 40, 28, inked, 9);
  };
  /** The peak the dragon sleeps on; the dragon itself breathes, so it is drawn apart. */
  const dragonPeak: Icon = (g, inked) => {
    mountain(g, 24, -2, 34, 27, inked, 44);
    mountain(g, 0, 3, 54, 40, inked, 21);
  };
  const pines: Icon = (g, inked) => {
    for (const [x, y, h, k] of [[-14, -6, 14, 0.62], [-5, -8, 16, 0.7], [4, -7, 14, 0.62], [13, -5, 15, 0.7], [-18, 0, 13, 0.74], [-9.4, 1, 15, 0.8], [0, 1.6, 17, 0.78], [9, 1, 14, 0.74], [17, 2, 13, 0.8]]) pineTree(g, x, y, h, inked, k);
  };
  /** A crooked tower with a star over it. */
  const wizard: Icon = (g, inked) => {
    hill(g, 0, 3.4, 36, 6, inked);
    shape(g, [[-4.6, -1.6], [-3.4, -14], [-4.8, -25], [4, -26], [4, -14], [5, -1.6]], inked, ink.stone, 0.62);
    shade(g, [[1.4, -1.6], [1, -14], [0.8, -25.6], [4, -26], [4, -14], [5, -1.6]], inked);
    shape(g, [[-7, -24], [-1.8, -35], [2.6, -43], [3.4, -35.4], [6.6, -25.4]], inked, ink.slate, 0.86);
    shade(g, [[1.4, -24.8], [2.4, -36], [2.6, -43], [3.4, -35.4], [6.6, -25.4]], inked);
    shape(g, [[4, -13], [9.6, -13.6], [9.4, -19.6], [4, -19.4]], inked, ink.stone, 0.68, 0.7);
    shape(g, [[3.6, -19.2], [6.8, -24], [10.6, -19.6]], inked, ink.slate, 0.86, 0.7);
    windowAt(g, -1.4, -21, inked, 2.2, 3.6);
    windowAt(g, -0.8, -10, inked, 2, 3.2);
    windowAt(g, 6, -17.6, inked, 1.6, 2.4);
  };
  const camp: Icon = (g, inked) => {
    const tent = (x: number, y: number, s: number, colour: Rgb) => {
      shape(g, [[x - 7 * s, y], [x - 0.4 * s, y - 9.6 * s], [x + 5 * s, y]], inked, colour, 0.74);
      shape(g, [[x + 5 * s, y], [x - 0.4 * s, y - 9.6 * s], [x + 7 * s, y - 10.4 * s], [x + 12 * s, y - 1.4 * s]], inked, colour, 0.6);
      shape(g, [[x - 2.4 * s, y], [x - 0.6 * s, y - 6 * s], [x + 1.2 * s, y]], inked, inked && isLit(x) ? ink.lamp : ink.line, 0.8, 0.5);
    };
    tent(-10, -4, 0.8, ink.gold);
    tent(7, -1, 1, ink.roof);
    stroke(g, [[-4.6, 4], [0.4, 1.8]], inked, 1);
    stroke(g, [[-4, 1.8], [0.8, 4]], inked, 1);
    if (!inked) return;
    if (isLit(13)) shine(g, -2, 0, 13, light ? 0.6 : 0.4);
    g.fillStyle = `rgb(${light ? ink.gold : ink.lamp})`;
    g.beginPath();
    g.moveTo(-3.8, 2);
    g.quadraticCurveTo(-4.4, -1.4, -1.8, -4);
    g.quadraticCurveTo(-1.6, -1.6, 0.2, 0);
    g.quadraticCurveTo(0.6, 1.4, -0.4, 2);
    g.fill();
  };
  const castle: Icon = (g, inked) => {
    // The rock it stands on.
    g.beginPath();
    g.moveTo(-34, 7);
    g.bezierCurveTo(-30, -2, -24, 0, -20, -5);
    g.lineTo(22, -5);
    g.bezierCurveTo(27, -1, 32, -1, 36, 7);
    paint(g, inked, ink.rock, 0.42, 0.7);
    for (const [x, y, l] of [[-25, 1, 5], [-18, 0, 5], [-9, 1, 4], [10, 0.6, 5], [19, 0, 5], [26, 2, 4]]) stroke(g, [[x, y], [x + 0.8, y + l * 0.5], [x - 0.4, y + l]], inked, 0.4);
    tower(g, -7, -16, 7, 17, inked, ink.slate, 6);
    tower(g, 7.6, -16, 8.4, 24, inked, ink.slate, 8);
    wall(g, -12, 14, -13, 10, inked);
    windowAt(g, -8, -29, inked, 1.8, 3);
    windowAt(g, 6.6, -35, inked, 1.9, 3.2);
    windowAt(g, 6.6, -28.6, inked, 1.9, 3.2);
    windowAt(g, -2.4, -19.6, inked, 1.8, 3);
    windowAt(g, 2.4, -19.6, inked, 1.8, 3);
    wall(g, -20, 22, -5, 11, inked);
    tower(g, -20, -4.4, 7.6, 17, inked, ink.roof);
    tower(g, 22, -4.4, 7.6, 17, inked, ink.roof);
    windowAt(g, -20.9, -17, inked, 1.8, 3);
    windowAt(g, 21.1, -17, inked, 1.8, 3);
    g.beginPath();
    g.moveTo(-3.6, -5);
    g.lineTo(-3.6, -9.6);
    g.arc(0.6, -9.6, 4.2, Math.PI, TAU);
    g.lineTo(4.8, -5);
    g.closePath();
    g.fillStyle = inked ? (light && !isLit(15) ? wash(ink.wood, 1) : pane(isLit(15))) : pencil;
    g.fill();
    g.strokeStyle = inked ? line : pencil;
    g.lineWidth = 0.6;
    g.stroke();
    if (inked) for (const x of [-1.2, 0.6, 2.4]) stroke(g, [[x, -5], [x, -13]], true, 0.4);
  };

  /** A small green dragon curled up asleep, no larger than a tree. `breath` goes from 0 to 1. */
  const dragon = (g: Pen, breath: number, inked: boolean) => {
    const rise = breath * 0.8;
    // The tail goes round in front.
    g.lineCap = "round";
    const body = inked ? wash(ink.scale, 0.86) : blank;
    g.beginPath();
    g.moveTo(-10, -1);
    g.bezierCurveTo(-11, -9 - rise, -2, -12 - rise * 1.6, 4, -9.6 - rise);
    g.bezierCurveTo(10, -8, 11.4, -3, 8, -0.4);
    g.quadraticCurveTo(-2, 1.6, -10, -1);
    g.fillStyle = body;
    g.fill();
    g.strokeStyle = inked ? line : pencil;
    g.lineWidth = 0.7;
    g.stroke();
    // Spines along its back.
    for (let i = 0; i < 6; i++) {
      const u = i / 5;
      const x = -8.4 + u * 15;
      const y = -6.4 - Math.sin(0.35 + u * 2.3) * 4.4 - rise * (1 + Math.sin(u * 3));
      shape(g, [[x - 1.1, y + 1.4], [x + 0.3, y - 1.4], [x + 1.4, y + 1.5]], inked, ink.gold, 0.86, 0.4);
    }
    // A folded wing.
    g.beginPath();
    g.moveTo(1, -8 - rise);
    g.quadraticCurveTo(-7, -10 - rise, -7.4, -3.4);
    g.quadraticCurveTo(-5, -5, -4, -3.2);
    g.quadraticCurveTo(-2, -5, -0.6, -3);
    g.quadraticCurveTo(1.4, -5, 1, -8 - rise);
    g.fillStyle = inked ? wash(ink.scale, 0.62) : blank;
    g.fill();
    g.stroke();
    // The head lies on the tail's end, eyes shut.
    g.beginPath();
    g.moveTo(5, -5.4);
    g.quadraticCurveTo(8, -7.6, 11, -5.4);
    g.quadraticCurveTo(15.4, -4.6, 15.8, -2.6);
    g.quadraticCurveTo(15.6, -0.8, 12, -0.6);
    g.quadraticCurveTo(7, -0.2, 5, -2);
    g.closePath();
    g.fillStyle = body;
    g.fill();
    g.stroke();
    stroke(g, [[7.6, -6.4], [6, -9]], inked, 0.8);
    stroke(g, [[9.2, -6.4], [8.4, -9.2]], inked, 0.8);
    g.beginPath();
    g.arc(10.6, -3.8, 1, 0.3, Math.PI - 0.3);
    g.stroke();
    g.fillStyle = inked ? line : pencil;
    g.beginPath();
    g.arc(14.6, -3.2, 0.36, 0, TAU);
    g.fill();
  };

  const STOPS = [village, windmill, grove, bridge, stones, inn, lake, watchtower, ruins, mine, pass, dragonPeak, pines, camp, wizard, castle];
  return { ink, line, pencil, blank, lit, wash, shape, paint, stroke, shade, windowAt, pennant, house, roundTree, pineTree, mountain, hill, tower, wall, sails, dragon, STOPS };
}
export type Icons = ReturnType<typeof icons>;
