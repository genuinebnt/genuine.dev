import type { MakeOwnPage } from "../../costume";
import { folk, handOf, type Clothes, type Pose } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix, paints } from "../../paint";
import { RIGHT } from "../../vista";
import { midnight } from "./brush";

const GROUND = -4;
/** The shelves: every letter has a place of its own, the second half of the alphabet below the first. */
const CELL = { x: -43, w: 14.4, h: 19 };
const ROWS = [-87, -68] as const;
const TOP_ROW = Math.min(...ROWS);
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
/** The sign they are putting together, and how far one letter is from the next. */
const SIGN = { x: -34, y: -42, step: 18.6 };
/** The rail it runs on, all the way to the door. */
const RAIL = -57;
/** Over the counter there is one lamp. */
const LAMP = { x: 149, y: -66 };
const WORDS = "NEW YEAR";
/** In which order the letters are fetched, by their place in the sign. The third one is the trouble. */
const FETCHED = [0, 1, 4, 5, 6, 7] as const;
/** The minute begins with the hole: seven letters hang, and there is no W. */
const STARTS = 16;
/** Seconds: one letter after another, a hole in the shelf, an idea, and light. Then it goes to whoever ordered it. */
const DAY = { first: 1, each: 2.5, missing: 16.4, idea: 20.6, turned: 26, light: 29.4, leaves: 47, next: 53.4, back: 59.2 };
/** Next door the same sign is painted, and as soon as it is done, somebody wants another one. */
const PAINTS = { done: 45, rolls: 48.6, clean: 57.4 };

const cellOf = (letter: string) => {
  const i = ABC.indexOf(letter);
  return [CELL.x + (i % 13) * CELL.w, ROWS[i < 13 ? 0 : 1]] as const;
};
const slotOf = (i: number) => [SIGN.x + i * SIGN.step, SIGN.y] as const;

