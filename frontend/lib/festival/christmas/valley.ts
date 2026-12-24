import { SCENE, backdrop } from "../backdrop";
import { firs, pineInk } from "../firs";
import { TAU, glow, seeded, type Look, type Pen } from "../look";
import { snowInks } from "../snow";
import { putSprite, spriteOf } from "../sprite";
import { EVENING_LAMP, twilight } from "../twilight";
import { DAY_LAMP, LAMP_AT_DUSK, warmInk } from "./inks";
import { village } from "./village";

type Slope = (x: number) => number;

const CABIN_X = 1172;
/** Where the railway goes into the hill. */
const TUNNEL_X = 1228;
const TREE = { x: 1068, height: 140 };

/**
 * A snowed-in valley at the top of Home. The far slope carries a railway; the village and the trees stand in front of it, so
 * the train (drawn between `far` and `near`) passes behind them.
 */
export function valley(look: Look) {
  const { light, tone, hour, isLit } = look;
  const { aside, stamp, fadeLeft, sky, cloud, stars, mist } = backdrop(look);
  const { wash, fall } = twilight(look, 178);
  const { fir } = firs(look);
  const { snow, snowEdge } = snowInks(look);
  const warm = warmInk(look);
  const pine = pineInk(look);
  const W = SCENE.sheet;
  const r = seeded(8);

  const swell = (x: number, y0: number, amp: number, ph: number) =>
    y0 - Math.sin(x * 0.0058 + ph) * amp - Math.sin(x * 0.013 + ph * 2) * amp * 0.3;
  const vale: Slope = (x) => {
    const u = Math.min(1, Math.max(0, (962 - x) / 70));
    return u * u * (3 - 2 * u);
  };
  const farSlope: Slope = (x) => swell(x, 147, 8, 1.1) + vale(x) * 22;
  const nearSlope: Slope = (x) => swell(x, 167, 5, 3.4) + vale(x) * 11;

  /** Snow lying on the ground: bright along the crest, blue in the hollows, soft drifts and a little glitter. The near one (`k` 1) is brighter. */
  const hill = (c: Pen, f: Slope, k: 0 | 1) => {
    stamp(
      c,
      aside((g) => {
        const P = () => {
          g.beginPath();
          g.moveTo(700, 320);
          for (let x = 700; x <= W + 8; x += 4) g.lineTo(x, f(x));
          g.lineTo(W + 8, 320);
          g.closePath();
        };
        P();
        g.save();
        g.clip();
        const y0 = k ? 160 : 138,
          G = g.createLinearGradient(0, y0, 0, y0 + (k ? 92 : 50));
        if (light) {
          G.addColorStop(0, "#fff");
          G.addColorStop(k ? 0.3 : 0.4, "#fff");
          G.addColorStop(0.7, k ? "rgba(255,255,255,.35)" : tone(0.2, snowEdge));
          G.addColorStop(1, k ? "rgba(255,255,255,0)" : tone(0.2, snowEdge));
        } else {
          const b = [150, 176, 214];
          G.addColorStop(0, tone(k ? 0.62 : 0.34, snow));
          G.addColorStop(0.3, tone(k ? 0.46 : 0.26, snow));
          G.addColorStop(0.62, k ? "rgba(150,176,214,.2)" : tone(0.17, b));
          G.addColorStop(1, k ? "rgba(150,176,214,0)" : tone(0.12, b));
        }
        g.fillStyle = G;
        g.fillRect(700, 0, W, 320);
        g.strokeStyle = light ? "#fff" : tone(k ? 0.8 : 0.46, snow);
        for (const w of [2, 4, 7, 11]) {
          g.globalAlpha = 0.2;
          g.lineWidth = w * 1.6;
          g.beginPath();
          for (let x = 700; x <= W + 8; x += 4) g.lineTo(x, f(x));
          g.stroke();
        }
        g.globalAlpha = 1;
        const q = seeded(k ? 41 : 17);
        for (let i = 0; i < (k ? 26 : 18); i++) {
          const x = 790 + q() * 650,
            y = f(x) + 4 + q() * (k ? 26 : 16),
            w = 26 + q() * 60,
            d = 3 + q() * 5,
            G = g.createLinearGradient(0, y, 0, y + d * 1.6);
          const hi = light ? "255,255,255" : snow.join(),
            sh = light ? snowEdge.join() : "20,30,52";
          g.fillStyle = `rgba(${sh},${light ? 0.13 : 0.16})`;
          g.beginPath();
          g.moveTo(x - w / 2, y + d);
          g.quadraticCurveTo(x - w * 0.1, y - d * 0.4, x + w / 2, y + d);
          g.quadraticCurveTo(x, y + d * 1.9, x - w / 2, y + d);
          g.fill();
          G.addColorStop(0, `rgba(${hi},${light ? 1 : 0.3})`);
          G.addColorStop(1, `rgba(${hi},0)`);
          g.fillStyle = G;
          g.beginPath();
          g.moveTo(x - w / 2, y + d);
          g.quadraticCurveTo(x - w * 0.16, y - d * 1.1, x + w / 2, y + d);
          g.fill();
        }
        for (let i = 0; i < 60; i++) {
          const x = 790 + q() * 650,
            y = f(x) + 1 + q() * 30;
          g.fillStyle = light ? tone(0.5, snowEdge) : "#fff";
          g.globalAlpha = 0.2 + q() * 0.5;
          g.fillRect(x, y, 0.7, 0.7);
        }
        g.globalAlpha = 1;
        g.restore();
        g.strokeStyle = light ? tone(k ? 0.62 : 0.42, snowEdge) : tone(k ? 0.92 : 0.55, snow);
        g.lineWidth = k ? 0.9 : 0.7;
        g.beginPath();
        for (let x = 700; x <= W + 8; x += 4) g.lineTo(x, f(x));
        g.stroke();
        g.globalCompositeOperation = "destination-in";
        const m = g.createLinearGradient(776, 0, 1010, 0);
        for (let u = 0; u <= 1.001; u += 0.1) m.addColorStop(Math.min(1, u), `rgba(0,0,0,${u * u * (3 - 2 * u)})`);
        g.fillStyle = m;
        g.fillRect(0, 0, W + 8, 400);
        if (!k) {
          const v = g.createLinearGradient(0, 172, 0, 196);
          v.addColorStop(0, "#000");
          v.addColorStop(1, "transparent");
          g.fillStyle = v;
          g.fillRect(0, 0, W + 8, 400);
        }
      }),
    );
  };

  /** A drift against the foot of something, and its shadow. */
  const drift = (c: Pen, x: number, y: number, w: number, h: number) => {
    const b = y + h * 0.62;
    c.fillStyle = light ? `rgba(${snowEdge},.16)` : "rgba(14,22,40,.24)";
    c.beginPath();
    c.ellipse(x + w * 0.12, b + 0.6, w * 0.52, h * 0.26, 0, 0, TAU);
    c.fill();
    const G = c.createLinearGradient(0, y - h, 0, b + 1);
    G.addColorStop(0, light ? "#fff" : tone(0.84, snow));
    G.addColorStop(0.55, light ? "#fff" : tone(0.72, snow));
    G.addColorStop(1, light ? tone(0.07, snowEdge) : tone(0.62, snow));
    c.fillStyle = G;
    const crest = () => {
      c.moveTo(x - w / 2, b);
      c.bezierCurveTo(x - w * 0.36, y - h * 0.2, x - w * 0.2, y - h * 0.95, x - w * 0.04, y - h * 0.62);
      c.bezierCurveTo(x + w * 0.1, y - h * 1.05, x + w * 0.3, y - h * 0.35, x + w / 2, b);
    };
    c.beginPath();
    crest();
    c.quadraticCurveTo(x, b + h * 0.3, x - w / 2, b);
    c.fill();
    c.strokeStyle = light ? tone(0.3, snowEdge) : tone(0.95, snow);
    c.globalAlpha = light ? 0.7 : 0.45;
    c.lineWidth = 0.5;
    c.beginPath();
    crest();
    c.stroke();
    c.globalAlpha = 1;
  };

  const moon = (c: Pen) => {
    const sx = 880,
      sy = 66,
      mR = 35;
    const h = c.createRadialGradient(sx, sy, mR * 0.9, sx, sy, mR * 2.9);
    h.addColorStop(0, "rgba(238,230,206,.17)");
    h.addColorStop(1, "rgba(238,230,206,0)");
    c.fillStyle = h;
    c.fillRect(sx - 104, sy - 104, 208, 208);
    const mg = c.createLinearGradient(sx - mR, sy - mR, sx + mR, sy + mR);
    mg.addColorStop(0, tone(0.84, [240, 232, 210]));
    mg.addColorStop(1, tone(0.62, [232, 222, 200]));
    c.fillStyle = mg;
    c.beginPath();
    c.arc(sx, sy, mR, 0, TAU);
    c.fill();
    c.save();
    c.clip();
    const mq = seeded(14);
    for (const [x, y, R] of [
      [-12, -10, 10],
      [4, -17, 7],
      [11, -3, 9],
      [-17, 9, 7],
      [0, 11, 8],
      [17, 14, 5],
    ]) {
      c.fillStyle = tone(0.5, [214, 204, 184]);
      c.globalAlpha = 0.42;
      for (let k = 0; k < 3; k++) {
        c.beginPath();
        c.ellipse(sx + x + (mq() - 0.5) * 5, sy + y + (mq() - 0.5) * 4, R * (0.6 + mq() * 0.5), R * (0.5 + mq() * 0.4), mq() * 3, 0, TAU);
        c.fill();
      }
    }
    for (let k = 0; k < 30; k++) {
      const a = mq() * TAU,
        d = Math.sqrt(mq()) * mR;
      c.globalAlpha = 0.3;
      c.fillStyle = tone(mq() < 0.5 ? 0.5 : 0.95, [230, 220, 200]);
      c.beginPath();
      c.arc(sx + Math.cos(a) * d, sy + Math.sin(a) * d, 0.4 + mq() * 1.3, 0, TAU);
      c.fill();
    }
    c.restore();
    c.globalAlpha = 1;
  };

  /** Two ranges, with snow on the lit side of each peak and blue on the other. */
  const mountains = (c: Pen) => {
    stamp(
      c,
      aside((g) => {
        const ranges: [number[][], number, number, number][] = [
          [
            [
              [800, 150],
              [858, 118],
              [884, 126],
              [934, 92],
              [962, 106],
              [1004, 74],
              [1034, 96],
              [1062, 88],
              [1112, 112],
              [1158, 84],
              [1190, 100],
              [1240, 66],
              [1284, 96],
              [1320, 84],
              [1372, 108],
              [1448, 80],
            ],
            light ? 0.13 : 0.1,
            light ? 0.75 : 0.24,
            5,
          ],
          [
            [
              [800, 154],
              [846, 140],
              [900, 120],
              [930, 130],
              [984, 108],
              [1024, 126],
              [1076, 116],
              [1128, 134],
              [1184, 112],
              [1226, 128],
              [1296, 110],
              [1352, 130],
              [1448, 116],
            ],
            light ? 0.2 : 0.14,
            light ? 0.85 : 0.3,
            9,
          ],
        ];
        for (const [pts, a, sn, sd] of ranges) {
          const q = seeded(sd),
            K = light ? [96, 128, 172] : [140, 162, 206],
            ridge: number[][] = [];
          for (let i = 0; i < pts.length - 1; i++) {
            const [x0, y0] = pts[i],
              [x1, y1] = pts[i + 1],
              n = 7;
            for (let k = 0; k < n; k++) {
              const u = k / n;
              ridge.push([x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + (k ? (q() - 0.5) * 5 : 0)]);
            }
          }
          ridge.push(pts[pts.length - 1]);
          const P = () => {
            g.beginPath();
            g.moveTo(800, 170);
            ridge.forEach(([x, y]) => g.lineTo(x, y));
            g.lineTo(1448, 170);
            g.closePath();
          };
          P();
          const G = g.createLinearGradient(0, 70, 0, 158);
          G.addColorStop(0, tone(a * 1.7, K));
          G.addColorStop(1, tone(a * 0.35, K));
          g.fillStyle = G;
          g.fill();
          g.save();
          P();
          g.clip();
          for (let i = 1; i < pts.length - 1; i++) {
            const [x, y] = pts[i];
            if (y > pts[i - 1][1] || y > pts[i + 1][1]) continue;
            const h = (light ? 20 : 24) + q() * 12;
            g.fillStyle = light ? `rgba(255,255,255,${sn})` : tone(sn, snow);
            g.beginPath();
            g.moveTo(x, y - 3);
            let X = x - h * 1.15;
            g.lineTo(X, y + h * 0.8);
            for (let k = 0; k < 6; k++) {
              X += h * 0.2;
              g.lineTo(X, y + h * (0.5 + q() * 0.5) * (k % 2 ? 1 : 0.62));
            }
            g.lineTo(x + h * 0.1, y + h * 0.5);
            g.closePath();
            g.fill();
            g.fillStyle = tone(a * 1.5, K);
            g.globalAlpha = 0.7;
            g.beginPath();
            g.moveTo(x, y - 3);
            g.lineTo(x + h * 1.3, y + h);
            g.lineTo(x + h * 0.7, y + h * 0.8);
            g.lineTo(x + h * 0.14, y + h * 0.5);
            g.fill();
            g.globalAlpha = 1;
          }
          g.restore();
          mist(g, 146, 20, light ? 0.75 : 0.6);
        }
        fadeLeft(g, 800, 980);
      }),
    );
  };

  /** How large the railway is at x: it comes towards the reader as it goes right. `trackX` turns metres of track into x. */
  const near0 = 0.34;
  const nearer = 0.3 / 480;
  const scaleAt = (x: number) => near0 + nearer * (x - 776);
  const trackX = (metres: number) => 776 + ((Math.exp(nearer * metres) - 1) * near0) / nearer;
  const trackEnd = Math.log(1 + ((TUNNEL_X + 8 - 776) * nearer) / near0) / nearer;
  const rail: Slope = (x) => swell(Math.max(x, 955), 147, 8, 1.1) + 3.4 - Math.max(0, 955 - x) * 0.012;

  /** Rails, sleepers and snow on the far slope, and a tall viaduct across the valley: slim piers, small arches, snow along the parapet. */
  const railway = (c: Pen) => {
    const mouth = TUNNEL_X,
      sc = scaleAt,
      toX = trackX;
    const fa = (x: number) => Math.min(1, Math.max(0, (x - 776) / 80)),
      stone = (k: number) => (light ? tone(k, [128, 124, 132]) : tone(k * 0.62, [164, 174, 198]));
    stamp(
      c,
      aside((g) => {
        const X1 = 985,
          y = rail,
          W0 = 19;
        g.fillStyle = stone(0.4);
        g.beginPath();
        g.moveTo(776, y(776) + 1);
        g.lineTo(X1, y(X1) + 1);
        g.lineTo(X1, y(X1) + 44);
        g.lineTo(776, y(776) + 44);
        g.closePath();
        const A: number[][] = [];
        for (let w = 2; toX(w + W0) < X1; w += W0) {
          const x0 = toX(w),
            x1 = toX(w + W0),
            cx = (x0 + x1) / 2,
            R = (x1 - x0) * 0.37,
            cy = y(cx) + (3.4 * sc(cx)) / 0.5 + R;
          A.push([cx, cy, R]);
          g.moveTo(cx - R, cy + 50);
          g.lineTo(cx - R, cy);
          g.arc(cx, cy, R, Math.PI, TAU);
          g.lineTo(cx + R, cy + 50);
          g.closePath();
        }
        g.fill("evenodd");
        g.strokeStyle = stone(0.66);
        g.lineWidth = 0.35;
        g.beginPath();
        for (const [cx, cy, R] of A) {
          g.moveTo(cx - R, cy + 50);
          g.lineTo(cx - R, cy);
          g.arc(cx, cy, R, Math.PI, TAU);
        }
        g.stroke();
        g.strokeStyle = light ? "#fff" : tone(0.7, snow);
        g.lineWidth = 0.9;
        g.beginPath();
        for (let x = 776; x < X1; x += 3) g.lineTo(x, y(x) + 2.1 + 0.25 * Math.sin(x * 0.7));
        g.stroke();
        g.globalCompositeOperation = "destination-in";
        let m = g.createLinearGradient(778, 0, 880, 0);
        m.addColorStop(0, "rgba(0,0,0,0)");
        m.addColorStop(1, "#000");
        g.fillStyle = m;
        g.fillRect(SCENE.left, 0, W, 300);
        m = g.createLinearGradient(0, 150, 0, 184);
        m.addColorStop(0, "#000");
        m.addColorStop(1, "rgba(0,0,0,.12)");
        g.fillStyle = m;
        g.fillRect(SCENE.left, 0, W, 300);
      }),
    );
    for (let x = 776; x < mouth + 10; x += 2) {
      const k = sc(x);
      c.globalAlpha = fa(x) * 0.9;
      c.strokeStyle = light ? tone(0.4, [120, 112, 112]) : tone(0.24, [150, 160, 180]);
      c.lineWidth = 2 * k;
      c.beginPath();
      c.moveTo(x, rail(x) + 0.5);
      c.lineTo(x + 2, rail(x + 2) + 0.5);
      c.stroke();
      if (x > 960) {
        c.strokeStyle = light ? "#fff" : tone(0.6, snow);
        c.lineWidth = 0.9;
        c.beginPath();
        c.moveTo(x, rail(x) + 1.8);
        c.lineTo(x + 2, rail(x + 2) + 1.8);
        c.stroke();
      }
    }
    for (let w = 0; toX(w) < mouth + 8; w += 4.2) {
      const x = toX(w);
      c.globalAlpha = fa(x) * 0.8;
      c.strokeStyle = light ? tone(0.6, [96, 78, 68]) : tone(0.42, [170, 160, 160]);
      c.lineWidth = 0.5;
      c.beginPath();
      c.moveTo(x, rail(x) - 0.1);
      c.lineTo(x + 0.2, rail(x) + 1);
      c.stroke();
    }
    for (let x = 776; x < mouth + 8; x += 3) {
      c.globalAlpha = fa(x);
      c.strokeStyle = light ? tone(0.66, [84, 96, 118]) : tone(0.8, [206, 218, 238]);
      c.lineWidth = 0.42;
      c.beginPath();
      c.moveTo(x - 0.2, rail(x) - 0.1);
      c.lineTo(x + 3.2, rail(x + 3) - 0.1);
      c.stroke();
    }
    c.globalAlpha = 1;
  };

  const tunnel = (c: Pen) => {
    const mouth = TUNNEL_X;
    const y = rail(mouth) + 2.6;
    c.fillStyle = light ? tone(0.5, [128, 124, 132]) : tone(0.3, [164, 174, 198]);
    c.beginPath();
    c.moveTo(mouth - 1.5, y);
    c.lineTo(mouth - 1.5, y - 9);
    c.quadraticCurveTo(mouth + 1, y - 12, mouth + 4, y - 12);
    c.lineTo(mouth + 4, y);
    c.fill();
    const G = c.createLinearGradient(0, y - 22, 0, y + 16);
    if (light) {
      G.addColorStop(0, "#fff");
      G.addColorStop(1, tone(0.16, snowEdge));
    } else {
      G.addColorStop(0, tone(0.46, snow));
      G.addColorStop(1, tone(0.2, snow));
    }
    c.fillStyle = G;
    c.beginPath();
    c.moveTo(mouth + 1, y + 20);
    c.lineTo(mouth + 1, y - 9);
    c.bezierCurveTo(mouth + 14, y - 19, mouth + 38, y - 24, mouth + 64, y - 19);
    c.bezierCurveTo(mouth + 96, y - 13, mouth + 118, y - 4, mouth + 160, y + 2);
    c.lineTo(mouth + 160, y + 20);
    c.fill();
    c.strokeStyle = light ? tone(0.42, snowEdge) : tone(0.62, snow);
    c.lineWidth = 0.6;
    c.beginPath();
    c.moveTo(mouth - 1.8, y - 9);
    c.bezierCurveTo(mouth + 14, y - 19, mouth + 38, y - 24, mouth + 64, y - 19);
    c.bezierCurveTo(mouth + 96, y - 13, mouth + 118, y - 4, mouth + 160, y + 2);
    c.stroke();
    for (const [x, h] of [
      [1262, 16],
      [1275, 20],
      [1290, 14],
      [1306, 18],
      [1326, 15],
    ])
      fir(c, r, x, y - 17 + Math.max(0, x - 1290) * 0.2, h, light ? 0.24 : 0.24, false);
  };

  /** Logs, a lit window and door, snow on the roof, a stone chimney. */
  const cabin = (c: Pen) => {
    const X = CABIN_X,
      Y = nearSlope(CABIN_X) + 4,
      log = light ? [122, 88, 62] : [156, 120, 94],
      w = 52,
      hh = 20;
    c.save();
    c.translate(X, Y);
    c.fillStyle = tone(light ? 0.4 : 0.26, log);
    c.fillRect(-w / 2, -hh, w, hh);
    c.beginPath();
    c.moveTo(-w / 2, -hh);
    c.lineTo(-w / 2 + 11, -hh - 15);
    c.lineTo(-w / 2 + 22, -hh);
    c.fill();
    c.strokeStyle = tone(light ? 0.66 : 0.46, log);
    c.lineWidth = 0.6;
    c.beginPath();
    for (let y = -3; y > -hh; y -= 3.2) {
      c.moveTo(-w / 2 - 1.4, y);
      c.lineTo(w / 2 + 1.4, y);
    }
    for (let k = 1; k < 4; k++) {
      c.moveTo(-w / 2 + 11 - (4 - k) * 2.6, -hh - 15 + (4 - k) * 3.6);
      c.lineTo(-w / 2 + 11 + (4 - k) * 2.6, -hh - 15 + (4 - k) * 3.6);
    }
    c.moveTo(-w / 2 + 22, 0);
    c.lineTo(-w / 2 + 22, -hh);
    c.stroke();
    for (let y = -1.6; y > -hh; y -= 3.2)
      for (const q of [-w / 2 - 1, w / 2 + 1]) {
        c.fillStyle = tone(light ? 0.55 : 0.4, log);
        c.beginPath();
        c.arc(q, y, 1.5, 0, TAU);
        c.fill();
        c.lineWidth = 0.3;
        c.stroke();
      }
    c.fillStyle = tone(light ? 0.46 : 0.36);
    c.fillRect(12, -hh - 28, 7, 20);
    c.fillStyle = tone(light ? 0.6 : 0.26);
    c.fillRect(16.8, -hh - 28, 2.2, 20);
    c.strokeStyle = tone(light ? 0.72 : 0.54);
    c.lineWidth = 0.4;
    c.beginPath();
    for (let k = 0; k < 7; k++) {
      c.moveTo(12, -hh - 25.4 + k * 2.6);
      c.lineTo(19, -hh - 25.4 + k * 2.6);
      c.moveTo(14 + (k % 2) * 2.4, -hh - 25.4 + k * 2.6);
      c.lineTo(14 + (k % 2) * 2.4, -hh - 22.8 + k * 2.6);
    }
    c.stroke();
    c.fillStyle = tone(light ? 0.5 : 0.42);
    c.fillRect(11, -hh - 28.6, 9, 2.2);
    c.fillStyle = tone(light ? 1 : 0.78, snow);
    c.strokeStyle = light ? tone(0.5, snowEdge) : tone(0.9, snow);
    c.beginPath();
    c.moveTo(10.4, -hh - 28);
    c.bezierCurveTo(10.8, -hh - 32, 19.8, -hh - 32.4, 20.6, -hh - 28);
    c.quadraticCurveTo(15.5, -hh - 27.2, 10.4, -hh - 28);
    c.fill();
    c.stroke();
    /* the roof, with snow to its eaves */ c.beginPath();
    c.moveTo(-w / 2 + 9.6, -hh - 18.4);
    c.quadraticCurveTo(4, -hh - 19.6, w / 2 - 6, -hh - 17.6);
    c.quadraticCurveTo(w / 2 + 1, -hh - 10, w / 2 + 5, -hh + 0.6);
    c.quadraticCurveTo(w / 2 - 2, -hh + 2.4, w / 2 - 9, -hh + 0.8);
    c.quadraticCurveTo(6, -hh + 2.6, -w / 2 + 23, -hh + 1.2);
    c.quadraticCurveTo(-w / 2 + 17, -hh - 8, -w / 2 + 11, -hh - 14.4);
    c.quadraticCurveTo(-w / 2 + 5, -hh - 7, -w / 2 - 2.6, -hh + 1.6);
    c.quadraticCurveTo(-w / 2 - 5.4, -hh + 0.6, -w / 2 - 4, -hh - 1.6);
    c.quadraticCurveTo(-w / 2 + 3, -hh - 10, -w / 2 + 9.6, -hh - 18.4);
    c.fillStyle = tone(light ? 1 : 0.68, snow);
    c.fill();
    c.strokeStyle = light ? tone(0.5, snowEdge) : tone(0.9, snow);
    c.lineWidth = 0.5;
    c.stroke();
    c.strokeStyle = light ? tone(0.4, snowEdge) : tone(0.5, snow);
    c.lineWidth = 0.7;
    c.beginPath();
    for (const [q, l] of [
      [-1, 2.4],
      [3, 3.6],
      [7, 2],
      [12, 3],
      [17, 4.2],
      [22, 2.2],
      [27, 2.8],
    ]) {
      c.moveTo(q, -hh + 1.4);
      c.lineTo(q, -hh + 1.4 + l);
    }
    c.stroke();
    const pane = (x: number, y: number, w: number, h: number) => {
      const on = isLit(x);
      if (on && light) glow(c, x + w / 2, y + h / 2, 13, EVENING_LAMP, 0.6);
      c.fillStyle = light ? (on ? LAMP_AT_DUSK : DAY_LAMP) : on ? tone(0.95, warm) : tone(0.16, [140, 168, 214]);
      c.fillRect(x, y, w, h);
      c.strokeStyle = tone(light ? 0.8 : 0.34, log);
      c.lineWidth = 0.7;
      c.strokeRect(x, y, w, h);
      c.beginPath();
      c.moveTo(x + w / 2, y);
      c.lineTo(x + w / 2, y + h);
      c.moveTo(x, y + h / 2);
      c.lineTo(x + w, y + h / 2);
      c.stroke();
      c.fillStyle = tone(light ? 1 : 0.75, snow);
      c.fillRect(x - 0.8, y + h + 0.2, w + 1.6, 1.1);
    };
    pane(2, -14.4, 7, 7);
    pane(15, -14.4, 7, 7);
    pane(-w / 2 + 8.6, -hh - 7.4, 4.8, 4.6);
    c.fillStyle = tone(light ? 0.72 : 0.44, log);
    c.fillRect(-w / 2 + 7, -12.4, 8, 12.4);
    c.strokeStyle = tone(light ? 0.9 : 0.66, log);
    c.lineWidth = 0.4;
    c.beginPath();
    for (let k = 1; k < 4; k++) {
      c.moveTo(-w / 2 + 7 + k * 2, -12.4);
      c.lineTo(-w / 2 + 7 + k * 2, 0);
    }
    c.stroke();
    c.strokeStyle = tone(0.7, pine);
    c.lineWidth = 1.1;
    c.beginPath();
    c.arc(-w / 2 + 11, -8.4, 1.9, 0, TAU);
    c.stroke();
    c.fillStyle = tone(0.9, [214, 70, 70]);
    c.beginPath();
    c.arc(-w / 2 + 11, -6.4, 0.7, 0, TAU);
    c.fill();
    c.restore();
    drift(c, X - 24, Y + 1, 14, 4);
    drift(c, X + 23, Y + 1, 17, 4.6);
    drift(c, X + 2, Y + 1.4, 20, 2.6);
  };

  const windowLight = (c: Pen) => {
    const X = CABIN_X,
      Y = nearSlope(CABIN_X) + 4;
    const wl = c.createRadialGradient(X + 12, Y + 2, 1, X + 12, Y + 2, 30);
    wl.addColorStop(0, `rgba(${light ? EVENING_LAMP : warm},${(light ? 0.22 : 0.3) * hour.lamps})`);
    wl.addColorStop(1, `rgba(${light ? EVENING_LAMP : warm},0)`);
    c.save();
    c.translate(0, Y * 0.62);
    c.scale(1, 0.38);
    c.fillStyle = wl;
    c.fillRect(X - 22, Y - 30, 70, 64);
    c.restore();
  };

  const tx = TREE.x,
    th = TREE.height,
    tb = nearSlope(tx) + 5;
  /** Garlands and glass balls on the big tree. */
  const trimTree = (c: Pen) => {
    const gar = (u: number) => {
      const y = tb - th + u * (th * 0.93),
        h2 = th * 0.27 * u ** 0.84;
      return [y, h2];
    };
    c.lineWidth = 0.55;
    c.strokeStyle = tone(light ? 0.55 : 0.7, warm);
    for (let k = 0; k < 7; k++) {
      const u = 0.2 + k * 0.115,
        [y, h2] = gar(u);
      c.globalAlpha = 0.6;
      c.beginPath();
      c.moveTo(tx - h2 * 0.86, y + 1);
      c.quadraticCurveTo(tx + h2 * 0.1, y + h2 * 0.62 + 3, tx + h2 * 0.86, y + 5);
      c.stroke();
    }
    c.globalAlpha = 1;
    const o = seeded(27);
    for (let i = 0; i < 26; i++) {
      const u = 0.2 + o() * 0.76,
        [y, h2] = gar(u),
        X = tx + (o() - 0.5) * 1.7 * h2,
        k = [
          [226, 96, 92],
          [240, 190, 96],
          [150, 190, 226],
        ][i % 3],
        R = 1.5 + o() * 0.7;
      c.fillStyle = tone(light ? 0.72 : 0.62, light ? k.map((v) => v * 0.8) : k);
      c.beginPath();
      c.arc(X, y + 4, R, 0, TAU);
      c.fill();
      c.fillStyle = "#fff";
      c.globalAlpha = 0.7;
      c.beginPath();
      c.arc(X - R * 0.35, y + 4 - R * 0.35, R * 0.26, 0, TAU);
      c.fill();
      c.globalAlpha = 1;
    }
  };

  /** The clear sky after midnight: many more small stars, thickest along a slanting band. */
  const deepSky = (g: Pen) => {
    const q = seeded(91);
    for (let i = 0; i < 260; i++) {
      const along = q();
      const across = (q() + q() + q()) / 1.5 - 1;
      const x = 800 + along * 560;
      const y = 108 - along * 96 + across * 46;
      if (y < 2 || y > 120) continue;
      g.globalAlpha = (0.3 + q() * 0.6) * Math.min(1, (x - 790) / 120);
      g.fillStyle = tone(0.75, q() < 0.2 ? [250, 214, 170] : [206, 220, 250]);
      g.beginPath();
      g.arc(x, y, 0.38 + q() ** 3 * 0.8, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  const far = (c: Pen) => {
    if (light) {
      stamp(c, sky([176, 208, 238], 0.62));
      wash(c);
      cloud(c, 1180, 34, 58);
      cloud(c, 1000, 30, 40);
      cloud(c, 1248, 58, 34);
    } else {
      wash(c);
      if (hour.isLate) deepSky(c);
      moon(c);
      // A coloured sky is too bright for most of them.
      stars(c, Math.round(46 - hour.warm * 30));
    }
    mountains(c);
    for (let x = 985; x < 1430; x += 8 + r() * 9) fir(c, r, x, farSlope(x) + 2, 13 + r() * 17, light ? 0.15 : 0.17, false);
    hill(c, farSlope, 0);
    railway(c);
    fall(c);
  };

  const homes = village(look, nearSlope);
  const near = (c: Pen) => {
    stamp(
      c,
      aside((g) => {
        mist(g, 150, 17, light ? 0.42 : 0.36);
        fadeLeft(g, 780, 900);
      }),
    );
    tunnel(c);
    for (const [x, h] of [
      [940, 46],
      [962, 70],
      [1336, 62],
      [1404, 78],
    ])
      fir(c, r, x, nearSlope(x) + 4, h, light ? 0.36 : 0.34);

    fir(c, r, tx, tb, th, light ? 0.5 : 0.44);
    hill(c, nearSlope, 1);
    for (const [x, w] of [
      [946, 22],
      [963, 30],
      [1336, 28],
      [1404, 32],
      [tx, 58],
    ])
      drift(c, x, nearSlope(x) + 2.2, w * 1.1, x === tx ? 6 : 5);
    homes.draw(c);
    cabin(c);
    windowLight(c);
    trimTree(c);
    fall(c);
  };

  const lit = [
    [962, 70],
    [1336, 62],
    [1404, 78],
  ].map(([x, h]) => [x, h, nearSlope(x) + 4]);
  /** Every bulb on the trees: where it hangs, when in the round it is brightest, and its size. The big tree's are larger. */
  const hung = Array.from({ length: 23 }, (_, i) => {
    const u = 0.15 + (i / 23) * 0.8;
    return { x: tx + Math.sin(i * 2.4) * th * 0.245 * u ** 0.84, y: tb - th + 3 + u * (th * 0.93), phase: i * 1.9, size: 1 };
  });
  if (hour.isEvening)
    for (const [x, h, b] of lit)
      for (let i = 0; i < h / 3.4; i++) {
        const u = 0.16 + (i / (h / 3.4)) * 0.78;
        hung.push({ x: x + Math.sin(i * 2.4 + x) * h * 0.23 * u ** 0.84, y: b - h + 2 + u * h * 0.93, phase: i * 1.9 + x, size: 0.75 });
      }
  // By day the big tree's are on too, but do not shine.
  const bulbs = light ? hung : hung.filter((_, i) => isLit(i));
  const bulbAt = (share: number, halo: number) => (g: Pen) => {
    g.fillStyle = `rgba(${warm},${halo})`;
    g.beginPath();
    g.arc(0, 0, 3.4, 0, TAU);
    g.fill();
    g.fillStyle = light ? tone(share, warm) : `rgb(${warm.map((v) => Math.round(v * share))})`;
    g.beginPath();
    g.arc(0, 0, 1.15, 0, TAU);
    g.fill();
  };
  const dimBulb = spriteOf(4, look.dpr * 2, bulbAt(0.8, 0.12));
  const brightBulb = spriteOf(4, look.dpr * 2, (g) => {
    bulbAt(1, 0.11)(g);
    if (light) return;
    g.fillStyle = "rgba(255,255,255,.8)";
    g.beginPath();
    g.arc(0, 0, 0.5, 0, TAU);
    g.fill();
  });

  /** The trees' lights as they are at their dimmest, the glow around them and the star: all that stays the same. */
  const lightTrees = (c: Pen) => {
    const pool = (x: number, y: number, from: number, R: number, alpha: number) => {
      const G = c.createRadialGradient(x, y, from, x, y, R);
      G.addColorStop(0, `rgba(${light ? EVENING_LAMP : warm},${alpha})`);
      G.addColorStop(1, `rgba(${light ? EVENING_LAMP : warm},0)`);
      c.fillStyle = G;
      c.fillRect(x - R, y - R, R * 2, R * 2);
    };
    if (hour.isEvening) {
      pool(tx, tb - th * 0.45, 4, 90, 0.12 * hour.lamps);
      for (const [x, h, b] of lit) pool(x, b - h * 0.4, 2, h * 0.7, 0.07 * hour.lamps);
    }
    for (const { x, y, size } of bulbs) putSprite(c, dimBulb, x, y, size);
    const sy = tb - th - 3;
    for (let j = 0; j < 10; j++) {
      const a = (j * TAU) / 10 - Math.PI / 2,
        b = ((j + 1) * TAU) / 10 - Math.PI / 2,
        R = j % 2 ? 2.3 : 5.6,
        Q = j % 2 ? 5.6 : 2.3;
      c.fillStyle = light ? (j % 2 ? "#c98a1a" : "#e9b04a") : j % 2 ? "#e7b65f" : "#ffe2a0";
      c.beginPath();
      c.moveTo(tx, sy);
      c.lineTo(tx + Math.cos(a) * R, sy + Math.sin(a) * R);
      c.lineTo(tx + Math.cos(b) * Q, sy + Math.sin(b) * Q);
      c.fill();
    }
  };
  /** What changes: each bulb brightens in its own time, and the star's rays with them. */
  const twinkle = (c: Pen, q: number) => {
    for (const { x, y, phase, size } of bulbs) {
      c.globalAlpha = 0.5 + 0.5 * Math.sin(q * 2 + phase);
      putSprite(c, brightBulb, x, y, size);
    }
    c.globalAlpha = 1;
    const sy = tb - th - 3;
    c.strokeStyle = `rgba(${warm},${0.34 + 0.14 * Math.sin(q * 2)})`;
    c.lineWidth = 0.5;
    c.beginPath();
    for (let j = 0; j < 8; j++) {
      const a = (j * TAU) / 8,
        R = j % 2 ? 8 : 12.5;
      c.moveTo(tx + Math.cos(a) * 6, sy + Math.sin(a) * 6);
      c.lineTo(tx + Math.cos(a) * R, sy + Math.sin(a) * R);
    }
    c.stroke();
  };

  const puff = spriteOf(1, 24, (g) => {
    const ink = light ? "150,162,180" : "190,202,220";
    const G = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    G.addColorStop(0, `rgba(${ink},1)`);
    G.addColorStop(1, `rgba(${ink},0)`);
    g.fillStyle = G;
    g.fillRect(-1, -1, 2, 2);
  });
  const PUFFS = 16;
  /** Smoke from a chimney whose top is at x, y, drifting to the right as it thins out. */
  const smokeFrom = (c: Pen, t: number, q: number, x: number, y: number, size: number) => {
    for (let i = 0; i < PUFFS; i++) {
      const p = (i / PUFFS + t / 6) % 1;
      c.globalAlpha = Math.min(1, p * 14) * (1 - p) ** 1.3 * (light ? 0.5 : 0.42);
      putSprite(c, puff, x + (p * 12 + Math.sin(p * 5 + q) * 4 * p) * size, y - p * 50 * size, (2.6 + p * 8.5) * size);
    }
    c.globalAlpha = 1;
  };
  const chimneySmoke = (c: Pen, t: number, q: number) => {
    smokeFrom(c, t, q, 1187.5, nearSlope(CABIN_X) - 47, 1);
    homes.fires.forEach(({ x, y }, i) => smokeFrom(c, t + i * 1.7, q + i, x, y, 0.7));
  };

  return { far, near, lightTrees, twinkle, chimneySmoke, track: { rail, scaleAt, trackX, trackEnd, mouth: TUNNEL_X } };
}
