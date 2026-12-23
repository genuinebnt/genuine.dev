import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { spaceInks } from "./inks";

export type World = "ocean" | "ringed" | "desert" | "ice" | "garden" | "moon";

/** Six worlds. One that has not been reached yet is only its outline and a few of its lines, as on a navigator's screen. */
export function planets(look: Look) {
  const { light, tone, ground } = look;
  const ink = spaceInks(look);
  const outline = tone(light ? 0.42 : 0.42, ink.hull);
  const BASE: Record<World, Rgb> = { ocean: ink.teal, ringed: ink.sand, desert: ink.coral, ice: ink.ice, garden: ink.mint, moon: ink.hull };

  const world = (g: Pen, kind: World, x: number, y: number, R: number, reached: boolean, seed = 1) => {
    g.save();
    g.translate(x, y);
    const base = BASE[kind];
    const strength = light ? 0.58 : 0.8;
    if (kind === "ringed") rings(g, R, reached, "far");
    if (reached && !light) glow(g, 0, 0, R * 1.7, base, 0.16);
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    if (reached) {
      const body = g.createLinearGradient(-R * 0.7, -R * 0.7, R * 0.8, R * 0.8);
      body.addColorStop(0, tone(strength * 0.8, base));
      body.addColorStop(1, tone(strength, base));
      g.fillStyle = body;
    } else g.fillStyle = tone(light ? 0.05 : 0.04, ink.hull);
    g.fill();
    g.save();
    g.clip();
    (reached ? surface : sketch)(g, kind, R, seed);
    if (reached) {
      // The side turned away, in two steps: flat colour, no ball.
      g.fillStyle = light ? "rgba(40,50,96,.13)" : "rgba(4,6,18,.4)";
      for (const d of [0.34, 0.62]) {
        g.beginPath();
        g.rect(-R * 2, -R * 2, R * 4, R * 4);
        g.arc(-R * d, -R * d * 0.7, R * 1.12, 0, TAU);
        g.fill("evenodd");
      }
      // The lights of the people who live there.
      if (!light && R > 9) {
        const q = seeded(seed + 40);
        g.fillStyle = `rgb(${ink.lamp})`;
        for (let i = 0; i < R * 0.8; i++) {
          const a = 0.2 + q() * 1.1;
          const d = R * (0.66 + q() * 0.28);
          g.globalAlpha = 0.5 + q() * 0.5;
          g.beginPath();
          g.arc(Math.cos(a) * d, Math.sin(a) * d, 0.35 + q() * 0.35, 0, TAU);
          g.fill();
        }
        g.globalAlpha = 1;
      }
    }
    g.restore();
    g.strokeStyle = reached ? tone(light ? 0.72 : 0.9, base) : outline;
    g.lineWidth = reached ? 0.8 : 0.9;
    if (!reached) g.setLineDash([2.4, 2.2]);
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.stroke();
    g.setLineDash([]);
    if (kind === "ringed") rings(g, R, reached, "near");
    g.restore();
  };

  const rings = (g: Pen, R: number, reached: boolean, half: "far" | "near") => {
    g.save();
    g.rotate(-0.36);
    for (const [r, w, k] of [[1.42, 0.1, 0.62], [1.62, 0.17, 0.8], [1.86, 0.06, 0.5]]) {
      g.strokeStyle = reached ? tone(light ? k * 0.8 : k, ink.amber) : outline;
      g.lineWidth = reached ? R * w : 0.7;
      g.beginPath();
      g.ellipse(0, 0, R * r, R * r * 0.27, 0, half === "far" ? Math.PI : -0.02, half === "far" ? TAU : Math.PI + 0.02);
      g.stroke();
    }
    g.restore();
  };

  /** A few lines that hint at what is there. */
  const sketch = (g: Pen, _kind: World, R: number) => {
    g.strokeStyle = outline;
    g.lineWidth = 0.45;
    g.globalAlpha = 0.7;
    for (const k of [-0.55, 0, 0.55]) {
      g.beginPath();
      g.ellipse(0, R * k, R * Math.sqrt(1 - k * k), R * 0.17, 0, 0, Math.PI);
      g.stroke();
    }
    for (const k of [0.36, 0.8]) {
      g.beginPath();
      g.ellipse(0, 0, R * k, R, 0, 0, TAU);
      g.stroke();
    }
    g.globalAlpha = 1;
  };

  const blob = (g: Pen, x: number, y: number, r: number, q: () => number, squash = 0.7) => {
    const n = 9;
    const at = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * TAU;
      const d = r * (0.66 + q() * 0.6);
      return [x + Math.cos(a) * d, y + Math.sin(a) * d * squash];
    });
    g.beginPath();
    at.forEach(([px, py], i) => {
      const [nx, ny] = at[(i + 1) % n];
      if (i) g.quadraticCurveTo(px, py, (px + nx) / 2, (py + ny) / 2);
      else g.moveTo((px + nx) / 2, (py + ny) / 2);
    });
    g.quadraticCurveTo(at[0][0], at[0][1], (at[0][0] + at[1][0]) / 2, (at[0][1] + at[1][1]) / 2);
    g.fill();
  };
  const crater = (g: Pen, x: number, y: number, r: number, colour: Rgb) => {
    g.fillStyle = tone(light ? 0.72 : 0.62, colour);
    g.beginPath();
    g.ellipse(x, y, r, r * 0.86, 0, 0, TAU);
    g.fill();
    g.strokeStyle = tone(light ? 0.3 : 0.98, colour);
    g.lineWidth = Math.max(0.4, r * 0.16);
    g.beginPath();
    g.ellipse(x, y, r, r * 0.86, 0, 0.3, 2.4);
    g.stroke();
  };
  const surface = (g: Pen, kind: World, R: number, seed: number) => {
    const q = seeded(seed * 97 + 5);
    const white = light ? "rgba(255,255,255,.82)" : "rgba(236,244,255,.72)";
    if (kind === "ocean" || kind === "garden") {
      g.fillStyle = kind === "ocean" ? tone(light ? 0.6 : 0.74, ink.violet) : tone(light ? 0.74 : 0.66, ink.blue);
      for (const [x, y, r] of [[-0.42, -0.34, 0.42], [0.3, 0.06, 0.4], [-0.3, 0.5, 0.3], [0.5, -0.56, 0.22], [0.1, 0.72, 0.2]]) blob(g, x * R, y * R, r * R, q);
      g.fillStyle = white;
      for (const [x, y, w] of [[-0.5, -0.08, 0.5], [0.2, -0.42, 0.56], [0.24, 0.4, 0.5], [-0.62, 0.36, 0.3]]) {
        g.beginPath();
        g.ellipse(x * R, y * R, w * R, R * 0.055, -0.16, 0, TAU);
        g.ellipse(x * R + w * R * 0.3, y * R + R * 0.08, w * R * 0.6, R * 0.045, -0.16, 0, TAU);
        g.fill();
      }
      g.beginPath();
      g.ellipse(-R * 0.1, -R * 0.98, R * 0.5, R * 0.17, 0, 0, TAU);
      g.fill();
    } else if (kind === "ringed") {
      const bands: [number, number, Rgb, number][] = [[-0.74, 0.12, ink.amber, 0.7], [-0.44, 0.2, ink.coral, 0.4], [-0.1, 0.11, ink.amber, 0.86], [0.16, 0.18, ink.coral, 0.5], [0.52, 0.12, ink.amber, 0.76], [0.8, 0.16, ink.coral, 0.46]];
      g.rotate(-0.36);
      for (const [y, h, colour, k] of bands) {
        g.fillStyle = tone(light ? k * 0.86 : k, colour);
        g.beginPath();
        g.moveTo(-R, (y - h / 2) * R);
        for (let i = 0; i <= 20; i++) g.lineTo(-R + (i / 10) * R, (y - h / 2) * R + Math.sin(i * 0.9 + y * 9) * R * 0.018);
        for (let i = 20; i >= 0; i--) g.lineTo(-R + (i / 10) * R, (y + h / 2) * R + Math.sin(i * 0.7 + y * 5) * R * 0.022);
        g.fill();
      }
      g.fillStyle = tone(light ? 0.66 : 0.92, ink.coral);
      g.beginPath();
      g.ellipse(-R * 0.28, R * 0.17, R * 0.17, R * 0.08, 0, 0, TAU);
      g.fill();
      g.rotate(0.36);
    } else if (kind === "desert") {
      g.strokeStyle = tone(light ? 0.86 : 0.96, ink.sand);
      g.lineWidth = R * 0.05;
      for (let i = 0; i < 7; i++) {
        const y = (-0.8 + i * 0.27) * R;
        g.globalAlpha = 0.5 + q() * 0.4;
        g.beginPath();
        g.moveTo(-R, y + q() * 3);
        g.bezierCurveTo(-R * 0.3, y - R * 0.2 * q(), R * 0.2, y + R * 0.24 * q(), R, y);
        g.stroke();
      }
      g.globalAlpha = 1;
      for (const [x, y, r] of [[-0.34, -0.3, 0.16], [0.18, 0.28, 0.12], [-0.5, 0.34, 0.09], [0.3, -0.5, 0.08]]) crater(g, x * R, y * R, r * R, ink.coral);
    } else if (kind === "ice") {
      g.strokeStyle = tone(light ? 0.62 : 0.6, ink.blue);
      for (let i = 0; i < 9; i++) {
        let [x, y] = [(q() * 2 - 1) * R, (q() * 2 - 1) * R];
        let a = q() * TAU;
        g.lineWidth = 0.4 + q() * 0.5;
        g.beginPath();
        g.moveTo(x, y);
        for (let k = 0; k < 5; k++) {
          a += (q() - 0.5) * 1.1;
          x += Math.cos(a) * R * 0.22;
          y += Math.sin(a) * R * 0.22;
          g.lineTo(x, y);
        }
        g.stroke();
      }
      g.fillStyle = white;
      g.beginPath();
      g.ellipse(-R * 0.1, -R * 0.92, R * 0.7, R * 0.3, 0, 0, TAU);
      g.fill();
    } else
      for (const [x, y, r] of [[-0.36, -0.34, 0.22], [0.2, -0.05, 0.16], [-0.24, 0.36, 0.15], [0.36, 0.5, 0.2], [0.34, -0.56, 0.12], [-0.66, 0.06, 0.11], [0.02, 0.7, 0.09]]) crater(g, x * R, y * R, r * R, ink.hull);
  };

  const nebula = (g: Pen, seed: number, clouds: [number, number, number, number, Rgb, number][]) => {
    const q = seeded(seed);
    for (const [x, y, a, b, colour, k] of clouds) for (let i = 0; i < 5; i++) haze(g, x + (q() - 0.5) * a, y + (q() - 0.5) * b, a * (0.4 + q() * 0.4), b * (0.4 + q() * 0.4), (q() - 0.5) * 0.8, tone(1, colour), k);
  };
  return { ink, outline, ground, world, nebula, white: light ? "#fff" : "#f2f6ff" };
}
export type Planets = ReturnType<typeof planets>;
