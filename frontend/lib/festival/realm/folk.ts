import { TAU, glow, type Look, type Pen, type Rgb } from "../look";
import type { Runes } from "./runes";

/**
 * The peoples of this world, from the storybook kinds that belong to nobody. Each stands with its feet at x, y; `on` from 0 to 1 is how
 * far it is into what it does, and `since` the seconds it has been at it.
 */
export function folk(look: Look, { ink, line, wash, paint, stroke, shape, at, crystal, spark }: Runes) {
  const { light, tone } = look;
  const hair = { dark: light ? "#5b4636" : "#8d7360", red: light ? "#c9713a" : "#d98a55", pale: light ? "#f1e3b8" : "#d8cba4", white: light ? "#f4f4f8" : "#d3d6e4" };
  const skin = wash(ink.skin, 0.96);
  const metal = light ? tone(0.34, ink.rock) : tone(0.66, ink.rock);
  const leather = wash(ink.wood, 0.86);
  const eye = (g: Pen, x: number, y: number) => {
    g.fillStyle = light ? "#2c2a3a" : "#14141c";
    g.beginPath();
    g.arc(x, y, 0.52, 0, TAU);
    g.fill();
  };
  const boots = (g: Pen, xs: number[], h: number, colour = leather) => {
    for (const x of xs) {
      g.beginPath();
      g.moveTo(x - 1.3, -h);
      g.lineTo(x + 1.3, -h);
      g.lineTo(x + 1.4, -1.5);
      g.quadraticCurveTo(x + 3, -1.4, 2.9 + x, 0);
      g.lineTo(x - 1.4, 0);
      g.closePath();
      paint(g, colour, 0.5);
    }
  };

  /** An elf with a long cloak, drawing a bow at nothing in particular. */
  const elf = (g: Pen, x: number, y: number, s: number, on: number, since: number) =>
    at(g, x, y, s, () => {
      // Cloak behind, then the figure.
      g.beginPath();
      g.moveTo(-1.4, -19.4);
      g.bezierCurveTo(-5.6, -15, -6.6 - Math.sin(since * 1.7) * on, -6, -7.4 - Math.sin(since * 1.7) * 1.4 * on, -0.6);
      g.quadraticCurveTo(-3, -1.6, 1.4, -0.8);
      g.lineTo(2, -18.6);
      paint(g, wash(ink.leaf, 0.78), 0.65);
      boots(g, [-1, 2.2], 6.4);
      shape(g, [[-2.2, -18.4], [2.8, -18.4], [3.3, -12], [4, -5.6], [-2.6, -5.6], [-1.8, -12]], wash(ink.silver, 0.66), 0.6);
      stroke(g, [[-1.9, -12.4], [3.2, -12.4]], 1.1, wash(ink.gold));
      // The bow, and the arm that draws it.
      const pull = 1.4 + on * 4.4;
      g.strokeStyle = wash(ink.wood, 1);
      g.lineWidth = 1.15;
      g.beginPath();
      g.moveTo(8.2, -26);
      g.bezierCurveTo(12.6, -22, 12.6, -10, 8.2, -6);
      g.stroke();
      stroke(g, [[8.2, -26], [9 - pull, -16.2], [8.2, -6]], 0.35);
      if (on > 0.05) {
        const colour = ink.rune;
        stroke(g, [[9 - pull, -16.2], [15, -16.2]], 0.8, `rgba(${colour},${on})`);
        spark(g, 15.4, -16.2, 2.2 + Math.sin(since * 6) * 0.4, colour, on);
      }
      stroke(g, [[2, -17.2], [11.2, -16.2]], 1.9, wash(ink.leaf, 0.9));
      stroke(g, [[-1, -17], [3.6 - pull * 0.6, -14.2], [9 - pull, -16.2]], 1.7, wash(ink.leaf, 0.9));
      // Hair, face, and the ear that tells you.
      g.beginPath();
      g.moveTo(-0.4, -26);
      g.bezierCurveTo(-4.4, -25.6, -4.4, -18, -4.8, -14);
      g.quadraticCurveTo(-1.6, -15.4, -0.4, -19.4);
      g.lineTo(2.2, -25);
      paint(g, hair.pale, 0.55);
      g.beginPath();
      g.ellipse(0.9, -21.8, 2.7, 3.1, 0, 0, TAU);
      paint(g, skin, 0.55);
      shape(g, [[-0.6, -21.2], [-5.4, -25], [-0.2, -23.2]], skin, 0.5);
      g.beginPath();
      g.moveTo(-1.8, -22.8);
      g.quadraticCurveTo(-1.6, -25.8, 1.4, -25.6);
      g.quadraticCurveTo(3.8, -25, 3.6, -22.8);
      g.quadraticCurveTo(1.6, -24.4, -1.8, -22.8);
      paint(g, hair.pale, 0.45);
      eye(g, 2.2, -21.8);
    });

  /** A dwarf smith at the anvil. */
  const dwarf = (g: Pen, x: number, y: number, s: number, on: number, since: number) =>
    at(g, x, y, s, () => {
      const blow = Math.abs(Math.sin(since * 3)) ** 2;
      const lift = on * (1 - blow);
      // Anvil on a stump.
      shape(g, [[7, 0], [7.6, -4.6], [14.4, -4.6], [15, 0]], leather, 0.6);
      stroke(g, [[9.4, -0.6], [9.6, -4.2]], 0.4);
      stroke(g, [[12.4, -0.6], [12.2, -4.2]], 0.4);
      shape(g, [[8.6, -4.8], [9.8, -6.6], [9.4, -7.8], [5.4, -9.2], [16, -9.4], [16, -8], [12.8, -7.4], [12.4, -6.4], [13.6, -4.8]], metal, 0.6);
      const heat = 0.35 + 0.65 * on;
      if (!light) glow(g, 11.6, -10, 9, ink.ember, 0.5 * heat);
      g.fillStyle = light ? `rgba(${ink.ember},${0.5 + 0.5 * on})` : `rgb(${ink.ember})`;
      g.beginPath();
      g.roundRect(9, -10.6, 5.6, 1.3, 0.5);
      g.fill();
      if (on > 0.3 && blow > 0.86) for (const [dx, dy, r] of [[-1, -4, 1.5], [3, -5.4, 1.9], [5.6, -3, 1.3]]) spark(g, 11.6 + dx, -10.4 + dy, r, ink.gold, on);
      boots(g, [-3.2, 1.8], 4, tone(light ? 0.62 : 0.4, ink.wood));
      g.beginPath();
      g.moveTo(-5.6, -12.4);
      g.quadraticCurveTo(-7, -4, -5, -3);
      g.lineTo(4, -3);
      g.quadraticCurveTo(5.8, -5, 4.4, -12.4);
      g.closePath();
      paint(g, wash(ink.rose, 0.66), 0.65);
      shape(g, [[-3.4, -9.6], [2.8, -9.6], [3.6, -2.6], [-4, -2.6]], leather, 0.5);
      stroke(g, [[-5.8, -7.4], [4.8, -7.4]], 1.3, tone(light ? 0.66 : 0.34, ink.wood));
      g.fillStyle = wash(ink.gold);
      g.fillRect(-1.4, -8.3, 2, 1.8);
      // The hammer arm comes down on the metal.
      g.save();
      g.translate(3.2, -12);
      g.rotate(0.42 - lift * 1.7 - (1 - on) * 0.1);
      stroke(g, [[0, 0], [5.6, 0]], 2.5, skin);
      stroke(g, [[5, 2.2], [5, -5.4]], 1, wash(ink.wood, 1));
      g.beginPath();
      g.roundRect(2.6, -8.4, 5.4, 3.6, 0.7);
      paint(g, metal, 0.55);
      g.restore();
      stroke(g, [[-4.6, -11.6], [-6, -7.6], [-3.4, -6]], 2.3, skin);
      // A beard in two plaits, and the helmet.
      g.beginPath();
      g.arc(-0.6, -15.8, 3.7, 0, TAU);
      paint(g, skin, 0.55);
      g.beginPath();
      g.moveTo(-4.4, -16.4);
      g.quadraticCurveTo(-5.2, -10, -2.6, -6.4);
      g.lineTo(-1.6, -8.4);
      g.lineTo(-0.4, -5.4);
      g.lineTo(0.8, -8.4);
      g.lineTo(2, -6.4);
      g.quadraticCurveTo(4.4, -10, 3.4, -16.4);
      g.quadraticCurveTo(1.8, -14, 0.4, -14.4);
      g.quadraticCurveTo(-1.8, -13.6, -4.4, -16.4);
      paint(g, hair.red, 0.6);
      for (const dx of [-2.6, -0.5, 1.7]) stroke(g, [[dx, -12.8], [dx * 0.95, -8.6]], 0.35);
      g.fillStyle = wash(ink.gold);
      for (const dx of [-2.2, 1.5]) g.fillRect(dx - 0.7, -8.6, 1.5, 1);
      g.beginPath();
      g.arc(0.7, -15.2, 1.1, 0, TAU);
      paint(g, wash(ink.skin, 1), 0.45);
      eye(g, 1.9, -16.4);
      g.beginPath();
      g.moveTo(-4.9, -17);
      g.quadraticCurveTo(-4.8, -22, -0.4, -22);
      g.quadraticCurveTo(3.9, -21.8, 3.9, -17);
      g.closePath();
      paint(g, metal, 0.6);
      g.fillStyle = wash(ink.gold);
      g.fillRect(-5, -17.9, 9, 1.2);
      stroke(g, [[-0.5, -22], [-0.5, -18]], 0.6);
      for (const side of [-1, 1]) {
        g.beginPath();
        g.moveTo(-0.5 + side * 3.6, -19);
        g.quadraticCurveTo(-0.5 + side * 7.4, -19.6, -0.5 + side * 7, -24);
        g.quadraticCurveTo(-0.5 + side * 5.4, -21, -0.5 + side * 3, -20.8);
        paint(g, light ? "#fbf6e6" : "#cfc8b4", 0.5);
      }
    });

  /** A mage in a hood with a staff, a book open in the air when awake. */
  const mage = (g: Pen, x: number, y: number, s: number, on: number, since: number) =>
    at(g, x, y, s, () => {
      const bob = Math.sin(since * 1.9) * 0.9 * on;
      if (!light && on) glow(g, -9, -15, 16, ink.magic, 0.32 * on);
      // Robe with a hem of stars.
      g.beginPath();
      g.moveTo(-2, -19.6);
      g.bezierCurveTo(-4.6, -14, -5.6, -6, -7, 0);
      g.quadraticCurveTo(0, 1, 7, 0);
      g.bezierCurveTo(5.4, -6, 4.4, -14, 2.4, -19.6);
      paint(g, wash(ink.magic, light ? 0.62 : 0.66), 0.65);
      g.save();
      g.clip();
      g.fillStyle = light ? "rgba(52,34,104,.13)" : "rgba(8,6,26,.3)";
      g.beginPath();
      g.moveTo(1, -20);
      g.bezierCurveTo(1.6, -12, 1, -6, 2.4, 2);
      g.lineTo(9, 2);
      g.lineTo(6, -20);
      g.fill();
      g.fillStyle = wash(ink.gold);
      g.fillRect(-9, -2.8, 18, 0.9);
      g.restore();
      for (const [dx, dy] of [[-4, -5], [0.4, -4.6], [4.2, -5.2]]) spark(g, dx, dy, 0.95, ink.gold, light ? 1 : 0.8);
      stroke(g, [[-3.4, -11.4], [3.6, -11.4]], 0.9, wash(ink.gold));
      // Staff with a crystal held in its crook.
      stroke(g, [[8.4, 0], [8, -22]], 1.2, wash(ink.wood, 1));
      g.strokeStyle = wash(ink.wood, 1);
      g.beginPath();
      g.moveTo(8, -21.6);
      g.bezierCurveTo(4.6, -24, 5, -29, 8.6, -29.4);
      g.bezierCurveTo(11.6, -29.2, 11.8, -26, 10.4, -25);
      g.stroke();
      crystal(g, 8.3, -23.4, 4.6, 1.5, 0, ink.rune, 0.4 + on * 0.6);
      for (const [from, to] of [[[2, -17], [8.2, -14.4]], [[-1.8, -17], [-7.2, -13.6 + bob * 0.4]]] as const) {
        g.beginPath();
        g.moveTo(from[0], from[1] - 1.2);
        g.lineTo(to[0], to[1] - 1.4);
        g.lineTo(to[0] - Math.sign(to[0]) * 0.6, to[1] + 3);
        g.lineTo(from[0], from[1] + 2.6);
        g.closePath();
        paint(g, wash(ink.magic, light ? 0.7 : 0.74), 0.55);
        g.beginPath();
        g.arc(to[0], to[1], 1.2, 0, TAU);
        paint(g, skin, 0.45);
      }
      // The hood, a face in it, and a short white beard.
      g.beginPath();
      g.moveTo(-4.6, -17.4);
      g.bezierCurveTo(-5.6, -24, -2.4, -27.4, 1.6, -28);
      g.bezierCurveTo(3.8, -25.6, 5, -21.4, 4.4, -17.4);
      g.quadraticCurveTo(0, -15.6, -4.6, -17.4);
      paint(g, wash(ink.magic, light ? 0.74 : 0.6), 0.65);
      g.beginPath();
      g.ellipse(0.5, -20.8, 2.8, 3.3, 0, 0, TAU);
      paint(g, skin, 0.5);
      g.beginPath();
      g.moveTo(-2.2, -20.2);
      g.quadraticCurveTo(-1.6, -14.4, 0.7, -13.4);
      g.quadraticCurveTo(3, -14.8, 3.2, -20.2);
      g.quadraticCurveTo(0.6, -18.4, -2.2, -20.2);
      paint(g, hair.white, 0.5);
      eye(g, -0.5, -21.4);
      eye(g, 1.9, -21.4);
      // The book rests on the hand, and opens in the air.
      g.save();
      g.translate(-8.6, -14.4 - on * 3 + bob);
      const open = 0.5 + on * 0.5;
      for (const side of [-1, 1]) {
        shape(g, [[0, 0.8], [side * 5 * open, -0.6], [side * 5 * open, -4.2], [0, -2.8]], light ? "#fffaf0" : "#ddd6c4", 0.5);
        for (const v of [-0.4, -1.4]) stroke(g, [[side * 1, v - 0.6], [side * 4 * open, v - 1.3]], 0.3);
      }
      g.restore();
      if (on)
        for (let i = 0; i < 4; i++) {
          const u = (since * 0.4 + i / 4) % 1;
          spark(g, -8.6 + Math.sin(i * 2 + u * 4) * 4, -20 - u * 11, 1.7 * (1 - u * 0.4), i % 2 ? ink.gold : ink.magic, on * Math.sin(Math.PI * u));
        }
    });

  /** An orc with a big drum. */
  const orc = (g: Pen, x: number, y: number, s: number, on: number, since: number) =>
    at(g, x, y, s, () => {
      const beat = Math.sin(since * 5.4) * on;
      const green = wash(ink.orc, 0.82);
      boots(g, [-3.8, 1.6], 6, tone(light ? 0.6 : 0.38, ink.wood));
      shape(g, [[-5.8, -10.4], [4.8, -10.4], [5.4, -4.4], [2.6, -3], [-0.6, -5], [-3.6, -3], [-6.4, -4.4]], leather, 0.6);
      g.beginPath();
      g.moveTo(-7.4, -18.6);
      g.quadraticCurveTo(-1, -21.4, 6, -18.6);
      g.quadraticCurveTo(6.4, -13, 4.6, -9.6);
      g.lineTo(-5.8, -9.6);
      g.quadraticCurveTo(-7.6, -13, -7.4, -18.6);
      paint(g, green, 0.65);
      stroke(g, [[-6.4, -18], [4, -10.4]], 1.7, leather);
      g.beginPath();
      g.arc(-0.2, -14, 1.2, 0, TAU);
      paint(g, wash(ink.gold), 0.45);
      // Fur over one shoulder.
      g.beginPath();
      g.moveTo(-8.4, -16.4);
      for (let i = 0; i <= 5; i++) g.lineTo(-8.4 + i * 1.5, i % 2 ? -15 : -17);
      g.quadraticCurveTo(-1.6, -20.6, -4.4, -20.6);
      g.quadraticCurveTo(-8, -20.4, -8.4, -16.4);
      paint(g, light ? "#d8cbb6" : "#91866f", 0.55);
      // Head: brow, ears, a pair of small tusks and a smile.
      for (const side of [-1, 1]) shape(g, [[0.6 + side * 3, -23.6], [0.6 + side * 7.4, -25.6], [0.6 + side * 3.6, -21.8]], green, 0.5);
      g.beginPath();
      g.roundRect(-3.2, -27, 7.6, 7.8, 3);
      paint(g, green, 0.6);
      stroke(g, [[-1.8, -24.4], [3.4, -24.4]], 0.9, tone(light ? 0.92 : 0.5, ink.orc));
      eye(g, -0.6, -23.3);
      eye(g, 2.4, -23.3);
      stroke(g, [[-1.4, -21], [0.8, -20.5], [3.2, -21]], 0.5);
      for (const dx of [-1, 2.7]) shape(g, [[dx - 0.5, -20.9], [dx, -22.4], [dx + 0.5, -20.9]], light ? "#fffdf2" : "#e2dcc8", 0.35);
      shape(g, [[-0.6, -27], [0.4, -30.4], [1.6, -27]], hair.dark, 0.5);
      // The drum, on the ground in front.
      g.beginPath();
      g.moveTo(5.4, -9.6);
      g.quadraticCurveTo(4.6, -4, 6.6, 0);
      g.lineTo(15.4, 0);
      g.quadraticCurveTo(17.4, -4, 16.6, -9.6);
      g.closePath();
      paint(g, wash(ink.ember, 0.66), 0.6);
      for (let i = 0; i < 4; i++) stroke(g, [[6 + i * 2.8, -9], [7.4 + i * 2.6, -0.6], [8.6 + i * 2.6, -9]], 0.45);
      g.beginPath();
      g.ellipse(11, -9.8, 5.8, 1.6, 0, 0, TAU);
      paint(g, light ? "#fbf1dc" : "#cbbfa6", 0.55);
      for (const [side, shoulder] of [[-1, 4.6], [1, 5.6]] as const) {
        const up = Math.max(0, side * beat) * 5 + 1;
        const hand = [10.6 + side * 2.4, -13.6 - up] as const;
        stroke(g, [[side < 0 ? -5.8 : shoulder, -16.8], [side < 0 ? 2.6 : 9.6, -14 - up * 0.4], hand], 2.4, green);
        stroke(g, [hand, [hand[0] + 0.4, -11.4 - up * 0.7]], 0.9, wash(ink.wood, 1));
        g.beginPath();
        g.arc(hand[0] + 0.5, -11 - up * 0.7, 1.2, 0, TAU);
        paint(g, light ? "#fff" : "#ddd", 0.4);
      }
      if (on)
        for (const r of [0, 0.5]) {
          const u = (since * 0.86 + r) % 1;
          g.globalAlpha = on * (1 - u) * 0.7;
          g.strokeStyle = wash(ink.gold);
          g.lineWidth = 0.7;
          g.beginPath();
          g.ellipse(11, -11 - u * 6, 5 + u * 6, 1.4 + u * 1.6, 0, Math.PI * 1.1, Math.PI * 1.9);
          g.stroke();
          g.globalAlpha = 1;
        }
    });

  /** A halfling on a stone, with a lantern, a full pack and bare feet. */
  const halfling = (g: Pen, x: number, y: number, s: number, on: number, since: number) =>
    at(g, x, y, s, () => {
      g.beginPath();
      g.moveTo(-8, 0);
      g.bezierCurveTo(-9, -4.4, -5, -6.6, -1, -6.2);
      g.bezierCurveTo(4, -6.2, 5.8, -3.4, 5.6, 0);
      g.closePath();
      paint(g, tone(light ? 0.28 : 0.36, ink.rock), 0.6);
      stroke(g, [[-5, -2.4], [-2.6, -3.8], [-0.4, -3]], 0.4);
      // The pack, with a rolled blanket and a pan on it.
      g.beginPath();
      g.roundRect(-9, -15, 6, 8.6, 2);
      paint(g, leather, 0.6);
      g.beginPath();
      g.roundRect(-9.8, -17.4, 7, 2.9, 1.4);
      paint(g, wash(ink.rose, 0.7), 0.5);
      g.beginPath();
      g.arc(-9.6, -9.4, 1.9, 0, TAU);
      paint(g, metal, 0.5);
      // Legs over the front of the stone, and the feet.
      for (const [dx, dy] of [[4.4, -1.4], [6, -2.8]]) {
        stroke(g, [[-0.6, -7], [dx - 0.6, -7], [dx, dy]], 2.1, wash(ink.wood, 0.66));
        g.beginPath();
        g.ellipse(dx + 1, dy + 0.4, 2, 1, 0.1, 0, TAU);
        paint(g, skin, 0.45);
      }
      g.beginPath();
      g.moveTo(-3.6, -14.4);
      g.quadraticCurveTo(-4.4, -8, -3.4, -6.2);
      g.lineTo(2.2, -6.2);
      g.quadraticCurveTo(3, -10, 1.8, -14.4);
      g.closePath();
      paint(g, wash(ink.leaf, 0.7), 0.6);
      stroke(g, [[-0.6, -14], [-0.4, -6.6]], 0.45);
      for (const v of [-12.4, -10, -7.8]) {
        g.fillStyle = wash(ink.gold);
        g.beginPath();
        g.arc(0.3, v, 0.45, 0, TAU);
        g.fill();
      }
      g.beginPath();
      g.arc(-0.6, -17.2, 3.1, 0, TAU);
      paint(g, skin, 0.55);
      shape(g, [[-2.6, -16.8], [-5, -18.8], [-2.4, -18.6]], skin, 0.45);
      g.fillStyle = hair.dark;
      g.strokeStyle = line;
      for (const [dx, dy, r] of [[-3, -19.4, 1.5], [-1.4, -20.6, 1.7], [0.6, -20.4, 1.5], [1.8, -19.2, 1.1], [-3.4, -17.8, 1.1]]) {
        g.beginPath();
        g.arc(dx, dy, r, 0, TAU);
        g.fill();
      }
      eye(g, 0.9, -17.4);
      stroke(g, [[0.2, -15.6], [1.2, -15.8]], 0.4);
      // The lantern, held up when somebody comes by.
      const lift = on * 5 + Math.sin(since * 2) * 0.4 * on;
      const [lx, ly] = [8, -10.4 - lift];
      stroke(g, [[0.8, -13], [4.4, -10.8 - lift * 0.4], [lx, ly]], 1.8, wash(ink.leaf, 0.78));
      if (!light || on) glow(g, lx, ly + 3.4, 8 + on * 8, ink.lamp, (light ? 0.3 : 0.4) + on * 0.3);
      stroke(g, [[lx, ly], [lx, ly + 1]], 0.6);
      g.beginPath();
      g.roundRect(lx - 1.7, ly + 1.2, 3.4, 4.4, 0.8);
      paint(g, light ? "#ffe2a4" : `rgb(${ink.lamp})`, 0.55);
      stroke(g, [[lx - 1.9, ly + 1.3], [lx + 1.9, ly + 1.3]], 0.9);
      stroke(g, [[lx - 1.9, ly + 5.6], [lx + 1.9, ly + 5.6]], 0.9);
    });

  /** Somebody small on a road: a cloak, a head and what they carry. */
  const traveller = (g: Pen, x: number, y: number, s: number, kind: "elf" | "dwarf" | "mage" | "orc" | "halfling", step = 0) =>
    at(g, x, y, s, () => {
      const [h, w, colour] = ({ elf: [11, 3.4, ink.leaf], dwarf: [7, 4.4, ink.rose], mage: [11, 4, ink.magic], orc: [10.4, 5, ink.wood], halfling: [6, 3, ink.gold] } as const satisfies Record<string, readonly [number, number, Rgb]>)[kind];
      for (const side of [-1, 1]) stroke(g, [[side * w * 0.22, -h * 0.3], [side * w * 0.22 + side * Math.sin(step) * 1.1, 0]], 1.1);
      g.beginPath();
      g.moveTo(-w * 0.32, -h * 0.76);
      g.lineTo(w * 0.32, -h * 0.76);
      g.lineTo(w * 0.56, -h * 0.14);
      g.lineTo(-w * 0.56, -h * 0.14);
      g.closePath();
      paint(g, wash(colour, 0.76), 0.45);
      g.beginPath();
      g.arc(0, -h * 0.88, 1.5, 0, TAU);
      paint(g, kind === "orc" ? wash(ink.orc, 0.9) : skin, 0.4);
      if (kind === "dwarf") shape(g, [[-1.4, -h * 0.84], [1.4, -h * 0.84], [0, -h * 0.4]], hair.red, 0.3);
      if (kind === "elf") {
        shape(g, [[-1.6, -h * 0.98], [1, -h * 1.02], [-1.2, -h * 0.6]], hair.pale, 0.3);
        stroke(g, [[-2.6, -h], [-3.6, -h * 0.6], [-2.6, -h * 0.2]], 0.5, wash(ink.wood, 1));
      }
      if (kind === "mage") {
        shape(g, [[-1.8, -h * 0.84], [0.2, -h * 1.12], [1.8, -h * 0.84]], wash(ink.magic, 0.86), 0.35);
        stroke(g, [[3, 0], [3, -h * 1.16]], 0.6, wash(ink.wood, 1));
        if (!light) glow(g, 3, -h * 1.22, 6, ink.rune, 0.7);
        g.fillStyle = `rgb(${ink.rune})`;
        g.beginPath();
        g.arc(3, -h * 1.22, 1, 0, TAU);
        g.fill();
      }
      if (kind === "orc") {
        stroke(g, [[3.4, 0], [3.4, -h * 1.5]], 0.6, wash(ink.wood, 1));
        shape(g, [[3.4, -h * 1.5], [8, -h * 1.4], [6.8, -h * 1.22], [8, -h * 1.06], [3.4, -h * 1.02]], wash(ink.ember, 0.8), 0.4);
      }
      if (kind === "halfling") {
        g.beginPath();
        g.roundRect(-3, -h * 0.8, 2, 3, 0.6);
        paint(g, leather, 0.35);
      }
    });

  return { elf, dwarf, mage, orc, halfling, traveller, skin, metal, leather };
}
