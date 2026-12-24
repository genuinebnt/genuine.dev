import { TAU, glow, haze, seeded, smooth, type Look, type Pen, type Rgb } from "../look";
import { WELCOME, assistantStar, thinningOut } from "../onTools";
import { passed, places, traveller } from "../strip";
import { THIN, isCorner, type Stand, type WorldTools } from "../worldTools";
import type { TinyBuildings } from "./buildings";
import type { TinyThings } from "./things";

/** Seconds in which the assistant's chip has used each of its legs once. */
const ROUND = 1.6;
/** Seconds the 64 takes from one end of the board to the other, and how many rounds of that it stays away. */
const RIDE = 46;

/** Tiny world on the pages beyond Home and on the site's own tools: further along the same board. */
export function tinyTools(look: Look, things: TinyThings, buildings: TinyBuildings): WorldTools {
  const { light, tone, ground } = look;
  const { ink, pens, dark, white, skin, far, pane, block, cut, head, silk, ledLamp, bus, fluff, via, track, bench, sweeper, cart, waiting } = things;
  const { tower, terraces, clock, lowChip, groundHouse, kiosk, cooler } = buildings;
  const { wash, form, draw, disc, plate, at, lamp, label } = pens;
  const green: Rgb = light ? [170, 208, 184] : [36, 66, 62];

  // ── The board ──
  /** It reaches `deep` up from y, palest where it is furthest, and its tracks run along it. */
  const board = (g: Pen, x: number, w: number, y: number, deep: number) => {
    const steps = 6;
    for (let i = 0; i < steps; i++) {
      g.fillStyle = thinningOut(g, x, w, green, 0.2 + (i / steps) * 0.75, Math.min(0.2, THIN / w));
      g.fillRect(x, y - deep + (deep / steps) * i, w, deep / steps + 0.3);
    }
    const way = thinningOut(g, x, w, light ? [146, 192, 162] : [84, 146, 122], light ? 0.9 : 0.5, Math.min(0.24, (THIN * 1.3) / w));
    const bend = x + w * 0.42;
    for (let i = 0; i < 3; i++) {
      const [a, b] = [y - deep * 0.56 + i * 1.9, y - deep * 0.4 + i * 1.9];
      if (b < y - 0.6) draw(g, `M${x} ${a}L${bend - i * 3} ${a}L${bend + (b - a) - i * 3} ${b}L${x + w} ${b}`, 0.8, way);
    }
  };
  /** What stands at the other end of it: parts too far off for doors, in groups with nothing between them. */
  const skyline = (g: Pen, x: number, w: number, y: number, high: number, seed: number) => {
    const q = seeded(seed);
    const k = light ? 0.3 : 0.34;
    for (let i = 0; i < 3; i++) {
      let u = x + w * (0.2 + i * 0.24 + q() * 0.08);
      const n = 2 + Math.floor(q() * 3);
      for (let j = 0; j < n; j++) {
        const round = q() < 0.45;
        const [wide, tall] = round ? [5 + q() * 4, high * (0.4 + q() * 0.6)] : [10 + q() * 16, high * (0.16 + q() * 0.18)];
        const colour = [ink.blue, ink.plum, ink.slate][Math.floor(q() * 3)];
        cut(g, `M${u} ${y}L${u} ${y - tall}Q${u + wide / 2} ${y - tall - (round ? 2 : 0)} ${u + wide} ${y - tall}L${u + wide} ${y}Z`, far(colour, k, 0.72), k, 0.35);
        for (let v = y - tall + 3; v < y - 3; v += 4) for (let c = u + 2; c < u + wide - 2; c += 3.4) if (q() < 0.5) plate(g, c, v, 1.2, 1.6, 0, pane(k, q() < 0.6), 0);
        u += wide + 2 + q() * 4;
      }
    }
  };
  const land: WorldTools["land"] = (g, x, w, y, high) => {
    skyline(g, x, w, y - high * 0.3, high * 0.9, 5);
    board(g, x, w, y, high * 0.34);
  };
  const onward: WorldTools["onward"] = (g, x, w) => {
    if (!light) haze(g, x + w * 0.6, -14, w * 0.42, 50, 0, tone(0.5, ink.sky), 0.4);
    board(g, x, w, 0, 17);
  };

  // ── Along the board ──
  const [low, high] = [light ? 0.36 : 0.44, light ? 0.5 : 0.54];
  /** A round tower far off. */
  const can = (r: number, h: number, colour: Rgb, k: number, seed: number) => (g: Pen) => {
    const q = seeded(seed);
    cut(g, `M${-r} -12L${-r} ${-12 - h}Q0 ${-12 - h - r * 0.36} ${r} ${-12 - h}L${r} -12Z`, far(colour, k, 0.72), k, 0.4);
    plate(g, r * 0.4, -11.4 - h, r * 0.32, h - 0.8, 0, far(light ? ink.cream : ink.tin, k, 0.6), 0);
    for (let v = -8 - h; v < -17; v += 4) for (const u of [-0.62, -0.1]) if (q() < 0.8) plate(g, r * u, v, 1.3, 1.8, 0, pane(k, q() < 0.4), 0);
  };
  const slab = (w: number, h: number, colour: Rgb, k: number, seed: number) => (g: Pen) => {
    const q = seeded(seed);
    block(g, -w / 2, -12 - h, w, h, 0.6, far(colour, k, 0.76), k, 0.4);
    for (let u = 3 - w / 2; u < w / 2 - 2; u += 4) if (q() < 0.8) plate(g, u, -9.6 - h, 1.5, 1.8, 0, pane(k, q() < 0.5), 0);
  };
  /** A memory stick in its slot, a long way off. */
  const farFlats = (g: Pen) => {
    const q = seeded(23);
    slab(66, 7, ink.tin, low, 4)(g);
    block(g, -30, -42, 60, 23, 0.8, far(ink.dimm, low, 0.8), low, 0.4);
    for (let i = 0; i < 5; i++) {
      block(g, -26 + i * 11, -39, 8, 13, 0.4, far(ink.slate, low, 0.8), low, 0.3);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) plate(g, -25 + i * 11 + c * 2.3, -37.6 + r * 2.9, 1.2, 1.6, 0, pane(low, q() < 0.45), 0);
    }
  };
  const FARTHER: readonly Stand[] = [
    [-930, can(5, 17, ink.plum, low * 0.8, 1)], [-918, can(4, 11, ink.plum, low * 0.8, 2)], [-868, slab(38, 8, ink.slate, low * 0.8, 3)],
    [-712, can(5, 17, ink.plum, low, 5)], [-700, can(4, 11, ink.plum, low, 6)], [-560, farFlats], [-484, slab(30, 9, ink.slate, low, 7)],
    [-448, (g) => at(g, 0, -13, 1, () => cooler(g, light ? 0.4 : 0.54))], [-392, can(6, 24, ink.blue, low, 8)], [-378, can(4.6, 15, ink.blue, low, 9)], [-335, slab(42, 8, ink.slate, low, 10)],
    [-272, (g) => terraces(g, -14, -9, 1.5, [[3, 20], [5, 34], [3, 26]], 0.56, 4.4)],
  ];
  const mark = (words: string): ((g: Pen) => void) => (g) => label(g, words, 0, -3, 5.2, silk(0.95), "600 {} ui-sans-serif, sans-serif");
  const lampPost = (g: Pen) => ledLamp(g, 0, 0, 0.62);
  /** A memory stick up close: the house where nothing is forgotten until somebody turns it off. */
  const flats = (g: Pen) => {
    const q = seeded(31);
    plate(g, -62, -13, 124, 13, 0.8, wash(light ? ink.cream : ink.tin, light ? 0.9 : 0.42), 0.6);
    for (const side of [-1, 1]) at(g, side * 62, 0, side, () => form(g, "M-1 0L-1-26C-1-30 2-32 5-32L5-28C3-28 3-27 3-25L5-22L5 0Z", wash(light ? ink.cream : ink.tin, light ? 0.8 : 0.5), 0.5));
    form(g, "M-58-13L-58-34A2.6 2.6 0 0 0-58-39L-58-60L58-60L58-39A2.6 2.6 0 0 0 58-34L58-13L8-13L8-15.4A2.2 2.2 0 0 0 3.6-15.4L3.6-13Z", wash(ink.dimm, light ? 0.8 : 0.72), 0.65);
    for (let i = 0; i < 4; i++) {
      const x = -53 + i * 27.4;
      plate(g, x, -56, 23.6, 32, 0.8, wash(ink.slate, light ? 0.86 : 0.6), 0.55);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
        const [a, b] = [x + 3.4 + c * 6.2, -52.4 + r * 7.2];
        plate(g, a, b, 4, 4.6, 0.3, pane(1, q() < 0.5), 0.35);
        if (q() < 0.3) plate(g, a - 0.6, b + 3.8, 5.2, 1.5, 0.3, wash([ink.red, ink.gold, ink.mask][Math.floor(q() * 3)], 0.9), 0);
      }
    }
    for (let x = -55; x < 56; x += 4) if (x < 0 || x > 9) plate(g, x, -21.6, 2.7, 9, 0.5, light ? "#dba94a" : tone(0.72, [232, 184, 92]), 0);
    for (const x of [-40, 30]) (plate(g, x, -9.4, 6.6, 9.4, 0.4, pane(1), 0.5), draw(g, `M${x + 3.3}-9.4l0 9.4`, 0.4));
    plate(g, -18, -9.6, 38, 7.4, 0.8, white, 0.5);
    label(g, "remember me", 1, -5.9, 4.6, light ? "#4a5160" : dark);
  };
  /** The stop of the 64, with a roof of glass. */
  const busStop = (g: Pen) => {
    plate(g, 2, -45, 62, 41, 0.6, light ? "rgba(236,246,250,.55)" : "rgba(120,150,190,.16)", 0.55);
    draw(g, "M22.6-45L22.6-4M43.4-45L43.4-4", 0.45);
    draw(g, "M7-22L15-34M27-20L38-37", 0.6, light ? "rgba(255,255,255,.95)" : "rgba(220,230,250,.2)");
    plate(g, 47, -37, 12, 15, 0.6, white, 0.45);
    draw(g, "M49-33.4l8 0M49-30.6l6 0M49-27.8l8 0M49-25l5 0", 0.45);
    for (const u of [1, 62]) plate(g, u, -46, 2.6, 46, 0.3, wash(ink.tin, 0.95), 0.5);
    plate(g, -4, -50, 74, 4.6, 1, wash(ink.dimm, 0.82), 0.65);
    if (!light) (plate(g, 14, -45.4, 38, 1.4, 0.6, "#fff0cc", 0), haze(g, 33, -30, 38, 24, 0, tone(1, ink.lamp), 0.24));
    bench(g, 9, 0, 34, "472");
    waiting(g, 33, 1.6, 0.98);
    plate(g, -24.2, -56, 2.4, 56, 0.4, wash(ink.tin, 0.95), 0.5);
    plate(g, -39, -63, 32, 13.4, 2, wash(ink.dimm, 0.95), 0.65);
    label(g, "BUS 64", -23, -56.3, 7.2, white, "700 {} ui-monospace, monospace");
  };
  /** Somebody who stands and looks up, one hand at the chin. 20 tall. */
  const wondering = (g: Pen) => {
    form(g, "M-2.8-9L-.2-9L-.8-1L-3-1Z", wash(ink.slate, 0.9), 0.4);
    form(g, "M-.4-9L2.6-9L2.8-1L.8-1Z", wash(ink.slate, 0.74), 0.4);
    form(g, "M-3.2-1.2L-.7-1.2L.4 0L-3.2 0ZM.7-1.2L3-1.2L4.4 0L.7 0Z", dark, 0.3);
    form(g, "M-3.2-8.4C-3.8-12-2.8-15 0-15.4C2.8-15 3.6-12 3-8.4Z", wash(ink.gold, 0.86), 0.45);
    draw(g, "M1.4-13L4.2-10.6L2.4-14.6", 2.4, pens.line);
    draw(g, "M1.4-13L4.2-10.6L2.4-14.6", 1.7, wash(ink.gold, 0.96));
    at(g, 0.4, -17.6, 1, () => head(g, 0, 0, light ? "#40414e" : "#6d7088"), -0.26);
    disc(g, 2.4, -15.2, 0.9, skin, 0.3);
  };
  const sweeping = (g: Pen) => (cart(g, -16, 0, 1), sweeper(g, 14, 0, 1.02), fluff(g, 33, 0, 1));

  // ── A place for a part that was never fitted ──
  const lost: WorldTools["lost"] = {
    deep: { phone: 40, wide: 78 },
    headroom: { phone: 52, empty: 88, lost: 118 },
    draw: (g, { w, h, ground: top, phone, besideNumber }, s) => {
      const from = phone ? 0 : w * 0.1;
      const y = (top + h) / 2 - (phone ? 4 : 8);
      const comes = (colour: Rgb, alpha: number) => {
        const G = g.createLinearGradient(from, 0, from + w * 0.26, 0);
        G.addColorStop(0, `rgba(${colour},0)`);
        G.addColorStop(1, `rgba(${colour},${alpha})`);
        return G;
      };
      skyline(g, from + w * 0.1, w * 0.95, y - 7 * s, 40 * s, 9);
      for (let i = 0; i < 6; i++) {
        g.fillStyle = comes(green, 0.24 + i * 0.13);
        g.fillRect(from, y - 9 * s + i * 1.6 * s, w, i === 5 ? h - y + 9 * s : 1.7 * s);
      }
      const mid = phone ? w - 84 : Math.min(w - 260, besideNumber + 30);
      const [wide, near, back] = [46 * s, y + 21 * s, y + 5 * s];
      // The tracks come from the left, and here they stop, one at each empty pad.
      for (let i = 0; i < 4; i++) {
        const pad = mid - wide + 8 * s + i * ((wide * 2 - 16 * s) / 3);
        for (const [level, foot] of [[back, 0], [near, 1]]) {
          const lane = foot ? near + (6 + i * 3.6) * s : back - (2 + (3 - i) * 1.5) * s;
          const turn = pad - Math.abs(lane - level) - 6 * s;
          const d = `M${from} ${lane}L${turn} ${lane}L${pad} ${level}`;
          draw(g, d, 1.9 * s, comes(light ? [176, 116, 76] : [96, 66, 48], 0.8));
          draw(g, d, 1.1 * s, comes(ink.copper, light ? 0.95 : 0.85));
        }
        for (const level of [back, near]) form(g, `M${pad - 4 * s} ${level - 2.2 * s}L${pad + 3.4 * s} ${level - 2.2 * s}L${pad + 4 * s} ${level + 2.6 * s}L${pad - 3.6 * s} ${level + 2.6 * s}Z`, wash(ink.tin, 0.82), 0.5);
      }
      // The outline of what should be here is printed on the board, with its name.
      const print = silk(0.95);
      draw(g, `M${mid - wide + 2 * s} ${back + 4.4 * s}L${mid + wide - 3 * s} ${back + 4.4 * s}L${mid + wide} ${near - 4.4 * s}L${mid - wide} ${near - 4.4 * s}Z`, 1.2 * s, print);
      at(g, mid, (back + near) / 2, s, () => label(g, "U404", 0, 0, 7.4, print, "700 {} ui-sans-serif, sans-serif"));
      at(g, mid + 30 * s, back - 1 * s, s, () => {
        draw(g, "M0 0L0-20", 1.5, wash(ink.tin, 1));
        if (!light) haze(g, 0, -26, 44, 24, 0, tone(1, ink.lamp), 0.24);
        plate(g, -21, -34, 42, 15, 1.4, light ? "#fffaf0" : tone(0.86, ink.lamp), 0.6);
        label(g, "not fitted", 0, -26.4, 6, light ? "#4a5160" : "#2a2420", "700 {} ui-monospace, monospace");
      });
      at(g, mid - (phone ? 16 : 14) * s, back + 1.4 * s, s, () => wondering(g));
      if (phone) return;
      ledLamp(g, mid + 82 * s, back + 6 * s, 0.66 * s);
      at(g, mid + 132 * s, back - 2 * s, s * 0.86, () => groundHouse(g));
      at(g, mid - 96 * s, back - 4 * s, s, () => tower(g, 0, 0, 13, 48, ink.plum, 0.7, 8, "", 3));
    },
  };

  // ── The assistant ──
  const welcome = (g: Pen) => {
    board(g, -WELCOME / 2, WELCOME, 0, 8);
    at(g, -74, -1, 0.62, () => groundHouse(g));
    ledLamp(g, -40, -1, 0.42);
    at(g, 58, -1, 0.7, () => kiosk(g));
    tower(g, 90, -1.6, 8, 32, ink.blue, 0.86, 6, "", 12);
  };
  /** A chip that thinks: its legs light up one after the other. */
  const working = (g: Pen, t: number) => {
    const legs = 12;
    for (let i = 0; i < legs; i++) {
      const since = (((t / ROUND) * legs - i) % legs + legs) % legs;
      const on = Math.max(0, 1 - since / 5);
      const [side, place] = [Math.floor(i / 3), (i % 3) - 1];
      at(g, 0, 0, 1, () => {
        plate(g, place * 4.8 - 1.1, -12.6, 2.2, 4.4, 0.5, wash(ink.tin, 0.9), 0.35);
        if (on) plate(g, place * 4.8 - 1.1, -12.6, 2.2, 4.4, 0.5, `rgba(${light ? ink.orange : ink.lamp},${on})`, 0);
      }, (side / 4) * TAU);
    }
    plate(g, -8.6, -8.6, 17.2, 17.2, 2, wash(ink.slate, light ? 0.24 : 0.36), 0.6);
    disc(g, -6, -6, 0.9, tone(0.5, ink.line), 0);
    assistantStar(g, look);
  };

  // ── The focus timer: a ring of golden contacts, dull once their minute is over ──
  const timer: WorldTools["timer"] = (g, R, share, small) => {
    const n = small ? 16 : 48;
    const [inner, outer] = small ? [R - 1.4, R + 1.8] : [R - 0.6, R + 6.4];
    if (!small) {
      g.strokeStyle = wash(ink.dimm, light ? 0.5 : 0.56);
      g.lineWidth = 8.6;
      g.beginPath();
      g.arc(0, 0, R + 3, 0, TAU);
      g.stroke();
    }
    for (let i = 0; i < n; i++) {
      const left = (i + 0.5) / n > share;
      const wide = small ? 1.5 : 3;
      at(g, 0, 0, 1, () => {
        plate(g, -wide / 2, -outer, wide, outer - inner, 0.8, left ? (light ? "#d9a441" : "#d8a955") : tone(light ? 0.3 : 0.34, ink.slate), 0);
        if (left && !small) plate(g, -0.7, -outer + 0.9, 0.9, outer - inner - 2, 0.4, light ? "#f4dc9c" : "#f6dc9c", 0);
      }, ((i + 0.5) / n) * TAU);
    }
    if (small || share <= 0 || share >= 1) return;
    at(g, 0, 0, 1, () => lamp(g, 0, -R - 3, 1.9, light ? ink.orange : ink.lamp, 1, 12), share * TAU);
  };

  // ── Along the top of the page: the track is laid as one reads ──
  const strip: WorldTools["strip"] = (g, w, p) => {
    const tip = w * p;
    const laid = Math.max(0, tip - 10);
    draw(g, `M0 .6L${laid} .6`, 2.4, tone(light ? 0.9 : 0.3, light ? [176, 116, 76] : ink.copper));
    draw(g, `M0 .6L${laid} .6`, 1.6, wash(ink.copper, 0.8));
    places(7, w, 34, (x, q, i) => {
      const up = passed(x, tip - 26, 30);
      if (!up || x > w - 60) return;
      at(g, x, 0.4, up, () => {
        if (i % 7 === 3) return ledLamp(g, 0, 0, 0.18);
        if (i % 5 === 1) return at(g, 0, 0, 0.3, () => groundHouse(g));
        if (i % 5 === 3) return at(g, 0, 0, 0.42, () => bench(g, -13, 0, 26, "220"));
        if (i % 4 === 2) return tower(g, 0, 0, 2.4 + q(), 6 + q() * 5, [ink.blue, ink.plum][i % 2], 0.9, 4, "", i + 1);
        via(g, 0, 0.2, 2);
      });
    });
    at(g, w - 13, 0.4, smooth((p - 0.96) / 0.04), () => ledLamp(g, 0, 0, 0.19));
    bus(g, traveller(w, p, 30) - 10, 0.4, 0.38);
  };

  // ── What reading earns ──
  /** One joint for each part of a series: soldered once it has been read, and the iron is at the next one. */
  const parts: WorldTools["parts"] = (g, x, foot, rows, phone) => {
    const last = rows.findLastIndex(({ read }) => read);
    const reached = last < 0 ? 0 : rows[last].y;
    const wide = phone ? 2 : 2.8;
    draw(g, `M${x}-6L${x} ${foot}`, wide + 0.8, tone(light ? 0.4 : 0.46, ink.mask));
    draw(g, `M${x}-6L${x} ${foot}`, wide, tone(light ? 0.26 : 0.32, ink.mask));
    if (reached) track(g, `M${x}-6L${x} ${reached}`, wide * 0.8);
    const R = phone ? 3.4 : 4.6;
    for (const { y, read } of rows) {
      disc(g, x, y, R + 1.2, ground, 0);
      disc(g, x, y, R, wash(ink.copper, read ? 0.7 : 0.5), 0.5);
      if (!read) disc(g, x, y, R * 0.44, light ? tone(0.6, ink.line) : dark, 0);
      else {
        disc(g, x, y, R * 0.78, wash(ink.tin, 0.95), 0.4);
        disc(g, x - R * 0.24, y - R * 0.26, R * 0.24, "rgba(255,255,255,.9)", 0);
      }
    }
    const next = rows[last + 1];
    if (last < 0 || !next) return;
    at(g, x - R * 0.7, next.y - R * 0.7, phone ? 0.6 : 0.82, () => {
      if (!light) glow(g, 0, 0, 9, ink.orange, 0.6);
      draw(g, "M0 0L-3-9", 1.7, wash(ink.tin, 1));
      draw(g, "M0 0L-.8-2.5", 1.7, wash(ink.orange, 1));
      draw(g, "M-3-9L-5.8-17.6", 5, pens.line);
      draw(g, "M-3-9L-5.8-17.6", 3.9, wash(ink.red, 0.86));
    });
  };
  /** Switched on, and every part of it answers: legs all round, and the note from the test bench. */
  const medal: WorldTools["medal"] = (g, R, p) => {
    const legs = 16;
    for (let i = 0; i < legs; i++) {
      const up = smooth((p * 1.6 - i / legs) / 0.2);
      if (up) at(g, 0, 0, 1, () => plate(g, -1.3, -R - 1 - 4.6 * up, 2.6, 4.8 * up, 0.6, light ? "#d9a441" : "#e0b05c", 0.4), (i / legs) * TAU);
    }
    g.strokeStyle = wash(ink.dimm, 0.9);
    g.lineWidth = 1.8;
    g.beginPath();
    g.arc(0, 0, R + 1, 0, TAU);
    g.stroke();
    const tag = smooth((p - 0.7) / 0.25);
    if (tag) at(g, 1, R + 11, tag, () => {
      plate(g, -16, -5.2, 32, 10.4, 1.6, white, 0.5);
      lamp(g, -11, 0, 2, ink.mask, 1, 9);
      label(g, "POST ok", 3.2, 0, 4.4, light ? pens.line : dark);
    }, -0.06);
  };

  return {
    land,
    onward,
    shelf: {
      // The town clock is a quartz crystal, and its keeper is up the ladder.
      stands: [
        [-80, can(9, 48, ink.plum, high, 11)], [-60, can(6.4, 31, ink.blue, high, 12)], [-38, slab(26, 10, ink.slate, high, 13)], [64, slab(40, 11, ink.slate, high, 14)], [118, can(8, 40, ink.blue, high, 15)], [134, can(5.4, 25, ink.blue, high, 16)],
        [-158, (g) => at(g, 0, -5, 1, () => groundHouse(g)), 0.86], [-106, lampPost], [0, (g) => clock(g, 0, -3)], [41, mark("Y1")], [88, (g) => at(g, 0, -4, 1, () => kiosk(g)), 0.86], [122, mark("C12")],
      ],
      farther: FARTHER,
      few: [[-20, (g) => clock(g, 0, 0), 0.66], [22, lampPost, 0.8]],
      moves: (g, _put, t, from) => {
        // Now and then the 64 goes along the far side of the board.
        const u = ((t / RIDE) % 1) * 1.5;
        if (isCorner(from) || from > -300 || u > 1) return;
        const [start, end] = [from + THIN + 20, -204];
        g.globalAlpha = Math.min(1, u * 14, (1 - u) * 14);
        bus(g, start + (end - start) * u, -4.4, 0.42, 0.86);
        g.globalAlpha = 1;
      },
    },
    library: {
      stands: [[-120, can(9, 40, ink.plum, high, 11)], [-104, can(6, 26, ink.blue, high, 12)], [-20, flats, 1.18], [84, lampPost, 1.1], [116, (g) => (bench(g, -17, 0, 34, "8k2"), waiting(g, 2, 1.6, 0.98)), 0.98]],
      farther: FARTHER,
    },
    calendar: {
      stands: [[-150, can(9, 44, ink.blue, high, 15)], [-134, can(6, 28, ink.plum, high, 16)], [-70, sweeping, 0.94], [28, busStop, 0.96], [128, lampPost, 1]],
      farther: FARTHER,
    },
    facts: [
      (g) => (lampPost(g), at(g, 16, 0, 0.9, () => (bench(g, -11, 0, 26, "472"), waiting(g, 3, 1.6, 0.98)))),
      (g) => at(g, 0, 0, 0.9, () => kiosk(g)),
      (g) => at(g, 0, 0, 0.52, () => clock(g, 0, 0)),
    ],
    perch: (g) => {
      ledLamp(g, -8, 0.4, 0.66);
      at(g, -50, 0.4, 1.14, () => sweeping(g));
      lowChip(g, -108, 0.4, 44, 20, 4, 1, "U1");
    },
    panel: (g, { w, r }) => {
      // Tracks along the edge, and what is soldered to them.
      track(g, `M${r + 4} .2L${r + 60} .2`, 1.7);
      track(g, `M${r + 12}-3.4L${r + 42}-3.4L${r + 45.6} .2`, 1.2);
      for (const [x, y, size] of [[r + 3, 0.2, 2.3], [r + 11, -3.4, 1.7], [r + 61, 0.2, 2.3]]) via(g, x, y, size);
      at(g, w - r - 50, 0.4, 0.62, () => bench(g, -13, 0, 26, "10k"));
      ledLamp(g, w - r - 26, 0.4, 0.2);
      at(g, w - r - 12, 0.4, 0.44, () => bench(g, -13, 0, 26, "0"));
    },
    key: (g, w, index) => (index % 2 ? at(g, w - 11, 0.4, 0.46, () => bench(g, -13, 0, 26, "1k")) : (via(g, 6, 0.2, 1.8), track(g, "M8 .2L17 .2", 1))),
    lost,
    welcome,
    working,
    timer,
    strip,
    parts,
    medal,
  };
}
