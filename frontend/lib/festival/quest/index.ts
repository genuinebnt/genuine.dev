import { SCENE } from "../backdrop";
import { around, edge, type Costume, type Drawing, type Footer, type MakeCostume, type Part } from "../costume";
import { TAU, glow, seeded, type Box, type Pen } from "../look";
import { driftDown } from "../scatter";
import { worldTools } from "../worldTools";
import { icons } from "./icons";
import { questMap } from "./map";
import { things } from "./things";
import { questTools } from "./tools";

const PERIOD = 12;

/** The site as a map that is being drawn. Point at a card and a trail runs along it to what stands there. */
export const quest: MakeCostume = (look, moving) => {
  const { light, tone, ground } = look;
  const drawn = icons(look);
  const { ink, pencil, wash, stroke, paint } = drawn;
  const out = things(look, drawn);
  const { grass, signpost, chest, lantern, books, cross, hat, traveller, fire } = out;
  const tools = questTools(look, drawn, out);
  const onTools = worldTools(tools);
  const { far, near } = questMap(look, drawn);
  const trailInk = wash(ink.trail, 0.92);

  const scene: Costume["scene"] = [{ still: far, movesIn: { x: 880, y: 0, w: 560, h: 200 }, move: (g, t) => near(g, t, moving) }];

  const onCord = (g: Pen, x: number, length: number, swing: number, draw: () => void) => {
    g.save();
    g.translate(x, 0);
    g.rotate(swing);
    stroke(g, [[0, 0], [0, length]], true, 0.6);
    g.translate(0, length);
    draw();
    g.restore();
  };
  const key = (g: Pen) => {
    g.strokeStyle = wash(ink.gold, 0.96);
    g.lineWidth = 1.3;
    g.beginPath();
    g.arc(0, 2.6, 2.4, 0, TAU);
    g.stroke();
    stroke(g, [[0, 5], [0, 14]], true, 1.3, wash(ink.gold, 0.96));
    stroke(g, [[0, 13.4], [2.8, 13.4]], true, 1.2, wash(ink.gold, 0.96));
    stroke(g, [[0, 10.8], [2.2, 10.8]], true, 1.2, wash(ink.gold, 0.96));
  };
  const banner = (g: Pen) => {
    stroke(g, [[-6, 0], [6, 0]], true, 1.1);
    g.beginPath();
    g.moveTo(-5, 0);
    g.lineTo(5, 0);
    g.lineTo(5, 13);
    g.lineTo(0, 9.6);
    g.lineTo(-5, 13);
    g.closePath();
    paint(g, true, ink.trail, 0.88, 0.5);
    g.strokeStyle = wash(ink.gold, 0.96);
    g.lineWidth = 0.8;
    g.beginPath();
    g.arc(0, 5, 2.4, 0, TAU);
    g.moveTo(0, 2);
    g.lineTo(0, 8);
    g.moveTo(-3, 5);
    g.lineTo(3, 5);
    g.stroke();
  };
  const fromHeader: Drawing = {
    area: { x: 592, y: 0, w: 82, h: 44 },
    move: (g, t) => {
      const q = (t / 6) * TAU;
      onCord(g, 612, 5, Math.sin(q) * 0.05, () => banner(g));
      onCord(g, 632, 8, Math.sin(q + 1) * 0.07, () => key(g));
      onCord(g, 652, 6, Math.sin(q + 2.1) * 0.06, () => {
        g.translate(0, 13.6);
        lantern(g, 0, 0, 0.96);
      });
    },
  };

  // ── The parts of the page ──
  /** Which end of a part its things stand at, and how far in. */
  const spot = (box: Box, seed: number, room: number) => {
    const q = seeded(seed * 37 + 11);
    const inset = box.r + room + q() * Math.min(40, box.w * 0.08);
    return q() < 0.62 ? { x: box.w - inset, side: 1 } : { x: inset, side: -1 };
  };
  const card = ({ box, index }: Part): Drawing => {
    const { x, side } = spot(box, index + 2, 18);
    const kind = index % 4;
    const draw = (g: Pen, away: number) => {
      if (kind === 0) signpost(g, x, 0.4);
      else if (kind === 1) chest(g, x, 0.4, 1, away);
      else if (kind === 2) lantern(g, x, 0.4, 1.06, light ? away : 1);
      else books(g, x, 0.4);
      grass(g, x - 17, 0.6, 9, index + 5);
      grass(g, x + (kind === 3 ? 19 : 9), 0.6, 8, index + 6);
    };
    const start = side > 0 ? Math.max(box.r, x - 250) : Math.min(box.w - box.r, x + 250);
    return {
      area: edge(box, 28, 14),
      still: (g) => draw(g, 0),
      touched: {
        area: edge(box, 30, 14),
        lasts: 0,
        draw: (g, away, since) => {
          const goes = Math.min(1, since / 0.9);
          const end = start + (x - side * 22 - start) * goes;
          g.globalAlpha = away;
          g.setLineDash([4, 3.4]);
          stroke(g, [[start, -2.4], [end, -2.4]], true, 1.4, trailInk);
          g.setLineDash([]);
          g.globalAlpha = 1;
          draw(g, away * goes);
        },
      },
    };
  };

  /** The progress ring is a compass; the way round it that has been walked is the red trail. */
  const compass = ({ box, share }: Part): Drawing => ({
    area: around(box, 9),
    still: (g) => {
      const R = box.w / 2;
      g.save();
      g.translate(R, R);
      g.strokeStyle = ground;
      g.lineWidth = 9;
      g.beginPath();
      g.arc(0, 0, R - 3, 0, TAU);
      g.stroke();
      for (const [r, w] of [[R + 1, 1.2], [R - 6.6, 0.6]]) {
        g.strokeStyle = wash(ink.gold, 0.9);
        g.lineWidth = w;
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.stroke();
      }
      g.strokeStyle = pencil;
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU;
        const long = i % 5 === 0;
        g.lineWidth = long ? 0.9 : 0.5;
        g.beginPath();
        g.moveTo(Math.cos(a) * (R - 6.6), Math.sin(a) * (R - 6.6));
        g.lineTo(Math.cos(a) * (R - (long ? 9.4 : 8.2)), Math.sin(a) * (R - (long ? 9.4 : 8.2)));
        g.stroke();
      }
      g.strokeStyle = trailInk;
      g.lineWidth = 2.6;
      g.setLineDash([4.6, 3.2]);
      g.lineCap = "butt";
      g.beginPath();
      g.arc(0, 0, R - 2.8, -Math.PI / 2, -Math.PI / 2 + TAU * share);
      if (share > 0) g.stroke();
      g.setLineDash([]);
      for (let i = 0; i < 4; i++) {
        g.save();
        g.rotate((i * Math.PI) / 2);
        for (const s of [-1, 1]) {
          g.beginPath();
          g.moveTo(0, -R - 6);
          g.lineTo(s * 3, -R + 0.4);
          g.lineTo(0, -R + 2);
          g.closePath();
          g.fillStyle = s < 0 ? wash(i ? ink.gold : ink.trail, 0.92) : wash(i ? ink.gold : ink.trail, 0.5);
          g.fill();
        }
        g.restore();
      }
      g.restore();
    },
  });

  /** A section's line is a stretch of the trail, past a tree and a hill or two, to its cross. */
  const trailLine = ({ box, index }: Part): Drawing => ({
    area: around(box, 13),
    still: (g) => {
      const y = box.h / 2;
      const q = seeded(index * 53 + 3);
      g.fillStyle = ground;
      g.fillRect(0, y - 2, box.w, 4);
      const wave = (x: number) => y + Math.sin(x * 0.045 + index) * 1.6;
      g.strokeStyle = trailInk;
      g.lineWidth = 1.4;
      g.setLineDash([4.4, 3.6]);
      g.beginPath();
      for (let x = 0; x <= box.w - 12; x += 4) g.lineTo(x, wave(x));
      g.stroke();
      g.setLineDash([]);
      cross(g, box.w - 5, wave(box.w - 5), 3.4);
      for (let x = 26 + q() * 40; x < box.w - 40; x += 60 + q() * 90) {
        const kind = q();
        const up = wave(x) - 3;
        if (kind < 0.36) drawn.pineTree(g, x, up, 9, true);
        else if (kind < 0.68) drawn.roundTree(g, x, up, 2.5, true, Math.round(x));
        else drawn.hill(g, x, up, 17, 4.6, true);
      }
    },
  });

  /** The reading tools' round button is a wooden shield with an iron rim. */
  const shield = ({ box }: Part): Drawing => ({
    area: around(box, 6),
    still: (g) => {
      const R = box.w / 2;
      g.save();
      g.translate(R, R);
      g.strokeStyle = wash(ink.wood, 0.9);
      g.lineWidth = 6;
      g.beginPath();
      g.arc(0, 0, R - 2, 0, TAU);
      g.stroke();
      g.strokeStyle = light ? "rgba(70,44,22,.4)" : "rgba(20,12,4,.55)";
      g.lineWidth = 0.6;
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * TAU + (i % 3) * 0.04;
        g.beginPath();
        g.moveTo(Math.cos(a) * (R - 4.8), Math.sin(a) * (R - 4.8));
        g.lineTo(Math.cos(a + 0.03) * (R + 0.6), Math.sin(a + 0.03) * (R + 0.6));
        g.stroke();
      }
      const iron = tone(light ? 0.72 : 0.66, ink.slate);
      g.strokeStyle = iron;
      for (const [r, w] of [[R + 1.4, 1.7], [R - 5.2, 1]]) {
        g.lineWidth = w;
        g.beginPath();
        g.arc(0, 0, r, 0, TAU);
        g.stroke();
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + TAU / 16;
        const [x, y] = [Math.cos(a) * (R - 1.9), Math.sin(a) * (R - 1.9)];
        g.fillStyle = iron;
        g.beginPath();
        g.arc(x, y, 1.9, 0, TAU);
        g.fill();
        g.fillStyle = "rgba(255,255,255,.55)";
        g.beginPath();
        g.arc(x - 0.5, y - 0.6, 0.6, 0, TAU);
        g.fill();
      }
      g.restore();
    },
  });

  const hatOn = ({ box }: Part): Drawing => ({
    area: { x: -16, y: -26, w: box.w + 32, h: box.h + 28 },
    still: (g) => {
      g.save();
      g.translate(box.w / 2, box.h / 2);
      const s = (box.w / 34) * 0.86;
      g.scale(s, s);
      g.translate(0, -1);
      hat(g);
      g.restore();
    },
  });

  const dress: Costume["dress"] = (part) => {
    const { box, index } = part;
    switch (part.kind) {
      case "card":
        return card(part);
      case "tile":
        return {
          area: { x: -2, y: -22, w: box.w + 4, h: 26 },
          still: (g) => {
            grass(g, 10 + ((index * 31) % 24), 0.6, 26, index + 40);
            grass(g, box.w - 40, 0.6, 22, index + 44);
            if (index === 1) signpost(g, box.w - 26, 0.4, 0.86);
          },
        };
      case "button":
        return { area: edge(box, 9, 2), still: (g) => grass(g, index % 2 ? box.w - box.r - 20 : box.r + 2, 0.6, 16, index + 60) };
      case "bar":
        return { area: edge(box, 14, 2), still: (g) => grass(g, index % 2 ? box.r + 6 : box.w - box.r - 34, 0.6, box.w > 200 ? 26 : 12, index + 71) };
      case "avatar":
        return hatOn(part);
      case "rule":
        return trailLine(part);
      case "ring":
        return compass(part);
      case "tools":
        return shield(part);
      default:
        return onTools(part);
    }
  };

  // ── The footer: a camp for the night at the edge of the wood ──
  const footer = ({ w, field, bars, ground: base }: Footer): Drawing[] => {
    const fromRight = (x: number) => w - SCENE.sheet + x;
    const rise = (x: number) => -9 * Math.exp(-(((x - fromRight(1370)) / 90) ** 2)) - 5 * Math.exp(-((x / 80) ** 2));
    return [
      {
        area: { x: 0, y: -110, w, h: 110 + Math.max(8, base) },
        still: (g) => {
          g.save();
          g.beginPath();
          g.rect(0, -110, w, 111);
          g.clip();
          g.globalAlpha = 0.5;
          for (const [x, W, h, s] of [[1170, 70, 34, 3], [1226, 90, 46, 4], [1300, 80, 38, 6]]) drawn.mountain(g, fromRight(x), 2, W, h, false, s);
          g.globalAlpha = 1;
          g.save();
          g.translate(fromRight(1392), rise(fromRight(1392)) + 1);
          g.scale(1.12, 1.12);
          drawn.STOPS[15](g, true);
          g.restore();
          const q = seeded(21);
          for (let i = 0; i < 15; i++) {
            const x = i < 9 ? fromRight(1236 + q() * 96) : q() * 96;
            drawn.pineTree(g, x, rise(x) + 1.4, 20 + q() * 18, true, 0.6 + q() * 0.22);
          }
          drawn.roundTree(g, 112, 0.6, 6, true, 5);
          g.fillStyle = wash(ink.leaf, light ? 0.5 : 0.4);
          g.beginPath();
          g.moveTo(-2, 2);
          for (let x = -2; x <= w + 4; x += 4) g.lineTo(x, x < 190 || x > fromRight(1070) ? rise(x) : 1);
          g.lineTo(w + 4, 2);
          g.fill();
          g.restore();
          g.save();
          g.translate(fromRight(1094), 0.6);
          g.scale(1.5, 1.5);
          drawn.shape(g, [[-9, 0], [-0.6, -12], [6, 0]], true, ink.gold, 0.78);
          drawn.shape(g, [[6, 0], [-0.6, -12], [8, -12.8], [14, -0.6]], true, ink.gold, 0.6);
          drawn.shape(g, [[-3, 0], [-0.8, -7.6], [1.6, 0]], true, ink.line, 0.7, 0.5);
          g.restore();
          traveller(g, fromRight(1140), 0.6, 1.5, ink.slate, 1, "staff");
          traveller(g, fromRight(1190), 0.6, 1.5, ink.pine, -1, "bow");
          grass(g, fromRight(1064), 0.6, 18, 3);
          grass(g, fromRight(1206), 0.6, 26, 4);
          grass(g, 118, 0.6, 40, 8);
          signpost(g, 136, 0.6, 1.2);
          if (field) grass(g, field.x + field.w - 40, field.y + 0.6, 26, 9);
          for (const [i, bar] of bars.entries()) {
            const x = bar.x + bar.w / 2;
            if (bar.h < 14) {
              if (i % 3 === 0) grass(g, bar.x, bar.y + 0.4, bar.w, i + 100);
              continue;
            }
            // A tall day is a tower, with its battlements and a flag.
            const step = (bar.w + 2) / 5;
            g.fillStyle = wash(ink.stone, 0.95);
            for (let k = 0; k < 5; k += 2) g.fillRect(bar.x - 1 + k * step, bar.y - 3.2, step, 3.4);
            g.fillRect(bar.x - 1, bar.y - 0.8, bar.w + 2, 1.6);
            drawn.pennant(g, x, bar.y - 2, 10, true, i % 2 ? ink.slate : ink.trail);
          }
        },
      },
      {
        area: { x: fromRight(1060), y: -90, w: 220, h: 92 },
        move: (g, t) => {
          const q = (t / 6) * TAU;
          const x = fromRight(1165);
          fire(g, x, 0.6, 1.15, q);
          if (!moving) return;
          for (let i = 0; i < 5; i++) {
            const u = (t / 4 + i / 5) % 1;
            g.fillStyle = `rgba(${light ? ink.gold : ink.lamp},${Math.sin(u * Math.PI) * 0.8})`;
            g.beginPath();
            g.arc(x + Math.sin(u * 6 + i * 2) * 5 * u, -10 - u * 34, 0.75, 0, TAU);
            g.fill();
          }
        },
      },
    ];
  };

  /** Fireflies in the margins by night, seeds on the wind by day. */
  const air: Costume["air"] = (g, t, place) => {
    if (light) {
      driftDown(g, t, place, 8, PERIOD, (pen, x, y, q) => {
        const a = q() * 0.8 - 0.4 + Math.sin((t / PERIOD) * TAU * 2 + x) * 0.3;
        pen.save();
        pen.translate(x, y);
        pen.rotate(a);
        pen.strokeStyle = tone(0.5, ink.line);
        pen.lineWidth = 0.5;
        pen.beginPath();
        pen.moveTo(0, 0);
        pen.lineTo(0, -5);
        for (let i = -2; i <= 2; i++) {
          pen.moveTo(0, -5);
          pen.lineTo(Math.sin(i * 0.5) * 4, -5 - Math.cos(i * 0.5) * 3.4);
        }
        pen.stroke();
        pen.restore();
      });
      return;
    }
    const r = seeded(14);
    for (let i = 0; i < 9; i++) {
      const margin = i % 2 ? place.right : place.left;
      const [u, v, late] = [r(), r(), r()];
      if (margin < 14) continue;
      const q = (t / PERIOD) * TAU;
      const inner = 6 + u * Math.min(24, margin - 12);
      const x = (i % 2 ? place.w - inner : inner) + Math.sin(q + i) * 5;
      const y = (0.1 + v * 0.8) * place.h + Math.sin(q * 2 + i * 2) * 9;
      const on = Math.max(0, Math.sin(q * 3 + late * TAU));
      glow(g, x, y, 8, [214, 230, 140], on * 0.5);
      g.fillStyle = `rgba(240,248,190,${on * 0.95})`;
      g.beginPath();
      g.arc(x, y, 1, 0, TAU);
      g.fill();
    }
  };

  return { period: PERIOD, avatarMargin: "0 12px 0 10px", scene, fromHeader, dress, footer, air };
};
