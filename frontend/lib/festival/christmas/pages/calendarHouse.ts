import type { MakeOwnPage } from "../../costume";
import { handOf, type Clothes, type Pose } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { FARTHEST } from "../../paint";
import { CANDLES } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** Where the walls of the street end. Before them is snow enough for light to fall on. */
const FOOT = -9;
/** The house: six windows across and four storeys, and the great door in its middle is the last of the twenty-four. */
const HOUSE = { x: 8, w: 186, eave: -90, ridge: -117 };
const PANE = { w: 15, h: 12.8, across: 29.6, down: 18.2, left: 17.6, top: -85.4 };
const DOOR = HOUSE.x + HOUSE.w / 2;
/** The one that is opened while a reader looks, and those that are open already. */
const TODAY = 14;
const NUMBERS = [7, 19, 3, 12, 22, 9, 16, 1, 21, 5, 14, 18, 11, 23, 8, 2, 17, 4, 20, 13, 6, 10, 15];
const todayAt = NUMBERS.indexOf(TODAY);
const TODAYS = { x: PANE.left + (todayAt % 6) * PANE.across, y: PANE.top + Math.floor(todayAt / 6) * PANE.down };
/** Seconds: somebody goes up the ladder, the shutters open, and before the minute is over they are closed again. */
const OPENS = 8;
const CLOSES = 53;
/** The ladder, from its foot in the snow to the sill of that window, and between which shares of it somebody goes up and down. */
const LADDER = { foot: [119, -4.4], top: [133.6, -54], low: 0.1, high: 0.44 } as const;
/** Behind the last door somebody comes by, stands still to listen, and goes on. */
const BEHIND_THE_DOOR = { comes: 43.4, stands: 45.2, goes: 47.6, gone: 49.6 };
/** The one who brings a tree home comes out between two houses, and this is the door it goes in at. */
const TREE = { from: -258, door: -29.6, wide: 6.6 };

