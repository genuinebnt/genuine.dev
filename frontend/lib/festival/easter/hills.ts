import { SCENE, backdrop } from "../backdrop";
import { branches, type Tip } from "../branches";
import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../look";
import { EVENING_LAMP, twilight } from "../twilight";
import { animals } from "./animals";
import { eggs } from "./eggs";
import { easterInks } from "./inks";
import { meadow } from "./meadow";

/** Green hills with a windmill, eggs and candy canes in the near grass, a rabbit, and small eggs hung in a budding branch. */
export function hills(look: Look) {
  const { light, tone, ground, hour, isLit } = look;
  const { aside, stamp, fadeLeft, sky, cloud, stars } = backdrop(look);
  const { wash: evening } = twilight(look, 160);
  const { eggPaints: eggInks, grass: GR, canes } = easterInks(look);
  const { egg, cane } = eggs(look);
  const { blades, daisy } = meadow(look);
  const { rabbit, fly, firefly } = animals(look);
  const { limb, twigs, leaf } = branches(look);
  const W = SCENE.sheet;
  /** Where a flower opens for each post after the sixth, in that order. Half of the eggs are painted from the start, and the first six posts each paint one more. */
  const LATE_FLOWERS = [1027, 1147, 963, 1203, 952, 1133, 1034, 1190, 961, 1153, 937, 946];
  /** Where the carrot, the egg on the first box, the chick and the rabbit are, and how far to each side: no daisy grows there. */
  const STANDING = [[984, 20], [1015, 9], [1106, 22], [1228, 22]];
  const { finished } = look;
  /** The twig ends the eggs hang from: known once the branch is drawn, which is always before `near`. */
  let hooks: Tip[] = [];

  /** The top of the far hill. */
  const farHill = (x: number) => 158 - Math.sin((x - 820) * 0.0062) * 13 - Math.sin((x - 820) * 0.017) * 2.5;
  /** The near one, where things stand. */
  const nearHill = (x: number) => 181 - Math.sin((x - 1000) * 0.0068) * 8 + Math.sin(x * 0.021) * 1.6;

  const standing = (x: number) => nearHill(x) + 9;

  /** An egg hanging on a ribbon tied in a bow. */
  const hung = (g: Pen, x: number, y0: number, len: number, h: number, sw: number, i: number) => {
    const col = tone(light ? 0.8 : 0.7, eggInks[(["p", "b", "y", "l"] as const)[i % 4]]);
    g.save();
    g.translate(x, y0);
    g.rotate(sw);
    g.strokeStyle = col;
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, len);
    g.stroke();
    g.fillStyle = col;
    for (const m of [-1, 1]) {
      g.beginPath();
      g.moveTo(0, len);
      g.bezierCurveTo(m * 2.4, len - 3.6, m * 5.6, len - 2.4, m * 4.6, len);
      g.bezierCurveTo(m * 4, len + 1.6, m * 1.6, len + 1, 0, len);
      g.fill();
      g.lineWidth = 0.7;
      g.beginPath();
      g.moveTo(0, len);
      g.quadraticCurveTo(m * 1.6, len + 1.8, m * 3, len + 4);
      g.stroke();
    }
    egg(g, 0, len + h + 0.8, h, 0, i * 2 + 1, finished > [-1, 1, -1, 4][i]);
    g.restore();
  };
  /** A windmill on the far hill. */
  const mill = (g: Pen, x: number, y: number, t: number) => {
    const K = light ? tone(0.5 + 0.3 * hour.warm, [196, 170, 150]) : tone(0.34, [190, 176, 170]),
      D = light ? tone(0.62, [126, 92, 80]) : tone(0.4, [190, 150, 130]);
    g.save();
    g.translate(x, y);
    g.globalAlpha = light ? 0.75 : 0.85;
    g.fillStyle = K;
    g.beginPath();
    g.moveTo(-7, 0);
    g.lineTo(-4.4, -23);
    g.lineTo(4.4, -23);
    g.lineTo(7, 0);
    g.fill();
    g.fillStyle = D;
    g.beginPath();
    g.moveTo(-5.4, -22.6);
    g.quadraticCurveTo(0, -32, 5.4, -22.6);
    g.fill();
    for (const [place, y, half, high] of [[0, -15, 1.2, 3.2], [1, -6, 1.4, 6]]) {
      const on = isLit(place);
      if (on && light) glow(g, 0, y + high / 2, 7, EVENING_LAMP, 0.5);
      g.fillStyle = on ? (light ? "#ffcf60" : "rgb(252,208,130)") : tone(light ? 0.6 : 0.2, [90, 100, 120]);
      g.fillRect(-half, y, half * 2, high);
    }
    g.translate(0, -24);
    g.rotate((t / 12) * TAU * 0.5 + 0.3);
    for (let i = 0; i < 4; i++) {
      g.rotate(TAU / 4);
      g.strokeStyle = D;
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -19);
      g.stroke();
      g.fillStyle = light ? "rgba(255,255,255,.8)" : tone(0.5, [220, 214, 206]);
      g.fillRect(0.5, -18.4, 3.6, 14);
      g.lineWidth = 0.3;
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        g.moveTo(0.5, -17 + k * 2.4);
        g.lineTo(4.1, -17 + k * 2.4);
      }
      g.moveTo(4.1, -18.4);
      g.lineTo(4.1, -4.4);
      g.stroke();
    }
    g.restore();
  };

  const far = (g: Pen) => {
    const r = seeded(31);
    if (light) {
      stamp(g, sky([178, 212, 238], 0.6));
      evening(g);
      cloud(g, 1000, 40, 54);
      cloud(g, 1150, 22, 40, 0.8);
      cloud(g, 900, 74, 34, 0.7);
    } else {
      evening(g);
      stars(g, 46);
      const sx = 900,
        sy = 44,
        h = g.createRadialGradient(sx, sy, 8, sx, sy, 54);
      h.addColorStop(0, "rgba(238,230,206,.16)");
      h.addColorStop(1, "rgba(238,230,206,0)");
      g.fillStyle = h;
      g.fillRect(sx - 54, sy - 54, 108, 108);
      g.fillStyle = tone(0.82, [238, 230, 206]);
      g.beginPath();
      g.arc(sx, sy, 12, -1.25, 1.9);
      g.arc(sx - 4.6, sy - 1.8, 11.2, 1.62, -0.98, true);
      g.fill();
    }
    const hill = (f: (x: number) => number, a: number, b: number, k: number, n: number) =>
      stamp(
        g,
        aside((g) => {
          const slope = () => {
            g.beginPath();
            g.moveTo(760, 330);
            for (let x = 760; x <= W + 8; x += 4) g.lineTo(x, f(x));
            g.lineTo(W + 8, 330);
            g.closePath();
          };
          const G = g.createLinearGradient(0, 140, 0, k ? 262 : 230);
          G.addColorStop(0, tone(a, GR));
          G.addColorStop(0.45, tone(b, GR));
          G.addColorStop(1, ground);
          slope();
          g.fillStyle = G;
          g.fill();
          g.save();
          slope();
          g.clip();
          const q = seeded(60 + k);

          // mown stripes on the far hill, meadow on the near one
          if (!k) {
            g.globalAlpha = 0.5;
            g.fillStyle = tone(a * 0.74, GR);
            for (let i = 0; i < 9; i++) {
              const x = 1030 + i * 24;
              g.beginPath();
              g.moveTo(x, f(x));
              g.quadraticCurveTo(x - 22 - i * 2, 190, x - 70 - i * 3, 240);
              g.lineTo(x - 58 - i * 3, 240);
              g.quadraticCurveTo(x - 10 - i * 2, 190, x + 11, f(x + 11));
              g.fill();
            }
            g.globalAlpha = 1;
          }
          g.restore();
          for (let i = 0; i < n; i++) {
            const x = 775 + q() * 660,
              y = f(x) + q() ** 1.5 * (k ? 26 : 12),
              h = k ? 3 + q() * 4.6 : 1.6 + q() * 1.6;
            g.strokeStyle = tone(a + q() * 0.3, GR);
            g.globalAlpha = 0.75;
            g.lineWidth = 0.55;
            const l = (q() - 0.5) * h;
            g.beginPath();
            g.moveTo(x, y + 0.6);
            g.quadraticCurveTo(x + l * 0.2, y - h * 0.6, x + l, y - h);
            g.stroke();
          }
          g.globalAlpha = 1;
          fadeLeft(g, 775, 960);
        }),
      );
    hill(farHill, light ? 0.34 : 0.24, light ? 0.2 : 0.14, 0, 420);

    // hedges and round trees on the far hill
    {
      const q = seeded(3);
      for (const [x, R] of [
        [1004, 8],
        [1016, 11],
        [1030, 7],
        [1106, 6],
        [1114, 8],
        [1236, 9],
        [1250, 12],
        [1268, 8],
        [1420, 12],
        [1400, 9],
      ]) {
        const y = farHill(x) + 2;
        g.strokeStyle = tone(light ? 0.5 : 0.3, [110, 86, 70]);
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x, y - R);
        g.stroke();
        for (let k = 0; k < R * 13; k++) {
          const a = q() * TAU,
            d = Math.sqrt(q()) * R;
          g.fillStyle = tone((light ? 0.42 : 0.26) + q() * 0.26, q() < 0.16 ? [236, 196, 206] : GR);
          g.beginPath();
          g.arc(x + Math.cos(a) * d * 0.86, y - R * 1.25 + Math.sin(a) * d, 0.8 + q() * 1.2, 0, TAU);
          g.fill();
        }
      }
    }
    hill(nearHill, light ? 0.5 : 0.33, light ? 0.24 : 0.15, 1, 760);

    // the near flowers and the eggs hidden in the grass

    const q = seeded(12);
    const eggs = [
      [1330, 46, 0.09, 0],
      [1296, 32, -0.2, 2],
      [1366, 34, 0.24, 1],
      [1392, 27, -0.1, 3],
      [1070, 21, 0.2, 4],
      [1052, 16, -0.22, 3],
      [1166, 17, 0.12, 6],
      [1416, 22, 0.2, 5],
    ];
    // The tulips stand in loose groups in the open grass: behind an egg only their tips would show.
    for (const x of [1350, 1404, 1041, 1138, 929, 1086, 1194])
      daisy(g, x, standing(x) - 2, 22 + q() * 13, 4.4, q, 1 + Math.floor(q() * 4));
    for (const [i, x] of LATE_FLOWERS.slice(0, Math.max(0, finished - 6)).entries())
      daisy(g, x, standing(x) - 1, 17 + ((i * 7) % 9), 4.2, seeded(200 + i), 1 + (i % 4));
    for (const [n, [x, h, a, i]] of eggs.entries()) {
      g.fillStyle = light ? "rgba(50,70,40,.2)" : "rgba(0,0,0,.4)";
      g.beginPath();
      g.ellipse(x + h * 0.06, standing(x) - 1, h * 0.42, h * 0.07, 0, 0, TAU);
      g.fill();
      egg(g, x, standing(x) - 0.6, h, a, i, finished > [-1, 0, 2, -1, -1, 3, 5, -1][n]);
      blades(g, x, standing(x) + 1.5, Math.floor(h * 0.55), h * 0.34, q);
    }
    const isTaken = (x: number) => STANDING.some(([at, half]) => Math.abs(at - x) < half) || eggs.some(([at, h]) => Math.abs(at - x) < h * 0.5);
    for (let daisies = 0; daisies < 16; ) {
      const x = 980 + q() * 450;
      if (isTaken(x)) continue;
      daisy(g, x, standing(x) + 1, 7 + q() * 7, 2.6 + q(), q, 0);
      daisies++;
    }
    for (const x of [1018, 1098, 1140, 1188, 1258, 1312, 1346, 1380, 1432]) blades(g, x, standing(x) + 2, 12, 9, q);

    // candy canes pushed into the grass, two of them crossed
    for (const [x, L, lean, m, k] of [
      [1262, 34, -0.16, 1, 0],
      [1272, 30, 0.2, -1, 1],
      [1430, 30, 0.06, 1, 2],
      [1180, 19, -0.1, -1, 0],
    ]) {
      const w = L * 0.15;
      cane(g, x, standing(x) - L - w * 1.45 + 1, L, w, lean, m, canes[k]);
      blades(g, x, standing(x) + 2, 9, 8, q);
    }

    // a budding branch with small eggs on ribbons

    const BK = [122, 96, 78],
      bk = tone(light ? 0.68 : 0.4, BK),
      bf = tone(light ? 0.38 : 0.23, BK),
      far = limb(
        g,
        [
          [W + 30, -20],
          [1398, 6],
          [1336, 12],
          [1272, 2],
          [1214, 12],
        ],
        7,
        1.2,
        bf,
        r,
      );
    twigs(g, far, r, bf, 13, 40, 1.5, 0.2, 2);
    const S = limb(
      g,
      [
        [W + 40, 86],
        [1406, 72],
        [1350, 44],
        [1290, 42],
        [1236, 24],
        [1184, 28],
        [1144, 18],
      ],
      14,
      1.4,
      bk,
      r,
    );
    const tips = twigs(g, S, r, bk, 13, 50, 2.3, 0.1, 3);
    const LF = light
      ? [
          [132, 176, 92],
          [160, 196, 110],
          [112, 160, 86],
        ]
      : [
          [130, 170, 96],
          [156, 188, 112],
          [108, 148, 84],
        ];
    for (const [x, y, a] of tips)
      for (let k = 0; k < 3; k++)
        leaf(
          g,
          x + (q() - 0.5) * 6,
          y + (q() - 0.5) * 5,
          a + (q() - 0.5) * 1.9,
          4 + q() * 3.4,
          tone((light ? 0.72 : 0.58) + q() * 0.2, LF[Math.floor(q() * 3)]),
        );
    for (let i = 10; i < S.length; i += 7) {
      const [x, y] = S[i];
      if (q() < 0.5) leaf(g, x, y - 3, -1.2 + (q() - 0.5) * 2, 5 + q() * 3, tone(0.7, LF[Math.floor(q() * 3)]));
    }
    const low = tips.filter(([, y]) => y > 26);
    const nearest = (x: number) => low.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a));
    // The bough is thick where the last one hangs, so its ribbon comes out from under it.
    const [x, y] = S.reduce((a, b) => (Math.abs(b[0] - 1412) < Math.abs(a[0] - 1412) ? b : a));
    hooks = [...[1166, 1208, 1262].map(nearest), [x, y + 5, 0]];
  };

  const near = (g: Pen, t: number, moving: boolean) => {
    const q = (t / 6) * TAU;
    mill(g, 942, farHill(942) + 3, t);
    rabbit(g, 1226, standing(1226) + 1, 1.12, t);
    const e = seeded(41);
    blades(g, 1222, standing(1226) + 3, 22, 7, e);
    hooks.forEach(([x, y], i) => hung(g, x, y, [7, 12, 8, 9][i], [13, 16, 14, 13][i], Math.sin(q + i * 1.6) * 0.07, i));
    if (!moving) return;
    // The butterflies go to bed when the first lamps are lit, and the fireflies come out in their turn.
    if (light && !hour.lamps)
      for (const [i, [x, y, s, k]] of (
        [
          [1010, 96, 0.95, eggInks.b],
          [1130, 72, 0.8, eggInks.y],
          [1290, 118, 0.85, eggInks.p],
        ] as [number, number, number, Rgb][]
      ).entries())
        fly(
          g,
          x + Math.sin(q * 0.5 + i * 2) * 26 + Math.sin(q * 2 + i) * 5,
          y + Math.sin(q + i * 2) * 10,
          s,
          0.3 + 0.7 * Math.abs(Math.sin(q * 9 + i)),
          k,
          Math.sin(q + i) * 0.4,
        );
    else
      for (let i = 0; i < 22; i++) {
        const x = 930 + e() * 500,
          y = 92 + e() * 92;
        if (isLit(i)) firefly(g, x + Math.sin(q + i) * 9, y + Math.cos(q + i * 1.7) * 6, Math.max(0, Math.sin(q * (1 + (i % 2)) + i * 2.4)));
      }
  };
  return { far, near };
}
