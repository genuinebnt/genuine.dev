import type { Area } from "./costume";
import { TAU, seeded, type Box, type Look, type Pen, type Rand } from "./look";
import type { Falling } from "./scatter";

export const snowInks = ({ light }: Look) => ({
  snow: light ? [255, 255, 255] : [214, 226, 240],
  /** The blue of its shaded side; by day this is what a flake in the air is drawn with. */
  snowEdge: light ? [120, 146, 176] : [110, 134, 160],
});

/** Most flakes are far away, and a few are near. */
const near = (q: Rand) => q() ** 2;
/** Snow coming down through a scene. The sizes are half the width of the flake that is furthest away and of the nearest one. */
const snowOf = (look: Look, count: number, [least, most]: readonly [number, number], byDay: number): Falling => {
  const ink = look.light ? look.tone(byDay, snowInks(look).snowEdge) : "#e6eefa";
  return {
    count,
    seconds: 12,
    half: most,
    near,
    place: (g, x, y, q) => {
      g.fillStyle = ink;
      g.beginPath();
      g.arc(x, y, least + near(q) * (most - least), 0, TAU);
      g.fill();
    },
  };
};
/** Light snow, for a scene with much in it. */
export const lightSnow = (look: Look, count: number) => snowOf(look, count, [0.55, 1.5], 0.5);
/** What comes down through a picture beside a title. There the page is the sky, so by day the flakes are larger and darker, or nobody sees them on white. */
export const snowInPicture = (look: Look, heavy: number) => snowOf(look, 56 * heavy, look.light ? [0.6, 1.9] : [0.6, 1.8], 0.62);

/** How far what hangs from an edge stays over a button or words under it. */
const DRIP_AIR = 3;

