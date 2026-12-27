import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../look";
import { standAt as at } from "../pen";
import { type Icons } from "./icons";

/** What an adventurer leaves lying about. Everything stands with its foot at x, y. */
export function things(look: Look, { ink, line, wash, stroke, shape, shade, paint }: Icons) {
  const { light, tone } = look;

  /** Grass from x on, `w` long. A tuft of its own is high in the middle and next to nothing at its ends (`fades`). */
  const grass = (g: Pen, x: number, y: number, w: number, seed: number, fades = false) => {
    const share = (dx: number) => (fades ? 0.35 + 0.85 * Math.sin((dx / w) * Math.PI) : 1);
    const q = seeded(seed);
    g.strokeStyle = wash(ink.leaf, 0.9);
    g.lineWidth = fades ? 1 : 0.7;
    for (let dx = 0; dx < w; dx += 1.6 + q() * 2.2) {
      const h = (2 + q() * 3.4) * share(dx);
      const lean = (q() - 0.5) * 3;
      g.beginPath();
      g.moveTo(x + dx, y);
      g.quadraticCurveTo(x + dx + lean * 0.2, y - h * 0.6, x + dx + lean, y - h);
      g.stroke();
    }
    for (let i = 0; i < w / 16; i++) {
      const dx = fades ? w * (0.3 + q() * 0.4) : q() * w;
      const fx = x + dx;
      const h = (4 + q() * 2) * Math.min(1, share(dx));
      stroke(g, [[fx, y], [fx + 0.6, y - h]], true, 0.4, wash(ink.leaf, 0.9));
      g.fillStyle = wash(i % 2 ? ink.gold : ink.trail, 0.9);
      g.beginPath();
      g.arc(fx + 0.6, y - h, 1.05, 0, TAU);
      g.fill();
    }
  };
  const signpost = (g: Pen, x: number, y: number, s = 1) =>
    at(g, x, y, s, () => {
      shape(g, [[-1, 0], [-0.8, -17.4], [0.8, -17.4], [1, 0]], true, ink.wood, 0.8, 0.5);
      shape(g, [[-6.4, -16], [5, -16.6], [8.4, -14.2], [5, -12], [-6.4, -12]], true, ink.wood, 0.7, 0.6);
      shape(g, [[6, -10.6], [-5, -11], [-8, -9], [-5, -6.8], [6, -7]], true, ink.wood, 0.62, 0.6);
      for (const [a, b, y0] of [[-4, 3, -14.8], [-3, 4.6, -13.4], [-4, 3.6, -9.6], [-4.6, 2.4, -8.2]]) stroke(g, [[a, y0], [b, y0 - 0.1]], true, 0.28);
    });
  /** A treasure chest, `open` from 0 to 1. */
  const chest = (g: Pen, x: number, y: number, s = 1, open = 0) =>
    at(g, x, y, s, () => {
      const lift = open * 5;
      if (open > 0) {
        glow(g, 0, -8, 13 * open, light ? ink.gold : ink.lamp, 0.5 * open);
        for (const [dx, dy, r] of [[-4.6, -7.4, 1.5], [-1.6, -8.6, 1.7], [1.8, -8.2, 1.6], [4.8, -7.2, 1.4], [0.2, -6.8, 1.5]]) {
          g.beginPath();
          g.arc(dx, dy * (0.6 + 0.4 * open), r, 0, TAU);
          paint(g, true, ink.gold, 0.96, 0.4);
        }
      }
      shape(g, [[-8, 0], [-8, -6.6], [8, -6.6], [8, 0]], true, ink.wood, 0.78, 0.7);
      for (const dy of [-4.4, -2.2]) stroke(g, [[-7.6, dy], [7.6, dy]], true, 0.28);
      g.save();
      g.translate(0, -6.6 - lift * 0.6);
      g.scale(1, 1 - open * 0.36);
      g.beginPath();
      g.moveTo(-8.6, 0);
      g.bezierCurveTo(-8.6, -6.8, 8.6, -6.8, 8.6, 0);
      g.closePath();
      paint(g, true, ink.wood, 0.9, 0.7);
      for (const dx of [-5.4, 5.4]) stroke(g, [[dx, 0], [dx, -4]], true, 1.2, wash(ink.gold, 0.9));
      g.restore();
      for (const dx of [-5.4, 5.4]) stroke(g, [[dx, -0.4], [dx, -6.2]], true, 1.2, wash(ink.gold, 0.9));
      g.beginPath();
      g.roundRect(-1.5, -7.6, 3, 3.6, 0.7);
      paint(g, true, ink.gold, 0.96, 0.45);
      g.fillStyle = line;
      g.fillRect(-0.3, -6.4, 0.6, 1.3);
    });
  /** `lit` from 0 to 1. By day it burns only when somebody comes near. Without `isRound` only its glass is lit. */
  const lantern = (g: Pen, x: number, y: number, s = 1, lit = light ? 0 : 1, isRound = true) =>
    at(g, x, y, s, () => {
      if (lit && isRound) glow(g, 0, -5.4, 17, light ? ink.gold : ink.lamp, 0.36 * lit);
      g.beginPath();
      g.roundRect(-3, -8.6, 6, 6.8, 1.2);
      g.fillStyle = lit ? `rgba(${ink.lamp},${0.3 + lit * 0.65})` : wash([238, 230, 208], light ? 0.8 : 0.3);
      g.fill();
      g.strokeStyle = line;
      g.lineWidth = 0.6;
      g.stroke();
      stroke(g, [[-1, -8.6], [-1, -1.8]], true, 0.35);
      stroke(g, [[1, -8.6], [1, -1.8]], true, 0.35);
      shape(g, [[-4, 0], [-3.4, -1.9], [3.4, -1.9], [4, 0]], true, ink.slate, 0.8, 0.5);
      shape(g, [[-3.9, -8.5], [-1.6, -11.2], [1.6, -11.2], [3.9, -8.5]], true, ink.slate, 0.8, 0.5);
      g.strokeStyle = line;
      g.lineWidth = 0.6;
      g.beginPath();
      g.arc(0, -12, 2.1, Math.PI * 0.86, Math.PI * 2.14);
      g.stroke();
      if (!lit) return;
      g.fillStyle = light ? wash(ink.trail, 0.8) : "#fff6df";
      g.beginPath();
      g.moveTo(-1, -3);
      g.quadraticCurveTo(-1.2, -5, 0, -6.8);
      g.quadraticCurveTo(1.2, -5, 1, -3);
      g.fill();
    });
  /** Two old books lying on each other, and a bottle of something blue. */
  const books = (g: Pen, x: number, y: number, s = 1) =>
    at(g, x, y, s, () => {
      const book = (dx: number, dy: number, w: number, h: number, colour: readonly number[]) => {
        g.beginPath();
        g.roundRect(dx - w / 2, dy - h, w, h, [1.4, 0.4, 0.4, 1.4]);
        paint(g, true, colour, 0.84, 0.55);
        g.fillStyle = light ? "#fffaf0" : tone(0.76, [238, 228, 206]);
        g.fillRect(dx - w / 2 + 2, dy - h + 0.9, w - 1.8, h - 1.8);
        for (const k of [0.35, 0.65]) stroke(g, [[dx - w / 2 + 2, dy - h * k], [dx + w / 2, dy - h * k]], true, 0.22);
      };
      book(0, 0, 17, 4, ink.trail);
      book(1, -4, 14, 3.6, ink.slate);
      g.beginPath();
      g.moveTo(11.8, 0);
      g.bezierCurveTo(9.6, -1, 9.6, -5, 12.6, -5.8);
      g.lineTo(12.6, -8.4);
      g.lineTo(15.2, -8.4);
      g.lineTo(15.2, -5.8);
      g.bezierCurveTo(18.2, -5, 18.2, -1, 16, 0);
      g.closePath();
      paint(g, true, ink.sea, 0.72, 0.6);
      g.fillStyle = "rgba(255,255,255,.5)";
      g.fillRect(12, -4.2, 0.8, 2.4);
      g.beginPath();
      g.roundRect(12.8, -10, 2.2, 2, 0.4);
      paint(g, true, ink.wood, 0.8, 0.45);
    });
  const cross = (g: Pen, x: number, y: number, r: number) => {
    g.strokeStyle = wash(ink.trail, 0.96);
    g.lineWidth = 1.7;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(x - r, y - r * s);
      g.quadraticCurveTo(x + 0.4, y + 0.3, x + r, y + r * s);
      g.stroke();
    }
  };

  /** A gold coin seen from the front. */
  const coin = (g: Pen, x: number, y: number, r: number) => {
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    paint(g, true, ink.gold, 1, 0.6);
    g.strokeStyle = light ? "rgba(255,250,220,.95)" : "rgba(255,244,200,.6)";
    g.lineWidth = 0.7;
    g.beginPath();
    g.arc(x, y, r * 0.55, 0, TAU);
    g.stroke();
  };
  /** Coins on top of each other, seen from the side. */
  const coins = (g: Pen, x: number, y: number, high: number) => {
    for (let i = 0; i < high; i++) {
      g.beginPath();
      g.roundRect(x - 4 + (i % 2) * 0.6, y - (i + 1) * 2, 8, 2, 0.7);
      paint(g, true, ink.gold, 0.96, 0.55);
    }
  };
  /** A rolled-up map with a red ribbon, 28 wide. */
  const scroll = (g: Pen, x: number, y: number) => {
    const paper: Rgb = [240, 218, 168];
    g.beginPath();
    g.roundRect(x - 12, y - 6, 24, 6, 0.8);
    paint(g, true, paper, light ? 1 : 0.8, 0.6);
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(x + s * 12, y - 3, 1.7, 3.3, 0, 0, TAU);
      paint(g, true, paper, light ? 0.8 : 0.6, 0.6);
    }
    g.fillStyle = wash(ink.trail, 0.95);
    g.fillRect(x - 1.8, y - 6.3, 3.6, 6.6);
  };

  /** A pointed hat for a round head 34 wide with its middle at 0, 0: a crown that has seen some weather, a band and a wide brim. */
  const hat = (g: Pen) => {
    const cloth = tone(light ? 0.86 : 0.78, ink.slate);
    const dark = tone(light ? 0.96 : 0.56, light ? [66, 82, 116] : ink.slate);
    g.save();
    g.rotate(-0.2);
    g.beginPath();
    g.moveTo(-11.4, -13);
    g.bezierCurveTo(-8.6, -19, -6.4, -24, -2.6, -29);
    g.bezierCurveTo(0.6, -33, 6.6, -34.6, 11.6, -32);
    g.bezierCurveTo(8.4, -31.6, 6.4, -29.4, 7, -26);
    g.bezierCurveTo(8, -21, 9.6, -17, 11.4, -13);
    g.quadraticCurveTo(0, -17.4, -11.4, -13);
    g.fillStyle = cloth;
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = dark;
    g.globalAlpha = 0.5;
    g.beginPath();
    g.moveTo(3, -12);
    g.bezierCurveTo(4, -20, 2, -27, 6, -33);
    g.lineTo(14, -34);
    g.lineTo(14, -10);
    g.fill();
    g.globalAlpha = 0.8;
    g.strokeStyle = dark;
    g.lineWidth = 0.6;
    for (const [a, b, c, d, e, f] of [[-4.4, -24.6, -1, -23, 2, -24.8], [-2.4, -27.6, 0, -26.6, 2.4, -28], [-7.6, -19.4, -5, -18.4, -3, -19.6]]) {
      g.beginPath();
      g.moveTo(a, b);
      g.quadraticCurveTo(c, d, e, f);
      g.stroke();
    }
    g.restore();
    // The band and its buckle.
    g.beginPath();
    g.moveTo(-11.6, -12.8);
    g.quadraticCurveTo(0, -17.2, 11.6, -12.8);
    g.lineTo(10.2, -16);
    g.quadraticCurveTo(0, -20.2, -10.2, -16);
    g.closePath();
    g.fillStyle = tone(light ? 0.86 : 0.8, ink.trail);
    g.fill();
    g.strokeStyle = tone(0.92, ink.gold);
    g.lineWidth = 1.1;
    g.strokeRect(-2.2, -18.4, 4, 3.1);
    // The brim turns up at both ends.
    g.beginPath();
    g.moveTo(-20.4, -12.6);
    g.bezierCurveTo(-13, -11.4, -9, -16.2, 0, -16);
    g.bezierCurveTo(9, -16.2, 13, -11.4, 20.4, -12.6);
    g.bezierCurveTo(16, -7, 9, -9.4, 0, -10.8);
    g.bezierCurveTo(-9, -9.4, -16, -7, -20.4, -12.6);
    g.fillStyle = cloth;
    g.fill();
    g.strokeStyle = dark;
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(-18.6, -11);
    g.bezierCurveTo(-12, -8.4, -8, -10.6, 0, -11.6);
    g.bezierCurveTo(8, -10.6, 12, -8.4, 18.6, -11);
    g.stroke();
    // Two stars sewn on.
    g.fillStyle = tone(0.95, ink.gold);
    for (const [x, y, r] of [[-4.6, -22, 1.7], [3.6, -21.4, 1.3]]) {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const R = i % 2 ? r * 0.45 : r;
        g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R);
      }
      g.fill();
    }
    g.restore();
  };

  /** Someone sitting by a fire: `cloak` is their colour and `faces` which way they look. */
  const traveller = (g: Pen, x: number, y: number, s: number, cloak: readonly number[], faces: 1 | -1, extra: "staff" | "bow") =>
    at(g, x, y, s, () => {
      g.scale(faces, 1);
      if (extra === "staff") {
        stroke(g, [[-4.6, 0], [-3, -17]], true, 0.9);
        g.beginPath();
        g.arc(-2.9, -18, 1.4, 0, TAU);
        paint(g, true, ink.sea, 0.9, 0.4);
      } else {
        g.strokeStyle = line;
        g.lineWidth = 0.8;
        g.beginPath();
        g.arc(-1, -7, 7.4, 2, 4.4);
        g.stroke();
      }
      // The log they sit on.
      g.beginPath();
      g.roundRect(-5, -3, 9, 3, 1.4);
      paint(g, true, ink.wood, 0.76, 0.5);
      g.beginPath();
      g.moveTo(-4.4, -2.6);
      g.bezierCurveTo(-5, -8, -3, -10.6, -0.6, -11);
      g.bezierCurveTo(2, -10.4, 3.4, -7, 3.4, -4.6);
      g.lineTo(6, -4);
      g.lineTo(6.6, 0);
      g.lineTo(4.6, 0);
      g.lineTo(3.8, -2.2);
      g.closePath();
      paint(g, true, cloak, 0.84, 0.55);
      stroke(g, [[1, -8], [4.8, -6.2]], true, 1.1, wash(cloak, 1));
      g.beginPath();
      g.arc(0.4, -12.4, 2.3, 0, TAU);
      paint(g, true, [224, 180, 150], 0.8, 0.45);
      g.beginPath();
      g.moveTo(1.2, -14.8);
      g.bezierCurveTo(-3, -17, -4, -12, -2.6, -9.8);
      g.quadraticCurveTo(-0.8, -10.4, -0.4, -12);
      g.quadraticCurveTo(-0.2, -14, 1.2, -14.8);
      paint(g, true, cloak, 0.92, 0.5);
    });
  const fire = (g: Pen, x: number, y: number, s: number, q: number) =>
    at(g, x, y, s, () => {
      if (!light) glow(g, 0, -4, 46, ink.lamp, 0.24 + Math.sin(q * 5) * 0.02);
      for (const k of [-1, 1]) stroke(g, [[-5 * k, 0], [5 * k, -2]], true, 1.5, wash(ink.wood, 1));
      for (const [w, h, colour] of [[3.6, 11, ink.trail], [2.5, 7.6, ink.gold], [1.3, 4.2, light ? [255, 244, 210] : [255, 250, 232]]] as const) {
        const sway = Math.sin(q * 5 + h) * 0.8;
        g.fillStyle = `rgba(${colour},.92)`;
        g.beginPath();
        g.moveTo(-w, -1.4);
        g.bezierCurveTo(-w * 1.2, -h * 0.5, -w * 0.1 + sway, -h * 0.55, sway, -h - Math.sin(q * 7) * 0.5);
        g.bezierCurveTo(w * 0.4 + sway, -h * 0.6, w * 1.3, -h * 0.5, w, -1.4);
        g.closePath();
        g.fill();
      }
    });

  return { coin, coins, scroll, grass, signpost, chest, lantern, books, cross, hat, traveller, fire, shade };
}
