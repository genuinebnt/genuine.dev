import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../look";
import { standAt as at } from "../pen";
import { spaceInks } from "./inks";

type P = readonly [number, number];

/** What people have built out here. Everything stands with its foot at x, y. */
export function craft(look: Look) {
  const { light, tone } = look;
  const ink = spaceInks(look);
  const line = tone(light ? 0.74 : 0.7, ink.line);
  const shell = light ? "#ffffff" : tone(0.72, [214, 224, 240]);
  const panel = tone(light ? 0.26 : 0.42, ink.hull);
  const dark = tone(light ? 0.62 : 0.24, ink.hull);
  const glass = light ? tone(0.42, ink.teal) : tone(0.6, ink.teal);
  const wash = (colour: Rgb, k = 0.86) => tone(light ? k : k * 0.92, colour);
  const fill = (g: Pen, colour: string, width = 0.6) => {
    g.fillStyle = colour;
    g.fill();
    g.strokeStyle = line;
    g.lineWidth = width;
    g.stroke();
  };
  const poly = (g: Pen, points: readonly P[], colour: string, width?: number) => {
    g.beginPath();
    points.forEach(([x, y]) => g.lineTo(x, y));
    g.closePath();
    fill(g, colour, width);
  };
  const stroke = (g: Pen, points: readonly P[], width = 0.6, colour = line) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    points.forEach(([x, y]) => g.lineTo(x, y));
    g.stroke();
  };
  const lamp = (g: Pen, x: number, y: number, r: number, colour: Rgb, on = 1) => {
    if (!light && on) glow(g, x, y, r * 6, colour, 0.4 * on);
    g.fillStyle = on ? (light ? wash(colour, 0.92) : `rgba(${colour},${0.35 + on * 0.65})`) : dark;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  };

  /** A small shuttle with stubby wings, nose to the right. `burn` from 0 to 1 is how hard it pushes down. */
  const shuttle = (g: Pen, x: number, y: number, s = 1, burn = 0, gear = 1) =>
    at(g, x, y, s, () => {
      for (const dx of [-7, 6]) {
        stroke(g, [[dx, -4], [dx - 1.2, -1.2 * gear - 2 * (1 - gear)]], 0.8);
        if (gear > 0.5) stroke(g, [[dx - 2.8, -0.6], [dx + 0.6, -0.6]], 1.1);
      }
      if (burn)
        for (const dx of [-7.4, 5.4]) {
          const jet = g.createLinearGradient(0, -3, 0, 7 * burn);
          jet.addColorStop(0, `rgba(${ink.teal},.85)`);
          jet.addColorStop(1, `rgba(${ink.teal},0)`);
          g.fillStyle = jet;
          g.beginPath();
          g.moveTo(dx - 2, -3);
          g.lineTo(dx, 7 * burn);
          g.lineTo(dx + 2, -3);
          g.fill();
        }
      poly(g, [[-13, -7], [-16.4, -15.4], [-12.4, -15.4], [-6.4, -9.6]], wash(ink.coral), 0.6);
      g.beginPath();
      g.moveTo(-14, -4.6);
      g.bezierCurveTo(-14.6, -10, -6, -11.4, 0, -11.2);
      g.bezierCurveTo(8, -11, 14.4, -8, 16.6, -5.4);
      g.quadraticCurveTo(13, -3.4, 0, -3.2);
      g.lineTo(-12.6, -3.2);
      g.closePath();
      fill(g, shell, 0.7);
      g.save();
      g.clip();
      g.fillStyle = light ? "rgba(60,76,120,.14)" : "rgba(10,14,30,.3)";
      g.fillRect(-20, -5.6, 40, 4);
      g.fillStyle = wash(ink.coral);
      g.fillRect(-20, -7, 24, 1.1);
      g.restore();
      g.beginPath();
      g.moveTo(3.4, -10.6);
      g.quadraticCurveTo(9, -10, 12, -7.4);
      g.lineTo(4.4, -7.6);
      g.quadraticCurveTo(3, -8.6, 3.4, -10.6);
      fill(g, glass, 0.5);
      for (const dx of [-7.6, -4.4, -1.2]) {
        g.fillStyle = light ? dark : `rgb(${ink.lamp})`;
        g.beginPath();
        g.arc(dx, -8.6, 0.8, 0, TAU);
        g.fill();
      }
      poly(g, [[-15.4, -8.4], [-13.4, -9], [-13.4, -3.8], [-15.4, -4.4]], panel, 0.5);
      poly(g, [[-3, -5], [4, -5], [-2.6, -1.4], [-7, -1.8]], panel, 0.55);
    });
  /** A dish on a tripod, turned by `turn`; `call` from 0 to 1 is how far its signal has gone. */
  const dish = (g: Pen, x: number, y: number, s = 1, turn = 0, call = 0) =>
    at(g, x, y, s, () => {
      for (const dx of [-5, 5]) stroke(g, [[0, -7], [dx, 0]], 0.9);
      stroke(g, [[0, -8], [0, 0]], 0.7);
      stroke(g, [[-3, -3], [3, -3]], 0.5);
      g.save();
      g.translate(0, -9);
      g.rotate(-0.72 + turn);
      g.beginPath();
      g.moveTo(-7.6, -2.6);
      g.quadraticCurveTo(0, 7.4, 7.6, -2.6);
      g.closePath();
      fill(g, shell, 0.65);
      g.beginPath();
      g.ellipse(0, -2.6, 7.6, 1.7, 0, 0, TAU);
      fill(g, panel, 0.55);
      stroke(g, [[-3.6, -2.6], [0, -8], [3.6, -2.6]], 0.45);
      lamp(g, 0, -8.4, 1.05, ink.coral);
      if (call)
        for (let i = 0; i < 3; i++) {
          const u = (call + i / 3) % 1;
          g.globalAlpha = (1 - u) * 0.8;
          g.strokeStyle = wash(ink.teal);
          g.lineWidth = 0.8;
          g.beginPath();
          g.arc(0, -8, 3 + u * 11, -Math.PI * 0.76, -Math.PI * 0.24);
          g.stroke();
        }
      g.restore();
      g.globalAlpha = 1;
    });
  /** One for where there is little room, 13 high: thicker, on a foot, and without a light that would shine on words. */
  const smallDish = (g: Pen, x: number, y: number) =>
    at(g, x, y, 1, () => {
      stroke(g, [[0, -1], [0, -6]], 1.8);
      g.beginPath();
      g.roundRect(-4, -1.8, 8, 1.8, 0.8);
      fill(g, panel, 0.5);
      g.save();
      g.translate(0, -7);
      g.rotate(-0.66);
      g.beginPath();
      g.moveTo(-6, -1);
      g.quadraticCurveTo(0, 7.4, 6, -1);
      g.closePath();
      fill(g, shell, 0.65);
      g.beginPath();
      g.ellipse(0, -1, 6, 1.6, 0, 0, TAU);
      fill(g, panel, 0.55);
      stroke(g, [[0, -1], [0, -5]], 0.8);
      g.beginPath();
      g.arc(0, -5.2, 1.4, 0, TAU);
      fill(g, wash(ink.coral, 1), 0.4);
      g.restore();
    });
  /** A six-wheeled rover with a camera on a mast. */
  const rover = (g: Pen, x: number, y: number, s = 1, looks = 0) =>
    at(g, x, y, s, () => {
      stroke(g, [[-8, -3], [-3, -6], [0, -3], [3, -6], [8, -3]], 0.7);
      for (const dx of [-8, 0, 8]) {
        g.beginPath();
        g.arc(dx, -2.3, 2.3, 0, TAU);
        fill(g, dark, 0.5);
        g.fillStyle = shell;
        g.beginPath();
        g.arc(dx, -2.3, 0.8, 0, TAU);
        g.fill();
      }
      poly(g, [[-8, -6], [-6.4, -9.4], [7.6, -9.4], [8.6, -6]], shell, 0.6);
      stroke(g, [[-7.4, -7.4], [8.2, -7.4]], 0.6, wash(ink.amber));
      poly(g, [[-9, -10.8], [2, -10.8], [3, -9.6], [-8, -9.6]], wash(ink.blue), 0.5);
      for (const dx of [-5.6, -2.6, 0.2]) stroke(g, [[dx, -10.8], [dx + 0.6, -9.6]], 0.3);
      stroke(g, [[5, -9.4], [5, -14.6]], 0.8);
      g.save();
      g.translate(5, -15.6);
      g.rotate(looks);
      g.beginPath();
      g.roundRect(-2.6, -1.6, 5.4, 3.2, 0.9);
      fill(g, shell, 0.55);
      lamp(g, 1.4, 0, 0.9, ink.teal);
      g.restore();
    });
  /** A glass house with something growing in it. */
  const dome = (g: Pen, x: number, y: number, s = 1, lit = light ? 0 : 0.6) =>
    at(g, x, y, s, () => {
      if (lit) glow(g, 0, -5, 19, ink.lamp, 0.4 * lit);
      g.beginPath();
      g.arc(0, -1.6, 11, Math.PI, TAU);
      g.closePath();
      g.fillStyle = light ? `rgba(${ink.teal},${0.14 + lit * 0.1})` : `rgba(${ink.lamp},${0.1 + lit * 0.18})`;
      g.fill();
      const q = seeded(6);
      for (let i = 0; i < 7; i++) {
        const dx = -7 + i * 2.3;
        const h = (4 + q() * 3.6) * (1 - Math.abs(dx) / 16);
        stroke(g, [[dx, -1.8], [dx, -1.8 - h]], 0.5, wash(ink.leaf, 1));
        g.fillStyle = wash(ink.leaf, 0.7 + q() * 0.3);
        for (const k of [0.45, 0.75, 1]) {
          g.beginPath();
          g.ellipse(dx + (k * 10) % 2 - 0.6, -1.8 - h * k, 1.5, 0.95, 0.5 - k, 0, TAU);
          g.fill();
        }
      }
      g.strokeStyle = line;
      g.lineWidth = 0.6;
      g.beginPath();
      g.arc(0, -1.6, 11, Math.PI, TAU);
      g.stroke();
      g.globalAlpha = 0.6;
      g.lineWidth = 0.4;
      for (const rx of [3.8, 8]) {
        g.beginPath();
        g.ellipse(0, -1.6, rx, 11, 0, Math.PI, TAU);
        g.stroke();
      }
      g.beginPath();
      g.moveTo(-9.6, -7);
      g.lineTo(9.6, -7);
      g.stroke();
      g.globalAlpha = 1;
      g.strokeStyle = light ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.5)";
      g.lineWidth = 0.9;
      g.beginPath();
      g.arc(0, -1.6, 9.2, Math.PI * 1.16, Math.PI * 1.36);
      g.stroke();
      g.beginPath();
      g.roundRect(-12.4, -2.4, 24.8, 2.4, 0.8);
      fill(g, shell, 0.55);
    });
  /** Someone in a suit. `wave` turns the raised arm. */
  /** One for where there is little room, 16 high: most of it is helmet, and it waves. */
  const smallAstronaut = (g: Pen, x: number, y: number) =>
    at(g, x, y, 1, () => {
      g.beginPath();
      g.roundRect(-5.4, -8.6, 4, 6, 1.2);
      fill(g, panel, 0.5);
      for (const dx of [-2.1, 2.1]) {
        g.beginPath();
        g.roundRect(dx - 1.7, -3, 3.4, 3, 1);
        fill(g, shell, 0.55);
      }
      stroke(g, [[3, -6.4], [7.4, -10.6]], 3, line);
      stroke(g, [[3, -6.4], [7.2, -10.4]], 2, shell);
      g.beginPath();
      g.roundRect(-3.8, -8.4, 7.6, 6.4, 1.8);
      fill(g, shell, 0.6);
      g.fillStyle = wash(ink.coral, 1);
      g.fillRect(-3.5, -4, 7, 1.4);
      g.beginPath();
      g.arc(0, -11, 4.8, 0, TAU);
      fill(g, shell, 0.65);
      g.beginPath();
      g.ellipse(0.9, -10.9, 3.2, 2.7, 0, 0, TAU);
      fill(g, tone(light ? 0.7 : 0.42, ink.blue), 0.5);
      stroke(g, [[-0.6, -12.2], [0.4, -12.7]], 0.8, "rgba(255,255,255,.9)");
    });
  /** A rocket that lies on its cart, on the way to where it will stand. 34 wide and 7 high. */
  const carriedRocket = (g: Pen, x: number, y: number) =>
    at(g, x, y, 0.88, () => {
      g.beginPath();
      g.roundRect(-15, -2.8, 26, 1.4, 0.5);
      fill(g, panel, 0.5);
      for (const dx of [-12, -4, 4, 8.6]) {
        g.beginPath();
        g.arc(dx, -1.1, 1.1, 0, TAU);
        fill(g, dark, 0.4);
      }
      poly(g, [[-18, -8], [-11, -6.8], [-11, -3.6], [-18, -2.4]], wash(ink.coral, 1), 0.55);
      g.beginPath();
      g.moveTo(-16, -7.4);
      g.lineTo(9, -7.6);
      g.quadraticCurveTo(17, -7.2, 20, -5.1);
      g.quadraticCurveTo(17, -3, 9, -2.7);
      g.lineTo(-16, -2.9);
      g.closePath();
      fill(g, shell, 0.65);
      g.beginPath();
      g.moveTo(11, -7.5);
      g.quadraticCurveTo(17, -7.2, 20, -5.1);
      g.quadraticCurveTo(17, -3, 11, -2.8);
      g.closePath();
      fill(g, wash(ink.coral, 1), 0.5);
      for (const dx of [-5, 0.6, 6.2]) {
        g.beginPath();
        g.arc(dx, -5.2, 1.3, 0, TAU);
        fill(g, wash(ink.blue, 0.9), 0.4);
      }
    });
  /** A satellite that came back, its two wings still open. 40 wide and 7 high. */
  const satellite = (g: Pen, x: number, y: number) =>
    at(g, x, y, 1, () => {
      for (const side of [-1, 1]) {
        g.beginPath();
        g.roundRect(side < 0 ? -20 : 6, -5.6, 14, 4.6, 0.5);
        fill(g, wash(ink.blue, light ? 0.8 : 0.75), 0.55);
        for (const u of [9.5, 13, 16.5]) stroke(g, [[side * u, -5.6], [side * u, -1]], 0.45, "rgba(255,255,255,.75)");
        stroke(g, [[side * 6, -3.3], [side * 20, -3.3]], 0.45, "rgba(255,255,255,.75)");
        stroke(g, [[side * 4, -3.3], [side * 6, -3.3]], 1);
      }
      g.beginPath();
      g.roundRect(-4, -6.4, 8, 6.4, 1);
      fill(g, tone(light ? 0.62 : 0.8, ink.amber), 0.6);
      g.beginPath();
      g.arc(0, -3.2, 1.7, 0, TAU);
      fill(g, shell, 0.5);
    });
  /** Visitors: a flying saucer on its three feet, 23 wide and 7 high. */
  const saucer = (g: Pen, x: number, y: number) =>
    at(g, x, y, 0.88, () => {
      for (const dx of [-6, 0, 6]) stroke(g, [[dx * 0.8, -2], [dx, 0]], 0.9);
      g.beginPath();
      g.arc(0, -4, 4, Math.PI, TAU);
      g.closePath();
      fill(g, tone(light ? 0.4 : 0.6, ink.mint), 0.55);
      g.fillStyle = dark;
      g.beginPath();
      g.arc(0, -5, 1.2, 0, TAU);
      g.fill();
      g.beginPath();
      g.ellipse(0, -3.2, 13, 2.1, 0, 0, TAU);
      fill(g, shell, 0.6);
      for (const [i, dx] of [-8, -2.7, 2.7, 8].entries()) {
        g.fillStyle = wash(i % 2 ? ink.warn : ink.coral, 1);
        g.beginPath();
        g.arc(dx, -3, 0.95, 0, TAU);
        g.fill();
      }
    });
  const astronaut = (g: Pen, x: number, y: number, s = 1, colour: Rgb = ink.coral, wave = 0) =>
    at(g, x, y, s, () => {
      g.beginPath();
      g.roundRect(-4.6, -12, 3.4, 7, 1);
      fill(g, panel, 0.5);
      for (const dx of [-1.7, 1.5]) {
        g.beginPath();
        g.roundRect(dx - 1.3, -5.4, 2.7, 5.4, 1);
        fill(g, shell, 0.55);
      }
      g.save();
      g.translate(2, -10.6);
      g.rotate(-2.2 + wave);
      g.beginPath();
      g.roundRect(-1, 0, 2.1, 6, 1);
      fill(g, shell, 0.5);
      g.restore();
      g.beginPath();
      g.roundRect(-2.9, -12, 5.8, 7.4, 1.8);
      fill(g, shell, 0.6);
      stroke(g, [[-2.7, -6.6], [2.7, -6.6]], 0.9, wash(colour));
      g.fillStyle = wash(ink.teal);
      g.fillRect(-1.2, -10, 1.6, 1.2);
      g.save();
      g.translate(-2.4, -10.8);
      g.rotate(0.24);
      g.beginPath();
      g.roundRect(-1, 0, 2, 5.6, 1);
      fill(g, shell, 0.5);
      g.restore();
      g.beginPath();
      g.arc(0, -14.6, 3.6, 0, TAU);
      fill(g, shell, 0.6);
      g.beginPath();
      g.ellipse(0.9, -14.6, 2.3, 2, 0, 0, TAU);
      fill(g, light ? tone(0.6, ink.blue) : tone(0.5, ink.amber), 0.45);
      g.strokeStyle = "rgba(255,255,255,.8)";
      g.lineWidth = 0.5;
      g.beginPath();
      g.arc(0.7, -14.7, 1.3, 3.5, 4.7);
      g.stroke();
    });
  /** A tall ship on its fins, ready to go. */
  const rocket = (g: Pen, x: number, y: number, s = 1, colour: Rgb = ink.coral) =>
    at(g, x, y, s, () => {
      poly(g, [[-5, -12], [-11, -2], [-10.4, 0], [-4.6, -5]], wash(colour), 0.7);
      poly(g, [[5, -12], [11, -2], [10.4, 0], [4.6, -5]], wash(colour), 0.7);
      poly(g, [[-3.6, -4], [3.6, -4], [4.6, -1], [-4.6, -1]], dark, 0.6);
      g.beginPath();
      g.moveTo(-5, -4);
      g.bezierCurveTo(-8.4, -20, -6, -36, 0, -46);
      g.bezierCurveTo(6, -36, 8.4, -20, 5, -4);
      g.closePath();
      fill(g, shell, 0.8);
      g.save();
      g.clip();
      g.fillStyle = light ? "rgba(60,76,120,.13)" : "rgba(10,14,30,.3)";
      g.fillRect(2, -50, 10, 50);
      g.fillStyle = wash(colour);
      g.beginPath();
      g.moveTo(-9, -35.4);
      g.quadraticCurveTo(0, -33, 9, -35.4);
      g.lineTo(9, -50);
      g.lineTo(-9, -50);
      g.fill();
      g.fillRect(-9, -10.6, 18, 1.6);
      g.restore();
      for (const dy of [-26, -18]) {
        g.beginPath();
        g.arc(0, dy, dy < -20 ? 2.7 : 1.9, 0, TAU);
        fill(g, light ? glass : `rgb(${ink.lamp})`, 0.8);
      }
      stroke(g, [[0, -46], [0, -50]], 0.7);
    });
  /** A wheel that turns to make its own weight, with a dock in the middle. */
  const station = (g: Pen, x: number, y: number, s: number, turn: number) =>
    at(g, x, y, s, () => {
      g.rotate(-0.24);
      g.scale(1, 0.42);
      g.strokeStyle = panel;
      g.lineWidth = 3.6;
      g.beginPath();
      g.arc(0, 0, 15, 0, TAU);
      g.stroke();
      g.strokeStyle = line;
      g.lineWidth = 0.6;
      for (const r of [13.2, 16.8]) {
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.stroke();
      }
      for (let i = 0; i < 4; i++) {
        const a = turn + (i * Math.PI) / 2;
        stroke(g, [[Math.cos(a) * 3, Math.sin(a) * 3], [Math.cos(a) * 13, Math.sin(a) * 13]], 1.2);
      }
      for (let i = 0; i < 16; i++) {
        const a = turn + (i / 16) * TAU;
        g.fillStyle = light ? line : `rgb(${ink.lamp})`;
        g.beginPath();
        g.arc(Math.cos(a) * 15, Math.sin(a) * 15, 0.75, 0, TAU);
        g.fill();
      }
      g.scale(1, 1 / 0.42);
      g.beginPath();
      g.roundRect(-2.6, -6, 5.2, 12, 2);
      fill(g, shell, 0.6);
      lamp(g, 0, -7.4, 0.8, ink.coral);
    });
  /** A round glass helmet over a head 34 wide with its middle at 0, 0. */
  const helmet = (g: Pen) => {
    // The collar, and what sits on the side.
    g.beginPath();
    g.moveTo(-15.4, 13.4);
    g.quadraticCurveTo(0, 23.6, 15.4, 13.4);
    g.lineTo(17.2, 18.4);
    g.quadraticCurveTo(0, 28.4, -17.2, 18.4);
    g.closePath();
    fill(g, shell, 0.8);
    stroke(g, [[-9, 19.2], [-8.4, 22.6]], 0.5);
    stroke(g, [[9, 19.2], [8.4, 22.6]], 0.5);
    g.beginPath();
    g.arc(0, 21.4, 1.4, 0, TAU);
    fill(g, wash(ink.coral), 0.5);
    g.strokeStyle = panel;
    g.lineWidth = 2.6;
    g.beginPath();
    g.arc(0, 0, 21, 0, TAU);
    g.stroke();
    g.strokeStyle = line;
    g.lineWidth = 0.6;
    for (const r of [19.7, 22.3]) {
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.stroke();
    }
    for (const side of [-1, 1]) {
      g.beginPath();
      g.roundRect(side * 22.2 - 2.4, -5, 4.8, 10, 1.8);
      fill(g, shell, 0.7);
    }
    stroke(g, [[22.4, -5], [22.4, -14]], 0.8);
    lamp(g, 22.4, -15, 1.5, ink.coral);
    // Light on the glass, out where there are no letters.
    g.strokeStyle = light ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.7)";
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(0, 0, 21, Math.PI * 1.14, Math.PI * 1.42);
    g.stroke();
  };

  return { ink, line, shell, panel, dark, glass, wash, poly, stroke, fill, lamp, at, shuttle, dish, smallDish, rover, dome, astronaut, smallAstronaut, carriedRocket, satellite, saucer, rocket, station, helmet };
}
export type Craft = ReturnType<typeof craft>;
