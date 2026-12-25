import type { MakeOwnPage } from "../../costume";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { FARTHEST, mix } from "../../paint";
import { CANDLES } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** The house: six windows across and four storeys, and the great door is the last of the twenty-four. */
const HOUSE = { x: 8, w: 186, eave: -88, ridge: -116 };
const PANE = { w: 15, h: 13.4, across: 29.6, down: 19.6, left: 17.6, top: -82 };
/** The one that is opened while a reader looks, and those that are open already. */
const TODAY = 14;
const NUMBERS = [7, 19, 3, 12, 22, 9, 16, 1, 21, 5, 14, 18, 11, 23, 8, 2, 17, 4, 20, 13, 6, 10, 15];
/** Seconds: the shutters open, and before the minute is over they are closed again. */
const OPENS = 8;
const CLOSES = 54;

/** Series: a house that is a calendar. One window after the other is opened, and behind each there is something else. */
export const calendarHouse: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, mist, somebody, wool, fir, white, window, snowOn, snowfield, flakes, cord, gift, star, lampPost, steam } = festive(look);
  const { form, draw, disc, plate, at, label } = pens;
  const wall: Rgb = pick([232, 196, 150], [128, 92, 84]);
  const gold = c(ink.gold, 0.98, 0.94);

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
    for (let y = eave + 4, row = 0; y < -20; y += 14, row++) for (let i = 0; i < across; i++) window(g, x + ((i + 0.5) * w) / across - 2.6, y, 5.2, 7.4, q() < 0.62 ? 0.7 + q() * 0.3 : 0.08);
    window(g, m - 2.2, top + w * 0.3, 4.4, 5, 0.9);
    plate(g, x + w * 0.2, -13, 6.6, 13, 0.8, c(seed % 2 ? ink.red : ink.pine, 0.8, 0.5), 0.5);
    // A wreath on every door of this street.
    g.strokeStyle = c(ink.pine, 0.95, 0.8);
    g.lineWidth = 1.3;
    g.beginPath();
    g.arc(x + w * 0.2 + 3.3, -8.6, 1.9, 0, TAU);
    g.stroke();
    window(g, x + w * 0.52, -12.6, w * 0.32, 8.6, 1);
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
      form(g, `M${x - 7} 0L${x - 7}-88L${x} -122L${x + 7}-88L${x + 7} 0Z`, c(ink.dusk, 0.5, 0.3), 0);
      window(g, x - 2, -82, 4, 7, 0.9);
      snowOn(g, `M${x - 7}-88L${x}-121L${x + 7}-88`, 1.6);
    }
  };

  // ── What is behind the windows ──
  const BEHIND: ((g: Pen) => void)[] = [
    (g) => star(g, 0, -5.4, 4.4, gold, 0, 0.4),
    (g) => (draw(g, "M0-10L0-9", 0.8), form(g, "M-3.6-2.4C-3-4-3.4-8.6 0-9C3.4-8.6 3-4 3.6-2.4Z", gold, 0.45), disc(g, 0, -1.8, 0.9, gold, 0.3)),
    (g) => (box(g, -1.2, -6, 2.4, 6, c(ink.cloth, 1, 0.94)), form(g, "M0-10.4C1.6-8 1-6.6 0-6.6C-1-6.6-1.6-8 0-10.4Z", c([255, 150, 50], 1), 0)),
    // A robin that has come in from the cold.
    (g) => (form(g, "M-4.6-3.4C-3.6-8 2.4-8.6 3.4-5C4-2.4 1-.8-1.4-1C-3-1.2-4-2-4.6-3.4Z", c(ink.bark, 0.8, 0.8), 0.4), form(g, "M.4-7C3.4-6.8 4-3.6 2-1.8C0-1.6-.6-5 .4-7Z", c(ink.red, 0.96), 0), disc(g, 1.8, -5.8, 0.45, "#1c1822", 0), draw(g, "M-1-1L-1 0M.6-1L.6 0", 0.4)),
    (g) => form(g, "M0-.8C-6-4.4-4.6-9.6-1.8-9C-.6-8.8 0-7.6 0-7C0-7.6.6-8.8 1.8-9C4.6-9.6 6-4.4 0-.8Z", c(ink.red, 0.96), 0.4),
    (g) => (form(g, "M0-11L-4.4-1.6L4.4-1.6Z", c(ink.pine, 0.94, 0.9), 0.4), star(g, 0, -11, 1.6, gold, 0, 0), box(g, -0.7, -1.8, 1.4, 1.8, c(ink.bark))),
    // The rocking horse.
    (g) => (draw(g, "M-5-1.4Q0 1.2 5-1.4", 0.9, c(ink.red, 0.96)), form(g, "M-4-2L-3.4-5.4L1-5.6L2.4-9.6L5-7.6L4-6.6L3-4.8L3.4-2L2.2-2L1.6-3.8L-2-3.8L-2.8-2Z", c(ink.cream, 0.95), 0.4)),
    (g) => (disc(g, 0, -8.4, 1.9, c(ink.wood, 0.9, 0.86), 0.4), form(g, "M-1.4-6.8L1.4-6.8L4.4-5.6L4-4.4L1.8-4.6L3-.4L1-.4L0-2.6L-1-.4L-3-.4L-1.8-4.6L-4-4.4L-4.4-5.6Z", c(ink.wood, 0.9, 0.86), 0.4), disc(g, 0, -5, 0.4, white, 0), disc(g, 0, -3.6, 0.4, white, 0)),
  ];
  /** One window of the house: its number is on the shutters while they are closed. `open` from 0 to 1. */
  const pane = (g: Pen, i: number, n: number, open: number) => {
    const [x, y] = [PANE.left + (i % 6) * PANE.across, PANE.top + Math.floor(i / 6) * PANE.down];
    const { w, h } = PANE;
    const tint = [ink.red, ink.pine, ink.blue, ink.plum][(i + Math.floor(i / 6)) % 4];
    if (open > 0) {
      if (!light) glow(g, x + w / 2, y + h / 2, 19, ink.lamp, 0.5 * open);
      box(g, x, y, w, h, light ? `rgb(${mix([176, 200, 222], [255, 226, 160], open * 0.85).map(Math.round)})` : `rgb(${mix([34, 30, 44], [255, 206, 122], open).map(Math.round)})`);
      g.save();
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      g.globalAlpha = open;
      at(g, x + w / 2, y + h - 0.6, 1.06, () => BEHIND[n % BEHIND.length](g));
      g.restore();
    }
    // Each shutter swings to its own side, and shows less of itself on the way.
    for (const side of [-1, 1]) {
      const reach = (w / 2) * Math.cos(open * Math.PI * 0.86);
      const hinge = x + (side < 0 ? 0 : w);
      const [x1, x2] = [hinge, hinge - side * reach].sort((a, b) => a - b);
      plate(g, x1, y - 0.4, Math.max(0.8, x2 - x1), h + 0.8, 0.5, c(tint, 0.9 - open * 0.1, 0.7), 0.5);
      for (let v = 2; v < h - 1; v += 2.6) box(g, x1 + 0.7, y + v, Math.max(0.2, x2 - x1 - 1.4), 0.5, shine([20, 14, 30], 0.16));
    }
    if (open < 0.4) label(g, String(n), x + w / 2, y + h / 2, 7.4, open ? shine(ink.gold, 1 - open * 2.4) : light ? "rgb(255,236,190)" : gold, "800 {} ui-serif, Georgia, serif");
    snowOn(g, `M${x - 1.6} ${y + h + 1.2}L${x + w + 1.6} ${y + h + 1.2}`, 1.7);
  };
  const isOpen = (n: number) => n < TODAY;
  const todayAt = NUMBERS.indexOf(TODAY);

  const house = (g: Pen) => {
    const { x, w, eave, ridge } = HOUSE;
    // The roof, with a hatch, two chimneys and the winter on it.
    for (const at0 of [34, 146]) (box(g, x + at0, ridge - 5, 9, 16, c(ink.brick, 0.84, 0.6)), snowOn(g, `M${x + at0 - 0.4} ${ridge - 5}L${x + at0 + 9.4} ${ridge - 5}`, 2.2));
    form(g, `M${x - 7} ${eave}L${x + 14} ${ridge}L${x + w - 14} ${ridge}L${x + w + 7} ${eave}Z`, c(ink.brick, 0.62, 0.4), 0.6);
    form(g, `M${x - 5} ${eave - 1}L${x + 14} ${ridge}L${x + w - 14} ${ridge}L${x + w + 5} ${eave - 1}Q${x + w - 24} ${eave - 9} ${x + w - 40} ${eave - 5}T${x + w * 0.6} ${eave - 8}T${x + w * 0.34} ${eave - 4}T${x + 20} ${eave - 8}Z`, white, 0);
    const front = g.createLinearGradient(x, 0, x + w, 0);
    front.addColorStop(0, c(wall, 0.94, 0.74));
    front.addColorStop(1, c(wall, 0.8, 0.6));
    form(g, `M${x} 0L${x} ${eave}L${x + w} ${eave}L${x + w} 0Z`, front, 0.7);
    // The middle has a gable of its own, with the year's last star in it.
    form(g, `M${x + w / 2 - 34} ${eave}L${x + w / 2} ${ridge - 8}L${x + w / 2 + 34} ${eave}Z`, front, 0.7);
    snowOn(g, `M${x + w / 2 - 37} ${eave + 1}L${x + w / 2} ${ridge - 8}L${x + w / 2 + 37} ${eave + 1}`, 3);
    snowOn(g, `M${x - 7} ${eave + 0.4}L${x + w / 2 - 36} ${eave + 0.4}M${x + w / 2 + 36} ${eave + 0.4}L${x + w + 7} ${eave + 0.4}`, 2.6);
    if (!light) glow(g, x + w / 2, ridge + 13, 24, ink.lamp, 0.6);
    disc(g, x + w / 2, ridge + 13, 6.6, light ? "rgb(255,240,206)" : "rgb(255,222,156)", 0.6);
    star(g, x + w / 2, ridge + 13.2, 5, c(ink.red, 0.95, 0.9));
    for (const v of [0, w - 3.4]) for (let y = eave + 3; y < -2; y += 7) box(g, x + v, y, 3.4, 4, c(ink.stone, 0.5, 0.36));
    NUMBERS.forEach((n, i) => i !== todayAt && i < 18 && pane(g, i, n, isOpen(n) ? 1 : 0));
    // On the ground floor two windows to each side, and the great door between them that is opened last.
    for (const [i, n] of [[18, 20], [19, 13], [22, 6], [23, 10]] as const) pane(g, i, n, isOpen(n) ? 1 : 0);
    const m = x + w / 2;
    form(g, `M${m - 15} 0L${m - 15}-14C${m - 15}-25 ${m + 15}-25 ${m + 15}-14L${m + 15} 0Z`, c(ink.pine, 0.94, 0.62), 0.8);
    draw(g, `M${m} 0L${m}-22`, 0.8);
    for (const side of [-1, 1]) (draw(g, `M${m + side * 2.4}-2L${m + side * 2.4}-9.6L${m + side * 12.4}-9.6L${m + side * 12.4}-2Z`, 0.5), disc(g, m + side * 1.6, -7.4, 0.8, gold, 0.3));
    plate(g, m - 7, -20.6, 14, 9, 1.2, c(ink.red, 0.95, 0.84), 0.5);
    label(g, "24", m, -16, 8, light ? "rgb(255,238,196)" : "rgb(255,226,160)", "800 {} ui-serif, Georgia, serif");
    snowOn(g, `M${m - 17}-14.6C${m - 16}-27 ${m + 16}-27 ${m + 17}-14.6`, 2);
  };

  // ── Who has come to see it ──
  const ladder = (g: Pen) => {
    const [x, y] = [PANE.left + (todayAt % 6) * PANE.across, PANE.top + Math.floor(todayAt / 6) * PANE.down];
    const foot = x - 17;
    const top = [x - 3.4, y + PANE.h - 5] as const;
    for (const by of [0, 5]) draw(g, `M${foot + by} 0L${top[0] + by - 1} ${top[1]}`, 1, c(ink.wood, 0.9, 0.7));
    for (let u = 0.06; u < 1; u += 0.075) draw(g, `M${foot + (top[0] - foot) * u} ${top[1] * u}l5 0`, 0.8, c(ink.wood, 0.9, 0.7));
    return { x: foot + (top[0] - foot) * 0.62 + 3, y: top[1] * 0.62 };
  };
  const dog = (g: Pen, x: number, wag: number) => at(g, x, 0, 0.9, () => {
    draw(g, `M-5-6q-3-1-3.4${-3 - wag}`, 1.5, c(ink.wood, 0.9, 0.7));
    form(g, "M-5.4-7.4C-2-8.6 2-8.4 4-8.6L5.6-12.4C7-13.6 9.6-12.6 10-11L12-9.8C11.6-8.4 9.4-8.2 8-8L6.4-3.4L6.4 0L4.8 0L4-3.6L-3-3.4L-3.4 0L-5 0Z", c(ink.wood, 0.9, 0.7), 0.5);
    form(g, "M6-12.4C4.6-11.4 4.8-9 6-8.4C7-9.4 7-11.4 6-12.4Z", c(ink.bark, 0.9, 0.8), 0.3);
    disc(g, 11.8, -9.8, 0.6, "#1c1822", 0);
    draw(g, "M4-8.4L6.6-7.4", 1.4, c(ink.red, 0.95, 0.9));
  });
  const near = (x: number) => -1.2 - Math.sin(x * 0.03) * 0.8 - Math.sin(x * 0.011) * 1.2;

  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, pick([150, 186, 224], [44, 62, 120]), pick([252, 224, 206], [96, 92, 150]));
        stars(g, from, RIGHT, -60);
        farTown(g, from);
        mist(g, from, RIGHT, -70, 0, pick([232, 238, 248], [50, 58, 100]), pick(0.85, 0.5));
        STREET.forEach(([x, w, h, kind, tint], i) => x + w > from && gable(g, x, w, h, kind, tint, i * 7 + 3));
        house(g);
        snowfield(g, from, RIGHT, near, 2);
        for (const [x, h] of [[-52, 30], [-124, 34], [-236, 44], [-266, 36], [-300, 30], [-452, 40], [-486, 32], [-560, 30]] as const) if (x > from) fir(g, seeded(Math.abs(x)), x, near(x), h, pick(0.66, 0.44));
        fir(g, seeded(5), 212, -1, 58, pick(0.72, 0.46));
        for (const x of [-20, -160, -350, -470, -640]) if (x > from) lampPost(g, x, -1, 38);
        const { x, y } = ladder(g);
        // Whoever opens it stands on the ladder with one hand on the shutter.
        somebody(g, x, y, 19, wool[0], { near: 1.5, far: 1.1, step: 0.24 });
        somebody(g, 38, 0, 19, wool[4], { near: 1.4, far: 0.3 });
        somebody(g, 30, 0.2, 12, wool[3], { near: 1.7, far: 1.7 });
        somebody(g, 142, 0, -19.6, wool[2], { near: 0.2 });
        somebody(g, 152, 0.2, -12.6, wool[6], { near: 1.6 });
        somebody(g, 164, 0.1, -18.6, wool[1], { near: 1.5, far: 0.8 });
        gift(g, 171, 0.4, 8, 6.4, ink.red, ink.cloth);
        for (const [px, i, s] of [[-92, 5, 19], [-104, 4, 18], [-196, 2, -19], [-420, 1, 18], [-430, 3, 12], [-600, 0, -19]] as const) if (px > from) somebody(g, px, 0, s, wool[i], { near: 0.3, step: 0.5 });
      },
      moves: (g, t, from) => {
        // Chimneys, cords over the street, and the light in them.
        for (const at0 of [38.5, 150.5]) steam(g, HOUSE.x + at0, HOUSE.ridge - 6, 12, t + at0, 12, 0.8, 0.34);
        for (const [x1, x2] of [[-160, -20], [-350, -160], [-470, -350], [-640, -470]]) if (x2 > from) cord(g, [x1, -36], [x2, -36], 9, t, { tints: CANDLES });
        const open = smooth((t - OPENS) / 2.6) * (1 - smooth((t - CLOSES) / 2.6));
        pane(g, todayAt, TODAY, open);
        dog(g, 56, Math.sin((t / 60) * TAU * (open > 0.5 ? 90 : 30)) * 1.6);
        // Somebody brings the tree home.
        const u = (t / 60) % 1;
        const walk = -330 + u * 300;
        const seen = smooth(u * 12) * smooth((1 - u) * 12);
        if (walk > from) {
          g.save();
          g.globalAlpha = seen;
          at(g, walk - 13, -6.6, 1, () => fir(g, seeded(3), 0, 0, 24, pick(0.74, 0.5), false), -Math.PI / 2 + 0.16);
          somebody(g, walk, 0, 19, wool[2], { near: 0.1, far: 0.6, step: Math.sin((t / 6) * 5 * TAU) * 0.7 });
          g.restore();
        }
        flakes(g, from, RIGHT, t, 3, 16);
      },
    },
  };
};
