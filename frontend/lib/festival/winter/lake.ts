import { ownOf } from "../../themeOptions";
import { SCENE, backdrop } from "../backdrop";
import { TAU, seeded, type Look, type Pen, type Rgb } from "../look";
import type { Pt } from "../branches";
import { twilight } from "../twilight";
import { LANTERNS, iceLanterns } from "./iceLanterns";
import { winterInks } from "./inks";
import { shore } from "./shore";

/** The round the skaters go, and how many arcs at most their skates have left on it. */
const ROUND = { x: 1090, y: 158, rx: 96, ry: 7 };
const ARCS = 24;

/** A frozen lake under mountains, skaters far out, a fox on the bank; northern lights at night. */
export function lake(look: Look) {
  const { light, tone, ground, hour } = look;
  const { aside, stamp, fadeLeft, sky, cloud, stars } = backdrop(look);
  const { wash: evening, gleam } = twilight(look, 136);
  const { ice: ICE, snow: SN } = winterInks(look);
  const { birch, fox, skater, reeds } = shore(look);
  const W = SCENE.sheet;
  /** Where the ice meets the far shore. */
  const hz = 136;
  /** The far peaks: where each stands, its height, and how far its two slopes run. */
  const PEAKS = [
    [1010, 58, 120, 110],
    [1130, 84, 130, 120],
    [1262, 70, 120, 150],
    [1400, 92, 140, 120],
  ];

  /** A ridge with snow on its lit side: jagged outline, shaded slopes, fine lines of rock. */
  const ridge = (g: Pen, seed: number, pk: number[][], base: number, k: number) => {
    const q = seeded(seed);
    for (const [x, h, wl, wr] of pk) {
      const L: Pt[] = [],
        R: Pt[] = [],
        M: Pt[] = [],
        n = 9;
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          j = i && i < n ? 1 : 0;
        L.push([x - wl * u ** 1.12 + (q() - 0.5) * 7 * j, base - h * (1 - u) + (q() - 0.5) * 3 * j]);
        R.push([x + wr * u ** 1.1 + (q() - 0.5) * 7 * j, base - h * (1 - u) + (q() - 0.5) * 3 * j]);
        M.push([x + wl * 0.02 + (i % 2 ? 1 : -1) * (1.6 + u * 6) * j + u * 9, base - h * (1 - u)]);
      }
      const P = (A: Pt[], B: Pt[]) => {
        g.beginPath();
        for (const p of [...A, ...B.slice().reverse()]) g.lineTo(...p);
        g.closePath();
      };
      P(L, M);
      g.fillStyle = light ? tone(k * 0.42, ICE) : tone(k * 1.75, SN);
      g.fill();
      P(M, R);
      g.fillStyle = light ? tone(k * 1.5, ICE) : tone(k * 0.95, SN);
      g.fill();
      g.strokeStyle = light ? tone(k * 2.1, ICE) : tone(k * 0.55, SN);
      g.lineWidth = 0.55;
      for (let i = 0; i < 26; i++) {
        const u = 0.12 + q() * 0.8,
          s = q() < 0.55,
          w = s ? wr : wl,
          X = x + (s ? 1 : -1) * w * u * (0.12 + q() * 0.8),
          Y = base - h * (1 - u) + q() * 3,
          l = 4 + q() * 10;
        g.globalAlpha = 0.35 + q() * 0.4;
        g.beginPath();
        g.moveTo(X, Y);
        g.lineTo(X + (s ? 1 : -1) * l * 0.42, Y + l * 0.6);
        g.lineTo(X + (s ? 1 : -1) * l * 0.36, Y + l);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
  };

  /** The near bank, rising to the right. */
  const bank = (x: number) =>
    184 - 24 * Math.min(1, Math.max(0, (x - 1206) / 130)) ** 1.5 + Math.sin(x * 0.04) * 1.4 + Math.max(0, (1240 - x) / 50) * 9;

  /** Once the lanterns are out, each further post leaves one arc along the skaters' round. */
  const skateArcs = (g: Pen) => {
    const q = seeded(29);
    g.strokeStyle = light ? "#fff" : tone(0.5, SN);
    g.lineWidth = 0.6;
    g.globalAlpha = light ? 0.8 : 0.5;
    for (let i = 0; i < Math.min(ARCS, look.finished - LANTERNS); i++) {
      const [from, long, wide] = [i * 2.4 + q() * 0.6, 0.35 + q() * 0.7, q()];
      g.beginPath();
      g.ellipse(ROUND.x + (q() - 0.5) * 16, ROUND.y + 0.8 + (q() - 0.5) * 3, ROUND.rx * (0.6 + wide * 0.38), ROUND.ry * (0.5 + wide * 0.7), (q() - 0.5) * 0.05, from, from + long);
      g.stroke();
    }
    g.globalAlpha = 1;
  };

  const far = (g: Pen) => {
    if (light) stamp(g, sky([164, 196, 230], 0.72));
    evening(g);
    if (!light) stars(g, 60);
    if (light) {
      cloud(g, 980, 42, 50, 0.75);
      cloud(g, 1290, 28, 64, 0.8);
    }
    stamp(
      g,
      aside((g) => {
        ridge(g, 3, PEAKS, hz, light ? 0.16 : 0.1);
        ridge(
          g,
          8,
          [
            [940, 34, 90, 96],
            [1080, 44, 96, 100],
            [1206, 52, 100, 110],
            [1330, 48, 110, 130],
          ],
          hz,
          light ? 0.24 : 0.13,
        );

        // a far wood along the shore

        const q = seeded(21);
        for (let x = 880; x < 1450; x += 2.4 + q() * 3) {
          const h = 4 + q() * 8 * (0.6 + 0.4 * Math.sin(x * 0.03));
          g.fillStyle = tone((light ? 0.34 : 0.2) + q() * 0.08, light ? [70, 104, 132] : [150, 180, 210]);
          g.beginPath();
          g.moveTo(x - 1.9, hz + 0.5);
          g.lineTo(x, hz - h);
          g.lineTo(x + 1.9, hz + 0.5);
          g.fill();
          if (q() < 0.4) {
            g.fillStyle = light ? "#fff" : tone(0.5, SN);
            g.beginPath();
            g.moveTo(x - 0.9, hz - h * 0.5);
            g.lineTo(x, hz - h);
            g.lineTo(x + 0.9, hz - h * 0.55);
            g.fill();
          }
        }

        // the ice: a pale sheet, long sheens, cracks and the scratches skates leave
        const G = g.createLinearGradient(0, hz, 0, 258);
        G.addColorStop(0, light ? tone(0.3, ICE) : tone(0.2, [120, 170, 214]));
        G.addColorStop(0.6, light ? tone(0.12, ICE) : tone(0.08, [120, 170, 214]));
        G.addColorStop(1, ground);
        g.fillStyle = G;
        g.fillRect(760, hz, W, 122);
        gleam(g, SCENE.left, hz, SCENE.width, 64);
        g.save();
        g.scale(1, -0.55);
        g.globalAlpha = light ? 0.16 : 0.12;
        g.translate(0, -hz * 2.82 + 0.2);
        ridge(g, 3, PEAKS, hz, light ? 0.3 : 0.2);
        g.restore();
        const p = seeded(6);
        for (let i = 0; i < 34; i++) {
          const x = 880 + p() * 540,
            y = hz + 4 + p() ** 1.3 * 56,
            l = 8 + p() * 36;
          g.globalAlpha = 0.25 + p() * 0.5;
          g.strokeStyle = light ? "#fff" : tone(0.42, SN);
          g.lineWidth = 0.5 + p() * 0.6;
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + l, y + (p() - 0.5) * 1.2);
          g.stroke();
        }
        g.strokeStyle = light ? tone(0.34, ICE) : tone(0.3, SN);
        for (let i = 0; i < 7; i++) {
          let x = 930 + p() * 380,
            y = hz + 8 + p() * 38,
            a = (p() - 0.5) * 0.5;
          g.lineWidth = 0.5;
          g.globalAlpha = 0.65;
          g.beginPath();
          g.moveTo(x, y);
          for (let k = 0; k < 7; k++) {
            a += (p() - 0.5) * 1;
            x += Math.cos(a) * 9;
            y += Math.sin(a) * 2.4;
            g.lineTo(x, y);
          }
          g.stroke();
        }
        g.globalAlpha = 1;
        skateArcs(g);
        fadeLeft(g, 790, 990);
      }),
    );

    // the near bank with its birches

    const q = seeded(17);
    birch(g, q, 1398, bank(1398) + 6, 176, 9, 0.05);
    birch(g, q, 1424, bank(1424) + 6, 190, 12, -0.06);
    birch(g, q, 1352, bank(1352) + 6, 128, 5.6, -0.09);
    reeds(g, 30, 1232, 1300, bank, 15, 30);
    const G = g.createLinearGradient(0, 158, 0, light ? 262 : 236);
    G.addColorStop(0, light ? "#fff" : tone(0.62, SN));
    G.addColorStop(0.4, light ? tone(0.1, ICE) : tone(0.17, SN));
    G.addColorStop(1, ground);
    g.fillStyle = G;
    g.beginPath();
    g.moveTo(1190, 264);
    for (let x = 1190; x <= W + 6; x += 3) g.lineTo(x, bank(x));
    g.lineTo(W + 6, 264);
    g.fill();
    g.strokeStyle = light ? tone(0.36, ICE) : tone(0.8, SN);
    g.lineWidth = 0.8;
    g.beginPath();
    for (let x = 1204; x <= W + 6; x += 3) g.lineTo(x, bank(x));
    g.stroke();
    for (let i = 0; i < 46; i++) {
      const x = 1230 + q() * 206,
        y = bank(x) + 3 + q() * 18;
      g.strokeStyle = light ? tone(0.18, ICE) : tone(0.4, SN);
      g.globalAlpha = 0.7;
      g.lineWidth = 0.5;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 4 + q() * 9, y + (q() - 0.5));
      g.stroke();
    }
    // its tracks
    g.globalAlpha = 1;
    g.fillStyle = light ? tone(0.3, ICE) : tone(0.3, SN);
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      g.ellipse(1338 + i * 11, bank(1338 + i * 11) + 7 + (i % 2) * 2.4, 1.5, 0.8, 0.2, 0, TAU);
      g.fill();
    }
    const rim2 = [
      [1352, 5],
      [1398, 8],
      [1424, 10],
    ];
    for (const [x, w] of rim2) {
      g.fillStyle = light ? "#fff" : tone(0.7, SN);
      g.beginPath();
      g.ellipse(x, bank(x) + 3.4, w * 1.6, 3.2, -0.1, 0, TAU);
      g.fill();
    }
  };

  /** Northern lights: hanging curtains that sway. */
  /** One upright ray of each ribbon, from its foot to where it is gone. A ribbon is some two hundred of them side by side. */
  const ribbon = (low: Rgb, high: Rgb) => {
    const image = document.createElement("canvas");
    image.width = 3;
    image.height = 164;
    const pen = image.getContext("2d")!;
    const G = pen.createLinearGradient(0, image.height, 0, 0);
    for (const [at, ink, alpha] of [[0, low, 0], [0.14, low, 1], [0.55, high, 0.42], [1, high, 0]] as const) G.addColorStop(at, `rgba(${ink},${alpha})`);
    pen.fillStyle = G;
    pen.fillRect(0, 0, image.width, image.height);
    return image;
  };
  const ribbons = light || !ownOf("winter", look).aurora
    ? []
    : [
        { ray: ribbon([110, 226, 176], [96, 150, 226]), dy: 0, f: 0.011, speed: 1 },
        { ray: ribbon([126, 214, 206], [170, 130, 226]), dy: -16, f: 0.016, speed: 2 },
        { ray: ribbon([226, 150, 190], [150, 120, 230]), dy: -30, f: 0.013, speed: 1 },
      ].slice(0, 1 + Math.floor(look.finished / 12));
  const aurora = (g: Pen, t: number, y0: number, h: number, x0: number, x1: number, A: number) => {
    const w = (t / 12) * TAU;
    for (const [i, { ray, dy, f, speed }] of ribbons.entries())
      for (let x = x0; x < x1; x += 2.6) {
        const s = Math.sin(x * f + w * speed + i * 2) + 0.5 * Math.sin(x * f * 2.3 - w + i),
          y = y0 + dy + s * 9 + (x - x0) * -0.02,
          H2 = h * (0.6 + 0.4 * Math.sin(x * 0.031 - w + i * 3)),
          a =
            A *
            (0.42 + 0.34 * Math.sin(x * 0.019 + w + i) + 0.24 * Math.sin(x * 0.21 + i * 2)) *
            Math.min(1, (x - x0) / 120, (x1 - x) / 60);
        if (a <= 0) continue;
        g.globalAlpha = a;
        g.drawImage(ray, 1, 0, 1, ray.height, x, y - H2, 2.7, H2);
      }
    g.globalAlpha = 1;
  };

  const lanterns = iceLanterns(look, ROUND);
  const near = (g: Pen, t: number, moving: boolean) => {
    const q = (t / 6) * TAU;
    if (!light) {
      g.save();
      g.beginPath();
      g.rect(0, 0, W, 96);
      g.clip();
      // They are faint while there is still sun in the sky.
      aurora(g, t, 86, 82, 850, W + 20, (ribbons.length > 1 ? 0.5 : 0.62) * (1 - 0.8 * hour.warm));
      g.restore();
    }
    lanterns.beyond(g);
    const u = q / 2;
    for (const [cx, cy, rx, ry, s, k, o] of [
      [ROUND.x, ROUND.y, ROUND.rx, ROUND.ry, 0.95, light ? [190, 74, 82] : [220, 116, 122], 0],
      [ROUND.x, ROUND.y, ROUND.rx, ROUND.ry, 0.95, light ? [58, 112, 176] : [140, 184, 236], 0.32],
      [1190, hz + 9, 40, 3, 0.62, light ? [92, 140, 112] : [150, 206, 170], 2.4],
    ] as [number, number, number, number, number, Rgb, number][]) {
      const a = u + o,
        x = cx + Math.cos(a) * rx,
        y = cy + Math.sin(a) * ry,
        d = -Math.sin(a) > 0 ? 1 : -1;
      g.strokeStyle = light ? "#fff" : tone(0.5, SN);
      g.lineWidth = 0.6;
      g.globalAlpha = 0.8;
      g.beginPath();
      for (let i = 0; i < 14; i++) g.lineTo(cx + Math.cos(a - i * 0.035) * rx, cy + Math.sin(a - i * 0.035) * ry + 0.8);
      g.stroke();
      g.globalAlpha = 1;
      skater(g, x, y, s * (1 + Math.sin(a) * 0.1), d, k, Math.sin(q * 4 + o) * 1.4);
    }
    lanterns.before(g);
    fox(g, 1318, bank(1318) + 4, 0.92, q);
    if (!moving) return;
    const s = seeded(3);
    for (let i = 0; i < 26; i++) {
      const p = (s() + t / 12) % 1,
        x = 900 + s() * 540 + Math.sin(p * 7 + i) * 8;
      g.globalAlpha = Math.sin(p * Math.PI) * (light ? 0.9 : 0.75);
      g.fillStyle = light ? tone(0.36, ICE) : "#e6eefa";
      g.beginPath();
      g.arc(x, -6 + p * 196, 0.6 + s() * 0.9, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  return { far, near };
}