/** Snow lying on things. */
export function snowfall(look: Look) {
  const { light, tone } = look;
  const { snowEdge } = snowInks(look);
  const white = light ? "#ffffff" : tone(0.9, [235, 242, 250]);
  const under = light ? `rgba(${snowEdge},.55)` : tone(0.58, [170, 190, 220]);
  const wave = (s: number, x: number) =>
    Math.sin(x * 0.045 + s) * 0.5 + Math.sin(x * 0.11 + s * 2.3) * 0.28 + Math.sin(x * 0.23 + s * 1.7) * 0.16;

  /** The lie of that snow: from where to where it reaches, how thick it is there, where the edge under it is, and where its own top is. */
  const layer = ({ x, y, w, r }: Box, th: number, seed: number, keep = 1) => {
    const x0 = x + r * (1 - Math.sin(0.95)),
      x1 = x + w - (x0 - x),
      len = x1 - x0,
      edge = (X: number) => {
        const d = X < x + r ? x + r - X : X > x + w - r ? X - (x + w - r) : 0;
        return y + r - Math.sqrt(Math.max(0, r * r - d * d));
      },
      env = (X: number) =>
        Math.min(1, Math.max(0, (X - x0) / Math.min(18, len * 0.3)), Math.max(0, (x1 - X) / Math.min(18, len * 0.3))) ** 0.55 * keep,
      topY = (X: number) => edge(X) - th * env(X) * (0.74 + 0.42 * wave(seed, X));
    return { x0, x1, len, edge, env, topY };
  };

  /**
   * Snow along the top of a box, `th` deep: it follows the rounded corners, sags over the front here and there, and freezes into icicles. `keep`
   * is how much of it is left. Where a stretch of the front is not `isEmpty`, nothing hangs down to it.
   */
  const snowOn = (g: Pen, b: Box, th: number, seed: number, o: { ice?: number; keep?: number; isEmpty?: (area: Area) => boolean } = {}) => {
    const { ice = 0, keep = 1, isEmpty = () => true } = o,
      q = seeded(seed * 97 + 13),
      { w } = b,
      { x0, x1, len, edge, env, topY } = layer(b, th, seed, keep),
      bumps: number[][] = [];
    for (let i = 0; i < w / 52 + 1; i++) {
      const [c, s, h] = [x0 + q() * len, 3.5 + q() * 8, (0.5 + q() * 1.1) * th * 0.62];
      bumps.push([c, s, isEmpty({ x: c - s, y: b.y, w: s * 2, h: h + DRIP_AIR + 2 }) ? h : 0]);
    }
    const step = Math.min(2, len / 16);
    const low = (X: number) =>
        edge(X) +
        0.9 +
        env(X) *
          (0.6 + 0.35 * wave(seed + 4, X * 1.7) + bumps.reduce((a, [c, s, h]) => Math.max(a, h * Math.exp(-(((X - c) / s) ** 2))), 0)),
      P: number[] = [];
    for (let X = x0; X < x1; X += step) P.push(X);
    P.push(x1);
    const shape = () => {
      g.beginPath();
      P.forEach((X) => g.lineTo(X, topY(X)));
      for (let i = P.length - 1; i >= 0; i--) g.lineTo(P[i], low(P[i]));
      g.closePath();
    };
    for (let i = 0; i < ice; i++) {
      const [c] = bumps[i % bumps.length],
        X = c + (q() - 0.5) * 16,
        l = (3 + q() * 6.5) * keep;
      const y0 = low(X) - 1;
      if (X < x0 + 6 || X > x1 - 6 || !isEmpty({ x: X - 1.3, y: b.y, w: 2.6, h: y0 + l - b.y + DRIP_AIR })) continue;
      const G = g.createLinearGradient(0, y0, 0, y0 + l);
      G.addColorStop(0, light ? `rgba(${snowEdge},.5)` : "rgba(206,222,242,.85)");
      G.addColorStop(1, light ? `rgba(${snowEdge},.18)` : "rgba(206,222,242,.25)");
      g.fillStyle = G;
      g.beginPath();
      g.moveTo(X - 1.3, y0);
      g.quadraticCurveTo(X - 0.5, y0 + l * 0.5, X, y0 + l);
      g.quadraticCurveTo(X + 0.5, y0 + l * 0.5, X + 1.3, y0);
      g.fill();
    }
    g.save();
    g.shadowColor = light ? "rgba(70,96,130,.3)" : "rgba(0,0,0,.6)";
    g.shadowBlur = 3 * look.dpr;
    g.shadowOffsetY = 1.4 * look.dpr;
    shape();
    g.fillStyle = white;
    g.fill();
    g.restore();
    g.save();
    shape();
    g.clip();
    g.strokeStyle = under;
    g.lineWidth = th * 0.5;
    g.globalAlpha = light ? 0.5 : 0.75;
    g.beginPath();
    P.forEach((X) => g.lineTo(X, low(X) + 0.3));
    g.stroke();
    g.globalAlpha = light ? 0.7 : 0.5;
    for (let i = 0; i < w / 16; i++) {
      const X = x0 + q() * len;
      g.fillStyle = light ? tone(0.4, snowEdge) : "#fff";
      g.fillRect(X, topY(X) + 1 + q() * th * 0.6, 0.6, 0.6);
    }
    g.restore();
    if (light) {
      g.strokeStyle = tone(0.42, snowEdge);
      g.lineWidth = 0.55;
      g.beginPath();
      P.forEach((X) => g.lineTo(X, topY(X)));
      g.stroke();
    }
  };

  const snowOnCircle = (g: Pen, x: number, y: number, R: number, th: number, seed: number) =>
    snowOn(g, { x: x - R, y: y - R, w: R * 2, h: R * 2, r: R }, th, seed);

  /** Snow caught on the tops of large numerals; the element is drawn again off screen to find where they are. */
  const snowText = (g: Pen, e: Element, w: number, h: number) => {
    const s = getComputedStyle(e),
      R = { width: w, height: h },
      d = look.dpr,
      cw = Math.ceil(R.width + 8),
      ch = Math.ceil(R.height + 8),
      o = document.createElement("canvas");
    o.width = cw * d;
    o.height = ch * d;
    const k = o.getContext("2d", { willReadFrequently: true })!;
    k.scale(d, d);
    k.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    k.letterSpacing = s.letterSpacing;
    const words = e.textContent ?? "",
      m = k.measureText(words),
      a = m.fontBoundingBoxAscent,
      b = m.fontBoundingBoxDescent;
    k.fillText(words, 4, 4 + (R.height - a - b) / 2 + a);
    const px = k.getImageData(0, 0, o.width, o.height).data,
      tops: (number | null)[] = [];
    for (let x = 0; x < o.width; x++) {
      let y = 0;
      while (y < o.height && px[(y * o.width + x) * 4 + 3] < 128) y++;
      tops.push(y < o.height ? y / d : null);
    }
    const ox = -4,
      oy = -4;
    g.fillStyle = white;
    for (let x = 2; x < tops.length - 2; x++) {
      const y = tops[x],
        before = tops[x - 2],
        after = tops[x + 2];
      if (y === null || before === null || after === null) continue;
      const slope = Math.abs(after - before) / (4 / d);
      if (slope > 1.1 || y > ch * 0.36) continue;
      const H = 2.6 * (1 - slope / 1.25) * (0.8 + 0.35 * wave(3, (x / d) * 3));
      g.beginPath();
      g.ellipse(ox + x / d, oy + y - H * 0.35, 1.3, H * 0.8, 0, 0, TAU);
      g.fill();
    }
  };

  return { layer, snowOn, snowOnCircle, snowOnText: snowText, white };
}
