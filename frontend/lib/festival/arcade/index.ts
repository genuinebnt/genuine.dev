import { fitIn } from "../adrift";
import { SCENE } from "../backdrop";
import { CLEAR_CORNER, NO_DAY, NOTHING_FALLS, PLAIN_NUMBERS, around, edge, isTooClose, standingRoom, type Costume, type Drawing, type Footer, type MakeCostume, type Part, type Parts, type Theme } from "../costume";
import { iconOnMark } from "../icon";
import { TAU, seeded, type Box, type Pen } from "../look";
import { worldTools } from "../worldTools";
import { onBar } from "../world";
import { arcadeAlive } from "./alive";
import { level } from "./level";
import { arcadePages } from "./pages";
import { CELL, art, cell, sprite, type Sprite } from "./pixels";
import { arcadeTools } from "./tools";

const PERIOD = 12;

/** The site as a level of a small run-and-jump game: grass on every ledge, and something on it that answers when you point. */
const make: MakeCostume = (look, moving) => {
  const alive = arcadeAlive(look);
  const { light, tone, ground } = look;
  const drawn = art(look);
  const { ink, fox, gems, crate, gemBlock, snail, bush, tree, pine, flower, mushroom, bloom, stone, bricks, sign, turf, earth, goal, flash } = drawn;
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

  // ── The parts of the page ──
  const spot = (box: Box, seed: number) => {
    const q = seeded(seed * 41 + 7);
    const inset = box.r + 34 + q() * Math.min(40, box.w * 0.09);
    return q() < 0.7 ? box.w - inset : inset;
  };
  const card = (part: Part): Drawing | null => {
    const { box, index } = part;
    // Gems are for the first card only: a page full of them is not worth a jump.
    const kind = index && ((index - 1) % 3) + 1;
    const tall = kind === 0 ? 34 : 28;
    const free = standingRoom(part, spot(box, index + 3), kind === 1 ? 52 : 40, tall);
    if (free === null || isTooClose(part, tall)) return null;
    const x = cells(free);
    const reach = kind === 1 ? 26 : 20;
    const from = Math.max(cells(box.r), x - reach);
    const wide = Math.min(cells(box.w - box.r), x + reach) - from;
    const draw = (g: Pen, away: number, since: number) =>
      inCells(g, () => {
        const hop = (delay: number) => (away > 0 ? Math.round(Math.abs(Math.sin(Math.max(0, since - delay) * 4)) * 5 * away) : 0);
        if (kind === 0) [[-9, -1], [2, -6]].forEach(([dx, y], i) => sprite(g, gems[i], x + dx, y - hop(i * 0.12)));
        else if (kind === 1) {
          sprite(g, flower(ink.pale), x - 16, -1);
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

  /** A section's line is a run with one gem on the way and a flag on some ground at its end. */
  const run = ({ box, index }: Part): Drawing => ({
    area: { x: 0, y: -26, w: box.w, h: 38 },
    still: (g) => {
      g.fillStyle = ground;
      g.fillRect(0, -2, box.w, 5);
      inCells(g, () => {
        const w = cells(box.w);
        const q = seeded(index * 29 + 6);
        for (let x = 0; x < w - 14; x += 6) cell(g, x, 0, 3, 1, tone(light ? 0.3 : 0.36));
        sprite(g, gems[index % 2], Math.round(w * 0.45), 4);
        turf(g, w - 34, 0, 32, q, true);
        g.save();
        g.translate(w - 14, 0);
        // The goal of the level at half its height.
        cell(g, 0, -12, 1, 12, ink.stoneDark);
        cell(g, 0, -13, 1, 1, ink.gold);
        for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) cell(g, 1 + i, -12 + j * 2 + (i > 3 ? 1 : 0), 1, 2, (Math.floor(i / 2) + j) % 2 ? ink.white : ink.scarf);
        g.restore();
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

  /** Half of a tuft on a bar, in pixels. */
  const LEDGE = 22;
  /** The room a flower on its stem needs. It is never drawn smaller for want of it: these are whole pixels. */
  const WHOLE = 16;
  /** Turf with something small growing in its middle. */
  const ledge = (g: Pen, x: number, index: number, grows: Sprite) =>
    inCells(g, () => {
      sprite(g, grows, cells(x) - 2, -1);
      turf(g, cells(x - LEDGE), -1, cells(LEDGE * 2), seeded(index * 7 + 2), true);
    });
  /** What is on the turf along an edge, by turns, from the middle of it: how long that is, in cells, and what stands there. */
  const low: { wide: number; on: [Sprite, number][] }[] = [
    { wide: 24, on: [[mushroom(ink.rose), -2]] },
    { wide: 16, on: [[stone, -3]] },
    { wide: 22, on: [[bloom(ink.pale), -6], [bloom(ink.rose), 2]] },
    { wide: 28, on: [[mushroom(ink.gold), -7], [mushroom(ink.gem), 2]] },
    { wide: 20, on: [[bricks, -6]] },
  ];
  /** Three cells high at most: there is another card right above. */
  const lowLedge = (g: Pen, x: number, index: number) =>
    inCells(g, () => {
      const { wide, on } = low[index % low.length];
      turf(g, cells(x) - wide / 2, -1, wide, seeded(index * 7 + 2), true);
      for (const [thing, dx] of on) sprite(g, thing, cells(x) + dx, 0);
    });
  const parts: Parts = {
    ...onTools,
    numeral: PLAIN_NUMBERS,
    mark: iconOnMark(alive.icon),
    day: NO_DAY.world,
    date: NO_DAY.world,
    card,
    tile: ({ box, index }) => ({
      area: edge(box, 16, 12),
      still: (g) =>
        inCells(g, () => {
          const from = cells(box.r) - 2;
          turf(g, from, 0, cells(box.w) - from * 2, seeded(index * 11 + 4));
          if (index !== 1) sprite(g, flower([ink.rose, ink.pale, ink.gold][index % 3]), index ? cells(box.w) - 22 : 12, 0);
        }),
    }),
    button: (part) => {
      const { box, index } = part;
      return index % 2 ? null : { area: edge(box, 18, 10), still: (g) => ledge(g, box.r + LEDGE, index, flower(ink.rose)) };
    },
    bar: onBar((g, x, { index }) => ledge(g, x, index, flower(index % 2 ? ink.rose : ink.pale)), lowLedge, LEDGE, WHOLE),
    avatar: ears,
    rule: run,
    ring: blocks,
    tools: push,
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
            for (const [x, k] of [[36, 0], [62, 2], [right + 598, 1], [right + 626, 0], [right + 652, 2], [right + 676, 1]]) sprite(g, flower([ink.rose, ink.pale, ink.gold][k]), x, 0);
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
  const air: Costume["air"] = (g, t, { h, margins }) => {
    if (!moving) return;
    const q = seeded(77);
    for (let i = 0; i < 7; i++) {
      const [margin, along, y, at] = [margins[q() < 0.5 ? 0 : 1], q(), q(), q() * PERIOD];
      const u = (((t - at + PERIOD) % PERIOD) / 0.9);
      if (u >= 1 || !margin) continue;
      const { x, size } = fitIn(margin, 7 * CELL, 0, along);
      // Where a phone has no room for it, the same flash in cells half as large.
      const cell = size < 1 ? CELL / 2 : CELL;
      g.save();
      g.translate(Math.round(x), Math.round(y * h));
      g.scale(cell, cell);
      flash(g, 0, 0, u, i % 3 ? ink.gem : ink.gold);
      g.restore();
    }
  };

  return { period: PERIOD, day: NO_DAY.world, avatarMargin: "4px 0 0", scene: [{ still: far, movesIn: { x: 880, y: 0, w: 560, h: 182 }, move: (g, t) => near(g, t, moving) }], corner: CLEAR_CORNER, parts, footer, air, falls: NOTHING_FALLS, ...alive };
};

export const arcade: Theme = { make, pages: arcadePages };
