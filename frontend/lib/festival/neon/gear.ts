import { TAU, glow, type Look, type Pen, type Rgb } from "../look";
import { standAt as at } from "../pen";
import type { Signs } from "./signs";

type P = readonly [number, number];

/** What stands on the edges of the page. Everything has its foot at x, y; `on` from 0 to 1 is how awake it is. */
export function gear(look: Look, { ink, tube, letters }: Signs) {
  const { light, tone } = look;
  const line = tone(light ? 0.76 : 0.66, ink.line);
  const shell = light ? "#ffffff" : tone(0.66, [214, 212, 240]);
  const steel = tone(light ? 0.3 : 0.4, ink.wall);
  const dark = tone(light ? 0.8 : 0.12, ink.wall);
  const wash = (colour: Rgb, k = 0.8) => tone(light ? k : k * 0.92, colour);
  const fill = (g: Pen, colour: string, width = 0.6) => {
    g.fillStyle = colour;
    g.fill();
    g.strokeStyle = line;
    g.lineWidth = width;
    g.stroke();
  };
  const plate = (g: Pen, x: number, y: number, w: number, h: number, r: number, colour: string, width?: number) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    fill(g, colour, width);
  };
  const stroke = (g: Pen, points: readonly P[], width = 0.7, colour = line) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    points.forEach(([x, y]) => g.lineTo(x, y));
    g.stroke();
  };
  const dot = (g: Pen, x: number, y: number, r: number, colour: Rgb, on = 1) => {
    if (!light && on) glow(g, x, y, r * 6, colour, 0.36 * on);
    g.fillStyle = on ? `rgba(${colour},${0.4 + on * 0.6})` : steel;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  };

  /** What rises from the pot of a stall whose foot is at 0, 0. */
  const steam = (g: Pen, on: number, since: number) => {
    for (let i = 0; i < 3; i++) {
      const u = (since * 0.35 + i / 3) % 1;
      g.strokeStyle = `rgba(${light ? ink.wall : [230, 226, 255]},${0.42 * on * Math.sin(Math.PI * u)})`;
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(9 + i * 1.6, -25 - u * 8);
      g.bezierCurveTo(6 + i * 2, -28 - u * 8, 13 + i, -30 - u * 9, 10 + i * 1.8, -34 - u * 9);
      g.stroke();
    }
  };
  /** A stall under an awning, with a pot that steams. */
  const stall = (g: Pen, x: number, y: number, s: number, on: number, since: number) =>
    at(g, x, y, s, () => {
      steam(g, on, since);
      if (!light) glow(g, 0, -11, 24, ink.lamp, 0.26 + on * 0.2);
      for (const dx of [-14, 14]) stroke(g, [[dx, 0], [dx, -20]], 1);
      g.fillStyle = light ? "rgba(255,220,160,.5)" : `rgba(${ink.lamp},.62)`;
      g.fillRect(-13.4, -19, 26.8, 11);
      // The cook, a rack of bowls, the pot.
      g.beginPath();
      g.moveTo(-7.6, -8);
      g.quadraticCurveTo(-7.4, -12.6, -4, -12.8);
      g.quadraticCurveTo(-0.6, -12.6, -0.4, -8);
      fill(g, wash(ink.violet), 0.5);
      g.beginPath();
      g.arc(-4, -14.6, 2.2, 0, TAU);
      fill(g, light ? "#f3d3b6" : "#c99f80", 0.5);
      g.beginPath();
      g.moveTo(-6.3, -15);
      g.quadraticCurveTo(-4, -18.6, -1.7, -15);
      fill(g, shell, 0.5);
      for (const [dx, colour] of [[3.4, ink.pink], [6.4, ink.cyan]] as const) {
        g.beginPath();
        g.arc(dx, -10.4, 1.4, 0, Math.PI);
        fill(g, wash(colour), 0.4);
      }
      plate(g, 8.2, -11.8, 4.8, 3.8, 0.8, steel, 0.5);
      plate(g, -15.4, -8.4, 30.8, 8.4, 1, wash(ink.pink, light ? 0.72 : 0.6), 0.65);
      g.fillStyle = light ? "rgba(255,255,255,.6)" : "rgba(255,255,255,.24)";
      for (let i = 0; i < 6; i++) g.fillRect(-13.4 + i * 4.7, -6.6, 0.7, 5.2);
      g.fillStyle = shell;
      g.fillRect(-15.8, -9.2, 31.6, 1.3);
      // Three strips of cloth hang from the roof.
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.moveTo(-17 + i * 5.7, -21);
        g.lineTo(-17 + (i + 1) * 5.7, -21);
        g.lineTo(-17.2 + (i + 1) * 5.74, -17);
        g.quadraticCurveTo(-14.2 + i * 5.7, -15.4, -17.2 + i * 5.74, -17);
        g.closePath();
        fill(g, i % 2 ? shell : wash(ink.cyan), 0.5);
      }
      plate(g, -17.6, -22.6, 35.2, 2.2, 0.8, steel, 0.6);
    });

  /** A machine that sells cans. */
  const machine = (g: Pen, x: number, y: number, s: number, on: number, brand = "404") =>
    at(g, x, y, s, () => {
      if (!light) glow(g, 0, -13, 21, ink.cyan, 0.14 + on * 0.24);
      plate(g, -8, -26, 16, 25, 1.6, wash(ink.cyan, light ? 0.7 : 0.6), 0.7);
      for (const dx of [-7, 4]) plate(g, dx, -1.4, 3, 1.6, 0.3, dark, 0.4);
      plate(g, -6.4, -21.4, 10, 13.6, 0.8, on > 0.4 || !light ? (light ? "#fff" : `rgba(214,250,255,${0.42 + on * 0.45})`) : tone(0.12, ink.wall), 0.5);
      for (let v = 0; v < 3; v++)
        for (let u = 0; u < 4; u++) {
          g.fillStyle = wash([ink.pink, ink.amber, ink.lime, ink.violet][(u + v * 2) % 4], 0.9);
          g.beginPath();
          g.roundRect(-5.6 + u * 2.3, -20.2 + v * 4.3, 1.6, 2.9, 0.4);
          g.fill();
          g.fillStyle = line;
          g.fillRect(-6.2, -17.1 + v * 4.3, 9.6, 0.35);
        }
      plate(g, 4.8, -20.6, 2.2, 3.4, 0.4, dark, 0.35);
      for (let v = 0; v < 3; v++) dot(g, 5.9, -15.4 + v * 2.2, 0.55, [ink.lime, ink.amber, ink.pink][v], 0.6 + on * 0.4);
      plate(g, -5.4, -6, 8, 2.6, 0.6, dark, 0.45);
      g.fillStyle = shell;
      g.fillRect(-7, -24.6, 14, 1.9);
      letters(g, brand, 0, -23.6, 2.6, ink.pink, 1);
    });

  /** A cooling unit with its fan, and a plant that likes the warm air. */
  const cooler = (g: Pen, x: number, y: number, s: number, on: number, since: number) =>
    at(g, x, y, s, () => {
      for (const dx of [-9, 5]) stroke(g, [[dx, 0], [dx, -3]], 1.2);
      plate(g, -12, -15, 21, 12.4, 1.4, shell, 0.7);
      g.beginPath();
      g.arc(-4.4, -8.8, 4.9, 0, TAU);
      fill(g, dark, 0.55);
      g.save();
      g.translate(-4.4, -8.8);
      g.rotate(since * 5 * on + 0.4);
      for (let i = 0; i < 4; i++) {
        g.rotate(TAU / 4);
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(3.6, -2.6, 0.8, -4.4);
        g.quadraticCurveTo(-0.6, -2.4, 0, 0);
        g.fillStyle = steel;
        g.fill();
      }
      g.restore();
      for (const r of [2.4, 4.9]) {
        g.strokeStyle = light ? "rgba(255,255,255,.7)" : line;
        g.lineWidth = 0.35;
        g.beginPath();
        g.arc(-4.4, -8.8, r, 0, TAU);
        g.stroke();
      }
      for (let i = 0; i < 4; i++) stroke(g, [[2.6, -12.6 + i * 1.7], [7.2, -12.6 + i * 1.7]], 0.5);
      dot(g, 6.6, -5, 0.7, ink.lime, 0.5 + on * 0.5);
      // Pipe to the roof, then the pot.
      g.strokeStyle = steel;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(9, -6);
      g.quadraticCurveTo(12.4, -6, 12.4, 0);
      g.stroke();
      g.beginPath();
      g.moveTo(15.4, -5);
      g.lineTo(22.6, -5);
      g.lineTo(21.6, 0);
      g.lineTo(16.4, 0);
      g.closePath();
      fill(g, wash(ink.pink), 0.55);
      const sway = Math.sin(since * 2.2) * 0.8 * on;
      for (const [dx, h, lean] of [[17.4, 8, -4], [19, 11.4, 0.4], [20.6, 8.4, 4.4]]) {
        g.beginPath();
        g.moveTo(dx, -5);
        g.quadraticCurveTo(dx + lean * 0.2 - 1.6, -5 - h * 0.6, dx + lean + sway, -5 - h);
        g.quadraticCurveTo(dx + lean * 0.5 + 1.8, -5 - h * 0.5, dx + 0.6, -5);
        fill(g, wash(ink.lime, 0.72), 0.45);
      }
    });

  // ── Low things, for where another card is right above ──
  /** A taxi that needs no wheels, 27 wide and 7 high. */
  const taxi = (g: Pen, x: number, y: number) =>
    at(g, x, y, 1, () => {
      g.fillStyle = `rgba(${ink.cyan},${light ? 0.75 : 0.9})`;
      for (const dx of [-9, 4]) g.fillRect(dx, -0.9, 5, 1.1);
      g.beginPath();
      g.moveTo(-13, -1.4);
      g.quadraticCurveTo(-13.6, -3.8, -11, -4.1);
      g.lineTo(-6.6, -4.4);
      g.quadraticCurveTo(-4, -7, 0, -7);
      g.quadraticCurveTo(4.4, -7, 7, -4.2);
      g.quadraticCurveTo(13.6, -3.8, 13.4, -1.4);
      g.closePath();
      fill(g, light ? "#ffc94d" : tone(0.86, ink.amber), 0.6);
      for (const [from, to] of [[-4.9, -0.6], [0.6, 4.7]]) {
        g.beginPath();
        g.moveTo(from, -4.2);
        g.lineTo(from < 0 ? -2.4 : from, -6);
        g.lineTo(from < 0 ? to : 2.4, -6);
        g.lineTo(to, -4.2);
        g.closePath();
        fill(g, dark, 0.3);
      }
      g.fillStyle = dark;
      for (let i = 0; i < 8; i++) g.fillRect(-7.2 + i * 1.8, -3.4 + (i % 2) * 0.9, 1.8, 0.9);
      dot(g, 12.4, -2.9, 0.9, [255, 246, 200]);
      dot(g, -12.4, -2.9, 0.8, ink.pink);
    });
  /** A cat asleep, 17 wide and 6 high, in a collar that glows, beside a bowl of noodles. */
  const cat = (g: Pen, x: number, y: number) =>
    at(g, x, y, 1, () => {
      const fur = light ? tone(0.74, ink.wall) : tone(0.62, ink.wall);
      stroke(g, [[-16.4, -0.9], [-9, -0.9]], 1.9, fur);
      g.beginPath();
      g.moveTo(-15, 0);
      g.bezierCurveTo(-16, -7.4, -5, -7, -3, -4);
      g.lineTo(-2.6, 0);
      g.closePath();
      fill(g, fur, 0.4);
      g.beginPath();
      g.moveTo(-3.6, -4);
      g.lineTo(-3.4, -6.9);
      g.lineTo(-1.4, -5.4);
      g.lineTo(0.6, -5.4);
      g.lineTo(2.2, -6.9);
      g.lineTo(2.6, -3.4);
      g.bezierCurveTo(2.8, 0.4, -3.8, 0.4, -3.6, -4);
      g.closePath();
      fill(g, fur, 0.4);
      for (const dx of [-1.8, 1]) stroke(g, [[dx - 0.7, -2.9], [dx, -2.4], [dx + 0.7, -2.9]], 0.5, shell);
      stroke(g, [[-4.6, -4.6], [-4.2, -1]], 1.3, `rgb(${ink.cyan})`);
      stroke(g, [[11, -4], [17.6, -7]], 0.7, tone(light ? 0.7 : 0.8, ink.amber));
      stroke(g, [[11.4, -3.6], [18.4, -5.8]], 0.7, tone(light ? 0.7 : 0.8, ink.amber));
      g.beginPath();
      g.moveTo(7.4, -4);
      g.lineTo(16.6, -4);
      g.quadraticCurveTo(16, 0, 13.6, 0);
      g.lineTo(10.4, 0);
      g.quadraticCurveTo(8, 0, 7.4, -4);
      fill(g, wash(ink.pink, 0.9), 0.5);
    });
  /** What it says over a door, 26 wide and 7 high. */
  const board = (g: Pen, x: number, y: number, says: string, colour: Rgb) =>
    at(g, x, y, 1, () => {
      plate(g, -13, -7, 26, 7, 1.2, light ? tone(0.86, ink.wall) : tone(0.12, ink.wall), 0.6);
      letters(g, says, 0, -3.4, 5.6, colour, 1);
    });
  /** Three cans out of the machine; one fell over. */
  const cans = (g: Pen, x: number, y: number) =>
    at(g, x, y, 1, () => {
      const can = (colour: Rgb) => {
        plate(g, -1.9, -6, 3.8, 6, 0.8, wash(colour, 0.95), 0.5);
        g.fillStyle = shell;
        g.fillRect(-1.6, -4.1, 3.2, 1.8);
        stroke(g, [[-1.4, -6], [1.4, -6]], 0.9, steel);
      };
      at(g, -9, 0, 1, () => can(ink.pink));
      at(g, -4, 0, 1, () => can(ink.cyan));
      g.translate(9.4, -1.9);
      g.rotate(-Math.PI / 2);
      can(ink.lime);
    });

  /** A delivery drone on its pad; `up` lifts it. */
  const drone = (g: Pen, x: number, y: number, s: number, up: number, since: number) =>
    at(g, x, y, s, () => {
      plate(g, -10, -1.4, 20, 1.8, 0.7, steel, 0.5);
      for (const dx of [-8, 8]) dot(g, dx, -1.8, 0.7, ink.amber, 0.7);
      g.translate(0, -1.6 - up * 11 - Math.sin(since * 2.6) * 1.1 * up);
      g.rotate(Math.sin(since * 1.4) * 0.05 * up);
      if (up && !light) glow(g, 0, 4, 14, ink.cyan, 0.3 * up);
      for (const dx of [-4.6, 4.6]) stroke(g, [[dx * 0.8, -5], [dx, 0]], 0.8);
      plate(g, -3.6, -5.4, 7.2, 5.2, 0.7, light ? tone(0.5, ink.amber) : tone(0.66, ink.amber), 0.5);
      stroke(g, [[0, -5.4], [0, -0.2]], 0.5);
      stroke(g, [[-11, -9.4], [11, -9.4]], 1.3, steel);
      g.beginPath();
      g.moveTo(-7, -9.6);
      g.quadraticCurveTo(-6, -12.6, 0, -12.8);
      g.quadraticCurveTo(6, -12.6, 7, -9.6);
      g.quadraticCurveTo(5, -6, 0, -5.8);
      g.quadraticCurveTo(-5, -6, -7, -9.6);
      fill(g, shell, 0.65);
      plate(g, -3.8, -10.8, 7.6, 2.7, 1.3, dark, 0.4);
      for (const dx of [-1.6, 1.6]) dot(g, dx, -9.5, 0.65, ink.cyan, 1);
      for (const dx of [-11, 11]) {
        plate(g, dx - 1, -11.6, 2, 3.4, 0.5, dark, 0.4);
        const spin = up ? 5.6 * Math.abs(Math.cos(since * 21 + dx)) + 1.4 : 6;
        g.beginPath();
        g.ellipse(dx, -12.2, spin, 0.7, 0, 0, TAU);
        g.fillStyle = up ? `rgba(${light ? ink.wall : ink.cyan},.5)` : steel;
        g.fill();
      }
    });

  /** A round lens that looks back: the reading tools' button, and the corner of a card. */
  const lens = (g: Pen, R: number) => {
    g.strokeStyle = tone(light ? 0.2 : 0.3, ink.wall);
    g.lineWidth = 5.4;
    g.beginPath();
    g.arc(0, 0, R - 1.2, 0, TAU);
    g.stroke();
    for (const [r, w] of [[R + 1.5, 0.9], [R - 3.9, 0.7]]) {
      g.strokeStyle = line;
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.stroke();
    }
    for (const [from, to, colour] of [[-2.5, -1.1, ink.pink], [0.1, 1.2, ink.cyan], [1.9, 2.7, ink.violet]] as const)
      tube(g, colour, 1, 0.9, () => {
        g.beginPath();
        g.arc(0, 0, R - 1.2, from, to);
        g.stroke();
      });
    for (let i = 0; i < 3; i++) {
      g.save();
      g.rotate((i * TAU) / 3 + 0.5);
      plate(g, -3, -R - 4.4, 6, 3.6, 0.9, steel, 0.6);
      g.restore();
    }
  };

  /** A headset, for the reader's own picture. The middle of the picture is at 0, 0 and it is 17 from there to its edge. */
  const headset = (g: Pen) => {
    g.strokeStyle = steel;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, 19, Math.PI * 1.06, Math.PI * 1.94);
    g.stroke();
    g.strokeStyle = line;
    g.lineWidth = 0.6;
    for (const r of [17.4, 20.6]) {
      g.beginPath();
      g.arc(0, 0, r, Math.PI * 1.04, Math.PI * 1.96);
      g.stroke();
    }
    for (const side of [-1, 1]) {
      g.save();
      g.scale(side, 1);
      plate(g, 15.4, -5.4, 6.4, 11.4, 2.4, shell, 0.7);
      plate(g, 14.2, -4, 2.4, 8.6, 1, dark, 0.4);
      dot(g, 19, 0.4, 1.5, side < 0 ? ink.pink : ink.cyan);
      if (side > 0) {
        stroke(g, [[19.4, -5.4], [21.4, -14]], 0.8);
        dot(g, 21.5, -14.6, 1, ink.pink);
      }
      g.restore();
    }
  };

  /** A thick wire that runs along an edge and drops over it, with a clip. */
  const wire = (g: Pen, from: number, to: number, sag: number, colour: Rgb) => {
    g.strokeStyle = tone(light ? 0.56 : 0.5, colour);
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(from, 0);
    g.quadraticCurveTo((from + to) / 2, sag * 2, to, 0);
    g.stroke();
  };

  return { line, shell, steel, dark, wash, fill, plate, stroke, dot, stall, machine, cooler, drone, taxi, cat, board, cans, lens, headset, wire, steam };
}
