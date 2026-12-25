import { adrift } from "../../adrift";
import type { OnPage } from "../../world";
import { TAU, glow, type Pen, type Rgb } from "../../look";
import type { Town } from "../town";

/** What stands on the cards of the pages that have no title of their own: the street under Home's balcony, the quiet roofs an article is read on, and the machines that keep every other corner going. */
export function megaStreets(town: Town): { home: OnPage; post: OnPage; other: OnPage } {
  const { light, ink, pick, c, box, shine, people, pens, traffic } = town;
  const { form, draw, disc, plate, at, lamp } = pens;
  const { somebody } = people;
  const steel = c(ink.steel, 0.94, 0.56);
  const dark = c(ink.line, 0.9, 0.18);
  const white = c(ink.cloth, 0.97, 0.76);

  // ── Home: the street ──
  const umbrella = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // It has begun to rain down there, and the handle of an umbrella is a lamp.
    somebody(g, -2, 0, 31, { coat: ink.sign, legs: ink.line, hat: "hood" }, { near: 1.15, step: 0.55 });
    if (!light) glow(g, 4, -30, 26, ink.cyan, 0.34 + on * 0.2);
    draw(g, "M6.4-21L4.6-40", 1.7, light ? c(ink.cyan, 0.9) : shine(ink.cyan, 1));
    form(g, "M-15-31C-13-41 -2-44 4.4-43C13-42 20-37 21-29C17-31 13-31 10-29C7-32 1-32.4-2-30C-6-33-11-33-15-31Z", light ? "rgba(140,206,222,.5)" : shine(ink.cyan, 0.26), 0.7);
    draw(g, "M4.4-43C0-40-2-35-2-30M4.4-43C9-40 10-34 10-29", 0.5);
    if (on < 0.02) return;
    for (let i = 0; i < 11; i++) {
      const [dx, u] = [-23 + ((i * 17) % 47), (since * 1.7 + i * 0.37) % 1];
      const top = dx > -15 && dx < 21 ? -44 : -42;
      const from = top + u * (dx > -15 && dx < 21 ? 6 : 41);
      draw(g, `M${dx} ${from.toFixed(1)}l-.8 3.4`, 0.8, shine(light ? ink.steel : ink.cyan, 0.75 * on));
    }
  });
  const bike = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // It stands on the ground until somebody comes near.
    const up = on * 5 + Math.sin(since * 3) * on * 0.5;
    if (on > 0.02) for (const dx of [-15, 15]) (glow(g, dx, -1, 13, ink.cyan, (light ? 0.5 : 0.7) * on), disc(g, dx, -0.4, 7 * on, shine(ink.cyan, 0.4 * on), 0, 1));
    at(g, 0, -up, 1, () => {
      for (const dx of [-15, 15]) (plate(g, dx - 7.4, -6.6, 14.8, 5, 2.4, dark, 0.5), box(g, dx - 5, -2.4, 10, 1.4, light ? c(ink.cyan, 0.9) : shine(ink.cyan, 0.95)));
      form(g, "M-21-7C-22-14-14-18-6-16L3-17C8-22 14-22 17-19L23-8L10-6L-8-6Z", c(ink.red, 0.9, 0.72), 0.7);
      form(g, "M-19-15.4C-13-20-7-19-1-16L-4-13.6L-18-13Z", dark, 0.5);
      form(g, "M9-20.6C13-25 18-22 20-16L15-17Z", light ? "rgba(160,214,226,.8)" : shine(ink.cyan, 0.4), 0.5);
      draw(g, "M12-19L6-23.6L3-22.4", 1.4, steel);
      plate(g, -4, -13, 11, 4.6, 1.2, c(ink.cloth, 0.95, 0.6), 0.45);
      lamp(g, 22, -11, 1.7, [255, 244, 210], 1, 10 + on * 10);
      box(g, -22, -12.6, 2.4, 2, `rgb(${ink.red})`);
      // Its helmet is on the seat.
      disc(g, -11.6, -19.6, 4.2, c(ink.sign, 0.94, 0.8), 0.55, 4);
      form(g, "M-11-22C-8-22-7-20-7.6-18L-12-18.4Z", dark, 0.35);
    });
  });
  const crossing = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    draw(g, "M12 0L12-24M8 0L16 0", 2, steel);
    plate(g, 5, -43, 14, 20, 2, dark, 0.7);
    const isGo = on > 0.4;
    for (const [y, tint, isOn] of [[-38, ink.red, !isGo], [-28, ink.green, isGo]] as const) at(g, 12, y, 1, () => {
      if (isOn && !light) glow(g, 0, 0, 14, tint, 0.5);
      const paint = shine(tint, isOn ? 1 : 0.2);
      disc(g, 0, -2.6, 1.3, paint, 0);
      const step = isOn && isGo ? Math.sin(since * 12) * 1.6 : 0;
      draw(g, y < -30 ? "M0-1L0 1.4L-.8 4M0 1.4L.8 4M-1.8-.4L1.8-.4" : `M0-1L0 1.2L${(-1.6 - step * 0.4).toFixed(1)} 4M0 1.2L${(1.6 + step * 0.4).toFixed(1)} 4M-2 .8L0-.6L2 .8`, 1.2, paint);
    });
    somebody(g, -11 + on * 4, 0, 31, { coat: ink.violet, legs: ink.steel, hat: "visor" }, { near: 0.2 + on * 0.5, far: 0.2, step: on ? 0.2 + 0.5 * Math.abs(Math.sin(since * 5)) : 0.1 });
    plate(g, -21 + on * 4, -14, 8, 10, 1, c(ink.rust, 0.86, 0.66), 0.5);
    draw(g, `M${-20 + on * 4}-14L${-13 + on * 4}-19`, 0.6);
  });
  const streetEdge: ((g: Pen) => void)[] = [
    (g) => {
      // A puddle with a sign in it.
      disc(g, 0, -0.5, 23, light ? c(ink.steel, 0.3) : c(ink.steel, 0.3, 0.3), 0, 1.7);
      for (const [x, w, tint] of [[-12, 7, ink.red], [-2, 10, ink.cyan], [11, 5, ink.sign]] as const) box(g, x, -1.1, w, 1, shine(tint, 0.75));
    },
    (g) => {
      // Bumps that say where the road begins, clear of the wheels of what is parked beside them.
      for (let x = -13.5; x < 14; x += 5.4) disc(g, x, -0.8, 1.7, c(ink.sign, 0.94, 0.76), 0.3, 1.1);
      draw(g, "M-16.5-.2L16.5-.2", 0.8, c(ink.sign, 0.8, 0.6));
    },
    (g) => {
      // A lid in the road, warm from what runs below.
      plate(g, -13, -2, 26, 2.2, 1, steel, 0.5);
      for (let x = -10; x < 11; x += 3) box(g, x, -1.4, 1.6, 0.8, dark);
      for (const [x, h] of [[-5, 5], [2, 7], [7, 4]]) draw(g, `M${x}-2.4q1.6-${h / 3} 0-${h / 1.6}`, 1.1, light ? "rgba(140,150,170,.4)" : "rgba(214,222,240,.3)");
    },
  ];
  const post = (g: Pen, tint: Rgb) => {
    plate(g, -2.6, -13, 5.2, 13, 1.6, steel, 0.5);
    box(g, -2.6, -11, 5.2, 2, light ? c(tint, 0.95) : shine(tint, 1));
    if (!light) glow(g, 0, -10, 12, tint, 0.5);
  };
  const pigeon = (g: Pen, x: number, y: number, s: number, peck = 0) => at(g, x, y, s, () => {
    draw(g, "M-.6 0L-.4-2M1.2 0L1-2", 0.6, c(ink.red, 0.8, 0.6));
    form(g, "M-8-3.4C-5-7.4 0-8 3-6.6C5-5 3-2 0-1.6C-3-1.4-6-2.2-8-3.4Z", c(ink.steel, 0.6, 0.56), 0.45);
    form(g, "M-7-3.8C-4-6.6-1-6.6 1-5.4C-.6-3.4-4-3-7-3.8Z", c(ink.steel, 0.86, 0.4), 0.35);
    at(g, 2.4, -6, 1, () => {
      form(g, "M-1.4 1.4L-.6-2.6L1.6-2.4L1.4 1.2Z", c(ink.green, 0.66, 0.5), 0.35);
      disc(g, 0.8, -3, 1.7, c(ink.steel, 0.7, 0.6), 0.4);
      form(g, "M2.2-3.4L4.2-2.6L2.2-2.2Z", dark, 0);
      disc(g, 1.2, -3.2, 0.36, `rgb(${ink.red})`, 0);
    }, peck);
  });

  // ── An article: a roof high over the noise ──
  const reader = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    if (!light) glow(g, 0, -20, 30, ink.lamp, 0.26);
    draw(g, "M-17 0L4-14M13 0L-10-14M4-14L20-9", 1.6, c(ink.rust, 0.88, 0.66));
    form(g, "M-17-23C-13-12-7-9 3-9.4L20-10.6L20-8.6L3-7C-9-6-16-10-19-22Z", c(ink.cyan, 0.8, 0.6), 0.5);
    const legs = c(ink.steel, 0.86, 0.5);
    draw(g, "M-3-11.6L8-15L18-11.6", 5);
    draw(g, "M-3-11.6L8-15L18-11.6", 3.9, legs);
    draw(g, "M18.6-12L20-15", 2.8, white);
    form(g, "M-14-22C-10-27-6-25-4-20L0-11C-4-8-9-9-12-13C-14-16-15-19-14-22Z", c(ink.sign, 0.94, 0.8), 0.6);
    disc(g, -11.4, -28.6, 4.2, c(ink.skin, 0.9, 0.8), 0.5);
    form(g, "M-15.4-27C-17-32-12-35-8.4-32.8C-6.6-31.6-8-30.6-10-30.6C-12-30-13-26-15.4-27Z", c([54, 40, 38], 0.95, 0.7), 0.4);
    draw(g, "M-9-20L-2-18.6L2-22", 3.2);
    draw(g, "M-9-20L-2-18.6L2-22", 2.2, c(ink.sign, 0.94, 0.74));
    // The book, and a page that turns.
    form(g, "M0-22L5-29L8-27L3.4-20Z", c(ink.red, 0.9, 0.74), 0.5);
    form(g, "M.6-22.6L5-28.6L2-31L-2.6-24.4Z", c([255, 253, 246], 0.98, 0.88), 0.45);
    if (on > 0.02) {
      const u = (since * 0.8) % 1;
      form(g, `M3.4-20.6L8-27L${(8 - u * 6).toFixed(1)} ${(-31 - Math.sin(u * Math.PI) * 3).toFixed(1)}L${(3.4 - u * 6).toFixed(1)} ${(-24.6 - Math.sin(u * Math.PI) * 3).toFixed(1)}Z`, c([255, 253, 246], 0.98, 0.92), 0.4);
    }
    form(g, "M-24 0L-24-7L-18-7L-18 0Z", c(ink.rust, 0.84, 0.6), 0.45);
    form(g, "M-23-7L-22.6-11L-19-11L-18.6-7Z", white, 0.4);
  });
  const tank = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    draw(g, "M-12 0L-10-15M12 0L10-15M-11-3L10-14M11-3L-10-14", 1.3, c(ink.line, 0.8, 0.5));
    form(g, "M-14-15L14-15L14-34L-14-34Z", c(ink.rust, 0.84, 0.58), 0.65);
    for (let u = -10; u < 13; u += 4) draw(g, `M${u}-15L${u}-34`, 0.4);
    for (const y of [-19, -29]) draw(g, `M-14 ${y}L14 ${y}`, 1, steel);
    form(g, "M-16-34L0-42L16-34Z", c(ink.steel, 0.86, 0.5), 0.6);
    draw(g, "M17 0L17-34M21 0L21-34M17-5L21-5M17-11L21-11M17-17L21-17M17-23L21-23M17-29L21-29", 0.7);
    pigeon(g, -18, 0, 1, on * Math.max(0, Math.sin(since * 8)) * 0.9);
    if (on > 0.02) for (const i of [0, 1]) {
      const u = (since * 0.9 + i * 0.5) % 1;
      form(g, `M-6 ${(-15 + u * 15).toFixed(1)}q-1.4 2.4 0 2.8q1.4-.4 0-2.8Z`, shine(ink.cyan, on), 0);
    }
  });
  const kite = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // Where the streets have no room for one, the roofs have.
    somebody(g, -14, 0, 23, { coat: ink.red, legs: ink.steel, hat: "cap" }, { near: 1.5, far: 1.2, lean: -0.02 });
    const sway = Math.sin(since * 2.4) * on;
    const [kx, ky] = [14 + sway * 3, -31 - on * 2];
    draw(g, `M-7.4-19Q4-18 ${(kx - 0.6).toFixed(1)} ${(ky + 1).toFixed(1)}`, 0.5);
    at(g, kx, ky, 1, () => {
      form(g, "M0-9L6.6-1L0 8L-6.6-1Z", c(ink.sign, 0.94, 0.8), 0.55);
      form(g, "M0-9L6.6-1L0-1ZM0 8L-6.6-1L0-1Z", c(ink.cyan, 0.9, 0.74), 0.4);
      draw(g, `M0 8Q${(3 + sway * 2).toFixed(1)} 11 0 14Q${(-3 - sway * 2).toFixed(1)} 17 0 20`, 0.6);
      for (const y of [11, 15, 19]) form(g, `M-2.4 ${y - 1.2}L2.4 ${y + 1.2}L2.4 ${y - 1.2}L-2.4 ${y + 1.2}Z`, c(ink.red, 0.9, 0.76), 0.3);
    }, 0.5 + sway * 0.16);
  });
  const seed = adrift(town.look).dandelionSeed(11);
  const page: OnPage["drifts"] = (i, size) => ({
    half: 11,
    sway: 10,
    draw: (g, turn) => at(g, 0, 0, 0.86 + size * 0.26, () => {
      const bend = Math.sin(turn * TAU * 9 + i) * 1.4;
      form(g, `M-6-8.4Q0 ${(-8.4 - bend).toFixed(1)} 3-8.4L6-5.4L6 8Q0 ${(8 - bend).toFixed(1)}-6 8Z`, c([255, 253, 246], 0.98, 0.86), 0.5);
      form(g, "M3-8.4L3-5.4L6-5.4Z", c(ink.steel, 0.3, 0.5), 0.35);
      for (const [y, w] of [[-5, 6], [-2.6, 9], [-0.2, 8.4], [2.2, 9], [4.6, 5]]) box(g, -4.4, y, w, 0.9, shine(pick([40, 48, 76], [30, 38, 62]), 0.6));
    }, 0.2 + Math.sin(turn * TAU * 6 + i) * 0.36),
  });
  const roofEdge: ((g: Pen) => void)[] = [
    (g) => {
      // Headphones, for later.
      draw(g, "M-13-3.4C-12-8.4 0-8.4 1-3.4", 1.3, dark);
      for (const x of [-13.4, 1.4]) plate(g, x - 2, -5, 4, 5, 1.6, c(ink.red, 0.9, 0.72), 0.45);
      draw(g, "M3.4-.8C8-.8 8-3.4 12-2.4C14-1.8 14-.8 16-.8", 0.7);
      plate(g, 16, -3.4, 8, 3.4, 0.8, steel, 0.4);
      box(g, 17.2, -2.6, 3.4, 1.5, light ? c(ink.cyan, 0.9) : shine(ink.cyan, 0.95));
    },
    (g) => {
      // A book that is closed for today, and the ribbon that remembers where.
      plate(g, -17, -5.8, 26, 5.8, 1, c(ink.red, 0.9, 0.74), 0.5);
      plate(g, -15.6, -4.6, 25, 3.4, 0.3, white, 0.35);
      for (const y of [-3.6, -2.6]) box(g, -15, y, 23.8, 0.3, shine(ink.line, 0.34));
      form(g, "M9-3.4C14-3.6 15-1.4 15.6 1.4L16.4 6.6L14.8 5.4L13.4 7L12.4 1.8C12 .2 11-1.6 9-1.8Z", c(ink.cyan, 0.9, 0.78), 0.4);
      form(g, "M20 0L20.6-5.4L25.4-5.4L26 0Z", white, 0.45);
      draw(g, "M20.4-4C17.6-4 17.6-1.4 20-1.4", 0.8);
    },
    (g) => {
      // The drafts that came before, and the pencil.
      for (const [x, r] of [[-20, 3.2], [-12.6, 2.5]]) (form(g, `M${x - r} ${-r}L${x - r * 0.5} ${-r * 1.9}L${x + r * 0.5} ${-r * 1.8}L${x + r} ${-r * 0.9}L${x + r * 0.6} 0L${x - r * 0.7} 0Z`, white, 0.45), draw(g, `M${x - r * 0.5} ${-r * 1.9}L${x} ${-r}L${x + r} ${-r * 0.9}M${x} ${-r}L${x - r * 0.7} 0`, 0.35));
      plate(g, -2, -3, 19, 2.8, 0.4, c(ink.sign, 0.95, 0.8), 0.4);
      form(g, "M17-3L22.4-1.6L17-.2Z", c(ink.sand, 0.95, 0.8), 0.4);
      form(g, "M20.6-2.1L22.4-1.6L20.6-1.1Z", dark, 0);
      box(g, -5, -3, 3, 2.8, c(ink.red, 0.9, 0.76));
    },
  ];

  // ── Everywhere else: what keeps a city going ──
  const sweeper = (g: Pen, x: number, on: number, since: number) => at(g, x - 5 + on * Math.sin(since * 1.4) * 5, 0, 1, () => {
    plate(g, -13, -26, 24, 20, 6, white, 0.7);
    box(g, -13, -15, 24, 3, c(ink.sign, 0.94, 0.78));
    plate(g, -4, -23.4, 14, 7, 2.6, dark, 0.45);
    for (const dx of [0.6, 5.8]) (disc(g, dx, -20, 1.4, light ? c(ink.cyan, 0.95) : shine(ink.cyan, 1), 0), light || glow(g, dx, -20, 7, ink.cyan, 0.4));
    draw(g, "M-6-26L-6-32", 1);
    lamp(g, -6, -33, 1.9, ink.sign, on > 0.02 ? 0.4 + 0.6 * Math.abs(Math.sin(since * 6)) : 1, 11);
    for (const dx of [-8, 6]) disc(g, dx, -4, 4, dark, 0.6);
    draw(g, "M11-10L17-5", 2, steel);
    // Its brush, and what it has found.
    const turn = since * 16 * on;
    for (let i = 0; i < 9; i++) draw(g, `M17-4l${(Math.cos(turn + i * 0.7) * 5.4).toFixed(1)} ${(Math.abs(Math.sin(turn + i * 0.7)) * 3.6).toFixed(1)}`, 0.9, c(ink.green, 0.86, 0.66));
    for (const [dx, tint] of [[25, ink.red], [28.6, ink.sign]] as const) box(g, dx, -1.8, 2, 1.8, c(tint, 0.9, 0.7));
  });
  const kiosk = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    // Knows the way, and says so.
    form(g, "M-9 0L-7-5L7-5L9 0Z", steel, 0.6);
    form(g, "M-10-5L-8-40C-8-42-7-43-5-43L5-43C7-43 8-42 8-40L10-5Z", c(ink.cyan, 0.6, 0.44), 0.7);
    plate(g, -6.6, -39, 13.2, 19, 1, light ? c(ink.line, 0.92) : c(ink.line, 0, 0.1), 0.5);
    if (!light) glow(g, 0, -30, 20, ink.sign, 0.34);
    const way = on > 0.3 ? Math.floor(since * 2) % 4 : 0;
    at(g, 0, -31.6, 1, () => draw(g, "M0 4.4L0-4M-3.4-.8L0-4.2L3.4-.8", 1.7, `rgb(${ink.sign})`), (way * TAU) / 4);
    for (const [y, w] of [[-25, 9], [-22.6, 6]]) box(g, -4.6, y, w, 1.1, shine([255, 255, 255], 0.8));
    for (const dx of [-4, 0, 4]) disc(g, dx, -14, 1.3, c([ink.red, ink.sign, ink.green][dx / 4 + 1], 0.92, 0.8), 0.35);
  });
  const courier = (g: Pen, x: number, on: number, since: number) => at(g, x, 0, 1, () => {
    somebody(g, -12, 0, 31, { coat: ink.green, legs: ink.line, hat: "cap", stripe: ink.sign }, { near: 1, far: 0.9, step: on ? Math.sin(since * 8) * 0.6 : 0.3, lean: 0.03 });
    draw(g, "M-1.4-20L3-3L23-3", 1.5, steel);
    for (const dx of [6, 19]) disc(g, dx, -2, 2, dark, 0.45);
    for (const [bx, by, w, h, tint] of [[4.6, -4, 18, 10, ink.rust], [6, -14, 14, 8, ink.sand], [8, -22, 9, 7, ink.red]] as const) (plate(g, bx, by - h, w, h, 0.7, c(tint, 0.88, 0.66), 0.5), box(g, bx + w * 0.42, by - h, w * 0.16, h, shine([255, 250, 236], 0.55)));
  });
  const workEdge: ((g: Pen) => void)[] = [
    (g) => {
      draw(g, "M-26-1.6L26-1.6", 2.2, c(ink.cyan, 0.76, 0.56));
      for (const x of [-16, 2, 18]) plate(g, x - 2, -3.6, 4, 4, 0.8, steel, 0.4);
    },
    (g) => {
      // A skateboard that waits for its owner.
      form(g, "M-22-6.4C-19-6.4-18-4.4-15-4.4L13-4.4C16-4.4 17-6.4 20-6.4L20.4-5.2C17.6-5 16.6-3 13.4-3L-15.4-3C-18.6-3-19.6-5-22.4-5.2Z", c(ink.red, 0.92, 0.76), 0.45);
      for (const x of [-11, 9]) (draw(g, `M${x - 1.6}-3L${x}-1.6L${x + 1.6}-3`, 0.9, steel), disc(g, x, -1.5, 1.5, c(ink.sign, 0.95, 0.82), 0.4));
    },
    (g) => {
      // A map of the city, as far as it is known, and where one is.
      const folds = [-20, -12, -4, 4, 12, 20];
      for (let i = 0; i < 5; i++) form(g, `M${folds[i]} ${i % 2 ? -3 : -.4}L${folds[i + 1]} ${i % 2 ? -.4 : -3}L${folds[i + 1] + 2} ${i % 2 ? -3 : -5.6}L${folds[i] + 2} ${i % 2 ? -5.6 : -3}Z`, c(i % 2 ? ink.sand : ink.cloth, 0.95, 0.74), 0.4);
      draw(g, "M-14-3.6L-8-2.8L0-4L8-2.8L15-4", 0.7, c(ink.red, 0.9, 0.8));
      form(g, "M9-3.4C6.4-6.4 7-9 9-9C11-9 11.6-6.4 9-3.4Z", c(ink.red, 0.94, 0.84), 0.4);
      disc(g, 9, -7, 0.8, white, 0);
    },
  ];
  const lay = (all: ((g: Pen) => void)[]): OnPage["edge"] => (g, x, i, aside) => at(g, x + aside, 0.2, 1, () => all[i % all.length](g));
  const flying: OnPage["drifts"] = (i, size) => ({
    // They come down to land, level, on what blows out of them underneath.
    half: 13,
    sway: 0,
    draw: (g) => {
      const long = 17 + size * 5;
      for (const side of [-1, 1]) for (const [y, alpha] of [[3.6, 0.8], [5.4, 0.4]]) box(g, side * long * 0.26 - 2, y, 4, 1, shine(ink.cyan, alpha));
      traffic.car(g, 0, 3, long, i % 2 ? 1 : -1, [ink.red, ink.sign, ink.cyan, ink.cloth][i % 4], 0);
    },
  });
  return {
    home: {
      things: [umbrella, bike, crossing],
      edge: lay(streetEdge),
      bar: (g, x, big, i) => at(g, x, 0.3, big ? 1 : 0.9, () => {
        if (i % 2 === 0) return post(g, ink.cyan);
        // A hydrant, for the hour when it does not rain.
        const red = c(ink.red, 0.92, 0.72);
        plate(g, -5.6, -2, 11.2, 2, 0.6, red, 0.45);
        plate(g, -3.8, -11, 7.6, 9.2, 0.6, red, 0.5);
        form(g, "M-4.6-10.8C-4-14.6 4-14.6 4.6-10.8Z", red, 0.5);
        box(g, -1, -15.4, 2, 1.8, steel);
        for (const side of [-1, 1]) plate(g, side * 5.2 - 1.6, -8.6, 3.2, 3.4, 0.6, steel, 0.4);
        disc(g, 0, -6.8, 1.9, steel, 0.45);
      }),
      drifts: flying,
    },
    post: {
      things: [reader, kite, tank],
      edge: lay(roofEdge),
      bar: (g, x, big, i) => at(g, x, 0.3, big ? 1 : 0.9, () => {
        if (i % 2) {
          // Somebody's reading glasses. They will be looked for everywhere but here.
          for (const [w, colour] of [[2.3, pens.line], [1.3, c(ink.red, 0.92, 0.8)]] as const) draw(g, "M-1.4-5.6Q0-7 1.4-5.6M-9-6.4L-9.6-8.6L-6.4-11.6M9-6.4L9.6-8.6L6.4-11.6", w, colour);
          for (const side of [-1, 1]) {
            plate(g, side * 5.2 - 4.2, -8, 8.4, 8, 3.4, pens.line, 0);
            plate(g, side * 5.2 - 3.7, -7.5, 7.4, 7, 3, c(ink.red, 0.92, 0.8), 0);
            plate(g, side * 5.2 - 2.7, -6.5, 5.4, 5, 2.2, light ? "rgb(222,238,246)" : "rgb(52,72,98)", 0);
            draw(g, `M${side * 5.2 - 1.4} -2.8L${side * 5.2 + 0.8} -5.4`, 0.8, "rgba(255,255,255,.75)");
          }
          return;
        }
        // A glass of tea.
        form(g, "M-5-10L5-10L4 0L-4 0Z", light ? "rgba(214,232,238,.9)" : shine(ink.cloth, 0.3), 0.5);
        form(g, "M-4.4-6.6L4.4-6.6L3.8-.6L-3.8-.6Z", c(ink.rust, 0.86, 0.72), 0);
        draw(g, "M-1.4-11.4q1.4-1.4 0-3M2-11.4q1.4-1.4 0-3", 0.7, light ? "rgba(120,130,150,.6)" : "rgba(220,226,240,.5)");
        draw(g, "M4.4-8C8-8 7.6-3 4-3", 0.8);
      }),
      // What the wind takes from one roof to the next: a kite, a page that came loose, and a seed.
      drifts: (i, size) => (i % 3 === 1 ? seed(i, size) : i % 3 === 2 ? page(i, size) : {
        half: 9,
        sway: 11,
        draw: (g, turn) => at(g, 0, 0, 0.8 + size * 0.3, () => {
          form(g, "M0-9L6.6-1L0 8L-6.6-1Z", c([ink.sign, ink.red, ink.cyan][(i / 3) % 3], 0.94, 0.8), 0.55);
          form(g, "M0-9L6.6-1L0-1ZM0 8L-6.6-1L0-1Z", c(ink.cloth, 0.97, 0.84), 0.4);
          const sway = Math.sin(turn * TAU * 8 + i) * 2.4;
          draw(g, `M0 8Q${(3 + sway).toFixed(1)} 11 0 14Q${(-3 - sway).toFixed(1)} 17 0 20`, 0.7);
        }, 0.24 + Math.sin(turn * TAU * 5 + i) * 0.14),
      }),
    },
    other: {
      things: [sweeper, kiosk, courier],
      edge: lay(workEdge),
      bar: (g, x, big, i) => at(g, x, 0.3, big ? 1 : 0.9, () => {
        if (i % 2) {
          // Somebody lives in this bin, and is looking.
          form(g, "M-5.6-9L5.6-9L4.8 0L-4.8 0Z", c(ink.steel, 0.86, 0.44), 0.55);
          draw(g, "M-2.4-7L-2-1.4M2.4-7L2-1.4", 0.5);
          box(g, -5, -10.6, 10, 1.8, dark);
          for (const side of [-1, 1]) disc(g, side * 1.9, -9.7, 0.8, light ? c(ink.sign, 0.98) : `rgb(${ink.sign})`, 0);
          at(g, -6, -10.6, 1, () => (plate(g, 0, -1.9, 13, 1.9, 0.7, steel, 0.5), box(g, 5, -3, 3, 1.1, steel)), -0.2);
          return;
        }
        // A parking meter with a little time left on it.
        draw(g, "M0 0L0-8", 1.6, steel);
        box(g, -3, -0.8, 6, 0.8, steel);
        form(g, "M-4.6-7.6L-4.6-12C-4.6-17 4.6-17 4.6-12L4.6-7.6Z", c(ink.cyan, 0.7, 0.5), 0.55);
        form(g, "M-3.2-11C-3.2-15 3.2-15 3.2-11Z", white, 0.35);
        draw(g, "M0-11L1.8-13", 0.7, c(ink.red, 0.95, 0.85));
        box(g, -1.4, -9.8, 2.8, 0.8, dark);
      }),
      // A paper aeroplane, off a balcony far above.
      drifts: (i, size) => ({
        half: 10,
        sway: 10,
        draw: (g, turn) => {
          const way = Math.cos(turn * TAU * 2 + i) < 0 ? -1 : 1;
          at(g, 0, 0, way * (0.9 + size * 0.24), () => {
            form(g, "M10 1.4L-8-5.4L-3.6 0Z", white, 0.45);
            form(g, "M10 1.4L-3.6 0L-4.6 4.4Z", c(ink.cloth, 0.8, 0.56), 0.45);
            form(g, "M10 1.4L-4.6 4.4L-8.4 1.2L-3.6 0Z", c(ink.cloth, 0.9, 0.66), 0.45);
          }, way * 0.16);
        },
      }),
    },
  };

}
