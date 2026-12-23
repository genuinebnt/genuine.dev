import { TAU, seeded, type Look, type Pen, type Rgb } from "../look";
import { onamInks } from "./inks";

type Flower = "yellow" | "orange" | "red" | "white" | "violet" | "leaf";
/** How many rings a flower carpet has when it is finished: one for each day from Atham to Thiruvonam. */
export const RINGS = 10;

/** The flowers a carpet is laid with, whole and in petals, and the carpet itself. */
export function flowers(look: Look) {
  const { light, tone } = look;
  const inks = onamInks(look);
  const strong = light ? 0.94 : 0.84;
  const shades = (ink: Rgb) => [tone(strong, ink), tone(strong * 0.86, ink), tone(strong, ink.map((v) => v * (light ? 0.86 : 0.8)))];
  const petals = { yellow: shades(inks.yellow), orange: shades(inks.orange), red: shades(inks.red), white: light ? ["#fffdf6", "#f6f0e2", "#ece4d2"] : shades(inks.white), violet: shades(inks.violet), leaf: shades(inks.leaf) } satisfies Record<Flower, string[]>;
  const shadow = tone(light ? 0.3 : 0.1, [96, 70, 52]);

  /** One loose petal. White ones get an edge, or they would be lost on a light page. */
  const petal = (g: Pen, x: number, y: number, a: number, l: number, turn: number, kind: Flower) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(1, Math.max(0.24, Math.abs(turn)));
    g.fillStyle = petals[kind][turn < 0 ? 2 : 0];
    g.beginPath();
    g.moveTo(-l * 0.5, 0);
    g.bezierCurveTo(-l * 0.2, -l * 0.42, l * 0.3, -l * 0.42, l * 0.5, -l * 0.1);
    g.lineTo(l * 0.42, 0);
    g.lineTo(l * 0.5, l * 0.12);
    g.bezierCurveTo(l * 0.3, l * 0.42, -l * 0.2, l * 0.42, -l * 0.5, 0);
    g.fill();
    if (light && kind === "white") {
      g.strokeStyle = tone(0.4, [150, 130, 96]);
      g.lineWidth = 0.4;
      g.stroke();
    }
    g.restore();
  };
  /** A marigold: ruffled rows of petals, fuller towards the middle. */
  const marigold = (g: Pen, x: number, y: number, R: number, kind: "yellow" | "orange" = "orange", squash = 1) => {
    g.save();
    g.translate(x, y);
    g.scale(1, squash);
    const [mid, , deep] = petals[kind];
    const q = seeded(Math.round(x * 3 + y));
    for (const [r, n, ink] of [[1, 13, deep], [0.76, 11, mid], [0.5, 8, deep], [0.3, 6, mid]] as const) {
      g.fillStyle = ink;
      for (let i = 0; i < n; i++) {
        const a = ((i + q() * 0.4) / n) * TAU;
        g.beginPath();
        g.ellipse(Math.cos(a) * R * (r - 0.2), Math.sin(a) * R * (r - 0.2), R * 0.26, R * 0.2, a, 0, TAU);
        g.fill();
      }
    }
    g.restore();
  };
  /** Chethi: a head of small four-pointed red flowers. */
  const chethi = (g: Pen, x: number, y: number, R: number) => {
    const q = seeded(Math.round(x * 7 + y * 3));
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const d = Math.sqrt(i / 9) * R * 0.8;
      g.save();
      g.translate(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8);
      g.rotate(q() * 1.5);
      g.fillStyle = petals.red[i % 3];
      g.beginPath();
      for (let k = 0; k < 8; k++) {
        const r = k % 2 ? R * 0.12 : R * 0.42;
        g.lineTo(Math.cos((k / 8) * TAU) * r, Math.sin((k / 8) * TAU) * r);
      }
      g.fill();
      g.fillStyle = petals.yellow[0];
      g.fillRect(-R * 0.05, -R * 0.05, R * 0.1, R * 0.1);
      g.restore();
    }
  };
  /** A jasmine bud on a thread, pointing along `a`. */
  const jasmine = (g: Pen, x: number, y: number, a: number, l: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = light ? "rgb(255,247,222)" : petals.white[0];
    g.strokeStyle = tone(light ? 0.72 : 0.2, light ? [156, 140, 88] : [60, 60, 50]);
    g.lineWidth = light ? 0.5 : 0.35;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(l * 0.4, -l * 0.42, l * 0.8, -l * 0.3, l, 0);
    g.bezierCurveTo(l * 0.8, l * 0.3, l * 0.4, l * 0.42, 0, 0);
    g.fill();
    g.stroke();
    g.fillStyle = petals.leaf[1];
    g.beginPath();
    g.arc(0, 0, l * 0.16, 0, TAU);
    g.fill();
    g.restore();
  };

  /** Which flower lies at a place in the carpet: `rho` from 0 in the middle to `RINGS`, `u` once round from 0 to 1. */
  const laid = (rho: number, u: number): Flower => {
    const ring = Math.floor(rho);
    const into = rho - ring;
    /** 0 on the middle line of one of `n` equal wedges, 1 between two of them. */
    const wedge = (n: number, off = 0) => Math.abs((((u * n + off) % 1) + 1) % 1 - 0.5) * 2;
    if (ring === 0) return into < 0.5 ? "red" : "orange";
    if (ring === 1) return "yellow";
    if (ring === 2) return wedge(8) < 1 - into ** 1.4 ? "yellow" : "white";
    if (ring === 3) return into < 0.24 ? "white" : "red";
    if (ring === 4) return wedge(16) > 0.35 + into * 0.65 ? "red" : "orange";
    if (ring === 5) return wedge(8, 0.5) < 1.02 - (into + 0.02) * 0.5 ? "orange" : "violet";
    if (ring === 6) return wedge(8, 0.5) < 0.5 - into * 0.5 ? "orange" : "violet";
    if (ring === 7) return "white";
    if (ring === 8) return wedge(20) ** 2 + (into * 1.06) ** 2 < 1 ? "yellow" : "leaf";
    return into < 0.28 ? "leaf" : wedge(40) < 0.42 && into < 0.72 ? "red" : into < 0.8 ? "leaf" : "leaf";
  };
  /**
   * A flower carpet `R` across from its middle, as it lies on the ground (`squash`) or seen from above, with its first `rings` laid.
   * The rest is only marked out.
   */
  const carpet = (g: Pen, x: number, y: number, R: number, rings: number, { squash = 1, size = 2.3, marks = true } = {}) => {
    g.save();
    g.translate(x, y);
    g.scale(1, squash);
    const step = R / RINGS;
    const q = seeded(11);
    if (rings > 0) {
      g.fillStyle = shadow;
      g.beginPath();
      g.arc(0, 0, rings * step + 0.6, 0, TAU);
      g.fill();
    }
    for (let r = size * 0.3; r < rings * step - size * 0.2; r += size * 0.62) {
      const n = Math.max(5, Math.round((r * TAU) / (size * 0.72)));
      const from = q();
      for (let i = 0; i < n; i++) {
        const u = (i + from) / n;
        const far = r + (q() - 0.5) * size * 0.3;
        const kind = laid(Math.min(rings - 0.01, far / step), u);
        const inks = petals[kind];
        g.fillStyle = inks[Math.floor(q() * 3)];
        g.beginPath();
        g.ellipse(Math.cos(u * TAU) * far, Math.sin(u * TAU) * far, size * 0.6, size * 0.38, u * TAU + (q() - 0.5) * 1.2, 0, TAU);
        g.fill();
      }
    }
    if (marks && rings < RINGS) {
      g.strokeStyle = tone(light ? 0.4 : 0.34, light ? [140, 100, 70] : [220, 200, 170]);
      g.lineWidth = 0.55;
      for (let i = Math.max(rings + 1, 4); i <= RINGS; i += 3) {
        g.globalAlpha = 0.6;
        g.beginPath();
        g.arc(0, 0, i * step, 0, TAU);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    g.restore();
  };
  /** A small carpet for a place a finger wide: the same flowers in four clear rings. */
  const rosette = (g: Pen, x: number, y: number, R: number) => {
    for (const [share, kind, n] of [[0.9, "leaf", 18], [0.66, "yellow", 14], [0.42, "red", 10], [0.18, "white", 5]] as const)
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        g.fillStyle = petals[kind][i % 2];
        g.beginPath();
        g.ellipse(x + Math.cos(a) * R * share, y + Math.sin(a) * R * share, R * 0.2, R * 0.14, a, 0, TAU);
        g.fill();
      }
  };
  return { rosette, petals, petal, marigold, chethi, jasmine, carpet };
}