/** Series: a house that is a calendar. One window after the other is opened, and behind each there is something else. */
export const calendarHouse: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, mist, somebody, pool, wool, fir, white, window, snowOn, snowfield, flakes, cord, gift, star, lampPost, steam } = festive(look);
  const { form, draw, disc, plate, at, label } = pens;
  const wall: Rgb = pick([232, 196, 150], [128, 92, 84]);
  const gold = c(ink.gold, 0.98, 0.94);
  /** Three who live here, and are seen on no other page: the one who keeps the house, the oldest of the street, and the one with the tree. */
  const KEEPER: Clothes = { coat: [58, 132, 140], legs: ink.bark, hat: "cap", hatInk: [206, 122, 60], scarf: ink.cream, apron: ink.cream };
  const OLDEST: Clothes = { coat: [196, 104, 128], legs: ink.line, hair: [188, 188, 198], hat: "bun", scarf: ink.blue, skirt: true };
  const WITH_THE_TREE: Clothes = { coat: [112, 116, 66], legs: ink.line, hat: "bobble", hatInk: [70, 110, 170], scarf: [206, 122, 60] };

  // ── The street it stands in ──
  type Gable = "steps" | "bell" | "point";
  const gable = (g: Pen, x: number, w: number, h: number, kind: Gable, tint: Rgb, seed: number) => {
    const [top, eave, m] = [-h, -h + w * 0.62, x + w / 2];
    const n = 4;
    const outline =
      kind === "steps"
        ? Array.from({ length: n }, (_, i) => `L${x + (i * w) / 2 / (n + 0.6)} ${eave - (i * (eave - top)) / n}L${x + (i * w) / 2 / (n + 0.6)} ${eave - ((i + 1) * (eave - top)) / n}`).join("") + Array.from({ length: n }, (_, i) => `L${x + w - ((n - 1 - i) * w) / 2 / (n + 0.6)} ${top + (i * (eave - top)) / n}L${x + w - ((n - 1 - i) * w) / 2 / (n + 0.6)} ${top + ((i + 1) * (eave - top)) / n}`).join("")
        : kind === "bell"
          ? `L${x} ${eave}C${x + w * 0.16} ${eave} ${x + w * 0.1} ${top + 3} ${m - w * 0.16} ${top + 3}Q${m} ${top - 5} ${m + w * 0.16} ${top + 3}C${x + w * 0.9} ${top + 3} ${x + w * 0.84} ${eave} ${x + w} ${eave}`
          : `L${x} ${eave}L${m} ${top}L${x + w} ${eave}`;
    form(g, `M${x} 0${outline}L${x + w} 0Z`, c(tint, 0.62, 0.4), 0.6);
    const q = seeded(seed);
    const across = Math.max(2, Math.round(w / 12));
    for (let y = eave + 4, row = 0; y < -20; y += 14, row++) for (let i = 0; i < across; i++) window(g, x + ((i + 0.5) * w) / across - 2.6, y, 5.2, 7.4, q() < 0.5 ? 0.3 + q() * 0.3 : 0.08);
    window(g, m - 2.2, top + w * 0.3, 4.4, 5, 0.5);
    plate(g, x + w * 0.2, -13, 6.6, 13, 0.8, c(seed % 2 ? ink.red : ink.pine, 0.8, 0.5), 0.5);
    // A wreath on every door of this street.
    g.strokeStyle = c(ink.pine, 0.95, 0.8);
    g.lineWidth = 1.3;
    g.beginPath();
    g.arc(x + w * 0.2 + 3.3, -8.6, 1.9, 0, TAU);
    g.stroke();
    window(g, x + w * 0.52, -12.6, w * 0.32, 8.6, 0.62);
    if (kind === "point") snowOn(g, `M${x - 1.4} ${eave + 0.6}L${m} ${top}L${x + w + 1.4} ${eave + 0.6}`, 2.6);
    else if (kind === "bell") snowOn(g, `M${m - w * 0.18} ${top + 2.6}Q${m} ${top - 5} ${m + w * 0.18} ${top + 2.6}M${x} ${eave}L${x + 2} ${eave}M${x + w - 2} ${eave}L${x + w} ${eave}`, 2.4);
    else for (let i = 0; i <= n; i++) for (const side of [-1, 1]) snowOn(g, `M${m + side * ((w / 2) * (1 - i / (n + 0.6)))} ${eave - (Math.min(n, i) * (eave - top)) / n}L${m + side * ((w / 2) * (1 - (i + 0.9) / (n + 0.6)))} ${eave - (Math.min(n, i) * (eave - top)) / n}`, 2);
  };
  const STREET: readonly (readonly [x: number, w: number, h: number, kind: Gable, tint: Rgb])[] = [
    [-36, 32, 84, "bell", ink.brick], [-72, 34, 98, "steps", ink.gold], [-104, 30, 76, "point", ink.blue], [-140, 34, 92, "bell", ink.pine], [-174, 32, 80, "steps", ink.brick], [-212, 36, 104, "point", ink.cream],
    [-292, 34, 86, "steps", ink.plum], [-328, 34, 74, "bell", ink.gold], [-362, 32, 96, "point", ink.brick], [-398, 34, 82, "bell", ink.blue], [-434, 34, 90, "steps", ink.cream], [-508, 36, 78, "point", ink.pine], [-544, 34, 94, "bell", ink.brick], [-580, 34, 82, "steps", ink.blue], [-616, 34, 88, "bell", ink.gold], [-652, 34, 76, "point", ink.plum], [-690, 36, 92, "steps", ink.brick],
  ];
  const farTown = (g: Pen, from: number) => {
    const q = seeded(8);
    for (let x = FARTHEST; x < RIGHT; ) {
      const [w, h] = [14 + q() * 14, 34 + q() * 40];
      if (x + w > from) form(g, `M${x} 0L${x} ${-h}L${x + w / 2} ${-h - w * 0.6}L${x + w} ${-h}L${x + w} 0Z`, c(ink.dusk, 0.34, 0.2), 0);
      x += w + q() * 6;
    }
    // The church, over all the roofs.
    for (const x of [-250, -474]) if (x + 20 > from) {
      box(g, x - 7, -80, 14, 80, c(ink.dusk, 0.56, 0.32));
      form(g, `M${x - 9} -79L${x} -112L${x + 9} -79Z`, c(ink.blue, 0.42, 0.26), 0);
      draw(g, `M${x} -111l0-5.4m-1.8 2l3.6 0`, 0.7, gold);
      window(g, x - 2, -74, 4, 7, 0.6);
      snowOn(g, `M${x - 9} -79L${x - 1.4}-107M${x + 5} -79L${x + 9} -79`, 1.2);
    }
  };

  // ── What is behind the windows: something else behind every one ──
  const candyCane = (g: Pen) => (draw(g, "M-1.6-.6L-1.6-7.4Q-1.4-10.4 1.2-10Q3.4-9.6 3-7", 2.2, c(ink.cloth, 1, 0.96)), draw(g, "M-2.4-2.4l1.8-1M-2.4-5l1.8-1M-2.2-8l2-.4M.4-10.6l.4 1.8M2.4-9.6l-.6 1.6", 1, c(ink.red, 0.98)));
  const BEHIND: Record<number, (g: Pen) => void> = {
    1: (g) => (draw(g, "M0-10L0-9", 0.8), form(g, "M-3.6-2.4C-3-4-3.4-8.6 0-9C3.4-8.6 3-4 3.6-2.4Z", gold, 0.45), disc(g, 0, -1.8, 0.9, gold, 0.3)),
    2: (g) => (box(g, -1.2, -6, 2.4, 6, c(ink.cloth, 1, 0.94)), light ? draw(g, "M0-6L.4-7.6", 0.6) : form(g, "M0-10.4C1.6-8 1-6.6 0-6.6C-1-6.6-1.6-8 0-10.4Z", c([255, 150, 50], 1), 0)),
    // A robin that has come in from the cold.
    3: (g) => (form(g, "M-4.6-3.4C-3.6-8 2.4-8.6 3.4-5C4-2.4 1-.8-1.4-1C-3-1.2-4-2-4.6-3.4Z", c(ink.bark, 0.8, 0.8), 0.4), form(g, "M.4-7C3.4-6.8 4-3.6 2-1.8C0-1.6-.6-5 .4-7Z", c(ink.red, 0.96), 0), disc(g, 1.8, -5.8, 0.45, "#1c1822", 0), draw(g, "M-1-1L-1 0M.6-1L.6 0", 0.4)),
    4: (g) => form(g, "M0-.8C-6-4.4-4.6-9.6-1.8-9C-.6-8.8 0-7.6 0-7C0-7.6.6-8.8 1.8-9C4.6-9.6 6-4.4 0-.8Z", c(ink.red, 0.96), 0.4),
    5: (g) => (form(g, "M0-11L-4.4-1.6L4.4-1.6Z", c(ink.pine, 0.94, 0.9), 0.4), star(g, 0, -11, 1.6, gold, 0, 0), box(g, -0.7, -1.8, 1.4, 1.8, c(ink.bark))),
    // Somebody who is all beard and hat.
    6: (g) => (form(g, "M-4 0C-4.4-5-2-6 0-6C2-6 4.4-5 4 0Z", c(ink.blue, 0.95, 0.9), 0.35), form(g, "M-2.8-5.6L0-.6L2.8-5.6Z", c(ink.cloth, 1, 0.96), 0.3), form(g, "M-3.6-5.2L.4-11.6L3.6-5.2Z", c(ink.red, 0.96), 0.35), disc(g, 0, -5, 0.9, c(ink.skin, 1), 0.25)),
    7: (g) => (disc(g, 0, -8.4, 1.9, c(ink.wood, 0.9, 0.86), 0.4), form(g, "M-1.4-6.8L1.4-6.8L4.4-5.6L4-4.4L1.8-4.6L3-.4L1-.4L0-2.6L-1-.4L-3-.4L-1.8-4.6L-4-4.4L-4.4-5.6Z", c(ink.wood, 0.9, 0.86), 0.4), disc(g, 0, -5, 0.4, white, 0), disc(g, 0, -3.6, 0.4, white, 0)),
    8: (g) => star(g, 0, -5.4, 4.4, gold, 0, 0.4),
    9: candyCane,
    10: (g) => (form(g, "M-3-10L1.2-10L1.6-4L4.4-2.2C5.6-.8 4.2.2 3-.2L-1.6-1.4C-3-2-2.6-4-3-10Z", c(ink.pine, 0.95, 0.9), 0.4), box(g, -3.4, -10.8, 5, 2.2, c(ink.cloth, 1, 0.94))),
    11: (g) => (disc(g, 0, -2.6, 2.8, white, 0.4), disc(g, 0, -7, 2, white, 0.4), box(g, -1.4, -10.6, 2.8, 2, c(ink.line, 0.9, 0.3)), draw(g, "M.4-7L2.6-6.6", 0.7, c([236, 128, 48], 1)), draw(g, "M-1.8-5L1.8-5", 0.9, c(ink.red, 0.96))),
    12: (g) => (form(g, "M-2.6-1L-2.8-6C-2.6-10 2.4-10 2.6-6L2.4-1ZM2.4-3.4C5-3.6 5.6-6.4 4-7C3-7 2.8-5.8 2.4-5Z", c(ink.blue, 0.95, 0.9), 0.4), box(g, -3.2, -2.4, 6, 2.2, c(ink.cloth, 1, 0.94))),
    13: (g) => gift(g, -4, 0, 8, 6.4, ink.plum, ink.gold),
  };
  /** The one of today: a rocking horse, and as soon as there is light it rocks. */
  const rockingHorse = (g: Pen, rocks: number) => at(g, 0, -0.4, 1, () => {
    draw(g, "M-5.6-1.6Q0 1.4 5.6-1.6", 1, c(ink.red, 0.96));
    form(g, "M-4-1.6L-3.6-5.4L1-5.8L2.4-10L5.2-8L4.2-6.8L3-4.8L3.6-1.4L2.2-1.4L1.6-3.8L-2-3.8L-2.6-1.4Z", c(ink.cream, 0.98), 0.4);
    draw(g, "M1.6-9.2Q-.2-8 .4-6M-3.8-5Q-6-4.6-5.4-2.6", 0.9, c(ink.bark, 0.9, 0.7));
    form(g, "M-2.2-5.8L.6-6L.4-4L-1.8-4Z", c(ink.red, 0.96), 0.25);
  }, rocks);

  /** The two shutters of a window: each swings to its own side, and shows less of itself on the way. */
  const shutters = (g: Pen, x: number, y: number, tint: Rgb, open: number, bright: number) => {
    const { w, h } = PANE;
    for (const side of [-1, 1]) {
      const reach = (w / 2) * Math.cos(open * Math.PI * 0.86);
      const hinge = x + (side < 0 ? 0 : w);
      const [x1, x2] = [hinge, hinge - side * reach].sort((a, b) => a - b);
      plate(g, x1, y - 0.4, Math.max(0.8, x2 - x1), h + 0.8, 0.5, c(tint, (0.92 - open * 0.1) * bright, 0.7 * bright), 0.5);
      for (let v = 2; v < h - 1; v += 2.6) box(g, x1 + 0.7, y + v, Math.max(0.2, x2 - x1 - 1.4), 0.5, shine([20, 14, 30], 0.16));
    }
  };
  const sill = (g: Pen, x: number, y: number) => snowOn(g, `M${x - 1.6} ${y + PANE.h + 1.2}L${x + PANE.w + 1.6} ${y + PANE.h + 1.2}`, 1.7);
  const tintOf = (i: number) => [ink.red, ink.pine, ink.blue, ink.plum][(i + Math.floor(i / 6)) % 4];
  const digits = "800 {} ui-serif, Georgia, serif";
  /** A window of another day: its number is on the shutters, or its lamp has burned down since and only a little of it is left. */
  const pane = (g: Pen, i: number, n: number) => {
    const [x, y] = [PANE.left + (i % 6) * PANE.across, PANE.top + Math.floor(i / 6) * PANE.down];
    const { w, h } = PANE;
    const isOpen = n < TODAY;
    if (isOpen) {
      if (!light) glow(g, x + w / 2, y + h / 2, 15, ink.lamp, 0.26);
      box(g, x, y, w, h, light ? "rgb(226,216,190)" : "rgb(204,156,100)");
      at(g, x + w / 2, y + h - 0.6, 1.02, () => BEHIND[n](g));
      box(g, x, y, w, h, light ? shine(wall, 0.24) : "rgba(44,26,40,.2)");
      // The wall is thick: the window lies in its shadow.
      box(g, x, y, w, 1.6, shine([50, 40, 90], light ? 0.2 : 0.34));
      box(g, x + w - 1.2, y, 1.2, h, shine([50, 40, 90], light ? 0.16 : 0.28));
    }
    shutters(g, x, y, tintOf(i), isOpen ? 1 : 0, light ? 0.92 : 0.8);
    if (!isOpen) label(g, String(n), x + w / 2, y + h / 2, 7.4, light ? "rgb(255,236,190)" : shine(ink.gold, 0.78), digits);
    sill(g, x, y);
  };
  /** The one of today, `open` from 0 to 1. Before that the light behind it can hardly wait: it comes through every gap. */
  const today = (g: Pen, open: number, t: number) => {
    const { x, y } = TODAYS;
    const { w, h } = PANE;
    const [mx, my] = [x + w / 2, y + h / 2];
    const waits = 1 - smooth(open * 3);
    if (!light) (glow(g, mx, my, 17, ink.lamp, (0.3 + 0.1 * Math.sin((t / 60) * TAU * 15)) * waits), glow(g, mx, my, 34, ink.lamp, 0.66 * open));
    else glow(g, mx, my, 20, ink.gold, 0.34 * open);
    if (open > 0) {
      const G = g.createRadialGradient(mx, my + 1, 1, mx, my + 1, w * 0.7);
      G.addColorStop(0, light ? "rgb(255,250,224)" : "rgb(255,244,202)");
      G.addColorStop(1, light ? "rgb(255,218,128)" : "rgb(255,196,96)");
      box(g, x, y, w, h, G);
      g.save();
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      at(g, mx, y + h - 0.6, 1.06, () => rockingHorse(g, Math.sin((t / 60) * TAU * 24) * 0.16 * smooth((t - OPENS - 1) / 2) * open));
      g.restore();
    }
    shutters(g, x, y, tintOf(todayAt), open, 1);
    if (waits > 0 && !light) {
      for (let v = 1.4; v < h; v += 2.6) box(g, x + 0.9, y + v, w - 1.8, 0.45, shine(ink.lamp, 0.42 * waits));
      box(g, mx - 0.4, y, 0.8, h, shine([255, 230, 160], 0.95 * waits));
      box(g, mx - 4.6, my - 3.4, 9.2, 6.8, c(tintOf(todayAt), 0.92, 0.7));
    }
    if (open < 0.4) label(g, String(TODAY), mx, my, 7.4, light ? shine([255, 236, 190], 1 - open * 2.4) : shine([255, 214, 120], 1 - open * 2.4), digits);
    sill(g, x, y);
  };
  /** What comes out of the window lies on the snow, with the cross of its frame in it. By day the snow is brighter than any window. */
  const lightOut = (g: Pen, open: number) => {
    if (light || open <= 0) return;
    const { x, y } = TODAYS;
    const { w, h } = PANE;
    const [left, right, back, front] = [x + 2, x + 34, FOOT + 1.2, -0.2];
    const slant = 10;
    const beam = g.createLinearGradient(0, y + h, 0, front);
    beam.addColorStop(0, shine(ink.lamp, 0.26 * open));
    beam.addColorStop(1, shine(ink.lamp, 0.06 * open));
    form(g, `M${x} ${y + h}L${x + w} ${y + h}L${right + slant} ${front}L${left + slant} ${front}Z`, beam, 0);
    const half = (back + front) / 2;
    const middle = (left + right) / 2;
    const across = (v: number, height: number) => (v + ((height - back) / (front - back)) * slant).toFixed(1);
    for (const [x1, x2] of [[left, middle - 0.9], [middle + 0.9, right]]) for (const [y1, y2] of [[back, half - 0.35], [half + 0.35, front]]) form(g, `M${across(x1, y1)} ${y1}L${across(x2, y1)} ${y1}L${across(x2, y2)} ${y2}L${across(x1, y2)} ${y2}Z`, shine([255, 222, 150], 0.86 * open), 0);
    pool(g, middle + slant * 0.6, half, 44, ink.lamp, 0.4 * open, 7);
  };
  /** Under the last door there is light all the time, and for a moment the shadow of two feet. */
  const underTheDoor = (g: Pen, t: number) => {
    const { comes, stands, goes, gone } = BEHIND_THE_DOOR;
    const way = -20 + 20 * smooth((t - comes) / (stands - comes)) + 20 * smooth((t - goes) / (gone - goes));
    const isThere = t > comes && t < gone;
    if (!light) pool(g, DOOR, FOOT + 1.6, 21, ink.lamp, 0.5, 4.4);
    box(g, DOOR - 13.4, FOOT - pick(0.5, 0.9), 26.8, pick(1.1, 1.7), light ? "rgb(246,204,116)" : "rgb(255,222,150)");
    if (!isThere) return;
    for (const foot of [0, 1]) {
      // One foot after the other: each stands while the other goes.
      const step = way / 5 + foot * 0.5;
      const x = DOOR + (Math.floor(step) + smooth((step % 1 + 1) % 1) - foot * 0.5) * 5 + (foot ? 2.6 : -2.6);
      if (Math.abs(x - DOOR) > 11.6) continue;
      box(g, x - 1.7, FOOT - 1, 3.4, 1.9, light ? "rgb(96,60,50)" : "rgb(46,26,34)");
      form(g, `M${x - 1.7} ${FOOT + 0.8}L${x + 1.7} ${FOOT + 0.8}L${x + 3} ${FOOT + 5}L${x - 3} ${FOOT + 5}Z`, light ? "rgba(96,104,160,.26)" : "rgba(30,34,70,.42)", 0);
    }
  };

  const house = (g: Pen) => {
    const { x, w, eave, ridge } = HOUSE;
    // The roof, with a hatch, two chimneys and the winter on it.
    for (const at0 of [34, 146]) (box(g, x + at0, ridge - 5, 9, 16, c(ink.brick, 0.84, 0.6)), snowOn(g, `M${x + at0 - 0.4} ${ridge - 5}L${x + at0 + 9.4} ${ridge - 5}`, 2.2));
    form(g, `M${x - 7} ${eave}L${x + 14} ${ridge}L${x + w - 14} ${ridge}L${x + w + 7} ${eave}Z`, c(ink.brick, 0.62, 0.4), 0.6);
    const onTheRoof = g.createLinearGradient(0, ridge, 0, eave);
    onTheRoof.addColorStop(0, light ? "rgb(255,255,255)" : "rgb(150,166,206)");
    onTheRoof.addColorStop(1, light ? "rgb(236,242,252)" : "rgb(92,108,156)");
    form(g, `M${x - 5} ${eave - 1}L${x + 14} ${ridge}L${x + w - 14} ${ridge}L${x + w + 5} ${eave - 1}Q${x + w - 24} ${eave - 9} ${x + w - 40} ${eave - 5}T${x + w * 0.6} ${eave - 8}T${x + w * 0.34} ${eave - 4}T${x + 20} ${eave - 8}Z`, onTheRoof, 0);
    const front = g.createLinearGradient(x, 0, x + w, 0);
    front.addColorStop(0, c(wall, 0.96, 0.5));
    front.addColorStop(1, c(wall, 0.74, 0.62));
    form(g, `M${x} ${FOOT + 1}L${x} ${eave}L${x + w} ${eave}L${x + w} ${FOOT + 1}Z`, front, 0.7);
    // The middle has a gable of its own, with the year's last star in it.
    form(g, `M${x + w / 2 - 34} ${eave}L${x + w / 2} ${ridge - 8}L${x + w / 2 + 34} ${eave}Z`, front, 0.7);
    snowOn(g, `M${x + w / 2 - 37} ${eave + 1}L${x + w / 2} ${ridge - 8}L${x + w / 2 + 37} ${eave + 1}`, 3);
    snowOn(g, `M${x - 7} ${eave + 0.4}L${x + w / 2 - 36} ${eave + 0.4}M${x + w / 2 + 36} ${eave + 0.4}L${x + w + 7} ${eave + 0.4}`, 2.6);
    // Under the eaves it is always a little darker.
    const under = g.createLinearGradient(0, eave, 0, eave + 9);
    under.addColorStop(0, shine([66, 56, 120], light ? 0.34 : 0.4));
    under.addColorStop(1, shine([66, 56, 120], 0));
    box(g, x, eave, w, 9, under);
    disc(g, x + w / 2, ridge + 13, 6.6, light ? "rgb(255,240,206)" : "rgb(196,154,104)", 0.6);
    star(g, x + w / 2, ridge + 13.2, 5, c(ink.red, 0.95, 0.9));
    for (const v of [0, w - 3.4]) for (let y = eave + 3; y < FOOT - 4; y += 7) box(g, x + v, y, 3.4, 4, c(ink.stone, 0.5, 0.36));
    NUMBERS.forEach((n, i) => i !== todayAt && i < 18 && pane(g, i, n));
    // On the ground floor two windows to each side, and the great door between them that is opened last.
    for (const [i, n] of [[18, 20], [19, 13], [22, 6], [23, 10]] as const) pane(g, i, n);
    at(g, DOOR, FOOT, 1, () => {
      form(g, "M-15 0L-15-14C-15-25 15-25 15-14L15 0Z", c(ink.pine, 0.94, 0.54), 0.8);
      draw(g, "M0 0L0-22", 0.8);
      for (const side of [-1, 1]) (draw(g, `M${side * 2.4}-2.6L${side * 2.4}-9.6L${side * 12.4}-9.6L${side * 12.4}-2.6Z`, 0.5), disc(g, side * 1.6, -7.4, 0.8, gold, 0.3));
      plate(g, -7, -20.6, 14, 9, 1.2, c(ink.red, 0.95, 0.74), 0.5);
      label(g, "24", 0, -16, 8, light ? "rgb(255,238,196)" : "rgb(246,208,136)", digits);
      snowOn(g, "M-17-14.6C-16-27 16-27 17-14.6", 2);
    });
  };

  // ── Who has come to see it ──
  const ladder = (g: Pen, moved: number, colour: string) => {
    const [[x1, y1], [x2, y2]] = [LADDER.foot, LADDER.top];
    for (const beside of [0, 5]) draw(g, `M${x1 + beside + moved * 0.2} ${y1}L${x2 + beside - 1 + moved} ${y2 + moved * -0.4}`, 1, colour);
    for (let u = 0.06; u < 1; u += 0.075) draw(g, `M${x1 + (x2 - x1) * u + moved * (0.2 + 0.8 * u)} ${y1 + (y2 - y1) * u - moved * 0.4 * u}l5 0`, 0.8, colour);
  };
  const dog = (g: Pen, x: number, wag: number, down: number) => at(g, x, -2, 0.9, () => {
    pool(g, -1, 0, 9, pick([86, 100, 158], [10, 12, 34]), pick(0.36, 0.5));
    draw(g, `M-5-6q-3-1-3.4${-3 - wag}`, 1.5, c(ink.wood, 0.9, 0.7));
    form(g, "M-5.4-7.4C-2-8.6 2-8.4 5-8.6L6.6-6L6.4-3.4L6.4 0L4.8 0L4-3.6L-3-3.4L-3.4 0L-5 0Z", c(ink.wood, 0.9, 0.7), 0.5);
    at(g, 5, -7.6, 1, () => {
      form(g, "M-1.6-.8L.6-4.8C2-6 4.6-5 5-3.4L7-2.2C6.6-.8 4.4-.6 3-.4L.6 1Z", c(ink.wood, 0.9, 0.7), 0.5);
      form(g, "M1-4.8C-.4-3.8-.2-1.4 1-.8C2-1.8 2-3.8 1-4.8Z", c(ink.bark, 0.9, 0.8), 0.3);
      disc(g, 6.8, -2.2, 0.6, "#1c1822", 0);
      draw(g, "M-.8-.8L1.2.2", 1, c(ink.red, 0.95, 0.9));
    }, down * 0.7);
  });
  /** Whoever stands in the light of the window of the day is warm from it, and everybody else belongs to the evening. Only they may be on the canvas yet. */
  const evening = (g: Pen, open: number) => {
    if (light) return;
    g.save();
    g.globalCompositeOperation = "source-atop";
    box(g, 16, -60, 170, 60, `rgba(20,24,62,${0.34 - 0.1 * open})`);
    glow(g, TODAYS.x + 4, TODAYS.y + 14, 46, ink.lamp, 0.5 * open);
    glow(g, TODAYS.x + 24, -14, 34, ink.lamp, 0.4 * open);
    g.restore();
  };
  const near = (x: number) => FOOT - Math.sin(x * 0.03) * 0.6 - Math.sin(x * 0.011) * 0.8;

  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, pick([150, 186, 224], [44, 62, 120]), pick([252, 224, 206], [96, 92, 150]));
        stars(g, from, RIGHT, -60);
        farTown(g, from);
        mist(g, from, RIGHT, -70, 0, pick([232, 238, 248], [50, 58, 100]), pick(0.85, 0.5));
        at(g, 0, FOOT + 1, 1, () => STREET.forEach(([x, w, h, kind, tint], i) => x + w > from && gable(g, x, w, h, kind, tint, i * 7 + 3)));
        house(g);
        snowfield(g, from, RIGHT, near, 2);
        // Every house throws its shadow on the snow before the next one.
        for (const [x, w] of [...STREET.map(([a, b]) => [a, b] as const), [HOUSE.x, HOUSE.w] as const]) if (x > from) form(g, `M${x + 2} ${FOOT}L${x + w} ${FOOT}L${x + w - 9} -4.6L${x - 12} -4.6Z`, light ? "rgba(120,134,196,.26)" : "rgba(24,30,72,.3)", 0);
        for (const [x, h] of [[-52, 30], [-124, 34], [-276, 40], [-300, 30], [-452, 40], [-486, 32], [-560, 30]] as const) if (x > from) (pool(g, x - 4, FOOT + 1.4, 12, pick([86, 100, 158], [10, 12, 34]), pick(0.3, 0.5)), fir(g, seeded(Math.abs(x)), x, FOOT + 1.4, h, pick(0.66, 0.44)));
        for (const x of [-20, -160, -350, -470, -640]) if (x > from) (light || pool(g, x, -5, 30, ink.lamp, 0.5, 5), lampPost(g, x, -5, 38));
        ladder(g, -4.4, light ? "rgba(96,84,150,.3)" : "rgba(20,14,40,.34)");
        ladder(g, 0, c(ink.wood, 0.9, 0.7));
        for (const [x, i, s] of [[-10, 0, 19], [0, 1, 18], [-300, 2, -19], [-420, 6, 18], [-430, 3, 12], [-600, 1, -19]] as const) if (x > from) somebody(g, x, -3, s, wool[i], { near: 0.3, step: 0.3 });
        // The last of the wood stands nearest, and is only dark.
        pool(g, 206, 0, 34, pick([86, 100, 158], [10, 12, 34]), pick(0.36, 0.6));
        fir(g, seeded(5), 214, 3, 84, pick(0.86, 0.3));
        gift(g, 183, -1, 8.6, 7, ink.red, ink.cloth);
        // The street is only what is round the house.
        if (!light) {
          const dim = g.createLinearGradient(-60, 0, 6, 0);
          dim.addColorStop(0, "rgba(16,20,52,.3)");
          dim.addColorStop(1, "rgba(16,20,52,0)");
          box(g, from, -124, 6 - from, 124, dim);
        }
      },
      moves: (g, t, from) => {
        const open = smooth((t - OPENS) / 2.6) * (1 - smooth((t - CLOSES) / 2.4));
        // Up the ladder, and down again when all is shut. The pole has a hook, for windows that are higher than an arm.
        const climbed = smooth((t - 0.8) / 4.6) * (1 - smooth((t - CLOSES - 2.6) / 3.6));
        const u = LADDER.low + (LADDER.high - LADDER.low) * climbed;
        const [[x1, y1], [x2, y2]] = [LADDER.foot, LADDER.top];
        const [kx, ky] = [x1 + (x2 - x1) * u + 0.6, y1 + (y2 - y1) * u];
        const climbing = Math.min(1, Math.sin(climbed * Math.PI) * 3);
        const pose: Pose = { near: 1.5 + 0.12 * Math.sin(u * 60) * climbing, far: 1.25 - 0.2 * Math.sin(u * 60) * climbing, step: 0.2 + 0.3 * Math.abs(Math.sin(u * 60)) * climbing, up: true };
        somebody(g, kx, ky, 19, KEEPER, pose);
        // One holds the ladder, and the others see what there is today.
        const cheer = smooth((t - OPENS - 1.6) / 0.8) * smooth((OPENS + 9 - t) / 1.4);
        const hop = Math.abs(Math.sin((t / 60) * TAU * 60)) * 1.6 * cheer;
        somebody(g, 133, -3.2, -19.6, wool[2], { near: 1.2, far: 1 });
        somebody(g, 158, -2.4 - hop, -13, wool[3], { near: 0.5 + cheer, far: 0.3 + 2.3 * cheer, up: hop > 0.4 });
        somebody(g, 173, -3, -18.4, OLDEST, { near: 1.2 + 0.4 * cheer, far: 0.7 });
        somebody(g, 38, -3, 19, wool[4], { near: 1.4, far: 0.3 });
        somebody(g, 28, -2.4, 12, wool[6], { near: 0.6 + 0.9 * cheer, far: 0.6 + 2 * cheer });
        // The dog has heard something behind the last door.
        const curious = smooth((t - BEHIND_THE_DOOR.comes + 0.6) / 1.8) * (1 - smooth((t - BEHIND_THE_DOOR.gone - 0.8) / 2.4));
        dog(g, 56 + curious * 21, Math.sin((t / 60) * TAU * (open > 0.5 ? 90 : 30)) * 1.6, curious);
        evening(g, open);
        today(g, open, t);
        const [hx, hy] = [kx + handOf(19, pose.near ?? 1)[0], ky + handOf(19, pose.near ?? 1)[1]];
        const works = climbed * (1 - climbing);
        const hook = [TODAYS.x + (PANE.w / 2) * Math.cos(open * Math.PI * 0.86) - 0.4, TODAYS.y + 7] as const;
        const [tx, ty] = [hx + 2 + (hook[0] - hx - 2) * works, hy - 15 + (hook[1] - hy + 15) * works];
        draw(g, `M${hx - (tx - hx) * 0.35} ${hy - (ty - hy) * 0.35}L${tx} ${ty}`, 1.1, c(ink.wood, 0.96, 0.84));
        draw(g, `M${tx} ${ty}q1.4-1.4 1.8.4`, 0.9, gold);
        disc(g, hx, hy, 0.75, c(ink.skin, 0.9, 0.78), 0.25);
        g.save();
        g.globalCompositeOperation = "destination-over";
        lightOut(g, open);
        g.restore();
        underTheDoor(g, t);

        // Chimneys, cords over the street, and the light in them.
        for (const chimney of [38.5, 150.5]) steam(g, HOUSE.x + chimney, HOUSE.ridge - 6, 12, t + chimney, 12, 0.8, 0.34);
        for (const [x1, x2] of [[-160, -20], [-350, -160], [-470, -350], [-640, -470]]) if (x2 > from) cord(g, [x1 + 5, -39.6], [x2 - 5, -39.6], 9, t, { tints: CANDLES });
        // Somebody brings the tree home: out between two houses, and in at a door that is far too small for it.
        const way = TREE.from + (TREE.door + 36 - TREE.from) * Math.min(1, t / 56);
        const ajar = smooth((way - TREE.door + 30) / 12) * (1 - smooth((t - 56.6) / 2));
        if (ajar > 0) box(g, TREE.door, FOOT - 12, TREE.wide * ajar, 13, light ? "rgb(150,112,84)" : "rgb(206,150,84)");
        if (way > from) {
          g.save();
          g.beginPath();
          g.rect(TREE.from, -40, TREE.door + TREE.wide - TREE.from, 41);
          g.clip();
          at(g, way - 11, -9, 1, () => fir(g, seeded(3), 0, 0, 24, pick(0.74, 0.5), false), -Math.PI / 2 + 0.16);
          somebody(g, way, -3, 19, WITH_THE_TREE, { near: 0.1, far: 0.6, step: Math.sin((t / 6) * 5 * TAU) * 0.7 });
          g.restore();
        }
        flakes(g, from, RIGHT, t, 3, 16);
      },
    },
  };
};
