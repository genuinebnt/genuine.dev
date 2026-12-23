import { SCENE } from "../backdrop";
import { around, edge, type Costume, type Drawing, type Footer, type MakeCostume, type Part } from "../costume";
import { TAU, seeded, smooth, type Box, type Pen, type Rgb } from "../look";
import { worldTools } from "../worldTools";
import { bridge } from "./bridge";
import { craft } from "./craft";
import { planets } from "./planets";
import { spaceTools } from "./tools";

const PERIOD = 24;

/** The site as the outside of a small ship and the ground it lands on. Point at a card and what is parked there wakes up. */
export const space: MakeCostume = (look, moving) => {
  const { light, tone, ground } = look;
  const ship = craft(look);
  const { ink, line, shell, panel, dark, wash, stroke, fill, lamp, shuttle, dish, rover, dome, astronaut, rocket, helmet } = ship;
  const { world } = planets(look);
  const { far, near } = bridge(look, ship);
  const tools = spaceTools(look, ship);
  const onTools = worldTools(tools);

  const scene: Costume["scene"] = [{ still: far, movesIn: { x: 900, y: 0, w: 540, h: 188 }, move: (g, t) => near(g, t, moving) }];

  /** Somebody is outside, on a line. */
  const fromHeader: Drawing = {
    area: { x: 596, y: 0, w: 76, h: 46 },
    move: (g, t) => {
      const q = (t / 12) * TAU;
      const [x, y] = [648 + Math.sin(q) * 3, 33 + Math.sin(q * 2) * 1.6];
      g.strokeStyle = tone(light ? 0.6 : 0.6, ink.amber);
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(606, 0);
      g.bezierCurveTo(604, 26 + Math.sin(q) * 3, 626, 6, 630, 22 + Math.sin(q * 2) * 2);
      g.quadraticCurveTo(634, 32, x - 4, y - 9);
      g.stroke();
      g.save();
      g.translate(x, y - 9);
      g.rotate(0.3 + Math.sin(q) * 0.09);
      g.translate(0, 9);
      astronaut(g, 0, 0, 1.12, ink.coral, Math.sin(q * 6) * 0.22 * Math.max(0, Math.sin(q)));
      g.restore();
    },
  };

  // ── The parts of the page ──
  /** A landing place let into the edge: a plate, a stripe at each end and a lamp. */
  const pad = (g: Pen, x: number, w: number) => {
    g.beginPath();
    g.roundRect(x - w / 2, -1.7, w, 2.3, 0.8);
    fill(g, panel, 0.45);
    for (const side of [-1, 1]) {
      g.fillStyle = wash(ink.amber);
      for (const k of [0, 3.4]) {
        g.beginPath();
        g.moveTo(x + side * (w / 2 - 2 - k), 0.3);
        g.lineTo(x + side * (w / 2 - 3.4 - k), -1.4);
        g.lineTo(x + side * (w / 2 - 5 - k), -1.4);
        g.lineTo(x + side * (w / 2 - 3.6 - k), 0.3);
        g.fill();
      }
    }
  };
  /** Seams and rivets of a hull along the top edge, fading out. */
  const plating = (g: Pen, box: Box, x: number, seed: number) => {
    const q = seeded(seed * 13 + 1);
    g.fillStyle = tone(light ? 0.42 : 0.42, ink.hull);
    for (let k = 0; k < 9; k++)
      for (const side of [-1, 1]) {
        const at = x + side * (34 + k * 8);
        if (at < box.r + 4 || at > box.w - box.r - 4) continue;
        g.globalAlpha = (1 - k / 9) * (0.6 + q() * 0.4);
        g.beginPath();
        g.arc(at, 3.6, 0.75, 0, TAU);
        g.fill();
      }
    g.globalAlpha = 1;
  };
  const spot = (box: Box, seed: number) => {
    const q = seeded(seed * 41 + 7);
    const inset = box.r + 26 + q() * Math.min(46, box.w * 0.1);
    return q() < 0.66 ? box.w - inset : inset;
  };
  const card = ({ box, index }: Part): Drawing => {
    const x = spot(box, index + 3);
    const kind = index % 4;
    const under = (g: Pen) => {
      plating(g, box, x, index);
      pad(g, x, kind === 0 ? 46 : 34);
    };
    const draw = (g: Pen, away: number, since: number) => {
      if (kind === 0) {
        const up = smooth(away);
        shuttle(g, x, -1 - up * 12 - Math.sin(since * 2.4) * 1.2 * up, 1, up * (0.85 + Math.sin(since * 19) * 0.12), 1 - up);
      } else if (kind === 1) dish(g, x, -1.4, 1.06, Math.sin(since * 1.1) * 0.5 * away, away > 0.6 ? (since * 0.5) % 1 : 0);
      else if (kind === 2) rover(g, x + Math.sin(since * 0.8) * 13 * away, -1.4, 1, Math.sin(since * 1.7) * 0.4 * away);
      else dome(g, x, -1.4, 0.98, light ? away : 0.6 + away * 0.4);
    };
    return {
      area: edge(box, 34, 12),
      still: (g) => {
        under(g);
        draw(g, 0, 0);
      },
      touched: {
        area: edge(box, 40, 12),
        lasts: 0,
        draw: (g, away, since) => {
          under(g);
          draw(g, away, since);
        },
      },
    };
  };

  /** The progress ring is a docking collar: a lamp for every step, lit as far as the reader has come. */
  const collar = ({ box, share }: Part): Drawing => ({
    area: around(box, 9),
    still: (g) => {
      const R = box.w / 2;
      g.save();
      g.translate(R, R);
      g.strokeStyle = tone(light ? 0.13 : 0.2, ink.hull);
      g.lineWidth = 8.6;
      g.beginPath();
      g.arc(0, 0, R - 2.6, 0, TAU);
      g.stroke();
      for (const r of [R + 1.7, R - 6.9]) {
        g.strokeStyle = line;
        g.lineWidth = 0.7;
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.stroke();
      }
      const steps = 24;
      g.lineCap = "butt";
      for (let i = 0; i < steps; i++) {
        const from = -Math.PI / 2 + (i / steps) * TAU + 0.05;
        g.strokeStyle = (i + 0.5) / steps <= share ? wash(ink.teal, 0.96) : tone(light ? 0.28 : 0.36, ink.hull);
        g.lineWidth = 3.4;
        g.beginPath();
        g.arc(0, 0, R - 2.6, from, from + TAU / steps - 0.1);
        g.stroke();
      }
      for (let i = 0; i < 4; i++) {
        g.save();
        g.rotate(Math.PI / 4 + (i * Math.PI) / 2);
        g.beginPath();
        g.roundRect(-4, -R - 4.6, 8, 5.4, 1.4);
        fill(g, shell, 0.7);
        g.fillStyle = wash(ink.amber);
        g.fillRect(-2, -R - 3, 4, 1.4);
        g.restore();
      }
      g.restore();
    },
  });

  /** A section's line is a course: flown behind the ship, dashed ahead of it. */
  const course = ({ box, index }: Part): Drawing => ({
    area: around(box, 11),
    still: (g) => {
      const y = box.h / 2;
      const q = seeded(index * 29 + 6);
      const at = box.w * (0.52 + q() * 0.26);
      g.fillStyle = ground;
      g.fillRect(0, y - 2, box.w, 4);
      stroke(g, [[4, y], [at - 13, y]], 1.2, wash(ink.teal, 0.8));
      g.setLineDash([2.6, 3.6]);
      stroke(g, [[at + 15, y], [box.w - 10, y]], 1, tone(0.46, ink.hull));
      g.setLineDash([]);
      for (let x = 46; x < box.w - 26; x += 46) {
        if (Math.abs(x - at) < 22) continue;
        stroke(g, [[x, y - 2.6], [x, y + 2.6]], 0.8, x < at ? wash(ink.teal, 0.8) : tone(0.46, ink.hull));
      }
      world(g, "moon", 4, y, 4, true, 3);
      world(g, (["ringed", "garden", "desert"] as const)[index % 3], box.w - 7, y, 5.4, true, 4);
      const jet = g.createLinearGradient(at - 24, 0, at - 8, 0);
      jet.addColorStop(0, `rgba(${ink.amber},0)`);
      jet.addColorStop(1, `rgba(${ink.amber},.8)`);
      g.fillStyle = jet;
      g.fillRect(at - 24, y - 1.1, 16, 2.2);
      g.beginPath();
      g.moveTo(at + 11, y);
      g.quadraticCurveTo(at + 4, y - 3.6, at - 6, y - 2.8);
      g.lineTo(at - 10, y - 6);
      g.lineTo(at - 8.4, y);
      g.lineTo(at - 10, y + 6);
      g.lineTo(at - 6, y + 2.8);
      g.quadraticCurveTo(at + 4, y + 3.6, at + 11, y);
      g.closePath();
      fill(g, shell, 0.7);
      g.beginPath();
      g.ellipse(at + 2.6, y, 2.8, 1.3, 0, 0, TAU);
      fill(g, wash(ink.blue, 0.8), 0.45);
    },
  });

  /** The reading tools' round button is a porthole. */
  const porthole = ({ box }: Part): Drawing => ({
    area: around(box, 9),
    still: (g) => {
      const R = box.w / 2;
      g.save();
      g.translate(R, R);
      for (const [side, w] of [[-1, 5], [1, 4]]) {
        g.beginPath();
        g.roundRect(side * (R + 1.6) - w / 2, -5.4, w, 10.8, 1.4);
        fill(g, panel, 0.7);
      }
      g.strokeStyle = tone(light ? 0.16 : 0.34, ink.hull);
      g.lineWidth = 6;
      g.beginPath();
      g.arc(0, 0, R - 1.4, 0, TAU);
      g.stroke();
      g.strokeStyle = line;
      for (const [r, w] of [[R + 1.6, 0.9], [R - 4.4, 0.7]]) {
        g.lineWidth = w;
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.stroke();
      }
      g.strokeStyle = light ? "#fff" : "rgba(255,255,255,.35)";
      g.lineWidth = 1;
      g.beginPath();
      g.arc(0, 0, R - 0.2, Math.PI * 1.05, Math.PI * 1.6);
      g.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + TAU / 24;
        g.fillStyle = tone(light ? 0.62 : 0.74, ink.hull);
        g.beginPath();
        g.arc(Math.cos(a) * (R - 1.4), Math.sin(a) * (R - 1.4), 1.05, 0, TAU);
        g.fill();
      }
      g.restore();
    },
  });

  const inHelmet = ({ box }: Part): Drawing => ({
    area: { x: -14, y: -14, w: box.w + 28, h: box.h + 28 },
    still: (g) => {
      g.save();
      g.translate(box.w / 2, box.h / 2);
      const s = (box.w / 34) * 0.93;
      g.scale(s, s);
      helmet(g);
      g.restore();
    },
  });

  const aerial = (g: Pen, x: number, h: number, colour: Rgb) => {
    stroke(g, [[x, 0.4], [x, -h]], 0.8);
    stroke(g, [[x - 2.4, -h * 0.62], [x + 2.4, -h * 0.62]], 0.6);
    lamp(g, x, -h - 0.8, 1.2, colour);
  };
  const lamps = (g: Pen, x: number) => [ink.mint, ink.amber].forEach((colour, i) => {
    g.beginPath();
    g.roundRect(x + i * 7 - 2, -1.8, 4, 2.4, 0.7);
    fill(g, panel, 0.4);
    // Small and without a glow of its own: there are several on a page.
    g.fillStyle = wash(colour, 0.94);
    g.beginPath();
    g.arc(x + i * 7, -2.4, 1.1, 0, TAU);
    g.fill();
  });
  const dress: Costume["dress"] = (part) => {
    const { box, index } = part;
    switch (part.kind) {
      case "card":
        return card(part);
      case "tile":
        return {
          area: { x: -2, y: -16, w: box.w + 4, h: box.h + 20 },
          still: (g) => {
            // The tiles are screens let into the desk.
            for (const [x, y] of [[7, 7], [box.w - 7, 7], [7, box.h - 7], [box.w - 7, box.h - 7]]) {
              g.beginPath();
              g.arc(x, y, 1.5, 0, TAU);
              g.fillStyle = tone(light ? 0.22 : 0.3, ink.hull);
              g.fill();
              stroke(g, [[x - 0.9, y - 0.5], [x + 0.9, y + 0.5]], 0.45, light ? "#fff" : dark);
            }
          },
        };
      case "button":
        return index % 2 ? null : { area: edge(box, 12, 4), still: (g) => lamps(g, box.r + 6) };
      case "bar":
        return {
          area: edge(box, 16, 6),
          still: (g) => {
            const x = index % 2 ? box.r + 10 : box.w - box.r - 14;
            aerial(g, x, box.w > 200 ? 8 : 5, index % 2 ? ink.amber : ink.coral);
            if (box.w > 200) lamps(g, index % 2 ? x + 10 : x - 18);
          },
        };
      case "avatar":
        return inHelmet(part);
      case "rule":
        return course(part);
      case "ring":
        return collar(part);
      case "tools":
        return porthole(part);
      default:
        return onTools(part);
    }
  };

  // ── The footer: a small outpost under a large neighbour ──
  const footer = ({ w, field, bars, ground: base }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    const dust = tone(light ? 0.2 : 0.17, ink.hull);
    const swell = (x: number) => -6 * Math.exp(-(((x - fromRight(1290)) / 110) ** 2)) - 4 * Math.exp(-(((x - fromRight(1420)) / 50) ** 2)) - 5 * Math.exp(-((x / 70) ** 2));
    return [
      {
        area: { x: 0, y: -120, w, h: 120 + Math.max(8, base) },
        still: (g) => {
          g.save();
          g.beginPath();
          g.rect(0, -120, w, 121);
          g.clip();
          if (!light) {
            const q = seeded(5);
            g.fillStyle = "#e8eeff";
            for (let i = 0; i < 90; i++) {
              const x = q() * 420;
              g.globalAlpha = (0.2 + q() * 0.6) * Math.min(1, x / 130);
              g.beginPath();
              g.arc(fromRight(1020) + x, -8 - q() * 108, 0.3 + q() ** 3 * 0.8, 0, TAU);
              g.fill();
            }
            g.globalAlpha = 1;
          }
          world(g, "ringed", fromRight(1352), -30, 36, true, 8);
          world(g, "ice", fromRight(1218), -82, 6, true, 5);
          g.fillStyle = tone(light ? 0.12 : 0.1, ink.hull);
          g.beginPath();
          g.moveTo(fromRight(1080), 2);
          const q = seeded(8);
          for (let x = 1080; x <= 1444; x += 12) g.lineTo(fromRight(x), -4 - Math.min(1, (x - 1080) / 80) * (4 + q() * 9));
          g.lineTo(w + 4, 2);
          g.fill();
          g.fillStyle = dust;
          g.beginPath();
          g.moveTo(-2, 2);
          for (let x = -2; x <= w + 4; x += 4) g.lineTo(x, x < 170 || x > fromRight(1060) ? swell(x) : 1);
          g.lineTo(w + 4, 2);
          g.fill();
          stroke(g, Array.from({ length: 98 }, (_, i) => [fromRight(1060) + i * 4, swell(fromRight(1060) + i * 4)] as const), 0.8);
          g.restore();
          const stand = (x: number) => swell(fromRight(x)) + 0.8;
          rocket(g, fromRight(1394), stand(1394), 1.16);
          stroke(g, [[fromRight(1416), stand(1416)], [fromRight(1416), -46]], 1.1);
          stroke(g, [[fromRight(1421), stand(1421)], [fromRight(1421), -46]], 1.1);
          for (let y = -42; y < -4; y += 7) stroke(g, [[fromRight(1416), y], [fromRight(1421), y + 5]], 0.5);
          for (const y of [-40, -22]) stroke(g, [[fromRight(1416), y], [fromRight(1402), y]], 0.8);
          dome(g, fromRight(1290), stand(1290), 1.5);
          dome(g, fromRight(1256), stand(1256), 0.9);
          ship.poly(g, [[fromRight(1266), stand(1266)], [fromRight(1266), stand(1266) - 4.4], [fromRight(1274), stand(1274) - 4.4], [fromRight(1274), stand(1274)]], shell, 0.6);
          dish(g, fromRight(1330), stand(1330), 1.5, 0.3);
          astronaut(g, fromRight(1186), stand(1186), 1.36, ink.coral, 0.2);
          stroke(g, [[fromRight(1172), 0.6], [fromRight(1172), -27]], 1);
          ship.poly(g, [[fromRight(1172), -27], [fromRight(1172) + 13, -26], [fromRight(1172) + 13, -18.6], [fromRight(1172), -18]], wash(ink.teal, 0.8), 0.6);
          rover(g, 74, swell(74) + 0.8, 1.5, -0.1);
          dish(g, 26, swell(26) + 0.8, 1.2, -0.2);
          for (const [x, r] of [[1118, 9], [1146, 5], [1226, 7]]) {
            g.strokeStyle = tone(light ? 0.4 : 0.36, ink.hull);
            g.lineWidth = 0.7;
            g.beginPath();
            g.ellipse(fromRight(x), 0.4, r, r * 0.2, 0, Math.PI, TAU);
            g.stroke();
          }
          for (let i = 0; i < 6; i++) stroke(g, [[96 + i * 7, 0.2], [99 + i * 7, 0.2]], 0.8, tone(0.4, ink.hull));
          if (field) {
            g.save();
            g.translate(field.x, field.y);
            aerial(g, field.w - 18, 8, ink.coral);
            lamps(g, field.w - 36);
            g.restore();
          }
          for (const [i, bar] of bars.entries()) {
            if (bar.h < 14) continue;
            // A tall day is a ship on its pad.
            const x = bar.x + bar.w / 2;
            const colour = [ink.coral, ink.teal, ink.amber][i % 3];
            const half = bar.w / 2;
            g.beginPath();
            g.moveTo(x - half, bar.y + 1);
            g.quadraticCurveTo(x - half, bar.y - half * 1.2, x, bar.y - half * 2.1);
            g.quadraticCurveTo(x + half, bar.y - half * 1.2, x + half, bar.y + 1);
            g.closePath();
            fill(g, wash(colour, 0.84), 0.6);
            for (const side of [-1, 1]) {
              g.beginPath();
              g.moveTo(x + side * half, bar.y + bar.h - 9);
              g.lineTo(x + side * (half + 3.6), bar.y + bar.h - 1);
              g.lineTo(x + side * half, bar.y + bar.h - 2.6);
              g.closePath();
              fill(g, wash(colour, 0.84), 0.5);
            }
          }
        },
      },
      {
        area: { x: fromRight(1380), y: -80, w: 50, h: 82 },
        move: (g, t) => {
          const q = (t / 6) * TAU;
          lamp(g, fromRight(1418.5), -47.4, 1.3, ink.coral, 0.5 + 0.5 * Math.sin(q));
        },
      },
    ];
  };

  /** Specks that hang in the margins and hardly move. */
  const air: Costume["air"] = (g, t, { w, h, left, right }) => {
    const q = (t / PERIOD) * TAU;
    const r = seeded(9);
    for (let i = 0; i < 16; i++) {
      const margin = i % 2 ? right : left;
      const [u, v, size] = [r(), r(), r()];
      if (margin < 14) continue;
      const inner = 6 + u * Math.min(26, margin - 12);
      const y = (((v + (t / PERIOD) * (i % 3 ? 0 : 1)) % 1) * 1.06 - 0.03) * h;
      g.globalAlpha = 0.3 + 0.4 * (0.5 + 0.5 * Math.sin(q * 3 + i * 2));
      g.fillStyle = light ? tone(0.5, ink.hull) : "#dfe8ff";
      g.beginPath();
      g.arc((i % 2 ? w - inner : inner) + Math.sin(q + i) * 3, y, 0.6 + size * 0.8, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  return { period: PERIOD, avatarMargin: "0 14px 0 10px", scene, fromHeader, dress, footer, air };
};
