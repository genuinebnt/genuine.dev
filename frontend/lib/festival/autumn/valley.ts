import { SCENE, backdrop } from "../backdrop";
import { branches } from "../branches";
import { TAU, glow, haze, seeded, type Look, type Pen, type Rgb } from "../look";
import { EVENING_LAMP, twilight } from "../twilight";
import { autumnInks } from "./inks";
import { litter } from "./litter";
import { wood } from "./wood";

/** Maples in the mist round an old stone bridge, and an oak bough overhead. */
export function valley(look: Look) {
  const { light, tone, ground, isLit } = look;
  const { aside, stamp, fadeLeft, sky, cloud, stars } = backdrop(look);
  const { wash: evening, gleam } = twilight(look, 150);
  const { leaves, bark, moss, lamp } = autumnInks(look);
  const { leafInk, maple, oak, acorn, mushroom } = litter(look);
  const { tree, blade, goose } = wood(look);
  const { limb, twigs } = branches(look);
  const W = SCENE.sheet;
  /** Where the far bank meets the water. */
  const hz = 150;

  /** The top of the near bank. It goes down to the water at its left end, and is gone at `BANK_FROM`. */
  const bank = (x: number) => 186 - 20 * Math.min(1, Math.max(0, (x - 1216) / 110)) ** 1.5 + 80 * (Math.max(0, 1222 - x) / 76) ** 1.8 + Math.sin(x * 0.05) * 1.1;
  const BANK_FROM = 1146;

  const far = (g: Pen) => {
    if (light) {
      stamp(g, sky([188, 204, 214], 0.6));
      evening(g);
      cloud(g, 960, 36, 54, 0.8);
      cloud(g, 1180, 54, 40, 0.65);
    } else {
      evening(g);
      stars(g, 46);
    }

    // the harvest moon, low and wide

    if (!light)
      stamp(
        g,
        aside((g) => {
          const X = 1046,
            Y = 88,
            R = 43,
            G = g.createRadialGradient(X, Y, R * 0.9, X, Y, R * 2.3);
          G.addColorStop(0, "rgba(240,164,86,.22)");
          G.addColorStop(1, "rgba(240,164,86,0)");
          g.fillStyle = G;
          g.fillRect(X - R * 2.4, Y - R * 2.4, R * 4.8, R * 4.8);
          const F = g.createLinearGradient(X - R, Y - R, X + R, Y + R);
          F.addColorStop(0, tone(0.82, [250, 200, 132]));
          F.addColorStop(1, tone(0.66, [232, 146, 78]));
          g.fillStyle = F;
          g.beginPath();
          g.arc(X, Y, R, 0, TAU);
          g.fill();
          g.save();
          g.clip();
          const q = seeded(4);
          for (const [x, y, a, b, t] of [
            [-17, -15, 12, 9, 0.5],
            [-6, -22, 10, 6, -0.2],
            [9, -12, 11, 8, 0.5],
            [-24, 2, 6, 10, 0.2],
            [-12, 1, 8, 6, -0.3],
            [14, 8, 7, 5, 0.3],
          ])
            haze(g, X + x, Y + y, a, b, t, tone(0.6, [206, 128, 74]), 0.6);
          for (let k = 0; k < 40; k++) {
            const a = q() * TAU,
              d = Math.sqrt(q()) * R * 0.94,
              r = 0.5 + q() ** 2 * 2;
            g.globalAlpha = 0.3;
            g.strokeStyle = tone(0.95, [255, 224, 170]);
            g.lineWidth = 0.35;
            g.beginPath();
            g.arc(X + Math.cos(a) * d, Y + Math.sin(a) * d, r, 0.1, 2);
            g.stroke();
          }
          g.restore();
        }),
      );
    stamp(
      g,
      aside((g) => {
        const hill = (b: number, h: number, f: number, o: number, a: number, k: Rgb, seed: number, tn: number, th: number) => {
          const y = (x: number) => b - h * (0.5 + 0.5 * Math.sin(x * f + o)) - Math.sin(x * f * 2.6 + o) * h * 0.15,
            G = g.createLinearGradient(0, b - h, 0, b + 22);
          G.addColorStop(0, tone(a, k));
          G.addColorStop(1, tone(a * 0.4, k));
          const q = seeded(seed);
          for (let i = 0; i < tn; i++) {
            const x = 860 + q() * 590,
              H2 = th * (0.6 + q() * 0.6);
            // The woods on the hills turn after the near trees.
            tree(g, seed * 50 + i, x, y(x) + 2, H2, Math.floor(q() * 5), a * (1.5 + q() * 0.5), look.finished < 7 + ((i * 7) % 20));
          }
          g.fillStyle = G;
          g.beginPath();
          g.moveTo(780, b + 34);
          for (let x = 780; x <= W + 4; x += 4) g.lineTo(x, y(x));
          g.lineTo(W + 4, b + 34);
          g.fill();
        };
        hill(hz - 22, 34, 0.0125, 2.2, light ? 0.2 : 0.13, light ? [176, 140, 120] : [190, 150, 140], 2, 0, 0);
        hill(hz - 12, 24, 0.019, 0.3, light ? 0.25 : 0.15, light ? [186, 136, 100] : [190, 144, 120], 5, 20, 20);

        // mist between the hills
        for (let i = 0; i < 9; i++) {
          const q = seeded(i + 3),
            x = 880 + i * 66,
            y = hz - 16 + q() * 8,
            w = 90 + q() * 60,
            G = g.createRadialGradient(x, y, 0, x, y, w / 2);
          G.addColorStop(0, light ? "rgba(255,252,246,.6)" : "rgba(190,180,190,.1)");
          G.addColorStop(1, "rgba(255,250,240,0)");
          g.save();
          g.translate(0, y * 0.86);
          g.scale(1, 0.14);
          g.fillStyle = G;
          g.fillRect(x - w, y - w, w * 2, w * 2);
          g.restore();
        }
        const near = (x: number) =>
          hz - 2 - 6 * Math.sin((x - 880) * 0.011) - 4 * Math.max(0, 1 - Math.abs(x - 1154) / 60);
        /** The last number is how many posts it takes until a tree has turned; the first six turn one each. */
        for (const [x, h, k, s, turnsAt] of [
          [912, 44, 1, 1, 0],
          [948, 58, 0, 2, 3],
          [986, 40, 3, 3, 1],
          [1018, 52, 2, 4, 5],
          [1060, 44, 1, 5, 0],
          [1232, 56, 0, 6, 2],
          [1262, 46, 3, 7, 4],
          [1300, 62, 2, 8, 0],
          [1340, 50, 1, 9, 6],
        ])
          tree(g, s + 300, x, near(x) + 3, h, k, light ? 0.68 : 0.5, look.finished < turnsAt);
        const G = g.createLinearGradient(0, hz - 10, 0, 262);
        G.addColorStop(0, tone(light ? 0.34 : 0.2, moss));
        G.addColorStop(0.35, tone(light ? 0.17 : 0.12, moss));
        G.addColorStop(1, ground);
        g.fillStyle = G;
        g.beginPath();
        g.moveTo(780, 264);
        for (let x = 780; x <= W + 4; x += 4) g.lineTo(x, near(x));
        g.lineTo(W + 4, 264);
        g.fill();
        blade(g, 860, 1112, near, 0.6, 3);
        blade(g, 1196, 1440, near, 0.6, 4);

        // the stream comes from between the hills, and the bridge goes over it
        const wt = g.createLinearGradient(0, hz - 8, 0, 256);
        wt.addColorStop(0, light ? tone(0.36, [120, 150, 170]) : tone(0.3, [130, 150, 180]));
        wt.addColorStop(1, ground);
        const stream = new Path2D("M1184 143.6C1168 146 1136 148 1134 156C1131 168 1100 172 1090 186C1076 206 1066 226 1036 264H1200C1196 236 1168 216 1174 194C1179 178 1177 168 1174 156C1173 150 1172 147 1184 143.6Z");
        g.fillStyle = wt;
        g.fill(stream);
        g.save();
        g.clip(stream);
        gleam(g, 1030, hz - 6, 180, 70);
        g.restore();
        const shore = g.createLinearGradient(0, hz, 0, 230);
        shore.addColorStop(0, tone(light ? 0.36 : 0.3, moss));
        shore.addColorStop(1, ground);
        g.strokeStyle = shore;
        g.lineWidth = 0.8;
        g.stroke(stream);
        g.strokeStyle = light ? "#fff" : tone(0.5, [200, 210, 230]);
        g.lineWidth = 0.7;
        const q = seeded(12);
        for (let i = 0; i < 13; i++) {
          const y = hz + 7 + q() * 34,
            x = 1112 + q() * 52;
          g.globalAlpha = 0.7;
          g.beginPath();
          g.moveTo(x, y);
          g.quadraticCurveTo(x + 5, y + 1, x + 8 + q() * 8, y);
          g.stroke();
        }
        g.globalAlpha = 1;
        const st = light ? [140, 124, 116] : [176, 160, 152],
          A = tone(light ? 0.4 : 0.34, st),
          B = tone(light ? 0.62 : 0.52, st);
        const deck = (x: number) => hz - 11 - 9 * Math.max(0, 1 - ((x - 1154) / 62) ** 2);
        g.fillStyle = A;
        g.beginPath();
        g.moveTo(1092, hz + 6);
        for (let x = 1092; x <= 1216; x += 2) g.lineTo(x, deck(x));
        g.lineTo(1216, hz + 6);
        g.lineTo(1176, hz + 6);
        g.arc(1154, hz + 5, 20.5, 0, Math.PI, true);
        g.lineTo(1092, hz + 6);
        g.fill();
        g.save();
        g.clip();
        g.strokeStyle = B;
        g.lineWidth = 0.45;
        for (let r = 0; r < 6; r++) {
          g.beginPath();
          for (let x = 1092; x <= 1216; x += 2) g.lineTo(x, deck(x) + 3.4 + r * 3.4);
          g.stroke();
          for (let x = 1093 + (r % 2) * 3.4; x < 1216; x += 6.6 + q() * 1.6) {
            g.beginPath();
            g.moveTo(x, deck(x) + 3.4 + (r - 1) * 3.4);
            g.lineTo(x, deck(x) + 3.4 + r * 3.4);
            g.stroke();
          }
        }
        g.restore();
        g.strokeStyle = B;
        g.lineWidth = 0.6;
        for (let i = 0; i <= 13; i++) {
          const a = Math.PI + (i / 13) * Math.PI;
          g.beginPath();
          g.moveTo(1154 + Math.cos(a) * 20.5, hz + 5 + Math.sin(a) * 20.5);
          g.lineTo(1154 + Math.cos(a) * 25, hz + 5 + Math.sin(a) * 24);
          g.stroke();
        }
        g.strokeStyle = B;
        g.lineWidth = 2.2;
        g.beginPath();
        for (let x = 1090; x <= 1218; x += 2) g.lineTo(x, deck(x) - 0.6);
        g.stroke();
        for (const x of [1090, 1218]) {
          g.fillStyle = B;
          g.fillRect(x - 2.6, deck(x) - 7, 5.2, hz + 13 - deck(x));
          g.fillRect(x - 3.4, deck(x) - 8.4, 6.8, 2);
        }
        blade(g, 1084, 1132, () => hz + 6.4, 0.5, 9);
        blade(g, 1178, 1226, () => hz + 6.4, 0.5, 10);
        for (const x of [1090, 1218]) {
          const on = isLit(x);
          const y = deck(x) - 13;
          if (on) glow(g, x, y, 15, light ? EVENING_LAMP : lamp, 0.6);
          g.fillStyle = on ? "#ffe3a6" : tone(light ? 0.16 : 0.3, lamp);
          g.beginPath();
          g.roundRect(x - 1.7, y - 2.4, 3.4, 5, 1);
          g.fill();
          g.strokeStyle = g.fillStyle = B;
          g.lineWidth = 0.5;
          g.stroke();
          g.fillRect(x - 2.4, y - 3.6, 4.8, 1.4);
        }
        fadeLeft(g, 790, 985);
      }),
    );

    // the oak bough overhead

    const r = seeded(23),
      wood = tone(light ? 0.46 : 0.38, bark);
    const S = limb(
      g,
      [
        [W + 30, 40],
        [1398, 30],
        [1342, 8],
        [1286, 12],
        [1232, 2],
      ],
      11,
      1.6,
      wood,
      r,
    );
    const tips = twigs(g, S, r, wood, 14, 48, 2.4, 0.1, 3);
    const S2 = limb(
      g,
      [
        [W + 30, 130],
        [1424, 104],
        [1414, 66],
        [1384, 44],
      ],
      7,
      1.4,
      wood,
      r,
    );
    tips.push(...twigs(g, S2, r, wood, 14, 34, 1.8, 0.2, 2));
    const q = seeded(8);
    tips.forEach(([x, y, a], i) => {
      for (let k = 0; k < 2; k++) oak(g, x + (q() - 0.5) * 5, y + (q() - 0.5) * 5, a + (q() - 0.5) * 2, 8 + q() * 5, leafInk(q));
      if (i % 7 === 3) acorn(g, x, y + 2, 1.05, (q() - 0.5) * 0.3);
    });
    const G = g.createLinearGradient(0, 160, 0, 262);
    G.addColorStop(0, tone(light ? 0.42 : 0.26, moss));
    G.addColorStop(0.4, tone(light ? 0.2 : 0.13, moss));
    G.addColorStop(1, ground);
    g.fillStyle = G;
    g.beginPath();
    g.moveTo(BANK_FROM, 264);
    for (let x = BANK_FROM; x <= W + 6; x += 3) g.lineTo(x, bank(x));
    g.lineTo(W + 6, 264);
    g.fill();
    blade(g, 1216, W, bank, 1.1, 8);
    mushroom(g, 1396, bank(1396) + 2, 1.35, leaves[2], -0.05);
    mushroom(g, 1410, bank(1410) + 3, 0.95, leaves[0], 0.1);
    mushroom(g, 1386, bank(1386) + 3, 0.72, leaves[2], -0.14);
    for (let i = 0; i < 38; i++) {
      const x = 1232 + q() * 206,
        y = bank(x) + 1 + q() * 12;
      if (q() < 0.55) maple(g, x, y, q() * TAU, 8 + q() * 3, leafInk(q), 0.55);
      else oak(g, x, y, q() * TAU, 8 + q() * 3, leafInk(q));
    }
    acorn(g, 1296, bank(1296) + 3, 1.1, 1.2);
    acorn(g, 1420, bank(1420) + 6, 1, -1.3);
  };

  const near = (g: Pen, t: number, moving: boolean) => {
    const q = (t / 6) * TAU;
    if (!moving) return;
    const p = t / 12;
    for (let i = 0; i < 9; i++) {
      const k = i ? Math.ceil(i / 2) : 0,
        s = i % 2 ? -1 : 1,
        X = 1190 - p * 170 + k * 15,
        Y = 44 + Math.sin(p * TAU) * 3 + s * k * 5.4 - k * 2 + (i % 2 ? -1 : 2);
      g.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 4);
      goose(g, X, Y, 0.86, Math.sin(q * 6 + i * 0.7));
    }
    g.globalAlpha = 1;
    const r = seeded(5);
    for (let i = 0; i < 9; i++) {
      const u = (r() + t / 12) % 1,
        x = 1420 - r() * 210 - u * 70 + Math.sin(u * 12 + i) * 12,
        y = 24 + u * 150;
      g.globalAlpha = Math.min(1, Math.sin(u * Math.PI) * 3);
      maple(g, x, y, u * 8 + i, 8 + (i % 3), tone(0.8, leaves[i % 5]), Math.cos(u * 18 + i));
    }
    g.globalAlpha = 1;
  };

  return { far, near };
}
