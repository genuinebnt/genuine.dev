import { TAU, glow, type Look, type Pen } from "../look";
import { EVENING_LAMP } from "../twilight";
import { lunarInks } from "./inks";

/** A round silk lantern, 20 wide at size 1, hung from x, y by a cord. `lit` from 0 to 1 is how brightly it burns. */
export function lanterns(look: Look) {
  const { light, tone, hour, isLit } = look;
  const { red, deep, gold, lamp } = lunarInks(look);

  const body = (g: Pen) => {
    g.beginPath();
    g.moveTo(-3.6, -7.6);
    g.bezierCurveTo(-8.6, -7, -10.4, -3.4, -10.4, 0);
    g.bezierCurveTo(-10.4, 3.4, -8.6, 7, -3.6, 7.6);
    g.lineTo(3.6, 7.6);
    g.bezierCurveTo(8.6, 7, 10.4, 3.4, 10.4, 0);
    g.bezierCurveTo(10.4, -3.4, 8.6, -7, 3.6, -7.6);
    g.closePath();
  };
  /** The lantern's own drawing, its middle at 0, 0: ribs from cap to cap, gilt rims, a knot and a silk tassel. */
  const shape = (g: Pen, lit: number, sway: number) => {
    body(g);
    const G = g.createRadialGradient(0, 1, 0.5, 0, 0, 11);
    if (light && hour.lamps && lit) {
      G.addColorStop(0, "#ffe0a0");
      G.addColorStop(0.45, "#f47a4c");
      G.addColorStop(1, "#c43a30");
    } else if (light) {
      G.addColorStop(0, "#ee7a5e");
      G.addColorStop(0.55, "#d8493c");
      G.addColorStop(1, "#b8302c");
    } else {
      const mix = (on: number[], off: number[]) => `rgb(${on.map((v, i) => Math.round(off[i] + (v - off[i]) * lit)).join()})`;
      G.addColorStop(0, mix([255, 206, 140], [180, 64, 54]));
      G.addColorStop(0.45, mix([240, 112, 74], [158, 50, 46]));
      G.addColorStop(1, mix([172, 44, 38], [114, 36, 36]));
    }
    g.fillStyle = G;
    g.fill();
    g.save();
    body(g);
    g.clip();
    g.strokeStyle = light ? "rgba(120,20,22,.42)" : `rgba(90,16,16,${0.35 + 0.2 * lit})`;
    g.lineWidth = 0.45;
    for (const x of [1.6, 4.6, 7.4, 9.4]) {
      g.beginPath();
      g.ellipse(0, 0, x, 8.6, 0, 0, TAU);
      g.stroke();
    }
    g.strokeStyle = light ? "rgba(255,226,190,.5)" : `rgba(255,220,170,${0.12 + 0.3 * lit})`;
    g.lineWidth = 0.7;
    g.beginPath();
    g.ellipse(0, 0, 6.2, 7.6, 0, Math.PI * 0.86, Math.PI * 1.32);
    g.stroke();
    g.restore();
    const gilt = tone(light ? 0.9 : 0.5 + 0.36 * lit, gold);
    const shade = tone(light ? 0.98 : 0.3 + 0.2 * lit, light ? [130, 86, 24] : gold);
    for (const m of [-1, 1]) {
      g.fillStyle = gilt;
      g.beginPath();
      g.roundRect(-4.4, m * 8.4 - 1.3, 8.8, 2.6, 0.7);
      g.fill();
      g.strokeStyle = shade;
      g.lineWidth = 0.35;
      g.beginPath();
      for (let i = -3; i <= 3; i++) {
        g.moveTo(i * 1.15, m * 8.4 - 0.9);
        g.lineTo(i * 1.15, m * 8.4 + 0.9);
      }
      g.stroke();
    }
    g.save();
    g.translate(0, 9.7);
    g.rotate(-sway * 1.6);
    g.strokeStyle = tone(light ? 0.86 : 0.4 + 0.4 * lit, red);
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, 2.4);
    g.stroke();
    g.fillStyle = gilt;
    g.beginPath();
    g.arc(0, 3, 1.05, 0, TAU);
    g.fill();
    g.beginPath();
    for (let i = -2; i <= 2; i++) {
      g.moveTo(i * 0.28, 3.8);
      g.quadraticCurveTo(i * 0.52, 7, i * 0.62, 11.6 - Math.abs(i) * 0.7);
    }
    g.stroke();
    g.restore();
  };
  /** One on a cord from x, y. In the evening they come on in their turn. */
  const hang = (g: Pen, x: number, y: number, cord: number, size: number, sway: number) => {
    const lit = isLit(x) ? 1 : 0;
    g.save();
    g.translate(x, y);
    g.rotate(sway);
    g.strokeStyle = tone(light ? 0.8 : 0.5, deep);
    g.lineWidth = Math.max(0.35, 0.6 * size);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, cord);
    g.stroke();
    g.translate(0, cord + 9.6 * size);
    g.scale(size, size);
    if (lit) glow(g, 0, 0, 34, light ? EVENING_LAMP : lamp, light ? 0.6 : 0.34);
    shape(g, lit, sway);
    g.restore();
  };
  return { hang, shape };
}
