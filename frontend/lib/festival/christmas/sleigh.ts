import { TAU, seeded, type Look, type Pen } from "../look";

/** Seconds from one ride to the next, and how much of them it is in sight. */
const EVERY = 12;
const RIDES = 0.8;
/** Its way over the sheet: low and close over the railway, up past the moon, then away behind the big tree. */
const WAY = [[752, 134], [842, 132], [866, 44], [1140, 20]];
/** Its size where it begins, and how many times smaller distance has made it at the end. */
const CLOSE = 1.7;
const SHRINKS = 4;
/** Where on its way it is past the front trees. */
const BEYOND = 0.5;

/** A point of the way. `s` is how far along it is, from 0 to 1. */
function wayAt(s: number): [number, number] {
  const n = 1 - s;
  const [x, y] = [0, 1].map((i) => n * n * n * WAY[0][i] + 3 * n * n * s * WAY[1][i] + 3 * n * s * s * WAY[2][i] + s * s * s * WAY[3][i]);
  return [x, y];
}
const sizeAt = (s: number) => CLOSE / (1 + (SHRINKS - 1) * s);
/** It flies at one speed, so the further off it is the slower it moves over the sky: where it is after a share `u` of the ride. */
function alongAt(u: number): number {
  const k = SHRINKS - 1;
  return (Math.sqrt(1 + 2 * k * (1 + k / 2) * Math.max(0, u)) - 1) / k;
}

/**
 * Santa's sleigh. It comes by close to the ground, climbs in a curve and flies off, smaller, slower and fainter all the way.
 * `where` is the layer it is drawn in: in front of the trees at first, behind them once it is beyond them.
 */
