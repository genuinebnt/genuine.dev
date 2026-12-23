import { TAU, type Look, type Pen } from "../look";
import { fill, line } from "../pen";
import { onamInks } from "./inks";

const ROWERS = 21;

/** The snake boat: a hull a hundred feet long and hardly wider than two people, its stern raised high and its bow low over the water. */
export function snakeBoat(look: Look) {
  const { light, tone } = look;
  const { hull, brass, skin, water } = onamInks(look);
  const timber = tone(light ? 0.9 : 0.42, hull);
  const lit = tone(light ? 0.7 : 0.66, hull);
  const gilt = tone(light ? 0.95 : 0.9, brass);
  const body = [tone(light ? 0.86 : 0.56, skin), tone(light ? 0.94 : 0.48, skin)];
  const cloth = light ? "#fffdf6" : tone(0.8, [236, 232, 222]);
  const blade = tone(light ? 0.8 : 0.6, light ? [120, 82, 54] : [196, 156, 118]);

  /** Where the gunwale is: `u` from 0 at the bow to 1 at the stern. */
  const deck = (u: number) => -2.2 - 4.2 * Math.max(0, u - 0.02) * 0.4 - 24 * Math.max(0, (u - 0.8) / 0.2) ** 2.1;

  /** 220 long, heading left, its waterline at 0. `beat` is where the rowers are in their stroke, in turns. */
  const boat = (g: Pen, beat: number, { crew = true } = {}) => {
    const L = 220;
    const x = (u: number) => -L / 2 + u * L;
    const stroke = Math.sin(beat * TAU);
    const reach = Math.cos(beat * TAU);
    if (crew) {
      // The far side's rowers, half hidden by the near ones.
      for (let i = 0; i < ROWERS; i++) rower(g, x(0.13 + (i / ROWERS) * 0.66) + 2.4, deck(0.4) - 1.2, stroke, reach, 0.86, i);
      // Two who sing and keep time, on their feet in the middle, and the helmsmen on the raised stern.
      for (const [u, tall] of [[0.44, 9.4], [0.475, 9]]) standing(g, x(u), deck(u) + 1, tall, 0);
      for (const [u, tall] of [[0.8, 9.6], [0.835, 9.8], [0.872, 9.6]]) {
        const y = deck(u) + 1;
        line(g, blade, 0.8, `M${x(u) - 2.4} ${y - 6.4} L${x(u) + 7.6} 3`);
        standing(g, x(u), y, tall, 0.04 * stroke);
      }
    }
    // The hull: a long low beak, and a stern like a raised hood.
    g.fillStyle = timber;
    g.beginPath();
    g.moveTo(x(0) - 7, -4.2);
    g.quadraticCurveTo(x(0.03), -2.4, x(0.08), deck(0.08));
    for (let u = 0.1; u <= 1.001; u += 0.02) g.lineTo(x(u), deck(u));
    g.quadraticCurveTo(x(1) + 3.4, deck(1) - 4, x(1) + 6, deck(1) - 3);
    g.quadraticCurveTo(x(1) + 6.4, deck(1) + 6, x(0.985), deck(1) + 11.6);
    g.quadraticCurveTo(x(0.94), 1.4, x(0.8), 2.4);
    g.quadraticCurveTo(x(0.5), 3.4, x(0.16), 1.8);
    g.quadraticCurveTo(x(0.05), 0.4, x(0) - 7, -4.2);
    g.fill();
    g.strokeStyle = lit;
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(x(0.02), -3);
    for (let u = 0.06; u <= 1.001; u += 0.02) g.lineTo(x(u), deck(u) + 0.8);
    g.stroke();
    g.strokeStyle = gilt;
    g.lineWidth = 0.5;
    g.beginPath();
    for (let u = 0.8; u <= 1.001; u += 0.02) g.lineTo(x(u), deck(u) + 2.6);
    g.stroke();
    // Brass bosses down the stern, and a band of brass at the bow.
    g.fillStyle = gilt;
    for (const [u, r] of [[0.994, 1.5], [0.976, 1.25], [0.957, 1.05], [0.937, 0.9], [0.916, 0.75]]) {
      g.beginPath();
      g.arc(x(u) + 1.4, deck(u) + 6, r, 0, TAU);
      g.fill();
    }
    fill(g, gilt, `M${x(0) - 7} -4.2 Q${x(0.01)} -3 ${x(0.03)} -2.9 L${x(0.028)} -1.2 Q${x(0.005)} -2 ${x(0) - 7} -4.2 Z`);
    if (crew) for (let i = 0; i < ROWERS; i++) rower(g, x(0.13 + (i / ROWERS) * 0.66), deck(0.4), stroke, reach, 1, i + 1, true);
  };
  const head = (g: Pen, x: number, y: number, i: number) => {
    g.fillStyle = body[i % 2];
    g.beginPath();
    g.arc(x, y, 1.35, 0, TAU);
    g.fill();
    g.fillStyle = light ? "rgb(44,32,30)" : tone(0.16, [120, 100, 96]);
    g.beginPath();
    g.arc(x + 0.2, y - 0.3, 1.4, Math.PI * 0.95, Math.PI * 2.1);
    g.fill();
  };
  const rower = (g: Pen, x: number, y: number, stroke: number, reach: number, size: number, i: number, near = false) => {
    const lean = -0.2 - reach * 0.16;
    g.save();
    g.translate(x, y + 0.8);
    g.scale(size, size);
    g.fillStyle = cloth;
    g.fillRect(-1.7, -1.8, 3.6, 1.8);
    g.rotate(lean);
    g.fillStyle = body[(i + 1) % 2];
    g.beginPath();
    g.moveTo(-1.3, -1.4);
    g.quadraticCurveTo(-1.6, -5.6, 0, -5.8);
    g.quadraticCurveTo(1.7, -5.6, 1.2, -1.4);
    g.fill();
    head(g, -0.2, -7.2, i);
    g.restore();
    if (!near) return;
    const [hx, hy] = [x - 3 - reach * 1.4, y - 3.2 - stroke * 0.9];
    const [bx, by] = [x - 3.6 - reach * 3.4, y + 6.4 - Math.max(0, stroke) * 3.2];
    line(g, body[i % 2], 0.8, `M${x - 0.8} ${y - 4.4} L${hx} ${hy + 1}`);
    line(g, blade, 0.65, `M${hx + 0.8} ${hy - 2.4} L${bx} ${by - 2}`);
    line(g, blade, 1.25, `M${bx + 0.2} ${by - 2.4} L${bx - 0.2} ${by}`);
    if (stroke < 0) {
      g.strokeStyle = light ? "#fff" : tone(0.6, water);
      g.lineWidth = 0.45;
      g.beginPath();
      g.moveTo(bx - 2.2, 4.4);
      g.lineTo(bx + 1.8, 4.4);
      g.stroke();
    }
  };
  const standing = (g: Pen, x: number, y: number, tall: number, lean: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(lean);
    fill(g, cloth, `M-1.5 0 L-1.3 ${-tall * 0.5} H1.3 L1.5 0 Z`);
    fill(g, body[0], `M-1.3 ${-tall * 0.48} Q-1.6 ${-tall * 0.84} 0 ${-tall * 0.86} Q1.6 ${-tall * 0.84} 1.3 ${-tall * 0.48} Z`);
    line(g, body[1], 0.75, `M-1 ${-tall * 0.76} L-2.6 ${-tall * 0.56} M1 ${-tall * 0.76} L2.4 ${-tall * 0.54}`);
    line(g, gilt, 0.4, `M-1.4 ${-tall * 0.06} H1.4`);
    head(g, 0, -tall, 0);
    g.restore();
  };

  /** A small country boat with nobody in it, 60 long. */
  const canoe = (g: Pen) => {
    fill(g, timber, "M-32 -7 Q-20 -1.4 0 -1.2 Q20 -1.4 33 -8 Q24 3.6 0 4 Q-22 3.6 -32 -7 Z");
    line(g, lit, 0.7, "M-31 -6.4 Q-20 -.8 0 -.4 Q20 -.8 32 -7.2");
    line(g, tone(light ? 0.6 : 0.3, hull), 0.6, "M-27 -2 Q0 3.4 27 -2.4");
    line(g, blade, 1, "M-13 -1.6 L18 -3.4");
    fill(g, blade, "M17 -4.6 l8 -1.4 l.6 1.8 l-8 1.2 z");
    fill(g, lit, "M-9 -1.4 h3 v2 h-3 z M8 -1.4 h3 v2 h-3 z");
  };
  return { boat, canoe };
}