/** Glossary: a shop for letters. The W is out, and somebody has to know that another letter knows how to be one. */
export const letterShop: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, somebody, pool, guests, words, PAPER, confetti, catAsleep } = midnight(look);
  const { form, draw, disc, plate, at, inside } = pens;
  const wood = (k = 1) => c(ink.wood, 0.92 * k, 0.62 * k);
  const FACE = "900 {} ui-rounded, system-ui, sans-serif";
  const TINTS: readonly Rgb[] = [ink.rose, ink.gold, ink.blue, ink.mint, ink.plum, pick(ink.slate, ink.cream)];
  const keeper = { coat: ink.cream, legs: ink.iron, hair: [206, 208, 216] as Rgb, apron: ink.blue, scarf: ink.rose } as const;
  const helper = { coat: ink.gold, legs: ink.black, hair: [66, 46, 40] as Rgb, hat: "cap", hatInk: ink.mint, apron: ink.cream } as const;

  /** Somebody who is nothing but light on an edge. */
  const edge = folk(paints(look, ink.lamp), { line: ink.lamp, skin: ink.lamp, glass: ink.lamp }).somebody;
  /** One of them, and `k` of the light of the sign along the side that `way` points to. */
  const lightened = (g: Pen, x: number, y: number, s: number, clothes: Clothes, pose: Pose, k: number, way: number) => {
    if (!light && k > 0.03) {
      const all = ink.lamp;
      g.globalAlpha = k;
      edge(g, x + way, y - 0.8, s, { ...clothes, coat: all, legs: all, hair: all, skin: all, hatInk: all, apron: undefined, scarf: undefined }, pose);
      g.globalAlpha = 1;
    }
    somebody(g, x, y, s, clothes, pose);
  };
  /** A letter one can carry: thick, painted, and with a lamp in it. */
  const letter = (g: Pen, what: string, x: number, y: number, size: number, { turn = 0, lit = 0 } = {}) => at(g, x, y + size * 0.04 * (1 - Math.cos(turn)), 1, () => {
    const tint = TINTS[(ABC.indexOf(what) * 5) % 6];
    if (!light && lit > 0) glow(g, 0, 0, size * 1.1, ink.lamp, 0.55 * lit);
    pens.label(g, what, size * 0.05, size * 0.09, size, shine(pick([60, 50, 80], [8, 10, 26]), light ? 0.5 : 0.8), FACE);
    pens.label(g, what, 0, size * 0.03, size, light ? c(mix(tint, [255, 232, 160], lit * 0.88), 0.98) : `rgb(${mix(mix(tint, ink.night, 0.24), [255, 240, 200], lit).map(Math.round)})`, FACE);
  }, turn);
  const shelves = (g: Pen) => {
    const [x, w] = [CELL.x - CELL.w / 2, CELL.w * 13];
    plate(g, x - 3, TOP_ROW - CELL.h / 2 - 3, w + 6, CELL.h * 2 + 4.6, 0.8, wood(0.9), 0.6);
    for (const [row, y] of ROWS.entries()) for (let i = 0; i < 13; i++) {
      const what = ABC[(row ? 13 : 0) + i];
      const cx = CELL.x + i * CELL.w;
      box(g, cx - CELL.w / 2 + 0.8, y - CELL.h / 2, CELL.w - 1.6, CELL.h - 1, light ? c(mix(ink.wood, ink.cream, 0.4), 0.5) : "rgb(28,18,42)");
      if (what === "W") {
        // Nothing but a note.
        plate(g, cx - 4.4, y - 1.6, 8.8, 6, 0.4, c(ink.cream, 1, 0.94), 0.3);
        words(g, "OUT", cx, y + 1.6, 3.8, light ? "rgb(180,56,70)" : "rgb(170,50,70)");
      } else {
        // The next one stands behind the first.
        letter(g, what, cx + 1.3, y - 1, 12);
        box(g, cx - CELL.w / 2 + 0.8, y - CELL.h / 2, CELL.w - 1.6, CELL.h - 1, light ? "rgba(255,255,255,.3)" : "rgba(28,18,42,.55)");
        letter(g, what, cx - 0.4, y, 12.6);
      }
      box(g, cx - CELL.w / 2, y + CELL.h / 2 - 1, CELL.w, 2, wood(0.8));
    }
  };
  /** On the hands, the feet in the air: that is an M that has become a W. `s` is how tall, and `k` how far up they are. */
  const handstand = (g: Pen, x: number, s: number, kick: number) => at(g, x, GROUND + 1, s / 30, () => {
    const [coat, legs, skin] = [c(helper.coat, 0.9, 0.78), c(helper.legs, 0.8, 0.5), c(ink.skin, 0.9, 0.8)];
    // Drawn standing on the head, from the floor up: hands, head, coat, and two legs that look for their balance.
    for (const [reach, width] of [[6.4, 2.1], [-5.6, 2.3]] as const) {
      for (const [w, colour] of [[width + 1.1, undefined], [width, coat]] as const) draw(g, `M${reach * 0.2} -13.6L${reach * 0.9} -7.4L${reach} -2`, w, colour);
      disc(g, reach, -1.1, 1.2, skin, 0.3);
    }
    for (const [way, bend] of [[1, 2.6 + kick], [-1, 1.4 - kick]] as const) {
      for (const [w, colour] of [[4, undefined], [2.9, legs]] as const) draw(g, `M0 -22.6L${way * bend} -28.6L${way * bend * 1.7} -34.8`, w, colour);
      draw(g, `M${way * bend * 1.7 - 2.4} -35.4l3 0`, 1.8, c(ink.iron, 0.95, 0.5));
    }
    form(g, "M-3.4-23.4C-3.8-19-3.6-13.4-1.8-11C-.6-10.2 1.4-10.2 2.4-11.2C3.6-14 3.6-19 3.2-23.4Z", coat, 0.55);
    form(g, "M-.4-13.6L-3-13.6L-3.2-22.8L-.2-22.8Z", c(helper.apron, 0.95, 0.8), 0.35);
    disc(g, -0.7, -6.6, 2.9, skin, 0.5, 3.1);
    form(g, "M2.2-7.8C3.2-4.6 1.4-2.8-1-3C-3-3-4-4.2-3.9-5.4C-2.4-4.8-.8-5.2.2-6C.4-7.2 1-8.2 2.2-7.8Z", c(helper.hair, 0.95, 0.9), 0.35);
  });
  const shop = (g: Pen, from: number) => {
    const G = g.createLinearGradient(RIGHT - 34, 0, RIGHT, 0);
    // By night it is the colour of plums in here, so that a lamp is a lamp.
    const wall = pick<Rgb>([208, 222, 220], [46, 28, 66]);
    G.addColorStop(0, shine(wall, 1));
    G.addColorStop(1, shine(wall, 0));
    box(g, from, -126, RIGHT - from, 126, G);
    const low = g.createLinearGradient(RIGHT - 34, 0, RIGHT, 0);
    low.addColorStop(0, shine(pick<Rgb>([184, 206, 204], [36, 22, 56]), 1));
    low.addColorStop(1, shine(wall, 0));
    box(g, from, -36, RIGHT - from, 34, low);
    for (let x = -885; x < RIGHT - 30; x += 15) if (x > from) box(g, x, -36, 0.7, 32, shine([30, 40, 50], light ? 0.12 : 0.24));
    box(g, from, -37, RIGHT - from - 20, 1.6, c(ink.cream, 0.8, 0.3));
    box(g, from, GROUND, RIGHT - from, 8, wood(0.7));
    draw(g, `M${from} ${GROUND}L${RIGHT - 18} ${GROUND}`, 0.6);
  };
  const door = (g: Pen) => {
    plate(g, 158, -84, 42, 80, 1, c(ink.brick, 0.9, 0.46), 0.6);
    const glass = "M162-79h34v58h-34Z";
    inside(g, glass, () => {
      box(g, 162, -79, 34, 58, light ? "rgb(206,224,242)" : "rgb(24,28,62)");
      const q = seeded(4);
      for (let v = 160; v < 198; ) {
        const [w, h] = [6 + q() * 6, 16 + q() * 14];
        box(g, v, -21 - h, w, h, light ? c(ink.slate, 0.4) : "rgb(40,44,86)");
        if (q() < 0.8) box(g, v + 1.6, -18 - h * 0.6, 1.8, 2.4, light ? c([168, 198, 224], 0.9) : "rgb(214,178,132)");
        v += w + 0.5;
      }
    });
    draw(g, `${glass}M162-50h34`, 1);
    disc(g, 163, -14, 1.2, c(ink.gold, 1, 0.9), 0.3);
    words(g, "LETTERS TO LEND", 181, -88.6, 5, c(pick(ink.black, ink.cream), 0.7, 0.8), 700);
  };
  /** Paint in every colour, on two boards. */
  const paintShelf = (g: Pen, x: number, i: number) => {
    for (const y of [-84, -104]) {
      plate(g, x - 48, y, 74, 2.6, 0.4, wood(0.9), 0.4);
      for (let j = 0; j < 7; j++) {
        const tint = c(PAPER[(i + j + (y > -100 ? 2 : 0)) % 6], 0.95, 0.6);
        plate(g, x - 45 + j * 10, y - 9, 7.6, 9, 0.5, c(ink.stone, 0.95, 0.46), 0.4);
        box(g, x - 45 + j * 10, y - 6.6, 7.6, 3.4, tint);
        draw(g, `M${x - 44 + j * 10} ${y - 9}q-.6 3 .8 4.4`, 1.1, tint);
      }
    }
  };
  const leaning = (g: Pen, what: string, x: number, size: number, tint: Rgb, turn: number) => at(g, x, GROUND - size * 0.36, 1, () => {
    pens.label(g, what, size * 0.03, size * 0.1, size, shine(pick([60, 50, 80], [8, 10, 26]), light ? 0.3 : 0.6), FACE);
    pens.label(g, what, 0, size * 0.07, size, c(tint, light ? 0.62 : 0.42), FACE);
  }, turn);
  /** Further back stands what is too large for a shelf, and hardly anybody asks for it. */
  const store = (g: Pen, from: number) => {
    paintShelf(g, -86, 0);
    // What does not fit into a shelf leans under the rail, and on the crate sleeps the one to whom the shop belongs.
    for (const [what, x, size, tint, turn] of [["&", -28, 30, 1, -0.1], ["3", -6, 24, 3, 0.12], ["ß", 14, 27, 0, -0.06], ["Å", 36, 25, 2, 0.05], ["?", 88, 28, 4, 0.1]] as const) leaning(g, what, x, size, TINTS[tint], turn);
    plate(g, 52, GROUND - 13, 24, 13, 0.6, wood(0.7), 0.5);
    draw(g, `M54 ${GROUND - 8.6}l20 0M54 ${GROUND - 4.4}l20 0`, 0.5, shine([40, 24, 30], 0.4));
    if (from > -200) return;
    board(g, -262, 1);
    leaning(g, "&", -372, 74, ink.rose, -0.05);
    leaning(g, "?", -430, 60, ink.mint, 0.1);
    draw(g, `M-520 ${GROUND}L-498-98M-500 ${GROUND}L-478-98M-516-20l18 0M-512-36l18 0M-508.6-52l18 0M-505-68l18 0M-501-84l18 0`, 2, wood(0.8));
    board(g, -606, 3);
    for (const [x, w, h] of [[-740, 34, 26], [-704, 26, 18], [-734, 24, 44]] as const) {
      plate(g, x, GROUND - h, w, h === 44 ? 18 : h, 0.6, wood(0.8), 0.5);
      draw(g, `M${x + 3} ${GROUND - h + 5}l${w - 6} 0`, 0.6, shine([40, 24, 30], 0.4));
    }
    leaning(g, "!", -790, 80, ink.gold, 0.06);
  };
  const BOARDS = ["PROSIT", "BONNE ANNÉE", "FELIZ AÑO", "GOTT NYTT ÅR"] as const;
  /** The same thing as it is said in other places. Of what is written on it one sees as much as is painted, up to `share`. */
  const board = (g: Pen, x: number, i: number, share = 1) => {
    const what = BOARDS[i];
    const w = what.length * 6.4 + 16;
    draw(g, `M${x - w * 0.3} -34L${x - w * 0.42} ${GROUND + 1}M${x + w * 0.3} -34L${x + w * 0.42} ${GROUND + 1}`, 2, wood(0.9));
    plate(g, x - w / 2, -58, w, 26, 1.2, c([ink.blue, ink.rose, ink.mint, ink.plum][i], 0.95, 0.54), 0.6);
    plate(g, x - w / 2 + 2, -56, w - 4, 22, 0.8, "rgba(0,0,0,0)", 0.5);
    // Written in one go, so that every letter has the room it needs and no more: this is a shop for people who see that.
    words(g, "", x, -44.4, 10, "transparent", 900);
    const long = g.measureText(what).width;
    const wet = x - long / 2 - 0.6 + (long + 1.2) * share;
    inside(g, `M${x - w / 2} -58H${wet}V-32H${x - w / 2}Z`, () => words(g, what, x, -44.4, 10, c(ink.cream, 1, 0.86), 900));
    return wet;
  };

  return {
    beside: {
      view: (g, from) => {
        shop(g, from);
        door(g);
        shelves(g);
        store(g, from);
        box(g, from, RAIL - 0.8, RIGHT - from - 26, 1.6, c(ink.iron, 0.9, 0.7));
      },
      moves: (g, sinceOpened) => {
        const t = (sinceOpened + STARTS) % 60;
        const beat = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
        const flick = t > DAY.light ? (t < DAY.light + 1 ? (Math.sin((t - DAY.light) * 34) > -0.2 ? 0.8 : 0.1) : 1) : 0;
        const lit = flick * (1 - smooth((t - DAY.next + 1.4) / 1));
        const pulled = smooth((t - DAY.leaves) / 5.4);
        const returns = smooth((t - DAY.next) / (DAY.back - DAY.next));
        const away = 270 * (t < DAY.next ? pulled : 1 - returns);

        // ── The lamp, and what the sign does to the room when it is on ──
        if (!light) {
          const dims = 1 - 0.6 * lit * (1 - pulled);
          const cone = g.createLinearGradient(0, LAMP.y, 0, GROUND);
          cone.addColorStop(0, shine(ink.lamp, 0.085 * dims));
          cone.addColorStop(1, shine(ink.lamp, 0.008));
          for (let wide = 1.1; wide > 0.3; wide -= 0.09) form(g, `M${LAMP.x - 7} ${LAMP.y}L${LAMP.x + 7} ${LAMP.y}L${LAMP.x + 46 * wide} ${GROUND + 1}L${LAMP.x - 58 * wide} ${GROUND + 1}Z`, cone, 0);
          glow(g, LAMP.x, LAMP.y + 2, 20, ink.lamp, 0.7 * dims);
          pool(g, LAMP.x - 6, GROUND + 1, 66, ink.lamp, 0.6 * dims, 5);
        }
        draw(g, `M${LAMP.x} -126L${LAMP.x} ${LAMP.y - 6}`, 0.8);
        form(g, `M${LAMP.x - 9} ${LAMP.y}L${LAMP.x - 3} ${LAMP.y - 7}L${LAMP.x + 3} ${LAMP.y - 7}L${LAMP.x + 9} ${LAMP.y}Z`, c(ink.mint, 0.95, 0.7), 0.5);
        if (!light) box(g, LAMP.x - 7.6, LAMP.y, 15.2, 1.2, "rgb(255,240,200)");
        const mid = SIGN.x + SIGN.step * 3.5 + away;
        if (lit > 0) {
          // The letters that only wait step back.
          box(g, CELL.x - CELL.w / 2 - 3, TOP_ROW - CELL.h / 2 - 3, CELL.w * 13 + 6, CELL.h * 2 + 4.6, light ? shine([240, 246, 246], 0.34 * lit * (1 - pulled)) : shine([24, 14, 40], 0.52 * lit * (1 - pulled)));
          if (!light) {
            pool(g, mid, GROUND + 1, 120, ink.lamp, 0.95 * lit, 7);
            pool(g, mid, GROUND - 12, 110, ink.lamp, 0.3 * lit, 26);
            pool(g, mid, SIGN.y, 120, ink.lamp, 0.4 * lit, 34);
          }
        }

        // ── The sign: it hangs on the rail, goes along it to the door and out, and comes home without its letters ──
        const width = SIGN.step * 8 + 4;
        const [left, top] = [SIGN.x - SIGN.step / 2 - 2 + away, SIGN.y - 12];
        if (left < RIGHT) {
          for (const v of [16, width - 16]) draw(g, `M${left + v} ${RAIL + 0.6}L${left + v} ${top + 1}`, 1, c(ink.iron, 0.95, 0.8)), disc(g, left + v, RAIL, 1.4, c(ink.iron, 0.95, 0.85), 0.3);
          plate(g, left, top, width, 25, 1.6, light ? c(ink.black, 0.92) : "rgb(30,28,60)", 0.6);
          plate(g, left + 1.6, top + 1.6, width - 3.2, 21.8, 1, "rgba(0,0,0,0)", 0.5);
          // Little lamps all round it.
          for (let i = 0; i < 34; i++) {
            const along = (i / 34) * 2 * (width + 21);
            const [px, py] = along < width ? [along, 0] : along < width + 21 ? [width, along - width] : along < 2 * width + 21 ? [2 * width + 21 - along, 21] : [0, 2 * width + 42 - along];
            const on = lit > 0 && (i + Math.floor(t * 3)) % 3 ? lit : 0;
            const [lx, ly] = [left + Math.min(width - 1.4, Math.max(1.4, px)), top + 2 + Math.min(20.8, Math.max(0.4, py))];
            if (!light && on) glow(g, lx, ly, 4.4, ink.lamp, 0.6 * on);
            disc(g, lx, ly, 1.1, light ? c(on ? ink.gold : ink.cream, 1) : on ? "rgb(255,226,160)" : "rgb(98,92,112)", 0);
          }
          if (t < DAY.next) {
            for (const [n, i] of FETCHED.entries()) if (t > DAY.first + (n + 1) * DAY.each - 0.24) letter(g, WORDS[i], slotOf(i)[0] + away, SIGN.y, 19, { lit });
            if (t > DAY.light - 1) letter(g, "M", slotOf(2)[0] + away, SIGN.y, 19, { lit, turn: Math.PI });
          }
        }

        catAsleep(g, 64, GROUND - 13, 0.8, pick<Rgb>([92, 88, 112], [104, 92, 132]), t);

        // ── Whoever keeps the shop, with a long hook ──
        const n = Math.floor((t - DAY.first) / DAY.each);
        const u = (t - DAY.first) / DAY.each - n;
        let hook: readonly [number, number] | null = null;
        let [kx, carried, spin, walks, side] = [30, "", 0, false, 1];
        const under = (x: number) => x + 11;
        const home = under(30);
        if (t >= DAY.first && n < FETCHED.length) {
          const what = WORDS[FETCHED[n]];
          const [cx, cy] = cellOf(what);
          const [sx, sy] = slotOf(FETCHED[n]);
          const before = n ? slotOf(FETCHED[n - 1]) : [30, -40];
          const reach = smooth(u / 0.42);
          const brings = smooth((u - 0.5) / 0.42);
          hook = u < 0.46 ? [before[0] + (cx - before[0]) * reach, before[1] + (cy - before[1]) * reach] : [cx + (sx - cx) * brings, cy + (sy - cy) * brings];
          carried = u >= 0.46 && u < 0.91 ? what : "";
          kx = under(hook[0]);
          walks = Math.abs(cx - before[0]) > 12 && ((u > 0.05 && u < 0.38) || (u > 0.54 && u < 0.88));
        } else if (t >= DAY.first && t < DAY.light - 0.6) {
          const w = cellOf("W");
          const m = cellOf("M");
          const s = slotOf(2);
          const last = slotOf(7);
          const [a, b, d] = [smooth((t - DAY.missing) / 1.2), smooth((t - DAY.idea - 0.9) / 1.5), smooth((t - DAY.idea - 2.9) / 2)];
          hook = d > 0 ? [m[0] + (s[0] - m[0]) * d, m[1] + (s[1] - m[1]) * d] : b > 0 ? [w[0] + (m[0] - w[0]) * b, w[1] + (m[1] - w[1]) * b] : [last[0] + (w[0] - last[0]) * a, last[1] + (w[1] - last[1]) * a];
          carried = d > 0 && t < DAY.light - 1 ? "M" : "";
          spin = Math.PI * smooth((t - DAY.turned) / 1.6);
          // To the M he goes from the other side: there somebody is standing on their head, and that has to be seen.
          const crosses = smooth((b - 0.2) / 0.7) * (1 - smooth((d - 0.1) / 0.5));
          side = crosses > 0.5 ? -1 : 1;
          kx = hook[0] + 11 - 22 * crosses;
          walks = (a > 0.02 && a < 0.98) || (b > 0.02 && b < 0.98) || (d > 0.02 && d < 0.98);
        } else if (t >= DAY.light - 0.6) {
          // He takes a step back to look at it, pulls it to the door, and later home again.
          const goes = smooth((t - DAY.light + 0.6) / 2);
          kx = 25 - 40 * goes + 150 * pulled + (home - 135) * returns;
          walks = (goes > 0 && goes < 0.98) || (pulled > 0.02 && pulled < 0.98) || (returns > 0.02 && returns < 0.98);
        } else kx = home;
        const puzzled = t > DAY.missing + 1.3 && t < DAY.idea + 0.6;
        const cheers = smooth((t - DAY.light - 0.3) / 0.5) * (1 - smooth((t - DAY.leaves + 1.6) / 0.6));
        const holds = Math.max(smooth((t - DAY.leaves + 0.6) / 0.5) * (1 - smooth((t - DAY.next + 0.8) / 0.5)), smooth((t - DAY.next) / 0.5) * (1 - smooth((t - DAY.back + 0.4) / 0.5)));
        const step = walks ? beat(74) * 0.8 : 0.1;
        const facing = (t > DAY.light - 0.6 && t < DAY.next) || side < 0 ? 27 : -27;
        lightened(g, kx, GROUND + 1, facing, keeper, { near: hook ? 1.5 : 0.4 + cheers * (1 + 0.2 * beat(60)) + holds * 1.2, far: hook ? (puzzled ? 1.9 + 0.06 * beat(60) : 1.3) : 0.3 + cheers * (1.1 - 0.2 * beat(60)), step }, 0.9 * lit, 0.4);
        if (hook) {
          const [hx, hy] = hook;
          const hand = [kx + handOf(facing, 1.5)[0], GROUND + 1 + handOf(27, 1.5)[1]] as const;
          const foot = [hx + 0.6, hy + (carried ? 9 : 7)] as const;
          draw(g, `M${hand[0] + (hand[0] - foot[0]) * 0.3} ${hand[1] + 7}L${hand[0]} ${hand[1]}L${foot[0]} ${foot[1]}l-1.4-3`, 1.2, c(ink.wood, 1, 0.95));
          if (carried) letter(g, carried, hx, hy, 13 + 6 * smooth((SIGN.y - hy) / -26 + 1), { turn: spin });
        }

        // ── The one who is still learning is the one who sees it ──
        const idea = smooth((t - DAY.idea + 0.8) / 0.5) * (1 - smooth((t - DAY.light + 1) / 1));
        // It is easier to explain with one's own body.
        const headstand = smooth((t - DAY.idea - 1.4) / 0.8) * (1 - smooth((t - DAY.turned - 2.4) / 0.8));
        const hx = 140 - 22 * smooth((t - DAY.leaves) / 3) + 22 * smooth((t - 56) / 3);
        const waitsFor = 1 - smooth((t - DAY.missing) / 0.6) + smooth((t - 57) / 2);
        if (headstand > 0.01) {
          if (headstand > 0.8) handstand(g, hx, 21, beat(30) * 0.8);
          else at(g, hx, GROUND - 9.5 - 2 * Math.sin(headstand * Math.PI), 1, () => somebody(g, 0, 10.5, -21, { ...helper, hat: undefined }, { near: 2, far: 2, step: 0.45, up: true }), Math.PI * headstand);
          // The cap does not take part in it.
          form(g, `M${hx + 7} ${GROUND + 1}C${hx + 7} ${GROUND - 2} ${hx + 11.4} ${GROUND - 2.4} ${hx + 11.8} ${GROUND + 0.4}L${hx + 13.8} ${GROUND + 1}Z`, c(ink.mint, 0.9, 0.78), 0.4);
        } else lightened(g, hx, GROUND + 1, -21, helper, { near: 0.5 + waitsFor * (0.4 + 0.1 * beat(20)) + idea * 1.4 + cheers * (1.2 + 0.24 * beat(72)), far: 0.4 + cheers * (1.3 - 0.24 * beat(72)), step: 0.1 + cheers * 0.3 * Math.max(0, beat(72)) }, 0.9 * lit, -1);

        // ── Whoever has ordered it: they push it out, and bring it back when the year is no longer new ──
        const pushes = t < DAY.next ? smooth((t - DAY.leaves) / 5) : 1 - returns;
        const wonders = smooth((t - DAY.missing - 2) / 0.4) * (1 - smooth((t - DAY.idea) / 0.4));
        for (const [i, x] of [170, 188].entries()) {
          const going = pushes > 0.02 && pushes < 0.98;
          lightened(g, x + 70 * pushes, GROUND + 1, t > DAY.leaves && t < DAY.next ? 26 - i * 5 : -26 + i * 5, guests[i ? 3 : 0], { near: 0.3 + wonders * 0.9 + cheers * (1.4 + 0.22 * beat(66, i)) + holds * 1.1, far: 0.2 + cheers * (1.4 - 0.22 * beat(66, i)) + holds, step: going ? beat(74, i) * 0.8 : 0.1 + cheers * 0.3 * Math.max(0, beat(66, i)) }, 0.8 * lit, -1);
        }
        confetti(g, -40, 150, t - DAY.light - 0.6, 8, 26, 60, GROUND + 1, 9);

        // ── In the back the same word is painted for others, and then painted over: tomorrow it is needed in blue again ──
        const [paints2, wipes] = [Math.min(1, t / PAINTS.done), smooth((t - PAINTS.rolls) / (PAINTS.clean - PAINTS.rolls))];
        const wet = board(g, -118, 0, paints2 * (1 - wipes));
        const rolling = smooth((t - PAINTS.done - 1.4) / 1) * (1 - smooth((t - PAINTS.clean - 0.6) / 1));
        const px = wet + 12;
        const busy = wipes > 0 && wipes < 1 ? beat(50) * 2.4 : paints2 < 1 ? beat(90) : 0;
        const near = 1.42 + busy * 0.06;
        somebody(g, px, GROUND + 1, -27, guests[5], { near, far: 0.7, step: wipes > 0.02 && wipes < 0.98 ? beat(40) * 0.5 : 0.15 });
        const hand = [px + handOf(-27, near)[0], GROUND + 1 + handOf(27, near)[1]] as const;
        const tip = [wet + 1, -43 + busy * 3] as const;
        draw(g, `M${hand[0] + 1} ${hand[1] + 5}L${hand[0]} ${hand[1]}L${tip[0]} ${tip[1]}`, 1, c(ink.wood, 1, 0.95));
        if (rolling > 0.5) plate(g, tip[0] - 1.8, tip[1] - 6, 3.6, 12, 1.6, c(ink.blue, 1, 0.8), 0.4);
        else disc(g, tip[0], tip[1], 1.4, c(ink.cream, 1, 0.95), 0.3);
        const pail = handOf(-27, 0.7);
        draw(g, `M${px + pail[0] - 2} ${GROUND + 4 + pail[1]}Q${px + pail[0]} ${GROUND + pail[1]} ${px + pail[0] + 2} ${GROUND + 4 + pail[1]}`, 0.6);
        plate(g, px + pail[0] - 2.6, GROUND + 4 + pail[1], 5.2, 5, 0.6, c(rolling > 0.5 ? ink.blue : ink.cream, 0.95, 0.8), 0.4);
      },
    },
  };
};
