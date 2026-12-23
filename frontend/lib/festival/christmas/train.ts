import { SCENE } from "../backdrop";
import { TAU, type Look, type Pen } from "../look";
import { snowInks } from "../snow";
import type { valley } from "./valley";

/** An engine, a tender and four coaches, each sitting on its own piece of the slope. It crosses once in twelve seconds. */
export function train(look: Look, { rail, scaleAt: sc, trackX: toX, trackEnd: wEnd, mouth }: ReturnType<typeof valley>["track"]) {
  const { light, tone } = look;
  const { snow } = snowInks(look);
  const RED = light ? [176, 64, 58] : [208, 82, 74];

  return (g: Pen, t: number) => {
    const LEN = 150,
      u = (t / 12 + 0.66) % 1,
      w0 = wEnd + 4 - u * (wEnd + LEN + 6),
      v = (wEnd + LEN + 6) / 12,
      win = light ? tone(0.36, [96, 128, 160]) : "rgb(255,214,136)",
      dark = light ? tone(0.78, [52, 58, 74]) : tone(0.3, [150, 166, 196]),
      edge = light ? tone(0.5, [52, 58, 74]) : tone(0.62, [190, 204, 228]),
      snowy = light ? "#fff" : tone(0.84, snow),
      gold = light ? "#b0802c" : tone(0.8, [240, 200, 120]);
    g.save();
    g.beginPath();
    g.rect(0, 0, mouth + 2, SCENE.height);
    g.clip();
    const vis = (x: number) => Math.min(1, Math.max(0, (x - 784) / 66)),
      car = (d: number, draw: () => void) => {
        const x = toX(w0 + d),
          a = vis(x);
        if (a <= 0 || x > mouth + 30) return;
        g.save();
        g.globalAlpha = a * 0.94;
        g.translate(x, rail(x) - 0.2);
        g.rotate(Math.atan2(rail(x + 6) - rail(x - 6), 12));
        g.scale(sc(x), sc(x));
        draw();
        g.restore();
      };
    const wheels = (xs: number[], R: number) => {
      for (const x of xs) {
        g.fillStyle = dark;
        g.beginPath();
        g.arc(x, -R, R, 0, TAU);
        g.fill();
        g.strokeStyle = edge;
        g.lineWidth = 0.3;
        g.stroke();
        g.save();
        g.translate(x, -R);
        g.rotate((-t * v) / R / 3);
        g.beginPath();
        for (let k = 0; k < 3; k++) {
          const a = (k * Math.PI) / 3;
          g.moveTo(Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8);
          g.lineTo(-Math.cos(a) * R * 0.8, -Math.sin(a) * R * 0.8);
        }
        g.stroke();
        g.restore();
      }
    };
    /* smoke stays where it was let out, and thins as it rises */ for (let k = 0; k < 60; k++) {
      const age = k * 0.06 + (t % 0.06),
        n = k - Math.floor(t / 0.06),
        x = toX(w0 - 6 + age * v * 0.86),
        z = sc(x),
        a = vis(x) * (1 - k / 60) ** 1.4;
      if (x > mouth) continue;
      g.globalAlpha = a * (light ? 0.24 : 0.15);
      g.fillStyle = light ? tone(0.3, [120, 136, 160]) : tone(0.7, snow);
      g.beginPath();
      g.arc(x + Math.sin(n * 1.7) * 0.8, rail(x) - (14.5 + age * 6 + Math.sin(n * 2.3)) * z, (1.5 + age * 3) * z, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    for (let i = 3; i >= 0; i--)
      car(38 + i * 24.4, () => {
        wheels([-8, -5, 5, 8], 1.25);
        g.fillStyle = dark;
        g.fillRect(-11, -2.6, 22, 1);
        g.fillStyle = light ? tone(0.72, RED) : tone(0.5, RED);
        g.beginPath();
        g.roundRect(-10.8, -9.6, 21.6, 7.4, 0.8);
        g.fill();
        g.fillStyle = light ? tone(0.3, [236, 214, 180]) : tone(0.62, [236, 208, 164]);
        g.fillRect(-10.6, -8.7, 21.2, 0.5);
        g.fillStyle = gold;
        g.fillRect(-10.6, -4.1, 21.2, 0.35);
        if (!light) {
          const G = g.createLinearGradient(0, -12, 0, 3);
          G.addColorStop(0, "rgba(255,206,124,0)");
          G.addColorStop(0.45, "rgba(255,206,124,.3)");
          G.addColorStop(1, "rgba(255,206,124,0)");
          g.fillStyle = G;
          g.fillRect(-11, -12, 22, 15);
        }
        g.fillStyle = win;
        for (let k = 0; k < 5; k++) g.fillRect(-9 + k * 3.75, -7.6, 2.6, 2.8);
        g.fillStyle = snowy;
        g.beginPath();
        g.moveTo(-11.3, -9.4);
        g.quadraticCurveTo(-10, -11.4, 0, -11.2);
        g.quadraticCurveTo(10, -11.4, 11.3, -9.4);
        g.closePath();
        g.fill();
        g.strokeStyle = dark;
        g.lineWidth = 0.6;
        g.beginPath();
        g.moveTo(-13.2, -2.2);
        g.lineTo(-11, -2.2);
        g.stroke();
      });
    car(18.4, () => {
      wheels([-4, 0, 4], 1.3);
      g.fillStyle = light ? tone(0.7, RED) : tone(0.44, RED);
      g.fillRect(-6.4, -7.6, 12.8, 5.4);
      g.fillStyle = dark;
      g.beginPath();
      g.moveTo(-6, -7.4);
      g.quadraticCurveTo(-3, -9.8, 0, -8.9);
      g.quadraticCurveTo(4, -9.8, 6, -7.4);
      g.fill();
      g.fillStyle = gold;
      g.fillRect(-6.2, -4, 12.4, 0.35);
    });
    car(0, () => {
      if (!light) {
        const G = g.createLinearGradient(-13, 0, -42, 0);
        G.addColorStop(0, "rgba(255,226,160,.34)");
        G.addColorStop(1, "rgba(255,226,160,0)");
        g.fillStyle = G;
        g.beginPath();
        g.moveTo(-13, -7);
        g.lineTo(-42, -11);
        g.lineTo(-42, 0);
        g.closePath();
        g.fill();
      }
      wheels([-8.4], 1.2);
      wheels([-4.4, 0, 4.4], 2);
      g.fillStyle = light ? tone(0.72, RED) : tone(0.5, RED);
      g.fillRect(-11.4, -3.9, 22, 1.3);
      g.fillStyle = dark;
      g.beginPath();
      g.roundRect(-11.6, -9, 15.4, 5.4, 1.4);
      g.fill();
      g.strokeStyle = edge;
      g.lineWidth = 0.35;
      g.beginPath();
      g.moveTo(-10.6, -8.7);
      g.lineTo(3.4, -8.7);
      g.stroke();
      g.strokeStyle = gold;
      g.lineWidth = 0.45;
      g.beginPath();
      for (const x of [-8, -4, 0]) {
        g.moveTo(x, -9);
        g.lineTo(x, -3.8);
      }
      g.stroke();
      g.fillStyle = light ? tone(0.72, RED) : tone(0.5, RED);
      g.fillRect(3.4, -11, 7, 7.4);
      g.fillStyle = win;
      g.fillRect(4.9, -9.6, 2, 2.6);
      g.fillRect(7.6, -9.6, 1.8, 2.6);
      g.fillStyle = snowy;
      g.beginPath();
      g.moveTo(2.6, -10.8);
      g.quadraticCurveTo(6.9, -13.2, 11.2, -10.8);
      g.closePath();
      g.fill();
      g.fillStyle = dark;
      g.beginPath();
      g.moveTo(-9.7, -8.8);
      g.lineTo(-9.9, -11.6);
      g.lineTo(-10.6, -13.4);
      g.lineTo(-7, -13.4);
      g.lineTo(-7.7, -11.6);
      g.lineTo(-7.9, -8.8);
      g.fill();
      g.beginPath();
      g.arc(-3.4, -9.1, 1.3, Math.PI, TAU);
      g.fill();
      g.fillStyle = gold;
      g.beginPath();
      g.arc(-0.2, -9.3, 0.9, Math.PI, TAU);
      g.fill();
      g.fillRect(-10.6, -13.7, 3.6, 0.5);
      g.strokeStyle = edge;
      g.lineWidth = 0.55;
      const a = (-t * v) / 2 / 3;
      g.beginPath();
      g.moveTo(-4.4 + Math.cos(a) * 1.1, -2 + Math.sin(a) * 1.1);
      g.lineTo(4.4 + Math.cos(a) * 1.1, -2 + Math.sin(a) * 1.1);
      g.stroke();
      g.fillStyle = dark;
      g.beginPath();
      g.moveTo(-11.2, -3);
      g.lineTo(-14, -0.2);
      g.lineTo(-10.6, -0.2);
      g.fill();
      g.fillStyle = light ? "#f4d58c" : "#fff1c8";
      g.beginPath();
      g.arc(-11.9, -7.4, 0.95, 0, TAU);
      g.fill();
    });
    g.restore();
  };
}
