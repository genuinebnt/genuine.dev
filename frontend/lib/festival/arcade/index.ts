import { SCENE } from "../backdrop";
import { around, edge, type Costume, type Drawing, type Footer, type MakeCostume, type Part } from "../costume";
import { TAU, seeded, type Box, type Pen } from "../look";
import { worldTools } from "../worldTools";
import { level } from "./level";
import { CELL, art, cell, sprite } from "./pixels";
import { arcadeTools } from "./tools";

const PERIOD = 12;

/** The site as a level of a small run-and-jump game: grass on every ledge, and something on it that answers when you point. */
export const arcade: MakeCostume = (look, moving) => {
  const { light, tone, ground } = look;
  const drawn = art(look);
  const { ink, fox, gems, crate, gemBlock, snail, bush, tree, pine, flower, sign, turf, earth, goal, flash } = drawn;
  const { far, near } = level(look, drawn);
  const tools = arcadeTools(look, drawn);
  const onTools = worldTools(tools);

  /** Draws in cells, from the part's own corner. */
  const inCells = (g: Pen, draw: () => void) => {
    g.save();
    g.scale(CELL, CELL);
    draw();
    g.restore();
  };
  const cells = (px: number) => Math.round(px / CELL);

  /** A few vines over the header's edge. */
  const fromHeader: Drawing = {
    area: { x: 560, y: 0, w: 116, h: 44 },
    move: (g, t) =>
      inCells(g, () => {
        const q = seeded(14);
        g.translate(280, 0);
        for (let i = 0; i < 58; i++) {
          const near = Math.min(1, i / 9, (57 - i) / 9);
          if (q() < near) cell(g, i, 0, 1, q() < 0.6 ? 2 : 1, ink.leaf);
          if (q() < near * 0.5) cell(g, i, 0, 1, 1, ink.leafLit);
        }
        for (const [x, long, bloom] of [[12, 9, 0], [23, 17, 1], [33, 7, 0], [43, 12, 1]] as const) {
          for (let y = 0; y < long; y++) {
            const sway = moving ? Math.round(Math.sin((t / 6) * TAU + x) * (y / long) * 1.3) : 0;
            cell(g, x + sway, y + 1, 1, 1, ink.leafDark);
            if (y % 3 === 1) cell(g, x + sway + (y % 2 ? 1 : -2), y + 1, 2, 1, y % 2 ? ink.leaf : ink.leafLit);
            if (bloom && y === long - 1) {
              cell(g, x + sway - 1, y + 2, 3, 2, ink.rose);
              cell(g, x + sway, y + 2, 1, 1, ink.goldLit);
            }
          }
        }
      }),
  };

  // ── The parts of the page ──
  const spot = (box: Box, seed: number) => {
    const q = seeded(seed * 41 + 7);
    const inset = box.r + 34 + q() * Math.min(40, box.w * 0.09);
    return cells(q() < 0.7 ? box.w - inset : inset);
  };
  const card = ({ box, index }: Part): Drawing => {
    const x = spot(box, index + 3);
    // A low bar has words close above it: nothing tall stands there.
    const kind = index % 4 === 2 && box.h < 90 ? 0 : index % 4;
    const reach = kind === 1 ? 26 : 20;
    const from = Math.max(cells(box.r), x - reach);
    const wide = Math.min(cells(box.w - box.r), x + reach) - from;
    const draw = (g: Pen, away: number, since: number) =>
      inCells(g, () => {
        const hop = (delay: number) => (away > 0 ? Math.round(Math.abs(Math.sin(Math.max(0, since - delay) * 4)) * 5 * away) : 0);
        if (kind === 0) [-10, 0, 10].forEach((dx, i) => sprite(g, gems[i === 1 ? 1 : 0], x + dx - 4, -1 - hop(i * 0.12)));
        else if (kind === 1) {
          sprite(g, flower(ink.white), x - 16, -1);
          sprite(g, flower(ink.rose), x + 14, -1);
          const along = Math.round((1 - Math.cos(since * 0.7)) * 5 * away);
          sprite(g, snail(Math.floor(since * 2) % 6 !== 5), x - 9 + along, -1, away > 0 && Math.sin(since * 0.7) < 0);
        } else if (kind === 2) {
          // A knock from below, and a gem comes out.
          const beat = away > 0.2 ? since % 1.8 : 0;
          const knock = beat > 0 && beat < 0.24 ? Math.round(Math.sin((beat / 0.24) * Math.PI) * 2) : 0;
          if (beat > 0.12 && beat < 0.9) {
            const u = (beat - 0.12) / 0.78;
            sprite(g, gems[0], x + 2, -12 - Math.round(Math.sin(u * Math.PI) * 9));
            flash(g, x + 6, -18, (u - 0.5) * 2, ink.goldLit);
          }
          sprite(g, crate, x - 9, -1);
          sprite(g, gemBlock, x + 1, -1 - knock);
        } else {
          sprite(g, bush, x - 12, -1);
          sprite(g, flower(ink.gold), x + 8, -1);
          const up = away > 0.1 ? Math.round(Math.min(1, since * 3) * 9 * away) : 0;
          if (up) {
            // Whoever sleeps in the bush looks out.
            g.save();
            g.beginPath();
            g.rect(x - 14, -40, 24, 33);
            g.clip();
            sprite(g, { inks: (since % 2 < 0.14 ? fox.blinks : fox.stands).inks, rows: (since % 2 < 0.14 ? fox.blinks : fox.stands).rows.slice(0, 9) }, x - 11, 1 - up);
            g.restore();
            sprite(g, { inks: bush.inks, rows: bush.rows.slice(4) }, x - 12, -1);
          }
        }
        turf(g, from, -1, wide, seeded(index * 17 + 3), true);
      });
    return {
      area: edge(box, 32, 10),
      still: (g) => draw(g, 0, 0),
      touched: { area: edge(box, 48, 10), lasts: 0, draw },
    };
  };

  /** The progress ring in blocks: gems for as far as the reader has come, empty places after. */
  const blocks = ({ box, share }: Part): Drawing => ({
    area: around(box, 6),
    still: (g) =>
      inCells(g, () => {
        const R = box.w / 2 / CELL;
        g.translate(Math.round(R), Math.round(R));
        const outer = Math.round(R) + 0.4;
        for (let y = -Math.ceil(outer) - 1; y <= outer; y++)
          for (let x = -Math.ceil(outer) - 1; x <= outer; x++) {
            const d = Math.hypot(x + 0.5, y + 0.5);
            if (d > outer + 0.6 || d < outer - 4.4) continue;
            const turn = ((Math.atan2(y + 0.5, x + 0.5) / TAU + 1.25) % 1) * 20;
            const border = d > outer - 0.4 || d < outer - 3.5;
            const full = Math.floor(turn) + 0.5 < share * 20;
            const seam = turn % 1 < 0.13;
            if (border) cell(g, x, y, 1, 1, tone(light ? 0.5 : 0.42));
            else if (seam) cell(g, x, y, 1, 1, tone(light ? 0.3 : 0.24));
            else cell(g, x, y, 1, 1, full ? (d > outer - 1.5 ? ink.gemLit : ink.gem) : tone(light ? 0.1 : 0.12));
          }
      }),
  });

  /** A section's line is a run of ground with gems over it and a flag at its end. */
  const run = ({ box, index }: Part): Drawing => ({
    area: { x: 0, y: -26, w: box.w, h: 38 },
    still: (g) => {
      g.fillStyle = ground;
      g.fillRect(0, -2, box.w, 5);
      inCells(g, () => {
        const w = cells(box.w);
        const q = seeded(index * 29 + 6);
        for (let x = 0; x < w - 14; x += 6) cell(g, x, 0, 3, 1, tone(light ? 0.3 : 0.36));
        const steps = Math.min(3, Math.floor(w / 90));
        for (let i = 0; i < steps; i++) sprite(g, gems[(i + index) % 2], Math.round(w * (0.3 + i * 0.2 + q() * 0.06)), 4);
        turf(g, w - 34, 0, 32, q, true);
        g.save();
        g.translate(w - 14, 0);
        // The goal of the level at half its height.
        cell(g, 0, -12, 1, 12, ink.stoneDark);
        cell(g, 0, -13, 1, 1, ink.gold);
        for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) cell(g, 1 + i, -12 + j * 2 + (i > 3 ? 1 : 0), 1, 2, (Math.floor(i / 2) + j) % 2 ? ink.white : ink.scarf);
        g.restore();
        sprite(g, flower([ink.rose, ink.gold][index % 2]), w - 24, 0);
      });
    },
  });

  /** The reading tools' round button is a machine's push button: a thick rim, lit from above. */
  const push = ({ box }: Part): Drawing => ({
    area: around(box, 8),
    still: (g) =>
      inCells(g, () => {
        const R = Math.round(box.w / 2 / CELL);
        g.translate(R, R);
        for (let y = -R - 3; y <= R + 3; y++)
          for (let x = -R - 3; x <= R + 2; x++) {
            const d = Math.hypot(x + 0.5, y + 0.5);
            if (d > R + 2.4 || d < R - 2.2) continue;
            const line = d > R + 1.5 || d < R - 1.4;
            cell(g, x, y, 1, 1, line ? ink.edge : y < -R * 0.45 ? ink.roseLit : y > R * 0.5 ? ink.roseDark : ink.rose);
          }
      }),
  });

  /** Two ears behind the reader's picture. */
  const ears = ({ box }: Part): Drawing => ({
    area: { x: -6, y: -12, w: box.w + 12, h: 22 },
    still: (g) =>
      inCells(g, () => {
        const w = cells(box.w);
        const rows = ["...o....", "..ofo...", "..offo..", ".ofwffo.", ".ofwwffo", "ofwwff..", "offf....", "off....."];
        const inks = { o: ink.dark, f: ink.fur, w: ink.white };
        sprite(g, { rows, inks }, -1, 5);
        sprite(g, { rows, inks }, w - 7, 5, true);
      }),
  });

  const dress: Costume["dress"] = (part) => {
    const { box, index } = part;
    const tuft = (at: number, w: number, extra?: (g: Pen) => void): Drawing => ({
      area: edge(box, 18, 10),
      still: (g) =>
        inCells(g, () => {
          extra?.(g);
          turf(g, at, -1, w, seeded(index * 7 + 2), true);
        }),
    });
    switch (part.kind) {
      case "card":
        return card(part);
      case "tile":
        return {
          area: edge(box, 16, 12),
          still: (g) =>
            inCells(g, () => {
              const from = cells(box.r) - 2;
              turf(g, from, 0, cells(box.w) - from * 2, seeded(index * 11 + 4));
              if (index !== 1) sprite(g, flower([ink.rose, ink.white, ink.gold][index % 3]), index ? cells(box.w) - 22 : 12, 0);
            }),
        };
      case "button":
        return index % 2 ? null : tuft(cells(box.r) + 1, 18, (g) => sprite(g, flower(ink.rose), cells(box.r) + 8, -1));
      case "bar": {
        const at = index % 2 ? cells(box.r) + 2 : cells(box.w - box.r) - 24;
        return tuft(at, 22, box.w > 200 ? (g) => sprite(g, flower(index % 2 ? ink.gold : ink.white), at + 12, -1) : undefined);
      }
      case "avatar":
        return ears(part);
      case "rule":
        return run(part);
      case "ring":
        return blocks(part);
      case "tools":
        return push(part);
      default:
        return onTools(part);
    }
  };

  // ── The footer: the end of the level ──
  const footer = ({ w, field, bars, ground: base }: Footer): Drawing[] => {
    const right = cells(w - SCENE.sheet);
    return [
      {
        area: { x: 0, y: -84, w, h: 84 + Math.max(8, base) },
        still: (g) => {
          inCells(g, () => {
            const q = seeded(21);
            sprite(g, pine, right + 566, 0);
            sprite(g, tree, right + 578, 0);
            sprite(g, bush, right + 604, 0);
            sprite(g, sign, 16, 0);
            sprite(g, bush, 40, 0);
            sprite(g, snail(true), right + 634, 0);
            for (const [x, k] of [[36, 0], [62, 2], [right + 598, 1], [right + 626, 0], [right + 652, 2], [right + 676, 1]]) sprite(g, flower([ink.rose, ink.white, ink.gold][k]), x, 0);
            // A ledge with the fox on it, looking out over the page's end.
            earth(g, right + 684, -14, 36, 14, q);
            cell(g, right + 684, -11, 1, 11, ink.soilDark);
            sprite(g, crate, right + 670, 0);
            goal(g, right + 700, -14, 0.8);
            sprite(g, fox.stands, right + 685, -14);
            turf(g, 0, 0, 74, q, true);
            turf(g, right + 556, 0, 129, q, true);
          });
          if (field) {
            g.save();
            g.translate(field.x, field.y);
            inCells(g, () => {
              const at = cells(field.w - field.r) - 22;
              sprite(g, gems[0], at + 6, -1);
              turf(g, at, -1, 20, seeded(5), true);
            });
            g.restore();
          }
          for (const [i, bar] of bars.entries()) {
            if (bar.h < 10) continue;
            // Each day keeps its topic's colour under the grass; the tall ones have a gem on top.
            g.save();
            g.translate(bar.x, bar.y);
            g.scale(CELL, CELL);
            const wide = cells(bar.w);
            turf(g, 0, 0, wide, seeded(i + 40));
            if (bar.h > 24) sprite(g, gems[i % 2], Math.round(wide / 2 - 4.5), -3);
            g.restore();
          }
        },
      },
    ];
  };

  /** In the margins, now and then, the glint of a gem somewhere off the path. */
  const air: Costume["air"] = (g, t, { w, h, left, right, clear }) => {
    if (!moving) return;
    const q = seeded(77);
    for (let i = 0; i < 7; i++) {
      const [side, x, y, at] = [q() < 0.5, q(), q(), q() * PERIOD];
      const px = side ? x * left : w - x * right;
      const u = (((t - at + PERIOD) % PERIOD) / 0.9);
      if (u >= 1 || !clear(px, y * h)) continue;
      g.save();
      g.translate(Math.round(px), Math.round(y * h));
      g.scale(CELL, CELL);
      flash(g, 0, 0, u, i % 3 ? ink.gem : ink.gold);
      g.restore();
    }
  };

  return { period: PERIOD, avatarMargin: "4px 0 0", scene: [{ still: far, movesIn: { x: 880, y: 0, w: 560, h: 182 }, move: (g, t) => near(g, t, moving) }], fromHeader, dress, footer, air };
};
