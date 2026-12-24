import { TAU, type Look, type Pen, type Rgb } from "../look";
import type { Signs } from "./signs";

/** The round it swims: its middle on the sheet, how far to each side, how far towards us and away, and how much lower what is near is than what is far. */
const ROUND = { x: 1012, y: 37, across: 69, deep: 49, tilt: 0.36 };
/** From its nose to where the veil of its tail begins, along its back. */
const LONG = 250;
const PIECES = 96;

type Flat = readonly [x: number, y: number];

/** The way round, measured along itself, so the eel keeps its length wherever it is. */
const WAY = (() => {
  const steps = 720;
  const until = [0];
  for (let i = 1; i <= steps; i++) {
    const a = ((i - 0.5) / steps) * TAU;
    until.push(until[i - 1] + Math.hypot(ROUND.across * Math.sin(a), ROUND.deep * Math.cos(a)) * (TAU / steps));
  }
  const long = until[steps];
  const angle = (far: number) => {
    const at = ((far % long) + long) % long;
    let [low, high] = [0, steps];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (until[middle] <= at) low = middle;
      else high = middle;
    }
    return ((low + (at - until[low]) / (until[high] - until[low])) / steps) * TAU;
  };
  return { long, angle };
})();

/** Half its thickness at `s`, from its nose (0) to the end of its body (1). */
const girth = (s: number) => 8.6 * Math.min(1, 0.1 + s / 0.085) ** 0.56 * (0.94 + 0.06 * Math.cos(Math.min(1, Math.max(0, (s - 0.05) / 0.1)) * TAU)) * (1 - 0.78 * s ** 1.5);
/** How high the fin along its back stands there: one ribbon from behind its head to its tail. */
const crest = (s: number) => (s < 0.13 ? 0 : 7.6 * Math.min(1, (s - 0.13) / 0.1) * (1 - 0.35 * s));

/**
 * A long eel made of light, pink at its head and blue at its tail, that swims slowly round in the light it is made of. Its bends run
 * from its head to its tail, its fins come after them, and where it crosses itself the nearer part is in front.
 */