export function sleighRide(look: Look) {
  const { light, tone } = look;

  /** `rot` is the way it climbs, `S` its size, `a` how clearly it shows, `q` where the gallop is, and `turned` how long it looks from behind. */
  const sleigh = (g: Pen, x: number, y: number, rot: number, S: number, a: number, q: number, turned: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.scale(S * turned, S);
    g.globalAlpha = a;
    g.lineCap = g.lineJoin = "round";
    const D = light ? tone(0.74, [112, 80, 60]) : tone(0.4, [150, 112, 86]),
      HI = light ? tone(0.4, [150, 116, 92]) : tone(0.82, [222, 196, 164]),
      RD = light ? "#a02c36" : tone(0.62, [214, 66, 66]),
      RH = light ? "#c9525a" : tone(0.86, [240, 120, 108]),
      GO = light ? "#a87a28" : tone(0.86, [246, 206, 122]),
      W1 = light ? "#fff" : tone(0.92, [240, 242, 248]);
    const deer = (X: number, Y: number, ph: number, lead: boolean) => {
      const h = Math.sin(q * 6 + ph),
        h2 = Math.sin(q * 6 + ph + 0.9);
      g.save();
      g.translate(X, Y);
      g.rotate(-0.05 - h * 0.07);
      g.strokeStyle = g.fillStyle = D;
      /* legs: gathered, then stretched */ g.lineWidth = 0.55;
      g.beginPath();
      for (const [k, o] of [
        [h, 0],
        [h2, 0.7],
      ]) {
        g.moveTo(3.4 - o, 0.2);
        g.quadraticCurveTo(5.6 + k * 1.6 - o, 0.4 - k * 0.3, 6.6 + k * 2 - o, 1.7 - k * 0.9);
        g.lineTo(8 + k * 3.2 - o - (1 - k) * 1.6, 3.4 - k * 1.9);
        g.moveTo(-4.4 + o, -0.2);
        g.quadraticCurveTo(-6 - k * 1.2 + o, 0.6, -6.8 - k * 1.8 + o, 1.6 - k * 0.2);
        g.lineTo(-8 - k * 3 + o + (1 - k) * 1.4, 3.6 - k * 1.2);
      }
      g.stroke();
      g.beginPath();
      g.moveTo(-5.4, -1);
      g.bezierCurveTo(-3.4, -2.5, 0.4, -1.7, 3, -2.2);
      g.bezierCurveTo(4.6, -3, 5.2, -4.8, 6.1, -6.6);
      g.quadraticCurveTo(6.8, -7.6, 8, -7.2);
      g.lineTo(10.4, -5.9);
      g.quadraticCurveTo(10.5, -5.2, 9.6, -5.2);
      g.lineTo(7.8, -5.2);
      g.bezierCurveTo(6.8, -3.2, 6, -0.9, 4.2, 0.7);
      g.bezierCurveTo(2, 1.2, -2, -0.2, -4, 0.5);
      g.bezierCurveTo(-5.6, 0.9, -6.2, -0.2, -5.4, -1);
      g.fill();
      g.beginPath();
      g.moveTo(-5.4, -0.9);
      g.quadraticCurveTo(-6.8, -1.9, -6.4, -0.4);
      g.fill();
      g.strokeStyle = HI;
      g.lineWidth = 0.3;
      g.beginPath();
      g.moveTo(-5, -1.3);
      g.bezierCurveTo(-3.2, -2.5, 0.4, -1.8, 3, -2.3);
      g.bezierCurveTo(4.6, -3.1, 5.2, -4.9, 6.1, -6.6);
      g.stroke();
      /* antlers */ g.strokeStyle = light ? D : HI;
      g.lineWidth = 0.34;
      g.beginPath();
      for (const o of [0, 0.9]) {
        g.moveTo(6.9 + o, -7.2);
        g.bezierCurveTo(5.4 + o, -8.4, 4.2 + o, -10.4, 5.4 + o, -12.8);
        g.moveTo(5.4 + o, -8.8);
        g.quadraticCurveTo(6.8 + o, -9.6, 7 + o, -10.9);
        g.moveTo(4.9 + o, -10.3);
        g.quadraticCurveTo(6.2 + o, -11, 6.5 + o, -12.4);
      }
      g.moveTo(6.4, -6.9);
      g.lineTo(5, -6.7);
      g.stroke();
      /* harness with a bell */ g.strokeStyle = RH;
      g.lineWidth = 0.45;
      g.beginPath();
      g.moveTo(3, -2.2);
      g.quadraticCurveTo(4.6, -1.2, 4.4, 0.6);
      g.moveTo(0.2, -1.8);
      g.lineTo(0.4, 0.2);
      g.stroke();
      g.fillStyle = GO;
      g.beginPath();
      g.arc(4.7, 0.7, 0.42, 0, TAU);
      g.fill();
      if (lead) {
        if (!light) {
          const G = g.createRadialGradient(10.5, -5.6, 0, 10.5, -5.6, 3.6);
          G.addColorStop(0, "rgba(255,104,88,.7)");
          G.addColorStop(1, "rgba(255,104,88,0)");
          g.fillStyle = G;
          g.fillRect(6, -10, 9, 9);
        }
        g.fillStyle = light ? "#d0303a" : "#ff7a68";
        g.beginPath();
        g.arc(10.4, -5.6, 0.6, 0, TAU);
        g.fill();
      }
      g.restore();
    };
    const P = [
        [47, -3],
        [34, -1.6],
        [21, -0.4],
        [8, 0.5],
      ],
      b = (i: number) => Math.sin(q * 3 - i * 0.8) * 0.6;
    g.strokeStyle = GO;
    g.lineWidth = 0.3;
    g.globalAlpha = a * 0.75;
    g.beginPath();
    g.moveTo(-8, -4.4);
    g.quadraticCurveTo(-2, -1.6, P[3][0], P[3][1] - 1.6 + b(3));
    for (let i = 2; i >= 0; i--) g.lineTo(P[i][0] + 0.4, P[i][1] - 1.7 + b(i));
    g.moveTo(-6, 0.4);
    for (let i = 3; i >= 0; i--) g.lineTo(P[i][0] + 0.4, P[i][1] + 0.1 + b(i));
    g.stroke();
    g.globalAlpha = a;
    for (const [i, [X, Y]] of P.entries()) deer(X, Y + b(i), i * 1.5, i === 0);
    g.save();
    g.translate(-15, b(4) * 0.8);
    /* runners */ g.strokeStyle = GO;
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(-10, 5.6);
    g.quadraticCurveTo(-11.4, 5.4, -11, 4.4);
    g.moveTo(-10, 5.6);
    g.lineTo(6, 5.6);
    g.bezierCurveTo(10.6, 5.4, 12.4, 2.4, 10.8, 0.6);
    g.bezierCurveTo(9.8, -0.2, 8.8, 0.6, 9.4, 1.4);
    g.moveTo(-6, 5.5);
    g.quadraticCurveTo(-5.4, 4, -6.2, 2.8);
    g.moveTo(-1, 5.5);
    g.quadraticCurveTo(-0.4, 4, -1.2, 3);
    g.moveTo(4, 5.5);
    g.quadraticCurveTo(4.6, 4, 3.8, 3);
    g.stroke();
    /* the sack, with parcels showing at its mouth */ g.fillStyle = light ? tone(0.6, [132, 98, 62]) : tone(0.4, [186, 146, 100]);
    g.beginPath();
    g.moveTo(-8.6, -1);
    g.bezierCurveTo(-11.6, -5, -9.6, -9.4, -5.8, -9.2);
    g.bezierCurveTo(-2, -9.4, -1, -4, -2.2, -0.6);
    g.fill();
    g.fillStyle = light ? "#4d8a66" : tone(0.6, [110, 180, 136]);
    g.save();
    g.translate(-7.4, -9.6);
    g.rotate(-0.3);
    g.fillRect(-1.6, -1.8, 3, 3);
    g.restore();
    g.fillStyle = light ? "#4a78a8" : tone(0.6, [120, 164, 214]);
    g.save();
    g.translate(-4.4, -9.9);
    g.rotate(0.25);
    g.fillRect(-1.3, -1.6, 2.8, 2.8);
    g.restore();
    g.strokeStyle = GO;
    g.lineWidth = 0.35;
    g.beginPath();
    g.moveTo(-7.5, -11.4);
    g.lineTo(-7, -8.6);
    g.moveTo(-4.2, -11.4);
    g.lineTo(-4.6, -8.8);
    g.stroke();
    g.strokeStyle = light ? tone(0.8, [110, 78, 48]) : tone(0.66, [206, 166, 120]);
    g.lineWidth = 0.3;
    g.beginPath();
    g.moveTo(-9.2, -8);
    g.quadraticCurveTo(-6, -7.2, -2.8, -8);
    g.moveTo(-8.6, -6.8);
    g.quadraticCurveTo(-9, -4, -8, -1.6);
    g.moveTo(-5.4, -7.2);
    g.lineTo(-5.4, -2);
    g.stroke();
    /* Santa: a round coat with a fur hem, beard to the chest, the hat blown back */ g.fillStyle = RD;
    g.beginPath();
    g.moveTo(-2, -0.6);
    g.bezierCurveTo(-2.8, -5, -1.2, -7.4, 1, -7.4);
    g.bezierCurveTo(3.6, -7.2, 4.8, -3.8, 4.4, -0.6);
    g.fill();
    g.strokeStyle = RD;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(1.6, -5.6);
    g.quadraticCurveTo(3.6, -3.6, 6.2, -4.6);
    g.stroke();
    g.strokeStyle = W1;
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(5.8, -5.2);
    g.lineTo(6.2, -4);
    g.stroke();
    g.fillStyle = light ? "#3a3338" : tone(0.24);
    g.beginPath();
    g.arc(7.1, -4.7, 0.7, 0, TAU);
    g.fill();
    g.fillStyle = light ? "#e4b594" : tone(0.76, [234, 190, 158]);
    g.beginPath();
    g.arc(1.7, -8.5, 1.6, 0, TAU);
    g.fill();
    g.fillStyle = W1;
    g.beginPath();
    g.moveTo(0.3, -8.4);
    g.bezierCurveTo(0.2, -6, 1.4, -4.2, 3.2, -4.6);
    g.bezierCurveTo(4, -5.6, 4, -7, 3.3, -7.9);
    g.quadraticCurveTo(2, -7.4, 0.3, -8.4);
    g.fill();
    g.fillStyle = RD;
    g.beginPath();
    g.moveTo(0.1, -9.4);
    g.bezierCurveTo(0.2, -12, -1.4, -12.8, -3.4, -12);
    g.bezierCurveTo(-1, -14.2, 3.4, -13, 3.4, -9.6);
    g.fill();
    g.strokeStyle = W1;
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(0.1, -9.3);
    g.lineTo(3.4, -9.5);
    g.stroke();
    g.fillStyle = W1;
    g.beginPath();
    g.arc(-3.6, -11.8, 0.8, 0, TAU);
    g.fill();
    /* the body: a high back, a deep side, the front curling over */ const body = () => {
      g.beginPath();
      g.moveTo(-10.4, -6.4);
      g.bezierCurveTo(-12.4, -7.4, -13, -5.4, -11.8, -4);
      g.bezierCurveTo(-10.6, -2, -10.4, 0.6, -9, 2.2);
      g.quadraticCurveTo(-8, 3.4, -6, 3.4);
      g.lineTo(3.6, 3.4);
      g.bezierCurveTo(8, 3.2, 9.6, 0, 9.4, -2.6);
      g.bezierCurveTo(9.2, -4.8, 6.8, -5, 6.6, -3.4);
      g.bezierCurveTo(6.6, -2, 5.4, -1.2, 3.4, -1);
      g.lineTo(-6, -1);
      g.bezierCurveTo(-8.6, -1.4, -9.2, -4, -10.4, -6.4);
      g.closePath();
    };
    body();
    const G = g.createLinearGradient(0, -6, 0, 4);
    G.addColorStop(0, RH);
    G.addColorStop(0.35, RD);
    G.addColorStop(1, light ? "#701c26" : tone(0.36, [190, 52, 56]));
    g.fillStyle = G;
    g.fill();
    g.strokeStyle = GO;
    g.lineWidth = 0.45;
    g.beginPath();
    g.moveTo(-11.2, -5.4);
    g.bezierCurveTo(-9.8, -2.4, -8.6, -0.2, -6, 0);
    g.lineTo(3.4, 0);
    g.bezierCurveTo(6, -0.2, 7.6, -1.6, 7.8, -3);
    g.moveTo(-7, 1.8);
    g.bezierCurveTo(-5, 3, -4, 0.6, -2.4, 1.6);
    g.bezierCurveTo(-0.8, 2.8, 0.4, 0.6, 2, 1.6);
    g.bezierCurveTo(3.2, 2.4, 4.4, 1.6, 5.2, 0.8);
    g.stroke();
    /* a lantern at the back */ g.strokeStyle = GO;
    g.lineWidth = 0.4;
    g.beginPath();
    g.moveTo(-11.4, -6.6);
    g.lineTo(-13.6, -7);
    g.lineTo(-13.6, -5.8);
    g.stroke();
    if (!light) {
      const L = g.createRadialGradient(-13.6, -4.7, 0, -13.6, -4.7, 8);
      L.addColorStop(0, "rgba(255,214,130,.6)");
      L.addColorStop(1, "rgba(255,214,130,0)");
      g.fillStyle = L;
      g.fillRect(-22, -13, 17, 17);
    }
    g.fillStyle = light ? "#e9bd58" : "#ffe2a0";
    g.beginPath();
    g.roundRect(-14.4, -5.8, 1.6, 2.2, 0.4);
    g.fill();
    g.restore();
    g.restore();
  };

  // Santa comes at night: from late afternoon until the sky turns blue before sunrise.
  const flies = !["dawn", "morning", "day"].includes(look.time);
  return (c: Pen, t: number, q: number, where: "near" | "beyond") => {
    const u = ((t / EVERY + 0.3) % 1) / RIDES;
    const s = alongAt(u);
    if (flies && u < 1 && s < BEYOND === (where === "near")) {
      const [x, y] = wayAt(s);
      const [x2, y2] = wayAt(s + 0.01);
      const size = sizeAt(s);
      const shown = Math.min(1, u * 9, (1 - u) * 5) * (1 - 0.45 * s);
      // Gold dust stays where it was let go, sinks a little and goes out.
      const e = seeded(77);
      c.fillStyle = light ? "#c79a44" : "rgb(250,216,140)";
      for (let i = 0; i < 110; i++) {
        const age = e() ** 1.5 * 0.2;
        const [across, down, R] = [e() - 0.5, e() - 0.4, e()];
        if (u - age < 0.015) continue;
        const from = alongAt(u - age - 0.012);
        const [X, Y] = wayAt(from);
        const scale = sizeAt(from);
        c.globalAlpha = shown * (1 - age / 0.2) * (0.5 + 0.5 * Math.sin(q * 8 + i * 2.4)) * 0.9;
        c.beginPath();
        c.arc(X + (across * 7 - 9) * scale, Y + (4 + down * 6 * (0.3 + age * 6) + age * 40) * scale, (0.3 + R * 0.45) * scale, 0, TAU);
        c.fill();
      }
      c.globalAlpha = 1;
      sleigh(c, x, y, Math.atan2(y2 - y, x2 - x), size, shown * (light ? 0.9 : 1), q, 1 - 0.3 * s);
    }
    if (where === "beyond") return;
    for (const [i, [X, Y, w, a]] of [
      [846, 84, 64, 0.5],
      [912, 52, 54, 0.42],
      [880, 92, 80, 0.34],
    ].entries()) {
      const cx = X + Math.sin(q * 0.5 + i * 2) * 12,
        K = light ? "255,255,255" : "30,36,50",
        G = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      G.addColorStop(0, `rgba(${K},${light ? a * 1.3 : a * 1.4})`);
      G.addColorStop(1, `rgba(${K},0)`);
      c.save();
      c.translate(cx, Y);
      c.scale(w, 4.6);
      c.fillStyle = G;
      c.beginPath();
      c.arc(0, 0, 1, 0, TAU);
      c.fill();
      c.restore();
    }
  };
}
