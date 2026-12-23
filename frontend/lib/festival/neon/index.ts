import { SCENE } from "../backdrop";
import { around, edge, standingRoom, type Costume, type Drawing, type Footer, type MakeCostume, type Part } from "../costume";
import { TAU, seeded, smooth, type Box, type Pen } from "../look";
import { worldTools } from "../worldTools";
import { city } from "./city";
import { gear } from "./gear";
import { signs } from "./signs";
import { neonTools } from "./tools";

const PERIOD = 40;

/** A city of neon in the rain. Point at a card and what stands on it wakes up. */
export const neon: MakeCostume = (look, moving) => {
  const { light, tone, ground } = look;
  const neonSigns = signs(look);
  const { ink, tube, sign } = neonSigns;
  const things = gear(look, neonSigns);
  const { steel, wash, plate, stroke, dot, stall, machine, cooler, drone, lens, headset, wire } = things;
  const town = city(look, neonSigns);
  const tools = neonTools(look, neonSigns, things, town);
  const onTools = worldTools(tools);

  const scene: Costume["scene"] = [{ still: town.still, movesIn: { x: 900, y: 0, w: 540, h: 190 }, move: (g, t) => town.move(g, t, PERIOD, moving) }];

  /** Wires from the header, with a small sign and a lantern on them. */
  const fromHeader: Drawing = {
    area: { x: 560, y: 0, w: 124, h: 46 },
    still: (g) => {
      wire(g, 566, 678, 9, ink.wall);
      wire(g, 574, 662, 6, ink.pink);
      const drop = (u: number) => 18 * 2 * u * (1 - u) * 0.5 * 2;
      for (const u of [0.32, 0.66]) stroke(g, [[566 + 112 * u, drop(u) - 0.4], [566 + 112 * u, drop(u) + 7]], 0.7);
      sign(g, { x: 566 + 112 * 0.32, y: drop(0.32) + 14, kind: "flat", says: "{ }", ink: "cyan", size: 8 }, 1);
      sign(g, { x: 566 + 112 * 0.66, y: drop(0.66) + 15, kind: "round", says: "λ", ink: "pink", size: 7.6 }, 1);
    },
  };

  // ── The parts of the page ──
  const spot = (box: Box, seed: number) => {
    const q = seeded(seed * 41 + 7);
    const inset = box.r + 26 + q() * Math.min(46, box.w * 0.1);
    return q() < 0.66 ? box.w - inset : inset;
  };
  /** A tube along the top edge, with the wire that feeds it. */
  const strip = (g: Pen, box: Box, x: number, seed: number, on: number) => {
    const way = x > box.w / 2 ? -1 : 1;
    const from = x + way * 24;
    const to = x + way * Math.min(88, box.w * 0.3);
    const colour = [ink.pink, ink.cyan, ink.violet][seed % 3];
    tube(g, colour, 0.75 + on * 0.25, 0.8, () => {
      g.beginPath();
      g.moveTo(from, 0);
      g.lineTo(to, 0);
      g.stroke();
    });
    for (const u of [from, to]) plate(g, u - 1.4, -1.3, 2.8, 2.6, 0.7, steel, 0.4);
    // It fades into the card's own edge, so it does not read as a border.
    const tail = g.createLinearGradient(to, 0, to + way * 60, 0);
    tail.addColorStop(0, `rgba(${colour},.5)`);
    tail.addColorStop(1, `rgba(${colour},0)`);
    g.fillStyle = tail;
    g.fillRect(Math.min(to, to + way * 60), -0.3, 60, 0.8);
  };
  const card = (part: Part): Drawing => {
    const { box, index } = part;
    const free = standingRoom(part, spot(box, index + 3), 19, 27);
    const x = free ?? spot(box, index + 3);
    const kind = index % 4;
    const draw = (g: Pen, away: number, since: number) => {
      strip(g, box, x, index, away);
      // Where the words over the card come too close, only the tube is there.
      if (free === null) return;
      if (kind === 0) stall(g, x, 0.4, 0.94, away, since);
      else if (kind === 1) drone(g, x, 0.4, 1, smooth(away), since);
      else if (kind === 2) machine(g, x, 0.4, 0.94, away);
      else cooler(g, x, 0.4, 1, away, since);
    };
    return {
      area: edge(box, 42, 8),
      still: (g) => draw(g, 0, 0),
      touched: { area: edge(box, 46, 8), lasts: 0, draw },
    };
  };

  /** The progress ring is a neon tube in a round housing, lit as far as the reader has come. */
  const halo = ({ box, share }: Part): Drawing => ({
    area: around(box, 9),
    still: (g) => {
      const R = box.w / 2;
      g.save();
      g.translate(R, R);
      g.strokeStyle = tone(light ? 0.14 : 0.16, ink.wall);
      g.lineWidth = 8.4;
      g.beginPath();
      g.arc(0, 0, R - 2.6, 0, TAU);
      g.stroke();
      const ring = (from: number, to: number) => () => {
        g.beginPath();
        g.arc(0, 0, R - 2.6, from, to);
        g.stroke();
      };
      const top = -Math.PI / 2;
      const end = top + TAU * share;
      if (share < 0.99) tube(g, ink.cyan, 0, 1.6, ring(end + 0.1, top + TAU - 0.1));
      if (share > 0.01) {
        const half = top + (end - top) * 0.5;
        tube(g, ink.cyan, 1, 1.6, ring(top + 0.06, half));
        tube(g, ink.pink, 1, 1.6, ring(half, end));
      }
      for (let i = 0; i < 8; i++) {
        g.save();
        g.rotate((i * TAU) / 8);
        plate(g, -1.5, -R - 1.4, 3, 8, 0.8, steel, 0.5);
        g.restore();
      }
      g.restore();
    },
  });

  /** A section's line is a trace on a board: it steps aside, meets a chip and ends in a joint. */
  const trace = ({ box, index }: Part): Drawing => ({
    area: around(box, 11),
    still: (g) => {
      const y = box.h / 2;
      const q = seeded(index * 29 + 6);
      g.fillStyle = ground;
      g.fillRect(0, y - 2, box.w, 4);
      const colours = [ink.cyan, ink.pink, ink.violet];
      const chip = box.w * (0.42 + q() * 0.26);
      const quiet = tone(light ? 0.36 : 0.34, ink.wall);
      const path = (points: [number, number][], colour: string, width: number) => stroke(g, points, width, colour);
      const step = 5;
      path([[4, y], [chip * 0.3, y], [chip * 0.3 + step, y - step], [chip * 0.62, y - step], [chip * 0.62 + step, y], [chip - 14, y]], quiet, 1);
      path([[chip * 0.42, y + step], [chip * 0.78, y + step], [chip * 0.78 + step - 2, y + 2.4], [chip - 14, y + 2.4]], quiet, 0.8);
      path([[chip + 14, y], [chip + (box.w - chip) * 0.4, y], [chip + (box.w - chip) * 0.4 + step, y + step], [chip + (box.w - chip) * 0.7, y + step], [chip + (box.w - chip) * 0.7 + step, y], [box.w - 6, y]], quiet, 1);
      const colour = colours[index % 3];
      tube(g, colour, 1, 0.75, () => {
        g.beginPath();
        g.moveTo(chip * 0.62 + step, y);
        g.lineTo(chip - 14, y);
        g.stroke();
      });
      for (const [px, py] of [[4, y], [chip * 0.42, y + step], [box.w - 5, y]]) {
        g.strokeStyle = quiet;
        g.lineWidth = 1;
        g.fillStyle = ground;
        g.beginPath();
        g.arc(px, py, 2.1, 0, TAU);
        g.fill();
        g.stroke();
      }
      g.fillStyle = quiet;
      for (let i = 0; i < 5; i++) for (const side of [-1, 1]) g.fillRect(chip - 9.4 + i * 4.4, y + side * 6.6 - 1, 1.4, 2);
      plate(g, chip - 12, y - 5.6, 24, 11.2, 1.4, light ? tone(0.8, ink.wall) : tone(0.2, ink.wall), 0.6);
      neonSigns.letters(g, ["fn", "0x", "=>"][index % 3], chip, y + 0.4, 6.4, colour, 1);
    },
  });

  const round = (by: number, draw: (g: Pen, box: Box) => void) => ({ box }: Part): Drawing => ({
    area: around(box, by),
    still: (g) => {
      g.save();
      g.translate(box.w / 2, box.h / 2);
      draw(g, box);
      g.restore();
    },
  });
  const roundButton = round(9, (g, box) => lens(g, box.w / 2));
  const avatar = round(15, (g, box) => {
    g.scale((box.w / 34) * 0.96, (box.w / 34) * 0.96);
    headset(g);
  });

  const mast = (g: Pen, x: number, h: number, colour: readonly number[]) => {
    stroke(g, [[x, 0.4], [x, -h]], 0.8);
    for (const [k, a] of [[0.45, 2.6], [0.7, 1.8]]) stroke(g, [[x - a, -h * k], [x + a, -h * k]], 0.6);
    dot(g, x, -h - 0.6, 1, colour);
  };
  const dress: Costume["dress"] = (part) => {
    const { box, index } = part;
    switch (part.kind) {
      case "card":
        return card(part);
      case "tile":
        return {
          area: { x: -3, y: -3, w: box.w + 6, h: box.h + 6 },
          still: (g) => {
            // Two corners of each tile are tubes, like a lit frame that is mostly off.
            const colour = [ink.cyan, ink.violet, ink.pink][index % 3];
            for (const [x, y, sx, sy] of [[0, 0, 1, 1], [box.w, box.h, -1, -1]])
              tube(g, colour, 0.62, 0.6, () => {
                g.beginPath();
                g.moveTo(x, y + sy * (box.r + 13));
                g.lineTo(x, y + sy * box.r);
                g.quadraticCurveTo(x, y, x + sx * box.r, y);
                g.lineTo(x + sx * (box.r + 17), y);
                g.stroke();
              });
          },
        };
      case "button":
        return index % 2
          ? null
          : {
              area: edge(box, 7, 6),
              still: (g) => {
                for (const [i, colour] of [ink.lime, ink.amber].entries()) {
                  plate(g, box.r + 4 + i * 7, -1.7, 4, 2.3, 0.6, steel, 0.4);
                  g.fillStyle = `rgb(${colour})`;
                  g.beginPath();
                  g.arc(box.r + 6 + i * 7, -2.2, 0.95, 0, TAU);
                  g.fill();
                }
              },
            };
      case "bar":
        return {
          area: edge(box, 16, 8),
          still: (g) => {
            const x = index % 2 ? box.r + 10 : box.w - box.r - 14;
            mast(g, x, box.w > 200 ? 8.6 : 5.6, index % 2 ? ink.cyan : ink.pink);
            if (box.w < 200) return;
            const way = index % 2 ? 1 : -1;
            plate(g, x + way * 12 - 4, -3.6, 8, 3.8, 0.7, steel, 0.5);
            dot(g, x + way * 12 + 2, -1.8, 0.6, ink.lime);
          },
        };
      case "avatar":
        return avatar(part);
      case "rule":
        return trace(part);
      case "ring":
        return halo(part);
      case "tools":
        return roundButton(part);
      default:
        return onTools(part);
    }
  };

  // ── The footer: roofs, and the train going by behind them ──
  const footer = ({ w, field, bars, ground: base }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    const block = (g: Pen, x: number, wide: number, high: number, face: number, seed: number) => {
      g.fillStyle = tone(face, ink.wall);
      g.fillRect(x, -high, wide, high + 1);
      g.fillStyle = tone(face * (light ? 1.24 : 0.7), ink.wall);
      g.fillRect(x + wide * 0.72, -high, wide * 0.28, high + 1);
      town.windows(g, x, -high, wide * 0.72, high, seed, 1, light ? 0.4 : 0.34);
      g.fillStyle = tone(face * 1.5, ink.wall);
      g.fillRect(x - 1, -high - 0.8, wide + 2, 1.8);
    };
    return [
      {
        area: { x: 0, y: -124, w, h: 124 + Math.max(8, base) },
        still: (g) => {
          for (const [from, wide, seed] of [[0, 150, 3], [fromRight(1050), 392, 5]]) {
            const q = seeded(seed);
            for (let x = from; x < from + wide; x += 13 + q() * 12) {
              const u = (x - from) / wide;
              const rise = from ? smooth(u * 2.2) : 1 - smooth(u * 1.1);
              const high = (14 + q() * 46) * rise + 3;
              g.fillStyle = tone(light ? 0.1 : 0.08, ink.wall);
              g.fillRect(x, -high * 1.3, 15, high * 1.3 + 1);
            }
          }
          block(g, fromRight(1148), 26, 26, light ? 0.18 : 0.14, 61);
          block(g, fromRight(1196), 34, 46, light ? 0.2 : 0.15, 62);
          block(g, fromRight(1252), 28, 33, light ? 0.24 : 0.18, 63);
          block(g, fromRight(1306), 40, 70, light ? 0.22 : 0.17, 64);
          block(g, fromRight(1360), 32, 50, light ? 0.26 : 0.2, 65);
          block(g, fromRight(1402), 44, 84, light ? 0.24 : 0.18, 66);
          block(g, -4, 40, 42, light ? 0.22 : 0.17, 67);
          block(g, 48, 26, 24, light ? 0.18 : 0.14, 68);
          town.roof(g, fromRight(1326), -70, 1, light ? 0.22 : 0.17);
          town.roof(g, fromRight(1213), -46, 0, light ? 0.22 : 0.17);
          town.roof(g, fromRight(1376), -50, 2, light ? 0.24 : 0.18);
          town.roof(g, fromRight(1424), -84, 0, light ? 0.24 : 0.18);
          town.roof(g, 18, -42, 2, light ? 0.22 : 0.17);
          sign(g, { x: fromRight(1304), y: -44, kind: "tall", says: "EOF", ink: "pink", size: 9 }, 1);
          sign(g, { x: fromRight(1400), y: -62, kind: "round", says: "λ", ink: "amber", size: 9 }, 1);
          sign(g, { x: fromRight(1196), y: -26, kind: "tall", says: "ok", ink: "lime", size: 8 }, 1);
          sign(g, { x: 38, y: -24, kind: "tall", says: "fn", ink: "cyan", size: 8 }, 1);
          stall(g, fromRight(1266), 0.4, 1.2, 0, 0);
          machine(g, fromRight(1348), 0.4, 1.06, 0.6);
          machine(g, 88, 0.4, 0.96, 0.6);
          cooler(g, 116, 0.4, 0.96, 0, 0);
          if (field) {
            g.save();
            g.translate(field.x, field.y);
            mast(g, field.w - 18, 8.6, ink.pink);
            g.restore();
          }
          for (const [i, bar] of bars.entries()) {
            if (bar.h < 14) continue;
            // A tall day is a tower with a light on its roof.
            const x = bar.x + bar.w / 2;
            g.fillStyle = tone(light ? 0.42 : 0.36, ink.wall);
            g.fillRect(x - bar.w * 0.28, bar.y - 3.4, bar.w * 0.56, 3.6);
            stroke(g, [[x, bar.y - 3.4], [x, bar.y - 8.6]], 0.7);
            g.fillStyle = wash([ink.pink, ink.cyan, ink.amber][i % 3], 0.95);
            g.beginPath();
            g.arc(x, bar.y - 9, 0.95, 0, TAU);
            g.fill();
            // Its windows, in the bar's own colour made lighter.
            g.fillStyle = "rgba(255,255,255,.62)";
            for (let y = bar.y + 3.4; y < bar.y + bar.h - 3; y += 4)
              for (let u = bar.x + 1.6; u < bar.x + bar.w - 2; u += 2.8) if ((u * 7 + y * 3 + i) % 5 > 1.6) g.fillRect(u, y, 1.4, 1.6);
          }
        },
      },
    ];
  };

  /** A little rain in the margins at night, and lit dust by day. */
  const air: Costume["air"] = (g, t, { w, h, left, right }) => {
    const r = seeded(9);
    for (let i = 0; i < 18; i++) {
      const margin = i % 2 ? right : left;
      const [u, v, size] = [r(), r(), r()];
      if (margin < 14) continue;
      const inner = 5 + u * Math.min(30, margin - 10);
      const x = i % 2 ? w - inner : inner;
      const fall = light ? 1 : 5 + (i % 3);
      const y = (((v + (t / PERIOD) * fall) % 1) * 1.06 - 0.03) * h;
      if (light) {
        g.fillStyle = `rgba(${[ink.pink, ink.cyan, ink.violet][i % 3]},.34)`;
        g.beginPath();
        g.arc(x + Math.sin((t / PERIOD) * TAU * 2 + i) * 3, h - y, 0.7 + size * 0.7, 0, TAU);
        g.fill();
      } else {
        g.strokeStyle = `rgba(190,204,255,${0.14 + size * 0.14})`;
        g.lineWidth = 0.7;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - 1.2, y + 9 + size * 6);
        g.stroke();
      }
    }
  };

  return { period: PERIOD, avatarMargin: "0 14px 0 12px", scene, fromHeader, dress, footer, air };
};