export function eel({ light, tone }: Look, { ink }: Signs) {
  const [head, middle, end] = light ? ([[206, 74, 142], [134, 100, 200], [44, 146, 174]] as Rgb[]) : ([[208, 74, 142], [124, 98, 196], [48, 140, 162]] as Rgb[]);
  const line = light ? ink.cyan.map((v) => Math.round(v * 0.62)) : ink.cyan;
  const mix = (a: Rgb, b: Rgb, k: number) => a.map((v, i) => v + (b[i] - v) * k) as unknown as Rgb;
  /** Its colour at `s`; what is further off is weaker. */
  const colour = (s: number, near: number) => {
    const own = s < 0.45 ? mix(head, middle, s / 0.45) : mix(middle, end, (s - 0.45) / 0.55);
    const far = light ? mix(own, [226, 232, 242], 0.42 * (1 - near)) : mix(own, [14, 20, 34], 0.46 * (1 - near));
    return far.map(Math.round).join();
  };

  /** `u` is how much of its round it has swum; `beat` is time in strokes of its tail. */
  return (g: Pen, u: number, beat: number) => {
    const nose = WAY.long * u;
    const place = (s: number) => {
      const far = -s * LONG;
      const a = WAY.angle(nose + far);
      const [ahead, away] = [ROUND.across * Math.sin(a), ROUND.deep * Math.cos(a)];
      const speed = Math.hypot(ahead, away);
      const bend = Math.sin(far * 0.05 + beat * TAU) * (1.6 + 10 * s ** 0.8);
      const z = ROUND.deep * Math.sin(a) + (bend * ahead) / speed;
      const x = ROUND.x - ROUND.across * Math.cos(a) - (bend * away) / speed;
      return { x, y: ROUND.y + z * ROUND.tilt + Math.sin(far * 0.021 + beat * 0.5 * TAU) * 2.4, near: (z / ROUND.deep + 1) / 2, size: 1 + (z / ROUND.deep) * 0.15 };
    };
    const spine = Array.from({ length: PIECES + 1 }, (_, i) => ({ s: i / PIECES, ...place(i / PIECES) }));
    /** Square to the way it goes there on the page. */
    const across = spine.map((_, i): Flat => {
      const [a, b] = [spine[Math.max(0, i - 1)], spine[Math.min(PIECES, i + 1)]];
      const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      return [-(b.y - a.y) / long, (b.x - a.x) / long];
    });
    const side = (i: number, by: number): Flat => {
      const { x, y, s, size } = spine[i];
      const r = girth(s) * size * by;
      return [x + across[i][0] * r, y + across[i][1] * r];
    };
    const ripple = (i: number) => Math.sin(spine[i].s * 46 - beat * TAU * 2) * 1.1;
    const over = (i: number): Flat => {
      const { x, y, s, size } = spine[i];
      const lean = (spine[Math.min(PIECES, i + 1)].x - x) * 1.5;
      return [x + lean, y - (girth(s) + crest(s) + (crest(s) && ripple(i))) * size];
    };
    const shape = (points: readonly Flat[]) => {
      g.beginPath();
      for (const [x, y] of points) g.lineTo(x, y);
    };
    const edge = (near: number) => `rgba(${line},${0.42 + near * 0.58})`;

    const piece = (i: number) => {
      const j = i + 1;
      const { x, y, s, near } = spine[i];
      const own = colour(s, near);
      if (crest(s)) {
        // The ribbon along its back, thin as cloth.
        shape([[x, y], over(i), over(j), [spine[j].x, spine[j].y]]);
        g.fillStyle = `rgba(${own},.62)`;
        g.fill();
        g.lineWidth = 0.6;
        g.strokeStyle = edge(near);
        shape([over(i), over(j)]);
        g.stroke();
        if (i % 2) {
          g.lineWidth = 0.4;
          shape([[x, y], over(i)]);
          g.stroke();
        }
      }
      g.fillStyle = `rgb(${own})`;
      g.beginPath();
      g.arc(spine[j].x, spine[j].y, girth(spine[j].s) * spine[j].size * 0.98, 0, TAU);
      g.fill();
      shape([side(i, -1), side(j, -1), side(j, 1), side(i, 1)]);
      g.fill();
      // Its belly is paler, its scales catch the light.
      const under = across[i][1] > 0 ? 1 : -1;
      shape([side(i, under * 0.45), side(j, under * 0.45), side(j, under), side(i, under)]);
      g.fillStyle = `rgba(255,255,255,${light ? 0.26 : 0.13})`;
      g.fill();
      g.strokeStyle = edge(near);
      g.lineWidth = 0.95;
      for (const by of [-1, 1]) {
        shape([side(i, by), side(j, by)]);
        g.stroke();
      }
    };

    /** Scales in rows that follow its bends, over all of it that is `far` or not. */
    const scales = (far: boolean) => () => {
      g.lineWidth = 0.5;
      for (let i = Math.round(0.17 * PIECES); i < PIECES; i++) {
        const { s, size, near } = spine[i];
        if (near < 0.5 !== far) continue;
        g.strokeStyle = `rgba(${light ? "255,255,255" : ink.cyan},${(light ? 0.75 : 0.5) * (0.35 + near * 0.65)})`;
        const r = girth(s) * size * 0.27;
        const back = Math.atan2(across[i][0], -across[i][1]) + Math.PI;
        for (const k of i % 2 ? [-0.6, 0, 0.6] : [-0.3, 0.3]) {
          const [x, y] = side(i, k);
          g.beginPath();
          g.arc(x, y, r, back - 1.25, back + 1.25);
          g.stroke();
        }
      }
    };

    const face = () => {
      const { x, y, size, near } = spine[0];
      const way = spine[4].x < x ? 1 : -1;
      // How much of its side we see: little where it swims towards us or away.
      const seen = Math.min(1, Math.abs(x - spine[4].x) / 8);
      const back = (s: number, dx: number, up: number): Flat => {
        const at = spine[Math.round(s * PIECES)];
        return [at.x + dx * way * seen, at.y - up * at.size];
      };
      g.strokeStyle = edge(near);
      g.lineWidth = 0.95;
      shape([side(0, -1), [x + way * 1.6 * seen, y - 0.6 * size], side(0, 1)]);
      g.stroke();
      // A long mouth, its gill, and two feelers that trail.
      g.lineWidth = 0.75;
      g.beginPath();
      g.moveTo(...back(0, 1.4, -1.6));
      g.quadraticCurveTo(...back(0.02, 0, -2.6), ...back(0.05, 0, -1.4));
      g.moveTo(...back(0.095, 0, 5));
      g.quadraticCurveTo(...back(0.112, 0, 0), ...back(0.095, 0, -5));
      const trail = Math.sin(beat * TAU - 0.6) * 1.6;
      for (const long of [11, 7]) {
        const [fx, fy] = back(0, 0.6, 0.4 - (11 - long) * 0.4);
        g.moveTo(fx, fy);
        g.bezierCurveTo(fx + way * 4 * seen, fy + 3, fx + way * (4 - long * 0.4) * seen, fy + long * 0.7 + trail, fx - way * long * 0.5 * seen, fy + long + 1 + trail);
      }
      g.stroke();
      const [ex, ey] = back(0.05, 0, 2.3);
      g.fillStyle = light ? tone(0.9, ink.line) : "#0a1420";
      g.beginPath();
      g.ellipse(ex, ey, 1.75 * Math.max(0.5, seen), 1.75, 0, 0, TAU);
      g.fill();
      g.fillStyle = light ? "#fff" : `rgb(${ink.cyan})`;
      g.beginPath();
      g.arc(ex, ey, 0.85, 0, TAU);
      g.fill();
    };
    /** A small fin behind its gills, and the veil at its end: both come after the body. */
    const cloth = (points: readonly Flat[], s: number, near: number) => {
      const [a, b, c, d, e, f] = points;
      g.beginPath();
      g.moveTo(...a);
      g.bezierCurveTo(...b, ...c, ...d);
      g.bezierCurveTo(...e, ...f, ...a);
      g.fillStyle = `rgba(${colour(s, near)},.6)`;
      g.fill();
      g.strokeStyle = edge(near);
      g.lineWidth = 0.6;
      g.stroke();
    };
    const fin = () => {
      const { x, y, size, near } = spine[Math.round(0.135 * PIECES)];
      const later = spine[Math.round(0.19 * PIECES)];
      const [dx, flap] = [later.x - x, Math.sin(beat * TAU * 0.5 - 0.8) * 2.6];
      cloth([[x, y + 3 * size], [x + dx * 0.2, y + 9 * size], [x + dx * 0.8, y + (13 + flap) * size], [x + dx * 1.3, y + (14 + flap) * size], [x + dx * 1.2, y + 9 * size], [x + dx * 0.8, y + 4 * size]], 0.2, near);
    };
    const veil = () => {
      const { x, y, size, near } = spine[PIECES];
      const from = spine[PIECES - 3];
      const long = Math.hypot(x - from.x, y - from.y) || 1;
      const [ax, ay] = [(x - from.x) / long, (y - from.y) / long];
      const depth = Math.min(1, Math.abs(x - from.x) / 7) * 0.7 + 0.3;
      const flick = Math.sin(beat * TAU - 5.2) * 4;
      for (const up of [-1, 1]) {
        const to = (far: number, by: number): Flat => [x + ax * far * depth, y + ay * far * depth + by * size * (0.45 + 0.55 * depth)];
        cloth([[x, y], to(8, up * 5), to(14, up * 12 + flick), to(25, up * 12 + flick), to(19, up * 5.6 + flick), to(13, up * 1.4)], 1, near);
      }
    };

    const parts: [number, () => void][] = spine.slice(0, -1).map((at, i): [number, () => void] => [at.near, () => piece(i)]);
    const headNear = Math.max(...spine.slice(0, 14).map((at) => at.near));
    parts.push([headNear + 0.001, face], [headNear + 0.06, fin], [spine[PIECES].near - 0.02, veil]);
    // What is far is done, scales and all, before anything nearer begins.
    parts.push([0.4999, scales(true)], [1.2, scales(false)]);
    parts.sort(([a], [b]) => a - b);
    for (const [, draw] of parts) draw();
  };
}
