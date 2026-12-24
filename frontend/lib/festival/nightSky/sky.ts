import { ownOf } from "../../themeOptions";
import { SCENE, backdrop } from "../backdrop";
import { TAU, haze, seeded, type Look, type Pen } from "../look";
import { phase } from "../moon";
import { twilight } from "../twilight";
import { standing } from "./hilltop";
import { nightInks } from "./inks";
import { FIGURES, stars } from "./stars";

/** The colours of the Milky Way's dust. */
const DUST = ["rgb(120,140,214)", "rgb(170,130,210)", "rgb(210,170,190)", "rgb(110,160,214)"];

/** When a shooting star joins the usual three, from where, and how long its way is. */
const SHOWER = [[1.6, 1080, 18, 130], [2.9, 1330, 34, 160], [4.2, 1190, 8, 150], [5.3, 1400, 22, 110], [7.8, 1290, 12, 170], [10.6, 1120, 40, 120]];

const OBSERVATORY = { x: 1296, half: 27, high: 50 };

/** The Milky Way over an observatory. By day, a pale moon and a chart of the same stars. */
export function nightScene(look: Look) {
  const { light, tone, ground, hour } = look;
  const { aside, stamp, fadeLeft, sky } = backdrop(look);
  const { wash: evening } = twilight(look, 172);
  const { blue: BL, gold: GO, coat } = nightInks(look);
  const { spark, figure, meteor } = stars(look);
  const { pines, observatory, watcher } = standing(look);
  const own = ownOf("night_sky", look);
  const W = SCENE.sheet;
  const hz = 172;

  const hilltop = (x: number) =>
    hz + 6 - 30 * Math.exp(-(((x - 1290) / 96) ** 2)) - 12 * Math.exp(-(((x - 1050) / 110) ** 2)) + Math.sin(x * 0.03) * 1.6;

  /** Whether a bright star at x, y would shine in front of the hill, its trees or the dome. */
  const isOverLand = (x: number, y: number) => y > hilltop(x) - (Math.abs(x - OBSERVATORY.x) < OBSERVATORY.half ? OBSERVATORY.high : 30);

  /** While the sky is still warm only the brightest stars are out. */
  const seen = 1 - 0.75 * hour.warm;
  /** Dust and more than a thousand small stars along one long slope. */
  const milkyWay = (g: Pen) => {
    const at = (u: number, d: number) => [850 + u * 620 + d * 0.32, 176 - u * 190 + d],
      q = seeded(15);
    for (let i = 0; i < 60; i++) {
      const u = q(),
        [x, y] = at(u, (q() - 0.5) * 46);
      haze(g, x, y, 46 + q() * 42, 18 + q() * 12, -0.3, DUST[i % 4], 0.066 * seen);
    }
    for (let i = 0; i < 15; i++) {
      const u = 0.1 + q() * 0.9,
        [x, y] = at(u, -2 + (q() - 0.5) * 15);
      haze(g, x, y, 23 + q() * 32, 7 + q() * 5, -0.3 + (q() - 0.5) * 0.4, ground, 0.34 * seen);
    }
    for (let i = 0; i < 1500; i++) {
      const band = q() < 0.74,
        u = q(),
        d = (q() + q() + q() - 1.5) * 44,
        [x, y] = band ? at(u, d) : [800 + q() * 640, q() * 170];
      if (y < 0 || y > hilltop(x)) continue;
      const r = 0.22 + q() ** 5 * 0.95;
      g.globalAlpha = (0.25 + q() * 0.6) * seen;
      g.fillStyle = ["#fff", "#cfdcff", "#ffe9cf", "#e6d8ff"][Math.floor(q() * 4)];
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  /** Circles of declination, the hours, and the planets' path as a dashed line. */
  const chart = (g: Pen) => {
    const X = 1160,
      Y = 150;
    g.strokeStyle = tone(0.3, BL);
    for (let i = 1; i < 8; i++) {
      g.lineWidth = i % 2 ? 0.45 : 0.7;
      g.globalAlpha = 0.75;
      g.beginPath();
      g.arc(X, Y, i * 36, Math.PI, TAU);
      g.stroke();
    }
    for (let i = 0; i <= 24; i++) {
      const a = Math.PI + (i / 24) * Math.PI;
      g.lineWidth = i % 6 ? 0.4 : 0.7;
      g.beginPath();
      g.moveTo(X + Math.cos(a) * 36, Y + Math.sin(a) * 36);
      g.lineTo(X + Math.cos(a) * 262, Y + Math.sin(a) * 262);
      g.stroke();
    }
    for (let i = 0; i <= 120; i++) {
      const a = Math.PI + (i / 120) * Math.PI,
        l = i % 5 ? 3 : 6;
      g.beginPath();
      g.moveTo(X + Math.cos(a) * 144, Y + Math.sin(a) * 144);
      g.lineTo(X + Math.cos(a) * (144 + l), Y + Math.sin(a) * (144 + l));
      g.stroke();
    }
    g.setLineDash([3, 3]);
    g.strokeStyle = tone(0.42, GO);
    g.lineWidth = 0.8;
    g.beginPath();
    g.ellipse(X + 20, Y - 26, 236, 86, -0.2, Math.PI * 1.02, TAU * 0.99);
    g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
    const q = seeded(15);
    for (let i = 0; i < 150; i++) {
      const x = 850 + q() * 590,
        y = q() * 150;
      g.globalAlpha = 0.35 + q() * 0.4;
      g.fillStyle = tone(0.6, BL);
      g.beginPath();
      g.arc(x, y, 0.4 + q() ** 3 * 1, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  const far = (g: Pen) => {
    if (light) stamp(g, sky([186, 202, 232], 0.7));
    evening(g);
    stamp(
      g,
      aside((g) => {
        if (light) chart(g);
        else milkyWay(g);
        // Each finished post finds one star, figure after figure.
        let left = look.finished;
        for (const [one, x, y, s] of [
          [FIGURES.plough, 908, 26, 0.98],
          [FIGURES.swan, 1160, 52, 0.78],
          [FIGURES.cassiopeia, 1352, 16, 0.92],
          [FIGURES.lyre, 1088, 46, 0.9],
        ] as const) {
          figure(g, one, x, y, s, light ? 0.9 : 0.8, Math.max(0, left));
          left -= one.stars.length;
        }
        fadeLeft(g, 800, 980);
      }),
    );
    if (light) {
      // the moon by day: a pale half, the sky showing through
      const X = 1254,
        Y = 48,
        R = 25;
      g.save();
      g.beginPath();
      g.arc(X, Y, R, 0, TAU);
      g.clip();
      g.fillStyle = "rgba(255,255,255,.34)";
      g.fillRect(X - R, Y - R, R * 2, R * 2);
      g.globalAlpha = 0.95;
      phase(g, X, Y, R, 0.68, "#fff", "rgba(255,255,255,0)");
      for (const [x, y, a, b] of [
        [6, -9, 7, 5],
        [13, -1, 5, 6],
        [4, 5, 6, 4],
        [12, 10, 4, 3],
      ])
        haze(g, X + x, Y + y, a, b, 0.4, tone(0.3, BL), 0.4);
      const q = seeded(3);
      g.strokeStyle = tone(0.44, BL);
      g.lineWidth = 0.4;
      for (let i = 0; i < 16; i++) {
        g.globalAlpha = 0.5;
        g.beginPath();
        g.arc(X - 3 + q() * 24, Y - 20 + q() * 40, 0.6 + q() * 1.2, 0, TAU);
        g.stroke();
      }
      g.restore();
    }
    stamp(
      g,
      aside((g) => {
        const ridge = (x: number) => hz - 6 - 16 * (0.5 + 0.5 * Math.sin(x * 0.012 + 1)) - 5 * Math.sin(x * 0.031);
        g.fillStyle = tone(light ? 0.13 : 0.09, light ? [96, 112, 156] : [130, 150, 200]);
        g.beginPath();
        g.moveTo(780, 264);
        for (let x = 780; x <= W + 4; x += 4) g.lineTo(x, ridge(x));
        g.lineTo(W + 4, 264);
        g.fill();
        pines(g, 3, 830, 1440, (x) => ridge(x) + 3, 6, 14, light ? 0.2 : 0.12);
        const G = g.createLinearGradient(0, hz - 30, 0, 262);
        G.addColorStop(0, tone(light ? 0.32 : 0.15, light ? [96, 112, 150] : [130, 150, 200]));
        G.addColorStop(0.45, tone(light ? 0.14 : 0.08, light ? [96, 112, 150] : [130, 150, 200]));
        G.addColorStop(1, ground);
        g.fillStyle = G;
        g.beginPath();
        g.moveTo(780, 264);
        for (let x = 780; x <= W + 4; x += 3) g.lineTo(x, hilltop(x));
        g.lineTo(W + 4, 264);
        g.fill();
        g.strokeStyle = tone(light ? 0.42 : 0.34, light ? [96, 112, 150] : [130, 150, 200]);
        g.lineWidth = 0.7;
        g.beginPath();
        for (let x = 860; x <= W + 4; x += 3) g.lineTo(x, hilltop(x));
        g.stroke();
        pines(g, 8, 1350, 1446, hilltop, 18, 42, light ? 0.42 : 0.22);
        pines(g, 9, 860, 1000, hilltop, 12, 30, light ? 0.36 : 0.18);
        pines(g, 10, 1180, 1236, hilltop, 10, 20, light ? 0.34 : 0.18);
        fadeLeft(g, 800, 980);
      }),
    );
    observatory(g, OBSERVATORY.x, hilltop(OBSERVATORY.x) + 3, 1.16);
    watcher(g, 1076, hilltop(1076) + 1.6, 1.1, coat);
  };

  const near = (g: Pen, t: number, moving: boolean) => {
    const q = (t / 6) * TAU;
    const s = seeded(33);
    if (!light) {
      for (let i = 0; i < 34; i++) {
        const x = 900 + s() * 530,
          y = 6 + s() * 124,
          a = 0.5 + 0.5 * Math.sin(q * (1 + (i % 3)) + i * 2.4);
        if (isOverLand(x, y)) continue;
        spark(g, x, y, 1.4 + a * 1.9, "#fff", 0.25 + a * 0.6);
      }
      if (!moving) return;
      meteor(g, (t - 0.2) / 1.5, 1240, 14, 180);
      meteor(g, (t - 6.4) / 1.2, 1010, 30, 110, 0.5);
      meteor(g, (t - 9.3) / 1.1, 1420, 60, 120, 0.36);
      if (own.shooting === "often") for (const [at, x, y, long] of SHOWER) meteor(g, (t - at) / 1.2, x, y, long);
    } else {
      // by day a small marker walks along the dashed path of the planets
      const a = Math.PI * (1.12 + 0.76 * (0.5 - 0.5 * Math.cos(q / 2))),
        c1 = Math.cos(-0.2),
        s1 = Math.sin(-0.2),
        ex = 236 * Math.cos(a),
        ey = 86 * Math.sin(a),
        X = 1180 + ex * c1 - ey * s1,
        Y = 124 + ex * s1 + ey * c1;
      g.fillStyle = ground;
      g.strokeStyle = tone(0.8, GO);
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(X, Y, 3, 0, TAU);
      g.fill();
      g.stroke();
      g.lineWidth = 0.8;
      g.beginPath();
      g.ellipse(X, Y, 6, 1.7, -0.4, 0, TAU);
      g.stroke();
      for (let i = 0; i < 16; i++) {
        const x = 900 + s() * 530,
          y = 6 + s() * 110,
          k = 0.5 + 0.5 * Math.sin(q * (1 + (i % 2)) + i * 2.4);
        if (isOverLand(x, y)) continue;
        spark(g, x, y, 1.2 + k * 1.6, tone(0.62, BL), 0.2 + k * 0.6);
      }
    }
  };

  return { far, near };
}
