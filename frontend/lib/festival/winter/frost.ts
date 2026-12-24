import type { Part } from "../costume";
import { TAU, seeded, type Box, type Look, type Pen } from "../look";
import { winterInks } from "./inks";

/** Frost and snow crystals. */
export function crystals(look: Look) {
  const { light, tone } = look;
  const { ice: ICE, snow: SN, frostInk } = winterInks(look);

  /** A fern of ice: a stem with barbs at sixty degrees, each barb with its own. */
  const fern = (g: Pen, x: number, y: number, a: number, l: number, d = 2) => {
    const n = Math.max(3, Math.floor(l / 2.8));
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
    for (let i = 1; i < n; i++) {
      const u = i / n,
        X = x + Math.cos(a) * l * u,
        Y = y + Math.sin(a) * l * u,
        L = l * 0.42 * (1 - u) * (i % 2 ? 1 : 0.7) + 0.8;
      for (const s of [1, -1]) {
        const b = a + s * 1.05;
        if (d > 1 && L > 5) fern(g, X, Y, b, L, d - 1);
        else {
          g.beginPath();
          g.moveTo(X, Y);
          g.lineTo(X + Math.cos(b) * L, Y + Math.sin(b) * L);
          g.stroke();
        }
      }
    }
  };

  const edgeInk = tone(light ? 0.62 : 0.6, ICE);
  const shine = light ? "#ffffff" : tone(0.92, SN);
  /** Clear ice, from where it is oldest to where it froze last. */
  const clear = (g: Pen, from: number, to: number) => {
    const G = g.createLinearGradient(0, from, 0, to);
    G.addColorStop(0, light ? "rgba(188,216,240,.85)" : "rgba(150,186,222,.5)");
    G.addColorStop(1, light ? "rgba(224,239,251,.92)" : "rgba(206,228,248,.7)");
    return G;
  };
  const ripple = (X: number, seed: number) => 0.5 + 0.28 * Math.sin(X * 0.071 + seed) + 0.22 * Math.sin(X * 0.19 + seed * 2.3);
  /** A line that is at `at(X)` everywhere between two places. */
  const along = (from: number, to: number, step: number, at: (X: number) => number, path = new Path2D()) => {
    const n = Math.max(2, Math.ceil(Math.abs(to - from) / step));
    for (let i = 0; i <= n; i++) {
      const X = from + ((to - from) * i) / n;
      path.lineTo(X, at(X));
    }
    return path;
  };

  /** Where icicles hang between two places on an edge, the longest where `most` is near 1. */
  const hang = (seed: number, [from, to]: readonly [number, number], longest: number, most: (share: number) => number) => {
    const q = seeded(seed * 53 + 1);
    const icicles: { at: number; long: number; root: number }[] = [];
    for (let at = to - q() * longest * 0.3, i = seed; at > from; at -= longest * (0.62 + q() * 0.7), i++) {
      // A long one between short ones, as they stand on a gutter.
      const long = longest * most((at - from) / (to - from)) * (i % 3 === 0 ? 0.76 + q() * 0.24 : 0.2 + q() * 0.36);
      icicles.push({ at, long, root: 1.1 + longest * 0.09 + long * 0.21 });
    }
    return { seed, from, to, longest, most, icicles };
  };
  /** Ice that has dripped from an edge and frozen: a thin sheet with icicles on it. `under` is where the edge is at X. */
  const drips = (g: Pen, { seed, from, to, longest, most, icicles }: ReturnType<typeof hang>, under: (X: number) => number) => {
    const sheet = (X: number) => longest * 0.13 * most((X - from) / (to - from)) * (0.55 + 0.45 * ripple(X, seed)) * Math.min(1, Math.max(0, (to + longest * 0.4 - X) / 5));
    const foot = (X: number) => {
      let low = sheet(X);
      for (const { at, long, root } of icicles) {
        const u = Math.abs(X - at) / root;
        // Wide where it hangs, then thin, with a round tip.
        if (u < 1) low = Math.max(low, low * u + long * Math.min(1, (1 - u) ** 1.8 * 1.2));
      }
      return under(X) + low;
    };
    const end = to + longest * 0.4;
    const ice = along(from, end, 3, under);
    along(end, from, 0.4, foot, ice).closePath();
    const y = under((from + to) / 2);
    g.save();
    g.lineCap = g.lineJoin = "round";
    g.fillStyle = clear(g, y, y + longest);
    g.fill(ice);
    g.lineWidth = 0.55;
    g.strokeStyle = edgeInk;
    g.stroke(along(from, end, 0.4, foot));
    g.strokeStyle = shine;
    g.lineWidth = 0.8;
    g.beginPath();
    for (const { at, long } of icicles) {
      if (long < 4) continue;
      g.moveTo(at - long * 0.06 - 0.4, under(at) + 1);
      g.lineTo(at - 0.25, under(at) + long * 0.7);
    }
    g.stroke();
    g.restore();
  };

  /** How far a box's rounded corner takes its edge in at X. */
  const cornerAt = ({ x, w, r }: Box, X: number) => {
    const d = X < x + r ? x + r - X : X > x + w - r ? X - (x + w - r) : 0;
    return r - Math.sqrt(Math.max(0, r * r - d * d));
  };
  /** The ice water has left on a box: a thin clear rim along its top. */
  const icyRim = (g: Pen, box: Box, seed: number, thick = 2.2) => {
    const { x, y, w, r } = box;
    const [x0, x1] = [x + r * 0.3, x + w - r * 0.3];
    const corner = (X: number) => cornerAt(box, X);
    const ends = (X: number) => Math.min(1, Math.max(0, X - x0) / 12, Math.max(0, x1 - X) / 12) ** 0.6;
    const top = (X: number) => y + corner(X) - thick * ends(X) * (0.45 + 0.55 * ripple(X, seed));
    const front = (X: number) => y + corner(X) + thick * ends(X) * (0.25 + 0.6 * ripple(X + 40, seed));
    const rim = along(x0, x1, 2, top);
    along(x1, x0, 2, front, rim).closePath();
    g.save();
    g.lineCap = g.lineJoin = "round";
    g.fillStyle = clear(g, y + thick, y - thick);
    g.fill(rim);
    g.lineWidth = 0.5;
    g.strokeStyle = edgeInk;
    g.stroke(along(x0, x1, 2, front));
    g.lineWidth = 0.75;
    g.strokeStyle = shine;
    g.stroke(along(x0 + 3, x1 - 3, 2, (X) => top(X) + 0.6));
    g.restore();
  };
  /** Icicles under the lower edge of a box towards its right corner. */
  const icicles = (g: Pen, box: Box, seed: number, longest: number) => {
    const { x, y, w, h, r } = box;
    const to = x + w - Math.max(3, r * 0.75);
    const from = Math.max(x + r * 0.3 + 3, to - Math.min(longest * 9, w * 0.5));
    drips(g, hang(seed, [from, to], longest, (share) => Math.min(1, Math.max(0, share)) ** 0.7), (X) => y + h - cornerAt(box, X) - 0.4);
  };
  /** That rim and those icicles. */
  const glaze = (g: Pen, box: Box, seed: number, { longest = 11, thick = 2.2 }: { longest?: number; thick?: number } = {}) => {
    icyRim(g, box, seed, thick);
    icicles(g, box, seed, longest);
  };

  /** A few small icicles where water ran over the top edge of a box round `middle`. None where they would touch a button. */
  const fringe = (g: Pen, box: Box, middle: number, seed: number, isEmpty: Part["isEmpty"]) => {
    const [half, longest] = [16 + (seed % 3) * 7, 6.5];
    if (!isEmpty({ x: middle - half, y: 0, w: half * 2, h: longest + 2 })) return;
    drips(g, hang(seed, [middle - half, middle + half], longest, (share) => Math.sin(share * Math.PI) ** 0.6), (X) => box.y + cornerAt(box, X) + 0.6);
  };

  /** Ferns of frost spreading from one upper corner of a box over its front. */
  const cornerFrost = (g: Pen, b: Box, seed: number) => {
    const q = seeded(seed * 53 + 1);
    const right = q() < 0.55;
    const X = right ? b.x + b.w - b.r * 0.28 : b.x + b.r * 0.28;
    const long = b.h < 130 ? 11 : Math.min(30, b.h * 0.22);
    g.save();
    g.beginPath();
    g.roundRect(b.x, b.y, b.w, b.h, b.r);
    g.clip();
    g.lineWidth = 0.5;
    g.strokeStyle = frostInk;
    g.globalAlpha = light ? 0.62 : 0.5;
    for (let i = 0; i < 6; i++) {
      const a = 0.1 + i * 0.265;
      fern(g, X, b.y + b.r * 0.28, right ? Math.PI - a : a, long * (i === 0 || i === 5 ? 1.25 : 0.62 + q() * 0.36));
    }
    g.restore();
  };

  /** One six-armed flake. */
  const flake = (g: Pen, x: number, y: number, R: number, rot: number, a = 1) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.globalAlpha *= a;
    g.strokeStyle = light ? tone(0.72, ICE) : tone(0.8, SN);
    g.lineWidth = 0.65;
    for (let i = 0; i < 6; i++) {
      g.rotate(TAU / 6);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -R);
      if (R > 2.2)
        for (const u of [0.45, 0.7]) {
          g.moveTo(0, -R * u);
          g.lineTo(R * 0.24, -R * (u + 0.24));
          g.moveTo(0, -R * u);
          g.lineTo(-R * 0.24, -R * (u + 0.24));
        }
      g.stroke();
    }
    g.restore();
  };

  return { fern, glaze, icyRim, icicles, fringe, cornerFrost, flake };
}
